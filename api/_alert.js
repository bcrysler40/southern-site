// Email alerts to Brandon from the website chat (Anne), sent through Resend (resend.com).
// OFF unless RESEND_API_KEY is set in Vercel. Optional: ALERT_TO (default bc@southernhl.co),
// ALERT_FROM (default "Anne at southernhl.com <onboarding@resend.dev>"; Resend's test sender only
// delivers to the email that owns the Resend account, so verify southernhl.com in Resend to send from it).
const env = process.env;
const enabled = () => !!env.RESEND_API_KEY;
// ALERT_TO may list more than one address, separated by commas (for example his work and Gmail)
const alertTo = () => String(env.ALERT_TO || "bc@southernhl.co").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 3);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// plain-text copy of an HTML email, sent alongside it
const toText = (h) => String(h).replace(/<br>/g, "\n").replace(/<\/p>/g, "\n\n").replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, "$2: $1").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, "\n\n").trim();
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
    `<p style="margin:0 0 10px"><b>${m.role === "user" ? "Visitor" : "Anne (AI Loan Officer Assistant)"}:</b> ${esc(redact(String(m.content || "").slice(0, 1200))).replace(/\n/g, "<br>")}</p>`).join("");
}

// kind: "question" (financing question, visitor gave no contact) or "lead" (visitor left contact details)
// the alert email itself, also shown (not sent) in the preview test mode
function buildAlert({ kind, messages, page, lead }) {
  const who = lead ? `${lead.name || "Visitor"}${lead.phone ? " · " + lead.phone : ""}${lead.email ? " · " + lead.email : ""}` : "anonymous visitor";
  const subject = kind === "lead" ? `Website chat lead: ${lead && lead.name ? lead.name : "visitor"} wants a call${lead && lead.when ? " " + lead.when : ""}${lead && lead.loanType ? " (" + lead.loanType.split(" (")[0] + ")" : ""}` : "Website chat: a visitor is asking about financing";
  const html = `<div style="font:15px/1.5 Arial,sans-serif;color:#0c173d">
<p style="margin:0 0 12px">${kind === "lead" ? "A visitor asked Anne, your AI Loan Officer Assistant on the website, for a call back." : "A visitor is asking Anne, your AI Loan Officer Assistant on the website, a financing question. They have not left contact details yet."}</p>
<p style="margin:0 0 12px"><b>Visitor:</b> ${esc(who)}${lead && lead.loanType ? "<br><b>Loan type:</b> " + esc(lead.loanType) : ""}${lead && lead.lang === "es" ? "<br><b>Language:</b> Spanish (the chat above is as the visitor wrote it)" : ""}${lead && lead.consent ? "<br><b>Consent to be called:</b> yes, ticked in the chat" : ""}${lead && lead.when ? "<br><b>Asked for a call:</b> " + esc(lead.when) + " (a request to confirm, not a booked time)" : ""}${lead && lead.confirm ? "<br><b>Confirmation email to visitor:</b> " + esc(lead.confirm) : ""}<br><b>Page:</b> ${esc(page || "")}<br><b>Time:</b> ${esc(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }))} ET</p>
<div style="border-top:1px solid #dde3ee;padding-top:12px">${transcriptHtml(messages)}</div></div>`;
  return { subject, html };
}

