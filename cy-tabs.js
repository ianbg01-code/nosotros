// Selector de 3 partes de la pestaña Ciclo: Ciclo · Intimidad · Más.
// Solo muestra y oculta paneles (#cyP-ciclo, #cyP-intim, #cyP-mas) y recuerda la última parte en localStorage.
// Marcado en index.html (#cyTabs). Sin dependencias: cycle.js llama a init() y usa irA() para cambiar de parte.
const KEY = 'nos.cyTab';
const ORDEN = ['ciclo', 'intim', 'mas'];
let actual = 'ciclo';

const botones = () => [...document.querySelectorAll('#cyTabs [role=tab]')];

function leer() {
  try { const v = localStorage.getItem(KEY); return ORDEN.includes(v) ? v : 'ciclo'; } catch { return 'ciclo'; }
}

// Pinta pestañas (aria-selected, roving tabindex), paneles y el indicador deslizante.
function pinta(enfocar) {
  for (const b of botones()) {
    const on = b.dataset.cy === actual;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    if (on && enfocar) b.focus({ preventScroll: true });
  }
  for (const k of ORDEN) {
    const p = document.getElementById('cyP-' + k);
    if (p) p.hidden = k !== actual;
  }
  document.querySelector('#cyTabs .cyInd')?.style.setProperty('--i', ORDEN.indexOf(actual));
}

// Llamar una vez al cargar. Idempotente.
export function init() {
  const root = document.getElementById('cyTabs');
  if (!root || root.dataset.on) return;
  root.dataset.on = '1';
  actual = leer();
  root.addEventListener('click', e => {
    const b = e.target.closest('[role=tab]');
    if (b) irA(b.dataset.cy);
  });
  root.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const n = ORDEN.length, i = ORDEN.indexOf(actual);
    const nuevo = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n;
    irA(ORDEN[nuevo], true);
  });
  pinta(false);
  // El indicador solo se desliza después del primer cuadro (no al abrir la app).
  requestAnimationFrame(() => root.dataset.listo = '1');
}

// Cambia de parte. enfocar: mueve el foco a la pestaña (flechas del teclado).
export function irA(tab, enfocar = false) {
  if (!ORDEN.includes(tab)) return actual;
  if (tab !== actual) window.scrollTo(0, 0); // cada parte se abre desde arriba (el formulario y el título a la vista)
  actual = tab;
  try { localStorage.setItem(KEY, tab); } catch { /* sin almacenamiento: no pasa nada */ }
  pinta(enfocar);
  return actual;
}

export const parteActual = () => actual;
