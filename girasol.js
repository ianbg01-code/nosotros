// De día (luz.js: amanecer, dia o atardecer), al abrir la app un girasol se levanta en Inicio
// y, a su lado, un bolillo calentito crece con él y suelta vapor. Luego todo se difumina y se quita.
// Solo transform y opacity (las animaciones están en movimiento.css, bloque "Girasol y bolillo de Inicio").
// Se muestra una vez por carga de página, y otra vez si la app vuelve de segundo plano tras más de 30 min.
// No aparece de noche. Con "reducir movimiento" solo hay un fundido corto. Nunca bloquea toques.
(function () {
  var SALE = 6400, SALE_REDUCIDO = 2600, SEG_30 = 30 * 60 * 1000;
  var app, home, jugado = false, ocultaDesde = 0, escena = null, timer = 0;
  var NS = 'http://www.w3.org/2000/svg';

  function dia() { return /^(amanecer|dia|atardecer)$/.test(document.documentElement.dataset.luz || ''); }
  function inicioVisible() { return !!app && !!home && !app.hidden && !home.hidden; }
  function reducido() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }

  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  // Girasol: viewBox 0 0 100 120, base del tallo en (50,120). Se dibuja a 92x110 px.
  function girasol() {
    var s = el('svg', { viewBox: '0 0 100 120', 'class': 'gs-girasol', 'aria-hidden': 'true' });
    var tallo = el('g', { 'class': 'gs-tallo' }, s);
    el('path', { d: 'M50 120 L50 46', fill: 'none', stroke: '#5f9a3c', 'stroke-width': '4.2', 'stroke-linecap': 'round' }, tallo);
    el('path', { d: 'M50 98 C36 94 26 84 22 70 C35 70 46 80 50 98Z', fill: '#7cc152', 'class': 'gs-hoja gs-hoja-i' }, tallo);
    el('path', { d: 'M50 86 C64 82 74 72 78 58 C65 58 54 68 50 86Z', fill: '#6fb548', 'class': 'gs-hoja gs-hoja-d' }, tallo);
    var flor = el('g', { 'class': 'gs-flor' }, s);
    var petalos = el('g', { 'class': 'gs-petalos' }, flor);
    for (var i = 0; i < 14; i++) {
      el('ellipse', { cx: '50', cy: '14', rx: '6.6', ry: '13', fill: i % 2 ? '#f6b71c' : '#ffd23f',
        transform: 'rotate(' + (i * 360 / 14) + ' 50 40)' }, petalos);
    }
    var centro = el('g', { 'class': 'gs-centro' }, flor);
    el('circle', { cx: '50', cy: '40', r: '12.5', fill: '#6b4220' }, centro);
    el('circle', { cx: '50', cy: '40', r: '9', fill: '#84532a' }, centro);
    for (var j = 1; j < 34; j++) { // semillas en espiral (ángulo áureo)
      var r = 8.2 * Math.sqrt(j / 34), a = j * 2.39996;
      el('circle', { cx: (50 + r * Math.cos(a)).toFixed(2), cy: (40 + r * Math.sin(a)).toFixed(2), r: '.9', fill: '#3b2210', opacity: '.55' }, centro);
    }
    return s;
  }

  // Bolillo: viewBox 0 0 60 80, pan abajo (y 40 a 72) y vapor arriba. Se dibuja a 60x80 px.
  function bolillo() {
    var s = el('svg', { viewBox: '0 0 60 80', 'class': 'gs-bolillo', 'aria-hidden': 'true' });
    var defs = el('defs', {}, s);
    var g = el('linearGradient', { id: 'gsDorado', x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    el('stop', { offset: '0', 'stop-color': '#f0b25a' }, g);
    el('stop', { offset: '.55', 'stop-color': '#d8862e' }, g);
    el('stop', { offset: '1', 'stop-color': '#a85c1c' }, g);
    el('ellipse', { cx: '30', cy: '58', rx: '27', ry: '14', fill: 'url(#gsDorado)' }, s);
    el('ellipse', { cx: '30', cy: '50', rx: '20', ry: '4.2', fill: '#ffd98a', opacity: '.45' }, s); // brillo del horno
    el('path', { d: 'M7 56 Q30 45 53 56', fill: 'none', stroke: '#7a3e10', 'stroke-width': '4.6', 'stroke-linecap': 'round', opacity: '.6' }, s);
    el('path', { d: 'M9 56 Q30 46 51 56', fill: 'none', stroke: '#fff3d6', 'stroke-width': '2.6', 'stroke-linecap': 'round' }, s); // corte blanco
    var vapor = [
      { d: 'M20 40 C14 32 24 26 18 17 C14 10 20 6 18 1', dl: '900ms' },
      { d: 'M30 40 C24 31 35 26 30 16 C26 8 32 4 30 -2', dl: '1250ms' },
      { d: 'M40 40 C34 32 44 26 40 18 C37 11 42 7 41 2', dl: '1600ms' }
    ];
    vapor.forEach(function (v) {
      el('path', { d: v.d, fill: 'none', stroke: '#ffffff', 'stroke-width': '2.8', 'stroke-linecap': 'round', 'class': 'gs-vapor' }, s).style.animationDelay = v.dl;
    });
    return s;
  }

  function quitar() {
    clearTimeout(timer); timer = 0;
    if (escena) escena.remove();
    escena = null;
  }

  function mostrar() {
    quitar();
    escena = document.createElement('div');
    escena.className = 'gs-escena' + (reducido() ? ' gs-red' : '');
    escena.setAttribute('aria-hidden', 'true');
    escena.appendChild(girasol());
    escena.appendChild(bolillo());
    document.body.appendChild(escena);
    timer = setTimeout(quitar, reducido() ? SALE_REDUCIDO : SALE);
  }

  // Se intenta al ver Inicio; solo cuenta como "jugado" si de verdad se mostró.
  function intentar(forzar) {
    if (!dia() || !inicioVisible() || document.hidden) return;
    if (jugado && !forzar) return;
    jugado = true;
    mostrar();
  }

  function alCambiarVisibilidad() {
    if (document.hidden) { ocultaDesde = Date.now(); return; }
    var tras30 = ocultaDesde && Date.now() - ocultaDesde > SEG_30;
    ocultaDesde = 0;
    if (!jugado) intentar(false);
    else if (tras30) intentar(true);
  }

  function iniciar() {
    app = document.getElementById('s-home'); home = document.getElementById('v-home');
    if (!home || !app) return;
    var mo = new MutationObserver(function () { intentar(false); });
    mo.observe(home, { attributes: true, attributeFilter: ['hidden'] });
    mo.observe(app, { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(function () { intentar(false); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-luz'] });
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    intentar(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
