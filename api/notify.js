// "Have Brandon call me" when live calling is off: the visitor leaves a name and phone or email
// in the chat, and Brandon gets an email with it and the chat so far (see api/_alert.js).
const { sendAlert, alertsEnabled } = require("./_alert.js");

const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (h.length >= 3) return true;
  h.push(now); hits.set(ip, h); return false;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!alertsEnabled()) return res.status(200).json({ ok: false, reason: "off" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  if (b?.website) return res.status(200).json({ ok: true }); // honeypot
  const name = String(b?.name || "").replace(/[^A-Za-z .'-]/g, "").trim().slice(0, 40);
  const digits = String(b?.phone || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const phone = /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : "";
  const email = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i.test(String(b?.email || "").trim()) ? String(b.email).trim() : "";
  if (b?.consent !== true) return res.status(400).json({ ok: false, reason: "consent" });
  if (!name || (!phone && !email)) return res.status(400).json({ ok: false, reason: "input" });
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ ok: false, reason: "limit" });
  const messages = Array.isArray(b?.messages) ? b.messages.filter((m) => m && typeof m.content === "string") : [];
  const r = await sendAlert({ kind: "lead", messages, page: String(b?.page || "").slice(0, 200), lead: { name, phone, email, consent: true } });
  return res.status(r.ok ? 200 : 502).json(r);
};
