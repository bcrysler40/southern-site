// "Have Brandon call me" from the website chat.
// When a visitor asks for a call and agrees to be called, this rings Brandon's cell first.
// He hears who it is and what they asked about, presses 1, and is connected to the visitor.
// If he doesn't answer, his voicemail gets the visitor's name and number.
//
// OFF unless all of these are set in Vercel (Project > Settings > Environment Variables):
//   CALLBACK_ENABLED=true, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN,
//   TWILIO_FROM (the Twilio number, like +13525550123), BRANDON_CELL (like +13525550199)
// Optional: CALLBACK_HOURS (Eastern time, default "8-20"), CALLBACK_DAYS (default "1-6", Mon-Sat)
const crypto = require("crypto");
const { sendAlert, alertsEnabled } = require("./_alert.js");

const env = process.env;
const enabled = () => env.CALLBACK_ENABLED === "true" && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM && env.BRANDON_CELL;

function openNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23", weekday: "short" })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour), day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  const [h1, h2] = (env.CALLBACK_HOURS || "8-20").split("-").map(Number);
  const [d1, d2] = (env.CALLBACK_DAYS || "1-6").split("-").map(Number);
  return hour >= h1 && hour < h2 && day >= d1 && day <= d2;
}

const xml = (s) => String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
const usPhone = (s) => { const d = String(s || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? "+1" + d : null; };
const sign = (num) => crypto.createHmac("sha256", env.TWILIO_AUTH_TOKEN || "x").update(num).digest("hex").slice(0, 32);

const recent = new Map(); let globalCalls = [];
function limited(ip) {
  const now = Date.now();
  globalCalls = globalCalls.filter((t) => now - t < 3600_000);
  const mine = (recent.get(ip) || []).filter((t) => now - t < 3600_000);
  if (mine.length >= 2 || globalCalls.length >= 15) return true;
  mine.push(now); recent.set(ip, mine); globalCalls.push(now);
  return false;
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") return res.status(200).json({ enabled: !!enabled(), open: !!enabled() && openNow(), alerts: alertsEnabled() });
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
  if (!enabled()) return res.status(200).json({ ok: false, reason: "off" });
  if (!openNow()) return res.status(200).json({ ok: false, reason: "closed" });

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  const visitor = usPhone(b?.phone);
  const name = String(b?.name || "").replace(/[^A-Za-z .'-]/g, "").trim().slice(0, 40);
  const topic = String(b?.topic || "a home loan question").replace(/[^\w .,'?-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
  if (b?.consent !== true) return res.status(400).json({ ok: false, reason: "consent" });
  if (!visitor || !name) return res.status(400).json({ ok: false, reason: "input" });
  if (b?.website) return res.status(200).json({ ok: true }); // honeypot field filled in by bots
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";
  if (limited(ip)) return res.status(429).json({ ok: false, reason: "limit" });

  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const connect = `https://${host}/api/callback-connect/?v=${encodeURIComponent(visitor)}&s=${sign(visitor)}`;
  const spoken = visitor.slice(2).split("").join(" ");
  const twiml = `<Response><Gather numDigits="1" timeout="8" action="${xml(connect)}" method="POST">` +
    `<Say>New call request from the Southern Home Loans website. ${xml(name)} asked about: ${xml(topic)}. Press 1 to be connected now.</Say></Gather>` +
    `<Say>No connection made. ${xml(name)}'s number is ${spoken}. Again, ${spoken}. Goodbye.</Say></Response>`;

  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: env.BRANDON_CELL, From: env.TWILIO_FROM, Twiml: twiml, Timeout: "25" }),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!r.ok) { console.error("callback twilio", r.status, (await r.text()).slice(0, 300)); return res.status(502).json({ ok: false, reason: "provider" }); }
  // also email Brandon the name, number and chat, in case he misses the call
  const messages = Array.isArray(b?.messages) ? b.messages.filter((m) => m && typeof m.content === "string") : [];
  await sendAlert({ kind: "lead", messages, page: String(b?.page || "").slice(0, 200), lead: { name, phone: visitor, consent: true } }).catch(() => {});
  return res.status(200).json({ ok: true });
};

module.exports.sign = sign;
