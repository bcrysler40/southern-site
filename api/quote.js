// Native quote form on /get-a-quote/ and /contact/.
// Forwards the lead to the existing HubSpot form so the current workflow still runs,
// and stores an SMS consent record in the private Vercel Blob store.
// Does not send email.
const crypto = require("crypto");
const { putJSON, storeEnabled } = require("./_store.js");

const PORTAL = "242109586";
const FORM = "f7c9da26-9530-4f31-92b1-4db11e576281";
const SUBMIT = `https://api.hsforms.com/submissions/v3/integration/submit/${PORTAL}/${FORM}`;
const SUBSCRIPTION_TYPE = 2448865319;
const CONSENT_VERSION = "sms-optin-v1-2027-01-01";
const PROCESS_LABEL = "I agree to allow Luminate Bank to store and process my personal data.";
const PROCESS_TEXT = "To process your request, we need your permission to store and process your personal data. Please check the box below to confirm your consent:";
const COMMS_LABEL = "I agree to receive other communications from Luminate Bank.";
const SMS_TEXT = "I agree to receive text messages from Brandon Crysler at Southern Home Loans (NMLS 162096) at the mobile number I provided about my mortgage inquiry. Consent is not a condition of any purchase or service. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. See our SMS Terms and Privacy Policy.";
const REASONS = new Set([
  "Builder Rate Special",
  "Down Payment Assistance",
  "Homes for Heroes",
  "Purchase",
  "Refinance",
  "Reverse Mortgage",
]);

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= 8) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function clean(value, max) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function usPhone(value) {
  const digits = String(value || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) ? digits : "";
}

function clientIp(req) {
  return String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()
    || String(req.headers["x-real-ip"] || "").trim()
    || "";
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

function hubspotFields(data) {
  const fields = [
    ["firstname", data.firstname],
    ["lastname", data.lastname],
    ["email", data.email],
    ["mobilephone", data.mobilephone],
    ["reason_for_inquiry", data.reason_for_inquiry],
    ["estimated_home_value", data.estimated_home_value],
  ];
  if (data.reason_for_inquiry === "Reverse Mortgage") {
    fields.push(
      ["current_loan_balance", data.current_loan_balance],
      ["address", data.address],
      ["city_and_state", data.city_and_state],
      ["zip", data.zip],
    );
  }
  return fields
    .filter(([, value]) => value)
    .map(([name, value]) => ({ objectTypeId: "0-1", name, value }));
}

async function saveConsent(record) {
  if (!storeEnabled()) {
    console.log("sms-consent", JSON.stringify(record));
    return { stored: "log" };
  }
  const stamp = record.timestamp.replace(/[:.]/g, "-");
  const pathname = `sms-consent/${stamp}-${crypto.randomUUID()}.json`;
  await putJSON(pathname, record);
  return { stored: "blob", pathname };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST required" });

  const body = await readBody(req);
  if (body.website) return res.status(200).json({ ok: true });

  const ip = clientIp(req);
  if (limited(ip || "anon")) return res.status(429).json({ ok: false, error: "Please wait a few minutes and try again." });

  const data = {
    firstname: clean(body.firstname, 80),
    lastname: clean(body.lastname, 80),
    email: clean(body.email, 120).toLowerCase(),
    mobilephone: usPhone(body.mobilephone),
    reason_for_inquiry: clean(body.reason_for_inquiry, 80),
    estimated_home_value: clean(body.estimated_home_value, 40),
    current_loan_balance: clean(body.current_loan_balance, 40),
    address: clean(body.address, 160),
    city_and_state: clean(body.city_and_state, 80),
    zip: clean(body.zip, 12),
  };
  const processOk = body.process_consent === true;
  const commsOk = body.communications_consent === true;
  const smsOk = body.sms_consent === true;
  const phoneRaw = clean(body.mobilephone, 30);

  if (!data.firstname || !data.lastname || !data.email || !data.reason_for_inquiry || !data.estimated_home_value) {
    return res.status(400).json({ ok: false, error: "Please complete all required fields." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return res.status(400).json({ ok: false, error: "Please enter a valid email address." });
  }
  if (!REASONS.has(data.reason_for_inquiry)) {
    return res.status(400).json({ ok: false, error: "Please choose a reason for inquiry." });
  }
  if (phoneRaw && !data.mobilephone) {
    return res.status(400).json({ ok: false, error: "Please enter a valid mobile phone number." });
  }
  if (smsOk && !data.mobilephone) {
    return res.status(400).json({ ok: false, error: "Enter the mobile number that should receive texts, or leave the text-message box unchecked." });
  }
  if (data.reason_for_inquiry === "Reverse Mortgage") {
    if (!data.current_loan_balance || !data.address || !data.city_and_state || !data.zip) {
      return res.status(400).json({ ok: false, error: "Please complete the reverse mortgage fields." });
    }
  }
  if (!processOk) {
    return res.status(400).json({ ok: false, error: "Please agree to allow Luminate Bank to store and process your personal data." });
  }

  const pageUri = clean(body.pageUri, 300) || "https://southernhl.com/get-a-quote/";
  const pageName = clean(body.pageName, 180) || "Get Your Free Rate Quote";
  const hutk = clean(body.hutk, 80);
  const payload = {
    submittedAt: String(Date.now()),
    fields: hubspotFields(data),
    context: {
      pageUri,
      pageName,
      ...(hutk ? { hutk } : {}),
      ...(ip ? { ipAddress: ip } : {}),
    },
    legalConsentOptions: {
      consent: {
        consentToProcess: true,
        text: `${PROCESS_TEXT} ${PROCESS_LABEL}`,
        communications: [
          { value: commsOk, subscriptionTypeId: SUBSCRIPTION_TYPE, text: COMMS_LABEL },
        ],
      },
    },
  };

  let hubspot;
  try {
    const response = await fetch(SUBMIT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });
    hubspot = await response.json().catch(() => ({}));
    if (!response.ok) {
      const captcha = (hubspot.errors || []).some((e) => e.errorType === "FORM_HAS_RECAPTCHA_ENABLED");
      console.error("hubspot quote submit failed", response.status, hubspot.message || hubspot);
      return res.status(502).json({
        ok: false,
        error: captcha
          ? "The quote form could not be sent. Please call 352-622-1521 and we will help you."
          : "Something went wrong sending your request. Please try again or call 352-622-1521.",
        hubspot: captcha ? "captcha" : "rejected",
      });
    }
  } catch (err) {
    console.error("hubspot quote submit error", err && err.message);
    return res.status(502).json({ ok: false, error: "Something went wrong sending your request. Please try again or call 352-622-1521." });
  }

  const record = {
    timestamp: new Date().toISOString(),
    firstname: data.firstname,
    lastname: data.lastname,
    email: data.email,
    phone: data.mobilephone || "",
    sms_consent: smsOk,
    consent_text_version: CONSENT_VERSION,
    consent_text: SMS_TEXT,
    page_url: pageUri,
    ip,
    user_agent: String(req.headers["user-agent"] || "").slice(0, 300),
    hubspot_form: FORM,
  };
  let consentStore = "none";
  try {
    consentStore = (await saveConsent(record)).stored;
  } catch (err) {
    console.error("sms consent store failed", err && err.message);
    console.log("sms-consent", JSON.stringify(record));
    consentStore = "log";
  }

  return res.status(200).json({
    ok: true,
    message: "Thank you, I'll be in touch soon.",
    consentStore,
  });
};

module.exports.SMS_TEXT = SMS_TEXT;
module.exports.CONSENT_VERSION = CONSENT_VERSION;
