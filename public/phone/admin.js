// Nova Phone: the admin places (Nova Desk's Portal → Admin). For admins; anyone else is told it's for admins.
//   #google               connect the studio's Google, one step at a time (what to open, what to copy, the key);
//                         connected: who as, each part on or off with how it last went and Sync now, Connect again
//                         for a missing permission, the Drive folder, the Money sheet and Google's own pages
//   #admin/referrals      Referrals: the appointments, who was referred, the codes, the spreadsheet
//   #admin/links          Links: every Nova address, checked now; admins edit the list
// The admin places sit together in one place, More → Admin (the user, 28 Oct 2026: "no button tunneling"), so
// #admin itself opens More there. Test stuff and Test booking were taken out of Nova Phone (the user, 28 Oct 2026:
// "get rid of tests"): their old addresses (#tests, #admin/test-booking) open More → Admin too.
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, row, list, field, empty, api, post, toast, confirm, form: sheetForm, busy } = N;
  const A = "/app/api/";
  const UK = "Europe/London";
  const forAdmins = (box) => (box.innerHTML = empty({ icon: "user", title: "This is for admins", text: "Ask an admin, or sign in as one." }));
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
  const ms = (v) => N.asDate(v)?.getTime() || 0;
  // "9:05 pm", not "21:05" (some engines say "PM" or put a narrow space before it)
  const ampm = (s) => s.replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase());
  const ukWhen = (v) => (ms(v) ? ampm(new Date(ms(v)).toLocaleString("en-GB", { timeZone: UK, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })) : "");
  function since(v) {
    const t = ms(v);
    if (!t) return "";
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} h ago` : ukWhen(v);
  }
  // Admins only: who's asking, alongside what they asked for (one wait, not two)
  async function asAdmin(box, ...asks) {
    const [me, ...rest] = await Promise.all([api("/auth/me"), ...asks.map((p) => p.catch((e) => e))]);
    if (me.staff?.role !== "admin") { forAdmins(box); return null; }
    for (const r of rest) if (r instanceof Error && r.signIn) throw r;
    return { me: me.staff, rest };
  }
  // A window opened on the tap itself (phones only allow that), its address filled in once it's known
  function openLater() {
    const w = window.open("about:blank", "_blank");
    return { go: (url) => { if (w && !w.closed) w.location.href = url; else location.href = url; }, close: () => w && w.close() };
  }
  const copyBtn = (value, label = "Copy") => `<button type="button" class="btn admin-copy-btn" data-copy="${esc(value)}" aria-label="Copy ${esc(value)}">${esc(label)}</button>`;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b || !b.closest(".admin-place")) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied ✓"; } catch (err) { b.textContent = "Select and copy"; }
    setTimeout(() => b.isConnected && (b.textContent = "Copy"), 1600);
  });
  // (a place's live box, to draw again in place: a step forward, a sync's progress)
  const live = { google: null };
  const onScreen = (id) => window.NovaPhone.hash().split("/")[0] === id;
  // A pause that waits while the app is hidden (no timers working in the background)
  const wait = (t) => new Promise((resolve) => { const go = () => (document.hidden ? document.addEventListener("visibilitychange", go, { once: true }) : setTimeout(resolve, t)); go(); });

  // ===================== Google =====================
  const SYNCABLE = { calendar: "calendar", replies: "replies", contacts: "contacts", sheets: "sheets", backups: "backups", inbox: "inbox", docs: "docs", files: "files" };
  const gs = { step: null, showSteps: false, syncing: new Set(), connecting: false };
  N.section({
    id: "google", name: "Google", tile: "portal",
    async draw(box, path, ui) {
      await N.css("admin.css");
      const r = await asAdmin(box, api(`${A}google`));
      if (!r) return;
      const [g] = r.rest;
      if (g instanceof Error) {
        if (g.status === 404) { box.innerHTML = empty({ icon: "globe", title: "Google isn't switched on yet", text: "Nova Bot needs its update." }); return; }
        throw g;
      }
      ui.back("#more/admin");
      ui.action({ icon: "refresh", label: "Check again", run: () => N.show() });
      live.google = { box, g };
      drawGoogle();
    },
  });
  function drawGoogle() {
    const { box, g } = live.google;
    const status = g.status || {};
    const steps = g.steps || [];
    // (the heading short, one line, as a heading's words are; the rest of what it says under it. the user (24 Oct 2026): "can shared/rules.js just be smartly integrated back into the base code for all of this")
    const [top, under] = g.sandbox ? ["Test copy", "Test copy of Nova Bot: Google is stood in for here."] : g.connected ? ["Connected ✓", `As ${g.account}`] : g.hasKey ? ["Key saved ✓", "One step left: Connect Google."] : ["Not set up yet", "It takes about 5 minutes, one step at a time."];
    let html = `<div class="card"><p class="kicker">Google</p><h2 class="card-title admin-big">${esc(top)}</h2><p class="admin-under">${esc(under)}</p>
      ${g.connected && g.needsReconnect ? `<p class="warn">Google stopped Nova Agent's connection, so nothing is syncing. Press Connect again (about a minute).</p><button type="button" class="btn main wide" data-g="connect">Connect again</button>` : ""}
      ${g.connected && (g.missing || []).length ? `<p class="warn small">Connect again to switch on: ${esc(g.missing.join(", "))}.</p>${g.needsReconnect ? "" : '<button type="button" class="btn wide" data-g="connect">Connect again</button>'}` : ""}
      ${g.connected ? `<div class="btns two"><button type="button" class="btn" data-g="steps">${gs.showSteps ? "Hide the setup steps" : "Show the setup steps"}</button><button type="button" class="btn quiet" data-g="disconnect">Disconnect</button></div>` : ""}</div>`;
    if ((!g.connected || gs.showSteps) && steps.length) {
      if (gs.step === null || gs.step >= steps.length) gs.step = g.hasKey ? steps.length - 1 : 0;
      const s = steps[gs.step];
      html += `<div class="card admin-step" role="group" aria-label="Setting up Google"><p class="kicker">Step ${gs.step + 1} of ${steps.length}</p><h3 class="card-title">${esc(s.title)}</h3><p>${esc(s.text)}</p>
        ${s.open ? `<a class="btn wide" href="${esc(s.open.href)}" target="_blank" rel="noopener">${esc(s.open.label)} ↗</a>` : ""}
        ${(s.copy || []).map((v) => `<div class="admin-copy"><code>${esc(v)}</code>${copyBtn(v)}</div>`).join("")}
        ${s.key ? (g.hasKey ? keySaved(g) : keyForm()) : ""}
        ${s.connect ? `${g.connected ? `<p>Connected as ${esc(g.account)} ✓</p>` : ""}${!g.hasKey && !s.key ? `<p class="warn small">First paste the key from Google (Client ID and Client secret) and press Save. Then Connect Google lights up.</p>${keyForm()}` : ""}<button type="button" class="btn main wide" data-g="connect"${g.hasKey ? "" : " disabled"}>${g.connected ? "Connect again" : "Connect Google"}</button>` : ""}
        <div class="btns two"><button type="button" class="btn" data-g="prev"${gs.step === 0 ? " disabled" : ""}>${icon("back")} Back</button>${gs.step < steps.length - 1 ? `<button type="button" class="btn main" data-g="next">Next ${icon("next")}</button>` : ""}</div></div>`;
    }
    if (g.connected) {
      // Calendar's Google account: the studio's, or one of its own (say, the engineer's)
      const c = g.calendarAccount || {};
      html += `<h3 class="h">Calendar account</h3><div class="card"><p>${esc(c.inUse ? `Bookings and Nova's Calendar go into ${c.inUse}'s Google Calendar.` : "Bookings go into the connected account's Google Calendar.")}</p>
        ${c.own ? `<div class="btns" role="group" aria-label="Which Google Calendar">${[["own", c.own], ["main", c.main || "Studio account"]].map(([use, label]) => `<button type="button" class="btn wide${c.use === use ? " main" : ""}" data-cal="${use}" aria-pressed="${c.use === use}">${c.use === use ? "✓ " : ""}${esc(label)}</button>`).join("")}</div>
          <p class="small muted">Switching moves the bookings still to come into that calendar. Emails to clients still go from ${esc(c.main || "the studio's account")}.</p>
          <div class="btns two"><button type="button" class="btn" data-g="calconnect">Use a different account</button><button type="button" class="btn quiet" data-g="calforget">Forget it</button></div>
          <button type="button" class="btn wide" data-g="calinvite">Send a sign-in link</button>`
        : `<p class="small muted">Want bookings in someone else's Google Calendar (say, the engineer's)? Connect that account here, or send them a sign-in link. Emails to clients still go from ${esc(c.main || "the studio's account")}.</p><button type="button" class="btn main wide" data-g="calconnect">Connect a Calendar account</button><button type="button" class="btn wide" data-g="calinvite">Send a sign-in link</button>`}
        ${gs.invite ? `<p class="small">Send this to them. It works for ${esc(gs.invite.hours)} hours and only signs in their Google Calendar:</p><div class="admin-copy"><code>${esc(gs.invite.url)}</code>${copyBtn(gs.invite.url)}</div>` : ""}</div>`;
      html += `<h3 class="h">What's kept in step</h3><div class="card admin-parts">${(g.parts || []).map((p) => {
        const st = status[SYNCABLE[p.id]] || (p.id === "bookings" || p.id === "calendarPlan" ? null : status[p.id]);
        const note = st && p.on ? (st.running ? "Syncing now…" : st.ok ? `${st.note || "Done"} · ${since(st.at)}` : `Last try ${since(st.at)}: ${st.note || "it didn't work"}`) : "";
        const key = SYNCABLE[p.id];
        return `<div class="admin-part"><label class="switch"><span>${esc(p.label)}</span><input type="checkbox" role="switch" data-part="${esc(p.id)}"${p.on ? " checked" : ""}${p.allowed ? "" : " disabled"}></label>
          <p class="small muted">${esc(p.allowed ? p.help || "" : `${p.help ? `${p.help} ` : ""}(Needs Connect again: Google hasn't given this permission.)`)}</p>
          ${note ? `<p class="small ${st.ok || st.running ? "admin-note" : "bad"}"${st.running ? ' aria-live="polite"' : ""}>${esc(note)}</p>` : ""}
          ${key && p.on && p.allowed ? `<button type="button" class="chip" data-sync="${esc(key)}"${gs.syncing.has(key) ? " disabled" : ""} aria-label="Sync ${esc(p.label)} now">${gs.syncing.has(key) ? "Working…" : `${icon("refresh")} Sync now`}</button>` : ""}</div>`;
      }).join("")}</div>
      <h3 class="h">Open in Google</h3><div class="btns">${g.folderUrl ? `<a class="btn wide" href="${esc(g.folderUrl)}" target="_blank" rel="noopener">The Nova Agent folder in Drive ↗</a>` : ""}<button type="button" class="btn wide" data-g="sheet">The Money sheet ↗</button>
        ${[["https://calendar.google.com/", "Google Calendar"], ["https://contacts.google.com/", "Google Contacts"], ["https://tasks.google.com/", "Google Tasks"], ["https://studio.youtube.com/", "YouTube Studio"]].map(([u, l]) => `<a class="btn wide" href="${u}" target="_blank" rel="noopener">${l} ↗</a>`).join("")}</div>
      <p class="muted small admin-hint">Google reviews (Business Profile) can come later: Google first has to approve the studio for its Business Profile API (search "Business Profile API access request", fill in Google's form with project nova-agent). Then Nova can show and answer reviews here.</p>`;
    }
    box.innerHTML = `<div class="admin-place page-in">${html}</div>`;
    wireGoogle(box, g);
  }
  const keySaved = (g) => `<p>Key saved ✓ (${esc(g.keyShort || "")}${g.keyFrom === "secrets" ? ", from Nova Bot's secrets" : ""})</p>${g.keyFrom === "app" ? '<button type="button" class="btn quiet wide" data-g="unkey">Remove the key</button>' : ""}`;
  const keyForm = () => `<form class="form admin-key" data-key novalidate autocomplete="off">${field({ label: "Client ID", name: "clientId", placeholder: "….apps.googleusercontent.com", attrs: 'spellcheck="false" autocapitalize="off" autocomplete="off"' })}${field({ label: "Client secret", name: "clientSecret", type: "password", placeholder: "GOCSPX-…", attrs: 'autocomplete="off"' })}<p class="form-said bad" data-err role="alert"></p><button class="btn main wide" type="submit">Save</button></form>`;
  function wireGoogle(box, g) {
    box.querySelectorAll("[data-part]").forEach((c) => c.addEventListener("change", async () => {
      const p = (g.parts || []).find((x) => x.id === c.dataset.part);
      try { await post(`${A}google/options`, { changes: { [c.dataset.part]: c.checked } }); toast(`${p?.label || "That"}: ${c.checked ? "on" : "off"}`); N.show(); } catch (err) { c.checked = !c.checked; toast(err.message, true); }
    }));
    box.querySelectorAll("[data-sync]").forEach((b) => b.addEventListener("click", () => syncNow(b.dataset.sync)));
    box.querySelectorAll("[data-cal]").forEach((b) => b.addEventListener("click", async () => {
      if (b.getAttribute("aria-pressed") === "true") return;
      try { const res = await busy(b, "Switching…", () => post(`${A}google/calendar-account`, { use: b.dataset.cal })); toast(res.message || "Switched."); N.show(); } catch (err) { toast(err.message, true); }
    }));
    const form = box.querySelector("[data-key]");
    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = form.elements, err = form.querySelector("[data-err]");
      const clientId = f.clientId.value.trim(), clientSecret = f.clientSecret.value.trim();
      if (!clientId) { err.textContent = "Paste the Client ID."; return f.clientId.focus(); }
      if (!clientSecret) { err.textContent = "Paste the Client secret."; return f.clientSecret.focus(); }
      err.textContent = "";
      try {
        const res = await busy(form.querySelector("[type=submit]"), "Saving…", () => post(`${A}google/key`, { clientId, clientSecret }));
        toast(res.message || "Saved ✓ Now press Connect Google.");
        gs.step = null;
        N.show();
      } catch (x) { err.textContent = x.message; }
    });
    box.querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", async () => {
      const what = b.dataset.g;
      try {
        if (what === "prev" || what === "next") { gs.step = Math.max(0, gs.step + (what === "next" ? 1 : -1)); drawGoogle(); return box.querySelector(".admin-step .card-title")?.scrollIntoView({ block: "nearest" }); }
        if (what === "steps") { gs.showSteps = !gs.showSteps; gs.step = null; return drawGoogle(); }
        if (what === "connect") return connect(b);
        if (what === "calconnect") return connect(b, true);
        if (what === "calinvite") {
          // A sign-in link for the calendar's owner (48 hours): the phone's share sheet, and shown here to copy too
          gs.invite = await busy(b, "Making the link…", () => post(`${A}google/calendar-account/invite`, {}));
          drawGoogle();
          if (navigator.share) navigator.share({ title: "Sign in to Nova's calendar", text: "Sign in with your Google account so Nova's bookings go into your Google Calendar:", url: gs.invite.url }).catch(() => {});
          else toast(`Sign-in link made: copy it below. It works for ${gs.invite.hours} hours.`);
          return;
        }
        if (what === "calforget") {
          const c = g.calendarAccount || {};
          if (!(await confirm({ title: `Forget ${c.own}?`, text: `Calendar goes back to ${c.main || "the studio's account"}, and the bookings still to come move there. Nothing in Google is deleted.`, ok: "Forget it", danger: true }))) return;
          const res = await post(`${A}google/calendar-account/forget`, {});
          toast(res.message || "Forgotten.");
        }
        if (what === "sheet") {
          const w = openLater();
          try { const res = await busy(b, "Bringing it up to date…", () => post(`${A}google/sheet`, {})); w.go(res.url); } catch (err) { w.close(); toast(err.message, true); }
          return;
        }
        if (what === "unkey") {
          if (!(await confirm({ title: "Remove the key?", text: "Google can't be connected again until a new key is pasted.", ok: "Remove it", danger: true }))) return;
          await post(`${A}google/key/remove`, {});
          toast("The key is removed.");
        }
        if (what === "disconnect") {
          if (!(await confirm({ title: "Disconnect Google?", text: "Nothing more is kept in step until it's connected again. Nothing in Google is deleted.", ok: "Disconnect", danger: true }))) return;
          await post(`${A}google/disconnect`, {});
          gs.step = null;
          toast("Google disconnected. Nothing in Google was deleted.");
        }
        N.show();
      } catch (err) { toast(err.message, true); }
    }));
  }
  // Connect Google: Google's page in its own window (it can't open inside Nova), with a one-time pass from Nova Bot
  // (10 minutes), so it works however the phone is signed in. Back here, the page looks again.
  // (calendar: the sign-in for Calendar's own account)
  async function connect(b, calendar = false) {
    const w = window.open("about:blank", "nova-google");
    let link;
    try { link = await busy(b, "Opening Google…", () => post(`${A}google/connect-link`, { popup: true, ...(calendar ? { for: "calendar" } : {}) })); } catch (err) { if (w) w.close(); return toast(err.message, true); }
    gs.connecting = true;
    if (w && !w.closed) { w.location.href = link.url; return; }
    // (the phone blocked the window: a button to press instead)
    toast("Your phone blocked the window. Use Open Google below.");
    b.insertAdjacentHTML("afterend", `<a class="btn main wide" href="${esc(link.url)}" target="_blank" rel="opener">Open Google ↗</a>`);
  }
  addEventListener("message", (ev) => {
    if (ev.origin !== location.origin || !ev.data || ev.data.type !== "nova-google") return;
    gs.connecting = false;
    gs.showSteps = false;
    toast(ev.data.ok ? "Google connected ✓" : "Google wasn't connected. Try again.", !ev.data.ok);
    if (onScreen("google")) N.show();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && gs.connecting && onScreen("google")) { gs.connecting = false; N.show(); }
  });
  // Sync now: Nova Bot starts it and answers straight away; this looks every few seconds until the part says how
  // it went (a minute at most; never while the app is hidden, and not once you've gone elsewhere)
  async function syncNow(key) {
    gs.syncing.add(key);
    drawGoogle();
    try {
      const res = await post(`${A}google/sync`, { part: key });
      if (res.started) {
        for (let i = 0; i < 20; i++) {
          await wait(3000);
          if (!onScreen("google")) break;
          const g = await api(`${A}google`);
          if (live.google) { live.google.g = g; if (live.google.box.isConnected) drawGoogle(); }
          const st = g.status && g.status[key];
          if (st && !st.running) { toast(st.ok ? `Done: ${st.note}` : st.note || "It didn't work", !st.ok); break; }
        }
      } else toast(res.note ? `Done: ${res.note}` : "Done");
    } catch (err) { toast(err.message, true); }
    gs.syncing.delete(key);
    if (onScreen("google")) N.show();
  }

  // ===================== The admin pages =====================
  // (More → Admin holds them all; an address with nothing of its own here opens it)
  const toMore = (box) => { box.innerHTML = N.skeleton(2); queueMicrotask(() => location.replace("#more/admin")); };
  N.section({
    id: "admin", name: "Admin", tile: "portal",
    async draw(box, [part], ui) {
      await N.css("admin.css");
      if (part === "referrals") return drawReferrals(box, ui);
      if (part === "links") return drawLinks(box, ui);
      toMore(box);
    },
  });
  // (Test stuff, taken out: its old address)
  N.section({ id: "tests", name: "More", tile: "portal", draw: toMore });

  // ---- Referrals (Studio admin): the appointments and their referrals, from the spreadsheet Nova Bot makes ----
  function parseCsv(text) {
    const rows = [];
    let rowNow = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
      if (c === '"') q = true;
      else if (c === ",") { rowNow.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; rowNow.push(cell); rows.push(rowNow); rowNow = []; cell = ""; }
      else cell += c;
    }
    if (cell || rowNow.length) { rowNow.push(cell); rows.push(rowNow); }
    const [headRow, ...body] = rows.filter((r) => r.length > 1);
    // (a value starting "=" was given a ' so spreadsheets don't run it: taken off again here)
    return (body || []).map((r) => Object.fromEntries((headRow || []).map((h, n) => [h, String(r[n] ?? "").replace(/^'(?=[=+\-@])/, "")])));
  }
  const ref = { show: "all", count: 30 };
  async function drawReferrals(box, ui) {
    ui.back("#more/admin");
    ui.title("Referrals");
    const r = await asAdmin(box, fetch("/admin/report.csv", { credentials: "same-origin" }).then(async (res) => {
      if (!res.ok || !/csv/.test(res.headers.get("content-type") || "")) throw Object.assign(new Error(`The spreadsheet didn't come (${res.status})`), { status: res.status });
      return res.text();
    }));
    if (!r) return;
    const [csv] = r.rest;
    if (csv instanceof Error) throw csv;
    const all = parseCsv(csv);
    const counted = all.filter((a) => a.Status !== "canceled");
    const totals = [[counted.length, "Appointments"], [counted.filter((a) => a["Referred?"] === "yes").length, "Say they were referred"], [counted.filter((a) => a["Referral code"]).length, "With a valid code"], [counted.filter((a) => a["Invalid code typed"] && !a["Referral code"]).length, "Invalid code typed"]];
    const codes = new Map();
    for (const a of counted) if (a["Referral code"]) { const c = codes.get(a["Referral code"]) || { who: a["Code belongs to"], n: 0 }; c.n++; codes.set(a["Referral code"], c); }
    const shown = ref.show === "referred" ? all.filter((a) => a["Referred?"] === "yes") : all;
    const when = (v) => { const d = N.asDate(v); return d ? ampm(d.toLocaleString("en-GB", { timeZone: UK, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })) : v; };
    const appt = (a) => {
      const refd = a["Referral code"] ? `Code ${a["Referral code"]}${a["Code belongs to"] ? ` (${a["Code belongs to"]})` : ""}` : a["Invalid code typed"] ? `Invalid code: ${a["Invalid code typed"]}` : "";
      const answer = a["Referred?"] === "yes" ? "Referred: yes" : a["Referred?"] === "no" ? "Referred: no" : "Referred: not answered";
      return row({ lead: undefined, icon: a.Status === "canceled" ? "trash" : "calendar", title: [a["First name"], a["Last name"]].filter(Boolean).join(" ") || a.Email || "Someone", text: [when(a["Appointment date"]), a.Session, a.Status === "canceled" ? "Cancelled" : "Booked"].filter(Boolean).join(" · "), html: `<span>${esc([answer, refd, a["Referred by (typed)"] ? `Referred by ${a["Referred by (typed)"]}` : "", a["Referral source"]].filter(Boolean).join(" · "))}</span>${a.Email ? `<span>${esc(a.Email)}</span>` : ""}` });
    };
    box.innerHTML = `<div class="admin-place page-in">
      <div class="sums admin-sums">${totals.map(([n, l]) => `<div class="sum"><b>${n}</b><span>${esc(l)}</span></div>`).join("")}</div>
      <p class="muted small admin-hint">Counts leave out cancelled appointments.</p>
      <div class="btns two"><button type="button" class="btn main" data-code>${icon("plus")} Add a code</button><a class="btn" href="/admin/report.csv" download>${icon("pdf")} Download CSV</a></div>
      <h3 class="h">Codes used · ${codes.size}</h3>${codes.size ? list([...codes].sort((a, b) => b[1].n - a[1].n).map(([c, x]) => row({ icon: "star", title: c, text: x.who || "", end: esc(plural(x.n, "booking")) }))) : empty({ icon: "star", title: "No codes used yet", text: "Codes show here once someone books with one." })}
      <h3 class="h">Appointments</h3>
      <div class="seg" role="tablist"><button type="button" role="tab" class="seg-a" data-show="all" aria-selected="${ref.show === "all"}">All · ${all.length}</button><button type="button" role="tab" class="seg-a" data-show="referred" aria-selected="${ref.show === "referred"}">Referred only · ${all.filter((a) => a["Referred?"] === "yes").length}</button></div>
      ${shown.length ? list(shown.slice(0, ref.count).map(appt)) : empty({ icon: "calendar", title: "No appointments yet", text: "They appear here as bookings come in." })}
      ${shown.length > ref.count ? `<button type="button" class="btn wide" data-more>Show ${Math.min(30, shown.length - ref.count)} more (${shown.length - ref.count} left)</button>` : ""}
    </div>`;
    box.querySelectorAll("[data-show]").forEach((b) => b.addEventListener("click", () => { ref.show = b.dataset.show; ref.count = 30; N.show(); }));
    box.querySelector("[data-more]")?.addEventListener("click", () => { ref.count += 30; N.show(); });
    box.querySelector("[data-code]").addEventListener("click", addCode);
  }
  // A form sent the way Nova Bot's admin page sends it; Nova Bot says how it went in the address it answers with
  async function adminForm(path, values) {
    let res;
    try { res = await fetch(path, { method: "POST", credentials: "same-origin", body: new URLSearchParams(values) }); } catch (e) { throw new Error("Couldn't reach Nova"); }
    if (res.status === 401 || res.status === 403) throw Object.assign(new Error("Sign in as an admin first"), { status: res.status });
    if (!res.ok) throw new Error(`That didn't work (error ${res.status})`);
    try { return new URL(res.url).searchParams.get("msg") || ""; } catch (e) { return ""; }
  }
  async function addCode() {
    const said = await sheetForm(`<h2 class="sheet-title">Add a referral code</h2><form class="form" data-f novalidate>
        ${field({ label: "Code", name: "code", placeholder: "e.g. JAMES10", hint: "3 to 32 letters, numbers or dashes.", attrs: 'maxlength="32" autocapitalize="characters" spellcheck="false" autocomplete="off"' })}
        ${field({ label: "Belongs to", name: "referrer", placeholder: "e.g. James Smith", attrs: 'maxlength="100" autocomplete="off"' })}
        ${field({ label: "Note (optional)", name: "note", attrs: 'maxlength="200" autocomplete="off"' })}
        <p class="form-said bad" data-err role="alert"></p><div class="btns"><button class="btn main wide" type="submit">Add code</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div></form>`,
      (el, done) => {
        const f = el.querySelector("[data-f]"), err = el.querySelector("[data-err]");
        el.querySelector("[data-no]").onclick = () => done(null);
        f.onsubmit = async (e) => {
          e.preventDefault();
          const x = f.elements, code = x.code.value.trim().toUpperCase();
          if (!/^[A-Z0-9-]{3,32}$/.test(code)) { err.textContent = "Codes need 3 to 32 letters, numbers or dashes."; return x.code.focus(); }
          if (!x.referrer.value.trim()) { err.textContent = "Add who the code belongs to."; return x.referrer.focus(); }
          err.textContent = "";
          try {
            const msg = await busy(f.querySelector("[type=submit]"), "Adding…", () => adminForm("/admin/codes", { code, referrer: x.referrer.value.trim(), note: x.note.value.trim() }));
            if (msg && !/^Added /.test(msg)) { err.textContent = msg; return; }
            done(msg || `Added ${code}.`);
          } catch (x2) { err.textContent = x2.message; }
        };
      });
    if (said) toast(`${said} Customers can use it when they book.`);
  }

  // ---- Links: every Nova address, what kind it is, and whether it answers right now; admins edit the list ----
  const KIND = { live: "Live", machine: "Used by the apps", testing: "Testing", local: "Studio computer", planned: "Not set up yet" };
  let linksData = null;
  async function drawLinks(box, ui) {
    ui.back("#more/admin");
    ui.title("Links");
    const r = await asAdmin(box, api(`${A}links`));
    if (!r) return;
    const [d] = r.rest;
    if (d instanceof Error) throw d;
    linksData = d;
    ui.action({ icon: "refresh", label: "Check every address again", run: () => N.show() });
    const groups = d.groups || [];
    const total = groups.reduce((n, g) => n + g.items.length, 0);
    const down = groups.reduce((n, g) => n + g.items.filter((i) => i.check?.state === "down").length, 0);
    const mark = (s) => (s === "up" ? "● " : s === "down" ? "✕ " : "○ ");
    box.innerHTML = `<div class="admin-place page-in">
      <div class="card"><p class="kicker">Checked ${esc(ukWhen(d.checkedAt) || "just now")}</p><h2 class="card-title admin-big">${total} addresses, ${down ? `<span class="bad">${down} not answering</span>` : "all answering"}</h2>
        <p class="muted small">Every Nova Agent address in one place: what's live, what the apps use behind the scenes, what's for testing, and what only works on the studio computer.</p></div>
      ${groups.map((g, gi) => `<h3 class="h">${esc(g.title)}</h3>${g.note ? `<p class="muted small admin-hint">${esc(g.note)}</p>` : ""}
        <ul class="list">${g.items.map((i, ii) => `<li class="admin-link" data-s="${esc(i.check?.state || "unchecked")}"><div class="admin-link-main"><b>${esc(i.name)}</b>${i.note ? `<span class="muted small">${esc(i.note)}</span>` : ""}
            ${/^https?:/.test(i.url) && i.kind !== "machine" ? `<a class="admin-url" href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.url)}</a>` : `<code class="admin-url">${esc(i.url)}</code>`}
            <span class="small"><span class="pill">${esc(KIND[i.kind] || i.kind)}</span> <span class="admin-state">${mark(i.check?.state)}${esc(i.check?.label || "")}</span></span></div>
            <button type="button" class="btn quiet admin-edit" data-edit="${gi}.${ii}" aria-label="Change ${esc(i.name)}">${icon("edit")}</button></li>`).join("")}</ul>
        <div class="btns two"><button type="button" class="btn" data-add="${gi}">${icon("plus")} Add a link</button><button type="button" class="btn quiet" data-group="${gi}">${icon("edit")} The group</button></div>`).join("")}
      ${!groups.length ? empty({ icon: "share", title: "The list is empty" }) : ""}
      <button type="button" class="btn wide" data-group="new">${icon("plus")} A new group</button>
      <p class="muted small admin-hint">The list is kept in the database, not in the code (the code is public). Saving keeps everything else in it (the features and What's changed) as it is.</p>
    </div>`;
    box.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => { const [gi, ii] = b.dataset.edit.split(".").map(Number); editLink(gi, ii); }));
    box.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => editLink(Number(b.dataset.add), -1)));
    box.querySelectorAll("[data-group]").forEach((b) => b.addEventListener("click", () => editGroup(b.dataset.group === "new" ? -1 : Number(b.dataset.group))));
  }
  // The whole list as Nova Bot keeps it (without the checks), changed by `change`, and saved
  async function saveLinks(change, words) {
    const raw = { groups: (linksData.groups || []).map((g) => ({ title: g.title, note: g.note || "", items: g.items.map((i) => ({ name: i.name, url: i.url, kind: i.kind, note: i.note || "" })) })), features: linksData.features || [], changelog: linksData.changelog || [] };
    change(raw);
    const msg = await adminForm("/admin/links", { json: JSON.stringify(raw) });
    if (msg && !/^Saved/.test(msg)) throw new Error(msg);
    toast(words || msg || "Saved");
    N.show();
  }
  const linkSheet = (title, inner, ok, onDelete, run) => sheetForm(`<h2 class="sheet-title">${esc(title)}</h2><form class="form" data-f novalidate>${inner}<p class="form-said bad" data-err role="alert"></p><div class="btns"><button class="btn main wide" type="submit">${esc(ok)}</button>${onDelete ? `<button type="button" class="btn danger wide" data-del>${icon("trash")} ${esc(onDelete)}</button>` : ""}<button type="button" class="btn quiet wide" data-no>Cancel</button></div></form>`,
    (el, done) => {
      const f = el.querySelector("[data-f]"), err = el.querySelector("[data-err]");
      el.querySelector("[data-no]").onclick = () => done(null);
      const go = async (btn, del) => { err.textContent = ""; try { await busy(btn, "Saving…", () => run(f.elements, del, (t, input) => { throw Object.assign(new Error(t), { input }); })); done(true); } catch (x) { err.textContent = x.message; x.input?.focus(); } };
      f.onsubmit = (e) => { e.preventDefault(); go(f.querySelector("[type=submit]"), false); };
      el.querySelector("[data-del]")?.addEventListener("click", (e) => go(e.currentTarget, true));
    });
  function editLink(gi, ii) {
    const g = linksData.groups[gi], it = ii >= 0 ? g.items[ii] : { name: "", url: "https://", kind: "live", note: "" };
    return linkSheet(ii >= 0 ? `Change “${it.name}”` : `A new link in ${g.title}`, `${field({ label: "What it is", name: "name", value: it.name, attrs: 'maxlength="120" autocomplete="off"' })}
      ${field({ label: "Address", name: "url", value: it.url, hint: "A web address (https://…), or a command (wrangler, npm, npx).", attrs: 'maxlength="600" inputmode="url" spellcheck="false" autocapitalize="off" autocomplete="off"' })}
      ${field({ label: "Kind", name: "kind", type: "select", value: it.kind, options: Object.entries(KIND) })}
      ${field({ label: "Note (optional)", name: "note", value: it.note, attrs: 'maxlength="300" autocomplete="off"' })}`, ii >= 0 ? "Save" : "Add it", ii >= 0 ? "Remove this link" : "", async (x, del, stop) => {
      if (del) return saveLinks((raw) => raw.groups[gi].items.splice(ii, 1), `Removed “${it.name}”.`);
      const name = x.name.value.trim(), url = x.url.value.trim();
      if (!name) stop("Say what it is.", x.name);
      if (!/^(https?:\/\/\S+|wrangler |npm |npx )/.test(url)) stop("A web address (https://…) or a wrangler, npm or npx command.", x.url);
      const item = { name, url, kind: x.kind.value, note: x.note.value.trim() };
      return saveLinks((raw) => (ii >= 0 ? (raw.groups[gi].items[ii] = item) : raw.groups[gi].items.push(item)), ii >= 0 ? "Saved" : `Added “${name}”.`);
    });
  }
  function editGroup(gi) {
    const g = gi >= 0 ? linksData.groups[gi] : { title: "", note: "", items: [] };
    return linkSheet(gi >= 0 ? `The group “${g.title}”` : "A new group", `${field({ label: "Title", name: "title", value: g.title, attrs: 'maxlength="80" autocomplete="off"' })}${field({ label: "Note (optional)", name: "note", value: g.note, attrs: 'maxlength="300" autocomplete="off"' })}`, gi >= 0 ? "Save" : "Add the group", gi >= 0 ? `Remove the group and its ${plural(g.items.length, "link")}` : "", async (x, del, stop) => {
      // (the button itself says the links go too: no second sheet over this one)
      if (del) return saveLinks((raw) => raw.groups.splice(gi, 1), `Removed “${g.title}” and its ${plural(g.items.length, "link")}.`);
      const title = x.title.value.trim();
      if (!title) stop("A title, please.", x.title);
      return saveLinks((raw) => (gi >= 0 ? Object.assign(raw.groups[gi], { title, note: x.note.value.trim() }) : raw.groups.push({ title, note: x.note.value.trim(), items: [] })), "Saved");
    });
  }
})();
