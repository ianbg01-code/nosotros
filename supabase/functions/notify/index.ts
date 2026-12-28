// Nosotros · función "notify"
// Manda la notificación al teléfono de la otra persona.
// GET  → devuelve la llave pública para suscribirse.
// POST → { body, tag } con la sesión de quien la manda. Responde { sent, total }.
// POST con el encabezado x-cron-secret → manda los recordatorios del día (lo llama pg_cron).
// Necesita los secretos VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y CRON_SECRET (Edge Functions → Secrets).
// Publicar con "Verify JWT" APAGADO: aquí mismo se revisan la sesión y el secreto.

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Solo se le envía a servicios de push conocidos (la misma lista que en schema11.sql).
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

function hostOf(endpoint: string): string {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username ? u.hostname : "";
  } catch { return ""; }
}

type Sub = { endpoint: string; p256dh: string; auth: string };
type Result = "ok" | "gone" | "failed";

// Un envío, con un reintento si el servicio está saturado o no contesta.
async function send(s: Sub, payload: string, options: Record<string, unknown>): Promise<Result> {
  const host = hostOf(s.endpoint);
  if (!PUSH_HOSTS.test(host)) {
    console.error("push: dirección no permitida", host || "(inválida)");
    return "failed";
  }
  for (let attempt = 1; ; attempt++) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { ...options, timeout: 10000 });
      return "ok";
    } catch (e) {
      const { statusCode: code, body } = e as { statusCode?: number; body?: string };
      if (code === 404 || code === 410) return "gone";
      if (attempt === 1 && (!code || code === 429 || code >= 500)) {
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      // Sin la dirección ni las llaves: solo lo necesario para saber qué pasó.
      console.error("push falló", host, code ?? (e as Error).message, String(body ?? "").slice(0, 200));
      return "failed";
    }
  }
}

// El remitente VAPID es siempre el mismo (Apple es estricto) y no depende de lo que mande el navegador.
function setupVapid(pub: string, priv: string): boolean {
  try {
    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "https://ianbg01-code.github.io/nosotros/", pub, priv);
    return true;
  } catch (e) {
    console.error("llaves VAPID inválidas", (e as Error).message);
    return false;
  }
}
const BAD_KEYS = "Las llaves VAPID en Secrets no son válidas";

function sameSecret(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  try {
    return await handle(req);
  } catch (e) {
    console.error("notify", (e as Error).message);
    return json({ error: "Error del servidor" }, 500);
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const pub = Deno.env.get("VAPID_PUBLIC_KEY")?.trim();
  const priv = Deno.env.get("VAPID_PRIVATE_KEY")?.trim();
  if (req.method === "GET") return json({ publicKey: pub || null });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!pub || !priv) return json({ error: "Faltan las llaves VAPID en Secrets" }, 500);

  const given = req.headers.get("x-cron-secret") ?? "";
  if (given) {
    const cronSecret = (Deno.env.get("CRON_SECRET") ?? "").trim();
    if (!cronSecret || !sameSecret(given, cronSecret)) return json({ error: "No" }, 401);
    return await reminders(pub, priv);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sesión no válida" }, 401);
  const apikey = Deno.env.get("SUPABASE_ANON_KEY") ?? req.headers.get("apikey") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, apikey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: u } = await sb.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Sesión no válida" }, 401);

  let input: { body?: unknown; tag?: unknown } = {};
  try { input = (await req.json()) ?? {}; } catch { /* vacío */ }
  // Se corta por caracteres completos para no partir un emoji a la mitad.
  // Solo texto: si mandan un objeto o un número, no se convierte en "[object Object]" ni en "123" en la pantalla.
  const body = typeof input.body === "string" ? Array.from(input.body.trim()).slice(0, 140).join("") : "";
  const tag = String(input.tag ?? "").replace(/[^\w-]/g, "").slice(0, 40) || "nosotros";
  if (!body) return json({ error: "Sin mensaje" }, 400);

  // Con la sesión del usuario: las reglas de la base solo dejan ver su propia pareja.
  const { data: me, error: meError } = await sb.from("members").select("name").eq("user_id", user.id).maybeSingle();
  if (meError) return json({ error: "No se pudo leer la pareja" }, 500);
  if (!me) return json({ error: "Sin pareja" }, 403);

  // Si todavía no se corrió schema11, notify_allow no existe y no hay límite.
  const { data: allowed, error: allowError } = await sb.rpc("notify_allow");
  // Si schema11 no se corrió, la función no existe y no hay límite. Si existe pero falla, no se manda (así no se cuela un spam).
  if (allowError && allowError.code !== "PGRST202" && allowError.code !== "42883") {
    console.error("notify_allow", allowError.message);
    return json({ error: "No se pudo revisar el límite de avisos" }, 503);
  }
  if (allowed === false) return json({ error: "Demasiados avisos seguidos", sent: 0 }, 429);

  const { data: subs, error: subsError } = await sb.from("push_subs").select("endpoint,p256dh,auth")
    .neq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
  if (subsError) return json({ error: "No se pudieron leer los teléfonos" }, 500);

  if (!setupVapid(pub, priv)) return json({ error: BAD_KEYS }, 500);
  const payload = JSON.stringify({ title: me.name || "Nosotros", body, tag });
  const results = await Promise.all((subs ?? []).map(async (s: Sub) => {
    const r = await send(s, payload, { TTL: 24 * 3600, urgency: "high" });
    if (r === "gone") await sb.from("push_subs").delete().eq("endpoint", s.endpoint);
    return r;
  }));
  // total 0 = la otra persona no tiene ningún teléfono con avisos.
  return json({ sent: results.filter((r) => r === "ok").length, total: results.filter((r) => r !== "gone").length });
}

