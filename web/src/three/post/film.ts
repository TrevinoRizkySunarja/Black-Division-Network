import { Effect } from 'postprocessing'
import { Uniform, type WebGLRenderer } from 'three'

/**
 * ACES film tone mapping, the same curve as the film on the homepage (worlds/engine/shaders.ts, FINAL): part of the
 * colour's own ratio is kept, so the lights of the departments keep their hue while highlights roll off like film.
 */
export class FilmTone extends Effect {
  constructor() {
    super('FilmTone', /* glsl */ `
      uniform float exposure;
      vec3 fitted(vec3 v) { return (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); }
      vec3 aces(vec3 c) {
        c = vec3(dot(vec3(.59719, .35458, .04823), c), dot(vec3(.07600, .90834, .01566), c), dot(vec3(.02840, .13383, .83777), c));
        c = fitted(c);
        return max(vec3(dot(vec3(1.60475, -.53108, -.07367), c), dot(vec3(-.10208, 1.10813, -.00605), c), dot(vec3(-.00327, -.07276, 1.07602), c)), 0.);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = max(inputColor.rgb, 0.) * exposure;
        float peak = max(max(c.r, max(c.g, c.b)), 1e-5);
        float grey = dot(c, vec3(.2126, .7152, .0722));
        outputColor = vec4(min(mix(aces(max(mix(vec3(grey), c, 1.1), 0.)), c / peak * aces(vec3(peak)).g, .6), 1.), inputColor.a);
      }`, { uniforms: new Map([['exposure', new Uniform(1)]]) })
  }

  update(renderer: WebGLRenderer) {
    this.uniforms.get('exposure')!.value = renderer.toneMappingExposure
  }
}
