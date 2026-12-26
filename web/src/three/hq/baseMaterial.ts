import * as THREE from 'three'
import { CORE, DECKS, DEPARTMENTS, WATER_LEVEL } from '../layout'
import { BAKED, MAT, PART, PARTS, SURFACE, color, glow } from '../materials'
import { DETAIL } from './detail'
import { PACKET } from './glsl'
import plan from './plan.json'
import type { World } from './world'

const N = DEPARTMENTS.length
const f = (n: number) => n.toFixed(4)
const vec = (p: readonly number[]) => `vec3(${p.map(f).join(', ')})`
const is = (...names: (keyof typeof PART)[]) => `(${names.map((n) => `part == ${PART[n]}`).join(' || ')})`

/** Things that move in the model: decks of the open module, the turning dish, the craft on the swell. */
export const MOVE_PARS = /* glsl */ `
attribute vec4 aId; // module, deck, part
uniform float uLift[${DECKS}];
uniform float uFocus, uTime;
vec3 moved(vec3 p) {
  if (abs(aId.x - uFocus) < .5) p.y += uLift[int(aId.y + .5)];
  if (abs(aId.x - 10.) < .5) {
    float a = .7 * sin(uTime * .11);
    vec2 q = p.xz - vec2(2.35, -3.75);
    p.xz = vec2(2.35, -3.75) + vec2(q.x * cos(a) + q.y * sin(a), q.y * cos(a) - q.x * sin(a));
  }
  if (abs(aId.x - 11.) < .5) p.y += (.012 * sin(uTime * .9) + .006 * sin(uTime * 1.7 + 1.)) * smoothstep(9., 12.5, p.z);
  return p;
}
`

