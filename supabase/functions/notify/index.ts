// Nosotros · función "notify"
// Manda la notificación al teléfono de la otra persona.
// GET  → devuelve la llave pública para suscribirse.
// POST → { body, tag } con la sesión de quien la manda.
// POST con el encabezado x-cron-secret → manda los recordatorios del día (lo llama pg_cron).
// Necesita los secretos VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y CRON_SECRET (Edge Functions → Secrets).

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const pub = Deno.env.get("VAPID_PUBLIC_KEY");
  const priv = Deno.env.get("VAPID_PRIVATE_KEY");
  if (req.method === "GET") return json({ publicKey: pub ?? null });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!pub || !priv) return json({ error: "Faltan las llaves VAPID en Secrets" }, 500);

  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  const given = req.headers.get("x-cron-secret") ?? "";
  if (given) {
    if (!cronSecret || given.length !== cronSecret.length || given !== cronSecret) return json({ error: "No" }, 401);
    return json(await reminders(pub, priv));
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  const apikey = Deno.env.get("SUPABASE_ANON_KEY") ?? req.headers.get("apikey") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: u } = await sb.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Sesión no válida" }, 401);

  let input: { body?: string; tag?: string } = {};
  try { input = await req.json(); } catch { /* vacío */ }
  const body = String(input.body ?? "").slice(0, 140);
  const tag = String(input.tag ?? "nosotros").slice(0, 40);
  if (!body) return json({ error: "Sin mensaje" }, 400);

  // Con la sesión del usuario: las reglas de la base solo dejan ver su propia pareja.
  const { data: me } = await sb.from("members").select("name").eq("user_id", user.id).maybeSingle();
  if (!me) return json({ error: "Sin pareja" }, 403);
  const { data: subs } = await sb.from("push_subs").select("endpoint,p256dh,auth").neq("user_id", user.id);

  const origin = req.headers.get("origin");
  webpush.setVapidDetails(origin && origin.startsWith("https://") ? origin : "mailto:nosotros@example.invalid", pub, priv);
  const payload = JSON.stringify({ title: me.name, body, tag });

  let sent = 0;
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: "high" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
    }
  }
  return json({ sent });
});

// Recordatorios: la base decide qué toca hoy y a quién, y anota lo enviado para no repetir.
function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return keys.default ?? Object.values(keys)[0] ?? "";
  } catch { return ""; }
}

async function reminders(pub: string, priv: string) {
  const key = serviceKey();
  if (!key) return { error: "Sin llave de servicio" };
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, key, { auth: { persistSession: false } });
  const { data: rows, error } = await admin.rpc("due_reminders");
  if (error) return { error: error.message };
  webpush.setVapidDetails("mailto:nosotros@example.invalid", pub, priv);
  let sent = 0;
  for (const r of rows ?? []) {
    try {
      await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        JSON.stringify({ title: r.title, body: r.body, tag: r.tag }), { TTL: 12 * 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from("push_subs").delete().eq("endpoint", r.endpoint);
    }
  }
  return { sent };
}
