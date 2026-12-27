/* Southern Home Loans website assistant (AI). Talks to /api/chat; call requests go to /api/callback. */
(function () {
  if (window.__shlChat) return; window.__shlChat = 1;
  var AVATAR = "/chat/avatar.jpg";
  var PHONE = "(352) 622-1521", TEL = "tel:+13526221521", APPLY = "https://southernhl.co";
  var KEY = "shl-chat-v1", state = { open: false, msgs: [], sid: "", alerted: false };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || "{}"); if (Array.isArray(saved)) saved = { msgs: saved }; state.msgs = saved.msgs || []; state.sid = saved.sid || ""; state.alerted = !!saved.alerted; } catch (e) {}
  // #anne-test in the address: a test chat that never emails Brandon
  if (/anne-test/.test(location.hash)) state.alerted = true;
  if (!state.sid) state.sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  var save = function () { try { sessionStorage.setItem(KEY, JSON.stringify({ msgs: state.msgs.slice(-30), sid: state.sid, alerted: state.alerted })); } catch (e) {} };
  var track = function (n, p) { try { window.gtag && gtag("event", n, p || {}); } catch (e) {} };

  var css = "\
.shlc-btn{position:fixed;right:18px;bottom:18px;z-index:70;display:flex;align-items:center;gap:8px;background:#0c173d;color:#fff;border:0;border-radius:999px;padding:12px 18px 12px 14px;font:700 15px/1 Montserrat,system-ui,sans-serif;box-shadow:0 10px 30px rgba(12,23,61,.35);cursor:pointer}\
.shlc-btn svg{width:22px;height:22px;fill:#17c7c4}.shlc-btn:hover{background:#16245a}\
.shlc-btn img{width:38px;height:38px;border-radius:50%;border:2px solid #17c7c4;object-fit:cover;margin:-6px 2px -6px -6px}\
.shlc-av{width:42px;height:42px;border-radius:50%;border:2px solid #17c7c4;object-fit:cover;flex:none}\
.shlc-row{display:flex;gap:8px;align-items:flex-end;align-self:flex-start;max-width:94%}.shlc-row .shlc-m{max-width:none}\
.shlc-row img{width:28px;height:28px;border-radius:50%;object-fit:cover;flex:none;margin-bottom:2px}\
.shlc-panel{position:fixed;right:18px;bottom:18px;z-index:90;width:380px;max-width:calc(100vw - 24px);height:600px;max-height:calc(100vh - 36px);background:#fff;border-radius:18px;box-shadow:0 20px 60px rgba(12,23,61,.35);display:none;flex-direction:column;overflow:hidden;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#26304f}\
.shlc-open .shlc-panel{display:flex}.shlc-open .shlc-btn{display:none}\
.shlc-hd{background:#0c173d;color:#fff;padding:12px 16px;display:flex;align-items:center;gap:10px}\
.shlc-hd b{display:block;font:700 15px Montserrat,system-ui,sans-serif}.shlc-hd small{color:#b9c3e6;font-size:12px}\
.shlc-x{margin-left:auto;background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer;padding:0 4px}\
.shlc-note{background:#e8fcfc;color:#0c173d;font-size:12px;padding:8px 14px;border-bottom:1px solid #d7eeee}\
.shlc-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#f7f9fc}\
.shlc-m{max-width:88%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;word-wrap:break-word}\
.shlc-a{background:#fff;border:1px solid #e3e8f2;align-self:flex-start;border-bottom-left-radius:4px}\
.shlc-u{background:#0c173d;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}\
.shlc-a a{color:#0e9f9c;font-weight:600}\
.shlc-chips{display:flex;flex-wrap:wrap;gap:6px}\
.shlc-chip{background:#fff;border:1px solid #17c7c4;color:#0c173d;border-radius:999px;padding:6px 11px;font-size:13px;cursor:pointer}.shlc-chip:hover{background:#e8fcfc}\
.shlc-chip.pri{background:#17c7c4;font-weight:700}\
.shlc-form{background:#fff;border:1px solid #e3e8f2;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:13px}\
.shlc-form input[type=text],.shlc-form input[type=tel]{border:1px solid #cfd6e6;border-radius:8px;padding:9px 10px;font-size:15px}\
.shlc-form label{display:flex;gap:8px;align-items:flex-start}.shlc-form button{background:#17c7c4;border:0;border-radius:8px;padding:10px;font-weight:700;color:#0c173d;cursor:pointer}\
.shlc-hp{position:absolute;left:-9999px}\
.shlc-in{display:flex;gap:8px;padding:10px;border-top:1px solid #e3e8f2;background:#fff}\
.shlc-in textarea{flex:1;resize:none;border:1px solid #cfd6e6;border-radius:10px;padding:9px 10px;font:15px system-ui,sans-serif;max-height:90px}\
.shlc-in button{background:#17c7c4;border:0;border-radius:10px;padding:0 14px;font-weight:700;color:#0c173d;cursor:pointer}\
.shlc-ft{display:flex;gap:14px;justify-content:center;font-size:12px;padding:0 10px 10px;background:#fff}.shlc-ft a{color:#0c173d}\
.shlc-dots span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:#9aa3bd;animation:shlc 1s infinite}.shlc-dots span:nth-child(2){animation-delay:.15s}.shlc-dots span:nth-child(3){animation-delay:.3s}\
@keyframes shlc{50%{opacity:.3}}\
@media (max-width:720px){.shlc-btn{bottom:84px;right:12px;padding:11px 14px 11px 12px}.shlc-panel{right:0;bottom:0;width:100vw;max-width:100vw;height:100%;max-height:100%;border-radius:0}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var root = document.createElement("div"); root.className = "shlc";
  root.innerHTML = '<button class="shlc-btn" type="button" aria-label="Chat with Anne, the AI home loan assistant"><img src="' + AVATAR + '" alt="" width="38" height="38">Questions? Ask Anne</button>' +
    '<div class="shlc-panel" role="dialog" aria-label="Anne, the Southern Home Loans AI assistant"><div class="shlc-hd"><img class="shlc-av" src="' + AVATAR + '" alt="Anne, AI assistant" width="42" height="42"><div><b>Anne · SHL AI Assistant</b><small>Southern Home Loans · answers come from southernhl.com</small></div><button class="shlc-x" type="button" aria-label="Close">×</button></div>' +
    '<div class="shlc-note">Anne is an AI assistant, not a person or a loan officer. She can\'t quote rates or approve loans. Please don\'t type Social Security, account or other sensitive numbers. Financing questions may be shared with Brandon Crysler so he can follow up.</div>' +
    '<div class="shlc-log" aria-live="polite"></div>' +
    '<form class="shlc-in"><textarea rows="1" maxlength="1000" placeholder="Ask about FHA, VA, down payment help..." aria-label="Your question"></textarea><button type="submit">Send</button></form>' +
    '<div class="shlc-ft"><a href="' + TEL + '">Call ' + PHONE + '</a><a href="' + APPLY + '" target="_blank" rel="noopener">Apply online</a></div></div>';
  document.body.appendChild(root);
  var log = root.querySelector(".shlc-log"), ta = root.querySelector("textarea"), form = root.querySelector(".shlc-in");

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function linkify(s) {
    return esc(s).replace(/https:\/\/(?:www\.)?(?:southernhl\.com|southernhl\.co)(?:\/[\w\-./#?=&;%]*)?/g, function (u) {
      var clean = u.replace(/[.,;)]+$/, ""), rest = u.slice(clean.length);
      return '<a href="' + clean + '"' + (/southernhl\.co(\/|$)/.test(clean) && !/southernhl\.com/.test(clean) ? ' target="_blank" rel="noopener"' : "") + ">" + clean.replace(/^https:\/\//, "") + "</a>" + rest;
    }).replace(/\(352\) 622-1521|352-622-1521/g, '<a href="' + TEL + '">$&</a>').replace(/bc@southernhl\.co\b/g, '<a href="mailto:bc@southernhl.co">bc@southernhl.co</a>');
  }
  function bubble(role, text, extra) {
    var d = document.createElement("div"); d.className = "shlc-m " + (role === "user" ? "shlc-u" : "shlc-a");
    d.innerHTML = role === "user" ? esc(text) : linkify(text);
    if (extra) d.appendChild(extra);
    if (role === "user") { log.appendChild(d); }
    else { var row = document.createElement("div"); row.className = "shlc-row"; row.innerHTML = '<img src="' + AVATAR + '" alt="" width="28" height="28">'; row.appendChild(d); log.appendChild(row); }
    log.scrollTop = log.scrollHeight; return d;
  }
  function chips(list) {
    var w = document.createElement("div"); w.className = "shlc-chips";
    list.forEach(function (c) { var b = document.createElement("button"); b.type = "button"; b.className = "shlc-chip" + (c.pri ? " pri" : ""); b.textContent = c.label; b.onclick = function () { w.remove(); c.go(); }; w.appendChild(b); });
    log.appendChild(w); log.scrollTop = log.scrollHeight; return w;
  }
  function greet() {
    bubble("assistant", "Hi, I'm Anne, the SHL AI assistant. I can answer general questions about home loans and our programs. What can I help you with?");
    chips(["What loans do you offer?", "Do you offer down payment help?", "How do VA loans work?", "Do you do reverse mortgages?"].map(function (q) { return { label: q, go: function () { send(q); } }; }));
  }
  function render() { log.innerHTML = ""; if (!state.msgs.length) return greet(); state.msgs.forEach(function (m) { bubble(m.role, m.content); }); }

  var busy = false;
  function send(text) {
    text = (text || "").trim(); if (!text || busy) return;
    text = text.replace(/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g, "[number removed]").replace(/\b(?:\d[ -]?){13,19}\b/g, "[number removed]");
    busy = true; state.msgs.push({ role: "user", content: text }); save(); bubble("user", text);
    var wait = bubble("assistant", ""); wait.innerHTML = '<span class="shlc-dots"><span></span><span></span><span></span></span>';
    fetch("/api/chat/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: state.msgs.slice(-12), page: location.pathname, sid: state.sid, alerted: state.alerted }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        (wait.parentNode.className === "shlc-row" ? wait.parentNode : wait).remove(); var reply = j.reply || "Sorry, something went wrong. Please call " + PHONE + ".";
        state.msgs.push({ role: "assistant", content: reply }); save();
        bubble("assistant", reply);
        if (j.notified) { state.alerted = true; save(); bubble("assistant", "I've let Brandon know you have a financing question."); }
        if (j.offerCall) offerCall(text);
      })
      .catch(function () { (wait.parentNode.className === "shlc-row" ? wait.parentNode : wait).remove(); bubble("assistant", "Sorry, I couldn't connect. Please call " + PHONE + " or apply at " + APPLY + "."); })
      .then(function () { busy = false; });
  }
  function offerCall(topic) {
    track("chat_call_offer");
    chips([{ label: "Yes, have Brandon call me", pri: true, go: function () { callForm(topic); } }, { label: "No thanks", go: function () { bubble("assistant", "No problem. Ask me anything else, or call " + PHONE + " whenever you're ready."); } }]);
  }
  function callForm(topic) {
    track("chat_call_yes");
    fetch("/api/callback/").then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (s) {
      if (!(s.enabled && s.open)) return s.alerts ? contactForm(topic) : leadForm(s.enabled);
      var f = document.createElement("form"); f.className = "shlc-form";
      f.innerHTML = '<b>Brandon will get a call right now and be connected to you.</b>' +
        '<input type="text" name="name" placeholder="First name" maxlength="40" required autocomplete="given-name">' +
        '<input type="tel" name="phone" placeholder="Mobile phone" maxlength="20" required autocomplete="tel">' +
        '<input class="shlc-hp" type="text" name="website" tabindex="-1" autocomplete="off">' +
        '<label><input type="checkbox" name="consent" required> <span>I agree that Southern Home Loans may call me at this number about my question. This is not required to get a loan.</span></label>' +
        '<button type="submit">Call me now</button>';
      f.onsubmit = function (e) {
        e.preventDefault(); var b = f.querySelector("button"); b.disabled = true; b.textContent = "Connecting...";
        fetch("/api/callback/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: f.name.value, phone: f.phone.value, consent: f.consent.checked, website: f.website.value, topic: topic.slice(0, 140), messages: state.msgs.slice(-12), page: location.pathname }) })
          .then(function (r) { return r.json(); }).then(function (j) {
            if (j.ok) { f.remove(); track("chat_call_placed"); bubble("assistant", "Calling Brandon now. If he can pick up, your phone will ring in a minute or two. If he's with a client, he has your name and number and will call you back."); }
            else if (j.reason === "input" || j.reason === "consent") { b.disabled = false; b.textContent = "Call me now"; bubble("assistant", "Please enter your first name and a 10-digit US phone number, and tick the box."); }
            else { f.remove(); leadForm(true); }
          }).catch(function () { f.remove(); leadForm(true); });
      };
      log.appendChild(f); log.scrollTop = log.scrollHeight;
    });
  }
  function contactForm(topic) {
    var f = document.createElement("form"); f.className = "shlc-form";
    f.innerHTML = '<b>Leave your details and Brandon will reach out.</b>' +
      '<input type="text" name="name" placeholder="First name" maxlength="40" required autocomplete="given-name">' +
      '<input type="tel" name="phone" placeholder="Mobile phone" maxlength="20" autocomplete="tel">' +
      '<input type="text" name="email" placeholder="Email (optional if you gave a phone)" maxlength="120" autocomplete="email">' +
      '<input class="shlc-hp" type="text" name="website" tabindex="-1" autocomplete="off">' +
      '<label><input type="checkbox" name="consent" required> <span>I agree that Southern Home Loans may contact me by phone or email about my question. This is not required to get a loan.</span></label>' +
      '<button type="submit">Send to Brandon</button>';
    f.onsubmit = function (e) {
      e.preventDefault(); var b = f.querySelector("button"); b.disabled = true; b.textContent = "Sending...";
      fetch("/api/notify/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: f.name.value, phone: f.phone.value, email: f.email.value, consent: f.consent.checked, website: f.website.value, messages: state.msgs.slice(-12), page: location.pathname }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (j.ok) { f.remove(); track("chat_lead_sent"); bubble("assistant", "Thanks! I've sent your details and this chat to Brandon, and he'll reach out. You can also call " + PHONE + " anytime."); }
          else if (j.reason === "input" || j.reason === "consent") { b.disabled = false; b.textContent = "Send to Brandon"; bubble("assistant", "Please add your first name and a phone number or email, and tick the box."); }
          else { f.remove(); leadForm(false); }
        }).catch(function () { f.remove(); leadForm(false); });
    };
    log.appendChild(f); log.scrollTop = log.scrollHeight;
  }
  function leadForm(enabled) {
    bubble("assistant", (enabled ? "Brandon can't take a live call right now. " : "") + "Leave your details on our quick form and Brandon will call you back, or call " + PHONE + ".");
    var onPage = !!document.getElementById("quote");
    chips([{ label: "Open the call-back form", pri: true, go: function () {
      track("chat_lead_form");
      if (onPage) { toggle(false); document.getElementById("quote").scrollIntoView({ behavior: "smooth", block: "start" }); }
      else location.href = "/contact/#quote";
    } }]);
  }
  function toggle(o) { state.open = o; root.classList.toggle("shlc-open", o); if (o) { if (!log.childNodes.length) render(); setTimeout(function () { ta.focus(); }, 50); track("chat_open"); } }
  root.querySelector(".shlc-btn").onclick = function () { toggle(true); };
  root.querySelector(".shlc-x").onclick = function () { toggle(false); };
  form.onsubmit = function (e) { e.preventDefault(); var t = ta.value; ta.value = ""; send(t); };
  ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.onsubmit(e); } });
})();
