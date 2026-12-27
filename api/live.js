// Live chat between a website visitor and Brandon, translated by AI (Spanish <-> English).
// The visitor asks Anne for a person; Brandon gets an email with a private link to that one chat
// (/anne/live/#c=...&k=...) and answers from his phone. English visitors work too (no translation).
// Each chat is one private file in Vercel Blob, deleted automatically after 1 day; links expire after 24 hours.
const crypto = require("crypto");
const { getJSON, putJSON, update, storeEnabled } = require("./_store.js");
const { sendLiveInvite, alertsEnabled, redact } = require("./_alert.js");

const GATEWAY = "https://ai-gateway.vercel.sh/v1/chat/completions";
const MODEL = process.env.CHAT_MODEL || "openai/gpt-4.1-mini";
const DAY = 86400_000;
const path = (id) => `live/${id}.json`;
const hash = (k) => crypto.createHash("sha256").update(String(k)).digest("hex");
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const rand = (n) => crypto.randomBytes(n).toString("base64url");

const starts = new Map();
function limited(ip) {
  const now = Date.now(), h = (starts.get(ip) || []).filter((t) => now - t < 3600_000);
  if (h.length >= 3) return true;
  h.push(now); starts.set(ip, h); return false;
}

// Numbers, rates, dates, phone numbers and amounts must come through unchanged.
const nums = (s) => (String(s).match(/\d[\d.,:/%$-]*\d|\d/g) || []).map((x) => x.replace(/\D/g, "")).sort().join("|");
async function callModel(token, messages) {
  const r = await fetch(GATEWAY, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: 600, temperature: 0 }) });
  if (!r.ok) throw new Error(`gateway ${r.status}`);
  const j = await r.json();
  return (j.choices?.[0]?.message?.content || "").trim();
}
async function translate(token, text, to) {
  const target = to === "es" ? "Spanish (Latin American, formal usted)" : "English";
  const sys = `You translate chat messages between a mortgage loan officer and a home buyer. Translate the user's message into ${target}. ` +
    `Output only the translation, nothing else. Keep every number, percentage, interest rate, dollar amount, date, time, phone number, email address, ` +
    `web address and person or company name exactly as written, digit for digit (do not convert number formats or currencies). ` +
    `Keep loan terms like FHA, VA, USDA, DSCR, HUD and NMLS as they are. Do not add, answer or explain anything.`;
  let out = await callModel(token, [{ role: "system", content: sys }, { role: "user", content: text }]);
  let ok = nums(out) === nums(text);
  if (!ok) {
    out = await callModel(token, [{ role: "system", content: sys + " Your last attempt changed a number. Copy every number exactly." }, { role: "user", content: text }]);
    ok = nums(out) === nums(text);
  }
  return { tr: out, numbersOk: ok };
}