// Recordatorios: la base decide qué toca hoy y a quién, y anota lo enviado para no repetir.
function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return keys.default ?? Object.values(keys)[0] ?? "";
  } catch { return ""; }
}

// Un recordatorio que dice "Hoy" no debe llegar mañana: vive hasta la medianoche de Monterrey (mínimo 1 h).
function secondsLeftToday(): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Monterrey", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date()).split(":").map(Number);
  return Math.max(3600, 86400 - h * 3600 - m * 60);
}

async function reminders(pub: string, priv: string): Promise<Response> {
  const key = serviceKey();
  if (!key) return json({ error: "Sin llave de servicio" }, 500);
  // Antes de pedir los avisos: la base los marca como enviados al entregarlos.
  if (!setupVapid(pub, priv)) return json({ error: BAD_KEYS }, 500);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, key, { auth: { persistSession: false } });
  let { data: rows, error } = await admin.rpc("notify_due");
  // Sin schema11 todavía: la función de siempre.
  if (error && (error.code === "PGRST202" || error.code === "42883")) ({ data: rows, error } = await admin.rpc("due_reminders"));
  if (error) {
    console.error("recordatorios", error.message);
    return json({ error: error.message }, 500);
  }

  const ttl = secondsLeftToday();
  const byTag = new Map<string, { ok: string[]; failed: string[] }>();
  let sent = 0, failed = 0;
  await Promise.all((rows ?? []).map(async (r: Sub & { title: string; body: string; tag: string }) => {
    const result = await send(r, JSON.stringify({ title: r.title, body: r.body, tag: r.tag }), { TTL: ttl, urgency: "normal" });
    if (result === "gone") {
      await admin.from("push_subs").delete().eq("endpoint", r.endpoint);
      return;
    }
    const group = byTag.get(r.tag) ?? { ok: [], failed: [] };
    byTag.set(r.tag, group);
    group[result].push(r.endpoint);
    if (result === "ok") sent++; else failed++;
  }));

  // Lo que no le llegó a nadie se desmarca para que la siguiente corrida lo reintente.
  for (const [tag, g] of byTag) {
    if (!g.failed.length) continue;
    const { error: e } = await admin.rpc("reminder_release", { p_tag: tag, p_failed: g.failed, p_ok: g.ok });
    if (e) console.error("no se pudo desmarcar", tag.split("-")[0], e.message);
  }
  return json({ sent, failed });
}
