/* jewelpro.ai landing page: small progressive enhancements, no dependencies */
(function () {
  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canWatch = 'IntersectionObserver' in window;

  // Nav: hairline after scrolling, phone menu
  var nav = document.querySelector('.nav');
  var menuBtn = document.querySelector('.menu-btn');
  function onScroll() { if (nav) nav.classList.toggle('scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  var animT = 0;
  function setMenu(open) {
    if (nav.classList.contains('open') === open) return;
    // the menu fades only while it is being opened or closed (not when the layout changes under it)
    nav.classList.add('menu-anim'); clearTimeout(animT);
    animT = setTimeout(function () { nav.classList.remove('menu-anim'); }, 350);
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  // leaving the phone layout with the menu open: close it
  var phone = window.matchMedia && window.matchMedia('(max-width: 820px)');
  if (phone && phone.addEventListener && nav && menuBtn) {
    phone.addEventListener('change', function (e) { if (!e.matches && nav.classList.contains('open')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
  }
  if (nav && menuBtn) {
    menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    nav.querySelectorAll('.nav-links a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  // Photo / model comparison. Drag anywhere on the picture (or tap, or arrow keys) to slide between the photo and the
  // model; the line follows the finger exactly. "Turn in 3D" swaps the picture for the real 3D model (assets/3d, loaded
  // on demand) that turns when dragged; "Back to the photo" returns. Touch only takes over on a clear sideways move.
  document.querySelectorAll('.compare').forEach(function (box) {
    var input = box.querySelector('input');
    var fig = box.closest('figure');
    var labPhoto = fig && fig.querySelector('.lab-photo'), labModel = fig && fig.querySelector('.lab-model');
    var turnBtn = box.querySelector('.turn'), turnTxt = turnBtn && turnBtn.querySelector('span');
    var holder = box.querySelector('.stage3d');
    var pos = 50, want = 50, queued = false, touched = false, drag = null, view3d = null, loading = null, is3d = false;
    function paint() {
      queued = false; pos = want;
      box.style.setProperty('--pos', pos + '%');
      if (input) input.value = pos;
      if (labPhoto) { labPhoto.classList.toggle('on', pos > 62); labPhoto.classList.toggle('off', pos < 38); }
      if (labModel) { labModel.classList.toggle('on', pos < 38); labModel.classList.toggle('off', pos > 62); }
    }
    function set(v, now) {
      want = Math.max(0, Math.min(100, v));
      if (now) paint(); else if (!queued) { queued = true; requestAnimationFrame(paint); }
    }
    function at(e) { var r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; }
    function ease(on) { box.classList.toggle('easing', on); }

    function load3d() {
      if (!holder || !box.dataset.glb) return null;
      if (!loading) {
        var v = (box.dataset.view || '30,20,0').split(',').map(Number);
        var tint = box.dataset.tint ? box.dataset.tint.split(',').map(Number) : undefined;
        loading = import('../3d/hero3d.js?v=202612131010').then(function (m) {
          return m.mount(holder, { glb: box.dataset.glb, cat: box.dataset.cat, look: box.dataset.look, tint: tint,
            view: { az: v[0], el: v[1], roll: v[2] } });
        }).then(function (v3) { view3d = v3; return v3; }, function (err) {
          console.warn('3D view unavailable', err); if (turnBtn) turnBtn.hidden = true; return null;
        });
      }
      return loading;
    }
    function enter3d() {
      if (is3d) return;
      is3d = true; touched = true;
      box.classList.add('loading');
      var p = load3d();
      if (!p) { is3d = false; box.classList.remove('loading'); return; }
      p.then(function (v3) {
        box.classList.remove('loading');
        if (!v3 || !is3d) return;
        box.classList.add('is3d'); ease(true); set(0, true);
        if (turnTxt) turnTxt.textContent = 'Back to the photo';
        // a slow half turn so it is clear the model moves
        var n = 0;
        (function spin() { if (!is3d || drag || n++ > 50) { v3.release(); return; } v3.drag(2.4, 0); requestAnimationFrame(spin); })();
      });
    }
    function leave3d() {
      if (!is3d) return;
      is3d = false;
      if (turnTxt) turnTxt.textContent = 'Turn in 3D';
      (view3d ? view3d.home() : Promise.resolve()).then(function () {
        if (is3d) return;
        box.classList.remove('is3d'); ease(true); set(50, true);
      });
    }

    box.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (turnBtn && turnBtn.contains(e.target)) return;
      touched = true;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, live: e.pointerType === 'mouse', moved: false };
      if (drag.live) {
        box.setPointerCapture(e.pointerId); box.classList.add('dragging'); e.preventDefault();
        if (!is3d) { ease(false); set(at(e), true); }      // the line jumps to the pointer and then follows it exactly
      }
    });
    box.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.live) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        if (Math.abs(dx) < 6) return;
        drag.live = true; box.setPointerCapture(e.pointerId); box.classList.add('dragging');
      }
      drag.moved = true;
      if (is3d) { if (view3d) view3d.drag(e.clientX - drag.lx, e.clientY - drag.ly); }
      else { ease(false); set(at(e)); }
      drag.lx = e.clientX; drag.ly = e.clientY;
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (is3d) { if (view3d) view3d.release(); }
      else if (e.type === 'pointerup' && !drag.moved && !drag.live) { ease(true); set(at(e), true); }   // a tap glides there
      drag = null; box.classList.remove('dragging');
    }
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    if (input) input.addEventListener('input', function () { touched = true; if (is3d) leave3d(); else { ease(true); set(+input.value, true); } });
    if (turnBtn) turnBtn.addEventListener('click', function () { if (is3d) leave3d(); else enter3d(); });
    set(50, true);
    // on bigger screens download (not prepare) the 3D files once the page has settled, so "Turn in 3D" opens quickly
    // without any work on the page while people slide
    if (holder && box.dataset.glb && window.matchMedia('(min-width: 1001px) and (pointer: fine)').matches) {
      window.addEventListener('load', function () { setTimeout(function () {
        [box.dataset.glb, box.dataset.cat, box.dataset.look, 'assets/3d/hero3d.js?v=202612131010']
          .forEach(function (u) { fetch(u).catch(function () {}); });
      }, 3500); });
    }
    if (reduce || !canWatch) return;
    // A gentle sweep the first time it is seen, so people know it moves
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      var keys = [[0, 50], [900, 80], [1900, 22], [2700, 50]], t0 = null;
      function smooth(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
      function step(t) {
        if (touched) return;
        if (t0 === null) t0 = t;
        var dt = t - t0, i = 1;
        while (i < keys.length - 1 && dt > keys[i][0]) i++;
        var a = keys[i - 1], b = keys[i], k = Math.min(1, (dt - a[0]) / (b[0] - a[0]));
        ease(false); set(a[1] + (b[1] - a[1]) * smooth(k), true);
        if (dt < keys[keys.length - 1][0]) requestAnimationFrame(step);
      }
      setTimeout(function () { requestAnimationFrame(step); }, 500);
    }, { threshold: 0.6 });
    io.observe(box);
  });

  // Gallery models: "3D" swaps the still picture for the real model, which turns when dragged (sideways on touch,
  // so the page still scrolls). The button then reads "Back" and returns to the picture.
  document.querySelectorAll('.tile.m3d').forEach(function (tile) {
    var btn = tile.querySelector('.turn'), txt = btn.querySelector('span'), holder = tile.querySelector('.stage3d');
    var loading = null, v3 = null, is3d = false, drag = null;
    function load() {
      if (!loading) {
        var v = tile.dataset.view.split(',').map(Number), tint = tile.dataset.tint.split(',').map(Number);
        loading = import('../3d/hero3d.js?v=202612131010').then(function (m) {
          return m.mount(holder, { glb: tile.dataset.glb, cat: tile.dataset.cat, look: tile.dataset.look, tint: tint, fit: 0.98,
            view: { az: v[0], el: v[1], roll: v[2] } });
        }).then(function (x) { v3 = x; return x; }, function (err) { console.warn('3D view unavailable', err); btn.hidden = true; return null; });
      }
      return loading;
    }
    function enter() {
      is3d = true; tile.classList.add('loading');
      load().then(function (x) {
        tile.classList.remove('loading');
        if (!x || !is3d) return;
        tile.classList.add('is3d'); txt.textContent = 'Back'; btn.setAttribute('aria-label', 'Back to the picture');
        var n = 0;
        (function spin() { if (!is3d || drag || n++ > 50) { x.release(); return; } x.drag(2.4, 0); requestAnimationFrame(spin); })();
      });
    }
    function leave() {
      is3d = false; txt.textContent = '3D'; btn.setAttribute('aria-label', 'Turn this model in 3D');
      (v3 ? v3.home() : Promise.resolve()).then(function () { if (!is3d) tile.classList.remove('is3d'); });
    }
    btn.addEventListener('click', function () { if (is3d) leave(); else enter(); });
    tile.addEventListener('pointerdown', function (e) {
      if (btn.contains(e.target) || (e.button !== undefined && e.button !== 0)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, live: e.pointerType === 'mouse' };
      if (drag.live) { e.preventDefault(); if (is3d) { tile.setPointerCapture(e.pointerId); tile.classList.add('dragging'); } }
    });
    tile.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.live) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        if (Math.abs(dx) < 6) return;
        drag.live = true;
        if (is3d) { tile.setPointerCapture(e.pointerId); tile.classList.add('dragging'); }
      }
      if (!is3d) { if (Math.abs(dx) > 10) { drag = null; enter(); } return; }   // dragging the picture opens the 3D model
      if (v3) v3.drag(e.clientX - drag.lx, e.clientY - drag.ly);
      drag.lx = e.clientX; drag.ly = e.clientY;
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (is3d && v3) v3.release();
      drag = null; tile.classList.remove('dragging');
    }
    tile.addEventListener('pointerup', end);
    tile.addEventListener('pointercancel', end);
  });

  // Reveal on scroll (content stays visible without this)
  if (reduce || !canWatch) return;
  doc.classList.add('anim');
  var rio = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
  document.querySelectorAll('.rv').forEach(function (el) { rio.observe(el); });
})();
