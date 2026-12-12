// Shared 3D look for JewelCAD Studio: lighting, metal / gem / enamel materials, model loading, framing, backdrops.
// Used by the app viewer (app.js) and by the headless render page (render.html), so both draw exactly the same picture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export const MAXP = 200;            // facet planes per stone the gem shader can trace
const D2R = Math.PI / 180;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Physically based base colours (linear F0) for polished metals. The catalogue colours are UI swatches.
const METAL_F0 = {
  gold24: [0.98, 0.64, 0.2], gold22y: [0.97, 0.66, 0.24], gold18y: [0.95, 0.68, 0.29], gold14y: [0.93, 0.7, 0.34],
  gold10y: [0.91, 0.72, 0.4], gold9y: [0.9, 0.73, 0.42], gold18r: [0.94, 0.56, 0.42], gold14r: [0.93, 0.58, 0.45],
  gold18w: [0.82, 0.81, 0.78], gold14w: [0.84, 0.82, 0.77], platinum950: [0.68, 0.66, 0.62], palladium950: [0.72, 0.7, 0.66],
  silver925: [0.95, 0.94, 0.9], brass: [0.91, 0.76, 0.42],
};
export const FINISHES = { polished: 0.1, satin: 0.3, brushed: 0.34, matte: 0.46, sandblast: 0.52, oxidized: 0.36 };

// ---------------------------------------------------------------- light environments
function softbox(sc, w, h, pos, k, tint = [1, 1, 1]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(tint[0] * k, tint[1] * k, tint[2] * k), side: THREE.DoubleSide }));
  m.position.set(...pos); m.lookAt(0, 0, 0); sc.add(m);
}
function dome(sc, top, bottom) {
  const g = new THREE.SphereGeometry(40, 32, 16), p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const c = bottom.clone().lerp(top, (p.getY(i) / 40 + 1) / 2); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
}
// Product-photo light tent for metal: big soft boxes in a dark room, so gold shows bright sweeps and deep contrast.
function metalStudio() {
  const sc = new THREE.Scene();
  dome(sc, new THREE.Color(0.05, 0.05, 0.055), new THREE.Color(0.2, 0.19, 0.18));
  softbox(sc, 16, 10, [0, 14, 3], 3.2);
  softbox(sc, 5, 18, [-13, 4, 6], 3.6);
  softbox(sc, 5, 18, [13, 4, -3], 2.8);
  softbox(sc, 15, 5, [0, 2, 14], 1.3, [1, 0.97, 0.93]);
  softbox(sc, 12, 4, [3, 7, -14], 2.0);
  softbox(sc, 3, 3, [-6, 9, 9], 6.0);
  return sc;
}
// Light tent: what jewellery photographers use for gold. Bright white surround, a few black flags for contrast lines.
function lightTent() {
  const sc = new THREE.Scene();
  dome(sc, new THREE.Color(0.7, 0.7, 0.69), new THREE.Color(0.42, 0.41, 0.4));
  softbox(sc, 16, 7, [0, 11, 9], 2.2);                 // main box in front of the zenith: flat tops show a gradient, not a white sheet
  softbox(sc, 10, 5, [0, 12, -6], 1.2);
  softbox(sc, 9, 9, [0, 15, 0], 1.05);                 // zenith at about 1: flat tops read warm gold, not clipped white
  softbox(sc, 6, 18, [-13, 3, 6], 1.8);
  softbox(sc, 6, 18, [13, 3, -2], 1.6);
  softbox(sc, 4, 4, [-6, 9, 9], 4.0);
  const flag = (w, h, pos) => softbox(sc, w, h, pos, 0.015);
  flag(3.5, 20, [-8, 2, -11]); flag(3.5, 20, [9, 2, 9]); flag(22, 3, [0, -2, -13]); flag(2.5, 14, [12, 6, 6]);
  flag(18, 4, [0, 4.5, 14]);
  return sc;
}
// Gem studio: many thin strip lights. Black-and-white contrast is what makes facets read as sparkle (diamonds);
// coloured stones get a lighter room so light actually passes through them, like a white diffusion box.
function gemStudio(bg, count, k, seed, zenith) {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(bg, bg, bg * 1.04);
  const r = rng(seed), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2 + r() * 5.5, 0.4 + r() * 2.6), mat);
    // strips mostly 25-80 degrees from the zenith; the zenith itself stays dark (the camera and photographer above the
    // stone), which is what gives a face-up diamond its black-and-white pattern
    const ph = 0.42 + r() * 1.6;
    m.position.setFromSphericalCoords(10, ph, r() * Math.PI * 2); m.lookAt(0, 0, 0); sc.add(m);
  }
  if (zenith) softbox(sc, 7, 7, [0, 10, 0], zenith, [1, 0.94, 0.86]);
  softbox(sc, 9, 4, [0, -1, 10], k * 0.5);
  return sc;
}
function cubeEnv(r, scene, size = 256) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  new THREE.CubeCamera(0.1, 200, rt).update(r, scene);
  return rt.texture;
}
export function makeEnvironments(r) {
  const pm = new THREE.PMREMGenerator(r);
  const env = {
    studio: pm.fromScene(metalStudio(), 0.02).texture,
    tent: pm.fromScene(lightTent(), 0.02).texture,
    room: pm.fromScene(new RoomEnvironment(), 0.03).texture,
    diamond: cubeEnv(r, gemStudio(0.008, 110, 3.4, 7, 0)),
    color: cubeEnv(r, gemStudio(0.1, 150, 2.4, 11, 2.0)),
  };
  pm.dispose();
  return env;
}

