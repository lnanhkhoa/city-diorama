import * as THREE from 'three';
import type { Surface } from '../weather/surface';

/**
 * How weather lies on a material. `ground` (the default for `mat()`): snow on
 * upward faces, wet darkening and puddles. `road`: the same, but snow only as
 * grey slush, like ploughed streets. `none`: untouched (people, vehicle paint,
 * screens, lit glass).
 */
export type SurfaceRole = 'ground' | 'road' | 'none';

/**
 * Procedural surface detail painted by the shader from world position: no
 * image, no UVs, no extra draw call (see `mat(color, { tex })`). It only
 * modulates the base colour, lightly, and fades out where a cell shrinks to a
 * couple of pixels, so a distant city still reads as flat colour.
 * Walls: `brick`, `stone` (ashlar blocks), `plaster`, `concrete` (panels),
 * `glass` (curtain-wall mullions and panes). Roofs, with courses following
 * each face's slope: `tile`, `slate`, `seam` (standing-seam metal). Ground:
 * `pavers`, `cobble`, `plank`, `asphalt`, `grass`, `sand`.
 */
export type Tex = 'brick' | 'stone' | 'plaster' | 'concrete' | 'glass' | 'tile' | 'slate' | 'seam' | 'pavers' | 'cobble' | 'plank' | 'asphalt' | 'grass' | 'sand';

/** Weather on every patched material, each 0..1; eased by `updateSurface`. Shared by reference, so no recompiles. */
export const surfaceUniforms = { uSnow: { value: 0 }, uWet: { value: 0 }, uIce: { value: 0 } };

/** Window/lamp glow level 0 (day) to 1 (deep night), set by `setCityLights`; shaders read it as a uniform. */
export const cityLight = { value: 0 };

const target: Omit<Surface, 'fog'> = { snow: 0, wet: 0, ice: 0 };
/** Full change per second: a whole switch blends over ~2 s. */
const RATE = 0.5;

/** Aim the surface layer at `s`; `immediate` jumps there (first frame of a scene). */
export function setSurface(s: Surface, immediate = false): void {
  target.snow = s.snow;
  target.wet = s.wet;
  target.ice = s.ice;
  if (immediate) {
    surfaceUniforms.uSnow.value = s.snow;
    surfaceUniforms.uWet.value = s.wet;
    surfaceUniforms.uIce.value = s.ice;
  }
}

const approach = (u: { value: number }, to: number, step: number) => {
  u.value = u.value < to ? Math.min(to, u.value + step) : Math.max(to, u.value - step);
};

/** Ease the uniforms toward the target; once per frame. */
export function updateSurface(dt: number): void {
  const step = RATE * dt;
  approach(surfaceUniforms.uSnow, target.snow, step);
  approach(surfaceUniforms.uWet, target.wet, step);
  approach(surfaceUniforms.uIce, target.ice, step);
}

/** GLSL literal of a colour in the working (linear) space, as `diffuseColor` is. */
export const glslColor = (c: THREE.ColorRepresentation) => {
  const { r, g, b } = new THREE.Color(c);
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
};

const SNOW = glslColor(0xf4f7fb);
const SLUSH = glslColor(0xb9bec4);
const SHEEN = glslColor(0xffc46b);

const FRAGMENT_HEAD = `uniform float uSnow;
uniform float uWet;
uniform float uCityLight;
varying vec3 vSurfWorld;
float surfHash(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
float surfNoise(vec2 x) {
  vec2 i = floor(x);
  vec2 f = x - i;
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(surfHash(i), surfHash(i + vec2(1.0, 0.0)), u.x), mix(surfHash(i + vec2(0.0, 1.0)), surfHash(i + vec2(1.0)), u.x), u.y);
}
// Joint line of half-width w around every integer of x; f is x's screen-space footprint, for antialiasing.
float texJoint(float x, float f, float w) { return 1.0 - smoothstep(w, w + f + 0.0001, 0.5 - abs(fract(x) - 0.5)); }
// 1 while a cell spans several pixels, 0 once it is down to about two.
float texFade(vec2 f) { return 1.0 - smoothstep(0.2, 0.55, max(f.x, f.y)); }
`;

