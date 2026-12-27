// Coming soon page: one piece of jewellery at a time, drawn as a field of dots (ordered dithering), slowly turning,
// swapped every 3 seconds. The pieces are real models from the app (assets/3d/soon-*.glb); stones keep their colour.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const V = '202612280400';
// name, file, starting tilt (x, y, z in degrees), how much of the screen it may fill, whether it turns right round
// (flat pieces only sway, so their back is never shown)
const PIECES = [
  ['Ring', 'soon-ring', [-62, 0, 18], 0.95, true],
  ['Earrings', 'soon-earrings', [0, 0, 0], 0.86, false],
  ['Bracelet', 'soon-bracelet', [-64, 0, 14], 1.0, true],
  ['Brooch', 'soon-brooch', [-14, 0, 8], 0.92, false],
];
const GEMS = { pink_sapphire: '#f0508c', ruby: '#e0213f', sapphire: '#2b5cf0', emerald: '#14b06a', amethyst: '#a060f0', tourmaline: '#e05aa0', garnet: '#b01838', lab_diamond: '#f3f6ff', diamond: '#f3f6ff', pearl: '#f2ece0' };
const BG = new THREE.Color('#050505'), METAL = new THREE.Color('#e9e4d9');
const HOLD = 3000, FADE = 450;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('c'), label = document.getElementById('what');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' }); } catch (e) { renderer = null; }
if (renderer) start();

function start() {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  cam.position.set(0, 0, 9);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 6, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.5); rim.position.set(-5, -2, -3); scene.add(rim);
  const metal = new THREE.MeshStandardMaterial({ color: 0xa9a59c, metalness: 1, roughness: 0.42 });
  const gemMats = {};
  const gem = hex => gemMats[hex] || (gemMats[hex] = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.4, metalness: 0.1, roughness: 0.12, flatShading: true }));

  // the picture is rendered small, then every cell of the screen becomes one dot, on or off
  const target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const post = new THREE.ShaderMaterial({
    uniforms: { tex: { value: target.texture }, res: { value: new THREE.Vector2() }, px: { value: 5 }, amt: { value: 0 }, bg: { value: BG }, metal: { value: METAL } },
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tex; uniform vec2 res; uniform float px, amt; uniform vec3 bg, metal;
      float sat0(vec3 c){ float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)); return smoothstep(0.10, 0.45, (hi - lo) / max(hi, 0.001)); }
      float b2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      float b4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }
      void main(){
        vec2 cell = floor(gl_FragCoord.xy / px), f = fract(gl_FragCoord.xy / px);
        vec3 c = texture2D(tex, (cell + 0.5) * px / res).rgb;
        float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
        float lum = pow(clamp(dot(c, vec3(0.299, 0.587, 0.114)), 0.0, 1.0), 0.7);
        lum = max(lum, sat0(c) * 0.5);
        float sat = smoothstep(0.10, 0.45, (hi - lo) / max(hi, 0.001));
        vec3 col = mix(metal, c / max(hi, 0.001), sat);
        float on = step(b4(cell) + 0.03, lum * amt) * step(f.x, 0.74) * step(f.y, 0.74);
        gl_FragColor = vec4(mix(bg, col, on), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post), quadScene = new THREE.Scene(), quadCam = new THREE.Camera();
  quadScene.add(quad);

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    const px = Math.max(3, Math.round((innerWidth < 700 ? 3.4 : 4.6) * dpr));
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    target.setSize(Math.ceil(w / px), Math.ceil(h / px));
    post.uniforms.res.value.set(w, h); post.uniforms.px.value = px;
    cam.aspect = w / h; cam.updateProjectionMatrix();
    models.forEach(fit);
  }
  // a model fills `share` of the smaller side of the screen, whichever way it is turned
  function fit(m) {
    if (!m) return;
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.position.z, side = Math.min(half, half * cam.aspect);
    m.holder.scale.setScalar(side * m.share / m.radius);
  }

  const models = PIECES.map(() => null), loader = new GLTFLoader();
  function load(i) {
    const [name, file, tilt, share, spin] = PIECES[i];
    return loader.loadAsync(`assets/3d/${file}.glb?v=${V}`).then(g => {
      const box = new THREE.Box3().setFromObject(g.scene), c = box.getCenter(new THREE.Vector3());
      g.scene.traverse(o => {
        if (!o.isMesh) return;
        const p = (o.name || '').split('__');
        if (p[0] === 'stone') { const k = (p[2] || '').split('~'); o.material = gem(k[1] ? '#' + k[1] : GEMS[k[0]] || '#f3f6ff'); }
        else { o.material = metal; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); }
      });
      g.scene.position.sub(c);
      const tilted = new THREE.Group(); tilted.add(g.scene); tilted.rotation.set(...tilt.map(THREE.MathUtils.degToRad));
      const holder = new THREE.Group(); holder.add(tilted); holder.visible = false; scene.add(holder);
      models[i] = { name, holder, share, spin, radius: box.getSize(new THREE.Vector3()).length() / 2 };
      fit(models[i]);
    }).catch(e => console.warn('piece unavailable', file, e));
  }

  let cur = -1, t0 = 0, swapAt = 0, phase = 'in', raf = 0;
  function show(i, now) {
    models.forEach((m, k) => { if (m) m.holder.visible = k === i; });
    cur = i; label.textContent = models[i].name; label.classList.remove('off');
    phase = 'in'; t0 = now; swapAt = now + HOLD;
  }
  function next() { for (let k = 1; k <= models.length; k++) { const i = (cur + k) % models.length; if (models[i]) return i; } return cur; }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (cur < 0) return;
    const m = models[cur];
    if (!still) m.holder.rotation.y = m.spin ? (now - t0) * 0.00042 - 0.5 : Math.sin((now - t0) * 0.0011 - 0.9) * 0.62;
    let amt = 1;
    if (phase === 'in') { amt = Math.min(1, (now - t0) / FADE); if (amt >= 1) phase = 'hold'; }
    if (phase === 'hold' && now >= swapAt - FADE && next() !== cur) { phase = 'out'; label.classList.add('off'); }
    if (phase === 'out') { amt = Math.max(0, (swapAt - now) / FADE); if (amt <= 0) { show(next(), now); amt = 0; } }
    post.uniforms.amt.value = amt * amt * (3 - 2 * amt);
    renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 1); renderer.render(scene, cam);
    renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
  }
  addEventListener('resize', size);
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { const now = performance.now(); if (cur >= 0) { t0 = now - FADE; swapAt = now + HOLD; phase = 'hold'; } raf = requestAnimationFrame(frame); }
  });
  size();
  load(0).then(() => { if (models[0]) show(0, performance.now()); raf = requestAnimationFrame(frame); return load(1); }).then(() => load(2)).then(() => load(3))
    .then(() => { if (cur < 0 && models.some(Boolean)) show(next(), performance.now()); });
  window.__soon = { models, show: i => show(i, performance.now()), hold: () => { swapAt = Infinity; } };
}
