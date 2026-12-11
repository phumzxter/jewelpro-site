/* jewelpro.ai landing page: small progressive enhancements, no dependencies */
(function () {
  var doc = document.documentElement;
  doc.classList.add('js');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Nav hairline after scrolling
  var nav = document.querySelector('.nav');
  function onScroll() { if (nav) nav.classList.toggle('scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Photo / model comparison sliders
  document.querySelectorAll('.compare').forEach(function (box) {
    var input = box.querySelector('input');
    if (!input) return;
    function set(v) { box.style.setProperty('--pos', v + '%'); }
    input.addEventListener('input', function () { box.dataset.touched = '1'; set(input.value); });
    set(input.value);
    if (reduce || !('IntersectionObserver' in window)) return;
    // One gentle sweep the first time it is seen, so people know it moves
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      var from = 88, to = +input.value, t0 = null, dur = 1700;
      function step(t) {
        if (box.dataset.touched) return;
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        set(from + (to - from) * e);
        if (k < 1) requestAnimationFrame(step);
      }
      set(from);
      setTimeout(function () { requestAnimationFrame(step); }, 500);
    }, { threshold: 0.5 });
    io.observe(box);
  });

  if (!('IntersectionObserver' in window)) {
    document.querySelectorAll('.rv').forEach(function (el) { el.classList.add('in'); });
    document.querySelectorAll('.step').forEach(function (el) { el.classList.add('on'); });
    return;
  }

  // Reveal on scroll
  var rio = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  document.querySelectorAll('.rv').forEach(function (el) { rio.observe(el); });

  // How it works: the step nearest the middle of the screen drives the sticky picture
  var steps = [].slice.call(document.querySelectorAll('.step'));
  var panels = [].slice.call(document.querySelectorAll('.stage .panel'));
  function activate(i) {
    steps.forEach(function (s, k) { s.classList.toggle('on', k === i); });
    panels.forEach(function (p, k) { p.classList.toggle('on', k === i); });
  }
  if (steps.length) {
    activate(0);
    var sio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) activate(steps.indexOf(e.target)); });
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    steps.forEach(function (s) { sio.observe(s); });
  }
})();
