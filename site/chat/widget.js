/* Southern Home Loans website assistant (AI). Talks to /api/chat; call requests go to /api/callback. */
(function () {
  if (window.__shlChat) return; window.__shlChat = 1;
  var AVATAR = "/chat/avatar.jpg";
  var PHONE = "(352) 622-1521", TEL = "tel:+13526221521", APPLY = "https://southernhl.co";
  // the /anne/ page (home screen app) shows the chat full screen
  var FULL = !!window.SHL_ANNE_FULL;
  var KEY = "shl-chat-v1", state = { open: false, msgs: [], sid: "", alerted: false, lang: "" };
  try { var saved = JSON.parse((FULL ? localStorage : sessionStorage).getItem(KEY) || "{}"); if (Array.isArray(saved)) saved = { msgs: saved }; state.msgs = saved.msgs || []; state.sid = saved.sid || ""; state.alerted = !!saved.alerted; state.lang = saved.lang || ""; state.live = saved.live || null; state.offer = saved.offer || null; } catch (e) {}
  // #anne-test in the address: a test chat that never emails Brandon
  var TEST = /anne-test/.test(location.hash);
  var LOAN_KEYS = ["buy", "refi", "fha", "va", "usda", "conv", "reverse", "build", "investor", "dpa", "unsure"];
  if (/anne-test/.test(location.hash)) state.alerted = true;
  // Spanish when the visitor's browser prefers it, or ?lang=es / #es in the address; the header button switches
  if (/[?&#]lang=es\b|#es\b/.test(location.search + location.hash)) state.lang = "es";
  if (!state.lang) { var nl = (navigator.languages && navigator.languages[0]) || navigator.language || ""; state.lang = /^es\b/i.test(nl) ? "es" : "en"; }
  if (!state.sid) state.sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  var save = function () { try { (FULL ? localStorage : sessionStorage).setItem(KEY, JSON.stringify({ msgs: state.msgs.slice(-60), sid: state.sid, alerted: state.alerted, lang: state.lang, live: state.live, offer: state.offer })); } catch (e) {} };
  var track = function (n, p) { try { window.gtag && gtag("event", n, p || {}); } catch (e) {} };

  var css = "\
.shlc-btn{position:fixed;right:18px;bottom:18px;z-index:70;display:flex;align-items:center;gap:8px;background:#0c173d;color:#fff;border:0;border-radius:999px;padding:12px 18px 12px 14px;font:700 15px/1 Montserrat,system-ui,sans-serif;box-shadow:0 10px 30px rgba(12,23,61,.35);cursor:pointer}\
.shlc-btn svg{width:22px;height:22px;fill:#17c7c4}.shlc-btn:hover{background:#16245a}\
.shlc-btn img{width:38px;height:38px;border-radius:50%;border:2px solid #17c7c4;object-fit:cover;margin:-6px 2px -6px -6px}\
.shlc-av{width:42px;height:42px;border-radius:50%;border:2px solid #17c7c4;object-fit:cover;flex:none}\
.shlc-row{display:flex;gap:8px;align-items:flex-end;align-self:flex-start;max-width:94%}.shlc-row .shlc-m{max-width:none}\
.shlc-m{overflow-wrap:anywhere}.shlc-ag{border:1px solid #17c7c4}.shlc-who{display:block;font-size:11px;font-weight:700;color:#0e8f8d;margin-bottom:2px}.shlc-orig{display:block;font-size:11px;color:#4a5675;margin-top:4px}.shlc-bav{width:28px;height:28px;border-radius:50%;background:#0c173d;color:#fff;font:700 13px/28px system-ui,sans-serif;text-align:center;flex:none;margin-bottom:2px}\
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
.shlc-form input[type=text],.shlc-form input[type=tel],.shlc-form input[type=email],.shlc-form select{border:1px solid #cfd6e6;border-radius:8px;padding:9px 10px;font-size:15px}\
.shlc-form label{display:flex;gap:8px;align-items:flex-start}.shlc-form [hidden]{display:none}.shlc-small{color:#4a5675;font-size:12px}.shlc-form select{background:#fff;color:#0c173d}.shlc-form button{background:#17c7c4;border:0;border-radius:8px;padding:10px;font-weight:700;color:#0c173d;cursor:pointer}\
.shlc-hp{position:absolute;left:-9999px}\
.shlc-in{display:flex;gap:8px;padding:10px;border-top:1px solid #e3e8f2;background:#fff}\
.shlc-in textarea{flex:1;resize:none;border:1px solid #cfd6e6;border-radius:10px;padding:9px 10px;font:15px system-ui,sans-serif;max-height:90px}\
.shlc-in button{background:#17c7c4;border:0;border-radius:10px;padding:0 14px;font-weight:700;color:#0c173d;cursor:pointer}\
.shlc-ft{display:flex;gap:14px;justify-content:center;font-size:12px;padding:0 10px 10px;background:#fff}.shlc-ft a{color:#0c173d}\
.shlc-dots span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:#9aa3bd;animation:shlc 1s infinite}.shlc-dots span:nth-child(2){animation-delay:.15s}.shlc-dots span:nth-child(3){animation-delay:.3s}\
@keyframes shlc{50%{opacity:.3}}\
.shlc-lang{margin-left:auto;background:none;border:1px solid #3c4a7a;color:#fff;border-radius:999px;padding:3px 9px;font:600 12px system-ui,sans-serif;cursor:pointer}.shlc-lang+.shlc-x{margin-left:4px}\
.shlc-full .shlc-btn{display:none}.shlc-full .shlc-panel{display:flex;inset:0;right:0;bottom:0;width:100%;max-width:100%;height:100%;max-height:100%;border-radius:0}.shlc-full .shlc-x{display:none}\
.shlc-full .shlc-panel{top:var(--anne-bar,0px);height:calc(100dvh - var(--anne-bar,0px));max-height:calc(100dvh - var(--anne-bar,0px))}\
@media (max-width:720px){.shlc-btn{bottom:84px;right:12px;padding:11px 14px 11px 12px}.shlc-panel{left:0;right:0;bottom:0;width:auto;max-width:none;height:100%;max-height:100%;border-radius:0}}";

  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // ---------------------------------------------------------------- words (English / Spanish)
  var W = {
    en: {
      launcher: "Questions? Ask Anne", panel: "Anne, AI Loan Officer Assistant", title: "Anne · AI Loan Officer Assistant", sub: "Southern Home Loans · answers come from southernhl.com",
      note: "Anne is an AI Loan Officer Assistant, not a person or a licensed loan officer. She can't quote rates or approve loans. Please don't type Social Security, account or other sensitive numbers. Financing questions may be shared with Brandon Crysler so he can follow up.",
      hi: "Hi, I'm Anne, your AI Loan Officer Assistant. ", generic: "I can answer general questions about home loans and our programs. What can I help you with?",
      ph: "Ask about FHA, VA, down payment help...", ask: "Your question", send: "Send", call: "Call ", apply: "Apply online", other: "Español", otherLabel: "Cambiar a español", close: "Close",
      notified: "I've let Brandon know you have a financing question.", wrong: "Sorry, something went wrong. Please call ", noconn: "Sorry, I couldn't connect. Please call ",
      yesCall: "Yes, have Brandon call me", noThanks: "No thanks", noProblem: "No problem. Ask me anything else, or call ",
      cfTitle: "Brandon will get a call right now and be connected to you.", first: "First name", mobile: "Mobile phone",
      cfConsent: "I agree that Southern Home Loans may call me at this number about my question. This is not required to get a loan.", callNow: "Call me now", connecting: "Connecting...",
      calling: "Calling Brandon now. If he can pick up, your phone will ring in a minute or two. If he's with a client, he has your name and number and will call you back.",
      cfBad: "Please enter your first name and a 10-digit US phone number, and tick the box.",
      ctTitle: "When is a good time for Brandon to call you?", ctNote: "Pick a day and time (Eastern). This is a request, and Brandon will follow up to confirm.", dayL: "Pick a day", timeL: "Pick a time (Eastern)", email: "Email (optional)", loanL: "Loan type", loans: ["Buying a home", "Refinance", "FHA", "VA", "USDA", "Conventional", "Reverse mortgage", "Construction or land", "Investor (DSCR, bank statement, hard money)", "Down payment help", "Not sure yet"],
      ctConsent: "I agree that Southern Home Loans may call me at this number about my question. This is not required to get a loan.", ctMail: "Email me a confirmation of this request.", sendB: "Request a call", sending: "Sending...",
      ctTest: "Test mode: nothing was sent to Brandon or HubSpot.", ctOk: "Thanks! I've sent Brandon your request for a call on ", ctOk2: ". He'll follow up to confirm. You can also call ", ctMailSent: " I also emailed you a confirmation.", ctMailOff: " Confirmation emails aren't switched on yet, so I didn't send one.", ctMailNo: " I couldn't send a confirmation email this time, but Brandon has your request.",
      liveChip: "Chat with Brandon live", liveIntro: "I can invite Brandon to join this chat. He's a real person, not AI. He may not be available right now; if he can't join within 5 minutes, you can request a call instead. Please don't send Social Security or account numbers.", liveGo: "Invite Brandon", liveWait: "I've invited Brandon. Please keep this window open; I'll tell you when he joins.", liveJoined: "Brandon joined the chat. You're now talking with him, not Anne.", liveJoinedTr: "Brandon joined the chat. You're now talking with him, not Anne. His messages are translated by AI and may contain mistakes.", liveNoJoin: "Brandon hasn't been able to join yet.", liveKeep: "Keep waiting", liveBack: "Back to Anne", liveEnded: "The live chat has ended. You're back with Anne.", liveFail: "I couldn't reach Brandon for a live chat right now.", liveLabel: "Brandon", liveTrLabel: "Brandon · translated by AI", liveOrig: "Original: ", liveEnd: "End live chat", liveNum: "A number may not have translated exactly. Check the original.", ctBad: "Please add your first name, a 10-digit US phone number, a day and a time, and tick the box.",
      noLive: "Brandon can't take a live call right now. ", leadMsg: "Leave your details on our quick form and Brandon will call you back, or call ", openForm: "Open the call-back form",
      match: "Find loans that may fit", docs: "What documents do I need?", reach: "Have Brandon reach out", startOver: "Start over"
    },
    es: {
      launcher: "¿Preguntas? Hable con Anne", panel: "Anne, asistente de oficial de préstamos con IA", title: "Anne · Asistente de oficial de préstamos con IA", sub: "Southern Home Loans · respuestas de southernhl.com",
      note: "Anne es una asistente de oficial de préstamos con inteligencia artificial, no una persona ni una oficial de préstamos con licencia. No puede dar tasas ni aprobar préstamos. Por favor no escriba su número de Seguro Social, de cuenta ni otros números privados. Las preguntas sobre financiamiento pueden compartirse con Brandon Crysler para que le dé seguimiento.",
      hi: "Hola, soy Anne, su asistente de oficial de préstamos con IA. ", generic: "Puedo responder preguntas generales sobre préstamos hipotecarios y nuestros programas. ¿En qué le puedo ayudar?",
      ph: "Pregunte sobre FHA, VA, ayuda para el pago inicial...", ask: "Su pregunta", send: "Enviar", call: "Llamar al ", apply: "Solicitar en línea", other: "English", otherLabel: "Switch to English", close: "Cerrar",
      notified: "Le avisé a Brandon que tiene una pregunta sobre financiamiento.", wrong: "Lo siento, algo salió mal. Por favor llame al ", noconn: "Lo siento, no pude conectarme. Por favor llame al ",
      yesCall: "Sí, que Brandon me llame", noThanks: "No, gracias", noProblem: "Con gusto. Pregúnteme lo que quiera, o llame al ",
      cfTitle: "Brandon recibirá una llamada ahora mismo y lo conectaremos con usted.", first: "Nombre", mobile: "Teléfono celular",
      cfConsent: "Acepto que Southern Home Loans me llame a este número sobre mi pregunta. No es un requisito para obtener un préstamo.", callNow: "Llámeme ahora", connecting: "Conectando...",
      calling: "Llamando a Brandon. Si puede contestar, su teléfono sonará en uno o dos minutos. Si está con un cliente, ya tiene su nombre y número y le devolverá la llamada.",
      cfBad: "Escriba su nombre y un número de teléfono de EE. UU. de 10 dígitos, y marque la casilla.",
      ctTitle: "¿Cuándo le conviene que Brandon le llame?", ctNote: "Elija un día y una hora (hora del Este). Es una solicitud, y Brandon le contactará para confirmarla.", dayL: "Elija un día", timeL: "Elija una hora (hora del Este)", email: "Correo electrónico (opcional)", loanL: "Tipo de préstamo", loans: ["Comprar una casa", "Refinanciar", "FHA", "VA", "USDA", "Convencional", "Hipoteca inversa", "Construcción o terreno", "Inversionista (DSCR, estados de cuenta, préstamo privado)", "Ayuda para el pago inicial", "Aún no lo sé"],
      ctConsent: "Acepto que Southern Home Loans me llame a este número sobre mi pregunta. No es un requisito para obtener un préstamo.", ctMail: "Envíenme por correo una confirmación de esta solicitud (en inglés).", sendB: "Solicitar una llamada", sending: "Enviando...",
      ctTest: "Modo de prueba: no se envió nada a Brandon ni a HubSpot.", ctOk: "¡Gracias! Le envié a Brandon su solicitud de una llamada el ", ctOk2: ". Él le contactará para confirmarla. También puede llamar al ", ctMailSent: " También le envié una confirmación por correo.", ctMailOff: " Los correos de confirmación aún no están activados, así que no le envié uno.", ctMailNo: " No pude enviarle una confirmación por correo esta vez, pero Brandon ya tiene su solicitud.",
      liveChip: "Chatear con Brandon en vivo", liveIntro: "Puedo invitar a Brandon a este chat. Él es una persona real, no IA, y no habla español: sus mensajes y los suyos se traducirán con inteligencia artificial y pueden tener errores. Puede que no esté disponible ahora; si no se une en 5 minutos, puede solicitar una llamada. No envíe su número de Seguro Social ni números de cuenta.", liveGo: "Invitar a Brandon", liveWait: "Invité a Brandon. Mantenga esta ventana abierta; le avisaré cuando se una.", liveJoined: "Brandon se unió al chat. Ahora habla con él, no con Anne.", liveJoinedTr: "Brandon se unió al chat. Ahora habla con él, no con Anne. Sus mensajes se traducen con IA y pueden tener errores.", liveNoJoin: "Brandon todavía no ha podido unirse.", liveKeep: "Seguir esperando", liveBack: "Volver con Anne", liveEnded: "El chat en vivo terminó. Está de nuevo con Anne.", liveFail: "No pude comunicarme con Brandon para un chat en vivo en este momento.", liveLabel: "Brandon", liveTrLabel: "Brandon · traducido por IA", liveOrig: "Original: ", liveEnd: "Terminar chat en vivo", liveNum: "Es posible que un número no se haya traducido exactamente. Revise el original.", ctBad: "Escriba su nombre, un número de teléfono de EE. UU. de 10 dígitos, un día y una hora, y marque la casilla.",
      noLive: "Brandon no puede atender una llamada en este momento. ", leadMsg: "Deje sus datos en nuestro formulario rápido y Brandon le devolverá la llamada, o llame al ", openForm: "Abrir el formulario",
      match: "Buscar préstamos que podrían servirle", docs: "¿Qué documentos necesito?", reach: "Que Brandon me contacte", startOver: "Empezar de nuevo"
    }
  };
  var t = function (k) { return (W[state.lang] || W.en)[k]; };

  // ---------------------------------------------------------------- a greeting that fits the page
  var TOPICS = [
    { re: /^\/loans\/va-loans\//, en: ["Looking into a VA loan? I can explain how VA loans work, list the papers to gather, or point you to other loans that may fit.", "How do VA loans work?", "docs:va"],
      es: ["¿Está pensando en un préstamo VA? Puedo explicarle cómo funcionan, decirle qué documentos reunir o mostrarle otros préstamos que podrían servirle.", "¿Cómo funcionan los préstamos VA?", "docs:va"] },
    { re: /^\/loans\/fha-loans\//, en: ["Looking into an FHA loan? I can explain how FHA loans work and what papers to gather.", "How do FHA loans work?", "docs:fha"],
      es: ["¿Está pensando en un préstamo FHA? Puedo explicarle cómo funcionan y qué documentos reunir.", "¿Cómo funcionan los préstamos FHA?", "docs:fha"] },
    { re: /^\/loans\/usda-loans\//, en: ["Buying in a rural or small-town area? I can explain how USDA loans work.", "How do USDA loans work?", "docs:fha"],
      es: ["¿Va a comprar en una zona rural o un pueblo pequeño? Puedo explicarle cómo funcionan los préstamos USDA.", "¿Cómo funcionan los préstamos USDA?", "docs:fha"] },
    { re: /^\/(builders|loans\/builder-advantage-program|loans\/construction-loans)\//, en: ["Shopping for a new construction home? I can explain our Builder Advantage program and construction loans.", "How does Builder Advantage work?", "Do you do construction loans?"],
      es: ["¿Busca una casa de construcción nueva? Puedo explicarle nuestro programa Builder Advantage y los préstamos de construcción.", "¿Cómo funciona Builder Advantage?", "¿Ofrecen préstamos de construcción?"] },
    { re: /^\/loans\/reverse-mortgage\//, en: ["Looking into a reverse mortgage? I can explain how they work and what papers to gather.", "How does a reverse mortgage work?", "docs:reverse"],
      es: ["¿Está pensando en una hipoteca inversa? Puedo explicarle cómo funciona y qué documentos reunir.", "¿Cómo funciona una hipoteca inversa?", "docs:reverse"] },
    { re: /^\/(loans\/down-payment-assistance|florida-down-payment-assistance-by-county|loans\/ship|marion-county-down-payment-assistance)\//, en: ["Looking for down payment help? I can explain our programs, including Luminate Path.", "What down payment help do you offer?", "Do I have to be a first-time buyer?"],
      es: ["¿Busca ayuda para el pago inicial? Puedo explicarle nuestros programas, incluido Luminate Path.", "¿Qué ayuda para el pago inicial ofrecen?", "¿Tengo que comprar por primera vez?"] },
    { re: /^\/realtors\//, en: ["Are you a real estate agent? I can explain how to refer a buyer, request a listing flyer or learn about Broker Advantage.", "How do I refer a buyer?", "Can you make a flyer for my listing?"],
      es: ["¿Es agente de bienes raíces? Puedo explicarle cómo referir a un comprador, pedir un folleto para su propiedad o conocer Broker Advantage.", "¿Cómo refiero a un comprador?", "¿Pueden hacer un folleto para mi propiedad?"] },
    { re: /^\/(loans\/hard-money-loans|dscr-loan-florida|portfolio-products)\//, en: ["Investing in property? I can explain our DSCR, hard money and bank statement loans.", "How does a DSCR loan work?", "How fast can a hard money loan close?"],
      es: ["¿Invierte en propiedades? Puedo explicarle nuestros préstamos DSCR, de dinero privado y con estados de cuenta bancarios.", "¿Cómo funciona un préstamo DSCR?", "¿Qué tan rápido cierra un préstamo de dinero privado?"] },
    { re: /^\/loans\/refinance\//, en: ["Thinking about refinancing? I can explain the refinance options we offer.", "What refinance options do you offer?", "docs:general"],
      es: ["¿Está pensando en refinanciar? Puedo explicarle las opciones de refinanciamiento que ofrecemos.", "¿Qué opciones de refinanciamiento ofrecen?", "docs:general"] }
  ];
  function intro() {
    var p = location.pathname, L = state.lang;
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].re.test(p)) { var x = TOPICS[i][L]; return { text: t("hi") + x[0], chips: [x[1], x[2], "match"] }; }
    return { text: t("hi") + t("generic"), chips: ["match", "docs", L === "es" ? "¿Ofrecen ayuda para el pago inicial?" : "Do you offer down payment help?", L === "es" ? "¿Cómo funcionan los préstamos VA?" : "How do VA loans work?"] };
  }

  // ---------------------------------------------------------------- loan match (pages that may fit, never a decision)
  var U = "https://southernhl.com";
  var PAGES = {
    va: ["/loans/va-loans/", "VA loans for veterans and service members", "Préstamos VA para veteranos y militares"],
    fha: ["/loans/fha-loans/", "FHA loans, with flexible credit guidelines", "Préstamos FHA, con requisitos de crédito flexibles"],
    dpa: ["/loans/down-payment-assistance/", "Down payment help, including Luminate Path", "Ayuda para el pago inicial, incluido Luminate Path"],
    finder: ["/florida-down-payment-assistance-by-county/", "Down payment help by Florida county", "Ayuda para el pago inicial por condado de Florida"],
    usda: ["/loans/usda-loans/", "USDA loans for rural and small-town homes", "Préstamos USDA para casas en zonas rurales y pueblos pequeños"],
    fixed: ["/loans/30-year-fixed-mortgage/", "30-year fixed mortgage", "Hipoteca de tasa fija a 30 años"],
    bank: ["/portfolio-products/", "Bank statement loans for self-employed borrowers", "Préstamos con estados de cuenta bancarios para trabajadores por cuenta propia"],
    builders: ["/builders/", "New construction homes and partner builders", "Casas de construcción nueva y constructores asociados"],
    bap: ["/loans/builder-advantage-program/", "Builder Advantage program on select new homes", "Programa Builder Advantage en casas nuevas seleccionadas"],
    construction: ["/loans/construction-loans/", "Construction loans", "Préstamos de construcción"],
    refi: ["/loans/refinance/", "Refinance options", "Opciones de refinanciamiento"],
    land: ["/loans/lot-and-land-loans/", "Lot and land loans", "Préstamos para lotes y terrenos"],
    farm: ["/loans/hobby-farm-loans/", "Hobby farm and acreage loans", "Préstamos para fincas pequeñas y terrenos amplios"],
    reverse: ["/loans/reverse-mortgage/", "Reverse mortgages", "Hipotecas inversas"],
    dscr: ["/dscr-loan-florida/", "DSCR loans that qualify on rental income", "Préstamos DSCR que califican con el ingreso del alquiler"],
    hard: ["/loans/hard-money-loans/", "Hard money and private money loans", "Préstamos de dinero privado (hard money)"]
  };
  var Q = {
    goal: { en: "What would you like to do?", es: "¿Qué le gustaría hacer?", opts: [
      ["buy", "Buy a home", "Comprar una casa"], ["refi", "Refinance", "Refinanciar"], ["land", "Build or buy land", "Construir o comprar terreno"],
      ["reverse", "Use home equity in retirement", "Usar el valor de mi casa en la jubilación"], ["invest", "Buy an investment property", "Comprar una propiedad de inversión"]] },
    who: { en: "Do any of these describe you?", es: "¿Alguna de estas opciones le describe?", opts: [
      ["vet", "Veteran or service member", "Veterano o militar"], ["first", "First-time buyer", "Comprador por primera vez"], ["self", "Self-employed", "Trabajo por cuenta propia"],
      ["new", "Buying new construction", "Compro una casa nueva"], ["none", "None of these", "Ninguna"]] },
    whoRefi: { en: "Do any of these describe you?", es: "¿Alguna de estas opciones le describe?", opts: [
      ["vet", "Veteran or service member", "Veterano o militar"], ["self", "Self-employed", "Trabajo por cuenta propia"], ["none", "None of these", "Ninguna"]] },
    where: { en: "Where is the home?", es: "¿Dónde está la casa?", opts: [
      ["fl", "A city or suburb in Florida", "En una ciudad o suburbio de Florida"], ["rural", "A rural or small-town area", "En una zona rural o pueblo pequeño"], ["out", "Outside Florida", "Fuera de Florida"]] }
  };
  function ask(key, done) {
    var q = Q[key], L = state.lang;
    bubble("assistant", q[L]);
    chips(q.opts.map(function (o) { return { label: L === "es" ? o[2] : o[1], go: function () { bubble("user", L === "es" ? o[2] : o[1]); done(o[0]); } }; }));
  }
  function loanMatch() {
    track("chat_loan_match");
    var a = {};
    ask("goal", function (g) {
      a.goal = g;
      if (g === "buy") ask("who", function (w) { a.who = w; ask("where", function (x) { a.where = x; showMatch(a); }); });
      else if (g === "refi") ask("whoRefi", function (w) { a.who = w; showMatch(a); });
      else showMatch(a);
    });
  }
  function showMatch(a) {
    var L = state.lang, keys = [];
    if (a.goal === "buy") {
      keys = { vet: ["va"], first: ["fha", "dpa"], self: ["bank"], "new": ["builders", "bap", "construction"], none: ["fixed", "fha"] }[a.who] || ["fixed"];
      if (a.where === "rural") keys.unshift("usda");
      if (a.where === "out") keys = keys.filter(function (k) { return ["dpa", "builders", "bap"].indexOf(k) < 0; });
      else if (a.who === "first" || a.who === "none") keys.push("finder");
    } else if (a.goal === "refi") keys = ["refi"].concat(a.who === "vet" ? ["va"] : a.who === "self" ? ["bank"] : []);
    else keys = { land: ["land", "construction", "farm"], reverse: ["reverse"], invest: ["dscr", "hard", "bank"] }[a.goal];
    var lines = keys.slice(0, 4).map(function (k) { var p = PAGES[k]; return "• " + (L === "es" ? p[2] : p[1]) + ": " + U + p[0]; });
    var head = L === "es" ? "Estas páginas podrían servirle:" : "Here are pages that may fit:";
    var tail = L === "es" ? "Esto no es una aprobación, una cotización de tasa ni una decisión sobre lo que usted califica. Brandon puede revisar su situación completa."
      : "This isn't an approval, a rate quote or a decision on what you qualify for. Brandon can look at your full situation.";
    var extra = a.where === "out" ? (L === "es" ? "\nPrestamos en los 50 estados y D.C. Los programas de ayuda para el pago inicial de Florida solo aplican en Florida." : "\nWe lend in 50 states and D.C. Florida down payment programs only apply in Florida.") : "";
    say([head].concat(lines).join("\n") + extra + "\n\n" + tail);
    chips([{ label: t("reach"), pri: true, go: function () { callForm(""); } }, { label: t("liveChip"), go: liveOffer }, { label: t("docs"), go: docsPicker }, { label: t("startOver"), go: loanMatch }]);
  }

  // ---------------------------------------------------------------- document checklists (from the site's Mortgage Process page and VA.gov)
  var D = {
    en: {
      common: ["Photo ID for each borrower (driver's license, passport, military or state ID)", "Last 2 months of bank statements, every page", "Last 2 months of retirement or brokerage statements, every page, if you have them", "Signed purchase contract with all addendums, if you're buying", "A note on any large deposit that isn't a paycheck", "Your homeowners insurance agent's name, company and phone", "Copy of your earnest money check", "If family is helping with money, Brandon will send the gift paperwork for your program"],
      wage: ["Pay stubs for the last 30 days", "W-2s (and any 1099s) for the last 2 years"],
      self: ["If you own at least 25% of a business, corporation or partnership:", "Business federal tax returns for the last 2 years, all schedules, if applicable", "Year-to-date profit and loss statement and balance sheet for any business you own 25% or more of", "W-2, K-1 and/or 1099 forms for the last 2 years", "Thinking about a bank statement loan instead? Brandon will tell you which statements to send"],
      va: ["Veterans: your discharge papers (DD214)", "Active duty: a statement of service signed by your commander, adjutant or personnel officer", "Guard or Reserve: your DD214 or points statement; Brandon will confirm which", "We can request your Certificate of Eligibility (COE) for you"],
      reverse: ["Photo ID", "Your HUD-approved reverse mortgage counseling certificate (counseling is required)", "Your latest property tax bill and homeowners insurance policy", "Your current mortgage statement, if you have one", "Income letters, such as Social Security or pension statements", "Recent bank statements"],
      names: { va: "VA loan", fha: "FHA loan", self: "Self-employed", reverse: "Reverse mortgage", general: "Other loans" },
      pick: "Which loan are you looking at?", head: "Papers to gather for a ", foot: "This is a typical list; Brandon may ask for more. Upload documents to your secure application portal, never in this chat.",
      revFoot: "Brandon will confirm the exact list for your reverse mortgage."
    },
    es: {
      common: ["Identificación con foto de cada solicitante (licencia de conducir, pasaporte, identificación militar o estatal)", "Estados de cuenta bancarios de los últimos 2 meses, todas las páginas", "Estados de cuenta de jubilación o inversiones de los últimos 2 meses, todas las páginas, si los tiene", "Contrato de compra firmado con todos los anexos, si va a comprar", "Una nota sobre cualquier depósito grande que no sea de su sueldo", "Nombre, compañía y teléfono de su agente de seguro de vivienda", "Copia del cheque de depósito de buena fe (earnest money)", "Si un familiar le ayuda con dinero, Brandon le enviará los papeles de regalo de su programa"],
      wage: ["Talones de pago de los últimos 30 días", "Formularios W-2 (y cualquier 1099) de los últimos 2 años"],
      self: ["Si es dueño de al menos el 25% de un negocio, corporación o sociedad:", "Declaraciones de impuestos federales del negocio de los últimos 2 años, con todos los anexos, si aplica", "Estado de pérdidas y ganancias y balance general del año hasta la fecha de cualquier negocio del que sea dueño del 25% o más", "Formularios W-2, K-1 y/o 1099 de los últimos 2 años", "¿Prefiere un préstamo con estados de cuenta bancarios? Brandon le dirá cuáles enviar"],
      va: ["Veteranos: sus documentos de baja (DD214)", "En servicio activo: una constancia de servicio firmada por su comandante, ayudante u oficial de personal", "Guardia Nacional o Reserva: su DD214 o constancia de puntos; Brandon le confirmará cuál", "Podemos pedir su Certificado de Elegibilidad (COE) por usted"],
      reverse: ["Identificación con foto", "Su certificado de consejería de hipoteca inversa aprobada por HUD (la consejería es obligatoria)", "Su factura más reciente de impuestos a la propiedad y su póliza de seguro de vivienda", "El estado de cuenta de su hipoteca actual, si tiene una", "Cartas de ingresos, como las del Seguro Social o de pensión", "Estados de cuenta bancarios recientes"],
      names: { va: "préstamo VA", fha: "préstamo FHA", self: "trabajador por cuenta propia", reverse: "hipoteca inversa", general: "otros préstamos" },
      pick: "¿Qué préstamo le interesa?", head: "Documentos para reunir: ", foot: "Esta es una lista típica; Brandon podría pedir más. Suba sus documentos a su portal seguro de solicitud, nunca en este chat.",
      revFoot: "Brandon le confirmará la lista exacta para su hipoteca inversa."
    }
  };
  function docsPicker() {
    var d = D[state.lang];
    bubble("assistant", d.pick);
    chips(["va", "fha", "self", "reverse", "general"].map(function (k) { return { label: d.names[k].charAt(0).toUpperCase() + d.names[k].slice(1), go: function () { showDocs(k); } }; }));
  }
  function showDocs(k) {
    track("chat_docs", { type: k });
    var d = D[state.lang], list;
    if (k === "va") list = d.va.concat(d.wage, d.common);
    else if (k === "self") list = d.self.concat(d.common);
    else if (k === "reverse") list = d.reverse;
    else list = d.wage.concat(d.common);
    var head = state.lang === "es" ? d.head + d.names[k] : d.head + (k === "self" ? "self-employed borrower" : k === "general" ? "home loan" : d.names[k]);
    say(head + ":\n" + list.map(function (x) { return "• " + x; }).join("\n") + "\n\n" + (k === "reverse" ? d.revFoot + " " : "") + d.foot);
    chips([{ label: t("reach"), pri: true, go: function () { callForm(""); } }, { label: t("liveChip"), go: liveOffer }, { label: t("match"), go: loanMatch }]);
  }

  // ---------------------------------------------------------------- the panel
  var root = document.createElement("div"); root.className = "shlc" + (FULL ? " shlc-full" : "");
  document.body.appendChild(root);
  var log, ta, form;
  function build() {
    root.innerHTML = '<button class="shlc-btn" type="button" aria-label="' + esc(t("panel")) + '"><img src="' + AVATAR + '" alt="" width="38" height="38">' + esc(t("launcher")) + '</button>' +
      '<div class="shlc-panel" role="dialog" aria-label="' + esc(t("panel")) + '" lang="' + state.lang + '"><div class="shlc-hd"><img class="shlc-av" src="' + AVATAR + '" alt="Anne, AI" width="42" height="42"><div><b>' + esc(t("title")) + '</b><small>' + esc(t("sub")) + '</small></div>' +
      '<button class="shlc-lang" type="button" aria-label="' + esc(t("otherLabel")) + '">' + esc(t("other")) + '</button><button class="shlc-x" type="button" aria-label="' + esc(t("close")) + '">×</button></div>' +
      '<div class="shlc-note">' + esc(t("note")) + '</div>' +
      '<div class="shlc-log" aria-live="polite"></div>' +
      '<form class="shlc-in"><textarea rows="1" maxlength="1000" placeholder="' + esc(t("ph")) + '" aria-label="' + esc(t("ask")) + '"></textarea><button type="submit">' + esc(t("send")) + '</button></form>' +
      '<div class="shlc-ft"><a href="' + TEL + '">' + esc(t("call")) + PHONE + '</a><a href="' + APPLY + '" target="_blank" rel="noopener">' + esc(t("apply")) + '</a></div></div>';
    log = root.querySelector(".shlc-log"); ta = root.querySelector("textarea"); form = root.querySelector(".shlc-in");
    root.querySelector(".shlc-btn").onclick = function () { toggle(true); };
    root.querySelector(".shlc-x").onclick = function () { toggle(false); };
    root.querySelector(".shlc-lang").onclick = function () { state.lang = state.lang === "es" ? "en" : "es"; save(); track("chat_lang", { lang: state.lang }); build(); render(); ta.focus(); };
    form.onsubmit = function (e) { e.preventDefault(); var v = ta.value; ta.value = ""; send(v); };
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.onsubmit(e); } });
    root.classList.toggle("shlc-open", !!state.open);
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function linkify(s) {
    return esc(s).replace(/https:\/\/(?:www\.)?(?:southernhl\.com|southernhl\.co)(?:\/[\w\-./#?=&;%]*)?/g, function (u) {
      var clean = u.replace(/[.,;)]+$/, ""), rest = u.slice(clean.length);
      return '<a href="' + clean + '"' + (/southernhl\.co(\/|$)/.test(clean) && !/southernhl\.com/.test(clean) ? ' target="_blank" rel="noopener"' : "") + ">" + clean.replace(/^https:\/\//, "") + "</a>" + rest;
    }).replace(/\(352\) 622-1521|352-622-1521/g, '<a href="' + TEL + '">$&</a>').replace(/bc@southernhl\.co\b/g, '<a href="mailto:bc@southernhl.co">bc@southernhl.co</a>');
  }
  function bubble(role, text, extra) {
    if (role === "agent") {
      var a = document.createElement("div"); a.className = "shlc-m shlc-a shlc-ag";
      a.innerHTML = '<span class="shlc-who">' + esc(extra && extra.translated ? t("liveTrLabel") : t("liveLabel")) + '</span>' + linkify(text) +
        (extra && extra.translated ? '<span class="shlc-orig">' + esc(t("liveOrig") + extra.orig) + '</span>' : "") +
        (extra && extra.numbersOk === false ? '<span class="shlc-orig">' + esc(t("liveNum")) + '</span>' : "");
      var ar = document.createElement("div"); ar.className = "shlc-row"; ar.innerHTML = '<span class="shlc-bav">B</span>'; ar.appendChild(a); log.appendChild(ar);
      log.scrollTop = log.scrollHeight; return a;
    }
    var d = document.createElement("div"); d.className = "shlc-m " + (role === "user" ? "shlc-u" : "shlc-a");
    d.innerHTML = role === "user" ? esc(text) : linkify(text);
    if (role === "user") { log.appendChild(d); }
    else { var row = document.createElement("div"); row.className = "shlc-row"; row.innerHTML = '<img src="' + AVATAR + '" alt="" width="28" height="28">'; row.appendChild(d); log.appendChild(row); }
    log.scrollTop = log.scrollHeight; return d;
  }
  // a reply Anne gives without the AI (loan match, checklists): kept in the chat history
  function say(text) { state.msgs.push({ role: "assistant", content: text }); save(); bubble("assistant", text); }
  function chips(list) {
    var w = document.createElement("div"); w.className = "shlc-chips";
    list.forEach(function (c) { var b = document.createElement("button"); b.type = "button"; b.className = "shlc-chip" + (c.pri ? " pri" : ""); b.textContent = c.label; b.onclick = function () { w.remove(); if (state.offer) { state.offer = null; save(); } c.go(); }; w.appendChild(b); });
    log.appendChild(w); log.scrollTop = log.scrollHeight; return w;
  }
  function greet() {
    var g = intro();
    bubble("assistant", g.text);
    chips(g.chips.map(function (c) {
      if (c === "match") return { label: t("match"), go: loanMatch };
      if (c === "docs") return { label: t("docs"), go: docsPicker };
      if (/^docs:/.test(c)) { var k = c.slice(5), d = D[state.lang]; return { label: state.lang === "es" ? "Documentos para " + d.names[k] : (k === "general" ? "Document checklist" : d.names[k] + " document checklist"), go: function () { showDocs(k); } }; }
      return { label: c, go: function () { send(c); } };
    }));
  }
  function render() { log.innerHTML = ""; if (!state.msgs.length) return greet(); state.msgs.forEach(function (m) { bubble(m.role, m.content, m.x); }); if (state.live && !state.live.done) liveResume(); else if (state.offer) offerCall(state.offer.topic); }

  var busy = false;
  function send(text) {
    text = (text || "").trim(); if (!text || busy) return;
    text = text.replace(/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g, "[number removed]").replace(/\b(?:\d[ -]?){13,19}\b/g, "[number removed]");
    if (state.live && !state.live.done) return liveSay(text);
    busy = true; state.offer = null; state.msgs.push({ role: "user", content: text }); save();
    // buttons under earlier answers no longer apply once the visitor asks something new
    Array.prototype.forEach.call(log.querySelectorAll(".shlc-chips"), function (el) { el.remove(); });
    bubble("user", text);
    var wait = bubble("assistant", ""); wait.innerHTML = '<span class="shlc-dots"><span></span><span></span><span></span></span>';
    var gone = function () { (wait.parentNode.className === "shlc-row" ? wait.parentNode : wait).remove(); };
    fetch("/api/chat/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: anneHistory().slice(-12), page: location.pathname, sid: state.sid, alerted: state.alerted, lang: state.lang }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        gone(); var reply = j.reply || t("wrong") + PHONE + ".";
        state.msgs.push({ role: "assistant", content: reply }); save();
        if ((j.lang === "es" || j.lang === "en") && j.lang !== state.lang) { state.lang = j.lang; save(); build(); render(); } // a Spanish question gets Spanish buttons
        else bubble("assistant", reply);
        if (j.notified) { state.alerted = true; save(); bubble("assistant", t("notified")); }
        if (j.status) callForm(text);
        else if (j.offerCall) offerCall(text);
      })
      .catch(function () { gone(); bubble("assistant", t("noconn") + PHONE + " / " + APPLY); })
      .then(function () { busy = false; });
  }
  function anneHistory() { return state.msgs.filter(function (m) { return m.role === "user" || m.role === "assistant"; }); }
  function offerCall(topic) {
    track("chat_call_offer");
    state.offer = { topic: String(topic || "").slice(0, 300) }; save();
    chips([{ label: t("yesCall"), pri: true, go: function () { callForm(topic); } }, { label: t("liveChip"), go: liveOffer }, { label: t("noThanks"), go: function () { bubble("assistant", t("noProblem") + PHONE + "."); } }]);
  }
  // ---- live chat with Brandon (translated by AI when the visitor writes Spanish) ----
  var liveTimer = null, liveStart = 0;
  function liveOffer() {
    track("chat_live_offer");
    say(t("liveIntro"));
    chips([{ label: t("liveGo"), pri: true, go: liveBegin }, { label: t("noThanks"), go: function () { bubble("assistant", t("noProblem") + PHONE + "."); } }]);
  }
  function liveBegin() {
    fetch("/api/live/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start", test: TEST, consent: true, lang: state.lang === "es" ? "es" : "en", messages: anneHistory().slice(-12), page: location.pathname }) })
      .then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (j) {
        if (!j.ok) { say(t("liveFail")); return callForm(""); }
        track("chat_live_start");
        state.live = { c: j.c, k: j.k, after: 0, created: j.created, joined: false, done: false, nudged: false }; save();
        say(t("liveWait")); if (j.testLink) bubble("assistant", "Test mode, no email sent. Brandon\u2019s side: " + j.testLink); livePoll();
      });
  }
  function liveResume() { if (!liveTimer) livePoll(); }
  function liveStop(msg) {
    if (liveTimer) { clearTimeout(liveTimer); liveTimer = null; }
    if (state.live) { state.live.done = true; save(); }
    if (msg) say(msg);
    state.live = null; save(); try { ta.placeholder = t("ph"); } catch (e) {}
  }
  function liveApply(j) {
    var L = state.live; if (!L || !j || !j.ok) return;
    (j.msgs || []).forEach(function (m) {
      if (m.n <= L.after) return; L.after = m.n;
      if (m.from === "system") {
        if (m.sys === "joined") { L.joined = true; say(j.lang === "es" ? t("liveJoinedTr") : t("liveJoined")); showEnd(); }
        else if (/^ended/.test(m.sys)) { liveStop(t("liveEnded")); }
      } else if (m.from === "agent") {
        var translated = j.lang !== "en";
        var x = { translated: translated, orig: m.text, numbersOk: m.numbersOk };
        state.msgs.push({ role: "agent", content: translated ? m.tr : m.text, x: x }); bubble("agent", translated ? m.tr : m.text, x);
      }
    });
    save();
  }
  function showEnd() { chips([{ label: t("liveEnd"), go: function () { liveCall({ action: "end" }); } }]); }
  function liveCall(body) {
    var L = state.live; if (!L) return Promise.resolve();
    body.c = L.c; body.k = L.k; body.after = L.after;
    return fetch("/api/live/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).then(liveApply).catch(function () {});
  }
  function liveSay(text) {
    state.msgs.push({ role: "user", content: text }); save(); bubble("user", text);
    busy = true; liveCall({ action: "say", text: text }).then(function () { busy = false; });
  }
  function livePoll() {
    var L = state.live; if (!L || L.done) return;
    if (!liveStart) liveStart = Date.now();
    if (Date.now() - liveStart > 45 * 60000) return liveStop(t("liveEnded")); // stop polling after 45 minutes
    var go = function () {
      if (document.hidden || !state.open) { liveTimer = setTimeout(livePoll, 4000); return; }
      fetch("/api/live/?c=" + encodeURIComponent(L.c) + "&k=" + encodeURIComponent(L.k) + "&after=" + L.after, { cache: "no-store" })
        .then(function (r) { return r.status === 404 || r.status === 410 ? { gone: true } : r.json(); })
        .then(function (j) {
          if (j.gone) return liveStop(t("liveEnded"));
          liveApply(j);
          if (state.live && !state.live.joined && !state.live.nudged && Date.now() - state.live.created > 5 * 60000) {
            state.live.nudged = true; save(); say(t("liveNoJoin"));
            chips([{ label: t("yesCall"), pri: true, go: function () { liveCall({ action: "end" }).then(function () { liveStop(""); callForm(""); }); } },
              { label: t("liveKeep"), go: function () {} },
              { label: t("liveBack"), go: function () { liveCall({ action: "end" }); } }]);
          }
        }).catch(function () {})
        .then(function () { if (state.live && !state.live.done) liveTimer = setTimeout(livePoll, 3000); });
    };
    go();
  }
  function callForm(topic) {
    track("chat_call_yes");
    fetch("/api/callback/").then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (s) {
      if (!(s.enabled && s.open)) return s.alerts ? contactForm(topic) : leadForm(s.enabled);
      var f = document.createElement("form"); f.className = "shlc-form";
      f.innerHTML = '<b>' + esc(t("cfTitle")) + '</b>' +
        '<input type="text" name="name" placeholder="' + esc(t("first")) + '" maxlength="40" required autocomplete="given-name">' +
        '<input type="tel" name="phone" placeholder="' + esc(t("mobile")) + '" maxlength="20" required autocomplete="tel">' +
        '<input class="shlc-hp" type="text" name="website" tabindex="-1" autocomplete="off">' +
        '<label><input type="checkbox" name="consent" required> <span>' + esc(t("cfConsent")) + '</span></label>' +
        '<button type="submit">' + esc(t("callNow")) + '</button>';
      f.onsubmit = function (e) {
        e.preventDefault(); var b = f.querySelector("button"); b.disabled = true; b.textContent = t("connecting");
        fetch("/api/callback/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: f.name.value, phone: f.phone.value, consent: f.consent.checked, website: f.website.value, topic: (topic || "").slice(0, 140), messages: state.msgs.slice(-12), page: location.pathname, lang: state.lang }) })
          .then(function (r) { return r.json(); }).then(function (j) {
            if (j.ok) { f.remove(); track("chat_call_placed"); bubble("assistant", t("calling")); }
            else if (j.reason === "input" || j.reason === "consent") { b.disabled = false; b.textContent = t("callNow"); bubble("assistant", t("cfBad")); }
            else { f.remove(); leadForm(true); }
          }).catch(function () { f.remove(); leadForm(true); });
      };
      log.appendChild(f); log.scrollTop = log.scrollHeight;
    });
  }
  function contactForm() {
    fetch("/api/notify/").then(function (r) { return r.json(); }).catch(function () { return {}; }).then(function (o) {
      if (!o.days || !o.days.length) return leadForm(false);
      var loc = state.lang === "es" ? "es-US" : "en-US";
      var dayName = function (iso) { return new Date(iso + "T12:00:00Z").toLocaleDateString(loc, { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }); };
      var hourName = function (h) { return new Date(Date.UTC(2020, 0, 1, h)).toLocaleTimeString(loc, { timeZone: "UTC", hour: "numeric", minute: "2-digit" }); };
      var f = document.createElement("form"); f.className = "shlc-form";
      f.innerHTML = '<b>' + esc(t("ctTitle")) + '</b><span class="shlc-small">' + esc(t("ctNote")) + '</span>' +
        '<input type="text" name="name" placeholder="' + esc(t("first")) + '" maxlength="40" required autocomplete="given-name">' +
        '<input type="tel" name="phone" placeholder="' + esc(t("mobile")) + '" maxlength="20" required autocomplete="tel">' +
        '<input type="email" name="email" placeholder="' + esc(t("email")) + '" maxlength="120" autocomplete="email">' +
        '<select name="loanType" required aria-label="' + esc(t("loanL")) + '"><option value="">' + esc(t("loanL")) + '</option>' + LOAN_KEYS.map(function (k, i) { return '<option value="' + k + '">' + esc(t("loans")[i]) + '</option>'; }).join("") + '</select>' +
        '<select name="day" required aria-label="' + esc(t("dayL")) + '"><option value="">' + esc(t("dayL")) + '</option>' + o.days.map(function (d) { return '<option value="' + esc(d) + '">' + esc(dayName(d)) + '</option>'; }).join("") + '</select>' +
        '<select name="hour" required aria-label="' + esc(t("timeL")) + '"><option value="">' + esc(t("timeL")) + '</option>' + o.hours.map(function (h) { return '<option value="' + h + '">' + esc(hourName(h)) + '</option>'; }).join("") + '</select>' +
        '<input class="shlc-hp" type="text" name="website" tabindex="-1" autocomplete="off">' +
        '<label><input type="checkbox" name="consent" required> <span>' + esc(t("ctConsent")) + '</span></label>' +
        '<label class="shlc-mail" hidden><input type="checkbox" name="confirmEmail"> <span>' + esc(t("ctMail")) + '</span></label>' +
        '<button type="submit">' + esc(t("sendB")) + '</button>';
      var mailRow = f.querySelector(".shlc-mail");
      f.email.oninput = function () { mailRow.hidden = !o.confirm || !/\S+@\S+\.\S+/.test(f.email.value); if (mailRow.hidden) f.confirmEmail.checked = false; };
      f.onsubmit = function (e) {
        e.preventDefault(); var b = f.querySelector("button"); b.disabled = true; b.textContent = t("sending");
        var day = f.day.value, hour = Number(f.hour.value);
        fetch("/api/notify/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ test: TEST, name: f.name.value, phone: f.phone.value, email: f.email.value, loanType: f.loanType.value, day: day, hour: f.hour.value === "" ? null : hour, consent: f.consent.checked, confirmEmail: f.confirmEmail.checked, website: f.website.value, messages: state.msgs.slice(-12), page: location.pathname, lang: state.lang }) })
          .then(function (r) { return r.json(); }).then(function (j) {
            if (j.ok && j.test) {
              f.remove(); say(t("ctTest"));
              // test mode shows the alert Brandon would get, without sending it
              if (j.alert) { var d = document.createElement("div"); d.innerHTML = j.alert.html.replace(/<br>/g, "\n").replace(/<\/p>/g, "\n\n"); bubble("assistant", "TEST alert (not sent)\nSubject: " + j.alert.subject + "\n\n" + d.textContent.trim()); }
            }
            else if (j.ok) {
              f.remove(); track("chat_call_request", { confirm: j.confirm });
              var when = dayName(day) + (state.lang === "es" ? " a las " : " at ") + hourName(hour) + (state.lang === "es" ? " (hora del Este)" : " Eastern");
              say(t("ctOk") + when + t("ctOk2") + PHONE + "." + (j.confirm === "sent" ? t("ctMailSent") : j.confirm === "none" ? "" : j.confirm === "blocked" ? t("ctMailOff") : t("ctMailNo")));
            }
            else if (j.reason === "input" || j.reason === "consent") { b.disabled = false; b.textContent = t("sendB"); bubble("assistant", t("ctBad")); }
            else { f.remove(); leadForm(false); }
          }).catch(function () { f.remove(); leadForm(false); });
      };
      log.appendChild(f); log.scrollTop = log.scrollHeight;
    });
  }
  function leadForm(enabled) {
    bubble("assistant", (enabled ? t("noLive") : "") + t("leadMsg") + PHONE + ".");
    var onPage = !!document.getElementById("quote");
    chips([{ label: t("openForm"), pri: true, go: function () {
      track("chat_lead_form");
      if (onPage && !FULL) { toggle(false); document.getElementById("quote").scrollIntoView({ behavior: "smooth", block: "start" }); }
      else location.href = "/contact/#quote";
    } }]);
  }
  function toggle(o) { state.open = o; root.classList.toggle("shlc-open", o); if (o) { if (!log.childNodes.length) render(); setTimeout(function () { ta.focus(); }, 50); track("chat_open"); } }
  build();
  if (FULL) toggle(true);
})();
