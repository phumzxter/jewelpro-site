// Landing page v3: the real 3D model, turned by dragging, with a metal colour that can be changed. Uses the app's own viewer (viewer3d.js),
// so the stones are ray-traced the same way. Loaded on demand by site.js.
import * as THREE from 'three';
import { Stage, frameCamera } from './viewer3d.js';

export async function mount(holder, { glb, cat, look, view, tint = [1.0, 0.8, 0.47], fit = 0.78 }) {
  const [catJ, lookJ] = await Promise.all([fetch(cat).then(r => r.json()), fetch(look).then(r => r.json())]);
  const stage = new Stage({ cat: catJ, container: holder, alpha: true, pixelRatio: Math.min(window.devicePixelRatio || 1, 2) });
  stage.ctx.metalEnv = 'room';                 // soft room light: closer to the photo's warm gold than the app's black-flag tent
  stage.r.toneMappingExposure = 1.15;
  stage.cam.fov = 24;
  const size = () => { const w = holder.clientWidth || 600, h = holder.clientHeight || w; stage.setSize(w, h); };
  size();
  await stage.load(glb, lookJ);
  stage.setBackground('transparent');
  // metal colour matched by eye to the photo (paler, warmer than the app's F0)
  const metals = [];
  stage.group.traverse(o => { if (o.isMesh && o.userData.kind === 'metal') metals.push(o.material); });
  metals.forEach(m => m.color.setRGB(...tint));

  // turn the model about its own centre, camera fixed at the photo's view
  const c = stage.box.getCenter(new THREE.Vector3());
  stage.model.position.sub(c);
  stage.group.position.copy(c);
  frameCamera(stage.cam, stage.box, view, 1.0);
  // keep the whole piece in frame whichever way it is turned
  const R = stage.box.getSize(new THREE.Vector3()).length() / 2;
  const dMin = R / Math.sin(THREE.MathUtils.degToRad(stage.cam.fov) / 2) * fit;
  const dir = stage.cam.position.clone().sub(c).normalize();
  const dist = Math.max(stage.cam.position.distanceTo(c), dMin);
  stage.cam.position.copy(c).addScaledVector(dir, dist);
  stage.cam.near = dist / 60; stage.cam.far = dist * 20;
  stage.cam.updateProjectionMatrix(); stage.cam.updateMatrixWorld(true);
  const home = stage.group.quaternion.clone();

  let queued = false, vx = 0, vy = 0, spin = null;
  const render = () => { queued = false; stage.render(); };
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
  const qa = new THREE.Quaternion(), up = new THREE.Vector3(), right = new THREE.Vector3();
  function turn(dx, dy) {
    up.set(0, 1, 0).applyQuaternion(stage.cam.quaternion);
    right.set(1, 0, 0).applyQuaternion(stage.cam.quaternion);
    qa.setFromAxisAngle(up, dx * 0.005); stage.group.quaternion.premultiply(qa);
    qa.setFromAxisAngle(right, dy * 0.005); stage.group.quaternion.premultiply(qa);
    draw();
  }
  function coast() {
    vx *= 0.92; vy *= 0.92;
    if (Math.abs(vx) + Math.abs(vy) < 0.05) { spin = null; return; }
    turn(vx, vy); spin = requestAnimationFrame(coast);
  }
  new ResizeObserver(() => { size(); draw(); }).observe(holder);
  stage.render();
  return {
    // metal colour (linear RGB), eased
    tint(rgb, ms = 350) {
      if (!metals.length) return;
      const a = metals[0].color.clone(), b = new THREE.Color().setRGB(...rgb), t0 = performance.now();
      const step = t => { const k = Math.min(1, (t - t0) / ms); metals.forEach(m => m.color.lerpColors(a, b, k)); stage.render(); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    },
    // ease the model by a total drag of (dx, dy) pixels: used for the opening move
    pose(dx, dy, ms = 900) {
      let done = 0; const t0 = performance.now();
      return new Promise(res => {
        const step = t => {
          const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          turn((e - done) * dx, (e - done) * dy); done = e;
          k < 1 ? requestAnimationFrame(step) : res();
        };
        requestAnimationFrame(step);
      });
    },
    drag(dx, dy) { if (spin) { cancelAnimationFrame(spin); spin = null; } vx = dx; vy = dy; turn(dx, dy); },
    release() { if (!spin) spin = requestAnimationFrame(coast); },
    // back to the photo's view, eased
    home(ms = 450) {
      if (spin) { cancelAnimationFrame(spin); spin = null; }
      const from = stage.group.quaternion.clone(), t0 = performance.now();
      return new Promise(res => {
        const step = t => {
          const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
          stage.group.quaternion.slerpQuaternions(from, home, e); stage.render();
          k < 1 ? requestAnimationFrame(step) : res();
        };
        requestAnimationFrame(step);
      });
    },
  };
}