async function sendAlert({ kind, messages, page, lead, key }) {
  if (!enabled()) return { ok: false, reason: "off" };
  if (capped(key)) return { ok: false, reason: "limit" };
  const { subject, html } = buildAlert({ kind, messages, page, lead });
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.ALERT_FROM || "Anne at southernhl.com <onboarding@resend.dev>", to: alertTo(), subject, html, text: toText(html) }),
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
function confirmAllowed(to) {
  if (CONFIRM_TEST_TO.includes(to)) return true;
  return env.VERCEL_ENV === "production" && env.CLIENT_CONFIRM_ENABLED === "true";
}
const CONFIRM_SUBJECT = "Your call request with Southern Home Loans";
// Daily limits are checked against Resend's own list of sent emails, so they hold across
// server restarts and instances (no extra storage service). Per visitor IP is in memory only.
// If the list can't be read, the confirmation is NOT sent (fails closed).
let confirmIp = new Map();
async function confirmCappedDurable(to) {
  const since = Date.now() - 86400_000;
  let total = 0, mine = 0, before = "";
  for (let page = 0; page < 5; page++) {
    const r = await fetch(`https://api.resend.com/emails?limit=100${before ? "&before=" + encodeURIComponent(before) : ""}`, {
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` },
    }).catch(() => null);
    if (!r || !r.ok) { console.error("confirm email limit check failed", r ? r.status : 0); return "check_failed"; }
    const j = await r.json().catch(() => ({}));
    const list = Array.isArray(j.data) ? j.data : [];
    let older = false;
    for (const e of list) {
      if (new Date(e.created_at).getTime() < since) { older = true; break; }
      if (e.subject !== CONFIRM_SUBJECT) continue;
      total++;
      if ((Array.isArray(e.to) ? e.to : [e.to]).some((a) => String(a).toLowerCase().includes(to))) mine++;
    }
    if (older || list.length < 100 || !j.has_more) break;
    before = list[list.length - 1].id;
    if (page === 4) return "check_failed"; // too many emails to count in one go: don't send
  }
  // Brandon's own test address is exempt from the one-per-address limit (still counts toward the daily total)
  if ((mine >= 1 && !CONFIRM_TEST_TO.includes(to)) || total >= Number(env.CONFIRM_DAILY_MAX || 25)) return "limit";
  return "";
}
function ipCapped(ip) {
  const now = Date.now(), b = (confirmIp.get(ip) || []).filter((t) => now - t < 86400_000);
  if (b.length >= 2) return true;
  b.push(now); confirmIp.set(ip, b); return false;
}
async function sendConfirmation({ to, day, time, phone, ip }) {
  if (!enabled()) return { ok: false, reason: "off" };
  to = String(to || "").trim().toLowerCase();
  if (!confirmAllowed(to)) { console.log("confirm email blocked: client addresses off"); return { ok: false, reason: "blocked" }; }
  if (!CONFIRM_TEST_TO.includes(to) && ipCapped(ip || "anon")) return { ok: false, reason: "limit" };
  const capped = await confirmCappedDurable(to);
  if (capped) return { ok: false, reason: capped };
  const text = `Thanks for reaching out to Southern Home Loans, a division of Luminate Bank. You asked for a call from Brandon Crysler (NMLS #162096) on ${day} at ${time}, at ${phone}. If anything needs to change, reply to this email or call 352-622-1521. Please don't send Social Security or account numbers by email.`;
  const html = `<div style="font:15px/1.5 Arial,sans-serif;color:#0c173d"><p style="margin:0">${esc(text)}</p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.ALERT_FROM || "Anne at southernhl.com <onboarding@resend.dev>", to: [to], reply_to: "bc@southernhl.co", subject: CONFIRM_SUBJECT, text, html }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!r.ok) { console.error("confirm email refused", r.status, (await r.text()).slice(0, 300)); return { ok: false, reason: "provider" }; }
  let id = ""; try { id = (await r.json()).id || ""; } catch (e) {}
  console.log("confirm email accepted", r.status, id);
  return { ok: true, id };
}

// Live chat invite: a visitor asked to talk with Brandon now. The link opens that one chat for him.
async function sendLiveInvite({ link, lang, messages, page }) {
  if (!enabled()) return { ok: false, reason: "off" };
  if (capped(null)) return { ok: false, reason: "limit" };
  const langName = lang === "es" ? "Spanish" : "English";
  const subject = `Live chat: a website visitor wants to talk now (${langName}, ${new Date().toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })} ET)`;
  const html = `<div style="font:15px/1.5 Arial,sans-serif;color:#0c173d">
<p style="margin:0 0 12px">A visitor asked to chat with you live on your website. They write in ${langName}${lang === "es" ? "; you'll see their messages in English, and your replies reach them in Spanish (translated by AI)" : ""}.</p>
<p style="margin:0 0 16px"><a href="${esc(link)}" style="background:#17c7c4;color:#0c173d;padding:10px 16px;border-radius:8px;font-weight:bold;text-decoration:none">Open the live chat</a></p>
<p style="margin:0 0 12px;font-size:13px;color:#4a5675">This link opens only this chat and stops working after 24 hours. Don't forward it. The visitor was told you may not be available, and can request a call instead.</p>
<p style="margin:0 0 12px"><b>Page:</b> ${esc(page || "")}<br><b>Time:</b> ${esc(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }))} ET</p>
<div style="border-top:1px solid #dde3ee;padding-top:12px"><p style="margin:0 0 8px"><b>Their chat with Anne so far:</b></p>${transcriptHtml(messages)}</div></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.ALERT_FROM || "Anne at southernhl.com <onboarding@resend.dev>", to: alertTo(), subject, html, text: toText(html) }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!r.ok) { console.error("live invite refused", r.status, (await r.text()).slice(0, 300)); return { ok: false, reason: "provider" }; }
  let id = ""; try { id = (await r.json()).id || ""; } catch (e) {}
  console.log("live invite accepted", r.status, id);
  return { ok: true, id };
}

module.exports = { buildAlert, redact, sendLiveInvite, sendAlert, sendConfirmation, confirmAllowed: (to) => confirmAllowed(String(to || "").trim().toLowerCase()), alertsEnabled: enabled };
