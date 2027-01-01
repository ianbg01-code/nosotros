// Recibe las notificaciones aunque la app esté cerrada.
// Caché del "shell" (la app): se pide primero a la red y, si no hay señal, se usa la copia guardada.
// Sube el número cuando cambie esta lógica; los archivos de la app se actualizan solos.
const CACHE = 'nosotros-shell-v35';
const SHELL = ['./', 'index.html', 'styles.css', 'cuidado.css', 'identidad.css', 'sistema.css', 'd-inicio.css', 'd-recuerdos.css', 'd-ciclo-planes.css', 'd-mas.css', 'luz.js', 'estilo.css', 'movimiento.css', 'movimiento.js', 'luciernagas.js', 'pelis.js', 'pelis.css', 'girasol.js', 'app.js', 'cambios.js', 'extras.js', 'tools.js', 'cycle.js', 'cy-tabs.js', 'cycle-calc.js', 'cycle-content.js', 'cycle-import.js', 'cuidado.js', 'cuidado2.js', 'hoy.js', 'intimidad.js', 'intimidad-content.js', 'd-intimidad.css', 'metodo.js', 'metodo-content.js', 'd-metodo.css', 'd-juegos.css', 'data.js', 'ideas.js', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('nosotros-shell-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    // Se lee el texto una sola vez; antes, si el JSON fallaba, el cuerpo ya estaba gastado y se mandaba una promesa como texto.
    const txt = e.data ? await e.data.text() : '';
    let d = {};
    try { d = JSON.parse(txt) || {}; } catch { d = { body: txt }; }
    if (typeof d !== 'object') d = { body: String(d) };
    const tag = typeof d.tag === 'string' ? d.tag : '';
    await self.registration.showNotification(typeof d.title === 'string' && d.title ? d.title : 'Nosotros', {
      body: typeof d.body === 'string' ? d.body : '',
      tag: tag || 'nosotros',
      renotify: true,
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      data: { url: './#' + tag }
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const url = e.notification.data && e.notification.data.url || './';
    // Si la app ya está abierta, se le dice a qué sección ir; si no, se abre con el destino en la dirección.
    for (const c of all) { if ('focus' in c) { c.postMessage({ abrir: url.split('#')[1] || '' }); return c.focus(); } }
    return self.clients.openWindow(url);
  })());
});

// Sin conexión: abre la app con la última copia guardada (los datos se cargan al volver la señal).
// Solo archivos propios (GET). Supabase y demás orígenes ni se tocan ni se guardan.
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      // revalida: tras publicar se ve la versión nueva; con señal muy lenta (más de 6 s) se usa la copia guardada
      let limite;
      const res = await Promise.race([fetch(r, { cache: 'no-cache' }), new Promise((_, rej) => { limite = setTimeout(() => rej(new Error('lento')), 6000); })]).finally(() => clearTimeout(limite));
      if (res.ok && res.type === 'basic') e.waitUntil(c.put(r, res.clone()));
      return res;
    } catch {
      return (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? await c.match('index.html') : undefined) || Response.error();
    }
  })());
});
