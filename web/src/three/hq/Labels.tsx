import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import {
  DECKS, DEPARTMENTS, HALO_HEIGHT, TOOLS, TOWER_HEIGHTS, clamp01, ramp, toolPosition, towerPosition,
  type DeptKey,
} from '../layout'
import { STATUS } from '../materials'
import { MAX_AGENTS, agentPlace } from './agentPlace'
import type { FrameRef } from './frame'
import { labelRoom, type LabelBox } from './labelRoom'
import { rampAt, type AgentDot } from './state'
import { tracking, whenFontsReady } from './text'

// One canvas holds every label at 3x. A label is a quad of fixed size in CSS pixels, so it stays sharp at any distance.
const SS = 3
const CELL_W = 240
const CELL_H = 26
const COLUMNS = 2
const ROWS = 16
const LEADER = 26
const D = DEPARTMENTS.length
const T = TOOLS.length
/** order of the instances: leader lines, departments, tools, agents */
const COUNT = D + D + T + MAX_AGENTS
/** In the picture a long name would lie over its neighbour; the list next to it has the full one. */
const SHORTER: Partial<Record<DeptKey, string>> = { growth: 'Marketing' }
/** The lights of a neighbour stand right behind these two, so their names begin at the line instead of over it. */
const ASIDE: DeptKey[] = ['growth', 'software']
const STATUS_WORD = { running: 'draait', ready: 'klaar', needs_tool: 'wacht op tool' } as const

type Align = 'left' | 'center' | 'right'

/** 0 when another module stands between the camera and this point, so names never sit on the wrong one. */
function clear(eye: THREE.Vector3, self: DeptKey, x: number, y: number, z: number): number {
  let open = 1
  const dx = x - eye.x
  const dz = z - eye.z
  const flat = Math.hypot(dx, dz)
  const test = (cx: number, cz: number, height: number) => {
    const t = ((cx - eye.x) * dx + (cz - eye.z) * dz) / (flat * flat)
    if (t <= 0 || t >= 0.97) return
    const aside = Math.abs((cx - eye.x) * dz - (cz - eye.z) * dx) / flat
    const above = eye.y + (y - eye.y) * t - height
    open *= Math.max(ramp(0.75, 1.25, aside), ramp(-0.2, 0.35, above))
  }
  for (const { key } of DEPARTMENTS) {
    if (key === self) continue
    const [cx, cy, cz] = towerPosition(key)
    test(cx, cz, cy + TOWER_HEIGHTS[key])
  }
  return open
}

const point = new THREE.Vector3()

/** A soft dark ground, so nothing bright behind a name runs through its letters. */
function plate(ctx: CanvasRenderingContext2D, x: number, width: number, strength: number) {
  ctx.fillStyle = `rgba(7,9,11,${strength})`
  ctx.beginPath()
  ctx.roundRect(x - 5, 4, width + 10, CELL_H - 8, 4)
  ctx.fill()
}

