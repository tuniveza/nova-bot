// Nova Phone (the mobile version; Nova Desk is the computer one): the frame and the parts every screen is made of.
//   - Screens register with NovaPhone.section({ id, name, icon, draw(box, path, ui) }); the address's #id/…
//     picks one, so Back and Forward work as on any site and anything can be linked to.
//   - A screen draws into its own box; it's shown only if it's still the newest when it's ready (a slow one
//     never covers a newer one). Meanwhile the last one stays, or a quiet placeholder on a first visit.
//   - ui.back(href) puts Back in the title bar, ui.action({ icon, label, href | run }) one button on the right.
//   - The parts: list rows, fields, switches, choices, empty and error cards, a sheet from the bottom to be sure
//     or to choose, a toast for "Saved". One way of doing each, so every screen looks and works alike.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const page = $("page"), tabs = $("tabs"), title = $("title"), left = $("top-left"), right = $("top-right"), sheet = $("sheet"), toastEl = $("toast");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // The address after "#", decoded (a stray "%" can't break it)
  const hashText = () => { const h = location.hash.slice(1); try { return decodeURIComponent(h); } catch (e) { return h; } };
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (err) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (err) {} } };
  const stored = (k, d) => { try { return JSON.parse(store.get(k)) ?? d; } catch (err) { return d; } };

  // ---- Nova Phone's own settings on this device ("nova-phone-options"; the ones Nova Desk has too stay in its
  // own keys, so both apps agree): start: where Nova Phone opens ("last" where you left off, "today");
  // more: More as tiles or as a list that says what each place is for ----
  const OPT = "nova-phone-options";
  const OPT_DEFAULTS = { start: "last", more: "tiles" };
  const options = () => ({ ...OPT_DEFAULTS, ...stored(OPT, {}) });
  function setOption(k, v) {
    const o = { ...options(), [k]: v };
    store.set(OPT, JSON.stringify(o));
    dispatchEvent(new CustomEvent("novaphoneoptions", { detail: o }));
    return o;
  }
  // Opened again with no place in the address (from the Home Screen, after signing in): back where you left off,
  // as Nova Desk does (remember.js), unless Settings says to open on Today
  if (location.hash.length <= 1 && options().start === "last") {
    const last = store.get("nova-phone-last");
    if (last && last !== "today") history.replaceState(null, "", `#${last}`);
  }
  // (a page that lists its own files, like the preview, has Nova's shared files beside it too)
  const LIVE = !!document.querySelector('script[src="/phone/phone.js"]');
  const asset = (path) => (LIVE ? path : path.split("/").pop());
  // The browser's own offer to install (Android, computers): kept for Settings → Install
  let installOffer = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installOffer = e; dispatchEvent(new CustomEvent("novaphoneinstall")); });
  addEventListener("appinstalled", () => { installOffer = null; dispatchEvent(new CustomEvent("novaphoneinstall")); });

  // ---- Icons: 24px line drawings in the text's colour ----
  const ICONS = {
    agent: '<path d="M12 3a8 8 0 0 1 8 8c0 4.4-3.6 8-8 8H6l-3 2.5V11a8 8 0 0 1 8-8z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v6H3v-6z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>',
    quests: '<path d="M4 6l2 2 4-4M4 14l2 2 4-4"/><path d="M13 7h7M13 15h7"/>',
    more: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
    back: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5 20 4"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', check: '<path d="m5 12 5 5 9-10"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 14h6M9 17h4"/>', share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    // (the Settings button's: a gear with teeth, not a sun: the user, 29 Oct 2026, "change the icon for the settings bubble button on the top panel")
    gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    cog: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>', play: '<path d="M7 4v16l13-8z"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    // (Nova Phone as a whole: voice, music, sounds, install, links, the look)
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>', music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    sound: '<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>', download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-1-.8-1.4-.8-2.3 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    out: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>', battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 11v2M7 10v4"/>',
  };
  const icon = (name, cls = "i") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.more}</svg>`;

  // ---- Screens, and the bar of five sections ----
  const sections = new Map();
  // The Nova tiles (the user: "the nova tiles should actually be like it was on nova desk"): Nova Desk's bar on
  // a phone, every place a tile in its own colours with its name inside it (until 2 Nov 2026 the Invoicer
  // tall down the left and Nova down the right, the main places between in two rows of three), bigger since 23 Oct 2026 (the user: Missions gone; Fixer, Computer, Observatory, Console, Manual and
  // Index moved to the Backend, "your welcome to resize nova tiles since there will be a lot more space").
  // Everything else, and the look, in More (the grid button at the top left of every main screen); the Backend is
  // its own app, Nova Fixer, since 30 Oct 2026 (More links there). Refresh everything: double tap any tile.
  // [address, name, tile drawing]
  // Since 2 Nov 2026 every tile is the same size, in one area (the user: "lets get rid of the nova tile and nova fixer
  // tile … put in a legacy place", "resize all the nova tiles and put the invoicer and contracts in the same area"):
  // two rows of four, the Invoicer and Contracts first, where they were; one row of eight on a phone on its side. The
  // Nova and Fixer tiles are in legacy/phone-nova-tile (Nova and Nova Fixer are still in More).
  // (a tile's whole name, read out, where its tile shows a shorter one)
  const SAYS = { contracts: "Contracts and agreements", notes: "Notes", quests: "Quests" };
  const ROWS = [
    [["money", "Invoicer", "invoicer"], ["today", "Portal", "portal"], ["agent", "Agent", "chat"], ["calendar", "Calendar", "calendar"]],
    // (the names without their s: the user, 2 Nov 2026, "take the s off the titles on nova tiles")
    [["contracts", "Contract", "contracts"], ["notes", "Note", "notes"], ["board", "Board", "board"], ["quests", "Quest", "quests"]],
  ];
  const badges = {};
  function section(def) {
    sections.set(def.id, def);
    if (!tabs.firstChild) drawTiles();
    // (once the rest of its file has run: it may draw with things defined further down)
    if (current().id === def.id) queueMicrotask(show);
  }
  // (Portal's tile: everything waiting in Portal, as Nova Desk's More badge adds them up: new enquiries, unseen
  // alerts, approvals, campaigns and one-to-one emails, social posts, the funnel)
  const PORTAL_BADGES = ["inbox", "inbox/alerts", "inbox/approvals", "outreach", "outreach/social", "outreach/funnel"];
  const badgeOf = (to) => (to === "today" ? PORTAL_BADGES.reduce((a, k) => a + (badges[k] || 0), 0) : badges[to] || 0);
  function tileHtml([to, name, p, href], tall) {
    const art = p && window.NovaTile ? window.NovaTile(p) : `<span class="pico nova-pico" aria-hidden="true"><img src="${window.NovaMark || "/agent/icon.svg"}" alt=""></span>`;
    const n = badgeOf(to);
    return `<a class="nt${tall ? " tall" : ""}" href="${esc(href || `#${to}`)}" data-to="${to}" draggable="false" aria-label="${esc(SAYS[to] || name)}${HOLDS[to] ? `: ${HOLDS[to].say}` : ""}">${art}<span class="nt-name" aria-hidden="true">${esc(name)}</span>${SHORT[name] ? `<span class="nt-short" aria-hidden="true">${SHORT[name]}</span>` : ""}${n ? `<b class="tab-badge">${n > 99 ? "99+" : n}</b>` : ""}</a>`;
  }
  // The Nova handle (the user, 29 Oct 2026: "add back the nova handle on the nova tiles", "center top of the nova
  // tiles … attached to the backdrop", "very accessible, usable and fun", then "the nova handle should show and hide
  // the nova tiles not be an extra menu button"): a grip tab on the middle of the tiles' backdrop's top edge, part of
  // it. A tap, or a pull down, hides the tiles (the backdrop folds to a slim strip with the handle on it, and the
  // screen has their room); a tap, or a pull up, brings them back. Remembered on this phone. Its touch area is far
  // bigger than it looks (260×76: the user, 30 Oct 2026, "can you increase the area", then "make it bigger interaction area"); it springs as it's pressed.
  const TILES_OFF = "nova-phone-tiles-off", root = document.documentElement;
  const gripHtml = () => { const off = root.dataset.tiles === "off"; return `<button type="button" class="nt-grip" data-grip aria-expanded="${!off}" aria-label="${off ? "Show" : "Hide"} the Nova tiles"><span class="nt-grip-tab" aria-hidden="true"><i></i><i></i></span></button>`; };
  function setTiles(show) {
    if (show === (root.dataset.tiles !== "off")) return;
    const h0 = tabs.getBoundingClientRect().height;
    if (show) delete root.dataset.tiles; else root.dataset.tiles = "off";
    store.set(TILES_OFF, show ? "" : "1");
    const g = tabs.querySelector("[data-grip]");
    if (g) { g.setAttribute("aria-expanded", String(show)); g.setAttribute("aria-label", `${show ? "Hide" : "Show"} the Nova tiles`); }
    // (the whole backdrop slides, its top edge with the handle, the Nova bar and its frame on it, from where its top
    // was to where it is now, so the handle stays on the tiles' top all the way: the user, 30 Oct 2026, "attach it to
    // the nova tile top section even in animation"; the tiles fade in as it rises)
    const slid = h0 - tabs.getBoundingClientRect().height;
    if (slid && !matchMedia("(prefers-reduced-motion: reduce)").matches) tabs.animate?.([{ transform: `translateY(${-slid}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2, .9, .3, 1)" });
    if (show) { tabs.classList.remove("nt-in"); void tabs.offsetWidth; tabs.classList.add("nt-in"); requestAnimationFrame(fitTiles); }
    try { navigator.vibrate?.(8); } catch (err) {}
    // (the screen has more room, or less: its pages fitted again)
    dispatchEvent(new Event("resize"));
  }
  if (store.get(TILES_OFF) === "1") root.dataset.tiles = "off";
  tabs.addEventListener("animationend", () => tabs.classList.remove("nt-in"));
  let gripFrom = null;
  // The handle's reach (the user, 30 Oct 2026: "make it bigger interaction area"): the tab's own box (the button's
  // ::before, 200×34) and the tiles' top edge all the way across always take a press. Round it, over the whole 260×76 area, a press takes it too, unless it lands on
  // something to tap or type in (a row, the box to write in, a button, a filter): that gets the tap as always, so the
  // handle's reach never covers what's under it. Round the tab, a tap shows or hides the tiles, and a pull does where
  // the screen under it doesn't scroll (where it does, the finger scrolls it).
  const GRIP_SKIP = "a, button, input, textarea, select, label, summary, [role=button], [role=tab], [contenteditable], dialog, .row.tap";
  // (2 Nov 2026, the user: "change the interaction area of the nova handle so you can scroll up and down the nova
  // tiles much easier"): the whole tiles' backdrop is the handle's too. A swipe down anywhere on it, tiles included,
  // hides the tiles; a swipe up on the slim strip brings them back. A tap on a tile still opens it; a tap on the
  // backdrop between them shows or hides, as the handle's does.
  const gripOf = (e) => {
    const g = tabs.querySelector("[data-grip]"), t = e.target;
    if (!g || !t?.closest) return null;
    if (t.closest("[data-grip]")) return { g, kind: "grip" };
    if (tabs.contains(t)) return { g, kind: t.closest(".nt, a, button") ? "tile" : "edge" };
    if (t.closest(GRIP_SKIP)) return null;
    const r = g.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? { g, kind: "round" } : null;
  };
  // (a swipe that started on a tile doesn't also open it)
  let swallowTap = 0;
  tabs.addEventListener("click", (e) => { if (Date.now() < swallowTap && e.target.closest?.(".nt")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  const gripEnd = () => { if (gripFrom) { gripFrom.g.classList.remove("nt-grip-on"); gripFrom.g.style.removeProperty("--pull"); gripFrom = null; } };
  // (a new press starts afresh: a pull that ended off the handle sends no click, so its "pulled" never swallows the next tap)
  addEventListener("pointerdown", (e) => {
    gripEnd();
    const hit = gripOf(e);
    if (!hit || (e.pointerType === "mouse" && e.button !== 0)) return;
    const { g, kind } = hit;
    gripFrom = { y: e.clientY, x: e.clientX, g, kind, round: kind === "round" || kind === "edge", moved: false };
    delete g.dataset.pulled;
    if (kind !== "tile") g.classList.add("nt-grip-on");
  }, true);
  addEventListener("pointermove", (e) => {
    if (!gripFrom) return;
    // (pulled: the tab stretches up from its base as the finger goes up, and squashes down to it as the finger goes
    // down, its foot always on the tiles' top edge (the user, 30 Oct 2026: "that should never detach from the nova
    // tile top section even in use and drag"); past a short pull it shows or hides them. --pull: -1 up … 1 down)
    const d = Math.max(-18, Math.min(18, e.clientY - gripFrom.y));
    // (on a tile: only a mostly-up-or-down move counts, and only once it's plainly a swipe)
    if (gripFrom.kind === "tile") {
      if (!gripFrom.moved && (Math.abs(d) < 8 || Math.abs(e.clientY - gripFrom.y) < Math.abs(e.clientX - gripFrom.x))) return;
      gripFrom.g.classList.add("nt-grip-on");
    }
    if (Math.abs(d) > 4) gripFrom.moved = true;
    gripFrom.g.style.setProperty("--pull", String(d / 18));
    if (Math.abs(d) >= 18) { const g = gripFrom.g, onTile = gripFrom.kind === "tile"; gripEnd(); g.dataset.pulled = "1"; if (onTile) swallowTap = Date.now() + 600; setTiles(d < 0); }
  }, true);
  addEventListener("pointerup", () => { if (gripFrom?.round && !gripFrom.moved) setTiles(root.dataset.tiles === "off"); gripEnd(); }, true);
  addEventListener("pointercancel", gripEnd, true);
  tabs.addEventListener("click", (e) => {
    const g = e.target.closest?.("[data-grip]");
    if (!g) return;
    if (g.dataset.pulled) { delete g.dataset.pulled; return; }
    setTiles(root.dataset.tiles === "off");
  });
  // Press and hold a tile for a moment (it glows as it fills; a normal tap still opens it):
  //   - Nova, the sigil tile (28 Oct 2026, the user: "make holding the nova button be the reload instead of the
  //     reload button"): everything read again, what's on screen too, "Refreshing…" then "Refreshed ✦".
  // (a finger that moves, a scroll, or the phone taking the touch over ends it without doing anything; the phone's
  // own link menu, text callout and dragging never come up on a tile: nova-look.css and draggable="false")
  const HOLDS = {
    // (Agent's hold opened the Backend menu (29 Oct 2026) until the Backend went to its own app, Nova Fixer (the
    // user, 30 Oct 2026: "remove the backend from the nova phone and nova desk put that into another web app called
    // nova fixer"): the Agent tile's menu and More link there now)
  };
  let holdTimer = 0, held = false, holdAt = null, heldAt = 0;
  // (the click a finger makes letting go of a hold lands on whatever just opened under it, which would press it
  // too: that one click does nothing)
  addEventListener("click", (e) => { if (heldAt && Date.now() - heldAt < 1500 && !e.target.closest?.(".nt[data-to]")) { heldAt = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener("pointerdown", (e) => { if (heldAt && !e.target.closest?.(".nt[data-to]") && Date.now() - heldAt > 50) heldAt = 0; }, true);
  const holdStop = () => { clearTimeout(holdTimer); holdAt = null; tabs.querySelector(".nt-hold")?.classList.remove("nt-hold"); };
  const holdTile = (e) => e.target.closest?.(".nt[data-to]");
  tabs.addEventListener("pointerdown", (e) => {
    const a = holdTile(e), h = a && HOLDS[a.dataset.to];
    if (!h || (e.pointerType === "mouse" && e.button !== 0)) return;
    holdStop();
    held = false; holdAt = [e.clientX, e.clientY]; a.classList.add("nt-hold");
    holdTimer = setTimeout(() => { held = a.dataset.to; heldAt = Date.now(); holdStop(); try { navigator.vibrate?.(12); } catch (err) {} h.run(); }, h.ms);
  });
  tabs.addEventListener("pointermove", (e) => { if (holdAt && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 12) holdStop(); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) tabs.addEventListener(t, holdStop);
  addEventListener("scroll", holdStop, { capture: true, passive: true });
  // (the tap that ends a hold doesn't also open the tile; a long press never brings up the phone's link menu)
  tabs.addEventListener("click", (e) => { const a = holdTile(e); if (held && a && a.dataset.to === held) { e.preventDefault(); held = false; } }, true);
  // (a long press never brings up the phone's own link menu on a tile: a double tap brings up the tile's menu instead)
  tabs.addEventListener("contextmenu", (e) => { if (holdTile(e)) e.preventDefault(); });
  // A tile's menu, its "right-click menu" (the user, 29 Oct 2026: "change the right click menu show and hide on double
  // tap instead of tap and hold"): a double tap on a tile shows it over the tile, a double tap again, a tap anywhere
  // else, Esc or Back hides it. The first tap still opens the place at once (nothing waits to see if a second comes).
  // Open, Open in a new tab, Copy link, Share where the phone has it, and Refresh (Nova's tile) or Nova Fixer (Agent's).
  let tileMenuEl = null;
  function tileMenuClose() { if (tileMenuEl) { tileMenuEl.remove(); tileMenuEl = null; } }
  function tileMenu(a) {
    const to = a.dataset.to, open = tileMenuEl && tileMenuEl.dataset.to === to;
    tileMenuClose();
    if (open) return;
    const href = a.getAttribute("href") || `#${to}`, url = new URL(href, location.href).href, name = a.getAttribute("aria-label").split(":")[0];
    const items = [["open", "next", "Open"], ["tab", "link", "Open in a new tab"], ["copy", "link", "Copy link"]];
    if (navigator.share) items.push(["share", "share", "Share"]);
    // (Refresh everything, on every tile since the Nova tile went: 2 Nov 2026)
    items.push(["refresh", "refresh", "Refresh everything"]);
    // (Nova Fixer, the Backend's own app since 30 Oct 2026: a plain link that leaves Nova Phone for it)
    if (to === "agent") items.push(["fixer", "cog", "Nova Fixer"]);
    const m = document.createElement("div");
    m.className = "nt-menu";
    m.dataset.to = to;
    m.dataset.at = Date.now();
    m.setAttribute("role", "menu");
    m.setAttribute("aria-label", name);
    m.innerHTML = `<p class="nt-menu-h">${esc(name)}</p>${items.map(([v, ic, l]) => `<button type="button" role="menuitem" data-m="${v}">${icon(ic)}<span>${l}</span></button>`).join("")}`;
    document.body.append(m);
    const r = a.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    m.style.top = `${Math.max(8, r.top - h - 10)}px`;
    tileMenuEl = m;
    try { navigator.vibrate?.(8); } catch (err) {}
    m.querySelector("button").focus({ preventScroll: true });
    m.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-m]");
      if (!b) return;
      tileMenuClose();
      const v = b.dataset.m;
      if (v === "open") { if (href.startsWith("#")) location.hash = href; else location.assign(url); }
      else if (v === "tab") window.open(url, "_blank", "noopener");
      else if (v === "copy") { try { await navigator.clipboard.writeText(url); toast("Link copied"); } catch (err) { toast("Couldn't copy the link here", true); } }
      else if (v === "share") { try { await navigator.share({ title: name, url }); } catch (err) {} }
      else if (v === "refresh") reload();
      else if (v === "fixer") location.assign("/nova-fixer/");
    });
  }
  // (two touches on the same tile close together, timed by when the finger came down, not when the click was
  // handled: a screen still drawing after the first tap doesn't make a quick second tap look slow)
  let downPrev = null, downNow = null, menuSoon = 0;
  tabs.addEventListener("pointerdown", (e) => { const a = e.target.closest?.(".nt[data-to]"); downPrev = downNow; downNow = a ? { to: a.dataset.to, t: e.timeStamp } : null; }, true);
  tabs.addEventListener("click", (e) => {
    const a = e.target.closest?.(".nt[data-to]");
    if (!a) return;
    const to = a.dataset.to;
    if (downPrev && downNow && downPrev.to === to && downNow.to === to && downNow.t - downPrev.t < 400 && e.timeStamp - downNow.t < 1500) {
      e.preventDefault();
      downPrev = downNow = null;
      clearTimeout(menuSoon);
      tileMenu(a);
      return;
    }
    // (one tap on the tile whose menu is open may be the start of the double tap that hides it: it waits that long)
    clearTimeout(menuSoon);
    if (tileMenuEl && tileMenuEl.dataset.to === to) { e.preventDefault(); menuSoon = setTimeout(tileMenuClose, 400); return; }
    tileMenuClose();
  });
  addEventListener("pointerdown", (e) => { if (tileMenuEl && !tileMenuEl.contains(e.target) && !e.target.closest?.(".nt[data-to]")) tileMenuClose(); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape") tileMenuClose(); });
  // (moving to another place hides it; not the move the double tap's own first tap made)
  addEventListener("hashchange", () => { if (tileMenuEl && Date.now() - tileMenuEl.dataset.at > 500) tileMenuClose(); });
  tabs.addEventListener("dragstart", (e) => { if (holdTile(e)) e.preventDefault(); });
  // Refresh: the screen's own "read it again" (Today's, Booking tools' diary), then everything (shell.js: the
  // numbers, an update, what's on screen)
  let reloading = false;
  async function reload() {
    if (reloading) return;
    reloading = true;
    toast("Refreshing…");
    try {
      if (screenReload && screenReload.run) await screenReload.run();
      if (window.NovaPhoneShell) await window.NovaPhoneShell.refresh();
      else { drawn = ""; await show(); toast("Refreshed ✦"); }
    } catch (err) { toast(`Didn't refresh: ${err.message || err}`, true); }
    finally { reloading = false; }
  }
  function drawTiles() {
    tabs.innerHTML = `${gripHtml()}<i class="nt-frame" aria-hidden="true"></i><i class="nt-rail" aria-hidden="true"><u></u><b></b></i><div class="nt-rows">${ROWS.map((r) => `<div class="nt-row">${r.map((t) => (t === "|" ? '<i class="nt-sep" aria-hidden="true"></i>' : tileHtml(t))).join("")}</div>`).join("")}</div>`;
    // (the screen's scroll bar on the tiles' top edge, drawn again where it was: scrollArea)
    requestAnimationFrame(() => tabs.scMark?.());
    mark();
    fitTiles();
  }
  // A row too tight for its names, step by step, never cut: the names smaller; then the short names Nova Desk
  // shows on a phone (Comp, Obs, Cons: whole words, not chopped); then only read out (the drawings stay)
  const SHORT = {};
  // Every tile's name the same size (the user, 2 Nov 2026: "can the text sizes on all the nova tiles be very similar"):
  // each row finds the step it needs, then every row takes the smallest of them
  const STEPS_FIT = ["tight", "short", "tiny", "names-off"];
  function fitTiles() {
    const rows = [...tabs.querySelectorAll(".nt-row")];
    let worst = 0;
    for (const row of rows) {
      row.classList.remove(...STEPS_FIT);
      // (each tile is at least as wide as its name, the rest of the row shared out: a row is too tight when its
      // tiles together are wider than it, or when a name fills its tile edge to edge, which pushes that tile, and
      // its ring when it's the place you're in, against the row's edge. The user, 29 Oct 2026:
      // "calendar tile is now being overlapped by the nova tile")
      const names = row.querySelectorAll(".nt-name, .nt-short");
      const over = () => row.scrollWidth > row.clientWidth + 1 || [...names].some((n) => n.offsetWidth && n.parentElement.clientWidth - n.offsetWidth < 10);
      let n = 0;
      for (const step of STEPS_FIT) { if (!over()) break; row.classList.add(step); n++; }
      worst = Math.max(worst, n);
    }
    for (const row of rows) { row.classList.remove(...STEPS_FIT); row.classList.add(...STEPS_FIT.slice(0, worst)); }
  }
  addEventListener("resize", () => requestAnimationFrame(fitTiles));
  document.fonts?.ready.then(fitTiles);
  // (and again once the real font is in: measured with the stand-in font, the names looked too wide)
  document.fonts?.addEventListener?.("loadingdone", () => requestAnimationFrame(fitTiles));
  // (and when the Nova tiles style or icons change: each brings its own font, often one already loaded)
  new MutationObserver(() => requestAnimationFrame(fitTiles)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-glass", "data-tex", "data-icons"] });
  // (several badges arriving together redraw the tiles once)
  let tilesSoon = false;
  function badge(id, n) {
    if ((badges[id] || 0) === (n || 0)) return;
    badges[id] = n || 0;
    if (tilesSoon) return;
    tilesSoon = true;
    queueMicrotask(() => { tilesSoon = false; drawTiles(); dispatchEvent(new CustomEvent("novaphonebadges", { detail: { ...badges } })); });
  }

  // ---- Badges from what the places fetch anyway (portal.md G1): each answer below sets its tile's number as it
  // arrives, and shell.js asks only for the ones nobody has fetched for a few minutes (one at a time, only while
  // Nova Phone is on screen). The same counts as Nova Desk's Portal (app.js, social.js, funnel.js, money.js,
  // teststuff.js). [address, which answers count (none filtered away), what it sets]
  const seen = {};
  const seenAlert = () => Number(store.get("nova-seen-alert")) || 0;
  let alertTop = 0, campaignsN = 0, oneN = 0;
  const onAlerts = () => { const [id, part] = hashText().split("?")[0].split("/"); return (id === "inbox" || id === "today") && /^alerts?$/.test(part || ""); };
  function alertsSeen() {
    if (!alertTop) return;
    if (alertTop > seenAlert()) store.set("nova-seen-alert", String(alertTop));
    badge("inbox/alerts", 0);
  }
  const unfiltered = (u, ok = []) => { const s = u.searchParams.get("status"); return !s || ["all", ...ok].includes(s); };
  const COUNTS = [
    ["/app/api/booking-actions", (u) => unfiltered(u, ["pending"]), (d) => badge("inbox/approvals", (d.actions || []).filter((a) => a.status === "pending").length)],
    ["/app/api/campaigns", (u) => unfiltered(u, ["waiting", "pending_approval"]), (d) => { campaignsN = (d.campaigns || []).filter((c) => c.status === "pending_approval").length; badge("outreach", campaignsN + oneN); }],
    ["/app/api/outreach", (u) => unfiltered(u, ["pending_approval", "waiting"]), (d) => { oneN = (d.outreach || []).filter((o) => o.status === "pending_approval").length; badge("outreach/one", oneN); badge("outreach", campaignsN + oneN); }],
    ["/app/api/social", () => true, (d) => badge("outreach/social", (d.posts || []).filter((p) => p.status === "pending_approval" || p.status === "manual").length)],
    ["/app/api/funnel", () => true, (d) => badge("outreach/funnel", d.canDecide ? (d.prospects || []).filter((p) => p.step === "approve").length : 0)],
    ["/app/api/money", () => true, (d) => { const s = d.summary; if (s) badge("money", (d.canDecide ? s.waitingApproval || 0 : 0) + ((s.overdue && s.overdue.count) || 0)); }],
    ["/quests/state", (u) => !u.searchParams.get("who"), (d) => {
      const day = String(d.now || "").slice(0, 10);
      if (day) badge("quests", (d.quests || []).filter((q) => (q.status === "todo" || q.status === "doing") && q.start && String(q.start).startsWith(day)).length);
    }],
    ["/app/api/notifications", () => true, (d) => {
      const list = d.notifications || [];
      alertTop = list.reduce((m, n) => Math.max(m, Number(n.id) || 0), 0);
      if (onAlerts()) return alertsSeen();
      badge("inbox/alerts", list.filter((n) => Number(n.id) > seenAlert()).length);
    }],
  ];
  // Who's signed in, kept on this device for the planet in the title bar and More's card (only what's shown)
  const ME = "nova-phone-me";
  function keepMe(d) {
    const s = d && (d.staff || d.user);
    if (!s || !s.id) return;
    const me = { id: s.id, display_name: s.display_name || "", role: s.role || "staff", email: s.email || "", created_at: s.created_at || "", planet: s.planet ? { name: s.planet.name || "", description: s.planet.description || "" } : null, at: Date.now() };
    store.set(ME, JSON.stringify(me));
    // (Colour from my planet: the planet's colours come with who you are)
    const c = s.planet && s.planet.colors;
    if (c && c.glow) {
      const pal = { seed: s.planet_seed || s.id, glow: c.glow, streak: c.streak || c.base || c.glow, light: c.light, base: c.base, sky: c.sky, nebula0: c.nebula0, nebula2: c.nebula2 };
      if (store.get("nova-look-planet") !== JSON.stringify(pal)) { store.set("nova-look-planet", JSON.stringify(pal)); window.NovaPhoneLook?.apply(); }
    }
  }
  const me = () => stored(ME, null);
  function watch(path, method, data) {
    if (method && method !== "GET") return;
    let u;
    try { u = new URL(path, location.origin); } catch (err) { return; }
    if (u.pathname === "/auth/me") return keepMe(data);
    for (const [at, ok, fn] of COUNTS) {
      if (u.pathname !== at || !ok(u)) continue;
      seen[at] = Date.now();
      try { fn(data || {}); } catch (err) {}
    }
  }
  // Each place's code, run when it's first opened (ns CLAUDE.md 2e: what's needed first comes first), and the
  // rest fetched quietly once the first screen is up, so a tap on a tile is still quick. "*": a module. Today also
  // shows Inbox's rows, the Calendar and Quests.
  const FILES = {
    today: ["inbox.js", "today.js", "calendar.js*", "quests.js*"], inbox: ["inbox.js"], calendar: ["calendar.js*"], quests: ["quests.js*"],
    agent: ["agent.js"], notes: ["notes.js"], money: ["money.js"], contracts: ["contracts.js"], clients: ["clients.js"], outreach: ["outreach.js"], you: ["you.js"], crew: ["you.js"],
    // (Index, Computer, Console, Observatory and the Manual open Nova Fixer, the user, 31 Oct 2026: "yes make them open
    // nova fixer": backend.js sends each to its tool there)
    google: ["admin.js"], computer: ["backend.js"], fixer: ["fixer.js"], visualizer: ["visualizer.js"],
    index: ["backend.js"], board: ["board.js"], help: ["backend.js"], observatory: ["backend.js"], console: ["backend.js"], more: ["more.js"],
    lossless: ["lossless.js"], bookings: ["bookings.js"], bot: ["inbox.js", "bot.js"],
    admin: ["admin.js"], signin: ["signin.js"], join: ["signin.js"], backend: ["backend.js"],
    // (Nova Phone as a whole: its settings, and Today in music)
    settings: ["settings.js"], music: ["music.js"],
  };
  // (its name and tile in the title bar while it comes)
  const NAMES = {
    today: "Today:portal", inbox: "Inbox:portal", calendar: "Calendar:calendar", quests: "Quests:quests", agent: "Agent:chat", notes: "Notes:notes",
    money: "Money:invoicer", contracts: "Contracts:contracts", clients: "Clients:portal", outreach: "Outreach:portal", you: "You:portal", crew: "The crew:portal", google: "Google:portal",
    computer: "Computer:computer", fixer: "Settings", visualizer: "Nova:visualizer", index: "Index:index", board: "Board:board",
    help: "Manual:manual", observatory: "Observatory:observatory", console: "Console:console", more: "More",
    lossless: "Lossless:lossless", bookings: "Booking tools:calendar", bot: "Website bot:portal",
    admin: "Admin:portal", signin: "Sign in:portal", join: "Your invite:portal", backend: "Nova Fixer",
    settings: "Settings", music: "Today in music",
  };
  const loading = new Map();
  function load(f) {
    const file = f.replace("*", "");
    // (a page that lists the files itself, like the preview, has them already)
    if (document.querySelector(`script[src="${file}"], script[src="/phone/${file}"]`) && !loading.has(file)) return Promise.resolve();
    if (!loading.has(file)) loading.set(file, new Promise((resolve, reject) => {
      const s = document.createElement("script");
      if (f.endsWith("*")) s.type = "module";
      s.async = false; // (in the order asked for: Inbox's rows before Today)
      s.src = file;
      s.onload = resolve;
      s.onerror = () => { loading.delete(file); s.remove(); reject(new Error("It didn't load. Check the connection and try again.")); };
      document.head.append(s);
    }));
    return loading.get(file);
  }
  // A place's own stylesheet (money.css and so on), added once when the place first draws: await N.css("money.css")
  const sheets = new Map();
  function css(file) {
    if (!sheets.has(file)) sheets.set(file, new Promise((resolve) => {
      if (document.querySelector(`link[href="${file}"], link[href="/phone/${file}"]`)) return resolve();
      const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: file });
      l.onload = l.onerror = () => resolve();
      document.head.append(l);
    }));
    return sheets.get(file);
  }
  // A place's screen, its code loaded first (Today's tabs draw Inbox, the Website bot, Bookings and Clients in place)
  async function sectionOf(id) {
    if (!sections.has(id) && FILES[id]) await Promise.all(FILES[id].map(load));
    const s = sections.get(id);
    if (!s) throw new Error("It didn't load. Check the connection and try again.");
    return s;
  }
  let rested = false;
  function loadRest() {
    if (rested) return;
    // (only once the page has finished loading: started before, the browser counts it as part of the page and
    // holds back everything waiting for that, the service worker included)
    if (document.readyState !== "complete") return addEventListener("load", loadRest, { once: true });
    rested = true;
    // (the session watch, signin.js, and the reminders, notices.js: run, not just fetched)
    load("signin.js").catch(() => {});
    load("notices.js").catch(() => {});
    // (and Inbox's: a push while open, key renewal, the Home Screen dot, on every screen)
    load("inbox.js").catch(() => {});
    const files = [...new Set(Object.values(FILES).flat())];
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 200));
    // (fetched, not run: the service worker keeps each by its fingerprint, so opening a place later runs it from the
    // phone with no wait, and nothing runs in the background meanwhile)
    const next = () => {
      const f = files.shift();
      if (!f) return;
      const file = f.replace("*", "");
      if (loading.has(file) || document.querySelector(`script[src="${file}"], script[src="/phone/${file}"]`)) return next();
      fetch(file, { priority: "low", credentials: "same-origin" }).catch(() => {}).finally(() => idle(next));
    };
    idle(next);
  }

  // ---- Portal is one tabbed dashboard (28 Oct 2026, the user: "get rid of the tunnel paths of buttons… simplify
  // the button tunnels to be one button and that's it", "change the 13 bubble buttons in nova portal to a tabbed
  // dashboard"): Today's tabs (today.js) hold Inbox, the Website bot, Alerts with Approvals, Bookings and Clients
  // in place. Their old addresses (a link in a notification, Nova Desk's, the voice's, Back from a screen inside
  // one) open the tab they live in now, so every old link still lands in the right place, never a dead end.
  // [the old address, as typed after "#" (before any "?"), the new one] ----
  const MOVED = [
    [/^inbox\/?(?:box\/?)?$/, () => "today/inbox"],
    [/^inbox\/box\/([a-z]+)\/?$/, (m) => `today/inbox/${m[1]}`],
    [/^inbox\/saved\/?$/, () => "today/inbox"],
    [/^inbox\/chats\/?(.*)$/, (m) => `today/bot${m[1] ? `/${m[1]}` : ""}`],
    [/^inbox\/chat\/(.+)$/, (m) => `today/bot/chat/${m[1]}`],
    [/^inbox\/alerts\/?$/, () => "today/alerts"],
    [/^inbox\/approvals\/?(.*)$/, (m) => `today/alerts${m[1] ? `/approval/${m[1]}` : ""}`],
    [/^bot\/?(.*)$/, (m) => `today/bot${m[1] ? `/${m[1]}` : ""}`],
    [/^clients\/?$/, () => "today/clients"],
    [/^bookings\/?(.*)$/, (m) => `today/bookings${m[1] ? `/${m[1]}` : ""}`],
  ];
  function moveOld() {
    const raw = location.hash.slice(1), at = raw.indexOf("?");
    const path = at < 0 ? raw : raw.slice(0, at), q = at < 0 ? "" : raw.slice(at);
    for (const [re, to] of MOVED) {
      const m = re.exec(path);
      if (m) { history.replaceState(history.state, "", `#${to(m)}${q}`); return true; }
    }
    return false;
  }
  // Where we are: #calendar, #calendar/card/abc (the screen and what's after it)
  function current() {
    // (anything after "?" is for the place to read, e.g. #money?filter=overdue)
    const [id, ...rest] = hashText().split("?")[0].split("/");
    return sections.has(id) || FILES[id] ? { id, rest } : { id: "today", rest: [] };
  }
  // The tile that's lit: the place you're in (Portal's parts light Portal; anything else lights Nova)
  const PORTAL = ["today", "inbox", "clients", "outreach", "you", "crew", "google", "admin", "signin", "join", "bookings", "bot"];
  const OWN = ["money", "contracts", "agent", "calendar", "notes", "board", "quests", "visualizer"];
  function mark() {
    const { id, rest } = current();
    const to = PORTAL.includes(id) ? "today" : OWN.includes(id) ? id : "";
    for (const a of tabs.querySelectorAll(".nt")) (a.dataset.to === to ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  }

  // ---- Where you've been (Nova Desk's navigation panel's History, and remember.js): the newest 20 places, and
  // the one to open again next time (a form being written isn't somewhere to come back to: its place is) ----
  const HIST = "nova-phone-history";
  function remember(key, bar) {
    const parts = key.replace(/\/+$/, "").split("/");
    const to = parts.some((p) => /^(new|edit)$/.test(p)) ? parts[0] : parts.join("/");
    store.set("nova-phone-last", to);
    const h = stored(HIST, []).filter((x) => x && x.to !== to);
    h.unshift({ to, title: String(bar.title || ""), tile: bar.tile || "", t: Date.now() });
    store.set(HIST, JSON.stringify(h.slice(0, 20)));
  }
  // ---- What you've been doing, newest first (Nova Desk's status line's "Lately"), on this device ----
  const ACT = "nova-phone-activity";
  function activity(text) {
    if (!text) return stored(ACT, []);
    const a = stored(ACT, []);
    if (a[0] && a[0].text === text && Date.now() - a[0].t < 60000) return a;
    const where = (NAMES[current().id] || "").split(":")[0];
    a.unshift({ t: Date.now(), text: String(text), where });
    store.set(ACT, JSON.stringify(a.slice(0, 40)));
    return a;
  }
  // ---- Nova Phone as a whole (shell.js), once the first screen is up: the badges' light check, updates, who
  // you are, the time you've been here, sounds and music when they're on ----
  let shellStarted = false;
  function afterFirst() {
    if (shellStarted) return;
    shellStarted = true;
    const go = () => { if (!window.NovaPhoneLook) load("look.js").catch(() => {}); load("shell.js").catch(() => { shellStarted = false; }); };
    if (document.readyState === "complete") setTimeout(go, 300);
    else addEventListener("load", () => setTimeout(go, 300), { once: true });
  }
  const sound = (kind) => (window.NovaPhoneSound ? window.NovaPhoneSound.play(kind) : false);

  let drawn = "", drawing = 0;
  async function show() {
    moveOld();
    const { id, rest } = current();
    const s = sections.get(id);
    mark();
    if (!s) {
      // (its code isn't here yet: a placeholder while it comes, then section() shows it)
      if (drawn !== `load:${id}`) {
        drawn = `load:${id}`;
        page.replaceChildren(Object.assign(document.createElement("div"), { className: "page-in", innerHTML: skeleton() }));
        const [t, tile] = (NAMES[id] || "Nova Phone").split(":");
        head({ title: t, tile });
      }
      Promise.all(FILES[id].map(load)).catch((err) => {
        if (current().id !== id || sections.has(id)) return;
        drawn = "";
        page.replaceChildren(Object.assign(document.createElement("div"), { className: "page-in", innerHTML: oops(err, true) }));
      });
      return;
    }
    const key = `${id}/${rest.join("/")}`;
    const fresh = key !== drawn;
    // (a place opening: drawn from what it read last time, if anything, then read again behind it: api)
    if (fresh) keptUntil = performance.now() + 600;
    // (a screen that changes in place, Today's tabs: the one on screen stays until the next tab is ready, so the
    // tabs never flash away)
    const inPlace = s.inPlace && drawn.split("/")[0] === id;
    drawn = key;
    const token = ++drawing;
    // (a first visit to a screen: a quiet placeholder while it loads, not the last screen's words)
    if (fresh && !inPlace) {
      page.replaceChildren(Object.assign(document.createElement("div"), { className: "page-in", innerHTML: skeleton() }));
      head({ title: s.title || s.name, tile: s.tile });
    }
    const box = document.createElement("div");
    box.className = "page-in";
    const bar = { title: s.title || s.name, back: "", action: null, tile: s.tile };
    const ui = { title: (t) => (bar.title = t), back: (href) => (bar.back = href), action: (a) => (bar.action = a), token: () => token === drawing };
    try {
      await s.draw(box, rest, ui);
    } catch (err) {
      if (err.signIn) signInCard(box, key);
      else {
        console.warn("Nova Phone:", err);
        box.innerHTML = oops(err, true);
      }
    }
    if (token !== drawing) return;
    // (a screen that stays put and scrolls only one part of itself, [data-own-scroll]: the Agent's chat, Calendar's
    // views. Drawn again in place, that part keeps where it was scrolled to)
    const kept = fresh ? null : new Map([...page.querySelectorAll("[data-own-scroll]")].map((el) => [el.dataset.ownScroll, el.scrollTop]));
    page.replaceChildren(box);
    scrollArea(box, key, fresh);
    if (kept) for (const el of box.querySelectorAll("[data-own-scroll]")) if (kept.has(el.dataset.ownScroll)) el.scrollTop = kept.get(el.dataset.ownScroll);
    head(bar);
    // (a screen that measures itself once it's on screen: Today's tabs fit their names)
    if (typeof s.shown === "function") { try { s.shown(box, rest); } catch (err) { console.warn("Nova Phone:", err); } }
    remember(key, bar);
    if (onAlerts()) alertsSeen();
    loadRest();
    afterFirst();
    if (typeof s.bottom === "function" ? s.bottom(rest) : s.bottom) { const sc = scroller(); sc.scrollTop = sc.scrollHeight; }
  }

  // ---- One screen, its content scrolling in its own area (the user, 29 Oct 2026: "there should be very little to no
  // scrolling and most on one screen", then "remove the navigation button with the arrows instead just make the area
  // scrollable in a contents sense with some kind of fitting indicator" and "the navigation arrows and number are on
  // all the apps … I don't like them"; ns CLAUDE.md 2b.2). The page itself never scrolls: what leads a screen and
  // steers it (its view tabs, the calendar's bar, the Invoicer's buttons and totals) stays put at the top, and the
  // rest scrolls in one area under it, with a slim bar across its top showing where you are and how much there is, and
  // the edge with more beyond it fading out. On a short screen (a phone on its side) fewer of the top parts stay put,
  // so the area always has room. The Agent's chat keeps its own way (its bubbles change in place). Nothing measures
  // while idle: only the bar moves, once a frame at most, as the area scrolls or changes size. ----
  const SC_STAY = '[data-pg-stay], .seg, [role="tablist"], .cal-bar, .agent-tabs, .chips.tabs, .money-tabs, .pt-tabs';
  const scAt = new Map();
  let scKey = "", scWatch = null;
  // (the Nova bar's thumb for a part h tall showing top of all; null when it all fits)
  function railAt(h, all, top) {
    const more = all - h > 2;
    const rail = tabs.querySelector(".nt-rail"), b = rail?.querySelector("b"), grip = tabs.querySelector(".nt-grip");
    tabs.classList.toggle("nt-some", more);
    if (!more || !b) { grip?.style.removeProperty("--nt-mix"); return null; }
    const track = rail.clientWidth, tw = Math.max(28, (h / all) * track), x = (top / (all - h)) * (track - tw);
    b.style.width = `${tw}px`;
    b.style.transform = `translateX(${x}px)`;
    const mix = Math.max(0, Math.min(1, 1 - Math.abs(x + tw / 2 - track / 2) / (tw / 2 + 52)));
    grip?.style.setProperty("--nt-mix", mix.toFixed(3));
    return { rail, at: x + tw / 2 };
  }
  // A screen that scrolls its own part instead (the Agent's chat: the user, 30 Oct 2026, "the scrollbar in the nova
  // agent can it work similarly in the agent but give it a different subtle look"): the Nova bar follows that part,
  // pick() saying which element in it scrolls now (a bubble, or the whole chat), in its own look (tabs[data-rail]).
  // scrollArea starts it once the screen is in place, from the part's railPick and data-rail.
  // Only scrolling, a change of size or a bubble shown or hidden moves it; nothing runs while idle.
  let follow = null;
  function railFollow(root, pick, look = "") {
    follow?.stop();
    follow = null;
    if (!root?.isConnected) return;
    if (look) tabs.dataset.rail = look; else delete tabs.dataset.rail;
    let soon = 0;
    const mark = () => { soon = 0; const el = pick() || root; railAt(el.clientHeight, el.scrollHeight, el.scrollTop); };
    const later = () => { if (!soon) soon = requestAnimationFrame(mark); };
    root.addEventListener("scroll", later, { capture: true, passive: true });
    const ro = window.ResizeObserver ? new ResizeObserver(later) : null;
    ro?.observe(root);
    const mo = new MutationObserver(later);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    follow = { stop: () => { root.removeEventListener("scroll", later, true); ro?.disconnect(); mo.disconnect(); cancelAnimationFrame(soon); delete tabs.dataset.rail; } };
    tabs.scMark = mark;
    mark();
  }
  function scrollArea(box, key, fresh) {
    scWatch?.disconnect();
    scWatch = null;
    follow?.stop();
    follow = null;
    page.classList.remove("sc-page");
    // (no area on this screen: no bar on the tiles)
    tabs.scMark = null;
    tabs.classList.remove("nt-some");
    tabs.querySelector(".nt-grip")?.style.removeProperty("--nt-mix");
    const rail0 = tabs.querySelector(".nt-rail");
    rail0?.classList.remove("nt-go");
    rail0?.firstElementChild?.style.removeProperty("transform");
    if (!box.isConnected) return;
    // (a screen that scrolls its own part: the bar follows that part, if it says how (its railPick))
    // (and the Invoicer's list, 31 Oct 2026: data-own-rail)
    const own = box.querySelector("#agent-talk, [data-own-rail]");
    if (own) { if (own.railPick) railFollow(own, own.railPick, own.dataset.rail || ""); return; }
    scKey = key;
    if (fresh) scAt.delete(key);
    page.scrollTop = 0;
    page.classList.add("sc-page");
    const keep = [];
    for (const c of box.children) { if (c.matches(SC_STAY)) keep.push(c); else break; }
    const area = document.createElement("div");
    area.className = "sc-area";
    area.innerHTML = `<div class="sc-in" data-own-scroll="screen"></div>`;
    const inner = area.firstElementChild;
    inner.append(...[...box.children].slice(keep.length));
    box.append(area);
    // (a short screen: the top parts move into the area, the last first, until it has room)
    // (except parts pinned in place, data-pg-pin: the Invoicer's totals and tabs, the same line on every Money screen)
    while (keep.length && !keep[keep.length - 1].matches("[data-pg-pin]") && area.getBoundingClientRect().height < 150) inner.prepend(keep.pop());
    let soon = 0;
    const mark = () => {
      soon = 0;
      const h = inner.clientHeight, all = inner.scrollHeight, top = inner.scrollTop;
      const more = all - h > 2;
      area.classList.toggle("sc-up", more && top > 2);
      area.classList.toggle("sc-down", more && top + h < all - 2);
      area.classList.toggle("sc-some", more);
      // (the bar is the Nova tiles' top edge, left to right as it scrolls down, in two halves either side of the Nova
      // handle; as the thumb passes the handle, its two lines take on the thumb's colours, blended into their own.
      // The user, 29 Oct 2026: "make the scrollbar … horizontal", then "it could merge with the nova tile top
      // section … split the bar with one half on the left and one half on the right then when the selector thumb gets
      // to the center … the nova handle two lines get the same color but blended into the original colors")
      const r = railAt(h, all, top);
      if (r) trailTo(r.rail, r.at);
    };
    // (the scroll trail, the user, 29 Oct 2026: "add a beautiful scroll trail"): a streak from where the thumb was to
    // where it is, its tail easing after it and fading; it only runs while the thumb moves, then stops
    let tail = null, head = 0, trailing = 0, was = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const trailTo = (rail, at) => {
      head = at;
      if (tail === null || still) { tail = at; return; }
      if (!trailing && Math.abs(head - tail) > .5) { was = performance.now(); trailing = requestAnimationFrame(() => trailStep(rail)); }
    };
    const trailStep = (rail) => {
      const now = performance.now(), u = rail.firstElementChild;
      tail += (head - tail) * (1 - Math.exp(-Math.min(now - was, 34) / 110)); // (a late frame can't wipe it out in one go)
      was = now;
      const len = head - tail, done = Math.abs(len) < .5 || !rail.isConnected;
      if (done) tail = head;
      u.style.transform = `translateX(${tail}px) scaleX(${done ? 0 : len})`;
      rail.classList.toggle("nt-go", !done);
      trailing = done ? 0 : requestAnimationFrame(() => trailStep(rail));
    };
    tabs.scMark = mark;
    const later = () => { if (!soon) soon = requestAnimationFrame(mark); };
    inner.addEventListener("scroll", () => { scAt.set(key, inner.scrollTop); later(); }, { passive: true });
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(later);
      ro.observe(inner);
      for (const c of inner.children) ro.observe(c);
      const mo = new MutationObserver(() => { for (const c of inner.children) ro.observe(c); later(); });
      mo.observe(inner, { childList: true });
      scWatch = { disconnect: () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(soon); cancelAnimationFrame(trailing); } };
    }
    if (scAt.has(key)) inner.scrollTop = scAt.get(key);
    mark();
  }
  // (the area made again when the screen turns, or the Nova tiles are hidden or shown, so the top parts that stay
  // fit the new room; not while something's being written in, when the keyboard shrinks the screen)
  let scSoon = 0;
  addEventListener("resize", () => {
    cancelAnimationFrame(scSoon);
    scSoon = requestAnimationFrame(() => {
      const box = page.firstElementChild, inner = box && box.querySelector(":scope > .sc-area > .sc-in");
      if (!inner || (box.contains(document.activeElement) && document.activeElement.matches("input, textarea, select, [contenteditable]"))) return;
      const at = inner.scrollTop;
      box.append(...inner.children);
      box.querySelector(":scope > .sc-area").remove();
      scAt.set(scKey, at);
      scrollArea(box, scKey, false);
    });
  });
  // (the page itself stays put: a phone bringing a tapped or focused part into view (WebKit does) scrolls the area,
  // never the page)
  page.addEventListener("scroll", () => { if (page.classList.contains("sc-page") && page.scrollTop) page.scrollTop = 0; }, { passive: true });
  // (what scrolls on this screen: its area, else the page)
  const scroller = () => page.querySelector(":scope > .page-in > .sc-area > .sc-in") || page;
  // The title bar: Back (a screen inside another), the title, the screen's one action, and Settings on every
  // screen (28 Oct 2026, the user: "add the setting button to all top panels in all apps", "put the setting button
  // there to replace" the reload button). A screen's "read it again" (a refresh) isn't a button any more: press and
  // hold the Nova tile instead (HOLDS above), which runs it. Its other actions (Add, Write, New conversation) stay.
  let screenReload = null;
  const isReload = (a) => !!a && a.icon === "refresh" && !!a.run && !/\b(new|start)\b/i.test(a.label || "");
  function head({ title: t, back, action, tile }) {
    title.innerHTML = `${tile && window.NovaTile ? window.NovaTile(tile) : ""}${esc(t)}`;
    document.title = t === "Nova Phone" ? t : `${t} · Nova Phone`;
    // (Back on a screen inside another; on a main screen, More: every place and the look)
    left.innerHTML = back ? `<a class="icon-btn" href="${esc(back)}" aria-label="Back">${icon("back")}</a>` : `<a class="icon-btn more-btn${current().id === "more" ? " lit" : ""}" href="#more" aria-label="More: you, every place, settings and the look">${icon("more")}</a>`;
    screenReload = isReload(action) ? action : null;
    const act = action && !screenReload ? action : null;
    const onSettings = current().id === "settings";
    const gear = `<a class="icon-btn settings-btn${onSettings ? " lit" : ""}" href="#settings" aria-label="Settings"${onSettings ? ' aria-current="page"' : ""} data-settings>${icon("gear")}</a>`;
    right.parentElement.classList.toggle("two-right", !!act);
    right.innerHTML = (act ? (act.href ? `<a class="icon-btn lit" href="${esc(act.href)}" aria-label="${esc(act.label)}">${icon(act.icon || "plus")}</a>` : `<button type="button" class="icon-btn lit" aria-label="${esc(act.label)}">${icon(act.icon || "plus")}</button>`) : "") + gear;
    if (act && act.run) right.querySelector("button").addEventListener("click", act.run);
    // (already in Settings: a tap brings it back to the top, never nothing)
    right.querySelector("[data-settings]").addEventListener("click", (e) => { if (current().id === "settings") { e.preventDefault(); scroller().scrollTo({ top: 0, behavior: "smooth" }); } });
  }
  addEventListener("hashchange", show);
  page.addEventListener("click", (e) => { if (e.target.closest("[data-again]")) { drawn = ""; show(); } });
  // (back to the app after a while away: what's on screen brought up to date)
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 60000 && !page.querySelector("input:focus, textarea:focus, [contenteditable]:focus, form.dirty")) show();
  });

  // ---- The server: the same addresses and sign-in as the computer version ----
  // A place opens at once (the user, 29 Oct 2026: "can we remove the delay on each app opening up and closing"): what
  // it read last time, kept while the app is open, is what it's drawn from as it opens, and it's read again behind
  // that; if anything changed, the place is drawn again in place (not while something's being written in). Anything
  // sent (a save, a send, a delete) forgets it all, so what's shown after a change is always read afresh.
  const apiKept = new Map();
  let keptUntil = 0;
  const writing = () => !!page.querySelector("input:focus, textarea:focus, select:focus, [contenteditable]:focus, form.dirty") || !!document.getElementById("sheet")?.open;
  async function api(path, opts = {}) {
    const get = !opts.method || /^(GET|HEAD)$/i.test(opts.method);
    if (!get) { apiKept.clear(); return apiNet(path, opts); }
    const k = String(path), hit = apiKept.get(k);
    if (hit && performance.now() < keptUntil) {
      if (Date.now() - hit.t > 2500 && !hit.again) {
        hit.again = true;
        const at = drawn;
        apiNet(path, opts).then((data) => {
          const was = apiKept.get(k);
          apiKept.set(k, { t: Date.now(), json: JSON.stringify(data), data });
          if (!was || was.json === JSON.stringify(data) || drawn !== at || writing()) return;
          keptUntil = performance.now() + 600;
          show();
        }, () => { if (apiKept.get(k) === hit) hit.again = false; });
      }
      return structuredClone(hit.data);
    }
    const data = await apiNet(path, opts);
    if (data && typeof data === "object") apiKept.set(k, { t: Date.now(), json: JSON.stringify(data), data: structuredClone(data) });
    return data;
  }
  async function apiNet(path, opts = {}) {
    const { headers, ...rest } = opts;
    let res;
    try {
      res = await fetch(path, { credentials: "same-origin", ...rest, headers: { Accept: "application/json", ...(typeof rest.body === "string" ? { "Content-Type": "application/json" } : {}), ...(headers || {}) } });
    } catch (e) {
      throw Object.assign(new Error(navigator.onLine === false ? "You're offline" : "Couldn't reach Nova"), { offline: true });
    }
    // (401: not signed in. 403 is "not for this sign-in": an error the place shows in its own words)
    if (res.status === 401) {
      if (String(path).startsWith("/auth/me")) { store.set(ME, ""); }
      throw Object.assign(new Error("Sign in first"), { signIn: true });
    }
    const data = res.headers.get("content-type")?.includes("json") ? await res.json().catch(() => null) : await res.text();
    if (!res.ok) throw Object.assign(new Error((data && (data.error || data.message)) || `Something went wrong (${res.status})`), { status: res.status, data });
    // (the tiles' numbers, and who you are, from what was fetched anyway)
    if (data && typeof data === "object") watch(path, (rest.method || "GET").toUpperCase(), data);
    return data;
  }
  const post = (path, body, headers) => api(path, { method: "POST", body: JSON.stringify(body || {}), headers });

  // ---- The parts ----
  const skeleton = (n = 4) => `<div class="skel" aria-label="Loading">${"<i></i>".repeat(n + 1)}</div>`;
  const empty = ({ icon: ic = "star", title: t, text = "", action = "" }) => `<div class="empty">${icon(ic)}<b>${esc(t)}</b>${text ? `<span>${esc(text)}</span>` : ""}${action}</div>`;
  function oops(err, again) {
    const offline = err && err.offline;
    return `<div class="empty oops">${icon(offline ? "globe" : "refresh")}<b>${offline ? "No connection" : "That didn't load"}</b><span>${esc(offline ? "Check your signal, then try again." : err?.message || "")}</span>${again ? `<button type="button" class="btn" data-again>${icon("refresh")} Try again</button>` : ""}</div>`;
  }
  // A list row: { href | button (data-* string), lead (html), title, text, end (html), edge colour, cls, card }
  // (card: the title is content, a quest's, a note card's, a note's or a booking's own words, not a button's
  // name, so it wraps rather than hides: data-content-card, as Calendar's note cards on Nova Desk)
  // (24 Oct 2026, the user: "can shared/rules.js just be smartly integrated back into the base code for all
  // of this". A row's link or button holds only its name, so the name stays on one line like any button's
  // words; what the row is for (its text, its html) sits beside it, under the name, and wraps like any reading.
  // The link or button still covers the whole row (.row-go::after in phone.css): a tap anywhere on the row
  // opens it, as before, and a screen reader hears the name, then what it's for.)
  let rowN = 0;
  function row(r) {
    const go = r.href || r.button;
    const about = go && r.text ? `rw-${++rowN}` : "";
    const named = (r.title ? "" : r.text ? ` aria-label="${esc(r.text)}"` : "") + (r.card ? " data-content-card" : "");
    const name = `<b>${esc(r.title)}</b>`;
    const control = r.href ? `<a class="row-go" href="${esc(r.href)}"${about ? ` aria-describedby="${about}"` : ""}${named}>${name}</a>`
      : r.button ? `<button type="button" class="row-go" ${r.button}${about ? ` aria-describedby="${about}"` : ""}${named}>${name}</button>` : name;
    const inner = `${r.lead !== undefined ? `<span class="row-lead${r.dot ? " dot" : ""}">${r.lead}</span>` : `<span class="row-lead">${icon(r.icon || "next")}</span>`}<span class="row-main">${control}${r.text ? `<span${about ? ` id="${about}"` : ""}>${esc(r.text)}</span>` : ""}${r.html || ""}</span><span class="row-end">${r.end ?? ""}${r.href ? icon("next") : ""}</span>`;
    const style = r.color ? ` data-c="${esc(r.color)}"` : "";
    const cls = `row${go ? " tap" : ""}${r.color ? " edge" : ""}${r.cls ? ` ${r.cls}` : ""}`;
    return `<li><div class="${cls}"${style}>${inner}</div></li>`;
  }
  const list = (rows) => `<ul class="list">${rows.join("")}</ul>`;
  // (a row's colour, from data-c, set the only way the page's rules allow: in the script, not written inside)
  const COLORS = { rose: "#FF8CC6", magenta: "#FF5FA8", violet: "#C7A4FF", indigo: "#8C9BFF", blue: "#4CC9FF", teal: "#3DF5B8", green: "#7BE38A", amber: "#FFC069", orange: "#FF9A5C", red: "#FF6B81", grey: "#A9A3B5", gold: "#F2D9A0" };
  function paint(root) {
    for (const el of root.querySelectorAll("[data-c]")) el.style.setProperty("--c", COLORS[el.dataset.c] || el.dataset.c);
  }
  new MutationObserver(() => paint(document.body)).observe(document.body, { childList: true, subtree: true });
  // Fields: { label, name, type, value, required, placeholder, hint, rows, options: [[value, label]], attrs }
  function field(f) {
    const id = `f-${f.name}-${Math.random().toString(36).slice(2, 7)}`;
    const common = `id="${id}" name="${esc(f.name)}"${f.required ? " required" : ""}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ""}${f.attrs ? ` ${f.attrs}` : ""}`;
    const control = f.type === "textarea" ? `<textarea class="input" ${common} rows="${f.rows || 4}">${esc(f.value ?? "")}</textarea>`
      : f.type === "select" ? `<select class="input" ${common}>${(f.options || []).map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(f.value ?? "") ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`
      : `<input class="input" type="${f.type || "text"}" ${common} value="${esc(f.value ?? "")}"${f.type === "number" ? ' inputmode="decimal"' : ""}${f.type === "email" ? ' autocomplete="email"' : ""}>`;
    return `<label class="field" for="${id}"><span>${esc(f.label)}</span>${control}${f.hint ? `<small>${esc(f.hint)}</small>` : ""}</label>`;
  }
  const toggle = (f) => `<label class="switch"><span>${esc(f.label)}</span><input type="checkbox" role="switch" name="${esc(f.name)}"${f.checked ? " checked" : ""}></label>`;
  const choices = (f) => `<fieldset class="field"><legend>${esc(f.label)}</legend><div class="seg">${f.options.map(([v, l]) => `<label><input type="radio" name="${esc(f.name)}" value="${esc(v)}"${String(v) === String(f.value) ? " checked" : ""}>${esc(l)}</label>`).join("")}</div></fieldset>`;
  // (writing boxes grow with what's written, so nothing scrolls inside them)
  function grow(el) { el.style.setProperty("height", "auto"); el.style.setProperty("height", `${Math.max(el.scrollHeight + 2, 52)}px`); }
  document.addEventListener("input", (e) => {
    if (e.target.matches("textarea.input")) grow(e.target);
    const f = e.target.closest("form");
    if (f) f.classList.add("dirty");
  });
  new MutationObserver(() => { for (const t of document.querySelectorAll("textarea.input:not([data-grown])")) { t.dataset.grown = "1"; requestAnimationFrame(() => grow(t)); } }).observe(document.body, { childList: true, subtree: true });

  // A toast: a word that comes and goes
  let toastTimer = 0;
  // toast(text, bad, { action: "Undo", run }): with a button inside it that runs fn and hides the toast (it stays
  // up about 6.5 s so there's time to press it)
  function toast(text, bad = false, extra = null) {
    // (a sound for it, when sounds are on: something done, sent, deleted or gone wrong; and it goes on the list
    // of what you've been doing)
    sound(bad ? "error" : /\b(sent|posted|emailed|shared)\b/i.test(text) ? "send" : /\b(deleted|removed)\b/i.test(text) ? "remove" : "done");
    if (!bad) activity(text);
    toastEl.textContent = text;
    toastEl.classList.toggle("bad", bad);
    const act = extra && extra.action && typeof extra.run === "function";
    toastEl.classList.toggle("has-action", !!act);
    if (act) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "toast-action";
      b.textContent = extra.action;
      b.addEventListener("click", () => { clearTimeout(toastTimer); toastEl.hidden = true; try { extra.run(); } catch (err) { console.warn("Nova Phone:", err); } });
      toastEl.append(b);
    }
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), act ? 6500 : bad ? 4500 : 2600);
  }
  // A sheet from the bottom. confirm(): resolves true or false. choose(): the chosen value, or null.
  // (one sheet at a time: a sheet's own close never answers the next one, and a sheet opened over another
  // answers the first with nothing)
  let sheetAnswer = null;
  function openSheet(html, wire) {
    if (sheetAnswer) sheetAnswer(null);
    return new Promise((resolve) => {
      let answered = false;
      const answer = (v) => { if (answered) return; answered = true; if (sheetAnswer === answer) sheetAnswer = null; resolve(v); };
      sheetAnswer = answer;
      sheet.innerHTML = `<div class="sheet-in">${html}</div>`;
      const done = (v) => { sheet.onclose = null; if (sheet.open) sheet.close(); answer(v); };
      sheet.onclose = () => answer(null);
      sheet.onclick = (e) => { if (e.target === sheet) done(null); };
      wire(sheet, done);
      if (!sheet.open) sheet.showModal();
    });
  }
  const confirm = ({ title: t, text = "", ok = "OK", danger = false }) => openSheet(
    `<h2 class="sheet-title">${esc(t)}</h2>${text ? `<p class="sheet-text">${esc(text)}</p>` : ""}<div class="btns"><button type="button" class="btn wide ${danger ? "danger" : "main"}" data-yes>${esc(ok)}</button><button type="button" class="btn wide quiet" data-no>Cancel</button></div>`,
    (el, done) => { el.querySelector("[data-yes]").onclick = () => done(true); el.querySelector("[data-no]").onclick = () => done(false); },
  ).then((v) => v === true);
  const choose = ({ title: t, options }) => openSheet(
    `<h2 class="sheet-title">${esc(t)}</h2><div class="btns">${options.map(([v, l, tone]) => `<button type="button" class="btn wide${tone ? ` ${tone}` : ""}" data-v="${esc(v)}">${esc(l)}</button>`).join("")}<button type="button" class="btn wide quiet" data-no>Cancel</button></div>`,
    (el, done) => { el.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => done(b.dataset.v))); el.querySelector("[data-no]").onclick = () => done(null); },
  );
  const form = (html, wire) => openSheet(html, wire);

  // A button doing something: off while it works, its words saying so
  async function busy(btn, words, fn) {
    const was = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = words;
    try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = was; } }
  }

  // ---- Days, times and money, the studio's way ----
  const pad = (n) => String(n).padStart(2, "0");
  const localStamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const today = () => localStamp(new Date()).slice(0, 10);
  // (a date in words, "2026-10-23 09:00:00" from the database (UTC), or a number: seconds or milliseconds)
  const asDate = (v) => {
    if (!v) return null;
    if (typeof v === "number" || /^\d{9,13}$/.test(String(v))) { const n = Number(v); return new Date(n < 1e12 ? n * 1000 : n); }
    const s = String(v); const d = new Date(/^\d{4}-\d\d-\d\d \d/.test(s) ? s.replace(" ", "T") + "Z" : s); return isNaN(d) ? null : d;
  };
  function ago(v) {
    const d = asDate(v);
    if (!d) return "";
    const t = d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase());
    if (d.toDateString() === new Date().toDateString()) return t;
    if (Date.now() - d < 6 * 864e5 && d < new Date()) return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${t}`;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
  }
  const money = (p) => `£${((Number(p) || 0) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

  // Signed out: the sign-in, which comes back here after
  function signInCard(box, back = "") {
    box.innerHTML = `<div class="card"><p class="kicker">Nova Phone</p><h2 class="card-title">Sign in to carry on</h2><p class="muted">The same sign-in as Nova Desk.</p></div>
      <a class="btn main wide" href="#signin/${esc(back)}">Sign in</a>`;
  }

  // The service worker: Nova's files kept on the phone between visits (fetched again only when they change)
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {}));

  // Opened from the Home Screen: notifications tapped later open Nova Phone (the service worker asks "nova-home")
  if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) caches?.open("nova-home").then((c) => c.put("/home", new Response("phone"))).catch(() => {});
  // Shared into Nova Phone from another app (manifest share_target: /phone/?title=&text=&url=): a new note
  const shared = new URLSearchParams(location.search);
  if (["title", "text", "url"].some((k) => shared.has(k)) && !shared.has("open")) {
    const keep = new URLSearchParams([...shared].filter(([k]) => ["title", "text", "url"].includes(k)));
    history.replaceState(null, "", location.pathname + `#notes/share?${keep}`);
  }
  // A tapped notification that opened Nova Phone (/phone/?open=<Nova's address>): that place
  const opened = new URLSearchParams(location.search).get("open");
  if (opened) {
    history.replaceState(null, "", location.pathname + location.hash);
    load("notices.js").then(() => { location.hash = (window.NovaPhone.place && window.NovaPhone.place(opened)) || "#today"; }).catch(() => (location.hash = "#today"));
  }

  // The bar now, then the screen asked for (its code loads first)
  drawTiles();
  queueMicrotask(show);

  window.NovaPhone = {
    section, has: (id) => sections.has(id) || !!FILES[id], sectionOf, show, css, hash: hashText, badge, api, post, esc, icon, row, list, field, toggle, choices, empty, oops, skeleton, scroller,
    toast, confirm, choose, form, busy, today, localStamp, asDate, ago, money, initials, signInCard, paint, railFollow,
    // Nova Phone as a whole (the shell): sound(kind) plays one of Nova Phone's calm sounds when sounds are on;
    // look: the theme for Nova Phone and Nova Desk (look.js); options()/setOption(k, v): Nova Phone's own
    // settings; badges(): every tile's number; history(): the places you've been; activity(text?): what you've
    // been doing (adds one); me(): who's signed in, as last seen; refresh(): everything again; voice(): say what
    // to do; script(file): a file of Nova Phone's, run once; asset(path): one of Nova's shared files
    sound, get look() { return window.NovaPhoneLook || null; }, options, setOption, badges: () => ({ ...badges, today: badgeOf("today") }),
    history: () => stored(HIST, []), activity, me, script: load, count: (path, data) => watch(path, "GET", data), seen: () => ({ ...seen }), asset, installOffer: () => installOffer, clearInstallOffer: () => (installOffer = null),
    refresh: () => (window.NovaPhoneShell ? window.NovaPhoneShell.refresh() : ((drawn = ""), show())),
    voice: () => load("voice.js").then(() => window.NovaPhoneVoice.open()),
  };
})();