function view(chat, role, after) {
  const msgs = chat.msgs.filter((m) => m.n > after).map((m) => ({ n: m.n, from: m.from, text: m.text, tr: m.tr, lang: m.lang, numbersOk: m.numbersOk !== false, t: m.t, sys: m.sys }));
  const out = { ok: true, role, lang: chat.lang, created: chat.created, joined: chat.joined, ended: chat.ended, msgs };
  if (role === "agent" && after === 0) out.anne = chat.anne || [];
  return out;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (!storeEnabled()) return res.status(200).json({ ok: false, reason: "off" });
  let b = req.method === "POST" ? req.body : req.query;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};
  const token = req.headers["x-vercel-oidc-token"] || process.env.VERCEL_OIDC_TOKEN || process.env.AI_GATEWAY_API_KEY;

  try {
    if (req.method === "GET" && !b.c) return res.status(200).json({ ok: true, on: alertsEnabled() });

    if (req.method === "POST" && b.action === "start") {
      if (b.website) return res.status(200).json({ ok: false, reason: "off" }); // honeypot
      if (b.consent !== true) return res.status(400).json({ ok: false, reason: "consent" });
      if (!alertsEnabled()) return res.status(200).json({ ok: false, reason: "off" });
      const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
      if (limited(ip)) return res.status(429).json({ ok: false, reason: "limit" });
      const lang = b.lang === "es" ? "es" : "en";
      const id = crypto.randomBytes(16).toString("hex"), vk = rand(24), ak = rand(24), now = Date.now();
      const anne = (Array.isArray(b.messages) ? b.messages : []).filter((m) => m && typeof m.content === "string").slice(-12)
        .map((m) => ({ from: m.role === "user" ? "visitor" : "anne", text: redact(m.content.slice(0, 1200)) }));
      const chat = { v: 1, created: now, expires: now + DAY, lang, joined: false, ended: false, vkh: hash(vk), akh: hash(ak), page: String(b.page || "").slice(0, 200), anne, n: 0, msgs: [] };
      await putJSON(path(id), chat, { ttlDays: 1 });
      const host = req.headers["x-forwarded-host"] || req.headers.host;
      const link = `https://${host}/anne/live/#c=${id}&k=${ak}`;
      // Preview-only test mode (the chat's #anne-test): no email; the link comes back so both sides can be tested.
      if (b.test === true && process.env.VERCEL_ENV !== "production") return res.status(200).json({ ok: true, c: id, k: vk, created: now, testLink: link });
      const inv = await sendLiveInvite({ link, lang, messages: b.messages, page: chat.page });
      if (!inv.ok) return res.status(200).json({ ok: false, reason: "invite" });
      return res.status(200).json({ ok: true, c: id, k: vk, created: now });
    }

    const id = String(b.c || ""), key = String(b.k || "");
    if (!/^[a-f0-9]{32}$/.test(id) || key.length < 20) return res.status(404).json({ ok: false, reason: "notfound" });
    const cur = await getJSON(path(id));
    if (!cur) return res.status(404).json({ ok: false, reason: "notfound" });
    const chat = cur.data, h = hash(key);
    const role = same(h, chat.akh) ? "agent" : same(h, chat.vkh) ? "visitor" : null;
    if (!role) return res.status(404).json({ ok: false, reason: "notfound" });
    if (Date.now() > chat.expires) return res.status(410).json({ ok: false, reason: "expired" });

    if (req.method === "GET") return res.status(200).json(view(chat, role, Number(b.after) || 0));

    if (b.action === "join" && role === "agent") {
      const next = await update(path(id), (c) => {
        if (c.joined || c.ended) return undefined;
        c.joined = true; c.n++; c.msgs.push({ n: c.n, from: "system", sys: "joined", t: Date.now() }); return c;
      });
      return res.status(200).json(view(next, role, Number(b.after) || 0));
    }
    if (b.action === "end") {
      const next = await update(path(id), (c) => {
        if (c.ended) return undefined;
        c.ended = true; c.n++; c.msgs.push({ n: c.n, from: "system", sys: role === "agent" ? "ended_agent" : "ended_visitor", t: Date.now() }); return c;
      });
      return res.status(200).json(view(next, role, Number(b.after) || 0));
    }
    if (b.action === "say") {
      if (chat.ended) return res.status(409).json({ ok: false, reason: "ended" });
      if (chat.msgs.length >= 200) return res.status(429).json({ ok: false, reason: "full" });
      const text = redact(String(b.text || "").trim().slice(0, 800));
      if (!text) return res.status(400).json({ ok: false, reason: "input" });
      const fromLang = role === "agent" ? "en" : chat.lang;
      const toLang = role === "agent" ? chat.lang : "en";
      let tr = text, numbersOk = true;
      if (fromLang !== toLang) {
        if (!token) return res.status(503).json({ ok: false, reason: "translate" });
        ({ tr, numbersOk } = await translate(token, text, toLang));
        tr = redact(tr);
      }
      const next = await update(path(id), (c) => {
        c.n++; c.msgs.push({ n: c.n, from: role, text, tr, lang: fromLang, numbersOk, t: Date.now() }); return c;
      });
      return res.status(200).json(view(next, role, Number(b.after) || 0));
    }
    return res.status(400).json({ ok: false, reason: "action" });
  } catch (e) {
    console.error("live chat error", String(e.message || e).slice(0, 200));
    return res.status(502).json({ ok: false, reason: "error" });
  }
};
module.exports.nums = nums;
