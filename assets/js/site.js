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
  function setMenu(open) {
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (nav && menuBtn) {
    menuBtn.addEventListener('click', function () { setMenu(!nav.classList.contains('open')); });
    nav.querySelectorAll('.nav-links a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  // Photo / model comparison slider: drag or tap anywhere on the picture, arrow keys on the hidden range
  document.querySelectorAll('.compare').forEach(function (box) {
    var input = box.querySelector('input');
    var fig = box.closest('figure');
    var labPhoto = fig && fig.querySelector('.lab-photo'), labModel = fig && fig.querySelector('.lab-model');
    var pos = 50, touched = false, drag = null;
    function set(v) {
      pos = Math.max(0, Math.min(100, v));
      box.style.setProperty('--pos', pos + '%');
      if (input) input.value = pos;
      if (labPhoto) { labPhoto.classList.toggle('on', pos > 62); labPhoto.classList.toggle('off', pos < 38); }
      if (labModel) { labModel.classList.toggle('on', pos < 38); labModel.classList.toggle('off', pos > 62); }
    }
    function at(e) { var r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width * 100; }
    function ease(on) { box.classList.toggle('easing', on); }
    box.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      touched = true;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, live: e.pointerType === 'mouse' };
      if (drag.live) { box.setPointerCapture(e.pointerId); box.classList.add('dragging'); ease(true); set(at(e)); e.preventDefault(); }
    });
    box.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live) {
        // touch: only take over once the finger clearly moves sideways, so the page still scrolls
        var dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
        if (dy > 8 && dy > dx) { drag = null; return; }
        if (dx < 6) return;
        drag.live = true; box.setPointerCapture(e.pointerId); box.classList.add('dragging');
      }
      ease(false); set(at(e));
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live && e.type === 'pointerup') { ease(true); set(at(e)); }   // a tap jumps there
      drag = null; box.classList.remove('dragging');
    }
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    if (input) input.addEventListener('input', function () { touched = true; ease(true); set(+input.value); });
    set(50);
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
        ease(false); set(a[1] + (b[1] - a[1]) * smooth(k));
        if (dt < keys[keys.length - 1][0]) requestAnimationFrame(step);
      }
      setTimeout(function () { requestAnimationFrame(step); }, 500);
    }, { threshold: 0.6 });
    io.observe(box);
  });

  // Reveal on scroll (content stays visible without this)
  if (reduce || !canWatch) return;
  doc.classList.add('anim');
  var rio = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
  document.querySelectorAll('.rv').forEach(function (el) { rio.observe(el); });
})();
