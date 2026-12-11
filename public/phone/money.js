// Nova Phone: Money, everything Nova Desk's Invoicer and Portal → Money do, made for the phone.
//   Invoices   owed (on how many), overdue and this month; the list by where each invoice is (deposit, balance,
//              overdue, paid, to approve, removed), searched as you type, a dot where a reminder or receipt waits;
//              a new invoice from the studio's services, with a live preview as you type
//   An invoice in three steps, tabs at its top: Create (its form), Look, Send (STEPS below); the invoice itself, drawn as the client gets it (its card and Monzo buttons at every stage), at the
//              stage chosen, with where it really is now and what's due now; its PDF (in its look, with the note);
//              its page on its own; its email (subject and words to change, seen as the client gets it, copied)
//              and what Send does now (approve and email, queue a reminder or the receipt,
//              approve the waiting one, reject); its notes and look (saved on it); record a payment; change it;
//              share it yourself (the message to change first); remove it; its history
//   Expenses   by month, with receipt photos; noted by Nova Agent ones to confirm
//   Tax year   in, out, by category; the accountant's files and Google Sheets
//   Settings   the invoice settings (admins change them), one tap from every Money screen's tabs
// Approving, rejecting, removing and the settings are for an admin signed in on this phone (as on Nova Desk).
//
// Its addresses (the same jobs as Nova Desk's /invoicer/?… addresses, so anywhere in Nova Phone can link here):
//   #money                              the list            ?filter=deposit|balance|overdue|paid|waiting|removed  ?q=words
//   #money/new                          a new invoice       ?name=  &email=  &billing=deposit|full  &tab=create|look|send
//   #money/invoice/<id>                 that invoice        ?stage=deposit|balance|overdue|paid  ?tab=create|look|send
//                                                            (no tab: its next step)
//   #money/invoice/<id>/<job>           …and the place to do: pay | history | share | pdf | email | edit | send | approve
//                                                            | remind | reject | remove (never done by itself), on its
//                                                            step: edit, remove → Create; pdf → Look; the rest → Send
//   #money/number/NS-0022(/<job>)       the same, by its number
//   #money/reminder/<id>                a reminder's invoice, with its history
//   #money/accounts                     money at a glance and the accountant's files
//   #money/settings  #money/expenses  #money/expense/<id|new>  #money/tax
//   #money/?invoice=32&do=send …        Nova Desk's own /invoicer/?… words after #money/ work too (and after #money
//                                        once phone.js reads ?… off the place's name)
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, row, list, field, empty, api, post, toast, confirm, form: sheetForm, busy, money, initials } = N;
  const A = "/app/api/money";
  // (the studio's days are UK days, as Nova Bot's)
  const ukToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  // Days to pay a new invoice: the studio's own (Settings → Days to pay), 14 until it's set (it was always 14)
  const dueDays = () => (Number.isInteger(data?.settings?.dueDays) ? data.settings.dueDays : 14);
  const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const when = (v) => { const d = N.asDate(v); return d ? d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Europe/London" }).replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase()) : ""; };
  const pounds = (p) => ((Number(p) || 0) / 100).toFixed(2);
  const toPence = (t) => { const s = String(t ?? "").replace(/[£,\s]/g, ""); const n = Number(s); return s !== "" && Number.isFinite(n) ? Math.round(n * 100) : NaN; };
  const STATUS = { draft: "Draft", pending_approval: "To approve", approved: "Approved", rejected: "Rejected", failed: "Didn't send", sent: "Sent", part_paid: "Part paid", paid: "Paid", void: "Removed" };
  const WAITING = ["draft", "pending_approval", "approved", "rejected", "failed"];
  const STAGES = [["deposit", "Deposit"], ["balance", "Balance"], ["overdue", "Overdue"], ["paid", "Paid"]];
  const STAGE_NAMES = { deposit: "Deposit due", balance: "Balance due", overdue: "Overdue", paid: "Paid receipt" };
  const EVENTS = { created: "Written", edited: "Changed", submitted: "Sent for approval", approved: "Approved", rejected: "Rejected", sent: "Emailed to the client", failed: "Didn't send", payment: "Payment", payment_removed: "Payment taken back", paid: "Paid in full", reminder: "Reminder", voided: "Removed", renumbered: "Renumbered" };
  // The same as Nova Bot's stageOf (src/invoicer.js), for the list
  const stageOf = (i) => (i.paidPence >= i.totalPence || i.status === "paid" ? "paid" : ["sent", "part_paid"].includes(i.status) && i.dueDate < ukToday() ? "overdue" : i.paidPence > 0 || i.billing === "full" ? "balance" : "deposit");
  const FILTERS = [["all", "All"], ["deposit", "Deposit"], ["balance", "Balance"], ["overdue", "Overdue"], ["paid", "Paid"], ["waiting", "To approve"], ["removed", "Removed"]];
  const ALIAS = { approve: "waiting", void: "removed" };
  const JOBS = ["pay", "history", "share", "pdf", "email", "edit", "send", "approve", "remind", "reject", "remove"];
  // An invoice's three steps, as tabs at its top (the user, 28 Oct 2026: "can you make the invoicer a tabbed
  // interface for each stage", "the first stage is creation, the next is look and the last is sending it"):
  //   Create  who it's for, what it's for, the amounts, dates, deposit or in full, the note (its form)
  //   Look    the invoice as the client gets it, at a stage; its colour, paper and notes; PDF and Open
  //   Send    its email and what Send does now, Share, Payment, History; the email as the client gets it
  // One tap each, drawn in place (?tab=create|look|send); a new invoice starts on Create, one already made on its
  // next step. The old addresses land on their tab: /edit → Create, /pdf → Look, /email, /pay, /share, /send … → Send.
  // (a fourth stage, Paid, so the steps guide an invoice all the way: the user, 29 Oct 2026, "guide you should be a
  // stage system so it guides you through the entire process of an invoice including how it looks where you can see
  // it all happening on one screen")
  const STEPS = [["create", "Create"], ["look", "Look"], ["send", "Send"], ["paid", "Paid"]];
  const STEP_SAY = { create: "Who it's for and what for", look: "How it looks", send: "Approve and send", paid: "Getting paid" };
  const JOB_STEP = { edit: "create", remove: "create", pdf: "look", look: "look", email: "send", pay: "paid", share: "send", send: "send", approve: "send", remind: "send", reject: "send" };
  // (the look last chosen, kept in this browser as Nova Desk keeps it: a new invoice is made in it)
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* (private window) */ } return null; };

  let data = null, catalogue = null, clients = null, filter = "all", search = "", lastHash = "";
  async function load() { data = await api(`${A}?status=all`); return data; }
  const CAT0 = { services: [], themes: [], papers: [], modes: ["bright", "dark"], depositPercent: 50, theme: "night", mode: "bright", paper: "moonstone" };
  async function cat() { if (!catalogue) catalogue = await api(`${A}/catalogue`).catch(() => null); return catalogue || CAT0; }
  // What's kept for each invoice while the app is open: the stage shown, the email's words, the note, the look
  const kept = new Map();
  const keepOf = (id) => { if (!kept.has(String(id))) kept.set(String(id), { inited: false }); return kept.get(String(id)); };

  // ---- The address ----
  function where() {
    const h = location.hash.slice(1);
    const qi = h.indexOf("?");
    const ask = new URLSearchParams(qi < 0 ? "" : h.slice(qi + 1));
    const parts = (qi < 0 ? h : h.slice(0, qi)).split("/").map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    parts.shift();
    while (parts.length && parts[parts.length - 1] === "") parts.pop();
    return { parts, ask };
  }
  const hashOf = (parts, q) => { const s = q ? String(q) : ""; return `#money${parts.length ? `/${parts.map(encodeURIComponent).join("/")}` : s ? "/" : ""}${s ? `?${s}` : ""}`; };
  const pick = (ask, keys) => { const q = new URLSearchParams(); for (const k of keys) if (ask.get(k)) q.set(k, ask.get(k)); return q; };
  // Nova Desk's own words (?invoice=32&do=send, ?new=1&name=, ?reminder=4, ?settings=1, ?accounts=1) → this place's
  function fromDesk(ask) {
    const job = JOBS.includes(ask.get("do")) ? [ask.get("do")] : [];
    if (ask.get("accounts")) return hashOf(["accounts"]);
    if (ask.get("settings")) return hashOf(["settings"]);
    if (ask.get("new")) return hashOf(["new"], pick(ask, ["name", "email", "billing"]));
    if (Number(ask.get("invoice"))) return hashOf(["invoice", String(Number(ask.get("invoice"))), ...job], pick(ask, ["stage"]));
    if (ask.get("number")) return hashOf(["number", ask.get("number").slice(0, 30), ...job], pick(ask, ["stage"]));
    if (Number(ask.get("reminder"))) return hashOf(["reminder", String(Number(ask.get("reminder")))]);
    return null;
  }
  const swap = (h) => { history.replaceState(history.state, "", h); lastHash = location.hash; };
  const listHash = () => hashOf([], new URLSearchParams([...(filter !== "all" ? [["filter", filter]] : []), ...(search ? [["q", search]] : [])]));

  N.section({
    id: "money",
    name: "Money",
    tile: "invoicer",
    async draw(box, path, ui) {
      await N.css("money.css");
      await drawIn(box, path, ui);
    },
  });
  async function drawIn(box, _path, ui) {
    {
      let { parts, ask } = where();
      const fresh = location.hash !== lastHash;
      lastHash = location.hash;
      if (!parts.length) { const to = fromDesk(ask); if (to) { swap(to); ({ parts, ask } = where()); } }
      await load();
      let [part, a, b] = parts;
      // (by its number, or a reminder's invoice: shown at the invoice's own address)
      if (part === "number") {
        const inv = (data.invoices || []).find((i) => i.number.toLowerCase() === String(a || "").toLowerCase());
        if (!inv) return missing(box, ui, `There's no invoice ${a || ""}`.trim());
        swap(hashOf(["invoice", String(inv.id), ...(JOBS.includes(b) ? [b] : [])], pick(ask, ["stage"])));
        [part, a, b] = ["invoice", String(inv.id), b];
      }
      if (part === "reminder") {
        const r = (data.reminders || []).find((x) => String(x.id) === String(a));
        if (!r) return missing(box, ui, "That reminder isn't here any more", "It may have been sent or rejected a while ago: its invoice's history has it.");
        swap(hashOf(["invoice", String(r.invoiceId), "history"]));
        [part, a, b] = ["invoice", String(r.invoiceId), "history"];
      }
      if (part === "invoice" && b === "history") return drawHistory(box, a, ui);
      // (its step: the tab asked for, else the one its old address's job is in, else its next step)
      const tab = STEPS.some(([s]) => s === ask.get("tab")) ? ask.get("tab") : null;
      if (part === "edit") return drawInvoice(box, a, ui, null, ask, fresh, tab || "create");
      if (part === "invoice") return drawInvoice(box, a, ui, fresh && (JOBS.includes(b) || b === "email") && b !== "edit" ? b : null, ask, fresh, tab || JOB_STEP[b] || null);
      if (part === "new") return drawForm(box, null, ui, ask, tab || JOB_STEP[a] || "create");
      if (part === "expenses") return drawExpenses(box, ui);
      if (part === "expense") return drawExpenseForm(box, a, ui);
      if (part === "tax") return drawTax(box, ui);
      if (part === "settings") return drawSettings(box, ui);
      if (part === "accounts") return drawAccounts(box, ui);
      return drawList(box, ui, ask, fresh);
    }
  }
  function missing(box, ui, title, text = "") {
    ui.back("#money");
    box.innerHTML = empty({ icon: "money", title, text, action: `<a class="btn" href="#money">${icon("back")} All the invoices</a>` });
  }

  // (the invoice settings one tap from every Money screen, not under Tax year: the user, 28 Oct 2026, "no button tunneling")
  const PARTS = [["invoices", "Invoices"], ["expenses", "Expenses"], ["tax", "Tax year"], ["settings", "Settings"]];
  // (a flat bar, the user, 31 Oct 2026: "so that can become a flat bar")
  const partTabs = (on) => `<div class="seg money-parts" data-pg-stay data-pg-pin>${PARTS.map(([p, l]) => `<a class="seg-a" href="#money${p === "invoices" ? "" : `/${p}`}" aria-selected="${p === on}">${l}</a>`).join("")}</div>`;
  // The invoice's steps: the tabs (each a real address too), and showing one in place (the address follows, with
  // no new place in Back's history: Back still goes to the list)
  // (a stage that's done shows a tick in place of its number)
  const stepTabs = (on, hrefOf, done = new Set()) => `<nav class="money-tabs" aria-label="The invoice's stages">${STEPS.map(([s, l], n) => `<a class="money-tab${done.has(s) ? " money-done" : ""}" href="${esc(hrefOf(s))}" data-step="${s}"${s === on ? ' aria-current="page"' : ""}><b aria-hidden="true">${done.has(s) ? "✓" : n + 1}</b>${l}${done.has(s) ? '<span class="sr"> (done)</span>' : ""}</a>`).join("")}</nav>`;
  // Each stage says where you are and what it's for, and ends with the way on to the next
  const stageHead = (s) => { const n = STEPS.findIndex(([x]) => x === s); return `<p class="money-stagehead"><b>Stage ${n + 1} of ${STEPS.length}</b> · ${esc(STEP_SAY[s])}</p>`; };
  const nextBtn = (s) => { const n = STEPS.findIndex(([x]) => x === s), to = STEPS[n + 1]; return to ? `<button type="button" class="btn wide money-next" data-next="${to[0]}">Next: ${to[1]} ${icon("next")}</button>` : ""; };
  // The invoice as the client gets it, at the top of every stage, drawn again as it changes: a line with who, the
  // total and what's due, over the top of the invoice itself. A tap shows it whole, over the screen.
  const peekHtml = (attr, title) => `<div class="money-peek" data-pg-stay data-peek>
      <p class="money-peekline" data-peekline></p>
      <div class="money-doc" ${attr}><iframe title="${esc(title)}" scrolling="no" tabindex="-1"></iframe></div>
      <button type="button" class="money-peektap" data-peekbig aria-label="See the whole invoice"><span>${icon("eye")} See it whole</span></button>
    </div>`;
  // (shown whole: its own layer over the whole app, the invoice fitted to the screen's width and height; the top bar
  // and the Nova tiles put away under it. `whole(frame)` draws it there: the saved invoice, or what's being typed)
  function wirePeek(box, whole) {
    const peek = box.querySelector("[data-peek]");
    if (!peek) return;
    let view = null;
    const close = () => { view?.remove(); view = null; document.documentElement.classList.remove("money-whole"); removeEventListener("keydown", esc); removeEventListener("hashchange", close); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    peek.addEventListener("click", (e) => {
      if (!e.target.closest("[data-peekbig]") || view) return;
      view = document.createElement("div");
      view.className = "money-peek big";
      view.setAttribute("role", "dialog");
      view.setAttribute("aria-label", "The whole invoice");
      view.innerHTML = `<button type="button" class="icon-btn money-peekclose" data-peekclose aria-label="Close the invoice">${icon("close")}</button><p class="money-peekline">${peek.querySelector("[data-peekline]")?.innerHTML || ""}</p><div class="money-doc"><iframe title="The whole invoice" scrolling="no" tabindex="-1"></iframe></div>`;
      document.body.append(view);
      document.documentElement.classList.add("money-whole");
      const f = view.querySelector("iframe"), fitBig = sizeFrame(f, null);
      view.querySelector("[data-peekclose]").addEventListener("click", close);
      view.querySelector("[data-peekclose]").focus({ preventScroll: true });
      addEventListener("keydown", esc);
      addEventListener("hashchange", close);
      Promise.resolve(whole(f)).then(() => { fitBig(); setTimeout(fitBig, 300); }, () => {});
    });
  }

  function stepHref(parts, ask, s) { const q = new URLSearchParams(ask); q.delete("tab"); q.delete("stage"); q.set("tab", s); return hashOf(parts, q); }
  function wireSteps(box, first, hrefOf, onShow) {
    const opened = new Set();
    const show = (s, write) => {
      box.querySelectorAll("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== s; });
      box.querySelectorAll(".money-tabs .money-tab").forEach((a) => (a.dataset.step === s ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
      if (write) swap(hrefOf(s));
      const first = !opened.has(s);
      opened.add(s);
      return onShow ? onShow(s, first) : null;
    };
    box.querySelector(".money-tabs").addEventListener("click", (e) => {
      const a = e.target.closest(".money-tab");
      if (!a) return;
      e.preventDefault();
      if (a.getAttribute("aria-current") !== "page") show(a.dataset.step, true);
    });
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-next]");
      if (!b) return;
      e.preventDefault();
      show(b.dataset.next, true);
      const sc = N.scroller();
      sc.scrollTop = 0;
    });
    return { show, first: () => show(first, false) };
  }
  // How clients pay: the bank details, Monzo and card, on every invoice (an admin adds them)
  function payWays() { const st = data.settings || {}; return [st.bankReady && "Bank transfer", st.monzoReady && "Monzo", data.cardReady && "Card"].filter(Boolean); }
  function payRow() {
    const w = payWays(), admin = !!data.canDecide;
    return list([row({ ...(admin ? { href: "#money/settings" } : {}), icon: "money", title: "How clients pay", text: w.length ? `${w.join(" and ")} ✓` : admin ? "Add bank details" : "Not set up yet (an admin adds it)", cls: w.length ? "" : "money-missing" })]);
  }

  // ---- The invoices ----
  const tag = (i) => {
    if (i.status === "void") return `<span class="pill">Removed</span>`;
    if (WAITING.includes(i.status)) return `<span class="pill ${["rejected", "failed"].includes(i.status) ? "bad" : "warn"}">${i.status === "rejected" ? "Rejected" : i.status === "failed" ? "Didn't send" : "To approve"}</span>`;
    const s = stageOf(i);
    return `<span class="pill ${s === "overdue" ? "bad" : s === "paid" ? "ok" : ""}">${STAGE_NAMES[s]}</span>`;
  };
  function shown() {
    const q = search.toLowerCase();
    const reminding = new Set((data.reminders || []).filter((r) => r.status === "pending_approval").map((r) => r.invoiceId));
    const rows = (data.invoices || []).filter((i) => (filter === "removed" ? i.status === "void" : i.status !== "void")).filter((i) => {
      const waiting = WAITING.includes(i.status);
      if (filter === "waiting" && !waiting && !reminding.has(i.id)) return false;
      if (["deposit", "balance", "overdue", "paid"].includes(filter) && (waiting || stageOf(i) !== filter)) return false;
      return !q || i.number.toLowerCase().includes(q) || String(i.billTo?.name || "").toLowerCase().includes(q);
    });
    return { rows, reminding };
  }
  // Each invoice's emblem, a body in space for where it's at, not initials on a ball (the user, 2 Nov 2026: "fix up the
  // icons in the nova invoicer invoice list as well so they look more cosmological instead of spheres with text on
  // them"): a ringed planet while a deposit is due, a crescent moon for the balance, a comet when it's overdue, a star
  // once it's paid, a spiral galaxy while it's still being made or waiting. Drawn in the theme's colours (money.css).
  const ORB = {
    deposit: '<circle class="o-body" cx="20" cy="20" r="8.5"/><circle class="o-shine" cx="17" cy="16.6" r="3"/><ellipse class="o-ring" cx="20" cy="20" rx="15.5" ry="4.6" transform="rotate(-22 20 20)"/><path class="o-body" d="M11.6 21.4a8.5 8.5 0 0 0 16.8 0"/><circle class="o-star" cx="7" cy="9" r=".9"/><circle class="o-star" cx="33" cy="31" r=".7"/>',
    balance: '<circle class="o-body" cx="18.5" cy="20.5" r="11"/><circle class="o-cut" cx="24.5" cy="15.5" r="9.6"/><circle class="o-crater" cx="13.6" cy="17" r="1.8"/><circle class="o-crater" cx="16" cy="25" r="1.3"/><circle class="o-crater" cx="11.6" cy="22.6" r=".9"/><circle class="o-star" cx="30" cy="12" r="1"/><circle class="o-star" cx="33" cy="26" r=".7"/><circle class="o-star" cx="27.5" cy="31" r=".6"/>',
    overdue: '<path class="o-tail" d="M27 13L6 30"/><path class="o-tail o-tail2" d="M26 15.5L9 33.5"/><path class="o-tail o-tail3" d="M24.6 11L5 24.6"/><circle class="o-glow" cx="27.5" cy="12.5" r="6.5"/><circle class="o-body" cx="27.5" cy="12.5" r="3.8"/><circle class="o-star" cx="9" cy="9" r=".8"/><circle class="o-star" cx="33" cy="29" r=".7"/>',
    paid: '<circle class="o-glow" cx="20" cy="20" r="11"/><path class="o-body" d="M20 4.5l2.6 12.9 12.9 2.6-12.9 2.6L20 35.5l-2.6-12.9L4.5 20l12.9-2.6z"/><path class="o-shine" d="M20 12l1.2 6.8 6.8 1.2-6.8 1.2L20 28l-1.2-6.8L12 20l6.8-1.2z"/><circle class="o-star" cx="31" cy="9" r="1"/><circle class="o-star" cx="9" cy="31" r=".8"/>',
    wait: '<circle class="o-glow" cx="20" cy="20" r="12"/><path class="o-arm" d="M20 20c0-4 4-6 7.5-4.5S33 22 29 27s-12 6-16.5 1"/><path class="o-arm" d="M20 20c0 4-4 6-7.5 4.5S7 18 11 13s12-6 16.5-1"/><circle class="o-body" cx="20" cy="20" r="3.2"/><circle class="o-star" cx="8" cy="8" r=".8"/><circle class="o-star" cx="32" cy="32" r=".7"/>',
  };
  const orbOf = (i) => { const k = WAITING.includes(i.status) || i.status === "draft" ? "wait" : stageOf(i); return ORB[k] ? k : "wait"; };
  const orb = (i) => { const k = orbOf(i); return `<span class="av cg-orb" data-k="${k}" aria-hidden="true"><svg viewBox="0 0 40 40">${ORB[k]}</svg></span>`; };
  const invRow = (i, reminding) => row({
    href: `#money/invoice/${i.id}`, lead: orb(i), title: i.billTo?.name || "", text: `${i.number} · ${day(i.issueDate)}`,
    html: reminding.has(i.id) ? `<span class="money-waits"><i class="money-dot" aria-hidden="true"></i>A reminder or receipt is waiting for an admin</span>` : "",
    end: `<b>${money(i.totalPence)}</b>${tag(i)}`,
  }).replace("<li>", `<li class="money-sw" data-inv="${esc(i.id)}">`).replace(/<\/li>$/, `${swBehind(i)}</li>`);
  // A card swiped left shows Remove under it; held (or right-clicked) it shows its quick menu (the user, 30 Oct 2026:
  // "slide then delete to the left also a hold and click menu for doing fundemental actions in the nova invoicer for
  // quick access"). A short swipe leaves Remove showing (a tap on it asks first); a long one asks at once. Removed
  // is Remove on its Create step: kept on record, marked removed, nothing emailed.
  const cantRemove = (i) => (i.status === "void" ? "Already removed" : i.paidPence > 0 ? "Paid on, so it stays" : !data.canDecide ? "Only an admin removes" : "");
  const swBehind = (i) => { const no = cantRemove(i); return `<span class="money-behind${no ? " no" : ""}">${no ? `<span>${esc(no)}</span>` : `<button type="button" class="money-rm" data-rm tabindex="-1">${icon("trash")}Remove</button>`}</span>`; };
  const SW_OPEN = 104;
  let swOpen = null, swQuiet = 0, swHeldUp = false;
  // (the click a finger makes letting go of a hold or a swipe lands on the menu that opened, or on the card: it does nothing)
  // (only that click: a new press starts afresh, so a quick tap on Remove right after a swipe still works)
  addEventListener("pointerdown", () => { swQuiet = 0; }, true);
  addEventListener("pointerup", () => { if (swHeldUp) { swHeldUp = false; swQuiet = Date.now(); } }, true);
  addEventListener("click", (e) => { if (swQuiet && Date.now() - swQuiet < 700) { swQuiet = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  function slide(li, x, ease = true) {
    const r = li?.isConnected && li.querySelector(".row");
    if (!r) return;
    r.style.setProperty("transition", ease ? "transform .22s ease" : "none");
    if (x) r.style.setProperty("transform", `translateX(${x}px)`); else r.style.removeProperty("transform");
    li.classList.toggle("sw-on", !!x);
  }
  function shut() { slide(swOpen, 0); swOpen = null; }
  async function removeCard(i) {
    const ok = await confirm({ title: `Remove ${i.number}?`, text: "It's kept on record, marked removed. Nothing is emailed.", ok: `Yes, remove ${i.number}`, danger: true });
    if (!ok) return shut();
    try { await post(`${A}/invoices/${i.id}/void`, {}); swOpen = null; toast(`${i.number} removed (kept on record).`); await N.show(); } catch (err) { shut(); toast(err.message, true); }
  }
  // The quick menu: each opens the place to do it on the invoice (never done by itself), except the PDF, which downloads
  function cardMenu(i) {
    if (!i) return;
    shut();
    const live = i.status !== "void", admin = !!data.canDecide;
    const items = [
      ["look", "book", "Look", "See how it looks"],
      live && ["edit", "notes", "Change", "Change it on Create"],
      live && (WAITING.includes(i.status) && admin ? ["send", "send", "Approve", "Approve and send it"] : ["send", "send", "Send", "Send it, a reminder or the receipt"]),
      ["sent", "part_paid"].includes(i.status) && ["pay", "money", "Payment", "Record a payment"],
      ["pdf", "pdf", "PDF", "Download the PDF"],
      live && (i.pageUrl || (admin && WAITING.includes(i.status) && i.status !== "rejected")) && ["share", "link", "Share", "Share it yourself"],
      ["history", "clock", "History", "Its history"],
      !cantRemove(i) && ["remove", "trash", "Remove", "Remove it (kept on record)"],
    ].filter(Boolean);
    N.form(`<h2 class="sheet-title">${esc(i.billTo?.name || i.number)}</h2><p class="sheet-text">${esc(`${i.number} · ${money(i.totalPence)}`)}</p>
      <div class="btns money-menu">${items.map(([k, ic, l, say]) => `<button type="button" class="btn${k === "remove" ? " danger" : ""}" data-v="${k}" aria-label="${esc(say)}">${icon(ic)}${esc(l)}</button>`).join("")}</div><button type="button" class="btn wide quiet" data-no>Cancel</button>`,
    (el, done) => {
      el.querySelector("[data-no]").onclick = () => done(null);
      el.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => {
        const k = b.dataset.v;
        if (k === "pdf") return busy(b, "Making…", () => downloadPdf(`${A}/invoices/${i.id}/pdf?stage=${stageOf(i)}`, { name: `Novacane Studios ${i.number}.pdf` })).then(() => done(true));
        done(true);
        if (k === "remove") return removeCard(i);
        location.hash = k === "look" ? hashOf(["invoice", String(i.id)], new URLSearchParams({ tab: "look" })) : hashOf(["invoice", String(i.id), k]);
      }));
    });
  }
  function wireCards(box) {
    const of = (li) => (data.invoices || []).find((i) => String(i.id) === li?.dataset.inv);
    let p = null, holdT = 0;
    const hold = (li) => { clearTimeout(holdT); if (p) p.mode = "held"; swHeldUp = true; try { navigator.vibrate?.(12); } catch (err) {} cardMenu(of(li)); };
    box.addEventListener("pointerdown", (e) => {
      const li = e.target.closest(".money-sw");
      if (!li || (e.pointerType === "mouse" && e.button !== 0) || e.target.closest("[data-rm]")) return;
      if (swOpen && swOpen !== li) shut();
      p = { li, id: e.pointerId, x0: e.clientX, y0: e.clientY, base: swOpen === li ? -SW_OPEN : 0, x: 0, mode: "", step: swOpen === li ? 1 : 0 };
      clearTimeout(holdT);
      holdT = setTimeout(() => { if (p?.li === li && !p.mode) hold(li); }, 480);
    });
    box.addEventListener("pointermove", (e) => {
      if (!p || e.pointerId !== p.id || p.mode === "held") return;
      const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
      if (!p.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { clearTimeout(holdT); p = null; return; }
        if (Math.abs(dx) < 10) return;
        clearTimeout(holdT);
        p.mode = "swipe";
        try { p.li.setPointerCapture(e.pointerId); } catch (err) {}
      }
      p.x = Math.max(-p.li.clientWidth, Math.min(0, p.base + dx));
      slide(p.li, p.x, false);
      // (a short buzz as Remove shows, and a firmer one past the point where letting go asks at once: once each
      // way, so it never buzzes over and over. The user, 30 Oct 2026: "yes add the vibration when Remove shows")
      const step = p.x < -p.li.clientWidth * 0.55 ? 2 : p.x < -SW_OPEN / 2 ? 1 : 0;
      if (step > p.step) { try { navigator.vibrate?.(step === 2 ? 22 : 10); } catch (err) {} }
      p.step = step;
    });
    const end = (e) => {
      clearTimeout(holdT);
      if (!p || e.pointerId !== p.id) return;
      const { li, x, mode } = p;
      p = null;
      if (mode !== "swipe") return;
      swQuiet = Date.now();
      const i = of(li), no = i ? cantRemove(i) : "Not found";
      if (e.type === "pointerup" && x < -li.clientWidth * 0.55) {
        if (no) { swOpen = null; slide(li, 0); return toast(no === "Paid on, so it stays" ? `Money's been paid on ${i.number}, so it can't be removed.` : no === "Only an admin removes" ? "Only an admin removes invoices." : `${i?.number || "It"} is already removed.`, true); }
        swOpen = li;
        slide(li, -li.clientWidth);
        return removeCard(i);
      }
      if (e.type === "pointerup" && x < -SW_OPEN / 2) { swOpen = li; slide(li, -SW_OPEN); } else { if (swOpen === li) swOpen = null; slide(li, 0); }
    };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    // (a mouse drags a card, never its link)
    box.addEventListener("dragstart", (e) => e.preventDefault());
    // (a long press never brings up the phone's own link menu; a right-click, or the menu key, opens the card's)
    box.addEventListener("contextmenu", (e) => {
      const li = e.target.closest(".money-sw");
      if (!li) return;
      e.preventDefault();
      if (p?.mode === "held" || p?.mode === "swipe") return;
      if (p) hold(li); else { swHeldUp = false; cardMenu(of(li)); }
    });
    box.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-rm]");
      if (rm) { e.preventDefault(); const i = of(rm.closest(".money-sw")); return i && removeCard(i); }
      // (a tap while a card shows Remove puts it back, and opens nothing)
      if (swOpen?.isConnected) { e.preventDefault(); e.stopPropagation(); shut(); }
    }, true);
  }
  // Create, Look and Send on the list, three buttons in one row (the user, 29 Oct 2026: "get rid of the + button and
  // put that into create please as a clickable button, look should be a clickable button and send should be too"):
  // Create starts a new invoice; Look and Send open the invoice you had open last (else the newest), on that step
  const LAST_KEY = "nova-phone/money-last";
  function stepTarget() {
    let id = null;
    try { id = localStorage.getItem(LAST_KEY); } catch (e) {}
    const all = (data.invoices || []).filter((i) => i.status !== "void");
    return all.find((i) => String(i.id) === String(id)) || all[0] || null;
  }
  function listSteps() {
    const inv = stepTarget();
    const hrefOf = (st) => (st === "create" || !inv ? hashOf(["new"], new URLSearchParams({ tab: "create" })) : hashOf(["invoice", String(inv.id)], new URLSearchParams({ tab: st })));
    const of = inv ? ` ${inv.number} ${inv.billTo?.name || ""}`.trimEnd() : "";
    // (the same steps bar as on an invoice, numbered, so Create, Look and Send look the same everywhere: the user,
    // 29 Oct 2026, "there shouldn't be different create buttons, look buttons and so on")
    const say = { create: "Create a new invoice", look: inv ? `Look at${of}` : "Create a new invoice", send: inv ? `Send${of}` : "Create a new invoice", paid: inv ? `Payments for${of}` : "Create a new invoice" };
    return `<nav class="money-tabs" data-pg-stay aria-label="Invoices">${STEPS.map(([s, l], n) => `<a class="money-tab" href="${esc(hrefOf(s))}" data-step="${s}" aria-label="${esc(say[s])}"><b aria-hidden="true">${n + 1}</b>${l}</a>`).join("")}</nav>`;
  }
  // The totals: on the invoices a tap shows those (data-f); on the other Money screens they open the invoices so
  const statsBar = (onList) => {
    const s = data.summary || {}, owed = s.owed?.count || 0;
    const one = (f, cls, b, sp, label) => onList
      ? `<button type="button" class="money-stat${cls}" data-f="${f}" aria-label="${label}"><b>${b}</b><span>${sp}</span></button>`
      : `<a class="money-stat${cls}" href="#money/?filter=${f}" aria-label="${label}"><b>${b}</b><span>${sp}</span></a>`;
    return `<div class="money-stats" data-pg-stay data-pg-pin>${one("all", "", money(s.owed?.pence), `Owed · ${owed}`, `Owed: ${money(s.owed?.pence)} on ${owed} invoice${owed === 1 ? "" : "s"}`)}${one("overdue", s.overdue?.count ? " bad" : "", money(s.overdue?.pence), `Overdue · ${s.overdue?.count || 0}`, `Overdue: ${money(s.overdue?.pence)} on ${s.overdue?.count || 0}`)}${one("paid", "", money(s.month?.inPence), "In this month", `In this month: ${money(s.month?.inPence)}`)}</div>`;
  };
  const FILTERS_BAR = () => `<div class="money-filters" data-chips data-pg-stay role="tablist" aria-label="Which invoices">${FILTERS.map(([f, l]) => `<button type="button" class="money-filter" role="tab" data-f="${f}" aria-selected="${f === filter}">${l}</button>`).join("")}</div>`;
  function drawList(box, ui, ask, fresh) {
    if (fresh) {
      const f = ALIAS[ask.get("filter")] || ask.get("filter");
      filter = f && FILTERS.some(([x]) => x === f) ? f : "all";
      search = (ask.get("q") || "").slice(0, 80);
    }
    const s = data.summary || {}, admin = !!data.canDecide;
    const owed = s.owed?.count || 0;
    // (the order, the user, 31 Oct 2026: the steps first, with the tabs' bubble look ("move that above one and give it
    // that bubble look"), then the tabs as a flat bar ("so that can become a flat bar then move it down one"), then the
    // filters ("can move up one"), then the totals)
    // (the tabs at the very top and the totals under them on every Money screen, so both stay on the same line
    // whichever is open, the user, 31 Oct 2026: "put the invoices, expenses, tax year and settings tabs … all on the
    // same line regardless of which tab is selected", then "move the invoices, expenses, tax year and settings panel
    // above the owed, overdue and in this month panel"; the steps, only on the invoices, come under the totals)
    box.innerHTML = `${partTabs("invoices")}${statsBar(true)}${listSteps().replace('class="money-tabs"', 'class="money-tabs money-bubbles"')}
      ${FILTERS_BAR()}

      ${payWays().length ? "" : `<div class="money-pay">${payRow()}</div>`}
      <form class="search" data-money-search role="search"><label class="field"><span class="sr">Search</span><input class="input" type="search" name="q" value="${esc(search)}" placeholder="Search artist or number" autocomplete="off" enterkeyhint="search"></label></form>
      <div class="money-rows money-stack money-scroll" data-rows data-own-rail></div>`;
    // The invoices scroll in their own box, three tall, with the Nova bar on the tiles following it as on the Agent and
    // Portal (the user, 31 Oct 2026: "add a scrolling back to the invoice list but in a way where it only shows 3 on
    // screen or more if the nova tile is hidden … keep the scrollbar similar to the agent and the portal"); the edge
    // with more beyond it fades. With the Nova tiles hidden it fills the room. Money at a glance comes after the last.
    let all = [], waits = new Set();
    const rowsEl = box.querySelector("[data-rows]");
    rowsEl.railPick = () => rowsEl;
    const glance = list([row({ href: "#money/accounts", icon: "money", title: "Money at a glance", text: "Owed and overdue, the tax year, and the accountant's spreadsheets" })]);
    const edges = () => {
      const more = rowsEl.scrollHeight - rowsEl.clientHeight > 2;
      rowsEl.classList.toggle("sc-up", more && rowsEl.scrollTop > 2);
      rowsEl.classList.toggle("sc-down", more && rowsEl.scrollTop + rowsEl.clientHeight < rowsEl.scrollHeight - 2);
    };
    // (three cards tall, measured: the first three and the gaps between, so the third is never cut; with the Nova tiles
    // hidden, the whole room. A short screen that hasn't room for three: the parts above move into the box, the last
    // first (the search, then the filters; the totals stay at the very top), as other screens' top parts do)
    // (a phone on its side (the user, 2 Nov 2026: "it's overlapping like crazy"): the totals and the steps go in the box
    // too, so the invoices have the room; the parts' tabs alone stay at the top)
    const short = matchMedia("(max-height: 500px)");
    const parts = [...(short.matches ? [box.querySelector(".money-stats"), box.querySelector(".money-tabs.money-bubbles")] : []), box.querySelector("[data-chips]"), box.querySelector(".money-pay"), box.querySelector("[data-money-search]")].filter(Boolean);
    const fit = () => {
      if (!rowsEl.isConnected) return;
      // (at its top before, at its top after: moving the parts would otherwise leave it snapped to the first card)
      const wasTop = atTop || rowsEl.scrollTop <= 2;
      for (const p of parts) rowsEl.before(p);
      rowsEl.style.removeProperty("max-height");
      const lis = [...(rowsEl.querySelector(":scope > .list") || rowsEl).querySelectorAll(":scope > li")];
      if (lis.length >= 3) {
        const pad = parseFloat(getComputedStyle(rowsEl).paddingTop) + parseFloat(getComputedStyle(rowsEl).paddingBottom);
        const three = Math.ceil(lis[2].getBoundingClientRect().bottom - lis[0].getBoundingClientRect().top + pad + 1);
        const inside = [];
        for (let i = parts.length - 1; i >= 0 && rowsEl.clientHeight < three; i--) { rowsEl.prepend(parts[i]); inside.push(parts[i]); }
        if (!inside.length && document.documentElement.dataset.tiles !== "off") rowsEl.style.setProperty("max-height", `${three}px`);
        // (with the Nova tiles hidden: as many whole cards as fit, never one cut off at the bottom, the user, 31 Oct
        // 2026: "when the nova tile is hidden and there is more invoices to see can you make it 4 instead of 5 since the
        // 5th one gets cropped off")
        else if (!inside.length) {
          const room = rowsEl.clientHeight, top = lis[0].getBoundingClientRect().top;
          let fit = lis.length;
          while (fit > 3 && lis[fit - 1].getBoundingClientRect().bottom - top + pad + 1 > room) fit--;
          if (fit < lis.length) rowsEl.style.setProperty("max-height", `${Math.ceil(lis[fit - 1].getBoundingClientRect().bottom - top + pad + 1)}px`);
        }
      }
      // (a fresh list opens at its top, with the parts that moved in showing)
      if (wasTop) rowsEl.scrollTop = 0;
      atTop = false;
      // (at its top, the box ends after the last whole card, never part way through one: also when the parts above
      // scroll in it on a short screen)
      if (wasTop && lis.length > 1) {
        const r = rowsEl.getBoundingClientRect(), padB = parseFloat(getComputedStyle(rowsEl).paddingBottom) || 0;
        const k = lis.findIndex((l) => { const x = l.getBoundingClientRect(); return x.top < r.bottom - 1 && x.bottom > r.bottom + 1; });
        if (k > 0) rowsEl.style.setProperty("max-height", `${Math.ceil(lis[k - 1].getBoundingClientRect().bottom - r.top + padB + 1)}px`);
      }
      edges();
    };
    let atTop = true;
    const draw = () => {
      rowsEl.innerHTML = (all.length ? list(all.map((i) => invRow(i, waits)))
        : empty({ icon: "money", title: (data.invoices || []).length ? "None like that" : "No invoices yet", text: (data.invoices || []).length ? "" : "Make the first with Create.", action: "" })) + glance;
    };
    rowsEl.addEventListener("scroll", edges, { passive: true });
    // (both stop once this list is gone: drawn again, the new one has its own)
    const sized = window.ResizeObserver ? new ResizeObserver(() => { if (!rowsEl.isConnected) return sized.disconnect(); fit(); }) : null;
    if (sized) sized.observe(document.documentElement);
    const tiles = new MutationObserver(() => { if (!rowsEl.isConnected) return tiles.disconnect(); requestAnimationFrame(fit); setTimeout(fit, 450); });
    tiles.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tiles"] });
    const paint = () => {
      const { rows, reminding } = shown();
      all = rows; waits = reminding;
      draw();
      rowsEl.scrollTop = 0;
      atTop = true;
      requestAnimationFrame(fit);
      box.querySelectorAll("[data-chips] [data-f]").forEach((c) => c.setAttribute("aria-selected", String(c.dataset.f === filter)));
      if (location.hash.startsWith("#money") && !/^#money\/[a-z]/.test(location.hash)) swap(listHash());
    };
    box.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { filter = b.dataset.f; paint(); }));
    const form = box.querySelector("[data-money-search]");
    form.elements.q.addEventListener("input", (e) => { search = e.target.value.trim().slice(0, 80); paint(); });
    form.addEventListener("submit", (e) => { e.preventDefault(); e.target.elements.q.blur(); });
    swOpen = null;
    wireCards(box.querySelector("[data-rows]"));
    paint();
  }

  // ---- Money at a glance and the accountant's spreadsheets ----
  function drawAccounts(box, ui) {
    ui.back("#money");
    ui.title("Money at a glance");
    const s = data.summary || {}, t = s.taxYear, admin = !!data.canDecide;
    const facts = [["Owed", `${money(s.owed?.pence)} on ${s.owed?.count || 0} invoice${s.owed?.count === 1 ? "" : "s"}`], ["Overdue", `${money(s.overdue?.pence)} on ${s.overdue?.count || 0}`], ["In this month", money(s.month?.inPence)], ...(t ? [[`Tax year ${t.name || ""}`.trim(), `${money(t.inPence)} in`]] : [])];
    box.innerHTML = `<div class="card money-at"><div class="facts">${facts.map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div></div>
      <div class="btns two"><a class="btn" href="#money/?filter=overdue">Show the overdue ones</a><a class="btn" href="#money/?filter=waiting">Show the ones to approve</a></div>
      ${accountant(t, admin)}`;
    wireSheet(box);
  }
  function accountant(t, admin) {
    const csv = (what) => `${A}/export.csv?what=${what}&from=${encodeURIComponent(t?.from || "")}&to=${encodeURIComponent(t?.to || "")}`;
    return `<h3 class="h">For the accountant</h3>
      ${admin && t ? `<p class="muted small money-say">This tax year's spreadsheets.</p><div class="btns two"><a class="btn" href="${csv("invoices")}" download>Invoices (CSV)</a><a class="btn" href="${csv("payments")}" download>Payments (CSV)</a><a class="btn" href="${csv("expenses")}" download>Expenses (CSV)</a></div>` : `<p class="muted small money-say">An admin downloads these.</p>`}
      <button type="button" class="btn wide" data-sheet>${icon("globe")} Open in Google Sheets</button>
      <p class="muted small money-say">With Google connected, each sent invoice is also kept in Google Drive (Nova Agent/Invoices), up to date when it's paid.</p>`;
  }
  // The same, live in Google Sheets (once Google is connected)
  function wireSheet(box) {
    box.querySelector("[data-sheet]")?.addEventListener("click", (e) => {
      const w = window.open("about:blank", "_blank");
      busy(e.currentTarget, "Bringing it up to date…", async () => {
        try {
          const r = await post("/app/api/google/sheet", {});
          if (!r.url) throw new Error("Google didn't give a link: is Google connected (Portal → Google)?");
          if (w && !w.closed) w.location.href = r.url; else location.href = r.url;
        } catch (err) { if (w) w.close(); toast(err.message, true); }
      });
    });
  }

  // ---- One invoice ----
  // Its next step, where it opens: rejected → Create (to change it); waiting for an Approve, a reminder or receipt
  // waiting, or overdue → Send; otherwise Look
  function nextStep(V) {
    const { inv } = V;
    if (inv.status === "rejected") return "create";
    if (["draft", "pending_approval", "failed"].includes(inv.status) || V.send?.waiting) return "send";
    if (["sent", "part_paid"].includes(inv.status) && stageOf(inv) === "overdue") return "send";
    // (sent and waiting to be paid, or paid: its payments)
    if (["sent", "part_paid", "paid"].includes(inv.status)) return "paid";
    return "look";
  }
  async function drawInvoice(box, id, ui, job, ask, fresh, want) {
    ui.back(listHash());
    try { localStorage.setItem(LAST_KEY, String(id)); } catch (e) {}
    const k = keepOf(id);
    if (fresh && STAGE_NAMES[ask?.get("stage")]) k.stage = ask.get("stage");
    let detail, staged;
    try {
      [detail, staged] = await Promise.all([api(`${A}/invoices/${encodeURIComponent(id)}`), api(`${A}/invoices/${encodeURIComponent(id)}/stage${k.stage ? `?stage=${k.stage}` : ""}`)]);
    } catch (err) {
      if (err.status === 404) return missing(box, ui, "That invoice isn't there");
      throw err;
    }
    const c = await cat();
    const inv = staged.invoice || detail.invoice;
    ui.title(inv.number);
    // (what's kept: the note and the email as they were last typed here, until the invoice or the stage changes)
    if (!k.inited || k.baseNotes !== (inv.notes || "")) { k.note = inv.notes || ""; k.baseNotes = inv.notes || ""; }
    if (!k.inited) k.look = { theme: inv.look?.theme || null, mode: inv.look?.mode || null, paper: inv.look?.paper || null };
    if (!k.inited || k.mailStage !== staged.stage) { k.subject = staged.email?.subject || ""; k.body = staged.email?.body || ""; k.mailStage = staged.stage; }
    k.stage = staged.stage;
    k.inited = true;
    const V = { id: String(inv.id), inv, detail, staged, c, admin: !!data.canDecide, k };
    V.send = sendState(V);
    const step = want || nextStep(V);
    const hrefOf = (s) => stepHref(["invoice", V.id], ask, s);
    // (each step starts with what it's for, the long parts last (the invoice and the email as drawn): Look opens on
    // its colour, bright or dark and paper; Send on who, where it is and its Approve; the user, 28 Oct 2026, "long
    // scroll should be avoided as much as possible". Sideways, a step's settings and its drawing side by side. The
    // stage ("See it at") is one control, moved to the step it changes: Look's invoice or Send's email.)
    box.innerHTML = `${stepTabs(step, hrefOf, doneOf(V))}
      ${peekHtml("data-doc", "The invoice, as the client gets it")}
      <fieldset class="field money-seeat" data-seeat><legend>See it at</legend><div class="seg money-stages" data-stages></div></fieldset>
      <div class="money-pane" data-pane="create" hidden>${stageHead("create")}<div class="money-pane" data-createbody></div>${nextBtn("create")}</div>
      <div class="money-pane" data-pane="look" hidden>${stageHead("look")}
        <div class="money-col">
          <section class="card money-look" data-look aria-label="On the invoice"></section>
          <div data-stageslot></div>
          <div class="money-tools" data-tools></div>
        </div>${nextBtn("look")}
      </div>
      <div class="money-pane" data-pane="send" hidden>${stageHead("send")}<div class="money-split">
        <div class="money-col">
          <div class="card money-head" data-head></div>
          <div data-stageslot></div>
          <section class="card money-mail" data-act aria-label="Approve and send"></section>
          <div class="money-tools" data-sendtools></div>
        </div>
        <div class="money-col">
          <section class="card money-mail" data-mail aria-label="The email"></section>
          <section class="money-live" data-mailview aria-label="The email, as the client gets it" hidden>
            <h3 class="h">The email, as the client gets it</h3>
            <p class="small muted money-say" data-mailsays></p>
            <div class="money-doc money-mailview"><iframe title="The email, as the client gets it" scrolling="no"></iframe></div>
          </section>
        </div>
      </div>${nextBtn("send")}</div>
      <div class="money-pane" data-pane="paid" hidden>${stageHead("paid")}
        <section class="card money-paid" data-paid aria-label="Its payments"></section>
        <div class="money-tools" data-paidtools></div>
      </div>`;
    paintInvoice(box, V);
    const frame = box.querySelector("[data-doc] iframe");
    const fit = sizeFrame(frame, k);
    sizeFrame(box.querySelector("[data-mailview] iframe"), null);
    frame.src = docSrc(V);
    wirePeek(box, (f) => (frame.hasAttribute("srcdoc") && frame.drawDraft ? frame.drawDraft(f) : (f.src = docSrc(V))));
    wireInvoice(box, V);
    // (each step drawn the first time it's shown: the invoice, the email and the form only when they're wanted)
    const steps = wireSteps(box, step, hrefOf, async (s, first) => {
      const seeat = box.querySelector("[data-seeat]");
      const slot = box.querySelector(`[data-pane="${s}"] [data-stageslot]`);
      seeat.hidden = !slot;
      if (slot) slot.append(seeat);
      // (the invoice at the top: as it's being changed on Create, as it's saved on the other stages)
      if (s !== "create" && frame.hasAttribute("srcdoc")) { frame.removeAttribute("srcdoc"); frame.src = docSrc(V); paintPeekLine(box, V); }
      if (!first) return;
      if (s === "create") await paintCreate(box.querySelector("[data-createbody]"), V, ask, { frame, fit, line: box.querySelector("[data-peekline]") });
    });
    await steps.first();
    // (once it's on screen: the place to do it, never done by itself; only when the address is new, so a redraw
    // doesn't do it again)
    if (job) setTimeout(() => runJob(box, V, job), 0);
  }
  // The email as the client gets it, under its words (drawn again as they're changed; nothing is sent from here)
  let mailTimer = 0;
  function mailView(box, V, later) {
    const frame = box.querySelector("[data-mailview] iframe");
    if (!frame) return;
    clearTimeout(mailTimer);
    const go = () => {
      if (!frame.isConnected && later) return;
      const q = new URLSearchParams({ stage: V.staged.stage, body: forMoney(V.k.body) });
      frame.src = `${A}/invoices/${encodeURIComponent(V.id)}/email?${q}`;
      const says = box.querySelector("[data-mailsays]");
      if (says) says.textContent = `At ${STAGE_NAMES[V.staged.stage] || V.staged.stage}, as ${V.inv.billTo?.name || "the client"} gets it, with the words above. Nothing is sent from here.`;
    };
    if (later) mailTimer = setTimeout(go, 700); else go();
  }
  // Create: its form, in place (it can't change once paid in full or removed); Remove, for an admin, under it
  async function paintCreate(pane, V, ask, peek) {
    const fixed = ["paid", "void"].includes(V.inv.status);
    const remove = canRemove(V) ? `<button type="button" class="btn danger wide" data-do="remove">${icon("trash")} Remove ${esc(V.inv.number)}</button><p class="small muted money-say">Removed, it's kept on record, marked removed. Nothing is emailed.</p>` : "";
    if (fixed) {
      pane.innerHTML = `<div class="card"><h3 class="money-h">${V.inv.status === "paid" ? "Paid in full: it can't change" : "Removed: it can't change"}</h3><p class="small muted">${V.inv.status === "paid" ? "Its notes and look for a copy are on Look; its receipt, payments and history are on Send." : "It's kept on record. Its copy is on Look; its history is on Send."}</p></div>${remove}`;
      return;
    }
    const inv = (data.invoices || []).find((i) => String(i.id) === V.id) || V.inv;
    pane.innerHTML = `<p class="muted small money-say">Loading its details…</p>`;
    const form = document.createElement("div");
    form.className = "money-pane";
    await drawForm(form, inv, { back() {}, title() {}, action() {} }, ask, "create", peek);
    pane.replaceChildren(form);
    // (rejected: why, above what's to change; the rest of where it is, on Send)
    if (V.inv.status === "rejected") pane.insertAdjacentHTML("afterbegin", `<p class="small warn money-say">Rejected${V.inv.note ? `: ${esc(V.inv.note)}` : ""}. Change it and save: it goes for approval again.</p>`);
    if (remove) pane.insertAdjacentHTML("beforeend", remove);
  }
  // (the stages done: it's made; its look chosen or it's been sent; sent; paid in full)
  function doneOf(V) {
    const st = V.inv.status, sent = ["sent", "part_paid", "paid"].includes(st), d = new Set(["create"]);
    if (sent || V.inv.look?.theme) d.add("look");
    if (sent) d.add("send");
    if (st === "paid" || (sent && stageOf(V.inv) === "paid")) d.add("paid");
    return d;
  }
  function paintPeekLine(box, V) {
    const el = box.querySelector("[data-peekline]");
    if (!el) return;
    const { inv } = V, left = Math.max(0, (inv.totalPence || 0) - (inv.paidPence || 0));
    el.innerHTML = `<b>${esc(inv.number)}</b><span>${esc(inv.billTo?.name || "")}</span><b>${money(inv.totalPence)}</b><span>${inv.status === "void" ? "Removed" : left ? `${money(left)} to pay` : "Paid in full"}</span>`;
  }
  // Paid: what's been paid and what's left, where it is, and recording a payment
  function paintPaid(box, V) {
    const { inv } = V, total = inv.totalPence || 0, paid = inv.paidPence || 0, left = Math.max(0, total - paid), stage = stageOf(inv);
    const due = inv.dueDate ? day(inv.dueDate) : "";
    const where = inv.status === "void" ? "Removed: nothing to pay."
      : WAITING.includes(inv.status) ? "Not sent yet: its payments are recorded here once it's been sent (stage 3)."
      : stage === "paid" ? "Paid in full. Its receipt and history are on Send."
      : stage === "overdue" ? `Overdue: ${money(left)} was due${due ? ` on ${due}` : ""}. A reminder is on Send.`
      : inv.billing !== "full" && !paid ? "Sent: waiting for the deposit."
      : `${paid ? "Part paid. " : ""}${money(left)} due${due ? ` by ${due}` : ""}.`;
    box.querySelector("[data-paid]").innerHTML = `<ul class="lines money-paidsums">
        <li class="line"><span class="muted">Total</span><span>${money(total)}</span></li>
        <li class="line"><span class="muted">Paid so far</span><span>${money(paid)}</span></li>
        <li class="line total"><span>Left to pay</span><span>${money(left)}</span></li>
      </ul><p class="small money-say${stage === "overdue" && inv.status !== "void" ? " warn" : ""}">${esc(where)}</p>`;
    box.querySelector("[data-paidtools]").innerHTML = canPay(V) ? `<button type="button" class="btn main wide" data-do="pay">${icon("money")} Record a payment</button>` : "";
  }
  function docSrc(V, kind = "document") {
    const q = new URLSearchParams({ stage: V.staged.stage });
    for (const x of ["theme", "mode", "paper"]) if (V.k.look[x]) q.set(x, V.k.look[x]);
    if (V.k.note.trim() !== (V.inv.notes || "").trim()) q.set("note", V.k.note.trim());
    return `${A}/invoices/${V.id}/${kind}?${q}`;
  }
  const canShare = (V) => V.inv.status !== "void" && Boolean(V.inv.pageUrl || (V.admin && WAITING.includes(V.inv.status) && V.inv.status !== "rejected"));
  const canPay = (V) => ["sent", "part_paid"].includes(V.inv.status);
  const canRemove = (V) => V.admin && V.inv.status !== "void" && !(V.inv.paidPence > 0);
  function paintInvoice(box, V) {
    const { inv, staged } = V;
    const sums = staged.sums || {};
    const auto = staged.autoStage || stageOf(inv);
    const parts = [`Total ${money(sums.totalPence ?? inv.totalPence)}`];
    if (sums.paidPence) parts.push(`paid ${money(sums.paidPence)}`);
    parts.push(staged.stage === "paid" ? "nothing left to pay" : `due now ${money(sums.dueNowPence)}`);
    const state = inv.status === "void" ? "Removed" : WAITING.includes(inv.status) ? STATUS[inv.status] : STAGE_NAMES[auto];
    box.querySelector("[data-head]").innerHTML = `<div class="money-who"><p class="kicker">${esc(inv.number)} · ${esc(state)}</p><h2 class="card-title">${esc(inv.billTo?.name || "")}</h2></div>
      <p class="muted small">${[inv.billTo?.email || "No email yet", `Issued ${day(inv.issueDate)}`, inv.dueDate ? `${inv.billing === "full" ? "payment due" : "balance due"} ${day(inv.dueDate)}` : ""].filter(Boolean).map(esc).join(" · ")}</p>
      <p class="money-sumline">${esc(parts.join(" · "))}</p>
      ${staged.stage !== auto ? `<p class="small warn money-real">Shown at ${esc(STAGE_NAMES[staged.stage])}: it's really at ${esc(STAGE_NAMES[auto])}.</p>` : state !== STAGE_NAMES[auto] ? `<p class="small muted money-real">Where this invoice is now: ${esc(STAGE_NAMES[auto])}.</p>` : ""}
      ${inv.error ? `<p class="bad small">${esc(inv.error)}</p>` : ""}${inv.status === "rejected" && inv.note ? `<p class="small muted">Why it was rejected: ${esc(inv.note)}</p>` : ""}`;
    box.querySelector("[data-stages]").innerHTML = STAGES.map(([s, l]) => `<label${s === auto ? ' class="money-auto"' : ""}><input type="radio" name="stage" value="${s}"${s === staged.stage ? " checked" : ""}>${l}${s === auto ? '<i class="money-now" aria-hidden="true"></i><span class="sr"> (where it is now)</span>' : ""}</label>`).join("");
    const shareOff = !canShare(V);
    box.querySelector("[data-tools]").innerHTML = `<div class="btns two">
        <button type="button" class="btn main" data-pdf data-do="pdf">${icon("pdf")} PDF</button>
        <a class="btn" data-open href="${esc(docSrc(V))}" target="_blank" rel="noopener">${icon("globe")} Open</a>
      </div>`;
    paintMail(box, V);
    paintLook(box, V);
    paintPaid(box, V);
    paintPeekLine(box, V);
    const why = shareOff ? (inv.status === "void" ? "Removed: it can't be shared." : inv.status === "rejected" ? "Rejected: change it on Create and get it approved to share it." : "It can be shared once an admin approves it.") : "";
    box.querySelector("[data-sendtools]").innerHTML = `<div class="btns money-three">
        <button type="button" class="btn" data-do="share"${shareOff ? " disabled" : ""}>${icon("share")} Share</button>
        <a class="btn" href="#money/invoice/${V.id}/history">${icon("clock")} History</a>
      </div>${why ? `<p class="muted small money-say">${esc(why)}</p>` : ""}${payRow()}`;
  }

  // ---- Its email: what Send can do for this invoice, now (as Nova Desk's) ----
  function sendState(V) {
    const { inv, detail, admin } = V;
    const stage = V.staged.stage;
    const reminders = detail?.reminders || [];
    const receipt = inv.status === "paid" || stage === "paid";
    const kind = receipt ? "receipt" : "reminder";
    const waiting = reminders.find((r) => r.status === "pending_approval" && (r.kind || "reminder") === kind);
    const receiptSent = reminders.some((r) => r.kind === "receipt" && r.status === "sent");
    const pendingInvoice = ["draft", "pending_approval"].includes(inv.status);
    const to = inv.billTo?.email;
    const s = { chip: "", label: "", note: "", act: null, disabled: false, hidden: false, kind, waiting, receipt, reject: null };
    if (admin && (pendingInvoice || waiting)) s.reject = pendingInvoice ? { label: "Reject the invoice", what: "invoice" } : { label: `Reject the ${receipt ? "receipt" : "reminder"}`, what: receipt ? "receipt" : "reminder" };
    if (WAITING.includes(inv.status)) {
      s.chip = "Not sent yet";
      if (!admin) { s.label = "Waiting for an admin"; s.disabled = true; s.note = "An admin approves it here, then it's emailed. Until then you can copy the email and the PDF."; }
      else if (["draft", "pending_approval", "failed"].includes(inv.status)) {
        s.label = "Approve and email it"; s.act = "approve";
        s.note = to ? `Emails ${to} the invoice itself (the Nova invoice, with a text version for email apps that can't show it) and a button to its page, where they can pay. Your Approve is the check: nothing goes without it.` : "It has no email address: add one on Create to approve it.";
        s.disabled = !to;
      } else if (inv.status === "rejected") { s.hidden = true; s.note = "Rejected: it wasn't emailed. Change it on Create and it goes for approval again."; }
      else { s.hidden = true; s.note = "Approved: it's on its way."; }
      return s;
    }
    if (receipt && receiptSent && !waiting) { s.chip = "Receipt sent"; s.hidden = true; s.note = `Its receipt went to ${to || "the client"}.`; return s; }
    if (waiting) {
      s.chip = receipt ? "The receipt is waiting" : "A reminder is waiting";
      if (admin) {
        s.label = receipt ? "Approve and email the receipt" : "Approve the waiting reminder"; s.act = "approve-reminder";
        s.note = receipt ? "It was written by itself when the invoice was paid in full: the receipt (the invoice, marked paid) with a thank-you. Approving emails exactly that." : "Someone queued a reminder for this invoice. Approving emails exactly what they wrote, with the invoice under it.";
      } else { s.label = "Waiting for an admin"; s.disabled = true; s.note = `${receipt ? "The receipt" : "A reminder"} for it is already waiting for an admin's Approve.`; }
      return s;
    }
    s.label = receipt ? "Send the receipt for approval" : "Send for approval"; s.act = "queue";
    s.note = `Queues this message for ${to || "(no email address)"}, with the ${receipt ? "receipt" : "invoice"} under it. An admin approves it before it goes.`;
    return s;
  }
  // Money's email adds the button to the invoice's page and a sign-off itself (the invoice under the message has
  // the link, Monzo, the bank details and the studio's sign-off), so those lines are left out of what's queued
  const forMoney = (text) => String(text || "").split(/\n\s*\n/).map((p) => p.split("\n").filter((l) => !/^(See and pay it online:|Or pay with Monzo:|Or by bank transfer)/.test(l)).join("\n")).filter((p) => p.trim() && !/^Best wishes,?\n/i.test(p)).join("\n\n");
  function paintMail(box, V) {
    const s = sendState(V);
    V.send = s;
    const tone = /waiting/.test(s.chip) ? "warn" : s.chip === "Receipt sent" ? "ok" : "";
    // (Send's top: where it is and the one thing to do, Approve or send, with Reject beside it; the words under it)
    box.querySelector("[data-act]").innerHTML = `<div class="money-top"><h3 class="money-h">Approve and send</h3>${s.chip ? `<span class="pill ${tone}">${esc(s.chip)}</span>` : ""}</div>
      ${s.waiting?.body ? `<div class="money-quote"><p class="small muted">What's waiting to go:</p><p class="pre small">${esc(s.waiting.body)}</p></div>` : ""}
      ${s.hidden ? "" : `<button type="button" class="btn main wide money-fit" data-send${s.disabled ? " disabled" : ""}>${esc(s.label)}</button>`}
      ${s.reject ? `<button type="button" class="btn danger wide money-fit" data-reject>${esc(s.reject.label)}</button>` : ""}
      <p class="small muted money-say" data-send-note>${esc(s.note)}</p>`;
    box.querySelector("[data-mail]").innerHTML = `<h3 class="money-h">The email's words</h3>
      <form class="form" data-mailform>
        ${field({ label: "Subject", name: "subject", value: V.k.subject, attrs: 'autocomplete="off" maxlength="200"' })}
        ${field({ label: "Message", name: "body", type: "textarea", rows: 5, value: V.k.body, attrs: 'spellcheck="true" maxlength="4000"' })}
      </form>
      <div class="btns two">
        ${(() => { const open = box.querySelector("[data-mailview]")?.hidden === false; return `<button type="button" class="btn money-small" data-do="see" aria-expanded="${open}">${open ? "Hide the email" : "See the email"}</button>`; })()}
        <button type="button" class="btn money-small" data-do="copy">Copy it</button>
      </div>`;
  }

  // ---- Its notes and look ----
  function paintLook(box, V) {
    const { c, k, inv } = V;
    const now = { theme: k.look.theme || c.theme, mode: k.look.mode || c.mode, paper: k.look.paper || c.paper };
    const differs = V.admin && ((k.look.theme && k.look.theme !== c.theme) || (k.look.mode && k.look.mode !== c.mode) || (k.look.paper && k.look.paper !== c.paper));
    const changed = k.note.trim() !== (inv.notes || "").trim();
    const fixed = ["paid", "void"].includes(inv.status);
    // (the look first, then the notes; How clients pay is on Send)
    box.querySelector("[data-look]").innerHTML = `<form class="form money-lookform" data-lookform>
        ${lookFields(c, now)}
        ${differs ? `<button type="button" class="btn wide" data-useall>Use for all invoices</button>` : ""}
        ${field({ label: "Notes on the invoice", name: "note", type: "textarea", rows: 2, value: k.note, placeholder: "A thank-you shows if empty", attrs: 'maxlength="800"' })}
        <p class="small muted money-say" data-notehint>${fixed ? `${inv.status === "paid" ? "Paid" : "Removed"}: these notes are for this copy only (what's shown here and the PDF); the invoice itself doesn't change.` : changed && !WAITING.includes(inv.status) ? "It was sent: saved notes go for an admin's Approve again, then the client gets the updated invoice." : "The invoice below is redrawn as you type."}</p>
        ${!fixed ? `<button type="button" class="btn wide" data-savenotes${changed ? "" : " hidden"}>${icon("check")} Save notes</button>` : ""}
      </form>`;
    paintSwatches(box);
  }
  // The look's choices (an invoice's, and a new one's before it's made): the colour, bright or dark, the paper
  function lookFields(c, now) {
    return `${(c.themes || []).length ? `<fieldset class="field"><legend>Colour <span class="muted money-legend">★ every invoice's</span></legend><div class="money-themes">${c.themes.map((t) => `<label class="money-sw"><input type="radio" name="theme" value="${esc(t.id)}"${t.id === now.theme ? " checked" : ""}><i data-b="${esc(t.band || "")}" data-a="${esc(t.accent || "")}"></i>${esc(t.name)}${t.id === c.theme ? '<b class="money-star" aria-label="(every invoice)">★</b>' : ""}</label>`).join("")}</div></fieldset>` : ""}
        <div class="two-up money-modepaper">${N.choices({ label: "Bright or dark", name: "mode", value: now.mode, options: (c.modes || ["bright", "dark"]).map((m) => [m.id || m, m === "dark" || m.id === "dark" ? "Dark" : "Bright"]) })}
        ${(c.papers || []).length ? field({ label: "Paper", name: "paper", type: "select", value: now.paper, options: c.papers.map((p) => [p.id, `${p.name}${p.id === c.paper ? " ★" : ""}`]) }) : ""}</div>`;
  }
  const paintSwatches = (root) => root.querySelectorAll(".money-sw i").forEach((i) => { if (i.dataset.b) i.style.setProperty("--b", i.dataset.b); if (i.dataset.a) i.style.setProperty("--a", i.dataset.a); });
  function themeWords(V, look) {
    const { c } = V;
    return `${(c.themes || []).find((t) => t.id === look.theme)?.name || look.theme}, ${look.mode === "dark" ? "Dark" : "Bright"}, ${(c.papers || []).find((x) => x.id === look.paper)?.name || look.paper} paper`;
  }
  let lookTimer = 0, noteTimer = 0;
  function wireInvoice(box, V) {
    const frame = box.querySelector("[data-doc] iframe");
    const redraw = () => { frame.removeAttribute("srcdoc"); frame.src = docSrc(V); box.querySelector("[data-open]").href = docSrc(V); };
    // The stage: its sums and its email, and the invoice redrawn at it
    box.querySelector("[data-stages]").addEventListener("change", async (e) => {
      const s = e.target.value;
      try {
        const staged = await api(`${A}/invoices/${V.id}/stage?stage=${s}`);
        V.staged = staged; V.inv = staged.invoice || V.inv; V.k.stage = staged.stage;
        V.k.subject = staged.email?.subject || ""; V.k.body = staged.email?.body || ""; V.k.mailStage = staged.stage;
        V.send = sendState(V);
        paintInvoice(box, V);
        redraw();
        if (box.querySelector("[data-mailview] iframe")?.getAttribute("src")) mailView(box, V);
      } catch (err) { toast(err.message, true); }
    });
    box.addEventListener("input", (e) => {
      const n = e.target.name;
      if (n === "subject") V.k.subject = e.target.value;
      if (n === "body") { V.k.body = e.target.value; if (!box.querySelector("[data-mailview]").hidden) mailView(box, V, true); }
      if (n === "note") {
        V.k.note = e.target.value;
        clearTimeout(noteTimer);
        noteTimer = setTimeout(redraw, 400);
        const changed = V.k.note.trim() !== (V.inv.notes || "").trim();
        const save = box.querySelector("[data-savenotes]");
        if (save) save.hidden = !changed;
        if (!["paid", "void"].includes(V.inv.status)) box.querySelector("[data-notehint]").textContent = changed && !WAITING.includes(V.inv.status) ? "It was sent: saved notes go for an admin's Approve again, then the client gets the updated invoice." : "The invoice below is redrawn as you type.";
      }
    });
    // The look: shown at once, and saved on the invoice (its email, page, PDF and receipt use it; no approval again)
    box.addEventListener("change", (e) => {
      const n = e.target.name;
      if (!["theme", "mode", "paper"].includes(n)) return;
      V.k.look[n] = e.target.value;
      LS(`invoicer-${n}`, e.target.value);
      redraw();
      const differs = V.admin && ["theme", "mode", "paper"].some((x) => V.k.look[x] && V.k.look[x] !== V.c[x]);
      if (Boolean(box.querySelector("[data-useall]")) !== Boolean(differs)) { paintLook(box, V); }
      if (V.inv.status === "void") return;
      const look = { theme: V.k.look.theme || V.c.theme, mode: V.k.look.mode || V.c.mode, paper: V.k.look.paper || V.c.paper };
      clearTimeout(lookTimer);
      lookTimer = setTimeout(async () => {
        try {
          const r = await post(`${A}/invoices/${V.id}/look`, { look });
          V.inv.look = r.invoice?.look || look;
          const sent = ["sent", "part_paid", "paid"].includes(V.inv.status);
          toast(`Saved on ${V.inv.number}: ${themeWords(V, look)}.${sent ? " Its page shows it now; emails from now on use it." : " It's sent like this."}`);
        } catch (err) { toast(err.message, true); }
      }, 350);
    });
    box.addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled || !box.contains(b)) return;
      if (b.matches("[data-useall]")) return useForAll(b, V, box);
      if (b.matches("[data-savenotes]")) return saveNotes(b, V);
      if (b.matches("[data-send]")) return sendNow(b, V);
      if (b.matches("[data-reject]")) return rejectNow(V);
      const what = b.dataset.do;
      // (PDF downloads it here, in Nova Phone: as a link it opened the file as a page, which the server sent back to
      // the app, so the invoice never showed; the audit, 27 Oct 2026)
      if (what === "pdf") return downloadPdf(docSrc(V, "pdf"), { name: `Novacane Studios ${V.inv.number}.pdf`, btn: b });
      if (what === "share") return share(V);
      if (what === "pay") return payment(V);
      if (what === "remove") return removeIt(b, V);
      // (the email as the client gets it is under the words, in this Send step: shown, never another screen)
      if (what === "see") return showMail(box, V, true);
      if (what === "copy") return copyText(`Subject: ${V.k.subject}\n\n${V.k.body}`, "Copied: paste it into Gmail.", box.querySelector("[name=body]"));
    });
  }
  // (the email as drawn is long: shown under its words when it's asked for, See the email or the address's job, and
  // put away again with the same button)
  function showMail(box, V, toggle) {
    const sec = box.querySelector("[data-mailview]");
    if (!sec) return;
    const open = toggle ? sec.hidden : true;
    sec.hidden = !open;
    const b = box.querySelector('[data-do="see"]');
    if (b) { b.textContent = open ? "Hide the email" : "See the email"; b.setAttribute("aria-expanded", String(open)); }
    if (!open) return;
    if (!sec.querySelector("iframe").getAttribute("src")) mailView(box, V);
    sec.scrollIntoView({ block: "start", behavior: "smooth" });
  }
  async function copyText(text, said, select) {
    try { await navigator.clipboard.writeText(text); toast(said); } catch (e) { if (select) { select.focus(); select.select(); } toast("Couldn't copy here: select it and copy it yourself.", true); }
  }
  // The invoice drawn at its full height inside the page (never a box scrolling inside it); wider than the page,
  // it's shown smaller to fit
  function sizeFrame(frame, k) {
    const wrap = frame.parentElement;
    if (k?.docH) wrap.style.setProperty("--h", `${k.docH}px`);
    let watch = null;
    const fit = () => {
      try {
        const d = frame.contentDocument;
        if (!d || !d.body || !frame.isConnected) return;
        d.documentElement.classList.add("still");
        // (the invoice at the top shown whole, over the screen: fitted to the screen's width and height both)
        const big = wrap.closest(".money-peek.big");
        const room = big ? big.clientWidth - 24 : wrap.clientWidth;
        // (in a step not shown yet: measured when it's shown, the watcher below)
        if (!room) return;
        const wide = Math.max(room, d.documentElement.scrollWidth, d.body.scrollWidth);
        const s = frame.contentWindow.getComputedStyle(d.body);
        const h = Math.ceil(d.body.getBoundingClientRect().height + parseFloat(s.marginTop) + parseFloat(s.marginBottom));
        if (h < 60) return;
        let z = wide > room + 1 ? room / wide : 1;
        if (big) z = Math.min(z, (big.clientHeight - 76) / h);
        if (z < 1) frame.style.setProperty("width", `${wide}px`); else frame.style.removeProperty("width");
        if (big) wrap.style.setProperty("--w", `${Math.ceil(Math.min(wide, room / z) * z)}px`); else wrap.style.removeProperty("--w");
        frame.style.setProperty("height", `${h}px`);
        wrap.style.setProperty("--z", String(z));
        wrap.style.setProperty("--h", `${Math.ceil(h * z)}px`);
        wrap.classList.toggle("money-zoomed", z < 1);
        if (k && !big) k.docH = Math.ceil(h * z);
      } catch (e) { /* (not ours to read) */ }
    };
    // (turned sideways: drawn again at the new width)
    let was = 0;
    // (the frame's width changes on the next frame, not while the browser is still measuring: changing it here made
    // "ResizeObserver loop completed with undelivered notifications" page errors when a tab or the email was opened)
    try { new ResizeObserver(() => { if (wrap.clientWidth !== was) { was = wrap.clientWidth; requestAnimationFrame(() => { frame.style.removeProperty("width"); fit(); }); } }).observe(wrap); } catch (e) { /* (an old browser) */ }
    frame.addEventListener("load", () => {
      fit();
      setTimeout(fit, 500);
      watch?.disconnect();
      try { watch = new ResizeObserver(() => requestAnimationFrame(fit)); watch.observe(frame.contentDocument.body); } catch (e) { watch = null; }
    });
    return fit;
  }
  async function sendNow(btn, V) {
    const s = V.send;
    const doIt = (fn, said) => busy(btn, "Sending…", async () => { try { await fn(); toast(said); await N.show(); } catch (err) { toast(err.message, true); } });
    if (s.act === "approve") return doIt(() => post(`${A}/invoices/${V.id}/approve`, {}), `Approved: ${V.inv.number} is on its way to ${V.inv.billTo?.email}.`);
    if (s.act === "approve-reminder") return doIt(() => post(`${A}/reminders/${s.waiting.id}/approve`, {}), s.receipt ? "Receipt sent." : "Reminder sent.");
    if (s.act === "queue") {
      if (!forMoney(V.k.body).trim()) return toast("Write the message first.", true);
      return busy(btn, "Queueing…", async () => {
        try { await post(`${A}/invoices/${V.id}/reminder`, { body: forMoney(V.k.body), kind: s.kind }); toast(V.admin ? "Queued: approve it with the button here to send it." : "Queued: an admin approves it before it goes."); await N.show(); } catch (err) { toast(err.message, true); }
      });
    }
  }
  // Reject (an admin): the invoice waiting for approval, or the reminder or receipt waiting; nothing is emailed
  function rejectNow(V) {
    const s = V.send;
    if (!s?.reject) return toast("There's nothing waiting to reject.", true);
    if (s.reject.what === "invoice") return askWhy(`Reject ${V.inv.number}`, "It isn't emailed. It can be changed on Create and sent for approval again.", (note) => post(`${A}/invoices/${V.id}/reject`, { note }), `${V.inv.number} rejected: nothing was emailed.`);
    return askWhy(`Reject the ${s.reject.what}`, `It isn't emailed. ${V.inv.number} stays as it is.`, () => post(`${A}/reminders/${s.waiting.id}/reject`, {}), `The ${s.reject.what} was rejected: nothing was emailed.`);
  }
  function askWhy(title, note, act, said) {
    return sheetForm(`<h2 class="sheet-title">${esc(title)}</h2><p class="sheet-text">${esc(note)}</p><form class="form" data-f novalidate>${field({ label: "Why (optional)", name: "why", attrs: 'maxlength="500" autocomplete="off"' })}<p class="form-said" role="status"></p><div class="btns"><button class="btn danger wide" type="submit">Reject it</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div></form>`,
      (el, done) => {
        el.querySelector("[data-no]").onclick = () => done(null);
        el.querySelector("[data-f]").onsubmit = (ev) => {
          ev.preventDefault();
          const b = ev.target.querySelector("[type=submit]");
          busy(b, "Rejecting…", async () => {
            try { await act(ev.target.elements.why.value.trim() || undefined); done(true); toast(said); await N.show(); } catch (err) { const m = ev.target.querySelector(".form-said"); m.textContent = err.message; m.classList.add("bad"); }
          });
        };
      });
  }
  async function removeIt(btn, V) {
    if (!(await confirm({ title: `Remove ${V.inv.number}?`, text: "It's kept on record, marked removed. Nothing is emailed.", ok: `Yes, remove ${V.inv.number}`, danger: true }))) return;
    await busy(btn, "Removing…", async () => { try { await post(`${A}/invoices/${V.id}/void`, {}); toast(`${V.inv.number} removed (kept on record).`); await N.show(); } catch (err) { toast(err.message, true); } });
  }
  async function useForAll(btn, V, box) {
    await busy(btn, "Saving…", async () => {
      try {
        const look = { theme: V.k.look.theme || V.c.theme, mode: V.k.look.mode || V.c.mode, paper: V.k.look.paper || V.c.paper };
        const r = await post(`${A}/settings`, { invoiceTheme: look.theme, invoiceMode: look.mode, invoicePaper: look.paper });
        V.c.theme = r.settings?.invoiceTheme || look.theme; V.c.mode = r.settings?.invoiceMode || look.mode; V.c.paper = r.settings?.invoicePaper || look.paper;
        toast(`Every invoice now uses ${(V.c.themes || []).find((t) => t.id === V.c.theme)?.name || V.c.theme}, ${V.c.mode}.`);
        paintLook(box, V);
      } catch (err) { toast(err.message, true); }
    });
  }
  // The Notes box's words saved on the invoice (not sent yet: straight in; sent: it goes for an admin's Approve
  // again, then the client gets the updated invoice)
  async function saveNotes(btn, V) {
    const notes = V.k.note.trim();
    const waiting = WAITING.includes(V.inv.status);
    if (!waiting && !(await confirm({ title: "Save the notes?", text: "It was sent: saved, it goes for an admin's Approve again, then the client gets the updated invoice.", ok: "Yes, save" }))) return;
    await busy(btn, "Saving…", async () => {
      try {
        await post(`${A}/invoices/${V.id}/edit`, { notes });
        toast(waiting ? `Notes saved on ${V.inv.number}. It waits for an admin's Approve.` : `Notes saved on ${V.inv.number}. Once an admin approves, the client gets the updated invoice.`);
        await N.show();
      } catch (err) { toast(err.message, true); }
    });
  }
  // The address's job, on the invoice once it's on screen: the place to do it opened, never done by itself
  async function runJob(box, V, job) {
    const flash = (sel, say) => {
      const el = box.querySelector(sel);
      if (!el || !el.isConnected) return toast(say || "That can't be done for this invoice now.", true);
      el.scrollIntoView({ block: "center" });
      el.focus({ preventScroll: true });
      el.classList.add("money-flash");
      setTimeout(() => el.classList.remove("money-flash"), 2400);
    };
    if (job === "email") return showMail(box, V);
    if (job === "pay") return canPay(V) ? payment(V) : toast(V.inv.status === "paid" ? `${V.inv.number} is paid in full.` : `${V.inv.number} hasn't been sent yet: payments are recorded once it's out.`, true);
    if (job === "share") return canShare(V) ? share(V) : toast(V.inv.status === "void" ? "Removed: it can't be shared." : "It can be shared once an admin approves it.", true);
    if (job === "pdf") return downloadPdf(docSrc(V, "pdf"), { name: `Novacane Studios ${V.inv.number}.pdf`, btn: box.querySelector("[data-pdf]") });
    if (job === "send" || job === "approve" || job === "remind") return flash("[data-send]", V.send?.note);
    if (job === "reject") return V.send?.reject ? rejectNow(V) : toast("There's nothing waiting to reject.", true);
    if (job === "remove") return flash("[data-do=remove]", V.inv.paidPence > 0 ? "Money's been paid on it, so it can't be removed." : "Only an admin removes invoices.");
  }
  // A PDF file: Nova Bot draws it and Nova Agent prints it; if that can't be done just now, its page opens ready to
  // print instead (the browser's own Save as PDF)
  async function downloadPdf(path, { method = "GET", body, name, btn } = {}) {
    const go = async () => {
      try {
        const res = await fetch(path, { method, credentials: "same-origin", headers: body === undefined ? {} : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
        if (res.status === 401 || res.status === 403) throw new Error("Sign in again to download it.");
        if (!res.ok) throw new Error("The PDF couldn't be made. Try again in a moment.");
        const blob = await res.blob();
        if (blob.type !== "application/pdf") {
          // (no "noopener" in the features: with it window.open always answers null, so it said it failed when it hadn't)
          if (method === "GET") { const w = window.open(path, "_blank"); if (w) w.opener = null; else toast("The PDF couldn't be made just now: tap Open to see it ready to print.", true); return; }
          throw new Error("The PDF couldn't be made just now. Try again in a moment.");
        }
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement("a"), { href: url, download: name });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        toast(`${name} downloaded`);
      } catch (err) { toast(err.offline || err instanceof TypeError ? "The PDF couldn't be made. Check the connection and try again." : err.message, true); }
    };
    return btn ? busy(btn, "Making…", go) : go();
  }

  // ---- Record a payment (bank transfer, Monzo, cash…; card payments come in from Stripe by themselves) ----
  function payment(V) {
    const i = V.inv;
    // (filled in with what's due now, the deposit while it's at Deposit due, else all that's left; it was always all)
    const now = V.staged && V.staged.stage === (V.staged.autoStage || stageOf(i)) ? V.staged.sums?.dueNowPence || 0 : 0;
    const amount = now > 0 && now < i.balancePence ? now : i.balancePence;
    return sheetForm(`<h2 class="sheet-title">Record a payment · ${esc(i.number)}</h2><p class="sheet-text">${esc(i.billTo?.name || "")}: ${money(i.balancePence)} left to pay of ${money(i.totalPence)}${amount < i.balancePence ? `; due now ${money(amount)}` : ""}.</p><form class="form" data-f novalidate>
        ${field({ label: "Amount (£)", name: "amount", value: pounds(amount), attrs: 'inputmode="decimal" autocomplete="off" required' })}
        ${field({ label: "Paid on", name: "paidOn", type: "date", value: ukToday(), attrs: `max="${ukToday()}" required` })}
        ${field({ label: "How", name: "method", type: "select", value: "bank", options: (data.methods || []).map((m) => [m.id, m.name]) })}
        ${field({ label: "Note (optional)", name: "note", attrs: 'maxlength="300" autocomplete="off"' })}
        <p class="form-said" role="status"></p>
        <div class="btns"><button class="btn main wide" type="submit">Save the payment</button><button type="button" class="btn quiet wide" data-no>Cancel</button></div></form>`,
      (el, done) => {
        el.querySelector("[data-no]").onclick = () => done(null);
        el.querySelector("[data-f]").onsubmit = (ev) => {
          ev.preventDefault();
          const x = ev.target.elements, said = ev.target.querySelector(".form-said");
          const bad = (t) => { said.textContent = t; said.classList.add("bad"); };
          if (!(toPence(x.amount.value) > 0)) return bad("The amount in pounds, like 150.00.");
          busy(ev.target.querySelector("[type=submit]"), "Saving…", async () => {
            try {
              await post(`${A}/invoices/${V.id}/payments`, { amount: x.amount.value.trim(), paidOn: x.paidOn.value, method: x.method.value, note: x.note.value.trim() || undefined });
              done(true);
              toast(`Payment of ${money(toPence(x.amount.value))} recorded on ${i.number}.`);
              await N.show();
            } catch (err) { bad(err.message); }
          });
        };
      });
  }

  // ---- Share it yourself: the invoice's page, sent on WhatsApp, Telegram, a text, email or the phone's own list ----
  function shareMessage(V) {
    const inv = V.inv, due = V.staged.sums?.dueNowPence || 0;
    const first = String(inv.billTo?.name || "").trim().split(/\s+/)[0] || "there";
    const monzo = due > 0 && inv.monzoUrl ? ` Or pay with Monzo: ${inv.monzoUrl}` : "";
    return `Hi ${first}, here's your invoice ${inv.number} from Novacane Studios (${due > 0 ? `${money(due)} due now` : "paid in full, thank you"}). See it and pay here: ${inv.pageUrl}${monzo} Download it as a PDF: ${inv.pageUrl}/pdf`;
  }
  function share(V) {
    let approved = false;
    return sheetForm(`<h2 class="sheet-title">Share ${esc(V.inv.number)}</h2><div data-share class="form"></div><button type="button" class="btn quiet wide" data-no>Close</button>`, (el, done) => {
      el.querySelector("[data-no]").onclick = () => done(null);
      const box = el.querySelector("[data-share]");
      const paint = () => {
        const inv = V.inv;
        if (!inv.pageUrl) {
          box.innerHTML = `<p class="sheet-text">${esc(inv.number)} hasn't been approved yet, so its page isn't open. Approving it here sends no email: it counts as sent, and you share its link yourself.</p>
            ${V.admin && WAITING.includes(inv.status) && inv.status !== "rejected" ? `<button type="button" class="btn main wide" data-approve>Approve it to share (no email)</button><p class="small muted money-say" data-sure></p>` : `<p class="sheet-text">It can be shared once an admin approves it.</p>`}`;
          const b = box.querySelector("[data-approve]");
          if (b) b.onclick = () => {
            if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "Tap again to approve"; box.querySelector("[data-sure]").textContent = `Approves ${inv.number} with no email. Tap again to be sure.`; setTimeout(() => { if (b.isConnected && b.dataset.armed) { delete b.dataset.armed; b.textContent = "Approve it to share (no email)"; box.querySelector("[data-sure]").textContent = ""; } }, 5000); return; }
            busy(b, "Approving…", async () => {
              try {
                await post(`${A}/invoices/${V.id}/approve`, { byHand: true });
                approved = true;
                toast(`${inv.number} approved to share. No email was sent.`);
                const st = await api(`${A}/invoices/${V.id}/stage?stage=${V.staged.stage}`);
                V.staged = st; V.inv = st.invoice || V.inv;
                paint();
              } catch (err) { toast(err.message, true); }
            });
          };
          return;
        }
        box.innerHTML = `${field({ label: "The message", name: "text", type: "textarea", rows: 4, value: shareMessage(V), attrs: 'maxlength="1000"' })}
          <div class="btns two money-ways">
            ${navigator.share ? `<button type="button" class="btn main" data-w="device">${icon("share")} Share…</button>` : ""}
            <a class="btn" data-w="wa" target="_blank" rel="noopener">WhatsApp</a>
            <a class="btn" data-w="tg" target="_blank" rel="noopener">Telegram</a>
            <a class="btn" data-w="sms">Text message</a>
            <a class="btn" data-w="mail">${icon("mail")} Email</a>
            <button type="button" class="btn" data-w="copy">Copy message</button>
            <button type="button" class="btn" data-w="link">Copy link</button>
            ${inv.monzoUrl ? `<button type="button" class="btn" data-w="monzo">Copy Monzo link</button>` : ""}
          </div>
          <p class="small muted money-say">Share… opens your phone's own list (Instagram, Messenger, Signal, Snapchat…). Copy Monzo link: it opens Monzo with the amount and the invoice number filled in. Anyone with the link can see the invoice and pay it, so send it only to them.</p>`;
        const ta = box.querySelector("[name=text]");
        const links = () => {
          const t = ta.value.trim(), e = encodeURIComponent;
          box.querySelector("[data-w=wa]").href = `https://wa.me/?text=${e(t)}`;
          box.querySelector("[data-w=tg]").href = `https://t.me/share/url?url=${e(inv.pageUrl)}&text=${e(t.replace(inv.pageUrl, "").trim())}`;
          box.querySelector("[data-w=sms]").href = `sms:?&body=${e(t)}`;
          box.querySelector("[data-w=mail]").href = `mailto:${e(inv.billTo?.email || "")}?subject=${e(`Invoice ${inv.number} from Novacane Studios`)}&body=${e(t)}`;
        };
        ta.addEventListener("input", links);
        links();
        box.querySelectorAll("button[data-w]").forEach((b) => (b.onclick = async () => {
          const w = b.dataset.w;
          if (w === "device") { try { await navigator.share({ title: `Invoice ${inv.number}`, text: ta.value.trim().replace(inv.pageUrl, "").trim(), url: inv.pageUrl }); } catch (e) { /* (closed) */ } return; }
          if (w === "copy") return copyText(ta.value.trim(), "The message copied.", ta);
          if (w === "link") return copyText(inv.pageUrl, "The link copied.");
          if (w === "monzo") return copyText(inv.monzoUrl, "The Monzo link copied.");
        }));
      };
      paint();
    }).then(() => { if (approved) N.show(); });
  }

  // ---- Its history: its details, payments, reminders and receipts, and what happened ----
  async function drawHistory(box, id, ui) {
    ui.back(`#money/invoice/${id}`);
    let d;
    try { d = await api(`${A}/invoices/${encodeURIComponent(id)}`); } catch (err) { if (err.status === 404) return missing(box, ui, "That invoice isn't there"); throw err; }
    const inv = d.invoice, admin = !!data.canDecide;
    ui.title(`History · ${inv.number}`);
    const facts = [["Billed to", inv.billTo?.name], ["Goes to", inv.billTo?.email || "No email yet: add one on Create to send it"], ["Total", `${money(inv.totalPence)}${inv.vatRate ? ` (incl. ${inv.vatRate}% VAT)` : ""}`],
      inv.paidPence ? ["Paid", money(inv.paidPence)] : null, ["sent", "part_paid"].includes(inv.status) ? ["Left to pay", money(inv.balancePence)] : null,
      ["Issued", day(inv.issueDate)], [inv.overdue ? "Was due" : "Due", day(inv.dueDate)], inv.sentAt ? ["Sent", when(inv.sentAt)] : null,
      inv.decidedByName ? [inv.status === "rejected" ? "Rejected by" : "Approved by", inv.decidedByName] : null, ["Written", `${inv.createdBy === "agent" ? "by Agent" : "in Nova"}${inv.createdAt ? ` · ${when(inv.createdAt)}` : ""}`]].filter((f) => f && f[1]);
    const none = (t = "None yet.") => `<p class="muted small money-say">${t}</p>`;
    const pays = d.payments || [], rems = d.reminders || [], log = d.log || [];
    box.innerHTML = `<div class="card"><p class="kicker">${esc(inv.number)} · ${esc(STATUS[inv.status] || inv.status)}</p><div class="facts">${facts.map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div></div>
      <h3 class="h">Payments</h3>
      ${pays.length ? list(pays.map((p) => row({ icon: "money", title: `${money(p.amountPence)} · ${p.methodName || p.method}`, text: [day(p.paidOn), p.note, p.byName, p.removed ? "taken back" : ""].filter(Boolean).join(" · "), cls: p.removed ? "done-row" : "" })))
        + (admin ? pays.filter((p) => !p.removed && p.method !== "stripe").map((p) => `<button type="button" class="btn quiet wide money-small" data-takeback="${esc(p.id)}" data-amt="${esc(p.amountPence)}">Take back ${money(p.amountPence)} (${esc(day(p.paidOn))})</button>`).join("") : "") : none()}
      <h3 class="h">Reminders and receipts</h3>
      ${rems.length ? rems.map((r) => { const what = r.kind === "receipt" ? "Receipt" : "Reminder"; return `<div class="card money-rem"><p class="kicker">${what}</p><p class="small muted">${esc([`Written ${when(r.createdAt)}`, r.status === "sent" ? `sent ${when(r.sentAt)}` : r.status === "pending_approval" ? "waiting for approval" : r.status === "rejected" ? `rejected${r.decidedByName ? ` by ${r.decidedByName}` : ""}` : r.status === "failed" ? "didn't send" : r.status, r.error].filter(Boolean).join(" · "))}</p>${r.body ? `<p class="pre small">${esc(r.body)}</p>` : ""}${admin && r.status === "pending_approval" ? `<div class="btns two"><button type="button" class="btn main" data-rem="approve" data-id="${esc(r.id)}" data-what="${what}">${icon("send")} Approve and email it</button><button type="button" class="btn danger" data-rem="reject" data-id="${esc(r.id)}" data-what="${what}">Reject</button></div>` : r.status === "pending_approval" ? `<p class="small muted">An admin approves it before it goes.</p>` : ""}</div>`; }).join("") : none()}
      <h3 class="h">What happened</h3>
      ${log.length ? list(log.slice(-20).reverse().map((l) => row({ icon: "clock", title: EVENTS[l.event] || l.event, text: [when(l.at), l.byName, l.detail].filter(Boolean).join(" · ") }))) : none("Nothing yet.")}
      <a class="btn wide" href="#money/invoice/${esc(inv.id)}">${icon("back")} Back to ${esc(inv.number)}</a>`;
    box.querySelectorAll("[data-takeback]").forEach((b) => b.addEventListener("click", async () => {
      if (!(await confirm({ title: `Take back ${money(b.dataset.amt)}?`, text: "What's left to pay and the stage follow it.", ok: "Take it back", danger: true }))) return;
      busy(b, "Taking back…", async () => { try { await post(`${A}/payments/${b.dataset.takeback}/remove`, {}); toast("Payment taken back."); await N.show(); } catch (err) { toast(err.message, true); } });
    }));
    box.querySelectorAll("[data-rem]").forEach((b) => b.addEventListener("click", () => {
      const what = b.dataset.what;
      if (b.dataset.rem === "approve") return busy(b, "Sending…", async () => { try { await post(`${A}/reminders/${b.dataset.id}/approve`, {}); toast(`${what} sent.`); await N.show(); } catch (err) { toast(err.message, true); } });
      askWhy(`Reject the ${what.toLowerCase()}`, `It isn't emailed. ${inv.number} stays as it is.`, () => post(`${A}/reminders/${b.dataset.id}/reject`, {}), `The ${what.toLowerCase()} was rejected: nothing was emailed.`);
    }));
  }

  // (the email as the client gets it: in the invoice's Send step now, under its words, mailView above)

  // ---- A new invoice, or changing one ----
  // Mastering: £30 a song for 3 to 10 songs, £50 for 1 or 2 (the price list's rule)
  function masteringRule(lines, c) {
    const m = lines.filter((l) => l.id === "master-1" || l.id === "master-3");
    const songs = m.reduce((s, l) => s + (Number(l.qty) || 0), 0);
    const want = songs >= 3 && songs <= 10 ? "master-3" : "master-1";
    const svc = (c.services || []).find((s) => s.id === want);
    let changed = false;
    for (const l of m) { if (l.id === want || !svc) continue; l.id = want; l.description = svc.name; l.unit = pounds(svc.pricePence); changed = true; }
    return changed;
  }
  const lineAmount = (l) => Math.round((Number(l.qty) || 0) * (toPence(l.unit) || 0));
  async function drawForm(box, inv, ui, ask, step = "create", peek = null) {
    ui.back(inv ? `#money/invoice/${inv.id}` : listHash());
    ui.title(inv ? `Edit ${inv.number}` : "New invoice");
    const tabbed = !inv;
    const c = await cat();
    if (!clients) clients = await api("/app/api/clients?filter=all").then((r) => (r.clients || []).filter((x) => x.name), () => null);
    const cl = clients || [];
    const sent = inv && ["sent", "part_paid"].includes(inv.status);
    // (an admin can make it and send it in one tap: made, approved and emailed, the three steps it took before)
    if (!inv && !data) await load().catch(() => null);
    const adminNow = !!data?.canDecide;
    const findClient = (name) => cl.find((x) => x.name.toLowerCase() === String(name || "").trim().toLowerCase());
    let lines = inv ? (inv.lines || []).map((l) => ({ description: l.description, qty: String(l.qty), unit: pounds(l.unitPence) })) : [];
    let billing = inv ? inv.billing : ask?.get("billing") === "full" ? "full" : "deposit";
    const name0 = inv ? inv.billTo?.name || "" : (ask?.get("name") || "").slice(0, 120);
    const email0 = inv ? inv.billTo?.email || "" : (ask?.get("email") || "").slice(0, 200) || findClient(name0)?.email || "";
    const issue0 = inv?.issueDate || ukToday();
    // (a new invoice is made in the look last chosen here or on Nova Desk, else the studio's)
    // (one already made: drawn as it changes in its own look)
    const look = inv ? { theme: inv.look?.theme || c.theme, mode: inv.look?.mode || c.mode, paper: inv.look?.paper || c.paper } : { theme: LS("invoicer-theme") || c.theme, mode: LS("invoicer-mode") || c.mode, paper: LS("invoicer-paper") || c.paper };
    if (!(c.themes || []).some((t) => t.id === look.theme)) look.theme = c.theme;
    if (!(c.papers || []).some((p) => p.id === look.paper)) look.paper = c.paper;
    if (!["bright", "dark"].includes(look.mode)) look.mode = c.mode;
    // (Create is who it's to and what it's for, compact: the client's pick beside their name, the dates side by side,
    // each line two rows; its notes and look are on Look, its preview too. Sideways, who on the left and what on the
    // right. The user, 28 Oct 2026: "create should be about putting details and packages in and shouldn't require a
    // long scroll down at all".)
    const fieldsHtml = `<div class="money-split money-create">
        <div class="money-col">
        <div class="money-whorow"><label class="field"><span>Artist</span><input class="input" name="billName" list="money-clients" value="${esc(name0)}" autocomplete="off" required placeholder="Name" maxlength="120"><datalist id="money-clients">${cl.slice(0, 300).map((x) => `<option value="${esc(x.name)}"></option>`).join("")}</datalist></label>
        ${cl.length ? `<button type="button" class="btn money-pick" data-clients aria-label="Choose a client" title="Choose a client">${icon("user")}</button>` : ""}</div>
        ${field({ label: "Email", name: "billEmail", type: "email", value: email0, placeholder: "name@example.com", attrs: 'maxlength="200"' })}
        <fieldset class="field"><legend>Before or after the session</legend><div class="seg"><label><input type="radio" name="billing" value="deposit"${billing !== "full" ? " checked" : ""}>Before: a deposit</label><label><input type="radio" name="billing" value="full"${billing === "full" ? " checked" : ""}>After: in full</label></div></fieldset>
        <div class="two-up money-dates">${field({ label: "Issued", name: "issueDate", type: "date", value: issue0, attrs: "required" })}${field({ label: billing === "full" ? "Payment due" : "Balance due", name: "dueDate", type: "date", value: inv?.dueDate || addDays(issue0, dueDays()), attrs: "required" })}</div>
        </div>
        <div class="money-col">
        <div class="money-lines" data-lines></div>
        <div class="btns two"><button type="button" class="btn" data-add="service">${icon("plus")} A service</button><button type="button" class="btn" data-add="other">${icon("plus")} Something else</button></div>
        <p class="small muted money-say" data-hint hidden></p>
        <div class="card money-sumcard"><ul class="lines money-sums" data-sums></ul></div>
        <p class="form-said" data-said role="status"></p>
        <p class="small muted money-say">${!inv && adminNow ? "Make and send emails it to them now, approved. Send later keeps it waiting for an Approve." : sent ? "It was sent: saved, it goes to an admin's Approve again, then the client gets the updated invoice." : "It waits for an admin's Approve before anything is emailed."}</p>
        </div></div>
        <div class="money-actbar${!inv && adminNow ? " two" : ""}">${!inv && adminNow ? `<button class="btn main" type="button" data-andsend>${icon("send")} Make and send</button><button class="btn" type="submit">${icon("check")} Send later</button>` : `<button class="btn main wide" type="submit">${icon("check")} ${inv ? "Save changes" : "Make the invoice"}</button>`}</div>`;
    // (a new one's notes: on its Look step, with its look, as an invoice's own are)
    const notesHtml = field({ label: "Notes on the invoice", name: "notes", type: "textarea", rows: 2, value: "", placeholder: "Session on 21 October, 2pm", attrs: 'maxlength="800"' });
    // (the invoice itself is drawn at the top of every stage, peekHtml)
    const previewHtml = `<section class="money-live" aria-label="Live preview">
          <button type="button" class="btn wide" data-preview>${icon("pdf")} PDF of this draft</button>
          <p class="small muted money-say" data-livestate>As it will look: drawn at the top as you type, nothing is saved.</p>
        </section>`;
    // (a new invoice: its three steps, Create, Look and Send, one form across them; changing one already made, the
    // form is its Create step's, paintCreate)
    const hrefOf = (s) => stepHref(["new"], ask || new URLSearchParams(), s);
    box.innerHTML = tabbed ? `${stepTabs(step, hrefOf)}${peekHtml("data-live", "Live preview of the invoice")}<form class="form money-steps" id="inv" novalidate>
        <div class="money-pane" data-pane="create" hidden>${stageHead("create")}${fieldsHtml}${nextBtn("create")}</div>
        <div class="money-pane" data-pane="look" hidden>${stageHead("look")}<div class="money-split"><div class="money-col"><section class="card money-look" aria-label="On the invoice"><div class="form money-lookform">${lookFields(c, look)}${notesHtml}</div></section></div>${previewHtml}</div>${nextBtn("look")}</div>
        <div class="money-pane" data-pane="send" hidden>${stageHead("send")}<section class="card money-mail" aria-label="Make it"><h3 class="money-h">Make it, then send it</h3>
          <p class="small muted">Make the invoice first: it's saved and waits for an admin's Approve; nothing is emailed until then. Its email, Approve and email and Share are here once it's made.</p>
          <button class="btn main wide" type="submit">${icon("check")} Make the invoice</button></section>${nextBtn("send")}</div>
        <div class="money-pane" data-pane="paid" hidden>${stageHead("paid")}<div class="card"><p class="small muted">Once it's made and sent, what's been paid and what's left show here, with Record a payment.</p></div></div>
      </form>` : `<form class="form" id="inv" novalidate>${fieldsHtml}</form>`;
    if (tabbed) paintSwatches(box);
    const steps = tabbed ? wireSteps(box, step, hrefOf) : null;
    const f = box.querySelector("#inv");
    const x = f.elements;
    const vat = Number(data.settings?.vatRate || 0);
    const depositPct = c.depositPercent || 50;
    const setBilling = (b) => {
      billing = b === "full" ? "full" : "deposit";
      f.querySelector("[name=dueDate]").closest(".field").querySelector("span").textContent = billing === "full" ? "Payment due" : "Balance due";
      sums();
    };
    const sums = () => {
      const sub = lines.reduce((t, l) => t + lineAmount(l), 0);
      const v = Math.round((sub * vat) / 100);
      f.querySelector("[data-sums]").innerHTML = `${vat ? `<li class="line"><span class="muted">VAT ${esc(vat)}%</span><span>${money(v)}</span></li>` : ""}<li class="line total"><span>Total</span><span>${money(sub + v)}</span></li>${billing === "deposit" ? `<li class="line"><span class="muted">Deposit (${depositPct}%)</span><span>${money(Math.round(((sub + v) * depositPct) / 100))}</span></li>` : ""}`;
      lines.forEach((l, n) => { const el = f.querySelector(`[data-amt="${n}"]`); if (el) el.textContent = money(lineAmount(l)); });
      const from = lines.find((l) => (c.services || []).find((s) => s.id === l.id && s.from));
      if (peekLine) peekLine.innerHTML = `<b>${esc(inv ? inv.number : "New")}</b><span>${esc(x.billName.value.trim() || "No artist yet")}</span><b>${money(sub + v)}</b><span>${billing === "deposit" ? `${money(Math.round(((sub + v) * depositPct) / 100))} deposit` : "in full"}</span>`;
      const hint = f.querySelector("[data-hint]");
      hint.hidden = !from;
      hint.textContent = from ? "Custom production is from £250: type the price you agreed." : "";
      live();
    };
    const drawLines = () => {
      masteringRule(lines, c);
      // (each line two rows: what it's for with its amount, then how many, the price and Remove)
      f.querySelector("[data-lines]").innerHTML = lines.length ? lines.map((l, n) => `<div class="card line-edit money-line">
          <label class="field"><span class="money-linehead"><span>What it's for</span><b data-amt="${n}">${money(lineAmount(l))}</b></span><input class="input" name="d${n}" value="${esc(l.description)}" required maxlength="200"></label>
          <div class="money-lineq">${field({ label: "How many", name: `q${n}`, type: "number", value: l.qty, attrs: 'min="1" step="1"' })}${field({ label: "Price of one (£)", name: `u${n}`, value: l.unit, attrs: 'inputmode="decimal" autocomplete="off"' })}<button type="button" class="btn quiet money-del" data-del-line="${n}" aria-label="Remove this line" title="Remove this line">${icon("trash")}</button></div></div>`).join("") : `<p class="muted add-line">Nothing yet: add a service or something else.</p>`;
      sums();
    };
    // ---- The live preview: what's typed so far, drawn by Nova Bot as the invoice will look (nothing saved), at the
    // top of the screen; changing one already made, in its own invoice at the top (peek, from paintCreate) ----
    const frame = peek?.frame || box.querySelector("[data-live] iframe");
    const fit = peek?.fit || (frame ? sizeFrame(frame, null) : () => {});
    const peekLine = peek?.line || box.querySelector("[data-peekline]");
    // (a new invoice with nothing in it yet: only its line at the top, not an empty picture pushing Make the invoice
    // off the first screen; the picture comes as soon as there's an artist or a line. Decided with the user's say-so,
    // 2 Nov 2026, "reduce the amount of clicks … and the scrolling as well")
    const peekBox = peekLine?.closest("[data-peek]");
    const peekEmpty = () => peekBox?.classList.toggle("money-peek-empty", !inv && !lines.length && !x.billName.value.trim());
    // (what's typed so far, drawn again in the frame it's shown whole in)
    if (frame) frame.drawDraft = async (f) => { await blankFrame(f); const r = await post(`${A}/invoices/preview`, draft()); if (r.html) await paintHtml(f, r.html); };
    if (!peek) wirePeek(box, (f) => frame?.drawDraft(f));
    let previewTimer = 0, previewAsk = 0, frameUp = null;
    const draft = () => ({ billName: x.billName.value.trim(), billEmail: x.billEmail.value.trim(), lines: lines.map((l) => ({ description: String(l.description || "").trim(), qty: Number(l.qty) || 1, unit: String(l.unit) })), issueDate: x.issueDate.value, dueDate: x.dueDate.value, notes: x.notes ? x.notes.value.trim() : inv?.notes || "", billing, stage: billing === "full" ? "balance" : "deposit", theme: look.theme, mode: look.mode, paper: look.paper });
    const live = () => {
      peekEmpty();
      if (!frame) return;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(async () => {
        const n = ++previewAsk;
        try {
          const r = await post(`${A}/invoices/preview`, draft());
          if (n !== previewAsk || !r.html || !frame.isConnected) return;
          // (a frame showing the saved invoice is made blank for it first)
          if (!frame.hasAttribute("srcdoc")) frameUp = null;
          frameUp ||= blankFrame(frame);
          await frameUp;
          await paintHtml(frame, r.html);
          fit();
          setTimeout(fit, 300);
          const ls = box.querySelector("[data-livestate]");
          if (ls) ls.textContent = `${billing === "full" ? "Payment due" : "Deposit due"} · ${(c.themes || []).find((t) => t.id === look.theme)?.name || look.theme} · ${look.mode === "dark" ? "Dark" : "Bright"} · ${(c.papers || []).find((p) => p.id === look.paper)?.name || look.paper} paper: as it will look, nothing is saved.`;
        } catch (err) { const ls = box.querySelector("[data-livestate]"); if (n === previewAsk && ls) ls.textContent = err.message; }
      }, 250);
    };
    f.addEventListener("input", (e) => {
      const m = e.target.name?.match(/^([dqu])(\d+)$/);
      if (m) { const l = lines[Number(m[2])]; if (l) { if (m[1] === "d") l.description = e.target.value; if (m[1] === "q") l.qty = e.target.value; if (m[1] === "u") l.unit = e.target.value; } sums(); return; }
      if (["billName", "billEmail", "issueDate", "dueDate", "notes"].includes(e.target.name)) { if (e.target.name === "billName") sums(); else live(); }
    });
    f.addEventListener("change", (e) => {
      const n = e.target.name;
      if (n === "billing") setBilling(e.target.value);
      // (a new one's look, chosen on its Look step: kept in this browser as on an invoice's own Look, and drawn)
      if (["theme", "mode", "paper"].includes(n)) { look[n] = e.target.value; LS(`invoicer-${n}`, e.target.value); live(); }
      if (n === "billName") { const cc = findClient(e.target.value); if (cc && cc.email && !x.billEmail.value) { x.billEmail.value = cc.email; live(); } }
      if (n === "issueDate" && (!x.dueDate.value || x.dueDate.value < x.issueDate.value)) { x.dueDate.value = addDays(x.issueDate.value, dueDays()); live(); }
      if (/^q\d+$/.test(n || "") && masteringRule(lines, c)) drawLines();
    });
    box.addEventListener("click", async (e) => {
      const del = e.target.closest("[data-del-line]");
      if (del) { lines.splice(Number(del.dataset.delLine), 1); drawLines(); return; }
      if (e.target.closest("[data-clients]")) {
        const who = await pickFrom("Choose a client", cl.slice(0, 300).map((cc) => ({ v: cc.id, title: cc.name, text: cc.email || "" })));
        const cc = cl.find((y) => String(y.id) === String(who));
        if (cc) { x.billName.value = cc.name; if (cc.email) x.billEmail.value = cc.email; live(); }
        return;
      }
      const add = e.target.closest("[data-add]");
      if (!add) return;
      if (add.dataset.add === "other") { lines.push({ description: "", qty: "1", unit: "" }); drawLines(); f.querySelector(`[name="d${lines.length - 1}"]`)?.focus(); return; }
      const svc = c.services || [];
      if (!svc.length) return toast("The price list didn't load: add it with Something else.", true);
      const groups = [...new Set(svc.map((s) => s.group || "Services"))];
      const got = await pickFrom("Add a service", groups.flatMap((g) => [{ group: g }, ...svc.filter((s) => (s.group || "Services") === g).map((s) => ({ v: s.id, title: s.name, text: `${s.from ? "from " : ""}${money(s.pricePence)}${s.note ? ` · ${s.note}` : ""}` }))]));
      const s = svc.find((y) => String(y.id) === String(got));
      if (!s) return;
      // (the same service again: one more of it)
      const same = lines.find((l) => l.id === s.id);
      if (same && !s.from) same.qty = String((Number(same.qty) || 0) + 1);
      else lines.push({ id: s.id, description: s.name, qty: "1", unit: pounds(s.pricePence) });
      drawLines();
    });
    f.querySelector("[data-preview]")?.addEventListener("click", (e) => downloadPdf(`${A}/invoices/preview/pdf`, { method: "POST", body: draft(), name: `Novacane Studios draft${x.billName.value.trim() ? ` for ${x.billName.value.trim()}` : ""}.pdf`, btn: e.currentTarget }));
    // (asked once before it emails: the user, 2 Nov 2026, "yes" to a "Send to …?" first)
    f.querySelector("[data-andsend]")?.addEventListener("click", async () => {
      const email = x.billEmail.value.trim(), name = x.billName.value.trim();
      const b = f.querySelector('.money-actbar [type="submit"]');
      if (!name || !lines.length || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { f.dataset.andsend = "1"; return f.requestSubmit(b); }
      if (!(await confirm({ title: `Send it to ${email}?`, text: `${name}'s invoice is made, approved and emailed to them now.`, ok: "Make and send" }))) return;
      f.dataset.andsend = "1";
      f.requestSubmit(b);
    });
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const said = f.querySelector("[data-said]");
      const problem = (t) => { if (steps) steps.show("create", true); said.textContent = t; said.classList.add("bad"); said.scrollIntoView({ block: "center" }); };
      const name = x.billName.value.trim();
      // (only a tap on Make and send it sends: Enter in a box never does)
      const andSend = !inv && f.dataset.andsend === "1";
      delete f.dataset.andsend;
      if (!name) return problem("Who's it to?");
      if (andSend && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.billEmail.value.trim())) return problem("Add their email to send it, or Make it, send later.");
      if (!lines.length) return problem("Add at least one service.");
      if (lines.some((l) => !String(l.description || "").trim() || !(toPence(l.unit) >= 0))) return problem("Each line needs what it's for and a price.");
      const client = findClient(name);
      const body = { billName: name, billEmail: x.billEmail.value.trim(), lines: lines.map((l) => ({ description: l.description.trim(), qty: Number(l.qty) || 1, unit: String(l.unit) })), issueDate: x.issueDate.value, dueDate: x.dueDate.value, ...(x.notes ? { notes: x.notes.value.trim() } : {}), billing, ...(client ? { clientId: client.id } : {}) };
      // (a new one keeps the look it was made in)
      if (!inv) body.look = { ...look };
      await busy(ev.submitter?.type === "submit" ? ev.submitter : f.querySelector("[type=submit]"), "Saving…", async () => {
        try {
          const r = await post(inv ? `${A}/invoices/${inv.id}/edit` : `${A}/invoices`, body);
          const made = r.invoice || inv;
          f.classList.remove("dirty");
          if (inv) kept.delete(String(inv.id));
          if (andSend) {
            try { await post(`${A}/invoices/${made.id}/approve`, {}); toast(`${made.number} is made and on its way to ${x.billEmail.value.trim()}.`); }
            catch (err) { toast(`${made.number} is made, but it didn't send: ${err.message}. Approve it on Send.`, true); }
          } else toast(inv ? `${made.number} saved. It waits for an admin's Approve${sent ? ", then the client gets the updated invoice" : ""}.` : `${made.number} is made. It waits for an admin's Approve before it's emailed.`);
          // (to its next step: waiting for an Approve, that's Send; the same address again is drawn again)
          const to = `#money/invoice/${made.id}`;
          if (location.hash === to) N.show(); else location.hash = to;
        } catch (err) { problem(`Not saved: ${err.message}`); }
      });
    });
    setBilling(billing);
    drawLines();
    steps?.first();
  }
  // A choice of many, in a sheet: rows, set under headings ({ group }) when there are some
  function pickFrom(title, items) {
    let html = "", open = [];
    const flush = () => { if (open.length) { html += list(open); open = []; } };
    for (const it of items) {
      if (it.group) { flush(); html += `<h3 class="h">${esc(it.group)}</h3>`; continue; }
      open.push(row({ button: `data-v="${esc(it.v)}"`, icon: "plus", title: it.title, text: it.text }));
    }
    flush();
    return sheetForm(`<h2 class="sheet-title">${esc(title)}</h2>${html}<button type="button" class="btn quiet wide" data-no>Cancel</button>`, (el, done) => {
      el.querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => done(b.dataset.v)));
      el.querySelector("[data-no]").onclick = () => done(null);
    });
  }
  // A page of Nova Bot's (the live preview) drawn in a frame of this page: the page's rules can't run its own
  // styles, so they're given to it as a style sheet made here, and its own font as a font made here
  function blankFrame(frame) {
    return new Promise((resolve) => { frame.addEventListener("load", () => resolve(), { once: true }); frame.srcdoc = "<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>"; });
  }
  const fonts = new Map();
  async function paintHtml(frame, html) {
    const doc = frame.contentDocument, win = frame.contentWindow;
    if (!doc || !win) return;
    // (its styles, scripts and style="" taken out of the words first: even parsed, the page's rules report them)
    let css = "";
    const clean = String(html).replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_, t) => { css += `${t}\n`; return ""; }).replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/\sstyle\s*=\s*("[^"]*"|'[^']*')/gi, " data-money-style=$1");
    const parsed = new DOMParser().parseFromString(clean, "text/html");
    parsed.querySelectorAll("script, link, meta, base, title").forEach((n) => n.remove());
    const faces = [];
    css = css.replace(/@font-face\s*\{[^}]*\}/g, (r) => { faces.push(r); return ""; });
    try { const sheet = new win.CSSStyleSheet(); sheet.replaceSync(css); doc.adoptedStyleSheets = [sheet]; } catch (e) { /* (an old browser: the words, unstyled) */ }
    doc.documentElement.className = `${parsed.documentElement.className || ""} still`.trim();
    doc.body.replaceWith(doc.importNode(parsed.body, true));
    doc.querySelectorAll("[data-money-style]").forEach((el) => { el.style.cssText = el.dataset.moneyStyle; el.removeAttribute("data-money-style"); });
    doc.querySelectorAll("a[href]").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
    for (const r of faces) {
      const fam = r.match(/font-family\s*:\s*["']?([^;"'}]+)/i)?.[1];
      const src = r.match(/url\(\s*["']?(data:[^)"']+)/i)?.[1];
      if (!fam || !src || !/;base64,/.test(src)) continue;
      try {
        const key = `${fam}:${src.length}:${src.slice(-40)}`;
        if (!fonts.has(key)) { const bin = atob(src.slice(src.indexOf(",") + 1)); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); fonts.set(key, buf.buffer); }
        const desc = {};
        const w = r.match(/font-weight\s*:\s*([^;}]+)/i)?.[1]; if (w) desc.weight = w.trim();
        const st = r.match(/font-stretch\s*:\s*([^;}]+)/i)?.[1]; if (st) desc.stretch = st.trim();
        const face = new win.FontFace(fam.trim(), fonts.get(key), desc);
        await face.load();
        doc.fonts.add(face);
      } catch (e) { /* (the phone's own fonts instead) */ }
    }
  }

  // ---- Expenses ----
  function drawExpenses(box, ui) {
    ui.action({ icon: "plus", label: "Add an expense", href: "#money/expense/new" });
    const ex = data.expenses || [];
    const toConfirm = ex.filter((e) => e.status === "unconfirmed" || e.status === "pending");
    const rest = ex.filter((e) => !toConfirm.includes(e));
    const months = [...new Set(rest.map((e) => e.spentOn.slice(0, 7)))];
    const exRow = (e) => row({ href: `#money/expense/${e.id}`, icon: "money", title: `${money(e.amountPence)} · ${e.category}`, text: [day(e.spentOn), e.supplier, e.note].filter(Boolean).join(" · "), end: e.receiptId ? `<span class="pill">Receipt</span>` : "" });
    box.innerHTML = `${partTabs("expenses")}${statsBar(false)}
      ${toConfirm.length ? `<h3 class="h">To confirm (noted by Nova Agent)</h3>${list(toConfirm.map(exRow))}` : ""}
      ${months.length ? months.map((m) => { const these = rest.filter((e) => e.spentOn.startsWith(m)); return `<h3 class="h">${esc(new Date(`${m}-15`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }))} · ${money(these.reduce((t, e) => t + e.amountPence, 0))}</h3>${list(these.map(exRow))}`; }).join("") : empty({ icon: "money", title: "No expenses yet", action: `<a class="btn main" href="#money/expense/new">${icon("plus")} Add one</a>` })}`;
  }
  function drawExpenseForm(box, id, ui) {
    ui.back("#money/expenses");
    const e = id === "new" ? null : (data.expenses || []).find((x) => String(x.id) === id);
    ui.title(e ? "Expense" : "Add an expense");
    box.innerHTML = `<form class="form" id="exf" novalidate>
        ${field({ label: "Amount (£)", name: "amount", type: "number", value: e ? pounds(e.amountPence) : "", attrs: 'step="0.01" min="0.01"', required: true })}
        ${field({ label: "What for", name: "category", type: "select", value: e?.category || "Other", options: (data.categories || ["Other"]).map((c) => [c, c]) })}
        ${field({ label: "Paid to", name: "supplier", value: e?.supplier || "" })}
        ${field({ label: "Day", name: "spentOn", type: "date", value: e?.spentOn || N.today(), attrs: `max="${N.today()}"` })}
        ${field({ label: "Note (optional)", name: "note", value: e?.note || "" })}
        <label class="field"><span>Receipt (a photo or PDF)</span><input class="input file" type="file" name="receipt" accept="image/*,application/pdf"></label>
        ${e?.receiptId ? `<a class="btn" href="/receipts/${esc(e.receiptId)}" target="_blank" rel="noopener">See the receipt</a>` : ""}
        <p class="form-said" id="ex-said" role="status"></p>
        <button class="btn main wide" type="submit">${icon("check")} ${e ? "Save" : "Add it"}</button>
        ${e && (e.status === "unconfirmed" || e.status === "pending") ? `<button type="button" class="btn wide" data-ex="confirm">${icon("check")} Confirm it</button>` : ""}
        ${e ? `<button type="button" class="btn danger wide" data-ex="delete">${icon("trash")} Remove</button>` : ""}
      </form>`;
    const f = box.querySelector("#exf");
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const x = f.elements, said = box.querySelector("#ex-said");
      if (!x.amount.value) { said.textContent = "How much was it?"; said.classList.add("bad"); return; }
      await busy(f.querySelector("[type=submit]"), "Saving…", async () => {
        try {
          let receiptId;
          const file = x.receipt.files?.[0];
          if (file) {
            const res = await fetch("/actions/receipts", { method: "POST", credentials: "same-origin", headers: { "Content-Type": file.type || "application/octet-stream", "X-Nova-Visualizer": "1" }, body: file });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.receipt) throw new Error(res.status === 503 ? "The receipt couldn't be kept: the studio's computer is off. Add it without the receipt, or try later." : d.message || d.error || "The receipt didn't upload");
            receiptId = d.receipt.id;
          }
          const body = { amount: x.amount.value, category: x.category.value, supplier: x.supplier.value.trim(), spentOn: x.spentOn.value, note: x.note.value.trim(), ...(receiptId ? { receiptId } : {}) };
          await post(e ? `${A}/expenses/${e.id}/edit` : `${A}/expenses`, body);
          f.classList.remove("dirty");
          toast(e ? "Saved" : "Expense added");
          location.hash = "#money/expenses";
        } catch (err) { said.textContent = `Not saved: ${err.message}`; said.classList.add("bad"); }
      });
    });
    box.querySelectorAll("[data-ex]").forEach((b) => b.addEventListener("click", async () => {
      const what = b.dataset.ex;
      if (what === "delete" && !(await confirm({ title: `Remove this ${money(e.amountPence)} expense?`, ok: "Remove", danger: true }))) return;
      try { await post(`${A}/expenses/${e.id}/${what}`, {}); toast(what === "delete" ? "Removed" : "Confirmed"); location.hash = "#money/expenses"; } catch (err) { toast(err.message, true); }
    }));
  }

  // ---- The tax year ----
  function drawTax(box, ui) {
    const t = data.summary?.taxYear || {};
    const cats = t.outByCategory || [];
    const most = Math.max(1, ...cats.map((c) => c.pence));
    const can = !!data.canDecide;
    box.innerHTML = `${partTabs("tax")}${statsBar(false)}
      <p class="lead">Tax year ${esc(t.name || "")}</p>
      <div class="sums"><div class="sum"><b>${money(t.inPence)}</b><span>In</span></div><div class="sum"><b>${money(t.outPence)}</b><span>Out</span></div><div class="sum"><b>${money((t.inPence || 0) - (t.outPence || 0))}</b><span>Difference</span></div></div>
      ${cats.length ? `<h3 class="h">Where the money went</h3><div class="card bars">${cats.map((c) => `<div class="bar-row"><span>${esc(c.category)}</span><b>${money(c.pence)}</b><i class="bar" data-w="${Math.round((c.pence / most) * 100)}"></i></div>`).join("")}</div>` : ""}
      ${accountant(t.from ? t : null, can)}`;
    box.querySelectorAll(".bar[data-w]").forEach((b) => b.style.setProperty("width", `${b.dataset.w}%`));
    wireSheet(box);
  }
  // ---- The invoice settings: the bank details, Monzo and the studio on every invoice (admins) ----
  // (a tab of Money now, the user, 28 Oct 2026: what's set up at a glance for everyone, then the form for admins)
  function drawSettings(box, ui) {
    ui.title("Invoice settings");
    const s = data.settings || {}, b = s.business || {}, k = s.bank || {}, m = s.monzo || {};
    const glance = `<div class="card money-glance"><div class="facts">${[["Emailing invoices", data.emailReady ? "Ready" : "Not set up"], ["Pay by card", data.cardReady ? "Ready" : "Not set up"], ["Bank details", s.bankReady ? "Added" : "Not added"], ["Pay with Monzo", s.monzoReady ? "Added" : "Not added"], ["VAT", `${s.vatRate || 0}%`], ["Days to pay", s.dueDays ?? ""]].map(([k2, v]) => `<div class="fact"><span>${k2}</span><b>${esc(String(v))}</b></div>`).join("")}</div></div>`;
    if (!data.canDecide) { box.innerHTML = `${partTabs("settings")}${statsBar(false)}${glance}<p class="muted small money-say">An admin changes the invoice settings: the bank details, Monzo, the studio's details, VAT and days to pay.</p>`; return; }
    box.innerHTML = `${partTabs("settings")}${statsBar(false)}${glance}<form class="form" id="set" novalidate>
        <p class="muted small money-say">Shown on every invoice, its page and its email, so clients can pay with Monzo or by bank transfer.</p>
        <h3 class="h">How clients pay</h3>
        ${field({ label: "Monzo link (optional)", name: "monzo", value: m.link || "", placeholder: "monzo.me/yourname", hint: "A \"Pay with Monzo\" button on each invoice, in its theme, with the amount and invoice number filled in.", attrs: 'maxlength="300" autocomplete="off" spellcheck="false"' })}
        ${field({ label: "Account name", name: "accountName", value: k.accountName || "", attrs: 'maxlength="120" autocomplete="off"' })}<div class="two-up">${field({ label: "Sort code", name: "sortCode", value: k.sortCode || "", placeholder: "12-34-56", attrs: 'inputmode="numeric" maxlength="20" autocomplete="off"' })}${field({ label: "Account number", name: "accountNumber", value: k.accountNumber || "", placeholder: "12345678", attrs: 'inputmode="numeric" maxlength="34" autocomplete="off"' })}</div>
        ${field({ label: "Note (optional)", name: "bankNote", value: k.note || "", placeholder: "Bank: Monzo", attrs: 'maxlength="200" autocomplete="off"' })}
        <h3 class="h">The studio on every invoice</h3>
        ${field({ label: "Studio name", name: "name", value: b.name || "", attrs: 'maxlength="120"' })}${field({ label: "Studio address", name: "address", type: "textarea", rows: 3, value: b.address || "", attrs: 'maxlength="400"' })}
        ${field({ label: "Email for replies", name: "email", type: "email", value: b.email || "", attrs: 'maxlength="200"' })}${field({ label: "VAT number (if registered)", name: "vatNumber", value: b.vatNumber || "", attrs: 'maxlength="30"' })}
        ${field({ label: "Phone", name: "phone", value: b.phone || "" })}${field({ label: "Website", name: "website", value: b.website || "" })}
        <h3 class="h">New invoices</h3>
        <div class="two-up">${field({ label: "VAT %", name: "vatRate", type: "number", value: s.vatRate ?? "", attrs: 'min="0" max="100" step="0.01"' })}${field({ label: "Days to pay", name: "dueDays", type: "number", value: s.dueDays ?? "", attrs: 'min="0" max="120" step="1"' })}</div>
        <p class="muted small money-say">Emailing invoices: ${data.emailReady ? "ready" : "not set up yet"}. Pay by card (Stripe): ${data.cardReady ? "ready" : "not set up yet"}.</p>
        <p class="form-said" id="set-said" role="status"></p>
        <button class="btn main wide" type="submit">${icon("check")} Save</button></form>`;
    const f = box.querySelector("#set");
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const x = f.elements;
      await busy(f.querySelector("[type=submit]"), "Saving…", async () => {
        try {
          await post(`${A}/settings`, { bank: { accountName: x.accountName.value.trim(), sortCode: x.sortCode.value.trim(), accountNumber: x.accountNumber.value.replace(/\s/g, ""), note: x.bankNote.value.trim() }, monzo: { link: x.monzo.value.trim() }, business: { name: x.name.value.trim(), address: x.address.value.trim(), email: x.email.value.trim(), phone: x.phone.value.trim(), website: x.website.value.trim(), vatNumber: x.vatNumber.value.trim() }, ...(x.vatRate.value !== "" ? { vatRate: Number(x.vatRate.value) } : {}), ...(x.dueDays.value !== "" ? { dueDays: Number(x.dueDays.value) } : {}) });
          f.classList.remove("dirty"); toast("Saved: they're on every invoice now."); N.show();
        } catch (err) { const said = box.querySelector("#set-said"); said.textContent = err.message; said.classList.add("bad"); }
      });
    });
  }
})();