/** One material for the whole base. What a surface is comes from the model, how it looks from small tables. */
export function createBaseMaterial(world: World, taps: number, caustics: number): THREE.MeshStandardMaterial {
  const names = Object.keys(PART) as (keyof typeof PART)[]
  const table = names.map((n) => SURFACE[n] ?? (['#0A0B0C', 0.6, 0] as [string, number, number]))
  const tent = plan.tent.at
  const turn = (plan.tent.face * Math.PI) / 180
  const extra = {
    uPartColor: { value: table.map((t) => color(t[0])) },
    uPartSurface: { value: table.map((t) => new THREE.Vector2(t[1], t[2])) },
    uTrimColor: { value: color(MAT.trim.color) },
    uAmber: { value: color(MAT.pending.color) },
    uLineColor: { value: color(MAT.conduitLine.color) },
    uOptic: { value: glow(MAT.optic.color, MAT.optic.glow) },
    uBeacon: { value: glow(MAT.beacon.color, MAT.beacon.glow) },
    uPad: { value: glow(MAT.pad.color, MAT.pad.glow) },
    /** the wet deck: a mirror of its own */
    uMirror: { value: null as THREE.Texture | null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    uMirrorOn: { value: 0 },
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 })
  material.userData.extra = extra
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, world.uniforms, extra)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        ${MOVE_PARS}
        attribute vec4 aLight;
        uniform mat4 uMirrorMatrix;
        flat varying vec3 vId;
        varying vec4 vLight;
        varying vec3 vWorld;
        varying vec4 vMirror;
        varying float vRest;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vRest = position.y;
        transformed = moved(transformed);
        vId = aId.xyz; vLight = aLight;
        vWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
        vMirror = uMirrorMatrix * vec4(vWorld, 1.);`)
    const shadows = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
      /shadow = \(\s*texture\([\s\S]*?\) \* 0\.2;/,
      `shadow = 0.;
       for (int i = 0; i < ${taps}; i++) shadow += texture(shadowMap, vec3(shadowCoord.xy + vogelDiskSample(i, ${taps}, phi) * radius, shadowCoord.z));
       shadow /= ${f(taps)};`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', shadows)
      .replace('#include <common>', /* glsl */ `#include <common>
        flat varying vec3 vId;
        varying vec4 vLight;
        varying vec3 vWorld;
        varying vec4 vMirror;
        varying float vRest;
        uniform mediump sampler2DArray uDetail;
        uniform sampler2D uMirror;
        uniform float uMirrorOn;
        uniform vec3 uPartColor[${PARTS}];
        uniform vec2 uPartSurface[${PARTS}];
        uniform float uActive[${N}], uDim[${N}], uTrim[${N}], uPending[${N}], uHatch[${N}];
        uniform vec3 uStrip[${N}], uPlace[${N}];
        uniform vec3 uTrimColor, uAmber, uLineColor, uOptic, uBeacon, uPad, uWarm, uCoreColor, uLampColor, uBasinColor, uRimColor, uMoonDir, uMoonColor, uCentre;
        uniform float uFocus, uTime, uDawn, uOpen, uCore, uLamp, uBasin, uArrive, uPulse;
        ${PACKET}
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        vec4 detail(vec2 uv, float layer) { return texture(uDetail, vec3(uv, layer)); }
        /** light through moving water, two sheets of it */
        float caustic(vec2 uv) {
          float a = detail(uv + vec2(uTime * .021, uTime * .013), ${f(DETAIL.caustic)}).b;
          ${caustics > 1 ? `float b = detail(uv * 1.31 + vec2(.4 - uTime * .017, uTime * .019), ${f(DETAIL.caustic)}).b; a = min(a, b) * 1.7;` : ''}
          return a;
        }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        int module = int(vId.x + .5);
        int part = int(vId.z + .5);
        if (${is('trim')} && uTrim[module] < .01) discard;
        if (${is('collar')} && uPending[module] < .01) discard;
        // a mirror looks from under its own surface: it gets the cheap version
        bool mirrored = cameraPosition.y < ${f(WATER_LEVEL / 2)};
        vec3 flatN = inverseTransformDirection(normalize(vNormal), viewMatrix);
        if (!gl_FrontFacing) flatN = -flatN;
        vec3 an = abs(flatN);
        float up0 = an.y;
        vec3 along, across;
        vec2 uvw;
        if (an.y > an.x && an.y > an.z) { uvw = vWorld.xz; along = vec3(1, 0, 0); across = vec3(0, 0, 1); }
        else if (an.x > an.z) { uvw = vec2(vWorld.z, vRest); along = vec3(0, 0, 1); across = vec3(0, 1, 0); }
        else { uvw = vec2(vWorld.x, vRest); along = vec3(1, 0, 0); across = vec3(0, 1, 0); }
        bool rock = ${is('rock')}, stone = ${is('concrete', 'deck', 'mark')}, soft = ${is('canvas', 'cloth', 'tarp')};
        float layer = rock ? ${f(DETAIL.rock)} : stone ? ${f(DETAIL.concrete)} : soft ? ${f(DETAIL.cloth)} : ${f(DETAIL.steel)};
        float scale = rock ? .37 : stone ? .41 : soft ? 2.1 : .62;
        // basalt breaks across the column, never the same twice
        vec2 shift = rock ? vec2(hash(floor(vWorld.xz * .74)), hash(floor(vWorld.zx * .74) + 7.)) : vec2(0.);
        vec4 fine = detail(uvw * scale * (rock && up0 < .5 ? vec2(.7, 1.25) : vec2(1.)) + shift, layer);
        vec4 broad = detail(vWorld.xz * .085 + vRest * .06, ${f(DETAIL.rock)});
        float ao = vLight.r * vLight.r;
        // height above the water line, for the dark wet band and the light from below
        float above = vWorld.y - ${f(WATER_LEVEL)};
        float up = smoothstep(.75, .97, flatN.y);
        float wet = rock ? .35 + .65 * smoothstep(.9, .1, above) : stone ? .4 : .25;
        float puddle = (stone ? smoothstep(.44, .56, broad.b * .75 + fine.a * .25) : rock ? smoothstep(.5, .7, broad.a) * .5 : 0.) * up;
        float worn = soft || rock || stone || part == 4 ? 0. : smoothstep(.72, .66, fine.b);
        vec3 paint = uPartColor[part];
        paint *= .62 + .76 * mix(fine.a, broad.b, .4);
        if (rock) paint *= mix(.55, 1.25, smoothstep(.25, .75, fine.b));
        paint = mix(paint, vec3(.23, .22, .2), worn * .32);
        // rust and salt run down from the seams
        if (stone || ${is('steel')}) paint *= 1. - .35 * smoothstep(.45, .75, detail(vec2(uvw.x * .5, uvw.y * .06), 1.).a) * (1. - up);
        if (${is('mark')}) { if (fine.a < .52) paint = uPartColor[${PART.deck}] * .8; }
        paint *= 1. - .5 * wet * (1. - puddle * .3);
        // the wall behind the base stays behind it
        if (rock) paint *= mix(1., mix(.42, .3, uDawn), smoothstep(-3.5, -7., vWorld.z));
        float dimmed = module < ${N} ? 1. - .78 * uDim[min(module, ${N - 1})] : 1. - .45 * uOpen;
        diffuseColor.rgb = paint;`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = uPartSurface[part].x * mix(.72, 1.2, fine.a);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * .62, wet);
        roughnessFactor = clamp(mix(roughnessFactor, .07, puddle), .05, 1.);`)
      .replace('#include <metalnessmap_fragment>', /* glsl */ `
        float metalnessFactor = mix(uPartSurface[part].y, .9, worn * .7);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 slope = (fine.rg - .5) * 2. * (rock ? 1.05 : stone ? .5 : soft ? .7 : part == 4 ? .16 : .3) * (1. - puddle * .93);
        if (rock || stone) slope += (detail(uvw * scale * 3.7, layer).rg - .5) * (rock ? .45 : .22) * (1. - puddle);
        float far = 1. / (1. + dot(vViewPosition, vViewPosition) * .0009);
        vec3 bumpN = normalize(flatN + (along * slope.x + across * slope.y) * mix(.45, 1., far));
        normal = normalize((viewMatrix * vec4(bumpN, 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        vec3 eye = normalize(cameraPosition - vWorld);
        float on = module < ${N} ? uActive[module] : 0.;
        float breath = 1.;
        if (${is('strip')}) {
          float climb = smoothstep(vRest * .12, vRest * .12 + .35, on * 1.3);
          float hatch = mix(1., step(.5, fract((vRest + vWorld.x) * 9.)), uHatch[module]);
          totalEmissiveRadiance = uStrip[module] * hatch * (.04 + .96 * climb);
        } else if (${is('glass')}) {
          vec2 cell = floor(uvw * vec2(4.3, 5.));
          float room = hash(cell + float(module) * 7.);
          float lit = step(.38, room) * (.35 + .65 * fract(room * 13.));
          totalEmissiveRadiance = uWarm * lit * (module < ${N} ? .1 + 1.25 * on : 1.) * (.8 + .4 * fine.b);
        } else if (${is('slit')}) {
          float bay = hash(floor(vec2(vWorld.x * 3.1, vRest)));
          totalEmissiveRadiance = uWarm * (.35 + .95 * uCore) * (.35 + .9 * bay);
        } else if (${is('core')}) {
          totalEmissiveRadiance = uCoreColor * (.12 + ${f(MAT.coreColumn.glow)} * uCore) * (.9 + .1 * sin(vRest * 9. - uTime * 1.3))
            // tubes behind frosted glass, in panels
            * mix(.16, 1., pow(.5 + .5 * cos((vWorld.x + vWorld.z * .3) * 26.), 1.6)) * mix(.3, 1., smoothstep(.0, .025, abs(fract(vRest * 1.35) - .5)));
        } else if (${is('lamp')}) {
          totalEmissiveRadiance = uLampColor * ${f(MAT.lamp.glow)} * uLamp;
        } else if (${is('basin')}) {
          totalEmissiveRadiance = uBasinColor * 3. * uBasin;
        } else if (${is('pad')}) {
          totalEmissiveRadiance = uPad * (.55 + .45 * smoothstep(.3, 1., sin(uTime * 1.1 - atan(vWorld.z - 7.1, vWorld.x - 7.6) * 2.)));
        } else if (${is('optic')}) {
          totalEmissiveRadiance = uOptic;
        } else if (${is('beacon')}) {
          totalEmissiveRadiance = uBeacon * (.06 + .94 * smoothstep(.55, 1., sin(uTime * 1.05)));
        } else if (${is('trim')}) {
          totalEmissiveRadiance = uTrimColor * uTrim[module];
        } else if (${is('collar')}) {
          totalEmissiveRadiance = uAmber * uPending[module];
        } else if (${is('inlight')}) {
          totalEmissiveRadiance = uWarm * (.05 + 1.1 * uOpen * step(abs(vId.x - uFocus), .5));
        } else if (${is('floor')}) {
          vec2 q = vWorld.xz - uCentre.xz;
          float grid = smoothstep(.0, .012, min(abs(fract(uvw.x * 5.) - .5), abs(fract(uvw.y * 5.) - .5)) * .2);
          totalEmissiveRadiance = uWarm * .22 * uOpen * exp(-dot(q, q) * 1.6) * mix(.4, 1., grid);
        } else if (${is('line')}) {
          // data runs through the trays, from the command post to the module
          float s = length(vWorld.xz - vec2(${f(CORE[0])}, ${f(CORE[2])})) / length(uPlace[module].xz - vec2(${f(CORE[0])}, ${f(CORE[2])}));
          float front = smoothstep(s, s + .08, on * 1.08);
          float run = packet(s, uTime * .22 + float(module) * .37, .12);
          float power = ${f(MAT.conduitLine.idle)} + front * (.16 + ${f(MAT.conduitLine.flow)} * run);
          if (abs(uPulse - float(module)) < .5) power = .7 + ${f(MAT.conduitLine.pulse)} * packet(s, uTime * .8, .22);
          totalEmissiveRadiance = uLineColor * power;
        }`)
      .replace('#include <aomap_fragment>', /* glsl */ `
        // baked in Blender: how much sky a corner sees, and what the lamps, strips and gate give it
        reflectedLight.indirectDiffuse *= ao;
        reflectedLight.indirectSpecular *= mix(ao, 1., .12) * mix(1., .55, uOpen);
        vec3 tint = vec3(0.);
        if (module < ${N}) tint = uStrip[module] * uActive[module];
        else if (vLight.b > .02) {
          float sum = 0.;
          for (int i = 0; i < ${N}; i++) {
            vec3 d = vWorld - uPlace[i] - vec3(0., .8, 0.);
            float w = 1. / pow(dot(d, d) + .05, 2.5);
            tint += uStrip[i] * uActive[i] * w; sum += w;
          }
          tint /= sum;
        }
        vec3 baked = vLight.g * vLight.g * ${f(BAKED.lamps)} * uLampColor * uLamp * 1.5
          + vLight.b * vLight.b * ${f(BAKED.strips)} * tint * 1.15
          + vLight.a * vLight.a * ${f(BAKED.core)} * uCoreColor * uCore * .85;
        baked *= .82 + .36 * (fine.b * 2. - .5);
        if (${is('canvas')}) baked *= .3; // it glows from the inside, not from the lamps
        if (part == 4) baked *= .22; // the craft keeps its black
        reflectedLight.indirectDiffuse += baked * diffuseColor.rgb;
        // wet surfaces return a soft share of it as shine
        reflectedLight.indirectSpecular += baked * .035 * (1. - roughnessFactor) * (1. + 6. * pow(1. - saturate(dot(bumpN, eye)), 4.));

        // light from under the water plays over everything near the slipway
        vec3 toBasin = vWorld - vec3(-1.5, ${f(WATER_LEVEL)}, 11.6);
        float reach = exp(-dot(toBasin.xz, toBasin.xz) * .055) * exp(-max(above, 0.) * 1.15) * uBasin;
        if (reach > .004) {
          float moving = caustic(vec2(vWorld.x + vWorld.y * .6, vWorld.z + vWorld.y * .8) * .23);
          reflectedLight.indirectDiffuse += uBasinColor * reach * (.14 + 8. * moving) * (.4 + .6 * saturate(1. - bumpN.y)) * (diffuseColor.rgb + .012);
        }

        // cloth with a lamp behind it: light comes through, less where it is thick, folded or shaded by the person inside
        if (${is('canvas')}) {
          vec3 lamp = vec3(${f(tent[0])}, ${f(tent[1] + 0.62)}, ${f(tent[2])});
          vec3 d = vWorld - lamp;
          vec2 q = vec2(d.x * ${f(Math.cos(turn))} - d.z * ${f(Math.sin(turn))}, d.x * ${f(Math.sin(turn))} + d.z * ${f(Math.cos(turn))});
          float seam = smoothstep(.0, .035, abs(fract(q.y * .75 + .5) - .5) * 1.33) * smoothstep(.0, .02, abs(abs(q.x) - .33));
          float thick = mix(.45, 1., seam) * mix(.72, 1.15, fine.b) * smoothstep(-.05, .22, vRest);
          // someone stands between the lamp and the cloth
          vec3 man = vec3(${f(-0.42)}, -.42, ${f(0.3)});
          vec3 ray = normalize(vec3(q.x, d.y, q.y));
          vec2 a = normalize(ray.xz + 1e-4);
          float miss = abs(a.x * man.z - a.y * man.x) * step(0., dot(a, man.xz));
          float tall = smoothstep(.02, -.03, d.y / max(length(q), .05) * length(man.xz) - .02);
          float body = 1. - .72 * smoothstep(.13, .06, miss + (1. - step(0., dot(a, man.xz))) * 9.) * tall;
          float fall = 1. / (.22 + dot(d, d));
          float through = .55 + .45 * pow(saturate(dot(-eye, normalize(lamp - vWorld))) , 2.);
          reflectedLight.indirectDiffuse += uLampColor * uLamp * min(thick * body * through * fall, .85) * vec3(1., .74, .46) * .72;
          reflectedLight.directDiffuse *= .3;
          reflectedLight.directDiffuse += uMoonColor * .05 * saturate(dot(-bumpN, uMoonDir) + .4) * diffuseColor.rgb;
        }
        if (${is('tarp')} && module > 8) {
          // a tarp is thin too: the lamps shine a little way in from the lit side
          reflectedLight.indirectDiffuse += baked * vec3(.30, .30, .18) * .35 * saturate(1. - bumpN.y);
        }

        #ifdef USE_ENVMAP
        // the wet deck: its own mirror image, broken by the concrete, sharp in the puddles
        if (${is('deck')} && !mirrored && uMirrorOn > .5 && abs(vWorld.y) < .02) {
          vec2 muv = vMirror.xy / vMirror.w + slope * vec2(.012, .03);
          float blur = mix(3.6, .4, puddle);
          vec3 image = textureLod(uMirror, clamp(muv, .002, .998), blur).rgb * .5
            + textureLod(uMirror, clamp(muv + vec2(0., .012) * blur, .002, .998), blur + .7).rgb * .25
            + textureLod(uMirror, clamp(muv - vec2(0., .012) * blur, .002, .998), blur + .7).rgb * .25;
          float grazing = pow(1. - saturate(dot(flatN, eye)), 3.);
          reflectedLight.indirectSpecular = min(image, vec3(4.)) * mix(.06, 1., grazing) * mix(.45, 1.1, puddle) * mix(.5, 1., ao);
        }
        #endif`)
      .replace('#include <opaque_fragment>', /* glsl */ `
        // no lamp turns wet steel into a white patch
        totalSpecular = min(totalSpecular, vec3(1.1));
        outgoingLight = totalDiffuse + totalSpecular;
        // the edge that turns away from us catches the sky: this is what lifts a shape off the black
        float edge = pow(1. - saturate(dot(normalize(mix(flatN, bumpN, .5)), eye)), 4.);
        float back = .25 + .75 * smoothstep(-.35, .7, dot(flatN, normalize(uMoonDir + vec3(0., .25, -.55))));
        float rimmed = ${is('cloth')} ? 1.5 : module < ${N + 2} && !rock && !stone ? 1. : .35;
        // a sliver of the side of a column would be a line of light
        if (rock) rimmed *= mix(.04, 1., up);
        outgoingLight += uRimColor * edge * back * rimmed * (.35 + .65 * ao) * mix(.42, .8, uDawn);
        // the sliver of a triangle can hold a direction of no length; one such pixel would bloom like a star
        if (!(outgoingLight.r + outgoingLight.g + outgoingLight.b < 9.)) outgoingLight = vec3(0.);
        outgoingLight = outgoingLight * dimmed + totalEmissiveRadiance * mix(dimmed, 1., .15);
        // the base wakes up from the gate outwards
        float way = length(vWorld - ${vec(CORE)}) * .035;
        outgoingLight *= smoothstep(way, way + .35, uArrive * 1.7);
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `base-${taps}-${caustics}`
  return material
}

/** Only depth, for the moon's shadow. */
export function createBaseShadow(world: World): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, world.uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${MOVE_PARS}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = moved(transformed);')
  }
  return material
}

/** Only depth, for the air. */
export function createBaseDepth(world: World): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: world.uniforms, side: THREE.DoubleSide,
    vertexShader: `${MOVE_PARS}\nvoid main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(moved(position), 1.); }`,
    fragmentShader: 'void main() { gl_FragColor = vec4(1.); }',
  })
}
