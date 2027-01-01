// Dos luciérnagas pasean por Inicio. De vez en cuando se encuentran, cada una dibuja la mitad
// de un corazón (la siguiente vez, de un ∞) y, al cerrarlo, las dos brillan más. Si tocas Inicio,
// van a tu dedo. Atrás parpadean otras lejanas. Solo se mueven con transform y opacity,
// se detienen fuera de Inicio o con la app en segundo plano, y no aparecen con "reducir movimiento".
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var app, home, capa, bichos = [], corazon, halo, rastro = [], raf = 0, t0 = 0, N = 22;
  var PASEO = 22, JUNTAR = 3, TRAZO = 3.2, BRILLO = 2.4, SOLTAR = 1.6; // segundos de cada parte
  var TOTAL = PASEO + JUNTAR + TRAZO + BRILLO + SOLTAR, R = 4.1;  // R: tamaño del corazón (px por unidad)
  function heart(t) { // t de 0 a π: mitad derecha, de la muesca de arriba a la punta de abajo
    var s = Math.sin(t);
    return [16 * s * s * s * R, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * R];
  }
  function infinito(t) { return [84 * Math.sin(t), 34 * Math.sin(2 * t)]; } // lazo derecho del ∞
  var fig = heart, toque = null; // toque: dónde y cuándo se tocó
  function dibujar(nueva) { // coloca las lucecitas sobre la figura
    fig = nueva;
    rastro.forEach(function (d) {
      var a = fig(Math.PI * d.dataset.q);
      d.style.transform = 'translate3d(' + (d.dataset.lado * a[0]).toFixed(1) + 'px,' + a[1].toFixed(1) + 'px,0)';
    });
  }
  var ease = function (p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
  var lerp = function (a, b, p) { return a + (b - a) * p; };
  function paseo(i, s, w, h) { // ruido suave y determinista, cada una con su fase
    var k = i * 7.3;
    // El aleteo (las dos ondas rápidas) hace que el vuelo sea ondulado y no en línea recta.
    return [w * (.5 + .38 * Math.sin(s * .13 + k) + .08 * Math.sin(s * .41 + k * 2)) + 20 * Math.sin(s * .9 + k * 3),
            h * (.45 + .3 * Math.sin(s * .11 + k * 1.7) + .1 * Math.sin(s * .37 + k)) + 14 * Math.sin(s * .7 + k * 2)];
  }
  function crear() {
    capa = document.createElement('div'); capa.className = 'lucis'; capa.setAttribute('aria-hidden', 'true');
    // El corazón son lucecitas que van dejando al pasar (N por cada mitad).
    corazon = document.createElement('div'); corazon.className = 'luci-corazon';
    for (var j = 1; j <= N; j++) for (var lado = 1; lado >= -1; lado -= 2) {
      var dot = document.createElement('i');
      dot.appendChild(document.createElement('b')); dot.dataset.q = j / N; dot.dataset.lado = lado; corazon.appendChild(dot); rastro.push(dot);
    }
    halo = document.createElement('div'); halo.className = 'luci-halo'; corazon.insertBefore(halo, corazon.firstChild);
    capa.appendChild(corazon); dibujar(fig);
    for (var m = 0; m < 7; m++) { // las lejanas: chiquitas y cada una a su ritmo
      var l = document.createElement('i'); l.className = 'luci-lejos';
      l.style.left = (8 + (m * 61.8) % 84) + '%'; l.style.top = (10 + (m * 38.2 + 7) % 72) + '%';
      l.style.animationDelay = -(m * 1.7) + 's'; capa.appendChild(l);
    }
    for (var i = 0; i < 2; i++) { var b = document.createElement('i'); b.className = 'luci'; b.appendChild(document.createElement('b')); capa.appendChild(b); bichos.push(b); }
    document.body.appendChild(capa);
  }
  function cuadro(now) {
    raf = requestAnimationFrame(cuadro);
    var s = (now - t0) / 1000, w = innerWidth, h = innerHeight, f = s % TOTAL, n = Math.floor(s / TOTAL);
    var cx = w * (.3 + .4 * ((n * .618) % 1)), cy = h * (.3 + .25 * ((n * .382) % 1)); // dónde se encuentran esta vez
    var nueva = n % 2 ? infinito : heart; if (nueva !== fig) dibujar(nueva);
    var top = [cx, cy + fig(0)[1]], glow = 0, cor = 0;
    for (var i = 0; i < 2; i++) {
      var lado = i ? -1 : 1, p = paseo(i, s, w, h), x = p[0], y = p[1], q;
      var dt = toque ? (now - toque.t) / 1000 : 9;
      if (f < PASEO && dt < 3.5) { // van al dedo, se quedan un ratito y vuelven
        var k = ease(Math.min(1, dt)) * (dt > 2.5 ? 1 - ease(dt - 2.5) : 1) * Math.min(1, (PASEO - f) / .5);
        x = lerp(x, toque.x + lado * 14, k); y = lerp(y, toque.y - 18, k);
      }
      if (f >= PASEO && f < PASEO + JUNTAR) { // se acercan a la muesca del corazón
        q = ease((f - PASEO) / JUNTAR); x = lerp(x, top[0] + lado * 6 * (1 - q), q); y = lerp(y, top[1], q);
      } else if (f >= PASEO + JUNTAR && f < PASEO + JUNTAR + TRAZO) { // cada una dibuja su mitad
        q = ease((f - PASEO - JUNTAR) / TRAZO); var a = fig(Math.PI * q); x = cx + lado * a[0]; y = cy + a[1]; cor = q;
      } else if (f >= PASEO + JUNTAR + TRAZO && f < TOTAL - SOLTAR) { // juntas en la punta: brillan
        a = fig(Math.PI); x = cx; y = cy + a[1]; cor = 1; glow = Math.sin(Math.PI * (f - PASEO - JUNTAR - TRAZO) / BRILLO);
      } else if (f >= TOTAL - SOLTAR) { // se sueltan y vuelven a pasear
        q = ease((f - TOTAL + SOLTAR) / SOLTAR); a = fig(Math.PI); var np = paseo(i, n * TOTAL + TOTAL, w, h);
        x = lerp(cx, np[0], q); y = lerp(cy + a[1], np[1], q); cor = 1 - q;
      }
      // Parpadeo de luciérnaga: se enciende, se apaga despacio y descansa (cada una a su ritmo).
      var ph = (s * (i ? .53 : .61) + i * .37) % 1, parpadeo = ph < .15 ? .35 + .65 * Math.sin(ph / .15 * Math.PI / 2) : ph < .5 ? .35 + .65 * Math.cos((ph - .15) / .35 * Math.PI / 2) : .35;
      bichos[i].style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      bichos[i].style.opacity = (cor || glow ? 1 : parpadeo).toFixed(2);
      bichos[i].firstChild.style.transform = 'scale(' + (1 + glow * 1.6 + cor * .3).toFixed(2) + ')';
    }
    corazon.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) scale(' + (.96 + glow * .08).toFixed(3) + ')';
    corazon.style.opacity = (f >= TOTAL - SOLTAR ? cor : 1).toFixed(2);
    halo.style.opacity = (glow * .9).toFixed(2);
    var trazando = f >= PASEO + JUNTAR && f < PASEO + JUNTAR + TRAZO;
    for (var k = 0; k < rastro.length; k++) {
      var dq = +rastro[k].dataset.q, on = f < PASEO + JUNTAR ? 0 : trazando ? (cor >= dq ? 1 : 0) : 1;
      rastro[k].style.opacity = (on * (.6 + glow * .4)).toFixed(2);
      // Al cerrarse el corazón, cada lucecita crece y brilla con un pulso que recorre el contorno.
      var pulso = glow * (.75 + .25 * Math.sin(dq * 6.283 - s * 5));
      rastro[k].firstChild.style.transform = 'scale(' + (1 + pulso * 1.1).toFixed(2) + ')';
    }
  }
  function actualizar() {
    // Solo de noche (luz.js pone data-luz según la hora); de día sale el girasol.
    var noche = /^(noche|madrugada)$/.test(document.documentElement.dataset.luz || '');
    var ver = noche && app && !app.hidden && home && !home.hidden && !document.hidden;
    if (ver && !raf) { if (!capa) crear(); capa.hidden = false; if (!t0) t0 = performance.now() - 8000; raf = requestAnimationFrame(cuadro); }
    else if (!ver && raf) { cancelAnimationFrame(raf); raf = 0; capa.hidden = true; }
  }
  function iniciar() {
    app = document.getElementById('s-home'); home = document.getElementById('v-home'); if (!home || !app) return;
    var mo = new MutationObserver(actualizar);
    mo.observe(home, { attributes: true, attributeFilter: ['hidden'] }); mo.observe(app, { attributes: true, attributeFilter: ['hidden'] });
    document.addEventListener('visibilitychange', actualizar); actualizar();
    document.addEventListener('pointerdown', function (e) { if (raf) toque = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { passive: true });
    new MutationObserver(actualizar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-luz'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
