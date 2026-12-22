/* jewelpro.ai landing page v3: small progressive enhancements, no dependencies */
(function () {
  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canWatch = 'IntersectionObserver' in window;
  var MOD = '../3d/jp3d.js?v=202612230900';

  // Dark mode: the button flips it and remembers the choice; with no saved choice the page follows the device
  var themeBtn = document.querySelector('.theme-btn'), themeMeta = document.querySelector('meta[name="theme-color"]');
  function showTheme(t) {
    doc.dataset.theme = t;
    if (themeMeta) themeMeta.content = t === 'dark' ? '#121213' : '#f4f1ea';
    if (themeBtn) { themeBtn.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false'); themeBtn.setAttribute('aria-label', t === 'dark' ? 'Light mode' : 'Dark mode'); }
  }
  showTheme(doc.dataset.theme === 'dark' ? 'dark' : 'light');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var t = doc.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('jp_theme', t); } catch (e) {}
    showTheme(t);
  });
  var mqDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  if (mqDark && mqDark.addEventListener) mqDark.addEventListener('change', function (e) {
    var saved = null; try { saved = localStorage.getItem('jp_theme'); } catch (x) {}
    if (saved !== 'dark' && saved !== 'light') showTheme(e.matches ? 'dark' : 'light');
  });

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
  if (nav && menuBtn) {
    menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    nav.querySelectorAll('.nav-links a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    var phone = window.matchMedia && window.matchMedia('(max-width: 860px)');
    if (phone && phone.addEventListener) {
      phone.addEventListener('change', function (e) { if (!e.matches && nav.classList.contains('open')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
    }
  }

  // A picture that becomes the real 3D model (assets/3d, loaded on demand) and turns when dragged. Sideways drags
  // turn it on touch screens, so the page still scrolls. Returns { enter, leave, tint, on }.
  function model3d(box, holder, btn, opts) {
    var txt = btn && btn.querySelector('span');
    var loading = null, v3 = null, is3d = false, drag = null, wantTint = null;
    var host = opts.host || box;
    function load() {
      if (!loading) {
        var d = (opts.data || box).dataset;
        var v = d.view.split(',').map(Number), tint = d.tint.split(',').map(Number);
        loading = import(MOD).then(function (m) {
          return m.mount(holder, { glb: d.glb, cat: d.cat, look: d.look, tint: wantTint || tint, centre: d.centre || '', swap: d.swap || '', zoom: +d.zoom || 0, shift: +d.shift || 0, fit: opts.fit || 0.78, view: { az: v[0], el: v[1], roll: v[2] } });
        }).then(function (x) { v3 = x; return x; }, function (err) { console.warn('3D view unavailable', err); if (btn) btn.hidden = true; return null; });
      }
      return loading;
    }
    function enter(quiet) {
      if (is3d) return loading;
      is3d = true; host.classList.add('loading');
      return load().then(function (x) {
        host.classList.remove('loading');
        if (!x || !is3d) return x;
        host.classList.add('is3d');
        if (txt) txt.textContent = opts.back || 'Back';
        if (btn && opts.backLabel) btn.setAttribute('aria-label', opts.backLabel);
        if (x.open) x.open(reduce ? 1 : 900);
        if (opts.turnTint) x.tint(opts.turnTint, 900);
        if (!quiet && !reduce) x.pose(opts.pose ? opts.pose[0] : 70, opts.pose ? opts.pose[1] : -90, 1100);   // a slow tip towards a three-quarter view
        return x;
      });
    }
    function leave() {
      if (!is3d) return;
      is3d = false;
      if (txt) txt.textContent = opts.label || '3D';
      if (btn && opts.frontLabel) btn.setAttribute('aria-label', opts.frontLabel);
      if (v3 && opts.turnTint) v3.tint((opts.data || box).dataset.tint.split(',').map(Number));
      (v3 ? v3.home() : Promise.resolve()).then(function () { if (!is3d) { host.classList.remove('is3d'); if (opts.onLeave) opts.onLeave(); } });
    }
    if (btn) btn.addEventListener('click', function () { if (is3d) leave(); else enter(); });
    box.addEventListener('pointerdown', function (e) {
      if (opts.ready && !opts.ready()) return;
      if ((btn && btn.contains(e.target)) || (e.button !== undefined && e.button !== 0)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, live: e.pointerType === 'mouse' };
      if (drag.live) { e.preventDefault(); if (is3d) { box.setPointerCapture(e.pointerId); box.classList.add('dragging'); } }
    });
    box.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.live) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        if (Math.abs(dx) < 6) return;
        drag.live = true;
        if (is3d) { box.setPointerCapture(e.pointerId); box.classList.add('dragging'); }
      }
      if (!is3d) { if (Math.abs(dx) > 10) { drag = null; enter(true); } return; }   // dragging the picture opens the 3D model
      if (v3) v3.drag(e.clientX - drag.lx, e.clientY - drag.ly);
      drag.lx = e.clientX; drag.ly = e.clientY;
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (is3d && v3) v3.release();
      drag = null; box.classList.remove('dragging');
    }
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    return {
      enter: enter, leave: leave,
      tint: function (rgb) { wantTint = rgb; if (v3) v3.tint(rgb); },
      on: function () { return is3d; }
    };
  }

  // Hero: the model, and the ticket's metal swatches (weight = the model's own volume x the alloy's density)
  var flow = document.getElementById('flow');
  if (flow) {
    var stage = flow.querySelector('.stage');
    var grams = document.getElementById('grams'), alloy = document.getElementById('alloy');
    var vol = parseFloat(flow.dataset.vol);
    var sw = [].slice.call(flow.querySelectorAll('.swatches button'));
    var home = flow.dataset.tint;
    var hero = model3d(stage, stage.querySelector('.stage3d'), stage.querySelector('.turn'), {
      data: flow, host: flow.querySelector('.model'), label: 'Turn in 3D', back: 'Back', pose: [60, -95],
      onLeave: function () { pick(sw.filter(function (b) { return b.dataset.t === home; })[0], true); }
    });
    var shown = 2.71, raf = 0;
    function count(to) {
      cancelAnimationFrame(raf);
      if (reduce) { grams.textContent = to.toFixed(2); shown = to; return; }
      var from = shown, t0 = performance.now();
      (function step(t) {
        var k = Math.min(1, (t - t0) / 420), e = 1 - Math.pow(1 - k, 3);
        shown = from + (to - from) * e; grams.textContent = shown.toFixed(2);
        if (k < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    function pick(b, still) {
      if (!b) return;
      sw.forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
      alloy.textContent = b.getAttribute('aria-label');
      count(vol * parseFloat(b.dataset.d) / 1000);
      var rgb = b.dataset.t.split(',').map(Number);
      hero.tint(rgb);
      // the picture is the rose gold ring: any other metal is shown on the live model
      if (!still && !hero.on() && b.dataset.t !== home) hero.enter(true);
    }
    sw.forEach(function (b, i) {
      b.addEventListener('click', function () { pick(b); });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!d) return;
        e.preventDefault(); var n = sw[(i + d + sw.length) % sw.length]; n.focus(); pick(n);
      });
    });
    // on bigger screens download (not prepare) the 3D files once the page has settled, so the model opens quickly
    if (window.matchMedia('(min-width: 1001px) and (pointer: fine)').matches) {
      window.addEventListener('load', function () { setTimeout(function () {
        [flow.dataset.glb, flow.dataset.cat, flow.dataset.look, 'assets/3d/jp3d.js?v=202612230900'].forEach(function (u) { fetch(u).catch(function () {}); });
      }, 3500); });
    }
  }

  // Gallery models
  document.querySelectorAll('.pair .tile.m3d').forEach(function (tile) {
    model3d(tile, tile.querySelector('.stage3d'), tile.querySelector('.turn'), {
      fit: 0.98, label: '3D', back: 'Back', frontLabel: 'Turn this model in 3D', backLabel: 'Back to the picture', pose: [120, 0]
    });
  });

  // "Change it by saying so": the line is typed, then the picture changes. Click the line to see it again.
  var prompt = document.getElementById('prompt'), pics = document.getElementById('saypics');
  if (prompt && pics) {
    var typed = prompt.querySelector('.typed'), full = prompt.dataset.text, busy = false;
    // the finished ring is the real model: once the change has played it opens in 3D by itself on computers;
    // on phones the button or a sideways drag opens it (the files are only downloaded then)
    var tile = pics.querySelector('.tile'), auto = window.matchMedia('(min-width: 1001px) and (pointer: fine)').matches;
    var ring = model3d(tile, tile.querySelector('.stage3d'), tile.querySelector('.turn'), {
      fit: 0.86, label: 'Turn in 3D', back: 'Back', pose: [90, -185], turnTint: [0.62, 0.614, 0.6],      // the picture's metal is matched face-on; turned, platinum is brighter
      ready: function () { return !busy && pics.classList.contains('done'); }
    });
    function finished() { busy = false; if (auto) ring.enter(); }
    function play() {
      if (busy) return; busy = true;
      if (ring && ring.on()) { ring.leave(); setTimeout(type, 700); } else type();     // back to the picture first
    }
    function type() {
      pics.classList.remove('done'); typed.textContent = '';
      var pic = pics.querySelector('.after'), ready = false;      // the change never plays before its picture has arrived
      pic.loading = 'eager';
      var got = pic.decode ? pic.decode().catch(function () {}) : Promise.resolve();
      Promise.race([got, new Promise(function (r) { setTimeout(r, 8000); })]).then(function () { ready = true; });
      var i = 0;
      (function key() {
        typed.textContent = full.slice(0, ++i);
        if (i < full.length) setTimeout(key, 38 + Math.random() * 60);
        else setTimeout(function change() {
          if (!ready) { setTimeout(change, 60); return; }
          pics.classList.add('done'); setTimeout(finished, 1250);
        }, 450);
      })();
    }
    if (reduce || !canWatch) pics.classList.add('done');
    else {
      typed.textContent = '';
      var pio = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { pio.disconnect(); setTimeout(play, 350); } }, { threshold: 0.55 });
      pio.observe(pics);
      prompt.addEventListener('click', play);
    }
  }

  // Reveal on scroll (content stays visible without this)
  if (reduce || !canWatch) return;
  doc.classList.add('anim');
  var rio = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
  document.querySelectorAll('.rv').forEach(function (el) { rio.observe(el); });
})();
