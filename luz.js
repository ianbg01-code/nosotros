// Luz ambiental: según la hora del teléfono, el fondo toma el tono del momento del día.
// Script clásico y chiquito en <head> para que el primer cuadro ya salga con la luz correcta.
(function () {
  var BASE = { madrugada: '#0c0b16', amanecer: '#15111c', dia: '#13121f', atardecer: '#160f1a', noche: '#110f1a' };
  function fase(h) { return h < 5 ? 'madrugada' : h < 8 ? 'amanecer' : h < 17 ? 'dia' : h < 20 ? 'atardecer' : 'noche'; }
  function poner() {
    var f = fase(new Date().getHours()), d = document.documentElement;
    if (d.dataset.luz === f) return;
    d.dataset.luz = f;
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = BASE[f];
  }
  poner();
  setInterval(function () { if (!document.hidden) poner(); }, 300000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poner(); });
})();