/** Names in the scene. Never the only source: every page also lists them in the DOM. */
export const Labels = memo(function Labels({ frame }: { frame: FrameRef }) {
  const size = useThree((s) => s.size)
  const dpr = useThree((s) => s.viewport.dpr)
  const invalidate = useThree((s) => s.invalidate)
  const parts = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = COLUMNS * CELL_W * SS
    canvas.height = ROWS * CELL_H * SS
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4

    const base = new THREE.PlaneGeometry(1, 1)
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.index = base.index
    geometry.setAttribute('position', base.attributes.position)
    geometry.instanceCount = COUNT
    const attribute = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(COUNT * n), n).setUsage(THREE.DynamicDrawUsage)
    const at = attribute(3)
    const cell = attribute(4)
    const box = attribute(4)
    const alpha = attribute(1)
    const half = attribute(1)
    geometry.setAttribute('iAt', at)
    geometry.setAttribute('iCell', cell)
    geometry.setAttribute('iBox', box)
    geometry.setAttribute('iAlpha', alpha)
    geometry.setAttribute('iHalf', half)

    const material = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uAtlas: { value: texture }, uSize: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 } },
      vertexShader: `
        attribute vec3 iAt;
        attribute vec4 iCell;
        attribute vec4 iBox; // offset x, offset y, width, height in CSS pixels
        attribute float iAlpha;
        attribute float iHalf; // half the text width; 0 = may leave the frame
        uniform vec2 uSize;
        uniform float uDpr;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vec4 clip = projectionMatrix * viewMatrix * vec4(iAt, 1.);
          vec2 px = (clip.xy / clip.w * .5 + .5) * uSize;
          // whole device pixels, so the letters do not swim
          px = floor(px * uDpr + .5) / uDpr;
          float outside = max(-px.x, px.x - uSize.x);
          px += iBox.xy;
          // a name near the edge slides inwards instead of being cut off
          if (iHalf > 0.) px.x = clamp(px.x, iHalf + 8., max(iHalf + 8., uSize.x - iHalf - 8.));
          px += position.xy * iBox.zw;
          clip.xy = (px / uSize * 2. - 1.) * clip.w;
          gl_Position = clip;
          vUv = iCell.xy + (position.xy + .5) * iCell.zw;
          vAlpha = clip.w > 0. ? iAlpha * (iHalf > 0. ? 1. - smoothstep(4., 24., outside) : 1.) : 0.;
        }`,
      fragmentShader: `
        uniform sampler2D uAtlas;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uAtlas, vUv);
          gl_FragColor = vec4(t.rgb, t.a * vAlpha);
        }`,
    })
    return { canvas, texture, geometry, material, at, cell, box, alpha, half, drawn: '', widths: new Float32Array(D + T) }
  }, [])

  const cellOf = (i: number) => ({ x: (i % COLUMNS) * CELL_W, y: Math.floor(i / COLUMNS) * CELL_H })

  function write(i: number, align: Align, draw: (ctx: CanvasRenderingContext2D, x: number) => void) {
    const ctx = parts.canvas.getContext('2d')
    if (!ctx) return
    const { x, y } = cellOf(i)
    ctx.setTransform(SS, 0, 0, SS, x * SS, y * SS)
    ctx.clearRect(0, 0, CELL_W, CELL_H)
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    // a soft dark edge keeps the letters readable over lit glass and at dawn
    ctx.shadowColor = 'rgba(6,6,5,.85)'
    ctx.shadowBlur = 4 * SS
    draw(ctx, align === 'left' ? 6 : align === 'right' ? CELL_W - 6 : CELL_W / 2)
    parts.texture.needsUpdate = true
  }

  function drawFixed() {
    DEPARTMENTS.forEach(({ key, short }, i) => write(i, 'center', (ctx, x) => {
      const name = SHORTER[key] ?? short
      ctx.font = '600 15px Archivo, sans-serif'
      tracking(ctx, '0.1px')
      parts.widths[i] = ctx.measureText(name).width / 2
      plate(ctx, x - parts.widths[i], parts.widths[i] * 2, 0.4)
      ctx.fillStyle = '#ECE9E1'
      ctx.fillText(name, x, CELL_H / 2 + 1)
      ctx.fillText(name, x, CELL_H / 2 + 1)
    }))
    TOOLS.forEach(({ name }, i) => write(D + i, 'center', (ctx, x) => {
      ctx.font = '500 11px "IBM Plex Mono", monospace'
      tracking(ctx, '0.8px')
      parts.widths[D + i] = ctx.measureText(name.toUpperCase()).width / 2
      ctx.fillStyle = '#ECE9E1'
      ctx.fillText(name.toUpperCase(), x, CELL_H / 2 + 1)
      ctx.fillText(name.toUpperCase(), x, CELL_H / 2 + 1)
    }))
    // a plain block for the leader lines
    write(COLUMNS * ROWS - 1, 'left', (ctx) => {
      ctx.shadowBlur = 0
      ctx.fillStyle = '#BEB9AE'
      ctx.fillRect(0, 0, CELL_W, CELL_H)
    })
    parts.drawn = ''
  }

  function drawAgents(agents: AgentDot[], sides: Align[], short: boolean) {
    agents.slice(0, MAX_AGENTS).forEach((agent, i) => write(D + T + i, sides[i], (ctx, x) => {
      const word = agent.enabled ? STATUS_WORD[agent.status] : 'uit'
      const status = agent.locked ? `${word}, vergrendeld` : word
      ctx.font = '500 13px "IBM Plex Sans", sans-serif'
      tracking(ctx, '0px')
      const wide = ctx.measureText(agent.name).width
      const name = () => { ctx.fillStyle = agent.enabled ? '#ECE9E1' : '#979186'; ctx.fillText(agent.name, nameX, CELL_H / 2 + 1) }
      ctx.font = '500 11px "IBM Plex Mono", monospace'
      const statusWide = short ? 0 : ctx.measureText(status).width + 8
      const all = wide + statusWide
      plate(ctx, sides[i] === 'left' ? x : sides[i] === 'right' ? x - all : x - all / 2, all, 0.72)
      ctx.font = '500 11px "IBM Plex Mono", monospace'
      let nameX = x
      if (sides[i] === 'right') nameX = x - statusWide
      if (sides[i] === 'center') nameX = x - statusWide / 2
      if (!short) {
        const statusX = sides[i] === 'left' ? x + wide + 8 : sides[i] === 'right' ? x : x + wide / 2 + 4
        ctx.fillStyle = agent.enabled ? STATUS[agent.status].color : '#979186'
        ctx.fillText(status, statusX, CELL_H / 2 + 1)
        ctx.fillText(status, statusX, CELL_H / 2 + 1)
      }
      ctx.font = '500 13px "IBM Plex Sans", sans-serif'
      name()
      name()
    }))
  }

  useEffect(() => {
    drawFixed()
    invalidate()
    return whenFontsReady(() => { drawFixed(); invalidate() })
    // the canvas belongs to `parts`; the draw helpers only read it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts, invalidate])
  useEffect(() => () => {
    parts.geometry.dispose()
    parts.material.dispose()
    parts.texture.dispose()
  }, [parts])

  useFrame(({ camera }) => {
    const { state, hover, open, lift } = frame.current
    const small = size.width < 560
    const zoom = small ? 0.86 : 1
    // the other names are gone before the agents' names arrive
    const others = (1 - ramp(0, 0.3, open)) * (state.names ?? 1)
    let i = 0
    const put = (
      x: number, y: number, z: number, cellIndex: number,
      dx: number, dy: number, w: number, h: number, opacity: number, half = 0,
    ) => {
      const c = cellOf(cellIndex)
      parts.at.setXYZ(i, x, y, z)
      parts.cell.setXYZW(
        i,
        c.x / (COLUMNS * CELL_W), 1 - (c.y + CELL_H) / (ROWS * CELL_H),
        1 / COLUMNS, 1 / ROWS,
      )
      parts.box.setXYZW(i, dx, dy, w, h)
      parts.alpha.setX(i, opacity)
      parts.half.setX(i, half)
      i++
    }
    const distance = (x: number, y: number, z: number) =>
      Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z)

    const tops = DEPARTMENTS.map(({ key }) => {
      const [x, ground, z] = towerPosition(key)
      const focused = state.focus === key
      const y = ground + TOWER_HEIGHTS[key] + 0.1 + (focused ? lift[DECKS - 1] : 0)
      const lit = ramp(0.35, 0.8, clamp01(state.activation[key] ?? 0))
      const wanted = hover === key || focused
        ? 1
        : lit * (1 - 0.4 * ramp(18, 28, distance(x, y, z))) * clear(camera.position, key, x, y, z)
      return { x, y, z, focused: focused || hover === key, opacity: focused ? wanted : wanted * others }
    })
    const leader = small ? 14 : LEADER
    const nodes = TOOLS.map(({ key }, k) => {
      const [x, , z] = toolPosition(key)
      const near = 1 - ramp(14, 17.5, distance(x, HALO_HEIGHT, z))
      return { x, y: HALO_HEIGHT + 0.12, z, focused: false, opacity: rampAt(state.toolsLit, k, T) * near * others }
    })
    // where the shader below will put each name; names that would touch give way to the nearest
    camera.updateMatrixWorld()
    const names = [...tops, ...nodes]
    const shift = (k: number) => (k < D && ASIDE.includes(DEPARTMENTS[k].key) && !tops[k].focused ? parts.widths[k] * zoom + (small ? 8 : -4) : 0)
    const room = labelRoom(names.map((n, k): LabelBox => {
      point.set(n.x, n.y, n.z).project(camera)
      const halfWidth = parts.widths[k] * zoom
      const px = (point.x * 0.5 + 0.5) * size.width
      const outside = Math.max(-px, px - size.width)
      return {
        x: Math.min(Math.max(px + shift(k), halfWidth + 8), Math.max(halfWidth + 8, size.width - halfWidth - 8)),
        y: (point.y * 0.5 + 0.5) * size.height + (k < D ? leader + 2 + (CELL_H * zoom) / 2 : 22),
        halfWidth, halfHeight: 8 * zoom,
        distance: n.focused ? 0 : distance(n.x, n.y, n.z),
        opacity: point.z < 1 ? n.opacity * (1 - ramp(4, 24, outside)) : 0,
      }
    }))
    names.forEach((n, k) => { n.opacity *= ramp(0.3, 0.7, room[k]) })
    for (const t of tops) put(t.x, t.y, t.z, COLUMNS * ROWS - 1, 0, leader / 2 + 2, 1, leader, t.opacity * 0.55)
    tops.forEach((t, k) => put(t.x, t.y, t.z, k, shift(k), leader + 2 + (CELL_H * zoom) / 2, CELL_W * zoom, CELL_H * zoom, t.opacity,
      parts.widths[k] * zoom))

    nodes.forEach((n, k) => put(n.x, n.y, n.z, D + k, 0, 22, CELL_W * zoom, CELL_H * zoom, n.opacity, parts.widths[D + k] * zoom))

    const agents = (state.focus && open > 0 && state.agents?.[state.focus]) || []
    const total = Math.min(agents.length, MAX_AGENTS)
    const places = agents.slice(0, total).map((_, k) => agentPlace(state.focus!, k, total, lift))
    const sides = places.map((p): Align => (p.side < 0 ? 'right' : p.side > 0 ? 'left' : 'center'))
    const wanted = `${small}|${state.focus}|${agents.map((a) => `${a.name}${a.status}${a.enabled}${a.locked}`).join('|')}`
    if (total && wanted !== parts.drawn) {
      parts.drawn = wanted
      drawAgents(agents, sides, small)
    }
    for (let k = 0; k < MAX_AGENTS; k++) {
      const p = places[k]
      if (!p) { put(0, 0, 0, 0, 0, 0, 0, 0, 0); continue }
      const gap = small ? 12 : 20
      let dx = p.side * ((CELL_W * zoom) / 2 + gap)
      let dy = p.side === 0 ? 24 : 0
      // two on the same side of one deck: their names stand above each other, both beside the deck
      const mate = places.find((q) => q !== p && q.deck === p.deck && q.side === p.side)
      if (mate) {
        const outer = p.reach > mate.reach
        dy = (outer ? -11 : 11) * zoom
        if (!outer) {
          const x = point.set(p.x, p.y, p.z).project(camera).x
          dx += (point.set(mate.x, mate.y, mate.z).project(camera).x - x) * 0.5 * size.width
        }
      }
      put(p.x, p.y + 0.16, p.z, D + T + k, dx, dy, CELL_W * zoom, CELL_H * zoom, p.shown)
    }

    for (const a of [parts.at, parts.cell, parts.box, parts.alpha, parts.half]) a.needsUpdate = true
    parts.material.uniforms.uSize.value.set(size.width, size.height)
    parts.material.uniforms.uDpr.value = dpr
  }, -1)

  return (
    <mesh geometry={parts.geometry} material={parts.material} frustumCulled={false} renderOrder={20} raycast={() => null} />
  )
})
