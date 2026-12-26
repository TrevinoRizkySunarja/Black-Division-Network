import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { WATER_LEVEL } from '../layout'
import { DETAIL } from './detail'
import type { FrameRef } from './frame'
import type { Mirror } from './useReflection'
import type { World } from './world'

/**
 * Black water: a mirror that long ripples pull apart, moon glitter, and light from the lamps under the slipway.
 * It meets the rock softly, because it knows how deep it is (the depth picture the air uses).
 */
export const Water = memo(function Water({ frame, world, mirror }: { frame: FrameRef; world: World; mirror: Mirror }) {
  const parts = useMemo(() => {
    const own = {
      tMirror: { value: mirror.target.texture }, uMirrorMatrix: { value: mirror.matrix },
      tDepth: { value: world.depth.depthTexture }, uNearFar: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2() },
    }
    const material = new THREE.ShaderMaterial({
      uniforms: { ...world.uniforms, ...own },
      vertexShader: /* glsl */ `
        uniform mat4 uMirrorMatrix;
        varying vec3 vWorld;
        varying vec4 vMirror;
        varying float vDepth;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.);
          vWorld = w.xyz;
          vMirror = uMirrorMatrix * w;
          vec4 mv = viewMatrix * w;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform mediump sampler2DArray uDetail;
        uniform sampler2D tMirror;
        uniform highp sampler2D tDepth;
        uniform vec2 uNearFar, uSize;
        uniform float uTime, uDawn, uBasin, uArrive;
        uniform vec3 uMoonDir, uMoonColor, uAirColor, uBasinColor, uBasinAt[2];
        varying vec3 vWorld;
        varying vec4 vMirror;
        varying float vDepth;
        vec2 ripple(vec2 uv) { return texture(uDetail, vec3(uv, ${DETAIL.water}.)).rg - .5; }
        void main() {
          vec3 toEye = cameraPosition - vWorld;
          float dist = length(toEye);
          vec3 eye = toEye / dist;
          vec2 p = vWorld.xz;
          // slow long water, small wind on top; both calm down in the lee of the slipway
          vec2 slope = ripple(p * .043 + vec2(uTime * .0032, uTime * .0045)) * 1.0
            + ripple(p.yx * .117 - vec2(uTime * .0075, uTime * .0052)) * .7
            + ripple(p * .39 + vec2(-uTime * .021, uTime * .017)) * .5;
          float gust = smoothstep(.3, .7, texture(uDetail, vec3(p * .011 + uTime * .0012, ${DETAIL.water}.)).b);
          slope *= mix(.35, 1., gust);
          vec3 n = normalize(vec3(slope.x * .22, 1., slope.y * .22));

          float facing = clamp(dot(n, eye), 0., 1.);
          float fresnel = .025 + .975 * pow(1. - facing, 5.);
          vec2 muv = vMirror.xy / vMirror.w;
          vec2 shake = slope * vec2(.028, .085) * (1. / (1. + dist * .02));
          float blur = clamp(.6 + dist * .035, .6, 3.2) + gust;
          vec3 image = textureLod(tMirror, clamp(muv + shake, .002, .998), blur).rgb * .4
            + textureLod(tMirror, clamp(muv + shake * 1.9 + vec2(0., .012), .002, .998), blur + .6).rgb * .32
            + textureLod(tMirror, clamp(muv + shake * 2.6 - vec2(0., .016), .002, .998), blur + 1.2).rgb * .28;
          vec3 c = min(image, vec3(5.)) * mix(.1, 1., fresnel) * 1.15;

          // the moon lies broken on the water
          vec3 r = reflect(-eye, normalize(vec3(slope.x * .5, 1., slope.y * .5)));
          float shine = max(dot(r, uMoonDir), 0.);
          c += uMoonColor * (pow(shine, 900.) * 5. + pow(shine, 60.) * .035) * (1. - uDawn * .4);

          // light under water: two lamps in the slipway, soft, green and moving
          for (int i = 0; i < 2; i++) {
            vec2 d = p + slope * .5 - uBasinAt[i].xz;
            float web = texture(uDetail, vec3(p * .23 + vec2(uTime * .021, uTime * .013), ${DETAIL.caustic}.)).b;
            c += uBasinColor * uBasin * (exp(-dot(d, d) * 1.1) * .55 + exp(-dot(d, d) * .16) * (.05 + .3 * web)) * (1. - fresnel);
          }
          c += vec3(.0012, .0022, .0028) * (1. + 6. * uDawn);

          // where the water is shallow it lets the rock through and carries a thin line of foam
          float shore = 1.;
          if (uNearFar.x > 0.) {
            float z = texture2D(tDepth, gl_FragCoord.xy / uSize).r;
            float behind = uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x));
            float deep = max(0., behind - vDepth) * max(eye.y, .06) * 1.2;
            float line = smoothstep(.16, .0, deep + (texture(uDetail, vec3(p * .3 + uTime * .006, 0.)).b - .5) * .22);
            c += uMoonColor * line * .012 + line * uAirColor * .5;
            shore = smoothstep(.0, .1, deep);
          }
          c = mix(c, uAirColor, smoothstep(26., 150., dist));
          gl_FragColor = vec4(c, mix(.55, 1., shore));
        }`,
      transparent: true,
    })
    const shape = new THREE.CircleGeometry(150, 48).rotateX(-Math.PI / 2).translate(0, WATER_LEVEL, 0)
    return { own, material, shape }
  }, [world, mirror])
  useEffect(() => () => {
    parts.material.dispose()
    parts.shape.dispose()
  }, [parts])

  useFrame(({ camera, gl }) => {
    const eye = camera as THREE.PerspectiveCamera
    parts.own.uNearFar.value.set(world.arrived && frame.current.quality > 0 ? eye.near : 0, eye.far)
    gl.getDrawingBufferSize(parts.own.uSize.value)
  }, -0.2)

  return <mesh geometry={parts.shape} material={parts.material} renderOrder={2} frustumCulled={false} raycast={() => null} />
})
