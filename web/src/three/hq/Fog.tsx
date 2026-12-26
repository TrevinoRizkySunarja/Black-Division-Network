import { useFrame, useThree } from '@react-three/fiber'
import { memo, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { CORE, DEPARTMENTS, WATER_LEVEL } from '../layout'
import { FOG } from '../materials'
import { useStage } from '../stageContext'
import { createBaseDepth } from './baseMaterial'
import type { FrameRef } from './frame'
import { BASE_QUALITY } from './quality'
import { LAMPS, type World } from './world'

const N = DEPARTMENTS.length
const TRIANGLE = () => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  return g
}

/**
 * Fog that is really there: along every line of sight the air is sampled in steps. It lies low over the water,
 * drifts, is lit by the moon (with the shadow of the base in it), and every lamp has its cone. Drawn small, then
 * laid over the picture; the depth of the scene keeps its edges.
 */
export const Fog = memo(function Fog({ frame, world, geometry }: { frame: FrameRef; world: World; geometry: THREE.BufferGeometry | null }) {
  const gl = useThree((s) => s.gl)
  const { active } = useStage()
  // steps are part of the shader, so it is made for the tier the scene starts with
  const [start] = useState(() => BASE_QUALITY[frame.current.state.quality ?? frame.current.quality])
  const parts = useMemo(() => {
    const depthMaterial = createBaseDepth(world)
    const solid = new THREE.Scene()
    const air = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
    const march = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, defines: { STEPS: start.fogSteps, SHADOW: start.fogSteps > 12 ? 1 : 0 },
      uniforms: {
        ...world.uniforms,
        tDepth: { value: world.depth.depthTexture }, uShadow: { value: null as THREE.Texture | null }, uShadowMatrix: { value: new THREE.Matrix4() },
        uUnproject: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uDensity: { value: 0.2 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform highp sampler2D tDepth;
        #if SHADOW
        uniform highp sampler2DShadow uShadow;
        #endif
        uniform mat4 uShadowMatrix, uUnproject;
        uniform mediump sampler2DArray uDetail;
        uniform vec3 uEye, uMoonDir, uMoonColor, uAirColor, uLampColor, uCoreColor, uBasinColor;
        uniform vec3 uLampAt[${LAMPS}], uLampTo[${LAMPS}], uPlace[${N}], uStrip[${N}];
        uniform vec2 uLampCone[${LAMPS}];
        uniform float uActive[${N}], uDim[${N}];
        uniform float uTime, uDawn, uDensity, uLamp, uCore, uBasin, uOpen, uArrive, uWake;
        float drift(vec3 p) {
          float a = texture(uDetail, vec3(p.xz * .032 + vec2(uTime * .0035, uTime * .0012) + p.y * .021, 0.)).a;
          float b = texture(uDetail, vec3(p.xz * .083 - vec2(uTime * .006, -uTime * .003) + p.y * .06, 3.)).b;
          return a * .62 + b * .38;
        }
        void main() {
          vec4 clip = vec4(vUv * 2. - 1., texture2D(tDepth, vUv).r * 2. - 1., 1.);
          vec4 w = uUnproject * clip;
          vec3 to = w.xyz / w.w - uEye;
          float far = min(length(to), 70.);
          vec3 ray = normalize(to);
          // the water ends the ray too; the depth picture has only solid things
          if (ray.y < 0.) far = min(far, (${WATER_LEVEL.toFixed(2)} - uEye.y) / ray.y);
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          float start = min(1., far * .1);
          vec3 light = vec3(0.);
          float seen = 1.;
          // towards the moon the drops shine brighter
          float mu = dot(ray, uMoonDir);
          float phase = .28 + .9 * pow(max(mu * .5 + .5, 0.), 5.);
          float before = start;
          for (int i = 0; i < STEPS; i++) {
            float s = (float(i) + jitter) / float(STEPS);
            float t = start + (far - start) * s * (.45 + .55 * s);
            float dt = max(t - before, 0.);
            before = t;
            vec3 p = uEye + ray * t;
            float h = p.y - ${WATER_LEVEL.toFixed(2)};
            if (h > 16.) continue;
            float puff = smoothstep(.34, .66, drift(p) - h * .012);
            float density = uDensity * (exp(-h * .95) * (.25 + 1.6 * puff) + .085 * exp(-h * .16) * (.5 + puff));
            // the air is thinner close to the lens, or the first metres would be a grey veil
            density *= smoothstep(1., 9., t);
            float moonlit = 1.;
            #if SHADOW
            vec4 sc = uShadowMatrix * vec4(p, 1.);
            moonlit = texture(uShadow, vec3(sc.xy, sc.z - .002));
            #endif
            vec3 lit = uAirColor * .55 + uMoonColor * phase * moonlit * .05;
            for (int k = 0; k < ${LAMPS}; k++) {
              vec3 d = p - uLampAt[k];
              float q = dot(d, d);
              if (q > 60.) continue;
              float r = sqrt(q);
              float cone = smoothstep(uLampCone[k].x - .02, uLampCone[k].x + .09, dot(d / max(r, .001), uLampTo[k]));
              float halo = .05 / (.12 + q);
              lit += uLampColor * uLamp * uLampCone[k].y * (cone * 1.7 / (.5 + q * .55) * exp(-q * .03) + halo);
            }
            for (int k = 0; k < ${N}; k++) {
              vec3 d = p - uPlace[k] - vec3(0., 1., 0.);
              lit += uStrip[k] * uActive[k] * (1. - .85 * uDim[k]) * .085 / (.9 + dot(d, d) * dot(d, d) * .22);
            }
            vec3 c = p - vec3(${CORE.map((v) => v.toFixed(2)).join(', ')});
            c.y *= .7;
            lit += uCoreColor * uCore * .5 / (.35 + dot(c, c)) * smoothstep(-.6, .5, c.z);
            vec3 b = p - vec3(-1.5, -.8, 11.6);
            lit += uBasinColor * uBasin * .16 / (.8 + dot(b, b));
            float pass = exp(-density * dt);
            light += seen * (1. - pass) * lit * (.35 + .65 * uArrive) * uWake;
            seen *= pass;
          }
          gl_FragColor = vec4(light, 1. - seen);
        }`,
    })
    const lay = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { tAir: { value: air.texture }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
      // the grain of the steps repeats every four pixels, so sixteen of them together are smooth
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tAir;
        uniform vec2 uTexel;
        void main() {
          vec4 c = vec4(0.);
          for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++)
            c += texture2D(tAir, vUv + (vec2(x, y) - 1.) * 1.35 * uTexel);
          gl_FragColor = c / 9.;
        }`,
    })
    const scene = new THREE.Scene()
    const triangle = TRIANGLE()
    const quad = new THREE.Mesh(triangle, march)
    quad.frustumCulled = false
    scene.add(quad)
    const apart = new THREE.Scene()
    apart.add(new THREE.Mesh(triangle, march), new THREE.Mesh(triangle, depthMaterial))
    return { apart, depthMaterial, solid, air, march, lay, scene, triangle, camera: new THREE.OrthographicCamera(), size: new THREE.Vector2() }
  }, [world, start])
  useEffect(() => {
    world.apart.add(parts.apart)
    return () => { world.apart.delete(parts.apart) }
  }, [world, parts])
  useEffect(() => () => {
    for (const p of [parts.depthMaterial, parts.air, parts.march, parts.lay, parts.triangle]) p.dispose()
  }, [parts])
  useEffect(() => {
    if (!geometry) return
    const mesh = new THREE.Mesh(geometry, parts.depthMaterial)
    mesh.frustumCulled = false
    parts.solid.add(mesh)
    return () => { parts.solid.remove(mesh) }
  }, [geometry, parts])

  useFrame(({ camera }) => {
    if (!active || !world.awake) return
    const f = frame.current
    const quality = BASE_QUALITY[f.quality]
    gl.getDrawingBufferSize(parts.size)
    const w = Math.max(2, Math.ceil(parts.size.x / quality.fogScale))
    const h = Math.max(2, Math.ceil(parts.size.y / quality.fogScale))
    if (parts.air.width !== w || parts.air.height !== h) {
      parts.air.setSize(w, h)
      world.depth.setSize(w, h)
    }
    const { march, lay } = parts
    const shadow = world.moon.shadow
    const map = shadow.map?.depthTexture ?? null
    const withShadow = f.quality > 1 ? 1 : 0
    if (march.defines.STEPS !== quality.fogSteps || march.defines.SHADOW !== withShadow) {
      march.defines.STEPS = quality.fogSteps
      march.defines.SHADOW = withShadow
      march.needsUpdate = true
    }
    const d = world.uniforms.uDawn.value
    const u = march.uniforms
    u.uShadow.value = withShadow ? map : null
    u.uShadowMatrix.value.copy(shadow.matrix)
    u.uUnproject.value.copy(camera.projectionMatrix).invert().premultiply(camera.matrixWorld)
    u.uEye.value.setFromMatrixPosition(camera.matrixWorld)
    u.uDensity.value = FOG.night.low + (FOG.dawn.low - FOG.night.low) * d
    lay.uniforms.uTexel.value.set(1 / w, 1 / h)

    const before = gl.getRenderTarget()
    gl.setRenderTarget(world.depth)
    gl.clear()
    gl.render(parts.solid, camera)
    gl.setRenderTarget(parts.air)
    gl.render(parts.scene, parts.camera)
    gl.setRenderTarget(before)
  }, -0.4)

  return <mesh geometry={parts.triangle} material={parts.lay} renderOrder={12} frustumCulled={false} raycast={() => null} />
})
