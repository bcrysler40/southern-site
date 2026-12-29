// "Have Brandon call me" when live calling is off: the visitor picks a good day and time for a call
// and leaves a name and phone (email optional). Brandon gets an email with the request and the chat
// (see api/_alert.js). It is a request he follows up on, never a booked appointment.
// If the visitor ticks "email me a confirmation", they get one fixed email (sendConfirmation).
const { sendAlert, buildAlert, sendConfirmation, confirmAllowed, alertsEnabled } = require("./_alert.js");
// loan types the visitor picks from (the form shows them in English or Spanish; the alert is in English)
const LOAN_TYPES = { buy: "Buying a home", refi: "Refinance", fha: "FHA", va: "VA", usda: "USDA", conv: "Conventional", reverse: "Reverse mortgage", build: "Construction or land", investor: "Investor (DSCR, bank statement, hard money)", dpa: "Down payment help", unsure: "Not sure yet" };
const { sendLead, leadPayload, hubspotEnabled } = require("./_hubspot.js");

const TZ = "America/New_York";
const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17]; // call times offered, Eastern (assumed business hours)
// Days offered: the next 14 days, Monday to Saturday, starting tomorrow (Eastern).
function days(start = 1) {
  const out = [], now = Date.now();
  for (let i = start; i <= 14; i++) {
    const d = new Date(now + i * 86400_000);
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(d).map((x) => [x.type, x.value]));
    if (p.weekday === "Sun") continue;
    out.push(`${p.year}-${p.month}-${p.day}`);
  }
  return out;
}
const dayLabel = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
const timeLabel = (h) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"} Eastern`;

const hits = new Map();
function limited(ip) {
  const now = Date.now(), h = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (h.length >= 3) return true;
  h.push(now); hits.set(ip, h); return false;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ days: days(), hours: HOURS, alerts: alertsEnabled(), confirm: process.env.VERCEL_ENV === "production" && process.env.CLIENT_CONFIRM_ENABLED === "true" });
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
  if (!alertsEnabled()) return res.status(200).json({ ok: false, reason: "off" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  if (b?.website) return res.status(200).json({ ok: true }); // honeypot
  const name = String(b?.name || "").replace(/[^A-Za-zÀ-ÿ .'-]/g, "").trim().slice(0, 40);
  const digits = String(b?.phone || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  const phone = /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : "";
  const email = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[a-z]{2,}$/i.test(String(b?.email || "").trim()) ? String(b.email).trim() : "";
  const day = days(0).includes(String(b?.day)) // today too, so a form opened before midnight still goes through
     ? String(b.day) : "";
  const hour = HOURS.includes(Number(b?.hour)) ? Number(b.hour) : null;
  const loanType = LOAN_TYPES[String(b?.loanType || "")] || "";
  if (b?.consent !== true) return res.status(400).json({ ok: false, reason: "consent" });
  if (!name || !phone || !loanType || !day || hour === null) return res.status(400).json({ ok: false, reason: "input" });
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ ok: false, reason: "limit" });
  const when = `${dayLabel(day)} at ${timeLabel(hour)}`;
  const wantsConfirm = b?.confirmEmail === true && !!email;

  // Brandon's alert first; the visitor is told "sent" only if Resend accepted it,
  // and the visitor's confirmation goes out only after Brandon's alert was accepted.
  const allowed = wantsConfirm && confirmAllowed(email);
  const note = !wantsConfirm ? "" : allowed ? `visitor asked for one at ${email}; sent right after this alert unless a daily limit stops it` : `visitor asked for one at ${email}; not sent (client confirmation emails are off for now)`;
  const messages = Array.isArray(b?.messages) ? b.messages.filter((m) => m && typeof m.content === "string") : [];
  const page = String(b?.page || "").slice(0, 200), lang = b?.lang === "es" ? "es" : "en";
  // Preview-only test mode (the chat's #anne-test): nothing is emailed or sent to HubSpot.
  // The answer shows what the HubSpot lead would have been, so it can be checked first.
  if (b?.test === true && process.env.VERCEL_ENV !== "production")
    return res.status(200).json({ ok: true, test: true, when, alert: buildAlert({ kind: "lead", messages, page, lead: { name, phone, email, loanType, lang, consent: true, when, confirm: note } }) });
  const r = await sendAlert({ kind: "lead", messages, page, lead: { name, phone, email, loanType, lang, consent: true, when, confirm: note } });
  // the same request goes into HubSpot when that is switched on (api/_hubspot.js); the visitor's answer doesn't wait on it failing
  if (r.ok) await sendLead({ name, phone, email, when, page, lang, messages }).catch(() => {});
  let confirm = "none";
  if (r.ok && wantsConfirm) {
    const c = allowed ? await sendConfirmation({ to: email, day: dayLabel(day), time: timeLabel(hour), phone, ip }).catch(() => ({ ok: false, reason: "provider" })) : { ok: false, reason: "blocked" };
    confirm = c.ok ? "sent" : c.reason;
  }
  return res.status(r.ok ? 200 : 502).json({ ok: r.ok, reason: r.reason, when, confirm });
};
