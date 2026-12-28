// Homepage "Get your free quote" form: a visitor leaves a name, a phone number and a good day and time
// for a call, and Brandon gets one email with the request. It is a request he follows up on, never a booked time.
// Uses the site's existing Resend settings (RESEND_API_KEY, optional ALERT_TO). Optional: QUOTE_FROM.
// On preview sites the email subject starts with "TEST (preview)".
const env = process.env;
const TZ = "America/New_York";
const GOALS = ["Buying a home", "Refinancing", "Building a home", "Investment property", "Reverse mortgage", "Something else"];
const TIMES = { am: "in the morning (9 AM to noon Eastern)", pm: "in the afternoon (noon to 5 PM Eastern)" };
const to = () => String(env.ALERT_TO || "bc@southernhl.co").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 3);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Same days the homepage form lists: the next 14, Monday to Saturday, starting tomorrow (Eastern).
function days() {
  const out = [];
  for (let i = 1; i <= 14; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
      .formatToParts(new Date(Date.now() + i * 86400_000)).map((x) => [x.type, x.value]));
    if (p.weekday !== "Sun") out.push(`${p.year}-${p.month}-${p.day}`);
  }
  return out;
}
const dayLabel = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });

const hits = new Map(); let sent = [];
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  sent = sent.filter((t) => now - t < 86400_000);
  if (h.length >= 3 || sent.length >= Number(env.QUOTE_DAILY_MAX || 100)) return true;
  h.push(now); hits.set(ip, h); sent.push(now); return false;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, reason: "method" });
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
  let from = ""; try { from = new URL(req.headers.origin || "").host; } catch {}
  if (from !== host) return res.status(403).json({ ok: false, reason: "origin" }); // only this site's own form
  if (!env.RESEND_API_KEY) return res.status(503).json({ ok: false, reason: "off" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b && typeof b === "object" ? b : {};
  const name = String(b.name || "").replace(/[^\p{L}\p{M} .'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
  const digits = String(b.phone || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const phone = /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : "";
  if (b.consent !== true) return res.status(400).json({ ok: false, reason: "consent" });
  if (!name || !phone) return res.status(400).json({ ok: false, reason: "input" });
  const goal = GOALS.includes(b.goal) ? b.goal : "";
  const day = days().includes(String(b.day)) ? dayLabel(String(b.day)) : "";
  const time = Object.hasOwn(TIMES, String(b.time)) ? TIMES[b.time] : "";
  const when = [day, time].filter(Boolean).join(" "); // "" means any day, any time
  if (b.website) return res.status(200).json({ ok: true, phone, when }); // hidden field filled in by bots
  if (limited(String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon")) return res.status(429).json({ ok: false, reason: "limit" });

  const test = env.VERCEL_ENV === "production" ? "" : "TEST (preview) ";
  const row = (k, v) => `<b>${k}:</b> ${esc(v)}<br>`;
  const html = `<div style="font:15px/1.6 Arial,sans-serif;color:#0c173d">
<p style="margin:0 0 12px">${test ? "This is a test from a preview of the website, not a real lead. " : ""}A visitor asked for a quote and a call back with the form on your homepage.</p>
<p style="margin:0">${row("Name", name)}${row("Phone", phone)}${row("Wants help with", goal || "not chosen")}${row("Good time to call", when || "any day, any time")}${row("Agreed to be called", "yes, ticked on the form")}${row("Page", String(b.page || "/").slice(0, 200))}${row("Sent", new Date().toLocaleString("en-US", { timeZone: TZ }) + " ET")}</p>
<p style="margin:12px 0 0;font-size:13px;color:#4a5675">The day and time are what the visitor asked for, not a booked appointment.</p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.QUOTE_FROM || "Southern Home Loans website <alerts@southernhl.com>", to: to(), subject: `${test}Website quote request: ${name} · ${phone}`, html }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!r.ok) { console.error("quote email refused", r.status, (await r.text()).slice(0, 300)); return res.status(502).json({ ok: false, reason: "provider" }); }
  let id = ""; try { id = (await r.json()).id || ""; } catch {}
  console.log("quote email accepted", r.status, id); // no visitor details in the logs
  return res.status(200).json({ ok: true, phone, when });
};
