// Al abrir la app, una escena en Inicio según la hora (luz.js): amanecer = sol y café, dia = girasol y
// bolillo, atardecer = dos pajaritos, madrugada = luna dormida. De noche salen las luciérnagas.
// Se turnan con escenas de ellos dos (pelis.js/pelis.css). Solo transform y opacity (movimiento.css). Una vez por carga, y otra si vuelve tras más de 30 min en
// segundo plano. Con "reducir movimiento" solo hay un fundido corto. Nunca bloquea toques.
(function () {
  var SALE = 6400, SALE_REDUCIDO = 2600, SEG_30 = 30 * 60 * 1000;
  var app, home, jugado = false, ocultaDesde = 0, escena = null, timer = 0;
  var NS = 'http://www.w3.org/2000/svg';

  function fase() { return document.documentElement.dataset.luz || ''; }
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

  // Otras escenas, en una sola SVG de 184x124. cls = animación en movimiento.css; dl = retraso.
  function lienzo() { return el('svg', { viewBox: '0 0 184 124', 'class': 'mo-lienzo', 'aria-hidden': 'true' }); }
  function pieza(s, cls, dl, tag, attrs) {
    var g = el('g', { 'class': cls }, s); if (dl) g.style.animationDelay = dl;
    el(tag, attrs, g); return g;
  }
  function trazo(d, color, ancho) { return { d: d, fill: 'none', stroke: color, 'stroke-width': ancho, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }; }

  function amanecer() { // el sol sale y el café humea
    var s = lienzo(), sol = el('g', { 'class': 'mo-sol' }, s), rayos = el('g', { 'class': 'mo-rayos' }, sol);
    for (var i = 0; i < 10; i++) el('path', Object.assign(trazo('M54 14 L54 24', '#ffd23f', 4), { transform: 'rotate(' + i * 36 + ' 54 56)' }), rayos);
    el('circle', { cx: '54', cy: '56', r: '24', fill: '#ffc23a' }, sol);
    var taza = el('g', { 'class': 'mo-taza' }, s);
    el('path', { d: 'M106 72 H152 V96 Q152 114 129 114 Q106 114 106 96 Z', fill: '#f4ede4' }, taza);
    el('path', trazo('M152 80 Q170 80 166 93 Q163 101 150 99', '#f4ede4', 6), taza);
    el('ellipse', { cx: '129', cy: '73', rx: '23', ry: '5', fill: '#6b4220' }, taza);
    ['M119 62 C112 52 124 46 117 34', 'M131 62 C125 50 137 44 130 28', 'M143 62 C137 52 148 46 142 36'].forEach(function (d, j) {
      pieza(s, 'mo-vapor', 900 + j * 350 + 'ms', 'path', trazo(d, '#ffffff', 2.8));
    });
    return s;
  }

  function atardecer() { // dos pajaritos se encuentran y sale un corazón
    var s = lienzo();
    [['mo-pajaro-i', 58, '#ffb27a'], ['mo-pajaro-d', 126, '#c9a6ff']].forEach(function (p) {
      var g = el('g', { 'class': p[0] }, s);
      pieza(g, 'mo-aleteo', '', 'path', trazo('M' + (p[1] - 18) + ' 70 Q' + (p[1] - 9) + ' 56 ' + p[1] + ' 72 Q' + (p[1] + 9) + ' 56 ' + (p[1] + 18) + ' 70', p[2], 5));
    });
    pieza(s, 'mo-corazon', '1900ms', 'path', { d: 'M92 52 C72 40 72 18 83 17 C89 17 92 23 92 26 C92 23 95 17 101 17 C112 18 112 40 92 52 Z', fill: '#ff8fb1' });
    return s;
  }

  function madrugada() { // la luna duerme entre estrellas
    var s = lienzo(), luna = el('g', { 'class': 'mo-luna' }, s);
    el('path', { d: 'M72 26 A40 40 0 1 0 110 84 A32 32 0 0 1 72 26 Z', fill: '#ffe9a8' }, luna);
    el('path', trazo('M48 66 Q54 71 60 66', '#8a6a2a', 2.6), luna);
    [[128, 36, '500ms'], [154, 78, '900ms'], [26, 24, '1300ms']].forEach(function (e) {
      pieza(s, 'mo-estrella', e[2], 'path', { d: 'M' + e[0] + ' ' + (e[1] - 9) + ' q2 7 9 9 q-7 2 -9 9 q-2 -7 -9 -9 q7 -2 9 -9z', fill: '#fff6d8' });
    });
    [[112, 58, 13, '1200ms'], [128, 46, 17, '1800ms']].forEach(function (z) {
      var g = el('g', { 'class': 'mo-zeta' }, s); g.style.animationDelay = z[3];
      el('text', { x: z[0], y: z[1], fill: '#cfc8ff', 'font-size': z[2], 'font-weight': '700' }, g).textContent = 'z';
    });
    return s;
  }

  var ESCENAS = { amanecer: amanecer, atardecer: atardecer, madrugada: madrugada, dia: function () {
    var f = document.createDocumentFragment(); f.append(girasol(), bolillo()); return f;
  } };

  // Escenas de ellos dos (pelis.js). Se turnan con la de la hora: una apertura y una.
  var PELIS = ['estanque', 'paraguas', 'baile', 'luna', 'alfombra', 'paseo', 'lampara'], LARGA = 9000;
  function peli(k) {
    var s = el('svg', { viewBox: '-50 -45 100 90', 'class': 'gs-peli', 'aria-hidden': 'true' });
    s.innerHTML = window.PELIS[k]; // SVG fijo del propio repo
    return s;
  }
  function turno() { // nombre de la escena que toca, o null si toca la escena de la hora
    var n = 0;
    try { n = +localStorage.getItem('nos-escena') || 0; localStorage.setItem('nos-escena', n + 1); } catch (e) { /* modo privado */ }
    if (!window.PELIS) return null;
    if (!ESCENAS[fase()]) return PELIS[n % PELIS.length]; // de noche no hay escena de la hora
    return n % 2 ? PELIS[(n >> 1) % PELIS.length] : null;
  }

  // Si tocan la escena, brincan, sueltan corazones y se dicen algo. No tapa toques: solo se mide el área.
  var DICEN = {
    estanque: ['¿Y si fui una ranita?', 'Igual te besaba.'], paraguas: ['Ven más cerquita.', 'Ya no me mojo.'],
    baile: ['¿Bailas conmigo?', 'Todas las piezas.'], luna: ['Pide un deseo.', 'Ya lo tengo aquí.'],
    alfombra: ['¿Confías en mí?', 'Siempre, Bolillo.'], paseo: ['Te elijo a ti.', 'Y yo a ti.'],
    lampara: ['¿Qué vas a pedir?', 'Más días contigo.']
  };
  var actual = '', toques = 0;
  // Escena propia → la película a la que guiña, con su video en el canal del estudio (o una búsqueda).
  var YT = 'https://www.youtube.com/';
  var ORGULLO = ['Orgullo y prejuicio', YT + 'watch?v=Ur_DIHs92NM'], ALADDIN = ['Aladdín', YT + 'watch?v=OtnddrlVgZ0'];
  var PELI = {
    estanque: ['La princesa y el sapo', YT + 'results?search_query=La+princesa+y+el+sapo+Disney+escena+oficial'],
    baile: ORGULLO, paseo: ORGULLO, alfombra: ALADDIN, lampara: ALADDIN,
    luna: ['Project Hail Mary', YT + 'watch?v=P0XN3-n-2Lo'], paraguas: ['Spider-Man', YT + 'watch?v=QdgZqdh046s']
  };
  function alTocar(e) {
    var s = escena && escena.querySelector('.gs-peli'); if (!s) return;
    var r = s.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    var d = escena.querySelector('.gs-dice');
    if (!d) { d = document.createElement('span'); d.className = 'gs-dice'; escena.appendChild(d); }
    d.textContent = DICEN[actual][toques++ % 2];
    if (!escena.querySelector('.gs-ver')) {
      var a = document.createElement('a'); a.className = 'gs-ver'; a.href = PELI[actual][1]; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = 'Ver ' + PELI[actual][0] + ' ▶'; escena.removeAttribute('aria-hidden'); escena.appendChild(a);
    }
    if (!reducido()) for (var i = 0; i < 5; i++) {
      var c = document.createElement('i'); c.className = 'gs-amor'; c.textContent = '♥';
      c.style.left = (20 + i * 34) + 'px'; c.style.animationDelay = i * 90 + 'ms'; escena.appendChild(c);
      c.addEventListener('animationend', function (ev) { ev.target.remove(); });
    }
    s.classList.remove('gs-brinco'); s.getBoundingClientRect(); s.classList.add('gs-brinco');
    escena.classList.remove('gs-adios'); escena.classList.add('gs-tocada'); // se quedan mientras juegan
    clearTimeout(timer);
    timer = setTimeout(function () { escena.classList.add('gs-adios'); timer = setTimeout(quitar, 600); }, 5000);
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
    var k = turno(), dura = k ? LARGA : SALE;
    actual = k; toques = 0;
    if (k) escena.classList.add('gs-larga');
    if (!k && !ESCENAS[fase()]) return;
    escena.appendChild(k ? peli(k) : ESCENAS[fase()]());
    if (k) { var t = document.createElement('span'); t.className = 'gs-titulo'; t.textContent = PELI[k][0]; escena.appendChild(t); }
    document.body.appendChild(escena);
    timer = setTimeout(quitar, reducido() ? SALE_REDUCIDO : dura);
  }

  // Se intenta al ver Inicio; solo cuenta como "jugado" si de verdad se mostró.
  function intentar(forzar) {
    // Al cambiar de pantalla la escena se quita: es fija y se quedaría encima.
    if (!inicioVisible()) { quitar(); return; }
    if (!fase() || document.hidden) return;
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
    document.addEventListener('pointerdown', alTocar, { passive: true });
    intentar(false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
