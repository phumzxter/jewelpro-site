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

  // Photo / model comparison slider
  document.querySelectorAll('.compare').forEach(function (box) {
    var input = box.querySelector('input');
    if (!input) return;
    function set(v) { box.style.setProperty('--pos', v + '%'); }
    input.addEventListener('input', function () { box.dataset.touched = '1'; set(input.value); });
    set(input.value);
    if (reduce || !canWatch) return;
    // One gentle sweep the first time it is seen, so people know it moves
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      io.disconnect();
      var from = 78, to = +input.value, t0 = null, dur = 1600;
      function step(t) {
        if (box.dataset.touched) return;
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        set(from + (to - from) * e);
        if (k < 1) requestAnimationFrame(step);
      }
      set(from);
      setTimeout(function () { requestAnimationFrame(step); }, 600);
    }, { threshold: 0.5 });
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
