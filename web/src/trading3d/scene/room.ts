import * as THREE from 'three'
import { NOISE } from '../../worlds/engine/shaders'
import { down, up } from './look'

/** Night, fog and one light behind the prices. Drawn over the whole picture, so it has no edge. */
export class Night {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  readonly uniforms = {
    uSize: { value: new THREE.Vector2(1, 1) }, uCentre: { value: new THREE.Vector2(0.6, 0.55) }, uHorizon: { value: 0.3 }, uTime: { value: 0 },
    uGlow: { value: up.clone() }, uPower: { value: 1 }, uTurn: { value: 0 },
  }

  constructor() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }',
      fragmentShader: `uniform vec2 uSize, uCentre; uniform float uHorizon, uTime, uPower, uTurn; uniform vec3 uGlow;
        ${NOISE}
        void main() {
          vec2 uv = gl_FragCoord.xy / uSize; float aspect = uSize.x / uSize.y;
          vec2 q = (uv - uCentre) * vec2(aspect, 1.);
          vec2 drift = vec2(uTurn * 1.6 + uTime * .012, uTime * -.006);
          float haze = fbm2(q * 1.7 + drift);
          float fine = fbm2(q * 4.6 - drift * 1.7 + 9.);
          float glow = exp(-dot(q * vec2(.75, 1.25), q * vec2(.75, 1.25)) * 2.6);
          float up_ = uv.y - uHorizon;
          float bank = exp(-pow(max(up_, 0.) * 7., 1.2)) * smoothstep(-.03, .02, up_);
          vec3 col = vec3(.0022, .0028, .0026);
          col += uGlow * (glow * glow * (.008 + .13 * haze * haze * haze) + bank * (.01 + .1 * haze * fine) * (.25 + glow)) * uPower;
          // one cold lamp, high on the right
          vec2 lamp = (uv - vec2(.96, 1.1)) * vec2(aspect, 1.);
          col += vec3(.45, .62, .7) * exp(-length(lamp) * 2.6) * (.012 + .03 * haze);
          gl_FragColor = vec4(col, 1.);
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -20
  }

  /** -1 lost, 0 nothing told yet, 1 won: the only moment the room takes sides, after the words have. */
  mood(side: number) {
    this.uniforms.uGlow.value.copy(up).lerp(down, Math.max(0, -side))
    this.uniforms.uPower.value = 1 + Math.abs(side) * 0.5
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Black water: the stage comes back in it, broken by a slow swell. */
export class Floor {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  readonly uniforms = {
    tStage: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
    uGlow: { value: up.clone() }, uNear: { value: 10 }, uFar: { value: 40 }, uShare: { value: 1 },
  }

  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(260, 160).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, uniforms: this.uniforms, fog: false,
      vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vWorld; uniform sampler2D tStage; uniform vec2 uSize; uniform vec3 uGlow; uniform float uTime, uNear, uFar, uShare;
        ${NOISE}
        void main() {
          vec2 uv = gl_FragCoord.xy / uSize;
          vec3 way = cameraPosition - vWorld; float far = length(way); way /= far;
          vec2 p = vWorld.xz;
          // wet in places: smooth pools between rougher stone
          float pool = smoothstep(.34, .62, fbm2(p * .32 + 4.));
          vec2 swell = vec2(vn2(p * vec2(1.6, 3.4) + uTime * .22) - .5, vn2(p * vec2(1.9, 4.2) - uTime * .17 + 7.) - .5);
          // far away the swell is too small to see
          swell *= 14. / (14. + far);
          float rough = mix(.016, .006, pool);
          vec3 back = vec3(0.);
          // light on wet stone is drawn out towards you; every pixel looks at other places, so no copies show
          float dot_ = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          float sum = 0.;
          for (int i = 0; i < 10; i++) {
            float k = (float(i) + dot_) / 10. - .35;
            float weight = exp(-k * k * 5.);
            back += min(vec3(.8), texture2D(tStage, clamp(uv + swell * vec2(.006, .02) + vec2((h11(float(i) + dot_ * 9.) - .5) * rough * .5, k * rough * 7.), .002, .998)).rgb) * weight;
            sum += weight;
          }
          back /= sum;
          float fresnel = mix(.18, 1., pow(1. - max(way.y, 0.), 3.));
          vec3 col = back * fresnel * mix(.5, .85, pool) * uShare;
          col += uGlow * (.0022 * vn2(p * 7.) + .03 * pow(1. - max(way.y, 0.), 9.)) * (.3 + pool);
          float gone = smoothstep(uNear, uFar, far);
          gl_FragColor = vec4(col, 1. - gone);
        }`,
    }))
    this.mesh.renderOrder = -10
    this.mesh.frustumCulled = false
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose() }
}

/** Low fog that drifts between the candles, in a few large sheets. */
export class Fog {
  readonly group = new THREE.Group()
  private material: THREE.ShaderMaterial
  private sheet = new THREE.PlaneGeometry(1, 1)
  private uniforms = { uTime: { value: 0 }, uGlow: { value: up.clone() }, uPower: { value: 1 } }

  constructor() {
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.uniforms, fog: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying vec3 vWorld; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vUv; varying vec3 vWorld; uniform float uTime, uPower; uniform vec3 uGlow;
        ${NOISE}
        void main() {
          float n = fbm2(vWorld.xy * vec2(.22, .55) + vec2(uTime * .06 + vWorld.z, -uTime * .015));
          float a = smoothstep(.3, .8, n) * exp(-vUv.y * 3.4) * smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x) * smoothstep(0., .1, vUv.y);
          gl_FragColor = vec4(mix(uGlow, vec3(.6, .75, .75), .5) * a * .05 * uPower, 1.);
        }`,
    })
    for (const z of [-5, -2.2, 1.6]) {
      const mesh = new THREE.Mesh(this.sheet, this.material)
      mesh.position.z = z
      mesh.renderOrder = 5
      this.group.add(mesh)
    }
  }

  update(time: number, floor: number, x: number, width: number, glow: THREE.Color) {
    this.uniforms.uTime.value = time
    this.uniforms.uGlow.value.copy(glow)
    for (const mesh of this.group.children) {
      mesh.scale.set(width * 2.6, 4.2, 1)
      mesh.position.set(x, floor + 2.05, mesh.position.z)
    }
  }

  dispose() { this.sheet.dispose(); this.material.dispose() }
}
