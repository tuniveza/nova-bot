// Nova Phone: Portal, one tabbed dashboard (28 Oct 2026, the user: "change the 13 bubble buttons in nova portal to
// a tabbed dashboard", "no button tunneling; one button or put it on a dashboard with others where it makes sense",
// "I also don't want functionality that could be in one area spread out in different areas"). Eight tabs, two rows
// of four on a phone held upright, one row on its side, each with what's waiting in it; a tab draws its area right
// here, under the tabs, never somewhere else (#today/<tab>; Back and Forward work, and the old addresses of what's
// in them open the tab, phone.js MOVED):
//   Today        a greeting, today's calendar in words (on now, next, the free gaps, the moon, a special day), the
//                bookings today, Quests; Google and the Computer for admins
//   Inbox        the enquiries, New / Open / Waiting / Done / Spam / All in place, the search, saved replies (inbox.js)
//   Website bot  everything about NovaBot on the website: the chats, the facts it learned (bot.js)
//   Alerts       booking changes waiting for approval on top, then every alert (inbox.js)
//   Bookings     Booking tools (week, month, the picked day, free slots; bookings.js) and what's coming up
//   Clients      the clients (clients.js)
//   Money        owed, overdue, this month in and out (the Invoicer itself is its own tile)
//   Outreach     Campaigns, One-to-one, Social and the Funnel, side by side: their count, a line and the latest
//                few, a tap on a line opening that very thing, the name opening the whole list to write in
// One screen: what's more than fits goes into pages (‹ 1 / 3 ›, or a swipe), never a box that scrolls inside.
// Fast (ns CLAUDE.md 2e): what a tab needs is asked for at once and kept 30 s; what's come in a moment later is
// drawn, the rest keeps its room (nothing jumps) and fills in by itself. Hold the Nova tile to read it all again.
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, api, money, today } = N;
  const A = "/app/api/";

  // ---- Reading: the same addresses the sections use, kept for 30 s so a redraw doesn't ask again ----
  const cache = new Map();
  function get(path) {
    const was = cache.get(path);
    if (was && Date.now() - was.at < 30000) return was.p;
    const p = api(path.startsWith("/") ? path : A + path);
    cache.set(path, { at: Date.now(), p });
    p.catch(() => cache.delete(path));
    return p;
  }
  // (a promise whose outcome can be looked at straight away: done, v or e)
  const track = (p) => { const s = { done: false }; s.p = Promise.resolve(p).then((v) => { s.done = true; s.v = v; }, (e) => { s.done = true; s.e = e; }); return s; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- Words (Nova Desk's) ----
  const UK = "Europe/London";
  // (formatters made once: the diary can hold thousands of bookings)
  const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: UK, year: "numeric", month: "2-digit", day: "2-digit" });
  const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: UK, hour: "numeric", minute: "2-digit", hour12: true });
  const dayKey = (d) => DAY.format(d);
  // (times people read are 12-hour: "9:05 am")
  const hhmm = (d) => CLOCK.format(d).replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase());
  const hm12 = (t) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")}\u00a0${h % 24 < 12 ? "am" : "pm"}`; };
  const dayWord = (d) => (dayKey(d) === dayKey(new Date()) ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: UK }));
  // (the booking feed's "20261022T131500Z", or anything N.asDate reads)
  const when = (v) => { const m = String(v || "").match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : N.asDate(v); };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
  function since(v) {
    const d = N.asDate(v);
    if (!d) return "";
    const m = Math.round((Date.now() - d) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const days = Math.round(h / 24);
    return days === 1 ? "yesterday" : `${days} days ago`;
  }
  const bookingName = (b) => [b.session, b.name].filter(Boolean).join(" · ") || "Booking";
  const STATUS = { draft: "Draft", pending: "Waiting", pending_approval: "Waiting for approval", waiting: "Waiting", approved: "Approved", scheduled: "Scheduled", sending: "Sending", sent: "Sent", posted: "Posted", partly_posted: "Partly posted", by_hand: "To post by hand", rejected: "Rejected", failed: "Didn't go", cancelled: "Cancelled" };
  const statusWord = (s) => STATUS[s] || String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const hello = () => { const h = new Date().getHours(); return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; };
  const isAdmin = (me) => me?.staff?.role === "admin";

  // ---- What each tile says: { big, small, rows: [{ main, side, href, pill }], empty } ----
  // [id, name, the section it opens, rows it can have (its room is kept while it loads), admins only]
  const TILES = [
    { id: "today", name: "Bookings today", href: "#today/bookings", rows: 4, async fill() {
      const cal = await get("calendar");
      const now = dayKey(new Date());
      const list = cal.setUp ? (cal.bookings || []).map((b) => ({ b, at: when(b.start) })).filter((x) => x.at && dayKey(x.at) === now).sort((a, z) => a.at - z.at) : [];
      return {
        big: `${plural(list.length, "booking")} today`,
        small: cal.setUp ? "" : "The booking calendar isn't connected",
        rows: list.slice(0, 4).map(({ b, at }) => ({ main: bookingName(b), side: hhmm(at), href: `#today/bookings/${now}` })),
        more: list.length > 4 ? { text: `+${list.length - 4} more today`, href: `#today/bookings/${now}` } : null,
        empty: "Nothing booked today.",
      };
    } },
    { id: "calendar", name: "Coming up", href: "#today/bookings", rows: 4, async fill() {
      const d = await get("calendar");
      if (!d.setUp) return { big: "Not set up", small: "The booking calendar isn't connected", rows: [], empty: "" };
      const now = Date.now();
      const next = (d.bookings || []).map((b) => ({ b, at: when(b.start) })).filter((x) => x.at && x.at.getTime() >= now - 3600000).sort((a, z) => a.at - z.at);
      const todayN = next.filter((x) => dayKey(x.at) === dayKey(new Date())).length;
      return {
        big: `${todayN} today`,
        small: `${plural(next.length, "booking")} coming up`,
        rows: next.slice(0, 4).map(({ b, at }) => ({ main: bookingName(b), side: `${dayWord(at)} ${hhmm(at)}`, href: `#today/bookings/${dayKey(at)}` })),
        empty: "Nothing booked ahead.",
      };
    } },
    { id: "money", name: "Money", href: "#money", rows: 4, async fill() {
      const d = await get("money");
      const s = d.summary || {};
      const rows = [];
      if (s.owed) rows.push({ main: `Owed: ${plural(s.owed.count || 0, "invoice")}`, side: money(s.owed.pence), href: "#money" });
      if (s.overdue) rows.push({ main: `Overdue: ${plural(s.overdue.count || 0, "invoice")}`, side: money(s.overdue.pence), href: "#money?filter=overdue", pill: s.overdue.count ? "To chase" : "" });
      if (s.month) rows.push({ main: "In this month", side: money(s.month.inPence), href: "#money" });
      if (s.month) rows.push({ main: "Out this month", side: money(s.month.outPence), href: "#money" });
      const waiting = (s.waitingApproval || 0) + (s.unconfirmedExpenses || 0);
      return { over: s.overdue || {}, big: s.owed ? money(s.owed.pence) : "–", small: waiting ? `owed · ${waiting} waiting for approval` : "owed", rows, empty: "" };
    } },
    { id: "campaigns", name: "Campaigns", href: "#outreach", rows: 2, async fill() {
      const d = await get("campaigns");
      const list = d.campaigns || [];
      const a = d.audiences || {};
      return {
        big: plural(list.length, "campaign"),
        small: `${a.everyone || 0} can be emailed (${a.fans || 0} fans, ${a.clients || 0} clients)`,
        rows: list.slice(0, 4).map((c) => ({ main: c.subject || "(No subject)", side: statusWord(c.status), href: `#outreach/campaign/${c.id}` })),
        empty: "No campaigns yet.",
      };
    } },
    { id: "one", name: "One-to-one", href: "#outreach/one", rows: 2, async fill() {
      const d = await get("outreach");
      const list = d.outreach || [];
      const waiting = list.filter((o) => o.status === "pending_approval" || o.status === "draft").length;
      return {
        big: `${waiting} waiting`,
        small: d.canDecide ? "Yours to approve" : "An admin approves these",
        rows: list.slice(0, 4).map((o) => ({ main: `${o.subject || "(No subject)"}${o.toName || o.toEmail ? ` · ${o.toName || o.toEmail}` : ""}`, side: statusWord(o.status), href: `#outreach/one/${o.id}` })),
        empty: "No one-to-one emails yet.",
      };
    } },
    { id: "social", name: "Social", href: "#outreach/social", rows: 2, async fill() {
      const d = await get("social");
      const on = d.connected && typeof d.connected === "object" ? Object.entries(d.connected).filter(([, v]) => v).map(([k]) => k[0].toUpperCase() + k.slice(1)) : [];
      return {
        big: plural((d.posts || []).length, "post"),
        small: on.length ? `Connected: ${on.join(", ")}` : d.connected === true ? "Connected to Meta" : "Not connected to Meta yet: posts wait to be posted by hand",
        rows: (d.posts || []).slice(0, 4).map((p) => ({ main: String(p.text || p.caption || p.body || "A post").split("\n")[0], side: statusWord(p.status), href: `#outreach/social/${p.id}` })),
        empty: "No posts yet.",
      };
    } },
    { id: "funnel", name: "Funnel", href: "#outreach/funnel", rows: 2, async fill() {
      const d = await get("funnel");
      const c = d.counts || {};
      const t = d.today || {};
      const f = "#outreach/funnel";
      return {
        big: `${plural(c.emailed || c.sent || 0, "email")} sent`,
        small: `${t.sent || 0} of ${t.limit ?? t.cap ?? 0} today${d.settings && d.settings.paused ? " · paused" : ""}`,
        rows: [{ main: `${c.pending || 0} waiting to be written or approved · ${c.warming || 0} warming up`, href: f }, { main: `${c.replied || 0} replied · ${c.bounced || 0} bounced or rejected`, href: f }],
        empty: "",
      };
    } },
    { id: "quests", name: "Quests", href: "#quests", rows: 4, async fill() {
      const d = await get("quests");
      const st = d.state || {};
      const cur = st.current && (st.current.title || st.current.name);
      const next = (Array.isArray(st.next) ? st.next : []).filter((q) => q && (q.title || q.name));
      const all = Array.isArray(st.quests) ? st.quests : [];
      const to = (q) => (q.id ? `#quests/quest/${encodeURIComponent(q.id)}` : "#quests");
      return {
        big: cur ? "On now" : plural(all.length, "quest"),
        small: cur || (d.online ? "Nothing on right now" : "Nova Agent's plan isn't reachable just now"),
        rows: [...(cur ? [{ main: cur, side: "now", href: to(st.current) }] : []), ...next.map((q) => ({ main: q.title || q.name, side: "next", href: to(q) }))].slice(0, 4),
        empty: "Nothing planned next.",
      };
    } },
    { id: "google", name: "Google", href: "#google", rows: 1, admin: true, async fill() {
      const d = await get("google");
      const on = (d.parts || []).filter((p) => p.on).length;
      return {
        big: d.connected ? "Connected" : "Not connected",
        small: d.connected ? d.account || "" : d.needsReconnect ? "Needs connecting again" : "Connect it in Google",
        rows: [{ main: `${on} of ${(d.parts || []).length} parts on`, side: "", href: "#google" }],
        empty: "",
      };
    } },
    { id: "desk", name: "Computer", href: "#computer", rows: 3, admin: true, async fill() {
      const d = await get("desk");
      const v = d.vps || {};
      const pct = (x, used) => (x && x.usedPct != null ? `${Math.round(x.usedPct)}%` : x && x.percent != null ? `${Math.round(x.percent)}%` : used != null && isFinite(used) ? `${Math.round(used)}%` : "");
      const part = (x) => (x && x.total ? ((x.total - (x.free ?? x.available ?? x.total)) / x.total) * 100 : null);
      const cpu = v.cpu && Array.isArray(v.cpu.load) && v.cpu.count ? (v.cpu.load[0] / v.cpu.count) * 100 : null;
      return {
        big: v.reachable ? "Running" : "Can't reach it",
        small: v.lastBackup ? `Last backup ${since(v.lastBackup)}` : "",
        rows: [["Processor", pct(v.cpu, cpu)], ["Memory", pct(v.memory, part(v.memory))], ["Disk", pct(v.disk, part(v.disk))]].filter((r) => r[1]).map(([main, side]) => ({ main, side, href: "#computer" })),
        empty: "",
      };
    } },
  ];

  // ---- Drawing a tile ----
  // (a row's words are what's in it, an enquiry's first words, an alert, a booking: content, not a button's name,
  // so they wrap rather than hide, like Calendar's note cards: data-content-card. 24 Oct 2026, the user: "can
  // shared/rules.js just be smartly integrated back into the base code for all of this".)
  function rowHtml(r, t) {
    return `<li><a class="today-row" data-content-card href="${esc(r.href || t.href)}"><span class="today-main">${esc(r.main)}${r.pill ? ` <span class="pill warn">${esc(r.pill)}</span>` : ""}</span>${r.side ? `<span class="today-side">${esc(r.side)}</span>` : ""}</a></li>`;
  }
  const head = (t, n) => `<a class="today-head" href="${esc(t.href)}"><span class="today-name">${esc(t.name)}</span>${n ? `<b class="pill">${esc(n)}</b>` : ""}<span class="today-open">Open ${icon("next")}</span></a>`;
  function inner(t, s) {
    if (!s || !s.done) return `${head(t)}<div class="today-wait" aria-label="Loading"><i></i><i></i>${"<i></i>".repeat(t.rows)}</div>`;
    if (s.e) return `${head(t)}<p class="today-empty">${esc(s.e.signIn ? "Sign in again to see this." : `Couldn't load this just now: ${s.e.message || ""}`)}</p>`;
    const d = s.v;
    const top = d.big || d.small ? `<p class="today-top">${d.big ? `<b class="today-big">${esc(d.big)}</b>` : ""}${d.small ? `<span class="today-small">${esc(d.small)}</span>` : ""}</p>` : "";
    const rows = d.rows && d.rows.length ? `<ul class="today-rows">${d.rows.slice(0, Math.max(t.rows, 1)).map((r) => rowHtml(r, t)).join("")}${d.more ? rowHtml({ main: d.more.text, href: d.more.href }, t) : ""}</ul>` : d.empty ? `<p class="today-empty">${esc(d.empty)}</p>` : "";
    return `${head(t)}${top}${rows}${d.foot || ""}`;
  }
  const tileHtml = (t, s) => `<section class="card today-tile" data-tile="${t.id}"${s && s.done ? "" : ` data-wait="${t.rows}"`} aria-label="${esc(t.name)}">${inner(t, s)}</section>`;
  // (a tile that came in late: drawn where its room was kept; while it's on screen it keeps that height, so
  // nothing under it moves)
  function fillLate(box, t, s) {
    const el = box.querySelector(`[data-tile="${t.id}"]`);
    if (!el) return;
    if (s.v === SKIP || (s.v && s.v.hideWhenNone)) { el.remove(); return; }
    const r = el.getBoundingClientRect();
    if (el.isConnected && r.top < innerHeight && r.bottom > 0) el.style.setProperty("min-height", `${Math.round(r.height)}px`);
    el.removeAttribute("data-wait");
    el.innerHTML = inner(t, s);
  }
  const SKIP = Symbol("not for you");

  // ---- Today's calendar, in words (Calendar's own sentences when calendar.js gives them) ----
  const stampDate = (s) => (s.endsWith("T24:00") ? new Date(new Date(`${s.slice(0, 10)}T00:00`).getTime() + 864e5) : new Date(s));
  const minsBetween = (a, b) => Math.round((stampDate(b) - stampDate(a)) / 60000);
  const titleOf = (e) => (e.type === "booking" ? [e.item.session, e.item.name].filter(Boolean).join(" · ") || "Booking" : e.item.title || (e.type === "day" ? "Day card" : "(No title)"));
  function sentences(d, list) {
    const now = N.localStamp(new Date());
    const timed = list.filter((e) => !e.allDay).sort((a, b) => a.start.localeCompare(b.start));
    const allDay = list.filter((e) => e.allDay);
    if (!list.length) return ["Nothing on today: the day is yours."];
    const out = [];
    const clip = (e, edge) => (edge === "start" ? (e.start.slice(0, 10) < d ? `${d}T00:00` : e.start) : e.end.slice(0, 10) > d ? `${d}T24:00` : e.end);
    const hm = (s) => (s.endsWith("T24:00") ? "midnight" : hm12(s.slice(11, 16)));
    const and = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
    if (timed.length) {
      const first = timed[0];
      const last = timed.reduce((a, b) => (clip(b, "end") > clip(a, "end") ? b : a));
      out.push(timed.length === 1 ? `<b>${esc(titleOf(first))}</b>, ${hm(clip(first, "start"))} to ${hm(clip(first, "end"))}.` : `Starts with <b>${esc(titleOf(first))}</b> at ${hm(clip(first, "start"))}; finishes with <b>${esc(titleOf(last))}</b> at ${hm(clip(last, "end"))}.`);
      const gaps = [];
      let end = clip(first, "end");
      for (const e of timed.slice(1)) {
        const s0 = clip(e, "start");
        if (s0 > end && minsBetween(end, s0) >= 30) gaps.push(`${hm(end)}–${hm(s0)}`);
        if (clip(e, "end") > end) end = clip(e, "end");
      }
      if (timed.length > 1) out.push(gaps.length ? `Free ${and(gaps)}.` : "Back to back, no gaps.");
    }
    if (allDay.length) out.push(`All day: ${esc(and(allDay.map(titleOf)))}.`);
    if (timed.length) {
      const on = timed.find((e) => e.start <= now && clip(e, "end") > now);
      const next = timed.find((e) => e.start > now);
      if (on) out.push(`On now: <b>${esc(titleOf(on))}</b>, until ${hm(clip(on, "end"))}.`);
      if (next) {
        const m = minsBetween(now, next.start);
        const soon = m < 60 ? `in ${m} minute${m === 1 ? "" : "s"}` : m < 120 ? `in an hour${m % 60 >= 10 ? ` and ${m % 60} minutes` : ""}` : `in about ${Math.round(m / 60)} hours`;
        out.push(`Next: <b>${esc(titleOf(next))}</b> ${soon}.`);
      } else if (!on) out.push("That's everything for today.");
    }
    return out;
  }
  // (calendar.js gives { sentences: [{ html, text }] }; a string, a list or { html | lines } are read too)
  function theirSentences(d) {
    try {
      const s = N.cal.summary(d);
      if (!s) return null;
      if (typeof s === "string") return [s];
      if (Array.isArray(s)) return s.map(String);
      if (s.html) return [s.html];
      if (Array.isArray(s.lines)) return s.lines.map(String);
      if (Array.isArray(s.sentences)) return s.sentences.map((x) => (typeof x === "string" ? x : x.html || esc(x.text || "")));
    } catch (e) { console.warn("Nova Phone: Calendar's summary", e); }
    return null;
  }
  function moonLine(d) {
    try {
      const m = N.cal.moon?.(d);
      if (!m) return "";
      if (typeof m === "string") return esc(m);
      if (m.words || m.text || m.line) return esc(m.words || m.text || m.line);
      return esc(m.principal ? `${m.principal}${m.fullName ? ` · ${m.fullName}` : ""}` : `${m.name || "Moon"}${m.illumination != null ? ` · ${Math.round(m.illumination * 100)}% lit` : ""}`);
    } catch (e) { return ""; }
  }
  function specialLine(d) {
    try {
      const s = N.cal.special?.(d);
      const list = (Array.isArray(s) ? s : s ? [s] : []).map((x) => (typeof x === "string" ? x : x && (x.name || x.title || x.label))).filter(Boolean);
      return list.length ? esc(list.join(" · ")) : "";
    } catch (e) { return ""; }
  }
  const calHead = `<a class="today-head" href="#calendar/day/${today()}"><span class="today-name">Today's calendar</span><span class="today-open">Calendar ${icon("next")}</span></a>`;
  function calendarInner(s, google) {
    const d = today();
    if (s.done && !s.e && N.cal) {
      const list = N.cal.day(d);
      const say = theirSentences(d) || sentences(d, list);
      const moon = moonLine(d), special = specialLine(d);
      const meet = list.filter((e) => e.item && e.item.meetUrl);
      return `${calHead}<div class="today-say">${say.map((x) => (/^\s*</.test(x) ? x : `<p>${x}</p>`)).join("")}</div>
        ${special || moon ? `<p class="today-sky">${special ? `<span>${icon("star")}${special}</span>` : ""}${moon ? `<span>${icon("moon")}${moon}</span>` : ""}</p>` : ""}
        ${list.length ? N.list(list.map(N.cal.row)) : `<a class="btn wide" href="#calendar/new/${d}">${icon("plus")} Add a note card</a>`}
        ${meet.length ? `<ul class="today-rows">${meet.map((e) => `<li><a class="today-row today-meetrow" data-content-card href="${esc(e.item.meetUrl)}" target="_blank" rel="noopener"><span class="today-main">${icon("play")} Join on Meet ↗<small>${esc(e.item.title || "")}${e.allDay ? "" : ` · ${esc(hm12(e.start.slice(11, 16)))}`}</small></span></a></li>`).join("")}</ul>` : ""}`;
    }
    // (Calendar's code isn't here, or its cards didn't load: Nova's and Google Calendar's events from Nova Bot)
    if (s.done && google.done && google.v) {
      const ev = google.v.events || [];
      return `${calHead}${ev.length ? `<ul class="today-rows">${ev.map((e) => `<li><div class="today-row today-ev"><span class="today-main">${esc(e.title)}<small>${esc([e.from === "Google Calendar" ? "Google Calendar" : "", e.location].filter(Boolean).join(" · "))}</small></span><span class="today-side">${esc(e.allDay ? "All day" : `${hm12(e.start)}–${hm12(e.end)}`)}</span></div>${e.meetUrl ? `<a class="today-row today-meetrow" href="${esc(e.meetUrl)}" target="_blank" rel="noopener"><span class="today-main">${icon("play")} Join on Meet ↗</span></a>` : ""}</li>`).join("")}</ul>` : `<p class="today-empty">Nothing on today: the day is yours.</p>`}
        <a class="btn wide" href="#calendar/new/${d}">${icon("plus")} Add a note card</a>`;
    }
    if (s.done && google.done) return `${calHead}<p class="today-empty">Today's calendar didn't load just now.</p>`;
    return `${calHead}<div class="today-wait" aria-label="Loading"><i></i><i></i><i></i><i></i></div>`;
  }

  // ---- The tabs: [id, name, shorter name for a tight row, its tile drawing] ----
  const TABS = [
    { id: "today", name: "Today" },
    { id: "inbox", name: "Inbox" },
    { id: "bot", name: "Website bot", short: "Bot" },
    { id: "alerts", name: "Alerts" },
    { id: "bookings", name: "Bookings" },
    { id: "clients", name: "Clients" },
    { id: "money", name: "Money" },
    { id: "outreach", name: "Outreach" },
  ];
  const TILE_TABS = { today: ["today", "quests", "cal", "google", "desk"], money: ["money"], outreach: ["campaigns", "one", "social", "funnel"], bookings: ["calendar"] };
  const tabHref = (id) => (id === "today" ? "#today" : `#today/${id}`);

  // ---- What's waiting in each tab (the same numbers as the tiles' badges), kept between draws so a tab's number
  // is there at once and only changes when it does ----
  const counts = {};
  const seenAlert = () => { try { return Number(localStorage.getItem("nova-seen-alert")) || 0; } catch (e) { return 0; } };
  const MEM = { headers: { "X-Nova-App": "index" }, cache: "no-store" };
  function countAll(box) {
    const set = (id, n) => {
      counts[id] = n || 0;
      for (const el of document.querySelectorAll(`.pt-n[data-n="${id}"]`)) { el.textContent = n > 99 ? "99+" : String(n || 0); el.hidden = !n; }
      for (const a of document.querySelectorAll(`.pt-tab[data-tab="${id}"]`)) a.setAttribute("aria-label", `${TABS.find((t) => t.id === id).name}${n ? `, ${n} waiting` : ""}`);
    };
    const when_ = (p, fn) => p.then(fn, () => {});
    when_(get("enquiries"), (d) => set("inbox", d.newCount || (d.counts || {}).new || 0));
    const chats = get("conversations"), facts = memPending();
    Promise.allSettled([chats, facts]).then(([c, f]) => set("bot", (c.status === "fulfilled" ? c.value.needsPerson || 0 : 0) + (f.status === "fulfilled" ? f.value : 0)));
    Promise.allSettled([get("notifications"), get("booking-actions")]).then(([n, a]) => {
      const seen = seenAlert();
      set("alerts", (n.status === "fulfilled" ? (n.value.notifications || []).filter((x) => Number(x.id) > seen).length : 0) + (a.status === "fulfilled" ? (a.value.actions || []).filter((x) => x.status === "pending").length : 0));
    });
    when_(get("calendar"), (d) => { const now = dayKey(new Date()); set("bookings", d.setUp ? (d.bookings || []).filter((b) => { const at = when(b.start); return at && dayKey(at) === now; }).length : 0); });
    when_(get("money"), (d) => { const m = d.summary || {}; set("money", ((m.overdue && m.overdue.count) || 0) + (d.canDecide ? m.waitingApproval || 0 : 0)); });
    Promise.allSettled([get("campaigns"), get("outreach"), get("social"), get("funnel")]).then(([c, o, so, f]) => {
      const v = (r) => (r.status === "fulfilled" ? r.value : {});
      set("outreach", (v(c).campaigns || []).filter((x) => x.status === "pending_approval").length + (v(o).outreach || []).filter((x) => x.status === "pending_approval").length
        + (v(so).posts || []).filter((x) => x.status === "pending_approval" || x.status === "manual").length + (v(f).canDecide ? (v(f).prospects || []).filter((x) => x.step === "approve").length : 0));
    });
    if (N.cal) N.cal.load().then(() => set("today", N.cal.day(today()).length), () => {});
    void box;
  }
  // (facts NovaBot learned from the chats, waiting for a yes: the Website bot tab's)
  function memPending() {
    const was = cache.get("mem");
    if (was && Date.now() - was.at < 30000) return was.p;
    const p = api("/app/api/memory/pending", MEM).then((r) => (Array.isArray(r.pending) ? r.pending.filter((x) => /novabot/i.test(String(x.source_app || ""))).length : 0));
    cache.set("mem", { at: Date.now(), p });
    p.catch(() => cache.delete("mem"));
    return p;
  }
  function tabsHtml(on) {
    return `<nav class="pt-tabs" aria-label="Portal">${TABS.map((t) => {
      const n = counts[t.id] || 0;
      return `<a class="pt-tab" href="${tabHref(t.id)}" data-tab="${t.id}" aria-label="${esc(t.name)}${n ? `, ${n} waiting` : ""}"${t.id === on ? ' aria-current="page"' : ""}><span class="pt-name" aria-hidden="true">${esc(t.name)}</span>${t.short ? `<span class="pt-short" aria-hidden="true">${esc(t.short)}</span>` : ""}<b class="pt-n" data-n="${t.id}" aria-hidden="true"${n ? "" : " hidden"}>${n > 99 ? "99+" : n}</b></a>`;
    }).join("")}</nav>`;
  }
  // A row of tabs too tight for its names, step by step, never cut: smaller names, then the shorter ones
  function fitTabs(nav) {
    if (!nav || !nav.isConnected) return;
    nav.classList.remove("tight", "short");
    const over = () => [...nav.querySelectorAll(".pt-tab")].some((a) => { const n = a.querySelector(nav.classList.contains("short") && a.querySelector(".pt-short") ? ".pt-short" : ".pt-name"); return n && n.scrollWidth > a.clientWidth - 6; });
    for (const step of ["tight", "short"]) { if (!over()) break; nav.classList.add(step); }
  }

  // ---- One screen: the tabs' names fitted as it changes; what doesn't fit scrolls in the screen's area under the
  // tabs (phone.js scrollArea; the user, 29 Oct 2026: "the navigation arrows and number are on all the apps … I
  // don't like them") ----
  let watchBody = null, fitSoon = 0, onResize = null;
  function watch(box) {
    watchBody?.disconnect();
    const again = () => { cancelAnimationFrame(fitSoon); fitSoon = requestAnimationFrame(() => { if (box.isConnected) fitTabs(box.querySelector(".pt-tabs")); else stop(); }); };
    const stop = () => { watchBody?.disconnect(); watchBody = null; if (onResize) removeEventListener("resize", onResize); onResize = null; };
    // (a tab's count coming in changes its name's width: fitted again, once a frame at most)
    watchBody = new MutationObserver(again);
    watchBody.observe(box.querySelector(".pt-tabs"), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
    if (onResize) removeEventListener("resize", onResize);
    onResize = again;
    addEventListener("resize", onResize);
    document.fonts?.ready.then(again);
    again();
  }

  // ---- Today at a glance (the Today tab's first page): the calendar, the bookings and Quests, a line each; a tap
  // opens that day in Calendar, the Bookings tab on today, Quests. The tiles with everything follow. ----
  const clip = (t, n) => { const x = String(t || "").replace(/\s+/g, " ").trim(); return x.length > n ? `${x.slice(0, n - 1).replace(/\s+\S*$/, "")}…` : x; };
  const plain = (h) => String(h).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  function glanceHtml(jobs, cal, google) {
    const v = (id) => { const j = jobs.find((x) => x.t.id === id); return j && j.s.done && !j.s.e && j.s.v !== SKIP ? j.s.v : null; };
    const d = today();
    let calText = "Today's calendar is on its way…";
    if (cal.done && !cal.e && N.cal) {
      const say = (theirSentences(d) || sentences(d, N.cal.day(d))).map(plain);
      const now = say.filter((x) => /^(On now|Next)/.test(x));
      calText = clip((now.length ? now : say)[0] || "", 60);
    } else if (google.done && google.v) {
      const ev = google.v.events || [];
      calText = ev.length ? `${plural(ev.length, "thing")} on today: ${ev.slice(0, 2).map((e) => `${e.allDay ? "all day" : hm12(e.start)} ${e.title}`).join(", ")}${ev.length > 2 ? "…" : ""}` : "Nothing on today: the day is yours.";
    } else if (cal.done && google.done) calText = "Today's calendar didn't load just now.";
    const b = v("today"), q = v("quests");
    const bText = b ? (b.rows.length ? clip(`${b.big}: ${b.rows.map((r) => `${r.side} ${r.main}`).join(", ")}`, 56) : b.small || b.empty) : "On their way…";
    const qText = q ? (q.rows.length ? clip(q.rows.slice(0, 2).map((r) => `${r.side === "now" ? "Now" : "Next"}: ${r.main}`).join(" · "), 70) : clip(q.small, 70)) : "On their way…";
    return `<ul class="list pt-glance" aria-label="Today at a glance">${[
      N.row({ href: `#calendar/day/${d}`, icon: "calendar", title: "Calendar", text: calText }),
      N.row({ href: `#today/bookings/${d}`, icon: "clock", title: "Bookings", text: bText }),
      N.row({ href: "#quests", icon: "quests", title: "Quests", text: qText }),
    ].join("")}</ul>`;
  }

  // ---- Today's own tab: the greeting, today at a glance, then today's calendar and the tiles for today ----
  async function drawToday(body, ui, ids) {
    // Everything asked for at once (the admins' tiles once it's known who's here)
    const me = track(get("/auth/me"));
    const tiles = TILES.filter((t) => ids.includes(t.id)).sort((a, z) => ids.indexOf(a.id) - ids.indexOf(z.id));
    const jobs = tiles.map((t) => ({ t, s: track(t.admin ? me.p.then(() => (isAdmin(me.v) ? t.fill() : SKIP)) : t.fill()) }));
    const withCal = ids.includes("today");
    const calP = withCal ? (N.cal ? N.cal.load() : Promise.reject(new Error("Calendar's code isn't here"))) : Promise.resolve(null);
    const cal = track(calP);
    // (Calendar's cards didn't come: Nova's and Google Calendar's events from Nova Bot instead)
    const google = track(calP.then(() => null, (e) => (e.signIn ? null : get("google/today"))));
    await Promise.race([Promise.all([me.p, cal.p, google.p, ...jobs.map((j) => j.s.p)]), wait(900)]);
    if (me.done && me.e && me.e.signIn) throw me.e;
    if (cal.done && cal.e && cal.e.signIn) throw cal.e;
    const name = me.v?.staff?.display_name ? `, ${me.v.staff.display_name.split(" ")[0]}` : "";
    body.innerHTML = `${withCal ? `<p class="pt-hello"><b>${hello()}${esc(name)}</b> <span>${esc(new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }))}</span></p>${glanceHtml(jobs, cal, google)}` : ""}
      <div class="pt-sub pt-tiles">
        ${ids.map((id) => {
          if (id === "cal") return withCal ? `<section class="card today-tile today-cal" data-tile="cal"${google.done ? "" : ' data-wait="4"'} aria-label="Today's calendar">${calendarInner(cal, google)}</section>` : "";
          const j = jobs.find((x) => x.t.id === id);
          return !j || (j.s.done && (j.s.v === SKIP || (j.s.v && j.s.v.hideWhenNone))) ? "" : tileHtml(j.t, j.s);
        }).join("")}
      </div>`;
    const glance = () => { const g = body.querySelector(".pt-glance"); if (g) g.outerHTML = glanceHtml(jobs, cal, google); };
    for (const { t, s } of jobs) if (!s.done) s.p.then(() => { fillLate(body, t, s); if (withCal) glance(); });
    if (withCal && !google.done) google.p.then(() => {
      glance();
      const el = body.querySelector('[data-tile="cal"]');
      if (!el) return;
      el.removeAttribute("data-wait");
      el.innerHTML = calendarInner(cal, google);
    });
    void ui;
  }

  N.section({
    id: "today",
    name: "Today",
    tile: "portal",
    // (a tab drawn in place: the one on screen stays until the next is ready, phone.js)
    inPlace: true,
    async draw(box, path, ui) {
      const [want, ...rest] = path;
      const tab = TABS.find((t) => t.id === want) || TABS[0];
      ui.title(tab.id === "today" ? "Today" : tab.name);
      // (Refresh: what this tab shows read again; hold the Nova tile, phone.js)
      ui.action({ icon: "refresh", label: "Refresh everything", run: () => { cache.clear(); N.show(); } });
      await N.css("today.css");
      countAll(box);
      box.innerHTML = `${tabsHtml(tab.id)}<div class="pt-body" data-tab-body="${tab.id}"></div>`;
      const body = box.querySelector(".pt-body");
      // (upright the tabs are one sliding row: the tab you're on is slid to the middle, without moving the page)
      { const nav = box.querySelector(".pt-tabs"), on = nav && nav.querySelector('[aria-current="page"]'); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2); }
      // (a tap on a tab lights it at once; the tab comes as soon as it's ready)
      box.querySelector(".pt-tabs").addEventListener("click", (e) => {
        const a = e.target.closest(".pt-tab");
        if (!a) return;
        for (const x of box.querySelectorAll(".pt-tab")) (x === a ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current"));
      });
      // (what's drawn in the tab: its title and its one action in the title bar; Back goes to the tab's own list)
      const inner = { title: (t) => ui.title(t), back: () => ui.back(tabHref(tab.id)), action: (a) => ui.action(a), token: ui.token };
      try {
        if (TILE_TABS[tab.id] && tab.id !== "bookings") await drawToday(body, ui, TILE_TABS[tab.id]);
        else if (tab.id === "inbox") { await N.css("inbox.css"); await N.inbox.drawEnquiries(body, rest[0], inner); }
        else if (tab.id === "alerts") { await N.css("inbox.css"); await N.inbox.drawAlertsTab(body, rest, inner); }
        else if (tab.id === "bookings") {
          body.innerHTML = `<div class="pt-sub" data-sub="tools"></div><div class="pt-sub" data-sub="tiles"></div>`;
          const s = await N.sectionOf("bookings");
          await Promise.all([s.draw(body.querySelector('[data-sub="tools"]'), rest, inner), drawToday(body.querySelector('[data-sub="tiles"]'), ui, TILE_TABS.bookings)]);
        } else {
          const s = await N.sectionOf(tab.id);
          await s.draw(body, rest, inner);
        }
      } catch (err) {
        if (err.signIn) throw err;
        console.warn("Nova Phone:", err);
        body.innerHTML = N.oops(err, true);
      }
    },
    // (on screen now: the tabs' names fitted, then pages for what doesn't fit, again whenever it changes)
    shown(box) { watch(box); },
  });
})();