// Each body sets texMul from: tw (wall coordinates: along the wall, up), tr (roof coordinates: along the eave, down the
// slope), tg (ground: world xz), tuv (tw on walls, tg on flat tops) and tn (the face's world normal). Sizes are world units
// (1 unit is about 8 m), stylised far larger than life so that they read at diorama scale.
const cells = (uv: string, w: number, h: number, stagger: boolean, tone: number, jx: number, jy: number, dark: number) => `
  vec2 q = ${uv} / vec2(${w.toFixed(3)}, ${h.toFixed(3)});
  vec2 qf = fwidth(q);
  ${stagger ? 'q.x += 0.5 * mod(floor(q.y), 2.0);' : ''}
  float j = max(texJoint(q.x, qf.x, ${jx.toFixed(3)}), texJoint(q.y, qf.y, ${jy.toFixed(3)}));
  texMul = 1.0 + texFade(qf) * ((surfHash(floor(q)) - 0.5) * ${tone.toFixed(3)} - ${dark.toFixed(3)} * j);`;

const TEX_BODY: Record<Tex, string> = {
  brick: cells('tuv', 0.24, 0.1, true, 0.14, 0.04, 0.08, 0.13),
  stone: cells('tuv', 0.44, 0.2, true, 0.08, 0.02, 0.04, 0.11),
  concrete: `${cells('tuv', 0.8, 0.45, false, 0.04, 0.01, 0.016, 0.09)}
  texMul += (surfNoise(tuv * 3.0) - 0.5) * 0.05;`,
  plaster: `
  texMul = 1.0 + (surfNoise(tuv * vec2(2.2, 1.3)) - 0.5) * 0.07 + (surfNoise(tuv * vec2(7.0, 0.9) + 3.7) - 0.5) * 0.05;`,
  glass: `
  if (abs(tn.y) < 0.9) {${cells('tw', 0.2, 0.18, false, 0.1, 0.035, 0.04, 0.16)}
  }`,
  tile: cells('tr', 0.11, 0.13, true, 0.11, 0.06, 0.1, 0.15),
  slate: cells('tr', 0.15, 0.1, true, 0.13, 0.035, 0.07, 0.12),
  seam: `
  float q = tr.x / 0.13;
  float qf = fwidth(q);
  texMul = 1.0 + texFade(vec2(qf)) * (0.05 * (surfHash(vec2(floor(q), 3.0)) - 0.5) - 0.14 * texJoint(q, qf, 0.06));`,
  pavers: cells('tuv', 0.3, 0.3, false, 0.07, 0.022, 0.022, 0.1),
  cobble: cells('tuv', 0.14, 0.11, true, 0.14, 0.07, 0.09, 0.13),
  plank: cells('tuv', 0.8, 0.09, true, 0.11, 0.006, 0.06, 0.13),
  asphalt: `
  vec2 q = tg * 24.0;
  texMul = 1.0 + (surfNoise(tg * 2.6) - 0.5) * 0.06 + texFade(fwidth(q)) * (surfNoise(q) - 0.5) * 0.1;`,
  grass: `
  vec2 q = tg * vec2(20.0, 28.0);
  texMul = 1.0 + (surfNoise(tg * 4.5) - 0.5) * 0.13 + texFade(fwidth(q)) * (surfNoise(q) - 0.5) * 0.12;`,
  sand: `
  float q = dot(tg, vec2(0.8, 0.6)) * 5.0 + surfNoise(tg * 1.7) * 2.2;
  texMul = 1.0 + (surfNoise(tg * 2.1 + 5.1) - 0.5) * 0.06 + texFade(vec2(fwidth(q))) * 0.035 * sin(q * 6.2832);`,
};

const texBody = (tex: Tex | undefined) =>
  tex === undefined
    ? ''
    : `
{
  vec3 p = vSurfWorld;
  // The face's own normal, not the interpolated one: smooth-shaded roofs and drums would bend the courses.
  vec3 tn = normalize(cross(dFdx(p), dFdy(p)));
  vec2 tg = p.xz;
  vec2 tw = abs(tn.x) > abs(tn.z) ? p.zy : p.xy;
  vec2 tuv = abs(tn.y) > 0.9 ? tg : tw;
  // Roofs: courses run across each face's own slope, at their true length along it.
  float sl = length(tn.xz);
  vec2 sd = tn.xz / max(sl, 0.0001);
  vec2 tr = sl < 0.08 ? tg : abs(tn.y) < 0.3 ? tw : vec2(dot(tg, vec2(-sd.y, sd.x)), dot(tg, sd) / abs(tn.y));
  float texMul = 1.0;${TEX_BODY[tex]}
  diffuseColor.rgb *= texMul;
}`;

