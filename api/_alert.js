// Email alerts to Brandon from the website chat (Anne), sent through Resend (resend.com).
// OFF unless RESEND_API_KEY is set in Vercel. Optional: ALERT_TO (default bc@southernhl.co),
// ALERT_FROM (default "Anne at southernhl.com <onboarding@resend.dev>"; Resend's test sender only
// delivers to the email that owns the Resend account, so verify southernhl.com in Resend to send from it).
const env = process.env;
const enabled = () => !!env.RESEND_API_KEY;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const redact = (t) => String(t).replace(/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g, "[number removed]").replace(/\b(?:\d[ -]?){13,19}\b/g, "[number removed]");

let sentToday = [], seen = new Map();
function capped(key) {
  const now = Date.now();
  sentToday = sentToday.filter((t) => now - t < 86400_000);
  for (const [k, t] of seen) if (now - t > 86400_000) seen.delete(k);
  if (key && seen.has(key)) return true;
  if (sentToday.length >= Number(env.ALERT_DAILY_MAX || 60)) return true;
  sentToday.push(now); if (key) seen.set(key, now);
  return false;
}

function transcriptHtml(messages) {
  return (messages || []).slice(-12).map((m) =>
    `<p style="margin:0 0 10px"><b>${m.role === "user" ? "Visitor" : "Anne (AI)"}:</b> ${esc(redact(String(m.content || "").slice(0, 1200))).replace(/\n/g, "<br>")}</p>`).join("");
}

// kind: "question" (financing question, visitor gave no contact) or "lead" (visitor left contact details)
async function sendAlert({ kind, messages, page, lead, key }) {
  if (!enabled()) return { ok: false, reason: "off" };
  if (capped(key)) return { ok: false, reason: "limit" };
  const who = lead ? `${lead.name || "Visitor"}${lead.phone ? " · " + lead.phone : ""}${lead.email ? " · " + lead.email : ""}` : "anonymous visitor";
  const subject = kind === "lead" ? `Website chat lead: ${lead && lead.name ? lead.name : "visitor"} wants a call${lead && lead.when ? " " + lead.when : ""}` : "Website chat: a visitor is asking about financing";
  const html = `<div style="font:15px/1.5 Arial,sans-serif;color:#0c173d">
<p style="margin:0 0 12px">${kind === "lead" ? "A visitor asked Anne, your website chat assistant, for a call back." : "A visitor is asking Anne, your website chat assistant, a financing question. They have not left contact details yet."}</p>
<p style="margin:0 0 12px"><b>Visitor:</b> ${esc(who)}${lead && lead.consent ? "<br><b>Consent to be called:</b> yes, ticked in the chat" : ""}${lead && lead.when ? "<br><b>Asked for a call:</b> " + esc(lead.when) + " (a request to confirm, not a booked time)" : ""}${lead && lead.confirm ? "<br><b>Confirmation email to visitor:</b> " + esc(lead.confirm) : ""}<br><b>Page:</b> ${esc(page || "")}<br><b>Time:</b> ${esc(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }))} ET</p>
<div style="border-top:1px solid #dde3ee;padding-top:12px">${transcriptHtml(messages)}</div></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.ALERT_FROM || "Anne at southernhl.com <onboarding@resend.dev>", to: [env.ALERT_TO || "bc@southernhl.co"], subject, html }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!r.ok) { console.error("alert email refused", kind, r.status, (await r.text()).slice(0, 300)); return { ok: false, reason: "provider" }; }
  let id = ""; try { id = (await r.json()).id || ""; } catch (e) {}
  // status and Resend message ID only, so a missing email can be traced in Resend
  console.log("alert email accepted", kind, r.status, id);
  return { ok: true, id };
}

// One fixed confirmation email to a visitor after a call request (wording approved by Brandon Dec 27).
// Only the checked day, time and phone are filled in: nothing the visitor typed goes into it.
// Anyone can type any address into a public chat, so real client addresses are refused unless
// this is the production site AND CLIENT_CONFIRM_ENABLED=true. Everywhere else only bc@southernhl.co.
const CONFIRM_TEST_TO = ["bc@southernhl.co"];
let confirmLog = [], confirmTo = new Map(), confirmIp = new Map();
function confirmAllowed(to) {
  if (CONFIRM_TEST_TO.includes(to)) return true;
  return env.VERCEL_ENV === "production" && env.CLIENT_CONFIRM_ENABLED === "true";
}
function confirmCapped(to, ip) {
  const now = Date.now(), day = 86400_000;
  confirmLog = confirmLog.filter((t) => now - t < day);
  const a = (confirmTo.get(to) || []).filter((t) => now - t < day), b = (confirmIp.get(ip) || []).filter((t) => now - t < day);
  if (a.length >= 1 || b.length >= 2 || confirmLog.length >= Number(env.CONFIRM_DAILY_MAX || 25)) return true;
  a.push(now); b.push(now); confirmLog.push(now); confirmTo.set(to, a); confirmIp.set(ip, b);
  return false;
}
async function sendConfirmation({ to, day, time, phone, ip }) {
  if (!enabled()) return { ok: false, reason: "off" };
  to = String(to || "").trim().toLowerCase();
  if (!confirmAllowed(to)) { console.log("confirm email blocked: client addresses off"); return { ok: false, reason: "blocked" }; }
  if (confirmCapped(to, ip || "anon")) return { ok: false, reason: "limit" };
  const text = `Thanks for reaching out to Southern Home Loans, a division of Luminate Bank. You asked for a call from Brandon Crysler (NMLS #162096) on ${day} at ${time}, at ${phone}. If anything needs to change, reply to this email or call 352-622-1521. Please don't send Social Security or account numbers by email.`;
  const html = `<div style="font:15px/1.5 Arial,sans-serif;color:#0c173d"><p style="margin:0">${esc(text)}</p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.ALERT_FROM || "Anne at southernhl.com <onboarding@resend.dev>", to: [to], reply_to: "bc@southernhl.co", subject: "Your call request with Southern Home Loans", text, html }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!r.ok) { console.error("confirm email refused", r.status, (await r.text()).slice(0, 300)); return { ok: false, reason: "provider" }; }
  let id = ""; try { id = (await r.json()).id || ""; } catch (e) {}
  console.log("confirm email accepted", r.status, id);
  return { ok: true, id };
}

module.exports = { sendAlert, sendConfirmation, confirmAllowed: (to) => confirmAllowed(String(to || "").trim().toLowerCase()), alertsEnabled: enabled };
