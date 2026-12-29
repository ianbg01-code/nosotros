// Movimiento: las tarjetas aparecen subiendo al bajar o al cambiar de pantalla, y lo que se toca da un rebotito.
// Lo que se vuelve a dibujar sin que cambies de pantalla (una actualización en vivo) aparece sin animación,
// para que la pantalla no "baile" cada vez que llegan datos.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var SEL = '.glass, .menu, .hubTile, .sub, .tend, .moods > *, .pings > *, .sg, .anoCard';
  var ventana = Date.now() + 3000; // al abrir, todo lo primero que se dibuja entra animado
  var abrirVentana = function () { ventana = Date.now() + 900; };
  var lote = 0, loteT = 0;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var n = e.target;
      if (!e.isIntersecting) return;
      io.unobserve(n);
      var ahora = performance.now();
      if (ahora - loteT > 120) lote = 0;
      loteT = ahora;
      n.style.setProperty('--rv-d', Math.min(lote++ * 50, 350) + 'ms'); // escalonado, con tope
      n.classList.add('rv-in');
    });
  }, { rootMargin: '0px 0px -6% 0px' });
  function vigilar(raiz) {
    if (!raiz.querySelectorAll) return;
    var nodos = raiz.matches && raiz.matches(SEL) ? [raiz] : [];
    raiz.querySelectorAll(SEL).forEach(function (n) { nodos.push(n); });
    nodos.forEach(function (n) {
      if (n.dataset.rv || n.closest('.tabbar, .toast, .overlay .sheet > header')) return;
      n.dataset.rv = '1';
      // Fuera de un cambio de pantalla (una actualización en vivo) se muestra tal cual, sin parpadeo.
      if (Date.now() > ventana) return;
      // Dentro de algo que ya aparece animado no se anima otra vez.
      var p = n.parentElement && n.parentElement.closest(SEL);
      if (p && p.classList.contains('rv')) return;
      n.classList.add('rv');
      io.observe(n);
    });
  }
  function iniciar() {
    vigilar(document.body);
    new MutationObserver(function (ms) {
      ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) vigilar(n); }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  // Cambiar de pantalla, segmento, hub u hoja: lo que aparezca entra animado.
  var NAV = '.tabbar button, [data-hub], [data-hubback], [data-open], [data-plan], [data-go], [role=tab], .back';
  // Lo que se toca da un rebotito.
  var TOQUE = 'button:not(.link):not([disabled]), [role=button], .hubTile, label.check, label.pickPhoto';
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target;
    if (!t) return;
    if (t.closest(NAV)) abrirVentana();
    var b = t.closest(TOQUE);
    if (b && !b.closest('.sheet > header')) { b.classList.remove('boing'); void b.offsetWidth; b.classList.add('boing'); }
  }, true);
  document.addEventListener('animationend', function (ev) {
    if (ev.animationName === 'boing' || ev.animationName === 'salto') { var b = ev.target.closest('.boing'); if (b) b.classList.remove('boing'); }
    if (ev.animationName === 'rvMov' && ev.target.classList.contains('rv-in')) ev.target.classList.remove('rv', 'rv-in');
  });
  window.addEventListener('popstate', abrirVentana);
  // Portada en capas: al bajar, la foto va a media velocidad y el brillo un poco más rápido (profundidad).
  var pxPend = false;
  function capas() {
    pxPend = false;
    var p = document.getElementById('portada'); if (!p || p.hidden) return;
    var y = Math.max(0, Math.min(window.scrollY, 900));
    p.style.setProperty('--py', y.toFixed(1));
  }
  window.addEventListener('scroll', function () { if (!pxPend) { pxPend = true; requestAnimationFrame(capas); } }, { passive: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
