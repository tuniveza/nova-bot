// Nova Phone: Settings (Nova Desk's settings, Panels window and status line, and Portal's Options, made for the
// phone: agent-shell.md 47-80, portal.md G4, G8-G11). One screen, the page scrolls:
//   the status line (version and build, what's new for where you were, here since, last left, the date and time;
//   Lately and your visits a tap away), settings for the place you were in, the look (every theme of Nova Desk's,
//   Custom from one hue, colour from my planet, the Nova tiles' finish and icons (cosmo-glass.js), text size, animations, the starfield), sounds, music (on or off,
//   volume, the same music for a visit, a day, a week or always, its variation code), where Nova Phone opens, the
//   battery saver, voice commands, the places you've been, and Refresh everything, Install, Apps and links,
//   Auto-fix on this device (once on the Fixer's page), Reset.
//   #settings/status  Lately, your visits, what's new everywhere
//   #settings/links   Apps and links (Nova Desk's All links, with the live check, what's changed, what it can do)
//   #settings/install Install Nova Phone, or remove it from this phone
// Theme, sounds, music, text size, animations, starfield and battery saver are the same settings as Nova Desk's
// (nova-look, nova-sfx, nova-music, nova-options), so both apps agree on one device.
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, row, list, field, toggle, choices, empty, api, toast, confirm } = N;
  const read = (k) => { try { return localStorage.getItem(k); } catch (err) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch (err) {} };
  const json = (k, d) => { try { return JSON.parse(read(k)) ?? d; } catch (err) { return d; } };
  const UK = { timeZone: "Europe/London" };
  const time12 = (d) => d.toLocaleTimeString("en-GB", { ...UK, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap]m)$/i, (m, x) => " " + x.toLowerCase());
  const sameDay = (a, b) => a.toLocaleDateString("en-GB", UK) === b.toLocaleDateString("en-GB", UK);
  const when = (t) => { const d = new Date(t); return sameDay(d, new Date()) ? time12(d) : `${d.toLocaleDateString("en-GB", { ...UK, weekday: "short" })} ${time12(d)}`; };
  const opts = () => (window.NovaOptions ? window.NovaOptions.get() : { size: "normal", motion: true, stars: true, volume: 40, saver: "auto" });
  const setOpt = (o) => window.NovaOptions && window.NovaOptions.set(o);
  // The part of Nova Desk's "What's new" for each place (status-data.js names Nova Desk's panels)
  const PANEL = { agent: "chat", today: "portal", inbox: "portal", clients: "portal", outreach: "portal", you: "portal", crew: "portal", google: "portal", money: "portal", calendar: "calendar", notes: "notes", board: "board", console: "console", index: "index", quests: "quests", lossless: "lossless", visualizer: "visualizer", observatory: "observatory", help: "manual" };
  // Settings that belong to one place, for "For the place you were in"
  // (Settings in tabs, the user, 30 Oct 2026: "in settings can you tab categorize each section rather then it being an
  // endless scroll": the first card stays above them; the tab you were on is remembered)
  const SET_TABS = [["look", "Look"], ["chat", "Chat"], ["sound", "Sound"], ["phone", "Phone"], ["recent", "Recent"]];
  const OWN = { agent: ["#agent/rhythm", "Your rhythm", "When your day starts and ends, for Agent's plan"], money: ["#money/settings", "Invoice settings", "The studio's details, bank, numbering, reminders"], inbox: ["#inbox/saved", "Saved replies", "Answers you send often"], today: ["#inbox/saved", "Saved replies", "Answers you send often"] };
  const status = () => (window.NOVA_STATUS ? Promise.resolve(window.NOVA_STATUS) : N.script(N.asset("/shared/status-data.js")).then(() => window.NOVA_STATUS).catch(() => null));
  const amb = () => (window.NovaAmbient && window.NovaAmbient.seed ? window.NovaAmbient : null);
  const loadMusic = () => (amb() ? Promise.resolve(amb()) : N.script(N.asset("/phone/ambient.js")).then(amb));
  // Where you were before Settings (the newest place that isn't Settings or More)
  const before = () => N.history().find((h) => !/^(settings|more)(\/|$)/.test(h.to)) || null;
  const placeName = (h) => (h ? h.title || h.to : "");
  const sessions = () => (window.NovaPhoneShell ? window.NovaPhoneShell.sessions() : json("nova-phone-sessions", []));
  const hereSince = () => (window.NovaPhoneShell ? window.NovaPhoneShell.here() : (sessions().slice(-1)[0] || {}).on);
  const lastLeft = () => (window.NovaPhoneShell ? window.NovaPhoneShell.lastLeft() : (sessions().slice(-2)[0] || {}).off);

  // Auto-fix (Nova Desk's /shared/rules.js): every Nova Desk screen tidies what breaks the rules as it draws. On for
  // everyone; turned off on this device only (to see what it fixes). It lived on the Fixer's page; the Fixer was
  // taken out of Nova Phone (the user, 28 Oct 2026), so its switch is here.
  const autoFixOn = () => read("nova-rules") !== "off";
  const autoFixWords = () => (autoFixOn() ? "On: every Nova Desk screen in this browser tidies what would be cut off or wrap as it draws." : "Off on this device only. Nova Desk screens open here show things as they are.");
  function setAutoFix(on) {
    try { if (window.NovaRules) window.NovaRules.set(on); } catch (err) {}
    try { if (on) localStorage.removeItem("nova-rules"); else localStorage.setItem("nova-rules", "off"); } catch (err) {}
  }

  let clock = 0;
  N.section({
    id: "settings",
    name: "Settings",
    async draw(box, [part], ui) {
      await N.css("settings.css");
      clearInterval(clock);
      if (part === "status") return drawStatus(box, ui);
      if (part === "links") return drawLinks(box, ui);
      if (part === "install") return drawInstall(box, ui);
      ui.back("#more");
      const [data, themes] = await Promise.all([status(), N.look ? N.look.list().catch(() => N.look.base) : Promise.resolve([])]);
      const o = opts(), look = N.look ? N.look.get() : { theme: "novacane", planet: false };
      const was = before(), news = data && was ? (data.panels[PANEL[was.to.split("/")[0]] || "chat"] || []).slice(0, 2) : [];
      const own = was && OWN[was.to.split("/")[0]];
      const left = lastLeft();
      const sfxOn = read("nova-sfx") !== "off", extraOn = read("nova-sfx-extra") === "on";
      const musicOn = read("nova-music") === "on";
      const keepMode = (() => { if (read("nova-music-seed")) return "always"; const r = json("nova-music-keep", null); return r && ["day", "week"].includes(r.mode) ? r.mode : "visit"; })();
      // (a microphone is enough: voice.js records without MediaRecorder too, the user, 30 Oct 2026)
      const canVoice = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
      const recent = N.history().filter((h) => !/^(settings|more)(\/|$)/.test(h.to)).slice(0, 8);
      const saverNow = document.documentElement.classList.contains("nova-saver");
      const tabOn = (() => { const t = read("nova-phone/settings-tab"); return SET_TABS.some(([k]) => k === t) && (t !== "recent" || recent.length) ? t : "look"; })();
      box.innerHTML = `
        <div class="card settings-status" data-s-status>
          <p class="settings-line">${data ? `<span>${icon("star")}v${esc(data.version)} · build ${esc(data.build)}</span>` : ""}<span>${icon("out")}Here since ${esc(time12(new Date(hereSince() || Date.now())))}</span>${left ? `<span>${icon("moon")}Last left ${esc(when(left))}</span>` : ""}<span data-s-clock>${icon("clock")}${esc(clockText())}</span><a class="settings-more-link" href="#settings/status">Lately and your visits ›</a></p>
          ${news.length ? `<p class="settings-news"><b>What's new${was ? ` in ${esc(placeName(was))}` : ""}:</b> ${news.map(esc).join(" · ")}</p>` : ""}
          ${scanText(data)}
        </div>
        ${was && own ? `<h3 class="h">For ${esc(placeName(was))}</h3>${list([row({ href: own[0], lead: icon("cog"), title: own[1], text: own[2] })])}` : ""}

        <div class="seg settings-tabs" role="tablist" aria-label="Settings">${SET_TABS.filter(([k]) => k !== "recent" || recent.length).map(([k, l]) => `<button type="button" class="seg-a" role="tab" data-tab-go="${k}" aria-selected="${k === tabOn}">${l}</button>`).join("")}</div>
        <section class="settings-tab" data-tab="look" aria-label="Look"${tabOn === "look" ? "" : " hidden"}>
        <div class="card settings-look">
          <p class="small muted">One theme for Nova Phone and Nova Desk on this phone.</p>
          <div class="settings-orbs" role="radiogroup" aria-label="Theme">${themes.filter((t) => t.id !== "custom").map((t) => orb(t, look)).join("")}</div>
          ${themes.some((t) => t.id === "custom") ? `<div class="settings-custom">${orb(themes.find((t) => t.id === "custom"), look)}<div class="settings-sliders">
            <label class="settings-slider"><span>Hue</span><input type="range" min="0" max="359" step="1" name="hue" data-sfx="none" aria-label="Custom theme: hue"></label>
            <label class="settings-slider"><span>Vividness</span><input type="range" min="0" max="100" step="1" name="vivid" data-sfx="none" aria-label="Custom theme: vividness"></label></div></div>` : ""}
          ${toggle({ label: "Colour from my planet", name: "planet", checked: look.planet })}
          <p class="small muted settings-hint">Colours everything from your planet, on Nova Phone and Nova Desk.</p>
          ${glassPicker()}
        </div>
        ${choices({ label: "Text size", name: "size", value: o.size === "large" ? "large" : "normal", options: [["normal", "Normal"], ["large", "Large"]] })}
        <div class="btns settings-switches">${toggle({ label: "Animations", name: "motion", checked: o.motion !== false })}${toggle({ label: "Starfield", name: "stars", checked: o.stars !== false })}</div>

        </section>
        <section class="settings-tab" data-tab="chat" aria-label="Chat"${tabOn === "chat" ? "" : " hidden"}>
        <h3 class="h">Agent chat</h3>
        <div class="card settings-chat">
          ${choices({ label: "Show replies", name: "chatview", value: read("nova-phone/chat-pages") === "all" ? "all" : "pages", options: [["all", "All"], ["pages", "One at a time"]] })}
          ${choices({ label: "Long replies", name: "chatfold", value: read("nova-phone/chat-compact") === "1" ? "folded" : "full", options: [["full", "In full"], ["folded", "Folded"]] })}
          <p class="small muted settings-hint">One at a time: scroll up or down to go from reply to reply. Folded: each reply shows two lines, and Show opens the rest.</p>
        </div>

        ${canVoice ? `<h3 class="h">Voice</h3><button type="button" class="btn wide" data-s="voice">${icon("mic")} Say what to do</button>` : ""}

        </section>
        <section class="settings-tab" data-tab="sound" aria-label="Sound"${tabOn === "sound" ? "" : " hidden"}>
        <div class="btns settings-switches">
          ${toggle({ label: "Sound effects", name: "sfx", checked: sfxOn })}
          ${toggle({ label: "Quiet extras", name: "extra", checked: extraOn })}
        </div>
        <p class="small muted settings-hint">Calm tones when something's saved, sent, deleted or goes wrong, each place in its own colour. The extras: a sheet opening and closing, a switch.</p>

        <h3 class="h">Music</h3>
        <div class="card settings-music">
          ${toggle({ label: "Background music", name: "music", checked: musicOn })}
          <label class="settings-slider settings-volume"><span>Volume <output data-s-vol>${Number(o.volume ?? 40)}</output></span><input type="range" min="0" max="100" step="1" name="volume" value="${Number(o.volume ?? 40)}" data-sfx="none" aria-label="Music volume"></label>
          ${toggle({ label: "Long notes", name: "musiclong", checked: read("nova-music-long") === "on" })}
          ${toggle({ label: "Crystal chimes", name: "musiccrystal", checked: read("nova-music-crystal") === "on" })}
          ${choices({ label: "The same music for each", name: "keep", value: keepMode, options: [["visit", "Visit"], ["day", "Day"], ["week", "Week"], ["always", "Always"]] })}
          <div class="settings-seed"><span class="small muted">This variation</span><b data-s-seed>—</b><span class="small muted" data-s-piece></span></div>
          <div class="btns two"><button type="button" class="btn" data-s="newseed">✦ New variation</button></div>
          <form class="settings-code" data-s-code>${field({ label: "Play a variation again", name: "code", placeholder: "e.g. K7M2QX", attrs: 'autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12"' })}<button type="submit" class="btn wide">${icon("play")} Play it</button></form>
          <p class="small muted" data-s-music-note></p>
          <p class="small muted">Voices: VocalSet by J. Wilkins, P. Seetharaman, A. Wahl and B. Pardo, CC BY 4.0, re-pitched and joined.</p>
        </div>
        ${list([row({ href: "#music", lead: icon("music"), title: "Today in music", text: "The Top 10, genres, budget gear, the song of the day, a quote" })])}

        </section>
        <section class="settings-tab" data-tab="phone" aria-label="Phone"${tabOn === "phone" ? "" : " hidden"}>
        <h3 class="h">Opening</h3>
        ${choices({ label: "Nova Phone opens on", name: "start", value: N.options().start, options: [["last", "Where I left off"], ["today", "Today"]] })}

        <h3 class="h">Battery</h3>
        ${choices({ label: "Battery saver", name: "saver", value: o.saver || "auto", options: [["auto", "Auto"], ["on", "On"], ["off", "Off"]] })}
        <p class="small muted settings-hint" data-s-saver>${saverNow ? "On now" : "Off now"}: the starfield rests and the tiles' numbers are checked every 15 minutes instead of 5. Auto: on when the battery is low, data saver is on or the phone asks for less motion.</p>

        <h3 class="h">Nova Phone</h3>
        <button type="button" class="btn main wide" data-s="refresh">${icon("refresh")} Refresh everything</button>
        ${list([
          // (the name short enough for one line; "Nova Phone" moves into what it's for. the user (24 Oct 2026): "can shared/rules.js just be smartly integrated back into the base code for all of this")
          row({ href: "#settings/install", lead: icon("download"), title: "Install or remove", text: "Nova Phone on your Home Screen, full screen, with notifications" }),
          row({ href: "#settings/links", lead: icon("link"), title: "Apps and links", text: "Every place, every address and its check, what's changed" }),
        ])}
        ${toggle({ label: "Auto-fix on this device", name: "autofix", checked: autoFixOn() })}
        <p class="small muted settings-hint" data-s-autofix>${autoFixWords()}</p>
        <button type="button" class="btn quiet wide" data-s="reset">Reset these settings</button>
        </section>
        <section class="settings-tab" data-tab="recent" aria-label="Recent"${tabOn === "recent" ? "" : " hidden"}>
        ${recent.length ? `<h3 class="h">Recent places</h3>${list(recent.map((h) => row({ href: `#${h.to}`, lead: h.tile && window.NovaTile ? window.NovaTile(h.tile) : icon("clock"), title: h.title || h.to, end: esc(when(h.t)) })))}` : ""}

        </section>
`;
      for (const b of box.querySelectorAll("[data-orb]")) paintOrb(b.querySelector(".settings-orb-dot"), themes.find((t) => t.id === b.dataset.orb)?.palette);
      fillPreviews(box);
      wire(box);
      // (the clock, once a minute, only while Settings is on screen)
      clock = setInterval(() => {
        const c = box.querySelector("[data-s-clock]");
        if (!c || !c.isConnected) return clearInterval(clock);
        if (!document.hidden) c.innerHTML = `${icon("clock")}${esc(clockText())}`;
      }, 30000);
      if (canVoice) N.script("voice.js").catch(() => {});
    },
  });
  // (the code scan in the first card, the user, 30 Oct 2026: "put a updated scan of lines of code, project files into
  // the first card in settings as text": made by scripts/build-status.mjs with the build number)
  const scanText = (data) => {
    const repos = data && data.scan && data.scan.repos;
    if (!repos) return "";
    // (one short line, the user, 30 Oct 2026: "why is the scanning card with build numbers on the settings section
    // gigantic; i want as much on one screen as possible in the settings")
    const n = (x) => Number(x).toLocaleString("en-GB"), all = Object.values(repos);
    const sum = (k) => all.reduce((t, r) => t + r[k], 0);
    const each = Object.entries(repos).map(([name, r]) => `${esc(name.replace(/^Nova /, ""))} ${n(r.lines)}`).join(" · ");
    const when = new Date(`${data.scan.date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    return `<p class="settings-scan">${icon("book")}<span><b>${n(sum("lines"))}</b> lines of code (${each}) · ${n(sum("codeFiles"))} code files of ${n(sum("files"))} · scanned ${esc(when)}</span></p>`;
  };
  const clockText = () => `${new Date().toLocaleDateString("en-GB", { ...UK, weekday: "short", day: "numeric", month: "short" })} · ${time12(new Date())}`;
  addEventListener("hashchange", () => { if (!location.hash.startsWith("#settings")) clearInterval(clock); });

  // ---- The theme picker: round orbs in each theme's colours, its name under it ----
  const orb = (t, look) => `<button type="button" class="settings-orb" role="radio" data-orb="${esc(t.id)}" aria-checked="${t.id === (look.theme || "")}" aria-label="${esc(t.name)}${t.tag ? `: ${esc(t.tag)}` : ""}"><span class="settings-orb-dot" aria-hidden="true"></span><span class="settings-orb-name">${esc(t.name)}</span></button>`;
  function paintOrb(el, p) {
    if (!el || !p) return;
    el.style.setProperty("--oa", p.accent); el.style.setProperty("--ob", p.hi); el.style.setProperty("--oc", p.accent3); el.style.setProperty("--od", p.void);
  }
  // ---- The Nova tiles' finish (cosmo-glass.js): the user's named glass + texture pairs, a little tile of each over the
  // theme's night sky, its name under it; one tap ----
  // (the tiles' shade, darker faces with the same cosmic light: the user, 2 Nov 2026, "a darker color choices but still
  // with that bright and cosmological and cosmo-glass look"; look.js puts it on the page before the first frame)
  const SHADES = [["", "Bright", "As they've always been"], ["deep", "Deep", "Darker, everywhere"], ["midnight", "Midnight", "Deep space"], ["void", "Void", "The darkest"]];
  const comboBtn = (now) => (c) => `<button type="button" class="settings-glass-pick" role="radio" data-combo="${esc(c.id)}" aria-checked="${c.id === now}" aria-label="${esc(c.name)}: ${esc(c.tag)}"><span class="settings-glass-sw settings-combo-sw" data-c="${esc(c.id)}" aria-hidden="true"></span><span class="settings-glass-name">${esc(c.name)}</span></button>`;
  const glassPicker = () => {
    const G = window.NovaCosmoGlass;
    if (!G || !G.combos) return "";
    const now = G.getCombo();
    return `<div class="settings-glass-box"><p class="settings-glass-title">Nova tiles</p>
      <div class="settings-glass" role="radiogroup" aria-label="Nova tiles">${G.combos().filter((c) => !c.legacy).map(comboBtn(now)).join("")}</div>
      ${G.combos().some((c) => c.legacy) ? `<p class="settings-glass-title settings-icon-sub">Legacy</p><div class="settings-glass" role="radiogroup" aria-label="Nova tiles: legacy">${G.combos().filter((c) => c.legacy).map(comboBtn(now)).join("")}</div>` : ""}
      <p class="settings-glass-title settings-icon-sub">Shade</p>
      <div class="settings-glass" role="radiogroup" aria-label="Nova tiles: shade">${SHADES.map(([id, nm, tag]) => `<button type="button" class="settings-glass-pick" role="radio" data-shade="${id}" aria-checked="${id === (document.documentElement.dataset.tileShade || "")}" aria-label="${esc(nm)}: ${esc(tag)}"><span class="settings-glass-sw settings-shade-sw" data-sh="${id || "bright"}" aria-hidden="true"></span><span class="settings-glass-name">${esc(nm)}</span></button>`).join("")}</div>
      <p class="small muted">The glass and finish of the Nova tiles, on this phone. Nebula is the original. Shade darkens the whole of Nova Phone, the tiles, the panels and the backdrop, to deep space (Midnight unless you choose another); the bright colours, the lit edges and the drawings stay bright.</p></div>
      ${G.icons ? iconPicker(G) : ""}`;
  };
  // ---- The tiles' icons (cosmo-glass.js): which drawings, and optional changes to their colouring, light and form ----
  // (each choice shows a small preview of what it will likely look like: a mini Portal tile in that set, or in the
  // current set with that colouring, light or form; options a set doesn't take are hidden: the user, 28 Oct 2026, "style
  // the colouring and Icons, light in the settings so I know what it will likely look like, also hide if a theme
  // doesn't support it")
  const preview = (set, attrs = "") => `<span class="pico cg-pv" data-p="portal" data-pv-set="${esc(set)}"${attrs} aria-hidden="true"><svg viewBox="0 0 48 48"></svg></span>`;
  const iconPicker = (G) => {
    const now = G.getIcons(), o = G.iconOpts(), opts = G.iconOptions(), takes = G.iconTakes(now);
    const look = (over) => { const v = { pal: o.pal, light: o.light, form: o.form, ...over }; return ` data-pal="${v.pal}" data-light="${v.light}" data-form="${v.form}"`; };
    const row = (label, key, list, cur) => `<div class="settings-icon-row" data-irow="${key}"${takes[key] ? "" : " hidden"}><p class="settings-glass-title settings-icon-sub">${esc(label)}</p><div class="settings-icon-opts" role="radiogroup" aria-label="Icons: ${esc(label)}">${list.map((nm, i) => `<button type="button" class="settings-icon-opt" role="radio" data-iopt="${key}" data-i="${i}" aria-checked="${i === cur}">${preview(now, look({ [key]: i }))}<span>${esc(nm)}</span></button>`).join("")}</div></div>`;
    return `<div class="settings-glass-box" data-icons-box><p class="settings-glass-title">Icons</p>
      <div class="settings-glass" role="radiogroup" aria-label="Icons">${G.icons().map((i) => `<button type="button" class="settings-glass-pick settings-icons-pick" role="radio" data-iconset="${esc(i.id)}" aria-checked="${i.id === now}" aria-label="${esc(i.name)}: ${esc(i.tag)}">${preview(i.id, look({}))}<span class="settings-glass-name">${esc(i.name)}</span></button>`).join("")}</div>
      ${row("Colouring", "pal", opts.pal, o.pal)}${row("Light", "light", opts.light, o.light)}${row("Form", "form", opts.form, o.form)}
      <p class="small muted">The drawings on the Nova tiles. Original is how they've always been; "As the finish" keeps the finish's own colours and light.</p></div>`;
  };
  // Draws the previews once each set's drawings are here (fetched for Settings only, not switched to)
  function fillPreviews(box) {
    const G = window.NovaCosmoGlass;
    if (!G || !G.loadIcons) return;
    for (const pv of box.querySelectorAll(".cg-pv")) {
      const set = pv.dataset.pvSet;
      G.loadIcons(set).then(() => { const svg = pv.querySelector("svg"); if (svg) svg.innerHTML = G.drawingOf(set, "portal"); });
    }
  }
  // After a new set is chosen: the option previews show that set, and options it doesn't take hide
  function refreshIconRows(box, set) {
    const G = window.NovaCosmoGlass, takes = G.iconTakes(set);
    for (const pv of box.querySelectorAll(".settings-icon-opt .cg-pv")) pv.dataset.pvSet = set;
    for (const r of box.querySelectorAll("[data-irow]")) r.hidden = !takes[r.dataset.irow];
    fillPreviews(box);
  }
  function markOrbs(box) {
    const { theme } = N.look.get();
    for (const b of box.querySelectorAll("[data-orb]")) b.setAttribute("aria-checked", String(b.dataset.orb === theme));
  }

  // ---- Every control on the screen ----
  function wire(box) {
    const look = N.look;
    box.addEventListener("click", async (e) => {
      const tg = e.target.closest("[data-tab-go]");
      if (tg) {
        for (const b of box.querySelectorAll("[data-tab-go]")) b.setAttribute("aria-selected", String(b === tg));
        for (const sec of box.querySelectorAll(".settings-tab")) sec.hidden = sec.dataset.tab !== tg.dataset.tabGo;
        write("nova-phone/settings-tab", tg.dataset.tabGo);
        return;
      }
      const o = e.target.closest("[data-orb]");
      if (o && look) {
        look.set(o.dataset.orb);
        markOrbs(box);
        N.sound("theme");
        N.activity(`Theme: ${look.name(o.dataset.orb)}`);
        return;
      }
      const c = e.target.closest("[data-combo]");
      if (c && window.NovaCosmoGlass && window.NovaCosmoGlass.setCombo) {
        const id = window.NovaCosmoGlass.setCombo(c.dataset.combo);
        for (const p of box.querySelectorAll("[data-combo]")) p.setAttribute("aria-checked", String(p.dataset.combo === id));
        N.sound("theme");
        N.activity(`Nova tiles: ${window.NovaCosmoGlass.comboName(id)}`);
        return;
      }
      const sh = e.target.closest("[data-shade]");
      if (sh) {
        const id = sh.dataset.shade, root = document.documentElement;
        if (id) root.dataset.tileShade = id; else delete root.dataset.tileShade;
        // (Bright kept as a choice too: with nothing kept, Midnight)
        try { localStorage.setItem("nova-tile-shade", id || "bright"); } catch (err) {}
        for (const p of box.querySelectorAll("[data-shade]")) p.setAttribute("aria-checked", String(p.dataset.shade === id));
        N.sound("theme");
        N.activity(`Nova tiles shade: ${(SHADES.find(([x]) => x === id) || SHADES[0])[1]}`);
        return;
      }
      const ic = e.target.closest("[data-iconset]");
      if (ic && window.NovaCosmoGlass && window.NovaCosmoGlass.setIcons) {
        const id = window.NovaCosmoGlass.setIcons(ic.dataset.iconset);
        for (const p of box.querySelectorAll("[data-iconset]")) p.setAttribute("aria-checked", String(p.dataset.iconset === id));
        refreshIconRows(box, id);
        N.sound("theme");
        N.activity(`Icons: ${window.NovaCosmoGlass.iconName(id)}`);
        return;
      }
      const io = e.target.closest("[data-iopt]");
      if (io && window.NovaCosmoGlass && window.NovaCosmoGlass.setIconOpts) {
        const key = io.dataset.iopt, i = Number(io.dataset.i);
        const o = window.NovaCosmoGlass.setIconOpts({ [key]: i });
        for (const p of box.querySelectorAll(`[data-iopt="${key}"]`)) p.setAttribute("aria-checked", String(Number(p.dataset.i) === o[key]));
        // (every other preview now shows this choice too)
        for (const pv of box.querySelectorAll(".cg-pv")) if (!pv.closest(`[data-iopt="${key}"]`)) pv.dataset[key] = String(o[key]);
        N.sound("theme");
        return;
      }
      const b = e.target.closest("[data-s]");
      if (!b) return;
      const what = b.dataset.s;
      if (what === "refresh") return N.busy(b, "Refreshing…", () => N.refresh());
      if (what === "voice") return N.voice();
      if (what === "newseed") { const a = await loadMusic(); if (a) { a.newSeed(); showMusic(box); toast(`A new variation: ${a.seed()}`); } return; }
      if (what === "reset") {
        if (!(await confirm({ title: "Reset these settings?", text: "Text size, animations, starfield, battery saver, sounds, music volume and where Nova Phone opens go back to how they started. Your theme stays.", ok: "Reset" }))) return;
        setOpt({ size: "normal", motion: true, stars: true, saver: "auto", volume: 40 });
        write("nova-sfx", "on"); write("nova-sfx-extra", "off");
        if (window.NovaPhoneSound) window.dispatchEvent(new CustomEvent("novasfxchange", { detail: { on: true } }));
        amb() && amb().setVolume(0.4);
        N.setOption("start", "last");
        toast("Settings reset");
        return N.show();
      }
    });
    box.addEventListener("change", async (e) => {
      const t = e.target;
      const n = t.name;
      if (n === "planet" && look) { look.setPlanet(t.checked); N.activity(t.checked ? "Planet colours" : "Planet colours off"); return; }
      if (n === "size") return setOpt({ size: t.value });
      if (n === "motion") return setOpt({ motion: t.checked });
      if (n === "stars") return setOpt({ stars: t.checked });
      if (n === "saver") { setOpt({ saver: t.value }); const on = window.NovaPhoneShell ? window.NovaPhoneShell.saver() : false; const s = box.querySelector("[data-s-saver]"); if (s) s.firstChild.textContent = on ? "On now" : "Off now"; return; }
      if (n === "autofix") {
        setAutoFix(t.checked);
        const w = box.querySelector("[data-s-autofix]");
        if (w) w.textContent = autoFixWords();
        return toast(t.checked ? "Auto-fix is on on this device" : "Auto-fix is off on this device");
      }
      if (n === "chatview") { write("nova-phone/chat-pages", t.value === "all" ? "all" : "pages"); return toast(t.value === "all" ? "Agent chat shows every reply" : "Agent chat shows one reply at a time"); }
      if (n === "chatfold") { write("nova-phone/chat-compact", t.value === "folded" ? "1" : ""); return toast(t.value === "folded" ? "Long replies fold to two lines" : "Long replies show in full"); }
      if (n === "start") { N.setOption("start", t.value); return toast(t.value === "last" ? "Nova Phone opens where you left off" : "Nova Phone opens on Today"); }
      if (n === "sfx") {
        const s = window.NovaPhoneSound || (t.checked ? await N.script("sound.js").then(() => window.NovaPhoneSound).catch(() => null) : null);
        if (s) s.setEnabled(t.checked); else { write("nova-sfx", t.checked ? "on" : "off"); window.dispatchEvent(new CustomEvent("novasfxchange", { detail: { on: t.checked } })); }
        return;
      }
      if (n === "extra") {
        const s = window.NovaPhoneSound || (await N.script("sound.js").then(() => window.NovaPhoneSound).catch(() => null));
        if (s) s.setExtra(t.checked); else write("nova-sfx-extra", t.checked ? "on" : "off");
        if (t.checked && read("nova-sfx") === "off") toast("Quiet extras play once Sound effects are on too");
        return;
      }
      if (n === "music") {
        const note = box.querySelector("[data-s-music-note]");
        if (!t.checked) { write("nova-music", "off"); if (amb()) amb().stop(); showMusic(box); return; }
        write("nova-music", "on");
        if (note) note.textContent = "Starting…";
        const a = await loadMusic().catch(() => null);
        if (!a) { if (note) note.textContent = "The music didn't load. Check the connection and try again."; return; }
        a.setVolume((opts().volume ?? 40) / 100);
        await a.start();
        showMusic(box);
        return;
      }
      // (long notes and crystal chimes: heard from the next bar; kept on this phone for when the music starts)
      if (n === "musiclong" || n === "musiccrystal") {
        const a = amb(), on = t.checked;
        if (a) (n === "musiclong" ? a.setLongNotes(on) : a.setCrystals(on));
        else write(n === "musiclong" ? "nova-music-long" : "nova-music-crystal", on ? "on" : "off");
        return;
      }
      if (n === "keep") { const a = await loadMusic().catch(() => null); if (a) { a.keepFor(t.value); showMusic(box); } return; }
    });
    // Sliders as they move: the Custom colour (chooses Custom) and the music's volume
    let frame = 0;
    box.addEventListener("input", (e) => {
      const t = e.target;
      if (t.name === "volume") {
        box.querySelector("[data-s-vol]").textContent = t.value;
        setOpt({ volume: Number(t.value) });
        if (amb()) amb().setVolume(Number(t.value) / 100);
        return;
      }
      if ((t.name === "hue" || t.name === "vivid") && look && !frame) {
        frame = requestAnimationFrame(async () => {
          frame = 0;
          const c = await look.setCustom({ hue: box.querySelector('[name="hue"]').value, vivid: box.querySelector('[name="vivid"]').value });
          if (look.get().theme !== "custom") look.set("custom");
          paintCustom(box, c);
          markOrbs(box);
        });
      }
    });
    box.querySelector("[data-s-code]").addEventListener("submit", async (e) => {
      e.preventDefault();
      const code = e.target.elements.code.value.trim();
      if (!code) return;
      const a = await loadMusic().catch(() => null);
      if (!a) return toast("The music didn't load", true);
      const s = a.setSeed(code);
      e.target.elements.code.value = "";
      e.target.classList.remove("dirty");
      if (read("nova-music") !== "on") { await a.start(); }
      showMusic(box);
      toast(`Playing variation ${s}`);
    });
    // Custom's sliders where its colour is now
    if (window.NovaSpectrum) paintCustom(box, window.NovaSpectrum.getCustom(), true);
    showMusic(box);
    const follow = () => { if (box.isConnected) showMusic(box); };
    addEventListener("novaambientseed", follow);
    addEventListener("novaambientchange", follow);
  }
  function paintCustom(box, c, setValues) {
    const S = window.NovaSpectrum;
    if (!S || !c) return;
    const hue = box.querySelector('[name="hue"]'), vivid = box.querySelector('[name="vivid"]');
    if (!hue) return;
    if (setValues) { hue.value = String(c.hue); vivid.value = String(c.vivid); }
    const stops = [];
    for (let h = 0; h <= 360; h += 30) stops.push(S.fromHue(h, Math.max(c.vivid, 35)).accent);
    hue.style.setProperty("--track", `linear-gradient(90deg, ${stops.join(", ")})`);
    vivid.style.setProperty("--track", `linear-gradient(90deg, ${S.fromHue(c.hue, 0).accent}, ${S.fromHue(c.hue, 100).accent})`);
    paintOrb(box.querySelector('[data-orb="custom"] .settings-orb-dot'), S.custom(c));
  }
  function showMusic(box) {
    const a = amb(), seed = box.querySelector("[data-s-seed]"), piece = box.querySelector("[data-s-piece]"), note = box.querySelector("[data-s-music-note]");
    if (!seed) return;
    const s = a && a.seed();
    seed.textContent = s || read("nova-music-seed") || read("nova-music-last") || "—";
    const p = a && a.isPlaying() && a.piece();
    piece.textContent = p ? `Playing: ${p.name}` : "";
    const on = read("nova-music") === "on";
    const sw = box.querySelector('input[name="music"]');
    if (sw) sw.checked = on;
    if (note) note.textContent = on && a && !a.isPlaying() ? "Starts on your next tap (phones only play sound after a tap)." : a && a.pieces ? `Seven pieces take turns: ${a.pieces.map((x) => x.name).join(", ")}. A new variation each visit unless you keep it.` : "Made live on the phone, never the same twice: no files, nothing downloaded while it plays.";
  }

  // ---- #settings/status: Lately, your visits, what's new ----
  async function drawStatus(box, ui) {
    ui.title("Lately and your visits");
    ui.back("#settings");
    const data = await status();
    const act = N.activity().slice(0, 14), visits = sessions().slice(-6).reverse(), now = hereSince();
    const was = before(), part = was ? PANEL[was.to.split("/")[0]] || "chat" : "chat";
    box.innerHTML = `
      ${data ? `<div class="card"><p class="kicker">Nova</p><h2 class="card-title">Version ${esc(data.version)}, build ${esc(data.build)}</h2>${data.date ? `<p class="muted">Built ${esc(new Date(data.date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}</p>` : ""}</div>` : ""}
      <h3 class="h">Lately</h3>
      ${act.length ? list(act.map((a) => row({ lead: icon("check"), title: a.text, text: a.where || "", end: esc(when(a.t)) }))) : empty({ icon: "clock", title: "Nothing yet", text: "What you save, send and change shows here." })}
      <h3 class="h">On and off</h3>
      ${list(visits.map((v) => row({ lead: icon("out"), title: `${new Date(v.on).toLocaleDateString("en-GB", { ...UK, weekday: "short", day: "numeric", month: "short" })} · ${time12(new Date(v.on))}`, end: v.on === now ? "now" : esc(time12(new Date(v.off))) })))}
      ${data ? `<h3 class="h">What's new${was ? ` in ${esc(placeName(was))}` : ""}</h3>${list((data.panels[part] || []).map((w) => row({ lead: icon("star"), title: w })))}
        <h3 class="h">What's new everywhere</h3>${list((data.everything || []).map((w) => row({ lead: icon("star"), title: w })))}` : ""}`;
  }

  // ---- #settings/links: Apps and links (Portal's suite.js) ----
  const KINDS = { live: "Live", machine: "Used by the apps", testing: "Testing", local: "Studio computer", planned: "Not set up yet" };
  const STATES = { up: ["●", "Up", "ok"], down: ["✕", "Down", "bad"], unchecked: ["○", "Not checked", ""] };
  // (Nova Desk's own pages aren't opened from Nova Phone: their addresses can be copied)
  const DESK = /^\/(agent|portal|invoicer|calendar|notes|board|quests|app|fixer|computer|observatory|console|lossless|visualizer|admin)(\/|$|\?)/;
  const deskPage = (url) => { try { const u = new URL(url, location.origin); return u.origin === location.origin && DESK.test(u.pathname); } catch (err) { return false; } };
  async function drawLinks(box, ui, fresh = false) {
    ui.title("Apps and links");
    ui.back("#settings");
    ui.action({ icon: "refresh", label: "Check every address again", run: () => recheck(box) });
    const PLACES = [["today", "Portal", "portal", "Enquiries, conversations, bookings, alerts"], ["agent", "Agent", "chat", "The conversation with Nova Agent"], ["calendar", "Calendar", "calendar", "Note cards and day cards"], ["notes", "Notes", "notes", "Notes and documents"], ["board", "Board", "board", "Notes, pictures and links laid out"], ["contracts", "Contracts", "contracts", "Contracts and agreements, written with Nova Agent and signed"], ["money", "Invoicer", "invoicer", "Invoices at every stage, payments, expenses"], ["quests", "Quests", "quests", "Every quest, today first"], ["visualizer", "Nova", "visualizer", "Nova's browser helper, live"]].filter(([to]) => N.has(to.split("/")[0]));
    let data = null, problem = "";
    try { data = await api(`/app/api/links${fresh ? "?recheck=1" : ""}`); } catch (err) { if (err.signIn) throw err; problem = err.message; }
    const at = data && data.checkedAt ? new Date(data.checkedAt) : null;
    box.innerHTML = `
      <h3 class="h">Apps</h3>
      ${list(PLACES.map(([to, name, tile, text]) => row({ href: `#${to}`, lead: window.NovaTile ? window.NovaTile(tile) : "", title: name, text })))}
      <h3 class="h">All links</h3>
      <p class="small muted settings-hint" data-l-checked>${problem ? esc(problem) : at && !isNaN(at) ? `Checked ${esc(time12(at))}` : "Not checked yet"}</p>
      ${data ? (data.groups || []).map((g, i) => `<details class="card settings-links"${i === 0 ? " open" : ""}><summary>${esc(g.title || "Links")} <span class="pill">${(g.items || []).length}</span></summary>${g.note ? `<p class="small muted">${esc(g.note)}</p>` : ""}<ul class="settings-link-list">${(g.items || []).map(linkItem).join("")}</ul></details>`).join("") : ""}
      ${data && (data.changelog || []).length ? `<h3 class="h">What's changed</h3>${changes(data.changelog)}` : ""}
      ${data && (data.features || []).length ? `<h3 class="h">Everything Nova Agent can do</h3>${data.features.map((f) => `<details class="card settings-links"><summary>${esc(f.app)} <span class="pill">${(f.items || []).length}</span></summary>${f.note ? `<p class="small muted">${esc(f.note)}</p>` : ""}<ul class="settings-link-list">${(f.items || []).map((i) => `<li><b>${esc(i.name)}</b>${i.detail ? `<span class="small muted">${esc(i.detail)}</span>` : ""}</li>`).join("")}</ul></details>`).join("")}` : ""}
      <button type="button" class="btn wide" data-l="recheck">${icon("refresh")} Check every address again</button>`;
    box.querySelector('[data-l="recheck"]').addEventListener("click", () => recheck(box));
    box.addEventListener("click", async (e) => {
      const c = e.target.closest("[data-copy]");
      if (!c) return;
      try { await navigator.clipboard.writeText(c.dataset.copy); toast("Copied"); } catch (err) { toast("Couldn't copy: hold the address to copy it", true); }
    });
  }
  async function recheck(box) {
    const said = box.querySelector("[data-l-checked]");
    if (said) said.textContent = "Checking every address… (this takes a little while)";
    const btn = box.querySelector('[data-l="recheck"]');
    if (btn) btn.disabled = true;
    try {
      const fresh = document.createElement("div");
      const ui = { title() {}, back() {}, action() {} };
      await drawLinks(fresh, ui, true);
      if (box.isConnected) { box.replaceChildren(...fresh.childNodes); box.querySelector('[data-l="recheck"]')?.addEventListener("click", () => recheck(box)); toast("Checked"); }
    } catch (err) { if (said) said.textContent = err.message; if (btn) btn.disabled = false; }
  }
  function linkItem(item) {
    const kind = KINDS[item.kind] ? item.kind : "live";
    const st = STATES[(item.check || {}).state] ? item.check.state : "unchecked";
    const url = String(item.url || "");
    const open = /^https?:\/\//i.test(url) && item.kind !== "machine" && !deskPage(url);
    return `<li><div class="settings-link-top"><b>${esc(item.name)}</b><span class="pill">${esc(KINDS[kind])}</span><span class="pill ${STATES[st][2]}">${STATES[st][0]} ${esc((item.check && item.check.label) || STATES[st][1])}</span></div>
      ${item.note ? `<span class="small muted">${esc(item.note)}</span>` : ""}
      ${url ? `<div class="settings-link-url">${open ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>` : `<code>${esc(url)}</code><button type="button" class="chip" data-copy="${esc(url)}">Copy</button>`}</div>` : ""}</li>`;
  }
  function changes(log) {
    const days = new Map();
    for (const c of log) (days.get(c.date) || days.set(c.date, []).get(c.date)).push(c);
    const SIZE = { major: "★ Major", big: "◆ Big", small: "● Small" };
    return [...days.entries()].map(([date, items], i) => `<details class="card settings-links"${i === 0 ? " open" : ""}><summary>${esc(new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }))} <span class="pill">${items.length}</span></summary>
      <ul class="settings-link-list">${items.sort((a, b) => ({ major: 0, big: 1, small: 2 })[a.size] - ({ major: 0, big: 1, small: 2 })[b.size]).map((c) => `<li><div class="settings-link-top"><span class="pill">${esc(SIZE[c.size] || c.size || "")}</span><span class="pill">${esc(c.app || "")}</span></div><b>${esc(c.title)}</b>${[["What", c.what], ["Why", c.why], ["Better because", c.benefit]].filter(([, w]) => w).map(([k, w]) => `<span class="small"><b>${k}:</b> ${esc(w)}</span>`).join("")}</li>`).join("")}</ul></details>`).join("");
  }

  // ---- #settings/install: Install Nova Phone, or remove it (Nova Desk's install.js, for this app) ----
  const ua = navigator.userAgent || "";
  const isIPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isApple = isIPad || /iPhone|iPod/.test(ua), isAndroid = /Android/.test(ua);
  const inSafari = isApple && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  const browser = /SamsungBrowser/.test(ua) ? "Samsung Internet" : /EdgA|EdgiOS|Edg\//.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "your browser";
  const device = isIPad ? "iPad" : /iPhone|iPod/.test(ua) ? "iPhone" : isAndroid ? (/Mobile/.test(ua) ? "Android phone" : "Android tablet") : "computer";
  const standalone = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  function steps() {
    if (isApple) return `${inSafari ? "" : "<li>Open this page in <b>Safari</b> (iPhones and iPads only add to the Home Screen from Safari).</li>"}<li>Tap <b>Share</b> (the square with an arrow) ${isIPad ? "at the top right" : "at the bottom of the screen"}.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>. Nova Phone is on your Home Screen.</li>`;
    if (/Firefox/.test(ua)) return "<li>Tap the menu <b>⋮</b> in Firefox.</li><li>Tap <b>Add app to Home screen</b> (or <b>Install</b>), then <b>Add</b>.</li>";
    if (/SamsungBrowser/.test(ua)) return "<li>Tap the menu <b>≡</b> at the bottom of Samsung Internet.</li><li>Tap <b>Add page to</b>, then <b>Home screen</b>.</li>";
    if (isAndroid) return "<li>Tap the menu <b>⋮</b> at the top right of Chrome.</li><li>Tap <b>Install app</b> (or <b>Add to Home screen</b>), then <b>Install</b>.</li>";
    return "<li>In Chrome or Edge, click the install icon at the right of the address bar (or the menu <b>⋮</b> → <b>Install Nova Phone</b>).</li>";
  }
  function removeSteps() {
    if (isApple) return "<li>On your Home Screen, <b>press and hold</b> the Nova Phone icon.</li><li>Tap <b>Remove App</b>, then <b>Delete App</b>.</li>";
    if (isAndroid) return "<li>On your Home Screen, <b>press and hold</b> the Nova Phone icon.</li><li>Tap <b>Uninstall</b> (or <b>App info → Uninstall</b>), then <b>OK</b>.</li>";
    return "<li>In Nova Phone's own window, open the menu <b>⋮</b> and choose <b>Uninstall Nova Phone</b>.</li>";
  }
  async function drawInstall(box, ui) {
    ui.title("Install Nova Phone");
    ui.back("#settings");
    const offer = N.installOffer();
    const inApp = standalone();
    box.innerHTML = `
      <div class="card"><p class="kicker">${esc(device)} · ${esc(browser)}</p><h2 class="card-title">${inApp ? "Nova Phone is installed ✦" : "Nova Phone on your Home Screen"}</h2>
        <p class="muted">${inApp ? "You're using it from your Home Screen: full screen, opening where you left off." : "A full-screen app with its own icon, opening where you left off."} ${isApple ? "iPhones only allow notifications once Nova Phone is on the Home Screen." : ""}</p></div>
      ${inApp ? "" : offer ? `<button type="button" class="btn main wide" data-i="install">${icon("download")} Install Nova Phone</button>` : `<div class="card"><h3 class="card-title">How to add it</h3><ol class="settings-steps">${steps()}</ol></div>`}
      <h3 class="h">Remove it from this phone</h3>
      <div class="card"><p class="muted">No website can delete its own icon. This takes Nova Phone off this phone first: notifications off, signed out, and its saved settings and offline copy gone (Nova Desk's on this phone too: they share them). Everything online stays safe.</p>
        <button type="button" class="btn danger wide" data-i="wipe">${icon("trash")} Remove from this phone</button>
        <ol class="settings-steps" data-i-steps hidden>${removeSteps()}</ol></div>`;
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-i]");
      if (!b) return;
      if (b.dataset.i === "install") {
        const o = N.installOffer();
        if (!o) return N.show();
        o.prompt();
        const r = await o.userChoice.catch(() => null);
        N.clearInstallOffer();
        toast(r && r.outcome === "accepted" ? "Nova Phone is installed ✦ Find it on your Home Screen." : "Not installed. It's here whenever you want it.");
        return N.show();
      }
      if (b.dataset.i === "wipe") {
        if (!(await confirm({ title: "Remove Nova Phone from this phone?", text: "Notifications stop, you're signed out, and its settings and offline copy are cleared. Then delete the icon.", ok: "Remove", danger: true }))) return;
        await N.busy(b, "Removing…", wipe);
        box.querySelector("[data-i-steps]").hidden = false;
        toast("Done. Now delete the icon (the steps are below).");
      }
    });
  }
  async function wipe() {
    try {
      const reg = await navigator.serviceWorker?.getRegistration("/");
      const sub = reg && reg.pushManager && (await reg.pushManager.getSubscription());
      if (sub) { await fetch("/app/api/push/unsubscribe", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    } catch (err) {}
    await fetch("/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
    try { for (const r of (await navigator.serviceWorker?.getRegistrations()) || []) await r.unregister(); } catch (err) {}
    try { for (const k of await caches.keys()) await caches.delete(k); } catch (err) {}
    try { localStorage.clear(); sessionStorage.clear(); } catch (err) {}
  }
})();
