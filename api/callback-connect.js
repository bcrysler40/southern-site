// Twilio asks this URL what to do after Brandon answers a website call request (see api/callback.js).
// Pressing 1 connects him to the visitor's number; the signature stops anyone using it to dial other numbers.
const crypto = require("crypto");

module.exports = async (req, res) => {
  const env = process.env;
  res.setHeader("Content-Type", "text/xml");
  const v = String(req.query?.v || ""), s = String(req.query?.s || "");
  let body = req.body;
  if (typeof body === "string") body = Object.fromEntries(new URLSearchParams(body));
  const digits = String(body?.Digits || "");
  const good = env.CALLBACK_ENABLED === "true" && env.TWILIO_AUTH_TOKEN && /^\+1\d{10}$/.test(v) &&
    crypto.createHmac("sha256", env.TWILIO_AUTH_TOKEN).update(v).digest("hex").slice(0, 32) === s;
  if (!good || digits !== "1") return res.status(200).send("<Response><Say>Goodbye.</Say><Hangup/></Response>");
  return res.status(200).send(`<Response><Say>Connecting you now.</Say><Dial callerId="${env.TWILIO_FROM}" timeout="30">${v}</Dial></Response>`);
};