// Runs after the normal is final and before lighting reads albedo, roughness and metalness.
const surfaceBody = (role: Exclude<SurfaceRole, 'none'>, tex?: Tex) => `
float surfPuddle = 0.0;
vec3 surfNw = transformDirectionByInverseViewMatrix(normal, viewMatrix);${texBody(tex)}
{
  float surfUp = surfNw.y;
  vec2 sp = vSurfWorld.xz;
  // Rain: darker, glossier everywhere; puddles (a noise mask) on flat ground go mirror-smooth.
  surfPuddle = uWet * smoothstep(0.86, 0.97, surfUp) * smoothstep(0.5, 0.66, surfNoise(sp * 0.9 + 7.3));
  diffuseColor.rgb *= mix(1.0, 0.65, uWet) * (1.0 - 0.2 * surfPuddle);
  roughnessFactor = mix(roughnessFactor * mix(1.0, 0.35, uWet), 0.05, surfPuddle);
  // Snow on faces pointing up: flat tops fill first, steep ones (conifers, pitched roofs) stay patchy. Noise also
  // varies with height so a steep face gets bands rather than one value; at partial depth flat ground is patchy too.
  float n = surfNoise(sp * 1.6 + vSurfWorld.y * 2.3) * 0.65 + surfNoise(sp * 5.3 + vSurfWorld.y * 7.1 + 3.1) * 0.35;
  float flatness = smoothstep(0.35, 0.8, surfUp);
  float cover = smoothstep(n - 0.12, n + 0.12, uSnow * mix(0.6, 1.25, flatness) - 0.12) * smoothstep(0.12, 0.25, surfUp);
${
  role === 'road'
    ? `  cover *= 0.35;
  diffuseColor.rgb = mix(diffuseColor.rgb, ${SLUSH}, cover);
  roughnessFactor = mix(roughnessFactor, 0.6, cover);`
    : `  diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, cover);
  roughnessFactor = mix(roughnessFactor, 0.9, cover);
  metalnessFactor = mix(metalnessFactor, 0.0, cover);`
}
}`;

// No screen-space reflections: at night street-level puddles glow warm toward grazing angles, standing in for mirrored
// city lights (roofs are above the lights, so they stay dark).
const SHEEN_BODY = `
{
  float surfFacing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  float surfStreet = 1.0 - smoothstep(0.15, 0.5, vSurfWorld.y);
  totalEmissiveRadiance += ${SHEEN} * (0.3 * uCityLight * surfPuddle * surfStreet * pow(1.0 - surfFacing, 2.0) * (0.4 + surfNoise(vSurfWorld.xz * 3.1)));
}`;

/**
 * Patch a standard material so it shows `surfaceUniforms`. Chains any existing
 * `onBeforeCompile` and keys the program by role, so all materials of a role
 * share one program. `tex` adds procedural detail under the weather layer.
 * Idempotent; `none` leaves the material alone (and ignores `tex`).
 */
export function patchSurface(m: THREE.MeshStandardMaterial, role: SurfaceRole, tex?: Tex): void {
  if (role === 'none' || m.userData.surface) return;
  m.userData.surface = role;
  const prevCompile = m.onBeforeCompile;
  const prevKey = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : () => prevCompile.toString();
  const body = surfaceBody(role, tex);
  m.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(m, shader, renderer);
    shader.uniforms.uSnow = surfaceUniforms.uSnow;
    shader.uniforms.uWet = surfaceUniforms.uWet;
    shader.uniforms.uCityLight = cityLight;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vSurfWorld;\nvoid main() {').replace(
      '#include <project_vertex>',
      `#include <project_vertex>
vec4 surfP = vec4(transformed, 1.0);
#ifdef USE_BATCHING
surfP = batchingMatrix * surfP;
#endif
#ifdef USE_INSTANCING
surfP = instanceMatrix * surfP;
#endif
vSurfWorld = (modelMatrix * surfP).xyz;`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${FRAGMENT_HEAD}void main() {`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${body}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${SHEEN_BODY}`);
  };
  m.customProgramCacheKey = () => `${prevKey.call(m)}|kit-surface-${role}-${tex ?? ''}`;
}
