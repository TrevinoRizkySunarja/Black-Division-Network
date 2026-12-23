import { Effect } from 'postprocessing'
import { Uniform, type WebGLRenderer } from 'three'

/**
 * Khronos Neutral tone mapping without its toe. The original subtracts up to 0.04 from every channel to undo
 * specular haze on product shots. In a night scene that is most of the signal: it crushes the stone to black and
 * tints the dark sky olive. The highlight roll-off, which keeps the hues of the lit parts, is unchanged.
 */
export class NeutralNight extends Effect {
  constructor() {
    super('NeutralNight', /* glsl */ `
      uniform float exposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.) * exposure;
        float peak = max(c.r, max(c.g, c.b));
        const float start = .76;
        if (peak > start) {
          float d = 1. - start;
          float squeezed = 1. - d * d / (peak + d - start);
          c *= squeezed / peak;
          c = mix(c, vec3(squeezed), 1. - 1. / (.15 * (peak - squeezed) + 1.));
        }
        outputColor = vec4(c, inputColor.a);
      }`, { uniforms: new Map([['exposure', new Uniform(1)]]) })
  }

  update(renderer: WebGLRenderer) {
    this.uniforms.get('exposure')!.value = renderer.toneMappingExposure
  }
}
