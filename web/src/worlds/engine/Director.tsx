import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { filmPose } from '../../three/camera/poses'
import { HQScene } from '../../three/hq/HQScene'
import type { HQState } from '../../three/hq/state'
import { StageContext } from '../../three/stageContext'
import { mix, ramp, smooth } from '../film/curve'
import { TIERS, createGovernor, firstTier } from '../film/quality'
import type { Film } from '../film/store'
import { sceneAtUnit, startOf, transitionFor, type Layer, type SceneId, type Transition } from '../film/timeline'
import { WORLDS, type WorldKey } from '../worlds'
import { Compositor } from './Compositor'
import { closeLoader } from './loader'
import { LOOKS } from './look'
import { MorphPoints } from './MorphPoints'
import { TogetherScene } from './TogetherScene'
import { WorldScene, type FilmScene, type Moment } from './WorldScene'

const ORDER: SceneId[] = ['city', ...WORLDS.map((w) => w.key), 'together', 'dawn']
type InWorld = Exclude<SceneId, 'city' | 'dawn'>
const isCity = (id: SceneId): id is 'city' | 'dawn' => id === 'city' || id === 'dawn'
const lit = Object.fromEntries(WORLDS.map((w) => [w.key, 1])) as Record<WorldKey, number>
const WHITE = new THREE.MeshBasicMaterial({ color: '#ffffff' })
const point = new THREE.Vector3()

/** The base keeps its own React parts, in a scene of its own. It reads one state object that changes in place. */
function useCity() {
  return useMemo(() => {
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 240)
    const state: HQState = { toolsLit: 1, coreFlow: 0, activation: { ...lit }, dawn: 0, focus: null, openness: 0, colours: true }
    return { scene, camera, state }
  }, [])
}

type Props = { film: Film; onReady: () => void; onLost: () => void; onTier?: (tier: number) => void }

