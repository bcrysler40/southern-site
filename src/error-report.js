// Sentry error reports for southernhl.com (Sentry project: southernhl).
//
// Every page carries only the small watcher in ERROR_WATCH (tools/build_site.py). This file, with the
// Sentry library inside it, is downloaded only after something on a page has already gone wrong,
// so a normal visit never loads it.
//
// PRIVACY: visitors type names, phone numbers and loan questions here. Nothing they type may reach
// Sentry. So: no session replay, no clicks/console/network history, no cookies, no IP address, no
// page address beyond its path, and clean() below builds each report from a short list of allowed
// fields instead of removing known-bad ones. Keep it that way when changing this file.
//
// Built into static/assets/error-report.js (commit both). To rebuild, in an empty folder:
//   npm install --ignore-scripts @sentry/browser@11.29.0 esbuild@0.28.2
//   NODE_PATH=node_modules npx esbuild <repo>/src/error-report.js --bundle --minify --format=iife \
//     --target=es2019 --legal-comments=none --define:__SENTRY_DEBUG__=false \
//     --define:__SENTRY_TRACING__=false --outfile=<repo>/static/assets/error-report.js
import { BrowserClient, defaultStackParser, getCurrentScope, linkedErrorsIntegration, makeFetchTransport } from "@sentry/browser";

const DSN = "https://2bb82f59bb0279c2dc0e722c05f2850e@o4512452646797312.ingest.us.sentry.io/4512680553283584";
const LIVE = /^(www\.)?southernhl\.com$/.test(location.hostname);
const MAX_PER_PAGE = 5; // keeps one broken page from using up the free monthly quota
const NOISE = /ResizeObserver loop|^Script error\.?$|Extension context|webkit\.messageHandlers|Java object is gone|zaloJSV2/i;

// Take anything a visitor could have typed out of an error message.
export const scrub = (s) => String(s == null ? "" : s).slice(0, 1000)
  .replace(/(Unexpected token .{1,4}?, ).*( is not valid JSON)/is, "$1[text]$2")
  .replace(/\b((?:https?|wss?):\/\/[^\s?#"'<>)]+)[?#][^\s"'<>)]*/gi, "$1")
  .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, "[email]")
  .replace(/(["'`“])([^"'`”]*)(["'`”])/g, (m, a, t, b) => (/[\s@]|\d{4}/.test(t) || t.length > 40 ? a + "[text]" + b : m))
  .replace(/[+(]?\d[\d\s().,+-]{3,}\d/g, "[number]")
  .slice(0, 200);

const bare = (u) => String(u || "").split(/[?#]/)[0]; // an address without its ? and # parts
const mine = (u) => String(u || "").indexOf(location.origin + "/") === 0;

function clean(event) {
  const out = {
    event_id: event.event_id, timestamp: event.timestamp, platform: "javascript", level: event.level || "error",
    environment: LIVE ? "production" : "preview", sdk: event.sdk, fingerprint: event.fingerprint, tags: event.tags,
    user: { geo: { region: "not collected" } }, // stops Sentry from working out the visitor's city from the connection
    request: { url: location.origin + scrub(location.pathname), headers: { "User-Agent": navigator.userAgent } },
  };
  if (event.message) out.message = scrub(event.message);
  const values = event.exception && event.exception.values;
  if (values) out.exception = { values: values.map((v) => ({
    type: scrub(v.type), value: scrub(v.value),
    mechanism: v.mechanism && { type: v.mechanism.type, handled: v.mechanism.handled },
    stacktrace: v.stacktrace && { frames: (v.stacktrace.frames || []).map((f) => ({ filename: bare(f.filename), function: scrub(f.function), lineno: f.lineno, colno: f.colno, in_app: mine(f.filename) })) },
  })) };
  return out;
}

const client = new BrowserClient({
  dsn: DSN,
  transport: makeFetchTransport,
  stackParser: defaultStackParser,
  integrations: [linkedErrorsIntegration()],
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, graphQL: { document: false, variables: false }, genAI: { inputs: false, outputs: false } },
  maxBreadcrumbs: 0,
  sendClientReports: false,
  enhanceFetchErrorMessages: false,
  beforeSend: clean,
});
getCurrentScope().setClient(client);
client.init();

const seen = {};
let sent = 0;
function once(key) {
  if (seen[key] || sent >= MAX_PER_PAGE) return false;
  seen[key] = 1; sent++;
  return true;
}

// x is what the watcher in the page passes on:
//   { e: ErrorEvent }              a script error
//   { r: reason }                  a promise that failed with nobody handling it
//   { n: address, s: status }      one of our own files or /api/ answers that came back broken
function report(x) {
  try {
    if (x.n) {
      const path = scrub(new URL(x.n).pathname), api = path.indexOf("/api/") === 0;
      if (once(path + x.s)) client.captureEvent({
        message: api ? `Server function ${path} answered ${x.s}` : `File ${path} answered ${x.s}`,
        level: api ? "error" : "warning", fingerprint: ["http", path, String(x.s)], tags: { kind: api ? "server-function" : "file", status: String(x.s) },
      });
      return;
    }
    const err = x.e ? x.e.error : x.r;
    const type = x.e ? "onerror" : "onunhandledrejection";
    if (!(err instanceof Error)) return; // plain text or objects could hold a visitor's words, and don't say where they came from
    if (NOISE.test(err.message)) return;
    const frames = defaultStackParser(err.stack || "");
    // a script that wouldn't even start has no stack, only the file it was in
    if (!frames.length && x.e && mine(x.e.filename)) {
      if (once(err.name + bare(x.e.filename) + x.e.lineno)) client.captureEvent({ level: "error", exception: { values: [{ type: err.name, value: err.message, mechanism: { type, handled: false }, stacktrace: { frames: [{ filename: x.e.filename, lineno: x.e.lineno, colno: x.e.colno }] } }] } });
      return;
    }
    // only our own code: not Google, Meta, HubSpot or a visitor's browser extensions
    if (!frames.some((f) => mine(f.filename)) || frames.some((f) => /-extension:\/\//.test(f.filename || ""))) return;
    if (once(err.name + err.message)) client.captureException(err, { mechanism: { type, handled: false } });
  } catch (_) { /* reporting must never break the page */ }
}

const queue = window.__shlErr || [];
window.__shlErr = { push: report };
if (Array.isArray(queue)) queue.forEach(report);
