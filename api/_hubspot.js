// Chat leads into Brandon's HubSpot: one contact (found by email, or created) and one note on it
// with the call request and what the visitor told Anne. Used only when a visitor has left contact
// details and asked for a call (api/notify.js), never for someone who only chats.
//
// OFF unless both of these are set in Vercel:
//   HUBSPOT_LEADS = "on"
//   HUBSPOT_PRIVATE_APP_TOKEN = a HubSpot private app token (scopes: crm.objects.contacts.read,
//                               crm.objects.contacts.write)
// Optional safety check: HUBSPOT_PORTAL_ID = the HubSpot account ID the leads must go to. When set,
// nothing is sent unless the token belongs to that account.
// Social Security and card numbers are removed before anything is sent.
const { redact } = require("./_alert.js");

const API = "https://api.hubapi.com";
const env = process.env;
const enabled = () => env.HUBSPOT_LEADS === "on" && !!env.HUBSPOT_PRIVATE_APP_TOKEN;

// What would be sent, built the same way whether or not it is sent
function leadPayload({ name, phone, email, when, page, lang, messages }) {
  const said = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.role === "user" && typeof m.content === "string")
    .map((m) => "- " + redact(m.content.slice(0, 600)).replace(/\s+/g, " ").trim())
    .join("\n").slice(0, 3000);
  const contact = { firstname: name, phone, lifecyclestage: "lead", hs_lead_status: "NEW" };
  if (email) contact.email = email;
  const note = [
    "Website chat call request (Anne, AI Loan Officer Assistant, southernhl.com)",
    `Asked for a call: ${when} (a request to confirm, not a booked time)`,
    `Phone: ${phone}${email ? `\nEmail: ${email}` : ""}`,
    "Agreed to be called at this number: yes",
    `Page: ${page || "/"}${lang === "es" ? "\nChat language: Spanish" : ""}`,
    "",
    "What they told Anne:",
    said || "- (nothing typed before the request)",
  ].join("\n");
  return { contact, note };
}

async function hs(path, init = {}) {
  const r = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${env.HUBSPOT_PRIVATE_APP_TOKEN}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(7000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`hubspot ${r.status} ${path.split("?")[0]}: ${String(j.message || "").slice(0, 160)}`);
  return j;
}

// Sends the lead. Returns { ok, contactId, noteId, created } or { ok:false, reason }.
async function sendLead(lead) {
  if (!enabled()) return { ok: false, reason: "off" };
  const { contact, note } = leadPayload(lead);
  try {
    if (env.HUBSPOT_PORTAL_ID) {
      const acct = await hs("/account-info/v3/details");
      if (String(acct.portalId) !== String(env.HUBSPOT_PORTAL_ID)) return { ok: false, reason: "wrong_account" };
    }
    let id = null, created = false;
    if (contact.email) {
      const found = await hs("/crm/v3/objects/contacts/search", { method: "POST", body: JSON.stringify({ filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: contact.email }] }], limit: 1 }) });
      id = found.results?.[0]?.id || null;
    }
    if (!id) { id = (await hs("/crm/v3/objects/contacts", { method: "POST", body: JSON.stringify({ properties: contact }) })).id; created = true; }
    const n = await hs("/crm/v3/objects/notes", { method: "POST", body: JSON.stringify({
      properties: { hs_timestamp: new Date().toISOString(), hs_note_body: note.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>") },
      associations: [{ to: { id }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 202 }] }],
    }) });
    console.log("hubspot lead", created ? "created contact" : "added note to contact", id, "note", n.id);
    return { ok: true, contactId: id, noteId: n.id, created };
  } catch (e) {
    console.error("hubspot lead error", e.message);
    return { ok: false, reason: "provider" };
  }
}

module.exports = { sendLead, leadPayload, hubspotEnabled: enabled };