/** Decides per frame which one or two scenes are drawn, and mixes them. */
export function Director({ film, onReady, onLost, onTier }: Props) {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const setDpr = useThree((s) => s.setDpr)
  const advance = useThree((s) => s.advance)
  const city = useCity()
  const [cityOn, setCityOn] = useState(() => isCity(film.state.layer.scene))

  const engine = useMemo(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
    const device = navigator as Navigator & { deviceMemory?: number }
    const forced = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('tier') : null
    const governor = createGovernor(forced ? Number(forced) : firstTier({ coarse, cores: device.hardwareConcurrency ?? 8, memory: device.deviceMemory ?? 8 }))
    return {
      governor, locked: forced !== null,
      compositor: new Compositor(gl),
      points: new MorphPoints(),
      scenes: new Map<SceneId, FilmScene>(),
      heart: new THREE.Vector2(0.5, 0.5),
      outline: Object.assign(new THREE.PerspectiveCamera(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }),
      buffer: new THREE.Vector2(),
      frames: 0, last: 0,
      appeared: new Map<WorldKey, number>(),
      /** scenes whose shaders are there, and scenes that have been drawn once out of sight */
      compiled: new Set<FilmScene>(),
      warmed: new Set<FilmScene>(),
      moment: null as Moment | null,
    }
  }, [gl])

  useEffect(() => {
    const { scenes, compositor, points } = engine
    return () => {
      scenes.forEach((s) => s.dispose())
      scenes.clear()
      compositor.dispose()
      points.dispose()
      closeLoader()
    }
  }, [engine])

  useEffect(() => {
    film.render = (seconds) => advance(seconds, false)
    return () => { film.render = null }
  }, [film, advance])

  useEffect(() => {
    setDpr(Math.min(window.devicePixelRatio || 1, TIERS[engine.governor.tier].pixelRatio))
    onTier?.(engine.governor.tier)
  }, [engine, setDpr, onTier])

  useEffect(() => {
    const canvas = gl.domElement
    let timer = 0
    const lost = (e: Event) => { e.preventDefault(); timer = window.setTimeout(onLost, 2500) }
    const back = () => window.clearTimeout(timer)
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', back)
    return () => { back(); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back) }
  }, [gl, onLost])

  /** Makes the scene of a world, or gives the one that is there. */
  function sceneOf(id: InWorld): FilmScene {
    const known = engine.scenes.get(id)
    if (known) return known
    const made: FilmScene = id === 'together' ? new TogetherScene(gl) : new WorldScene(gl, id, () => { void compile(id, made) })
    engine.scenes.set(id, made)
    if (made.complete) void compile(id, made)
    return made
  }

  /** Shaders are made next to the film, not in it. That only works with the same buffer, light and layout as later. */
  async function compile(id: InWorld, scene: FilmScene) {
    const { compositor, moment } = engine
    if (moment) scene.update(sceneAtUnit(startOf(id) + 0.5).layer, moment)
    const before = gl.getRenderTarget()
    gl.setRenderTarget(compositor.a)
    const done = gl.compileAsync(scene.scene, scene.camera)
    gl.setRenderTarget(before)
    await done
    if (engine.scenes.get(id) !== scene) return
    engine.compiled.add(scene)
    if (scene instanceof WorldScene) engine.appeared.set(id as WorldKey, film.enter ? -9 : film.time)
  }

  /** The current scene and its neighbours stay. One piece of work per frame at most, so scrolling stays smooth. */
  function keep(current: SceneId[], busy: boolean) {
    const at = ORDER.indexOf(current[0])
    const wanted = [at + 1, at - 1, at + 2].map((i) => ORDER[i]).filter((id): id is InWorld => !!id && !isCity(id))
    engine.scenes.forEach((scene, id) => {
      if (current.includes(id) || wanted.some((w) => w === id)) return
      scene.dispose()
      engine.scenes.delete(id)
      engine.compiled.delete(scene)
      engine.warmed.delete(scene)
    })
    if (engine.frames < 20 || engine.frames % 3) return
    const missing = wanted.find((id) => !engine.scenes.has(id))
    if (missing) { sceneOf(missing); return }
    if (busy || !engine.moment) return
    // the first draw sends shapes and textures to the graphics card: done here, out of sight
    for (const id of wanted) {
      const scene = engine.scenes.get(id)!
      if (!engine.compiled.has(scene) || engine.warmed.has(scene)) continue
      engine.warmed.add(scene)
      scene.update(sceneAtUnit(startOf(id) + 0.5).layer, engine.moment)
      gl.shadowMap.needsUpdate = engine.moment.tier.shadows
      gl.setRenderTarget(engine.compositor.b)
      gl.render(scene.scene, scene.camera)
      return
    }
    for (const step of [at, at - 1, at + 1]) {
      const [here, there] = [engine.scenes.get(ORDER[step]), engine.scenes.get(ORDER[step + 1])]
      if (!(here instanceof WorldScene && there instanceof WorldScene && here.complete && there.complete)) continue
      if (transitionFor(ORDER[step] as WorldKey).kind === 'particles' && !engine.points.ahead(here, there)) return
    }
  }

  /** The base has to be told its state before its own parts prepare the frame. */
  useFrame(() => {
    const { state, cut } = film
    const layers = [cut?.from, state.layer, state.next].filter((l): l is Layer => !!l && isCity(l.scene))
    if (cityOn !== layers.length > 0) setCityOn(layers.length > 0)
    const layer = layers.at(-1)
    if (!layer) return
    const { state: hq, camera } = city
    const dawn = layer.scene === 'dawn'
    // night until the end of the film; then a cold first light, never full day
    hq.dawn = dawn ? mix(0.4, 0.62, ramp(-0.7, 0.8, layer.at)) : 0
    hq.coreFlow = dawn ? 1 : 0.55 + 0.45 * ramp(0.4, 1.25, layer.at)
    hq.quality = engine.governor.tier
    const aspect = size.width / Math.max(1, size.height)
    const wide = aspect > 1.1
    const pose = filmPose(dawn ? 'dawn' : 'city', layer.at, aspect)
    const calm = dawn ? 1 : 1 - ramp(0.5, 1.2, layer.at)
    camera.aspect = aspect
    camera.fov = pose.fov
    const [x, y, z] = pose.position
    camera.position.set(x + film.turn.leanX * 0.9 * calm, Math.max(0.2, y + film.turn.leanY * 0.4 * calm), z)
    camera.lookAt(...pose.target)
    // the names of the modules never compete with a headline
    hq.names = dawn ? 0 : (1 - calm) * (1 - ramp(1.1, 1.3, layer.at))
    // the base stands to the right of the words, or above them on a tall screen
    camera.setViewOffset(size.width, size.height, (wide ? -0.17 : 0) * calm * size.width, (wide ? 0 : dawn ? 0.22 : 0.2) * calm * size.height, size.width, size.height)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }, -5)

  useFrame(() => {
    const { compositor, governor, heart } = engine
    const tier = TIERS[governor.tier]
    const now = performance.now()
    if (!engine.locked && engine.last && governor.frame(now - engine.last)) {
      setDpr(Math.min(window.devicePixelRatio || 1, TIERS[governor.tier].pixelRatio))
      onTier?.(governor.tier)
    }
    if (governor.hopeless && !engine.locked) { onLost(); return }
    engine.last = now

    gl.getDrawingBufferSize(engine.buffer)
    compositor.fit(engine.buffer.x, engine.buffer.y, tier)

    const { state, cut, enter } = film
    const moment: Moment = {
      time: film.time, unit: film.unit, speed: film.speed, aspect: engine.buffer.x / engine.buffer.y,
      window: { width: size.width, height: Math.max(1, size.height), fold: Math.min(film.fold || size.height, size.height) },
      pixelRatio: gl.getPixelRatio(), tier, turn: film.turn, role: state.layer.scene === 'together' ? film.role : -1,
      enter: 0, jump: 1,
    }
    engine.moment = moment
    ;(window as unknown as Record<string, unknown>).__bd = { engine, film, THREE } // TEMP
    // a jump is a transition in time instead of scroll; if the new place is itself between two scenes, it wins later
    const first = cut ? cut.from : state.layer
    const target = cut && !isCity(state.layer.scene) ? sceneOf(state.layer.scene) : null
    film.ready = !target || engine.compiled.has(target)
    const here = isCity(state.layer.scene) ? null : engine.scenes.get(state.layer.scene)
    film.settled = isCity(state.layer.scene) || (!!here && engine.compiled.has(here) && here.complete && engine.warmed.has(here))
    const waiting = !!cut && cut.t === 0
    const second = waiting ? null : cut ? state.layer : state.next
    const how: (Transition & { t: number }) | null = waiting ? null : cut
      ? { kind: 'shut', axis: 'y', t: cut.t }
      : state.transition
    keep([state.layer.scene, first.scene, ...(second ? [second.scene] : [])], !!second)

    const shadowCity = gl.shadowMap.needsUpdate
    const draw = (layer: Layer, target: THREE.WebGLRenderTarget) => {
      gl.setRenderTarget(target)
      if (isCity(layer.scene)) {
        gl.shadowMap.needsUpdate = shadowCity || engine.frames < 3 || gl.shadowMap.needsUpdate
        gl.render(city.scene, city.camera)
        return null
      }
      const scene = sceneOf(layer.scene)
      if (scene instanceof WorldScene) {
        // an object that arrives after its world is already on screen forms out of dust instead of popping in
        const since = engine.compiled.has(scene) ? film.time - (engine.appeared.get(layer.scene as WorldKey) ?? -9) : 0
        scene.kit.dissolve.value = Math.max(0, 1 - since / 0.7)
        if (how?.kind === 'particles') {
          const t = how.t
          scene.kit.dissolve.value = Math.max(scene.kit.dissolve.value, layer === first ? ramp(0.02, 0.42, t) : 1 - ramp(0.62, 0.98, t))
        }
      }
      moment.enter = enter?.key === layer.scene ? smooth(enter.t) : 0
      moment.jump = cut && layer === second ? cut.t : 1
      scene.update(layer, moment)
      gl.shadowMap.needsUpdate = tier.shadows
      gl.render(scene.scene, scene.camera)
      if (engine.compiled.has(scene)) engine.warmed.add(scene)
      return scene
    }

    const from = draw(first, compositor.a)
    let source = compositor.a
    let to: FilmScene | null = null
    if (second && how) {
      to = draw(second, compositor.b)
      heart.set(0.5, 0.5)
      if (from instanceof WorldScene) from.heart(heart)
      if (how.kind === 'silhouette' && from instanceof WorldScene) {
        // the outline is drawn again at its grown size, so its edge stays sharp however large it gets
        const grown = Math.exp(3.7 * how.t ** 1.5)
        const [cx, cy] = [heart.x * 2 - 1, heart.y * 2 - 1]
        const { outline } = engine
        outline.matrixWorldInverse.copy(from.camera.matrixWorldInverse)
        outline.matrixWorld.copy(from.camera.matrixWorld)
        outline.projectionMatrix.set(grown, 0, 0, cx * (1 - grown), 0, grown, 0, cy * (1 - grown), 0, 0, 1, 0, 0, 0, 0, 1)
          .multiply(from.camera.projectionMatrix)
        outline.projectionMatrixInverse.copy(outline.projectionMatrix).invert()
        gl.setRenderTarget(compositor.mask)
        gl.setClearColor(0x000000, 1)
        gl.clear()
        from.scene.overrideMaterial = WHITE
        from.aloneWhile(() => gl.render(from.scene, outline))
        from.scene.overrideMaterial = null
      }
      compositor.blend({ ...how, centre: heart, from: LOOKS[first.scene], to: LOOKS[second.scene] }, film.time)
      if (how.kind === 'particles' && from instanceof WorldScene && to instanceof WorldScene) {
        engine.points.prepare(from, to, `${first.scene}>${second.scene}`)
        engine.points.update(how.t, from, to, film.time, gl.getPixelRatio(), tier.particles)
        gl.autoClear = false
        gl.setRenderTarget(compositor.mixed)
        gl.render(engine.points.scene, from.camera)
        gl.autoClear = true
      }
      source = compositor.mixed
    }
    const share = second && how ? how.t : 0
    const exposure = (id: SceneId) => (id === 'dawn' ? 0.95 : id === 'city' ? 1.12 : 1)
    compositor.present(source, {
      time: film.time, speed: film.speed, bloom: 0.62, fade: 1,
      exposure: mix(exposure(first.scene), second ? exposure(second.scene) : 1, second ? share : 0) || 1,
    })

    // where the five roles are, for the names in the page
    const stage = to && share > 0.5 ? to : from
    const ring = stage instanceof WorldScene || stage instanceof TogetherScene ? stage : null
    film.anchors.shown = !!ring && ring.ring.group.visible
    if (ring && film.anchors.shown) {
      ring.ring.anchors.forEach((anchor, i) => {
        point.copy(anchor).project(ring.camera)
        film.anchors.xy[i * 2] = (point.x * 0.5 + 0.5) * size.width
        film.anchors.xy[i * 2 + 1] = (0.5 - point.y * 0.5) * size.height
      })
    }

    engine.frames++
    if (engine.frames === 2) {
      compositor.warm()
      gl.setRenderTarget(compositor.mixed)
      void gl.compileAsync(engine.points.scene, engine.outline)
      gl.setRenderTarget(null)
    }
    if (engine.frames === 4) onReady()
  }, 1)

  return createPortal(
    <StageContext value={useMemo(() => ({ active: cityOn, reducedMotion: false }), [cityOn])}>
      <HQScene state={city.state} />
    </StageContext>,
    city.scene,
    { camera: city.camera },
  )
}
