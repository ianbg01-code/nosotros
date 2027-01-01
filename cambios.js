// Avisa a la pareja cuando se cambia algo compartido que antes no avisaba. El texto nunca dice qué.
// Fuera a propósito: lo que ya manda su propio aviso, lo privado, ciclo/pastilla/método y lo que es sorpresa (wish_bought).
// Por tabla: qué decir al agregar, cambiar y quitar. Solo la clase de cosa, nunca su contenido (se lee con la pantalla bloqueada).
const usar = (alta, cambio, baja) => ({ POST: alta, PATCH: cambio, DELETE: baja });
const DISCRETO = usar('Anotó algo en el calendario 🌸', 'Cambió algo en el calendario 🌸', 'Quitó algo del calendario 🌸');
const TEXTOS = {
  plans: usar('Agregó un plan 📌', 'Actualizó un plan 📌', 'Quitó un plan 📌'),
  wishes: usar('Agregó un deseo ✨', 'Cambió un deseo ✨', 'Quitó un deseo ✨'),
  moments: usar('Agregó un momento a su historia 📖', 'Editó un momento de su historia 📖', 'Quitó un momento de su historia 📖'),
  events: usar('Agregó una fecha 📅', 'Cambió una fecha 📅', 'Quitó una fecha 📅'),
  traditions: usar('Agregó una tradición 🎉', 'Actualizó una tradición 🎉', 'Quitó una tradición 🎉'),
  songs: usar('Eligió su canción de la semana 🎵', 'Cambió su canción de la semana 🎵', 'Quitó su canción de la semana 🎵'),
  walks: usar('Anotó un paseo 👣', 'Editó un paseo 👣', 'Borró un paseo 👣'),
  todo_places: usar('Agregó un lugar por probar 📍', 'Actualizó un lugar por probar 📍', 'Quitó un lugar por probar 📍'),
  phrases: usar('Guardó una frase 💬', 'Editó una frase 💬', 'Quitó una frase 💬'),
  manuals: usar('Actualizó su manual de uso 📘', 'Actualizó su manual de uso 📘', 'Borró algo de su manual 📘'),
  checkins: usar('Hizo el check-in semanal 📝', 'Actualizó su check-in 📝', 'Borró su check-in 📝'),
  quiz_q: usar('Agregó una pregunta al quiz ❓', 'Cambió una pregunta del quiz ❓', 'Quitó una pregunta del quiz ❓'),
  comfort_items: usar('Agregó algo a la caja de consuelo 🫂', 'Cambió la caja de consuelo 🫂', 'Quitó algo de la caja de consuelo 🫂'),
  routine_items: usar('Agregó un paso a la rutina ☀️', 'Cambió la rutina ☀️', 'Quitó un paso de la rutina ☀️'),
  intimacy: DISCRETO
};
const CADA = 5 * 60000; // la misma acción repetida = un solo aviso
export const APAGADO = 'nos-sin-aviso-cambios';

// Devuelve [texto, etiqueta] o null si esa petición no avisa.
export function aviso(url, metodo) {
  const m = /\/rest\/v1\/(\w+)/.exec(String(url)), t = m && TEXTOS[m[1]] && TEXTOS[m[1]][(metodo || 'GET').toUpperCase()];
  return t ? [t, 'cambio-' + (m[1] === 'intimacy' ? 'calendario' : m[1])] : null;
}

export function conAviso(pedir, avisar) {
  const ultimo = {};
  const apagado = () => { try { return !!localStorage.getItem(APAGADO); } catch { return false; } };
  return async (url, op) => {
    const r = await pedir(url, op), a = r.ok && aviso(url, op && op.method);
    if (a && Date.now() - (ultimo[a[0]] || 0) > CADA && !apagado()) {
      ultimo[a[0]] = Date.now();
      avisar(...a);
    }
    return r;
  };
}
