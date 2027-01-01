// Avisa a la pareja cuando se cambia algo compartido que antes no avisaba. El texto nunca dice qué.
// Fuera a propósito: lo que ya manda su propio aviso, lo privado, ciclo/pastilla/método y lo que es sorpresa (wish_bought).
const TABLAS = ['plans', 'wishes', 'moments', 'events', 'traditions', 'songs', 'walks', 'todo_places', 'phrases', 'manuals', 'checkins', 'intimacy', 'quiz_q', 'comfort_items', 'routine_items'];
const CADA = 5 * 60000; // varios cambios seguidos = un solo aviso
export const APAGADO = 'nos-sin-aviso-cambios';

export function esCambio(url, metodo) {
  const m = /\/rest\/v1\/(\w+)/.exec(String(url));
  return !!m && TABLAS.includes(m[1]) && /^(POST|PATCH|DELETE)$/i.test(metodo || 'GET');
}

export function conAviso(pedir, avisar) {
  let ultimo = 0;
  return async (url, op) => {
    const r = await pedir(url, op);
    if (r.ok && esCambio(url, op && op.method) && Date.now() - ultimo > CADA && !localStorage.getItem(APAGADO)) {
      ultimo = Date.now();
      avisar('Hizo un cambio en la app ✨', 'cambios');
    }
    return r;
  };
}
