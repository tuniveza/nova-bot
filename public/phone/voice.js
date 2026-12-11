// Nova Phone: voice commands (Portal's mic, app.js "Voice commands", portal.md G2). Tap "Say what to do", say it,
// and Nova Phone does it: the recording goes to Nova Bot (POST /app/api/voice, a WAV), which writes the words
// down (Whisper: the server's own voice service on the VPS, Workers AI on Cloudflare), and they're matched to a
// command below. A question is asked of Nova (POST /app/api/ask), shown and said out loud; "take a note …" makes a
// note with the words; anything else is a job for Nova Agent, sent to it and its answer shown and said.
// Dictation too: NovaPhoneVoice.dictate() → the words said (or null), for any place with words to fill in (Notes).
// The same on every phone engine: the microphone (getUserMedia), MediaRecorder (Safari's mp4, Chrome's webm,
// Firefox's ogg) and Web Audio to turn it into a 16 kHz WAV, as Portal does; a browser without MediaRecorder takes
// the sound straight from Web Audio instead (the same WAV). Nothing is kept on the phone.
// Whatever happens is said in the sheet: the words heard, what was done, or why not (the mic blocked, and where to
// allow it on this phone; nothing heard; the recording unreadable; the service down) (the user, 30 Oct 2026: "fix
// the microphone functionality across the entire nova phone so anywhere that a microphone can be used is
// functional and has results").
// Hands-free ("Always listen", G3) is not here: it keeps the microphone and a check ten times a second running the
// whole time Nova Phone is open, which a phone pays for in battery (ns CLAUDE.md 2e: still when idle).
//   window.NovaPhoneVoice = { open(), dictate({ title }) → Promise<string|null>, can }
(() => {
  "use strict";
  if (window.NovaPhoneVoice) return;
  const N = window.NovaPhone;
  const { esc, icon, api, post, toast } = N;
  const AC = window.AudioContext || window.webkitAudioContext;
  const can = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && AC && window.OfflineAudioContext);
  let sheet = null, close = null, mic = null, recorder = null;
  const history = [];

  // ---- The sheet: what it's doing, what was heard, Nova's answer ----
  function view({ status, heard = "", answer = "", listening = false, thinking = false, agent = false }) {
    if (!sheet) return;
    sheet.querySelector("[data-v-status]").textContent = status;
    sheet.querySelector("[data-v-ring]").classList.toggle("on", listening);
    sheet.querySelector("[data-v-ring]").classList.toggle("thinking", thinking);
    const h = sheet.querySelector("[data-v-heard]");
    h.hidden = !heard; h.textContent = heard ? `“${heard}”` : "";
    const a = sheet.querySelector("[data-v-answer]");
    a.hidden = !answer; a.textContent = answer;
    sheet.querySelector("[data-v-stop]").hidden = !listening;
    sheet.querySelector("[data-v-again]").hidden = listening || thinking;
    const say = sheet.querySelector("[data-v-say]");
    if (say) say.hidden = !answer || !("speechSynthesis" in window);
    const ag = sheet.querySelector("[data-v-agent]");
    if (ag) ag.hidden = !agent;
  }
  const HELP = ["Show alerts", "New enquiries", "Calendar", "Call (a name)", "Email (a name)", "Mark (a name) done", "What's booked tomorrow?", "Take a note: …", "Plan my day", "Delete alerts after 7 days", "Refresh"];
  const sheetHtml = (title, { help = true, again = "Say something else" } = {}) => `<h2 class="sheet-title">${esc(title)}</h2>
      <div class="voice-ring" data-v-ring aria-hidden="true">${icon("mic")}</div>
      <p class="sheet-text" data-v-status role="status">Listening…</p>
      <p class="voice-heard" data-v-heard hidden></p>
      <p class="voice-answer" data-v-answer hidden></p>
      <div class="btns">
        <button type="button" class="btn main wide" data-v-stop>${icon("check")} Done</button>
        <button type="button" class="btn main wide" data-v-again hidden>${icon("mic")} ${esc(again)}</button>
        ${help ? `<a class="btn wide" href="#agent" data-v-agent hidden>Open Nova Agent</a><button type="button" class="btn wide" data-v-say hidden>Say it again</button>` : ""}
        <button type="button" class="btn wide quiet" data-no>Close</button>
      </div>
      ${help ? `<p class="small muted voice-help">Try: ${HELP.map(esc).join(" · ")}</p>` : ""}`;
  // (this browser can't record: said so, with the other way)
  const cannot = (title, other) => N.form(`<h2 class="sheet-title">${esc(title)}</h2><p class="sheet-text">This browser can't record sound, so the microphone can't work here. ${esc(other)}</p><div class="btns"><button type="button" class="btn wide quiet" data-no>Close</button></div>`, (el, done) => { el.querySelector("[data-no]").onclick = () => done(null); }).then(() => null);
  function wireSheet(el, done, again) {
    sheet = el;
    close = () => done(null);
    el.querySelector("[data-no]").onclick = () => done(null);
    el.querySelector("[data-v-stop]").onclick = () => {
      // (an iPhone that wouldn't start the level meter in the first tap starts it in this one)
      if (mic && mic.ctx.state !== "running") mic.ctx.resume().catch(() => {});
      if (recorder && recorder.state === "recording") recorder.stop();
    };
    el.querySelector("[data-v-again]").onclick = () => { const c = new AC(); c.resume().catch(() => {}); again(c); };
    const say = el.querySelector("[data-v-say]");
    if (say) say.onclick = () => speak(el.querySelector("[data-v-answer]").textContent);
    const ag = el.querySelector("[data-v-agent]");
    if (ag) ag.onclick = () => done(null);
  }
  const tidy = () => { cancel(); closeMic(); sheet = null; close = null; if (window.speechSynthesis) speechSynthesis.cancel(); };
  function open() {
    if (!can) return cannot("Voice commands", "Everything they do is a tap away in Nova Phone.");
    // (the sound for the level meter is started here, in the tap itself: iPhones only allow sound after a tap)
    const ctx = new AC();
    ctx.resume().catch(() => {});
    const listenFor = (c) => listen(c, { wait: 7000, longest: 15000, then: run });
    N.form(sheetHtml("Say what to do"), (el, done) => wireSheet(el, done, listenFor)).then(tidy);
    listenFor(ctx);
  }
  // Dictation: the words said, for a place to fill in (Notes' Insert → Say it), or null when closed
  // (a longer pause before it stops, and up to 40 seconds: what Nova Bot takes in one go)
  async function dictate({ title = "Say it" } = {}) {
    if (!can) return cannot(title, "Type it instead: the phone's own keyboard has a microphone key too.");
    const ctx = new AC();
    ctx.resume().catch(() => {});
    // (a sheet opened straight after another closed hears that one's close a moment late: wait for it first)
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    let finish = null;
    const listenFor = (c) => listen(c, { wait: 8000, longest: 40000, quiet: 2000, blindFor: 30000, then: (said) => { view({ status: "Got it", heard: said }); finish && finish(said); } });
    const got = N.form(sheetHtml(title, { help: false, again: "Try again" }), (el, done) => { wireSheet(el, done, listenFor); finish = done; }).then((v) => { tidy(); return v || null; });
    listenFor(ctx);
    return got;
  }

  // ---- The microphone ----
  async function openMic(ctx) {
    if (mic) { try { mic.ctx.close(); } catch (err) {} mic.ctx = ctx; }
    const stream = mic ? mic.stream : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const meter = ctx.createAnalyser();
    meter.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(meter);
    mic = { stream, ctx, meter, samples: new Float32Array(meter.fftSize) };
    return mic;
  }
  function closeMic() {
    if (!mic) return;
    mic.stream.getTracks().forEach((t) => t.stop());
    mic.ctx.close().catch(() => {});
    mic = null;
  }
  // Why the microphone couldn't be used, in words, and where to allow it on this phone
  function micTrouble(err) {
    const name = (err && err.name) || "";
    if (!window.isSecureContext) return "The microphone only works on Nova's own https:// address. Open Nova Phone from nova.novacane.co.uk.";
    if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") {
      const ua = navigator.userAgent;
      const where = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
        ? "On an iPhone: Settings → Safari → Microphone → Allow (or aA in Safari's address bar → Website Settings → Microphone). From the Home Screen app, allow it when it asks."
        : /Firefox/.test(ua) ? "In Firefox: tap the lock by the address → Permissions → Microphone → Allow."
        : "In Chrome: tap the icon left of the address → Permissions → Microphone → Allow.";
      return `The microphone is blocked for Nova. ${where} Then tap below to try again.`;
    }
    if (name === "NotFoundError" || name === "OverconstrainedError") return "This phone has no microphone Nova can use.";
    if (name === "NotReadableError" || name === "AbortError") return "Another app is using the microphone (a call, or a recording). Finish there, then tap below to try again.";
    return `Nova Phone couldn't start the microphone${err && err.message ? ` (${err.message})` : ""}. Tap below to try again.`;
  }
  // (someone talking: loud enough to be speech; with the meter not running, as can happen on an iPhone, it
  // listens until Done or 8 seconds (dictation: 30))
  function talking() {
    if (mic.ctx.state !== "running") return null;
    mic.meter.getFloatTimeDomainData(mic.samples);
    let sum = 0;
    for (const x of mic.samples) sum += x * x;
    return Math.sqrt(sum / mic.samples.length) > 0.02;
  }
  // (a browser without MediaRecorder: the sound straight from Web Audio, as MediaRecorder would be used)
  class PcmRecorder extends EventTarget {
    constructor() { super(); this.state = "inactive"; this.mimeType = "audio/pcm"; this.parts = []; }
    start() {
      const { ctx, stream } = mic;
      this.rate = ctx.sampleRate;
      this.src = ctx.createMediaStreamSource(stream);
      this.node = ctx.createScriptProcessor(4096, 1, 1);
      this.node.onaudioprocess = (e) => { if (this.state === "recording") this.parts.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
      this.sink = ctx.createGain();
      this.sink.gain.value = 0;
      this.src.connect(this.node); this.node.connect(this.sink); this.sink.connect(ctx.destination);
      this.state = "recording";
    }
    stop() {
      if (this.state !== "recording") return;
      this.state = "inactive";
      try { this.src.disconnect(); this.node.disconnect(); this.sink.disconnect(); } catch (err) {}
      this.dispatchEvent(new Event("stop"));
    }
    buffer() {
      const n = this.parts.reduce((a, p) => a + p.length, 0);
      if (!n) return null;
      const b = mic.ctx.createBuffer(1, n, this.rate), ch = b.getChannelData(0);
      let at = 0;
      for (const p of this.parts) { ch.set(p, at); at += p.length; }
      return b;
    }
  }
  // One recording → { wav } (a 16 kHz WAV), { silent }, { unreadable } or { cancelled }
  function recordOnce({ wait, longest, quiet = 1200, blindFor = 8000, onBlind }) {
    return new Promise((resolve) => {
      const rec = window.MediaRecorder ? new MediaRecorder(mic.stream) : new PcmRecorder();
      const chunks = [];
      rec.addEventListener("dataavailable", (e) => e.data && e.data.size && chunks.push(e.data));
      const started = Date.now();
      let spoke = false, lastSound = Date.now(), blind = false;
      const timer = setInterval(() => {
        const t = talking(), long = Date.now() - started;
        // (blind only once the meter's had a moment to start: one early look is no reason to stop listening for silence)
        if (t === null) { if (!blind && long > 800) { blind = true; spoke = true; onBlind && onBlind(); } }
        else if (t) { spoke = true; lastSound = Date.now(); }
        if ((!blind && spoke && Date.now() - lastSound > quiet) || (!spoke && long > wait) || (blind && long > blindFor) || long > longest) {
          if (rec.state === "recording") rec.stop();
        }
      }, 100);
      rec.addEventListener("stop", async () => {
        clearInterval(timer);
        if (recorder === rec) recorder = null;
        if (rec.cancelled) return resolve({ cancelled: true });
        const pcm = rec instanceof PcmRecorder ? rec.buffer() : null;
        if (!spoke || !(pcm || chunks.length)) return resolve({ silent: true });
        try { resolve({ wav: pcm ? await wavOf(pcm) : await toWav(new Blob(chunks, { type: rec.mimeType || chunks[0].type })) }); }
        catch (err) { console.warn("Voice: couldn't read the recording", rec.mimeType, err); resolve({ unreadable: true }); }
      });
      recorder = rec;
      rec.start();
    });
  }
  function cancel() { if (recorder) { recorder.cancelled = true; if (recorder.state === "recording") recorder.stop(); } }
  // A WAV at 16,000 samples a second, in mono (what Whisper always reads)
  async function toWav(blob) {
    const dec = new AC();
    try { return await wavOf(await dec.decodeAudioData(await blob.arrayBuffer())); } finally { dec.close().catch(() => {}); }
  }
  async function wavOf(decoded) {
    const rate = 16000;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const src = off.createBufferSource();
    src.buffer = decoded; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
    return new Blob([v], { type: "audio/wav" });
  }
  async function transcribe(wav) {
    let r;
    try { r = await fetch("/app/api/voice", { method: "POST", headers: { "Content-Type": "audio/wav" }, body: wav, credentials: "same-origin" }); }
    catch (err) { throw new Error(navigator.onLine === false ? "You're offline, so Nova can't write down what you said. Try again once you're back online." : "Couldn't reach Nova. Try again."); }
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) throw Object.assign(new Error("Sign in first"), { signIn: true });
    if (r.status === 429) throw new Error("That's a lot of voice in one minute. Wait a minute, then try again.");
    if (r.status === 413) throw new Error("That was too long for one go. Say it in shorter parts.");
    if (!r.ok) throw new Error(d.error && !/^(Forbidden|Bad request)$/.test(d.error) ? d.error : "Nova couldn't write down what you said just now. Try again in a minute.");
    return d.text || "";
  }

  // Listen once, write it down, then hand the words on (a command, or the place filling in its words)
  async function listen(ctx, { wait, longest, quiet, blindFor, then }) {
    try { await openMic(ctx); } catch (err) {
      try { ctx.close(); } catch (e) {}
      return view({ status: micTrouble(err) });
    }
    view({ status: "Listening…", listening: true });
    N.sound("open");
    const got = await recordOnce({ wait, longest, quiet, blindFor, onBlind: () => view({ status: "Listening… Tap Done when you've finished.", listening: true }) });
    if (!sheet || got.cancelled) return;
    if (got.silent) return view({ status: "Nothing heard. Check the microphone isn't covered or muted, then tap below and try again." });
    if (got.unreadable) return view({ status: "This phone made a recording Nova couldn't read. Tap below and try again; if it happens again, type it instead." });
    view({ status: "Working out what you said…", thinking: true });
    let said = "";
    try {
      said = (await transcribe(got.wav)).trim();
      if (!sheet) return;
      if (!said || /^[.,!?…\s]*$/.test(said)) return view({ status: "Couldn't make out any words. Speak a little closer to the phone, then tap below and try again." });
      await then(said);
    } catch (err) {
      if (err.signIn) { close && close(); return N.show(); }
      view({ status: err.message, heard: said });
    }
  }

  // ---- What was said ----
  function daysSaid(t) {
    const d = t.match(/\b(\d{1,2})\b/);
    if (d) return Number(d[1]);
    if (/\b(a|one) day\b/.test(t)) return 1;
    if (/\bthree days\b/.test(t)) return 3;
    if (/\b(a|one) week\b|\bseven days\b/.test(t)) return 7;
    if (/\bfortnight\b|\btwo weeks\b|\bfourteen days\b/.test(t)) return 14;
    if (/\b(a|one) month\b|\bthirty days\b/.test(t)) return 30;
    return 0;
  }
  async function findPerson(spoken) {
    let alerts = [], enquiries = [];
    try { alerts = (await api("/app/api/notifications")).notifications || []; } catch (err) {}
    try { enquiries = (await api("/app/api/enquiries?show=all")).enquiries || []; } catch (err) {}
    const people = [...alerts.map((a) => a.contact).filter((c) => c && c.name), ...enquiries.map((q) => ({ name: q.name, email: q.email, phone: q.phone, enquiry: q }))];
    const words = spoken.toLowerCase().split(/[^a-z']+/);
    let best = null, score = 0;
    for (const p of people) {
      const s = String(p.name).toLowerCase().split(/\s+/).filter((w) => w.length > 1 && words.includes(w)).length;
      if (s > score) { best = p; score = s; }
    }
    return best;
  }
  // (going somewhere closes the sheet: the words heard go with it, in the note at the bottom)
  let lastSaid = "";
  const go = (to) => { close && close(); toast(`Heard “${lastSaid}”`); location.hash = to; };
  // Places by the names people say
  const PLACES = [
    [/\b(calendar|diary|schedule|bookings?|sessions?)\b/, "#calendar"], [/\b(alerts?|notifications?)\b/, "#inbox/alerts"], [/\b(chats?|conversations?)\b/, "#inbox/chats"],
    [/\bapprovals?\b/, "#inbox/approvals"], [/\b(contracts?|agreements?)\b/, "#contracts"], [/\b(invoices?|money|invoicer)\b/, "#money"], [/\bquests?\b/, "#quests"], [/\bnotes?\b/, "#notes"],
    [/\bboard\b/, "#board"], [/\bindex\b/, "#index"], [/\bclients?\b/, "#clients"], [/\b(campaigns?|outreach)\b/, "#outreach"], [/\bsettings?\b/, "#settings"], [/\b(today|portal|home)\b/, "#today"],
  ];
  async function run(said) {
    lastSaid = said;
    N.activity(`Said “${said}”`);
    const t = said.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
    const n = daysSaid(t);
    const done = (status) => view({ status, heard: said });
    if (/^(what|whats|what's|when|who|whose|where|which|how|is|are|was|were|does|do|did|has|have|had|can|could|tell|give|any|list|find|check)\b/.test(t)) return askNova(said);
    if (/auto ?delete|delete (my |the )?alerts after|keep alerts/.test(t)) {
      const days = /\b(off|stop|never|forever)\b/.test(t) ? 0 : [1, 3, 7, 14, 30].includes(n) ? n : -1;
      if (days < 0) return done("Say 1, 3, 7, 14 or 30 days, or “auto delete off”.");
      await post("/app/api/notifications/settings", { days });
      toast(days ? `Alerts delete themselves after ${days} day${days === 1 ? "" : "s"}` : "Alerts are kept until you delete them");
      return go("#inbox/alerts");
    }
    if (/\b(delete|clear|remove|wipe)\b.*\b(alerts?|notifications?)\b/.test(t) && !/\b(latest|last|newest|top|first)\b/.test(t)) {
      close && close();
      if (!(await N.confirm({ title: "Delete every alert?", text: "They go from every phone. This can't be undone.", ok: "Delete them all", danger: true }))) return;
      await post("/app/api/notifications/delete", { all: true });
      toast("Every alert deleted");
      location.hash = "#inbox/alerts";
      return N.show();
    }
    if (/\b(delete|remove)\b.*\b(latest|last|newest|top|first)\b/.test(t)) {
      const latest = ((await api("/app/api/notifications")).notifications || [])[0];
      if (!latest) return done("No alerts to delete.");
      close && close();
      if (!(await N.confirm({ title: `Delete the alert “${latest.title}”?`, ok: "Delete", danger: true }))) return;
      await post("/app/api/notifications/delete", { id: latest.id });
      toast("Alert deleted");
      location.hash = "#inbox/alerts";
      return N.show();
    }
    let m = t.match(/^(call|ring|phone)\b (.+)/);
    if (m) {
      const p = await findPerson(m[2]);
      if (!p || !p.phone) return done(p ? `${p.name} has no phone number.` : `Couldn't find “${m[2]}”.`);
      close && close();
      if (await N.confirm({ title: `Call ${p.name}?`, text: p.phone, ok: "Call" })) location.href = `tel:${p.phone.replace(/[^0-9+]/g, "")}`;
      return;
    }
    m = t.match(/^(email|e mail|mail)\b (.+)/);
    if (m) {
      const p = await findPerson(m[2]);
      if (!p || !p.email) return done(p ? `${p.name} has no email.` : `Couldn't find “${m[2]}”.`);
      close && close();
      location.href = `mailto:${encodeURIComponent(p.email)}`;
      return;
    }
    m = t.match(/\bmark (.+?) (as )?(done|finished|complete)\b/);
    if (m) {
      const p = await findPerson(m[1]);
      if (!p || !p.enquiry) return done(`Couldn't find an enquiry from “${m[1]}”.`);
      await post("/app/api/enquiries/status", { id: p.enquiry.id, status: "done" });
      toast(`${p.name}'s enquiry marked done`);
      return go("#inbox");
    }
    if (/\b(sign|log) ?out\b/.test(t)) {
      close && close();
      if (!(await N.confirm({ title: "Sign out everywhere?", text: "On this phone and every other place you're signed in.", ok: "Sign out", danger: true }))) return;
      await post("/auth/logout", {});
      return location.reload();
    }
    if (/^(refresh|reload|update)\b/.test(t)) { close && close(); return N.refresh(); }
    // "Take a note: …", "Note that …", "New note …": a shared note with the words in, opened
    m = said.match(/^\s*(?:(?:take|make|add|write|start)\s+(?:a\s+)?(?:new\s+)?|new\s+|a\s+)?note(?:\s+(?:that|down|saying))?\s*[,:.;\u2013-]?\s+(.+)$/i);
    if (m && m[1].trim()) return makeNote(m[1].trim());
    if (/^(take|make|new|add|write|start) (a )?(new )?note$/.test(t)) return go("#notes/new");
    // "Tell Agent …" / "Ask Nova Agent …": that, to Nova Agent
    m = said.match(/^\s*(?:tell|ask)\s+(?:nova\s+)?agent\b[,:]?\s*(.*)$/i);
    if (m) return m[1].trim() ? toAgent(m[1].trim()) : go("#agent");
    if (/^ask (nova ?bot)\b/.test(t) && N.has("bot")) return go("#bot");
    if (/\b(en|in)quir/.test(t) && !/^ask\b/.test(t)) return go(/\ball\b/.test(t) ? "#inbox/box/all" : "#inbox");
    if (!/^ask\b/.test(t)) for (const [re, to] of PLACES) if (re.test(t) && t.split(" ").length <= 5) return go(to);
    if (/^ask\b/.test(t)) return askNova(said.replace(/^\s*ask\s+(nova\s*(bot)?\s*)?[,:]?\s*/i, "") || said);
    // Anything else is something to do: a job for Nova Agent ("Plan my day", "Remind me to…", "Book Eric in…")
    return toAgent(said);
  }
  // A note with the words in, shared like every note, then opened
  async function makeNote(words) {
    const text = words.charAt(0).toUpperCase() + words.slice(1);
    view({ status: "Making the note…", heard: text, thinking: true });
    const id = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2), now = new Date().toISOString();
    const html = text.split(/\n{2,}/).map((p) => `<p>${esc(p)}</p>`).join("");
    const r = await api(`/notes-api/notes/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ title: text.split(/[.!?\n]/)[0].slice(0, 80) || "Untitled note", html, created: now, updated: now, pinned: false, named: false, gdocId: "", gdocUrl: "", gdocKeep: false, base: null }) });
    close && close();
    toast(`Noted: “${text.length > 60 ? `${text.slice(0, 60)}…` : text}”`);
    location.hash = `#notes/${encodeURIComponent((r && r.note && r.note.id) || id)}`;
  }
  // Something for Nova Agent to do: sent to it (as its chat sends it), its answer shown and said; when the studio's
  // computer is off, the words wait in Agent's box to send once it's on
  async function toAgent(words) {
    view({ status: "Sending it to Nova Agent…", heard: words, thinking: true });
    try {
      const r = await post("/actions/chat", { message: words }, { "X-Nova-Visualizer": "1" });
      if (r && r.ok === false) throw new Error(r.message || "Nova Agent couldn't do that.");
      if (!sheet) return;
      const reply = String((r && r.reply) || "").replace(/[*_#`>]/g, "").replace(/\n{3,}/g, "\n\n").trim();
      const did = r && r.actions && r.actions.length ? ` It did ${r.actions.length} thing${r.actions.length === 1 ? "" : "s"}: open Nova Agent to see them.` : "";
      view({ status: `Nova Agent says${did ? "" : ":"}${did}`, heard: words, answer: reply || "Done.", agent: true });
      speak(reply);
    } catch (err) {
      if (err.signIn) { close && close(); return N.show(); }
      if (!sheet) return;
      const off = err.status === 502 || err.status === 503 || (err.data && err.data.pcOffline);
      if (off && N.agentSay) { close && close(); toast("Nova Agent's computer is off: your words are in its box to send once it's on", true); return N.agentSay(words); }
      view({ status: off ? "Nova Agent's computer is off, so it couldn't take that. Try again once it's on." : `Nova Agent couldn't take that: ${err.message}`, heard: words, agent: true });
    }
  }
  async function askNova(question) {
    view({ status: "Thinking…", heard: question, thinking: true });
    try {
      const { answer } = await post("/app/api/ask", { question, history });
      history.push({ role: "user", content: question }, { role: "assistant", content: answer });
      history.splice(0, Math.max(0, history.length - 6));
      if (!sheet) return;
      view({ status: "Nova says", heard: question, answer });
      speak(answer);
    } catch (err) {
      if (err.signIn) { close && close(); return N.show(); }
      view({ status: err.message, heard: question });
    }
  }
  function speak(text) {
    if (!("speechSynthesis" in window) || !text) return;
    speechSynthesis.cancel();
    const w = new SpeechSynthesisUtterance(String(text).replace(/[*_#`]/g, ""));
    w.lang = "en-GB";
    const v = speechSynthesis.getVoices().find((x) => x.lang === "en-GB");
    if (v) w.voice = v;
    speechSynthesis.speak(w);
  }

  window.NovaPhoneVoice = { open, dictate, can };
})();