// ---------------------------------------------------------------- gem shader (exact ray tracing inside a convex stone)
// Every faceted stone is convex, so it is the intersection of its facet planes. For each pixel we refract the view ray
// in, bounce it off the facets (Fresnel + total internal reflection) and let it out with a slightly different index
// per colour channel (dispersion = fire). Colour comes from absorption along the path length
// (Beer-Lambert), with the length held within 0.75-1.35 stone widths so a gem keeps its chosen body colour: free path
// lengths washed deep reds out to salmon on short paths and turned yellows brown on long ones.
const GEM_VS = /* glsl */`
varying vec3 vLocal; varying vec3 vLocalN; varying vec3 vCamLocal; varying mat3 vRot;
#include <common>
#include <clipping_planes_pars_vertex>
void main() {
  vLocal = position; vLocalN = normal;
  vCamLocal = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vRot = mat3(modelMatrix);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <clipping_planes_vertex>
}`;
const GEM_FS = /* glsl */`
#define MAXP ${MAXP}
#define BOUNCES 7
uniform vec4 uPlanes[MAXP];
uniform int uNP;
uniform samplerCube uEnv;
uniform float uIor;
uniform float uSpread;
uniform vec3 uAbsorb;
uniform vec3 uAbsorb2;
uniform float uZone;
uniform vec3 uTrap;
uniform float uRef;
uniform float uCap;
uniform float uShine;
uniform float uGain;
varying vec3 vLocal; varying vec3 vLocalN; varying vec3 vCamLocal; varying mat3 vRot;
#include <common>
#include <clipping_planes_pars_fragment>
float gLod = 0.0;
vec3 envL(vec3 d) { return textureLod(uEnv, vRot * d, gLod).rgb; }
float fres(float c, float eta) {
  float s2 = eta * eta * (1.0 - c * c);
  if (s2 >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s2);
  float rs = (eta * c - ct) / (eta * c + ct);
  float rp = (eta * ct - c) / (eta * ct + c);
  return 0.5 * (rs * rs + rp * rp);
}
void main() {
  #include <clipping_planes_fragment>
  vec3 V = normalize(vLocal - vCamLocal);
  vec3 N = normalize(vLocalN);
  float ci = clamp(-dot(V, N), 1e-4, 1.0);
  float F = fres(ci, 1.0 / uIor);
  vec3 col = F * uShine * envL(reflect(V, N));
  vec3 T = refract(V, N, 1.0 / uIor);
  vec3 p = vLocal;
  vec3 thr = vec3(1.0 - F);
  vec3 od = vec3(0.0);       // optical depth and length of the path so far
  float path = 0.0;
  for (int b = 0; b < BOUNCES; b++) {
    float tMin = 1e9;
    vec3 n = vec3(0.0, 0.0, 1.0);
    for (int i = 0; i < MAXP; i++) {
      if (i >= uNP) break;
      vec4 pl = uPlanes[i];
      float dn = dot(pl.xyz, T);
      if (dn > 1e-5) {
        float t = (pl.w - dot(pl.xyz, p)) / dn;
        if (t > 1e-5 && t < tMin) { tMin = t; n = pl.xyz; }
      }
    }
    if (tMin > 1e8) break;
    gLod = 1.0 + 0.7 * float(b);
    p += T * tMin;
    // two-colour (parti) stones: the body colour changes along the stone's length
    float zn = uZone > 0.0 ? smoothstep(-uZone, uZone, p.y - 0.5 * tMin * T.y) : 0.0;
    od += mix(uAbsorb, uAbsorb2, zn) * tMin;
    path += tMin;
    vec3 tint = exp(-od * (clamp(path, 1.15 * uRef, 2.0 * uRef) / path));
    float c = dot(T, n);
    float Fi = fres(c, uIor);
    if (Fi < 1.0) {
      vec3 oR = refract(T, -n, uIor - uSpread);
      vec3 oG = refract(T, -n, uIor);
      vec3 oB = refract(T, -n, uIor + uSpread);
      vec3 e = vec3(0.0);
      if (dot(oR, oR) > 0.0) e.r = envL(oR).r;
      if (dot(oG, oG) > 0.0) e.g = envL(oG).g;
      if (dot(oB, oB) > 0.0) e.b = envL(oB).b;
      col += thr * tint * (1.0 - Fi) * min(e, vec3(uCap));   // capped for coloured stones: hot light turns them pastel
      thr *= Fi;
    }
    T = reflect(T, n);
  }
  col += thr * exp(-od * (clamp(path, 1.15 * uRef, 2.0 * uRef) / max(path, 1e-5))) * uTrap;
  gl_FragColor = vec4(col * uGain, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Facet planes (n, d with n.x <= d inside) of a convex stone mesh, or null if it is not convex / has too many planes.
export function convexPlanes(geo) {
  const pos = geo.attributes.position, idx = geo.index, nTri = (idx ? idx.count : pos.count) / 3;
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new THREE.Vector3()).length();
  const tolN = 3e-3, tolD = 2e-3 * size, minArea = 2e-5 * size * size;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const cand = [];
  for (let t = 0; t < nTri; t++) {
    const i0 = idx ? idx.getX(3 * t) : 3 * t, i1 = idx ? idx.getX(3 * t + 1) : 3 * t + 1, i2 = idx ? idx.getX(3 * t + 2) : 3 * t + 2;
    a.fromBufferAttribute(pos, i0); b.fromBufferAttribute(pos, i1); c.fromBufferAttribute(pos, i2);
    e1.subVectors(b, a); e2.subVectors(c, a);
    const n = e1.cross(e2), area = n.length() / 2;
    if (area < minArea) continue;                 // slivers have unreliable normals; their facet is covered by its neighbours
    n.divideScalar(area * 2);
    const d = (n.dot(a) + n.dot(b) + n.dot(c)) / 3;
    const q = cand.find(q => Math.abs(q.x - n.x) < tolN && Math.abs(q.y - n.y) < tolN && Math.abs(q.z - n.z) < tolN && Math.abs(q.w - d) < tolD);
    if (q) { if (area > q.area) { q.set(n.x, n.y, n.z, d); q.area = area; } }
    else { const v = new THREE.Vector4(n.x, n.y, n.z, d); v.area = area; cand.push(v); }
  }
  // keep only true supporting planes (every vertex inside); a stone that loses big planes is not convex
  const v = new THREE.Vector3(), step = Math.max(1, Math.floor(pos.count / 500));
  let lost = 0, total = 0;
  const planes = cand.filter(q => {
    total += q.area;
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i);
      if (q.x * v.x + q.y * v.y + q.z * v.z - q.w > 0.004 * size) { lost += q.area; return false; }
    }
    return true;
  });
  if (lost > 0.02 * total || planes.length > MAXP || planes.length < 4) return null;
  return planes;
}

// colourless: near white in sRGB with hardly any tint. A read colour like #f1eee6 (a "white topaz") used to fail the old
// linear test by a hair and was traced as a coloured stone, which turned it champagne.
function isClear(g) {
  const c = new THREE.Color(g.color).convertLinearToSRGB();
  const hi = Math.max(c.r, c.g, c.b), lo = Math.min(c.r, c.g, c.b);
  return lo > 0.85 && hi - lo < 0.1;
}

function gemTracer(ctx, gemId, planes, width, gOver = null, color2 = null, len = 0) {
  const g = gOver || ctx.cat.gems[gemId] || ctx.cat.gems.lab_diamond;
  const col = new THREE.Color(g.color), clear = isClear(g) && !color2, W = Math.max(width, 0.4);
  // light-tinted diamonds (champagne, canary, pink): diamond lighting and sparkle with a gentle body tint; traced as a
  // coloured stone they read as flat beige beads that merge into yellow gold (brand ring b13)
  const sc = col.clone().convertLinearToSRGB(), lumS = 0.3 * sc.r + 0.59 * sc.g + 0.11 * sc.b;
  const fancy = !clear && !color2 && (g.ior || 0) > 2.2 && lumS > 0.6;
  const absorb = c => [c.r, c.g, c.b].map(x => -Math.log(Math.min(Math.max(x, 0.004), 0.995)) / W);   // body colour reached over one stone width (tested lighter, 1.5 widths: judged worse on 9 coloured stones)
  const ab = absorb(col), ab2 = color2 ? absorb(new THREE.Color(color2)) : ab;
  const pl = planes.concat(Array.from({ length: MAXP - planes.length }, () => new THREE.Vector4()));
  return new THREE.ShaderMaterial({
    uniforms: {
      uPlanes: { value: pl }, uNP: { value: planes.length },
      uIor: { value: Math.min(g.ior || 1.6, 2.7) }, uSpread: { value: Math.max(0.004, (g.dispersion || 0.015) * 0.75) },
      uEnv: { value: clear || fancy ? ctx.env.diamond : ctx.env.color },
      uAbsorb: { value: clear ? new THREE.Vector3(0.002, 0.002, 0.004) : new THREE.Vector3(...ab.map(x => fancy ? x * 0.45 : x)) },
      uAbsorb2: { value: clear ? new THREE.Vector3(0.002, 0.002, 0.004) : new THREE.Vector3(...ab2) },
      uZone: { value: color2 ? Math.max(len * 0.14, 0.15) : 0.0 },
      uRef: { value: W }, uCap: { value: clear ? 1e3 : fancy ? 4.0 : 2.6 }, uShine: { value: clear || fancy ? 1.0 : 0.6 },
      uTrap: { value: clear ? new THREE.Vector3(0.045, 0.045, 0.05) : new THREE.Vector3(col.r, col.g, col.b).multiplyScalar(fancy ? 0.05 : 0.12) },
      uGain: { value: clear || fancy ? 1.0 : 0.95 },
    },
    vertexShader: GEM_VS, fragmentShader: GEM_FS, clipping: true, clippingPlanes: [ctx.clip],
  });
}

// ---------------------------------------------------------------- shader snippets for opaque stones and finishes
const NOISE = /* glsl */`
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h33(vec3 p) { return vec3(h31(p), h31(p + 19.19), h31(p + 47.47)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
vec3 hue3(float t) { return clamp(abs(fract(t + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
`;
function inject(mat, key, { uniforms = {}, frag = {} }) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;\n' +
      Object.keys(uniforms).map(k => `uniform ${typeof uniforms[k].value === 'number' ? 'float' : 'vec3'} ${k};`).join('\n') + NOISE);
    for (const [chunk, code] of Object.entries(frag)) sh.fragmentShader = sh.fragmentShader.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
// Opal play-of-colour: patches of spectral colour that switch on and off as the viewing angle changes.
// body: how far a flash hides the body colour under it (a white opal's flashes washed out to pastel on the white).
function playOfColor(mat, cell, hue0, span, fire, wild = 0, body = 0) {   // hues run hue0..hue0+span; a 'wild' share of patches may take any hue
  return inject(mat, 'opal', {
    uniforms: { uCell: { value: 1 / cell }, uHue0: { value: hue0 }, uSpan: { value: span }, uFire: { value: fire }, uWild: { value: wild },
      uBody: { value: body } },
    frag: { emissivemap_fragment: /* glsl */`{
      vec3 q = vObj * uCell + vec3(0.37); vec3 ip = floor(q), fp = fract(q);
      float f1 = 9.0, f2 = 9.0; vec3 c1 = vec3(0.0), c2 = vec3(0.0);
      for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec3 o = vec3(float(x), float(y), float(z)); vec3 dd = o + h33(ip + o) - fp; float d2 = dot(dd, dd);
        vec3 id = h33(ip + o + 7.13);
        if (d2 < f1) { f2 = f1; c2 = c1; f1 = d2; c1 = id; } else if (d2 < f2) { f2 = d2; c2 = id; } }
      vec3 vdir = normalize(vViewPosition);
      vec3 hv = normalize(normal * 0.6 + vdir);
      float a1 = dot(hv, normalize(c1 * 2.0 - 1.0)), a2 = dot(hv, normalize(c2 * 2.0 - 1.0));
      float s1 = c1.y < uWild ? 1.0 : uSpan, s2 = c2.y < uWild ? 1.0 : uSpan;
      vec3 k1 = hue3(uHue0 + s1 * fract(a1 * 1.3 + c1.x * 0.8)) * smoothstep(0.15, 0.75, abs(a1)) * (0.3 + 0.7 * c1.z);
      vec3 k2 = hue3(uHue0 + s2 * fract(a2 * 1.3 + c2.x * 0.8)) * smoothstep(0.15, 0.75, abs(a2)) * (0.3 + 0.7 * c2.z);
      vec3 k = mix((k1 + k2) * 0.5, k1, smoothstep(0.0, 0.22, sqrt(f2) - sqrt(f1)));   // soft patch edges
      float mask = 0.25 + 0.75 * smoothstep(0.25, 0.55, fbm(vObj * uCell * 0.5 + 3.1));            // patches cluster, body shows between
      float grain = 0.8 + 0.4 * vnoise(vObj * uCell * 5.0);
      vec3 fl = k * k * mask * grain * uFire;
      diffuseColor.rgb *= 1.0 - uBody * clamp(max(fl.r, max(fl.g, fl.b)) * 1.8, 0.0, 1.0);
      totalEmissiveRadiance += fl + diffuseColor.rgb * 0.12; }` },
  });
}
// Mother-of-pearl orient: soft, wavy growth bands of pastel colour over silvery nacre that slide as the view turns
// (opal-style cells read as 'blocky, too saturated, like opal' on a mabé shell).
function nacreOrient(mat, scale, amount) {
  return inject(mat, 'nacre', {
    uniforms: { uS: { value: scale }, uAmt: { value: amount } },
    frag: { emissivemap_fragment: /* glsl */`{
      vec3 vdir = normalize(vViewPosition);
      float ndv = clamp(abs(dot(normal, vdir)), 0.0, 1.0);
      vec3 q = vObj * uS;
      float warp = fbm(q * 0.55 + 2.3);
      float w = fbm(q + vec3(warp * 2.4, warp * 1.5, warp * 0.7));          // wavy growth bands
      float t = w * 1.7 + (1.0 - ndv) * 0.6;                                 // the colours slide as the view turns
      vec3 band = hue3(t);
      float m = smoothstep(0.36, 0.74, fbm(q * 0.4 + 7.7));                  // broad silvery areas between the colour
      diffuseColor.rgb *= mix(vec3(1.0), 0.8 + 0.3 * band, 0.45 * m);
      totalEmissiveRadiance += band * band * m * uAmt * (0.4 + 0.6 * (1.0 - ndv)); }` },
  });
}
function moonGlow(mat) {   // adularescence: a soft blue light floating under the dome that moves with the viewer
  return inject(mat, 'moon', {
    uniforms: { uGlow: { value: new THREE.Vector3(0.32, 0.5, 1.0) } },
    frag: { emissivemap_fragment: /* glsl */`{ vec3 vdir = normalize(vViewPosition);
      float g = pow(max(dot(normal, normalize(vdir + vec3(0.0, 0.3, 0.0))), 0.0), 7.0);
      totalEmissiveRadiance += uGlow * g * 0.55 + vec3(0.06, 0.07, 0.09); }` },
  });
}
function turquoiseMatrix(mat, s) {
  return inject(mat, 'turq', {
    uniforms: { uS: { value: s } },
    frag: { color_fragment: /* glsl */`{ float n = fbm(vObj * uS * 1.4); float vein = 1.0 - smoothstep(0.0, 0.03, abs(n - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + 0.3 * fbm(vObj * uS * 4.0)), vec3(0.16, 0.12, 0.08), vein * 0.85); }` },
  });
}
function lapisPyrite(mat, s) {
  return inject(mat, 'lapis', {
    uniforms: { uS: { value: s } },
    frag: { metalnessmap_fragment: /* glsl */`{ float f = step(0.9, vnoise(vObj * uS * 10.0)) * step(0.45, vnoise(vObj * uS * 3.0 + 4.0));
      float w = smoothstep(0.62, 0.72, fbm(vObj * uS * 1.3));
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * fbm(vObj * uS * 2.0)), vec3(0.8, 0.82, 0.86), w * 0.45);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.74, 0.32), f); metalnessFactor = mix(metalnessFactor, 1.0, f); }` },
  });
}
function grain(mat, amount) {   // sandblast / matte: tiny random micro-facets that glitter like a frosted finish
  return inject(mat, 'grain' + amount, {
    uniforms: { uGrain: { value: amount } },
    frag: { normal_fragment_maps: `normal = normalize(normal + (h33(floor(vObj * 55.0)) - 0.5) * uGrain);` },
  });
}

// ---------------------------------------------------------------- materials
export function metalMaterial(ctx, id, finish = 'polished') {
  const m = ctx.cat.metals[id] || ctx.cat.metals.gold14y;
  if (['wax', 'resin'].includes(id)) {
    return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(m.color), roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide, clippingPlanes: [ctx.clip] });
  }
  const f0 = METAL_F0[id];
  const mat = new THREE.MeshPhysicalMaterial({
    color: f0 ? new THREE.Color(...f0) : new THREE.Color(m.color), metalness: 1, roughness: FINISHES[finish] ?? 0.1,
    side: THREE.DoubleSide, clippingPlanes: [ctx.clip], envMap: ctx.env[ctx.metalEnv || 'tent'], envMapIntensity: 1.0,
  });
  if (finish === 'matte' || finish === 'sandblast') grain(mat, finish === 'sandblast' ? 0.35 : 0.2);
  if (finish === 'oxidized') { mat.color.multiplyScalar(0.3); mat.roughness = 0.26; grain(mat, 0.08); }    // blackened silver: dark metallic patina
  return mat;
}
export function enamelMaterial(ctx, key) {
  const [base, kind] = key.split('~');
  if (kind === 'carved') {   // carved shell / hardstone (cameo figures): soft and matte so the rounded carving shows its form
    const c = new THREE.Color(ctx.cat.enamels?.[base]?.color || '#ffffff').multiplyScalar(0.82);
    return new THREE.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.4,
      sheen: 0.3, sheenRoughness: 0.6, sheenColor: c, envMap: ctx.env.studio, envMapIntensity: 0.62, clippingPlanes: [ctx.clip] });
  }
  key = base;
  const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(ctx.cat.enamels?.[key]?.color || '#ffffff'), metalness: 0, roughness: 0.12,
    clearcoat: 1, clearcoatRoughness: 0.03, envMap: ctx.env.studio, envMapIntensity: 0.85, clippingPlanes: [ctx.clip] });
  const pattern = INLAY_PATTERNS[key];
  if (pattern) inject(mat, 'inlay_' + key, { frag: { color_fragment: `{ ${pattern} }` } });
  return mat;
}
// natural inlay materials are mottled, not one flat colour (coordinates are millimetres on the model)
const INLAY_PATTERNS = {
  // dinosaur bone: a mosaic of small agatised cells (tan, ochre, red-brown) in dark borders. Smooth noise contours read
  // as "an even orange-brown speckle, not the dark mosaic"; these are Voronoi cells about 0.9 mm across.
  gembone: `vec3 q = vObj * 1.15, ip = floor(q), fp = fract(q), id = ip; float f1 = 8.0, f2 = 8.0;
    for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec3 g = vec3(float(i), float(j), float(k)), r = g + h33(ip + g) - fp; float d = dot(r, r);
      if (d < f1) { f2 = f1; f1 = d; id = ip + g; } else if (d < f2) { f2 = d; } }
    float edge = 1.0 - smoothstep(0.04, 0.26, sqrt(f2) - sqrt(f1));
    vec3 rnd = h33(id + 3.7);
    vec3 cellc = mix(vec3(0.07, 0.035, 0.015), vec3(0.3, 0.18, 0.055), rnd.x * rnd.x);
    cellc = mix(cellc, vec3(0.2, 0.05, 0.025), step(0.88, rnd.y));
    cellc *= 0.65 + 0.5 * vnoise(vObj * 9.0);
    diffuseColor.rgb = mix(cellc, vec3(0.02, 0.01, 0.006), edge * 0.95) * 0.55;`,   // (x 0.55: the studio light is strong; no // inside the GLSL: the snippet is wrapped in { } on one line)
  wood: `float g = fbm(vec3(vObj.x * 0.55, vObj.y * 0.55, vObj.z * 5.0)); diffuseColor.rgb *= 0.55 + 1.0 * smoothstep(0.3, 0.7, g);`,
  dark_wood: `float g = fbm(vec3(vObj.x * 0.55, vObj.y * 0.55, vObj.z * 5.0)); diffuseColor.rgb *= 0.6 + 1.0 * smoothstep(0.35, 0.7, g);`,
  carbon: `float a = atan(vObj.x, vObj.y) * 14.0; float w = step(0.5, fract((a + vObj.z * 1.6) * 0.5)) ; diffuseColor.rgb *= 0.55 + 0.9 * w * (0.7 + 0.5 * vnoise(vObj * 8.0));`,
  meteorite: `float p = abs(fract(dot(vObj, vec3(2.1, 0.7, 1.3))) - 0.5), q = abs(fract(dot(vObj, vec3(-0.9, 1.8, 2.4))) - 0.5);
    diffuseColor.rgb *= 0.75 + 0.55 * max(smoothstep(0.32, 0.5, p), smoothstep(0.34, 0.5, q));`,
  malachite: `float r = sin(fbm(vObj * 0.9) * 38.0); diffuseColor.rgb *= 0.45 + 0.9 * smoothstep(-0.4, 0.7, r);`,
};
function opaqueGem(ctx, gemId, size, gOver = null) {
  const g = gOver || ctx.cat.gems[gemId] || {};
  const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(g.color || '#ffffff'), roughness: 0.06, metalness: 0, clearcoat: 1,
    clearcoatRoughness: 0.02, envMap: ctx.env.studio, envMapIntensity: 0.6, clippingPlanes: [ctx.clip] });
  const cell = Math.max(0.28, size * 0.085);   // (finer patches on big stones were judged 'confetti')
  if (gemId === 'fire_opal') { mat.color.set('#c26a22'); mat.transmission = 0.25; mat.thickness = size * 0.4; mat.roughness = 0.04; playOfColor(mat, cell, 0.02, 0.33, 1.35); }
  else if (gemId === 'black_opal' || gemId === 'opal') {
    // most opals flash green-blue with the odd warm patch; an exact colour from the photo sets the main play colour
    let h0 = 0.3, sp = 0.42;
    if (gOver?.color) { const hsl = {}; new THREE.Color(gOver.color).getHSL(hsl); if (hsl.s > 0.2) { h0 = hsl.h - 0.1; sp = 0.22; } }
    if (gemId === 'black_opal') { mat.color.set('#141c28'); playOfColor(mat, cell, h0, sp, 1.3, 0.12); }
    // white opal: red-orange to green flashes with the odd other hue (the full spectrum read as pastel confetti), and
    // the flashes hide the white body under them
    else { mat.color.set('#e8e3dd'); playOfColor(mat, cell, gOver?.color ? h0 : 0.0, gOver?.color ? sp + 0.1 : 0.4, 1.0, 0.18, 0.6); }
  }
  else if (gemId === 'moonstone') {
    mat.color.set('#e6ebf1'); mat.transmission = 0.55; mat.thickness = size * 0.5; mat.ior = 1.52;
    mat.attenuationColor = new THREE.Color('#c8d4e4'); mat.attenuationDistance = size * 0.6; mat.roughness = 0.08; moonGlow(mat);
  } else if (gemId === 'onyx') { mat.color.set('#050506'); mat.roughness = 0.03; }
  else if (gemId === 'turquoise') { mat.roughness = 0.28; mat.clearcoat = 0.4; turquoiseMatrix(mat, 1.2 / Math.max(size * 0.12, 0.3)); }
  else if (gemId === 'lapis') { mat.roughness = 0.12; lapisPyrite(mat, 1.0 / Math.max(size * 0.1, 0.3)); }
  else if (gemId === 'mother_of_pearl') {          // nacre: silvery white with a soft, flowing pastel orient
    mat.color.set('#e2e0e8'); mat.roughness = 0.1; mat.clearcoat = 1; mat.clearcoatRoughness = 0.05; mat.envMapIntensity = 1.0;
    mat.iridescence = 0.6; mat.iridescenceIOR = 1.45; mat.iridescenceThicknessRange = [220, 700];
    mat.sheen = 0.5; mat.sheenRoughness = 0.35; mat.sheenColor = new THREE.Color('#dfe8ff');
    nacreOrient(mat, 1 / Math.max(size * 0.28, 0.8), 0.11);
  }
  else if (gemId.includes('pearl')) {               // pearl: soft lustre, a little orient (iridescence) and a pink sheen
    mat.roughness = 0.2; mat.clearcoat = 1; mat.clearcoatRoughness = 0.12; mat.envMapIntensity = 0.95;
    mat.iridescence = 0.55; mat.iridescenceIOR = 1.32; mat.iridescenceThicknessRange = [260, 620];
    mat.sheen = 0.6; mat.sheenRoughness = 0.4; mat.sheenColor = new THREE.Color(gemId === 'black_pearl' ? '#7f9c8e' : '#ffe6ee');
    if (gemId === 'black_pearl') { mat.color.set('#565f66'); mat.envMapIntensity = 1.25; mat.clearcoatRoughness = 0.06; }   // Tahitian grey, bright lustre
  }
  if (gOver?.color && !gemId.includes('opal')) {       // an exact colour from the photo wins over the gem's own look
    mat.color.set(gOver.color);
    if (mat.attenuationColor) mat.attenuationColor.set(gOver.color);
  }
  return mat;
}
function glassyGem(ctx, gemId, size, gOver = null) {   // transparent stone we cannot trace (cabochon dome, heart): physical transmission
  const g = gOver || ctx.cat.gems[gemId] || ctx.cat.gems.lab_diamond;
  const clear = isClear(g);
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(clear ? '#ffffff' : g.color), metalness: 0, roughness: 0.02, transmission: 1,
    ior: Math.min(g.ior || 1.6, 2.33), thickness: size * 0.6, dispersion: (g.dispersion || 0.02) * 40, envMap: clear ? ctx.env.diamond : ctx.env.color,
    envMapIntensity: 1.4, attenuationColor: new THREE.Color(clear ? '#ffffff' : g.color), attenuationDistance: clear ? 1e6 : size * 0.7,
    specularIntensity: 1, clippingPlanes: [ctx.clip] });
}

// ---------------------------------------------------------------- model preparation
// glTF nodes from the backend: metal | stone__<role>__<gem>__<cut>__<k>__<i> (instances) | enamel__<key> | display__<i>
export function prepareModel(gltfScene, ctx, { metal = 'gold14y', finish = 'polished', thumb = false } = {}) {
  const out = new THREE.Group();
  const geoCache = new Map(), matCache = new Map();
  const metalMat = metalMaterial(ctx, metal, finish);
  gltfScene.updateMatrixWorld(true);
  gltfScene.traverse(o => {
    if (!o.isMesh) return;
    const name = `${o.name || ''} ${o.parent?.name || ''}`;
    let geo = o.geometry, mat, kind = 'metal';
    const sm = name.match(/stone__([^ ]+)/);
    if (sm) {
      kind = 'stone';
      const [role, gemTok, cut = 'round'] = sm[1].split('__');
      const [gem, c1, c2] = gemTok.split('~');          // gem~rrggbb~rrggbb = exact colour / parti second colour
      let g = ctx.cat.gems[gem] || {};
      if (c1 && c1 !== 'x') g = { ...g, color: '#' + c1 };
      const gOver = c1 ? g : null, color2 = c2 ? '#' + c2 : null;
      const key = o.geometry.uuid + gemTok;
      if (!geoCache.has(key)) {
        let pg = geo, m;
        geo.computeBoundingBox();
        const s = geo.boundingBox.getSize(new THREE.Vector3()), width = Math.min(s.x, s.y);
        const smooth = g.opaque || cut === 'cabochon' || cut.endsWith('_cab') || cut === 'inlay';
        const planes = smooth ? null : convexPlanes(geo);
        if (smooth) {
          pg = cut === 'inlay' ? toCreasedNormals(geo, 30 * D2R) : toCreasedNormals(geo, 50 * D2R);
          m = g.opaque ? opaqueGem(ctx, gem, Math.max(s.x, s.y), gOver) : glassyGem(ctx, gem, width, gOver);
        } else {
          pg = geo.index ? geo.toNonIndexed() : geo.clone(); pg.computeVertexNormals();
          m = planes ? gemTracer(ctx, gem, planes, width, gOver, color2, s.y) : glassyGem(ctx, gem, width, gOver);
        }
        geoCache.set(key, [pg, m]);
      }
      [geo, mat] = geoCache.get(key);
      void role;
    } else if (name.includes('metal2__')) {   // two-tone: the second metal keeps its own colour
      kind = 'metal2';
      geo = toCreasedNormals(geo, 34 * D2R);
      const [cid, fin2] = name.split('metal2__')[1].split(' ')[0].split('__');   // colour (or "same") and an optional own finish
      mat = metalMaterial(ctx, cid === 'same' ? metal : cid, fin2 || (finish === 'oxidized' ? 'polished' : finish));
    } else if (name.includes('enamel__')) {
      kind = 'enamel';
      const key = name.split('enamel__')[1].split(' ')[0];
      geo = toCreasedNormals(geo, 40 * D2R);
      if (!matCache.has('e' + key)) matCache.set('e' + key, enamelMaterial(ctx, key));
      mat = matCache.get('e' + key);
    } else {
      kind = name.includes('display__') ? 'display' : 'metal';
      geo = toCreasedNormals(geo, 34 * D2R);
      mat = metalMat;
    }
    if (['metal', 'metal2', 'display', 'enamel'].includes(kind)) {
      // baked recess shading (vertex colour from the backend) darkens the metal's reflections in hollows; parts
      // without it get plain white so the shared material can always read the attribute
      if (!geo.attributes.color) {
        geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
      }
      if (!mat.vertexColors) { mat.vertexColors = true; mat.needsUpdate = true; }
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.kind = kind;
    mesh.castShadow = true;
    mesh.applyMatrix4(o.matrixWorld);
    out.add(mesh);
  });
  if (thumb) out.traverse(x => { if (x.isMesh && x.material.clippingPlanes) x.material.clippingPlanes = []; });
  return out;
}

// ---------------------------------------------------------------- display chain (render only)
export function makeChain(anchors, { style = 'cable', d = 0.6, height = 60, material }) {
  const grp = new THREE.Group(); grp.userData.kind = 'chain';
  const up = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  for (const a of anchors || []) {
    const p0 = new THREE.Vector3(...a.p), dir = new THREE.Vector3(...a.dir).normalize();
    const w = Math.max(1.0, d * 3.5) + (a.w || 0) * 0.5, lean = Math.tan((a.lean ?? 12) * D2R);
    const curve = new THREE.CatmullRomCurve3([
      p0.clone(),
      p0.clone().addScaledVector(dir, w * 0.75).addScaledVector(up, w * 0.25),
      p0.clone().addScaledVector(dir, w * 1.3).addScaledVector(up, w * 1.25),
      p0.clone().addScaledVector(dir, w * 1.7 + height * 0.25 * lean).addScaledVector(up, height * 0.25),
      p0.clone().addScaledVector(dir, w * 1.7 + height * lean).addScaledVector(up, height),
    ], false, 'centripetal');
    if (style === 'snake') {
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 600, d / 2, 14), material); m.castShadow = true; m.userData.kind = 'chain'; grp.add(m); continue;
    }
    const box = style === 'box', rope = style === 'rope';
    const pitch = d * (box ? 2.1 : rope ? 1.2 : 2.6), len = curve.getLength(), n = Math.max(2, Math.floor(len / pitch));
    const geo = box ? new THREE.TorusGeometry(d * 1.05, d * 0.36, 4, 4).rotateZ(Math.PI / 4) : new THREE.TorusGeometry(d * 1.2, d * 0.45, 8, 22);
    if (!box) geo.scale(1.4, 1, 1);
    const im = new THREE.InstancedMesh(geo, material, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      q.setFromUnitVectors(X, curve.getTangentAt(u));
      tq.setFromAxisAngle(X, rope ? i * 0.9 : (i % 2 ? Math.PI / 2 : 0));
      m4.compose(curve.getPointAt(u), q.clone().multiply(tq), one); im.setMatrixAt(i, m4);
    }
    im.castShadow = true; im.userData.kind = 'chain'; grp.add(im);
  }
  return grp;
}

// ---------------------------------------------------------------- camera framing
// view: {az, el, roll, fov} in degrees. az 0 = looking from the front (+Z), 90 = from the right (+X); el 90 = from above.
export const NAMED_VIEWS = { persp: { az: 36, el: 26 }, three_quarter: { az: 36, el: 26 }, front: { az: 0, el: 0 }, top: { az: 0, el: 89.5 },
  side: { az: 90, el: 0 }, back: { az: 180, el: 0 }, low: { az: 30, el: 8 } };
export function frameCamera(cam, box, view = {}, margin = 1.08) {
  const v = typeof view === 'string' ? (NAMED_VIEWS[view] || NAMED_VIEWS.persp) : view;
  const az = (v.az ?? 36) * D2R, el = Math.min(89.9, Math.max(-89.9, v.el ?? 26)) * D2R;
  cam.fov = v.fov ?? cam.fov;
  const c = box.getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  cam.up.set(0, 1, 0);
  if (Math.abs(dir.y) > 0.99999) cam.up.set(0, 0, -1);
  cam.position.copy(c).add(dir); cam.lookAt(c);
  if (v.roll) cam.rotateZ(v.roll * D2R);
  cam.updateMatrixWorld(true);
  // tight fit: distance so every bbox corner lands inside the frame
  const inv = cam.matrixWorld.clone().invert(), tv = Math.tan(cam.fov * D2R / 2) / margin, th = tv * cam.aspect;
  let dist = 0;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv);
    // camera sits 1 unit from the centre; moving it back to distance D adds D - 1 to every depth
    dist = Math.max(dist, Math.abs(p.x) / th + p.z + 1, Math.abs(p.y) / tv + p.z + 1);
  }
  cam.position.copy(c).addScaledVector(dir, Math.max(dist, 1));
  cam.near = Math.max(0.05, dist / 60); cam.far = dist * 20 + 200;
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  return c;
}

// ---------------------------------------------------------------- the stage
export class Stage {
  constructor({ cat, container = null, canvas = null, alpha = true, pixelRatio = 1 }) {
    const r = new THREE.WebGLRenderer({ ...(canvas ? { canvas } : {}), antialias: true, alpha, preserveDrawingBuffer: true });
    r.setPixelRatio(pixelRatio);
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.92;
    r.localClippingEnabled = true;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    if (container) container.appendChild(r.domElement);
    this.r = r; this.cat = cat; this.env = makeEnvironments(r);
    this.scene = new THREE.Scene(); this.scene.environment = this.env.studio;
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 5000);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4);
    this.ctx = { cat, env: this.env, clip: this.clip };
    this.key = new THREE.DirectionalLight(0xffffff, 0.6);
    this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); this.key.shadow.radius = 9; this.key.shadow.bias = -0.0004;
    this.scene.add(this.key, this.key.target);
    this.catcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.2 }));
    this.catcher.receiveShadow = true; this.catcher.visible = false; this.scene.add(this.catcher);
    this.loader = new GLTFLoader();
    this.look = { metal: 'gold14y', finish: 'polished', chain: 'none', chain_d: 0.6, anchors: [] };
    this.bg = 'dark'; this.box = new THREE.Box3(new THREE.Vector3(-5, -5, -5), new THREE.Vector3(5, 5, 5));
  }
  setSize(w, h, style = true) { this.r.setSize(w, h, style); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  dispose() { this.group.traverse(x => { if (x.isMesh) { x.geometry.dispose(); } }); }
  async load(url, look = {}) {
    const gltf = await this.loader.loadAsync(url);
    Object.assign(this.look, look);
    const obj = prepareModel(gltf.scene, this.ctx, this.look);
    this.group.children.forEach(c => c.traverse(x => { if (x.isMesh) { x.geometry.dispose(); x.material.dispose?.(); } }));
    this.group.clear(); this.group.rotation.set(0, 0, 0); this.group.add(obj);
    this.model = obj;
    this.box = new THREE.Box3().setFromObject(obj);
    this.updateChain();
    this.layoutBackdrop();
    return obj;
  }
  metalMaterial() { return metalMaterial(this.ctx, this.look.metal, this.look.finish); }
  setMetal(id, finish = this.look.finish) {
    this.look.metal = id; this.look.finish = finish;
    const mat = this.metalMaterial();
    this.group.traverse(o => { if ((o.isMesh || o.isInstancedMesh) && ['metal', 'display', 'chain'].includes(o.userData.kind)) { o.material = mat; } });
  }
  updateChain() {
    if (this.chain) { this.group.remove(this.chain); this.chain.traverse(x => x.geometry?.dispose()); this.chain = null; }
    const { chain, chain_d, anchors } = this.look;
    if (!chain || chain === 'none' || !anchors?.length) return;
    const h = this.box.getSize(new THREE.Vector3()).y;
    this.chain = makeChain(anchors, { style: chain, d: chain_d || 0.6, height: Math.max(40, h * 4), material: this.metalMaterial() });
    this.group.add(this.chain);
  }
  // backdrop: dark (app default), light / white seamless with a soft shadow, or transparent
  setBackground(mode = 'dark', ground = 'auto') {
    this.bg = mode; this.ground = ground;
    if (mode === 'light' || mode === 'white') {
      if (mode === 'white') this.scene.background = new THREE.Color('#ffffff');
      else {
        const c = document.createElement('canvas'); c.width = 4; c.height = 256;
        const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, '#e9e9e7'); gr.addColorStop(0.6, '#f6f6f4'); gr.addColorStop(1, '#fbfbfa');
        g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.scene.background = t;
      }
      this.catcher.visible = true;
    } else {
      this.scene.background = mode === 'dark-solid' ? new THREE.Color('#0d0e10') : null;
      this.catcher.visible = false;
    }
    this.layoutBackdrop();
  }
  layoutBackdrop() {
    const b = this.box, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), R = s.length();
    const floor = this.ground === 'floor' || (this.ground === 'auto' && s.z > 0.55 * Math.max(s.x, s.y));   // rings stand up, flat pieces lie down
    this.catcher.scale.set(R * 8, R * 8, 1);
    if (floor) { this.catcher.rotation.set(-Math.PI / 2, 0, 0); this.catcher.position.set(c.x, b.min.y - 0.02, c.z); this.key.position.copy(c).add(new THREE.Vector3(R * 0.6, R * 3, R * 1.2)); }
    else { this.catcher.rotation.set(0, 0, 0); this.catcher.position.set(c.x, c.y, b.min.z - 0.05); this.key.position.copy(c).add(new THREE.Vector3(R * 0.5, R * 1.4, R * 3)); }
    this.key.target.position.copy(c);
    const sc = this.key.shadow.camera; sc.left = sc.bottom = -R * 1.2; sc.right = sc.top = R * 1.2; sc.near = 0.1; sc.far = R * 8; sc.updateProjectionMatrix();
  }
  frame(view) { return frameCamera(this.cam, this.box, view); }
  render() { this.r.render(this.scene, this.cam); }
}
