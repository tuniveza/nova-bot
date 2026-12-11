// Nova Phone: Website bot, everything about NovaBot on the website in one place (28 Oct 2026, the user: "on the
// portal make everything related to the website bot … be there", "I shouldn't have to click through 2 or even 3+
// buttons just to see the nova bot chats"). Drawn in place in Today's Website bot tab (today.js, #today/bot; #bot
// and the old #inbox/chats addresses open it, phone.js MOVED):
//   - one line: chats today, how many need a person, facts waiting for a yes;
//   - the chats customers had with NovaBot (kept 90 days): All / Needs a person / Done change the list in place,
//     a row opens that chat in the tab (#today/bot/chat/<id>: read it, take over, reply, hand back; inbox.js
//     drawChat), its ⋯ marks it;
//   - facts NovaBot learned from the chats, waiting for a yes (Index's approval queue, /app/api/memory/pending,
//     the same as Index → Approve): Yes remembers it, No drops it, and the chat it came from is a tap away.
// Booking tools (bookings.js) hands a question over (window.NovaPhoneBotAsk, then #bot or #bot/customer): it shows
// at the top, ready to send, to Ask Nova (/app/api/ask) or to NovaBot with the booking tools (/app/api/chat, a
// booking link for a free slot). That conversation isn't saved; Close ends it.
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, post, toast, empty } = N;
  const A = "/app/api/";
  const MEM = { headers: { "X-Nova-App": "index" }, cache: "no-store" };
  const FILTERS = [["all", "All"], ["needs-person", "Needs a person"], ["done", "Done"]];
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;

  // ---- A question handed over from Booking tools (Ask Nova, or NovaBot with the booking tools) ----
  const HINT = {
    nova: "Ask Nova about your bookings, enquiries and alerts. Not saved.",
    customer: "NovaBot with the booking tools, talking to you as staff: a booking link, moving a session. Not saved.",
  };
  let mode = "nova", history = [], waiting = false, draft = "";
  // A reply's words, its links as links (a booking link and Google Calendar by name, as on Nova Desk)
  function words(text) {
    const link = (url) => {
      const trail = url.match(/[.,!?;:)]+$/);
      const u = trail ? url.slice(0, -trail[0].length) : url;
      const name = /\/(book\?|pay\/|booking\/)/.test(u) ? "Booking link" : /calendar\.google\.com|google\.com\/calendar/.test(u) ? "Google Calendar" : u.replace(/^https?:\/\//, "");
      return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(name)}</a>${trail ? esc(trail[0]) : ""}`;
    };
    return String(text || "").split("\n").filter((l, i, all) => l.trim() || (i && all[i - 1].trim())).map((line) => `<p>${line.split(/(https?:\/\/[^\s<>"']+)/).map((part, i) => (i % 2 ? link(part) : esc(part).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"))).join("")}</p>`).join("");
  }
  const bubble = (m) => `<li class="say${m.role === "user" ? " me" : ""}${m.error ? " note" : ""}">${m.role === "user" ? `<p class="pre">${esc(m.content)}</p>` : words(m.content)}</li>`;
  function askHtml() {
    const who = mode === "nova" ? "Nova" : "NovaBot";
    return `<section class="card bot-ask" aria-label="Asked from Booking tools"><div class="bot-ask-head"><p class="kicker">${mode === "nova" ? "Ask Nova" : "NovaBot · bookings"} · from Booking tools</p><button type="button" class="chip" data-ask-close>Close</button></div>
      <p class="small muted">${esc(HINT[mode])}</p>
      <ul class="talk bot-talk" aria-live="polite">${history.map(bubble).join("")}${waiting ? `<li class="typing" aria-label="${who} is typing"><i></i><i></i><i></i></li>` : ""}</ul>
      <form class="bot-ask-form" data-bot><label class="sr" for="bot-box">Message ${who}</label><textarea class="input" id="bot-box" rows="1" placeholder="${mode === "nova" ? "Ask Nova…" : "Ask NovaBot…"}"${waiting ? " disabled" : ""}>${esc(draft)}</textarea><button class="btn main" type="submit" aria-label="Send"${waiting ? " disabled" : ""}>${icon("send")}</button></form></section>`;
  }
  function wireAsk(box) {
    const f = box.querySelector("[data-bot]");
    if (!f) return;
    const t = f.querySelector("textarea");
    t.addEventListener("input", () => (draft = t.value));
    t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener("submit", send);
    box.querySelector("[data-ask-close]").addEventListener("click", () => { history = []; draft = ""; asking = false; location.hash = "#today/bot"; });
    if (draft) requestAnimationFrame(() => { if (t.isConnected) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } });
  }
  let asking = false;
  async function send(ev) {
    ev.preventDefault();
    const text = ev.target.querySelector("textarea").value.trim();
    if (!text || waiting) return;
    const was = mode, at = location.hash;
    history.push({ role: "user", content: text });
    draft = "";
    waiting = true;
    N.show();
    try {
      // (what went wrong earlier is only shown, never sent)
      const said = history.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
      const reply = was === "nova"
        ? (await post("/app/api/ask", { question: text, history: said.slice(0, -1) })).answer
        : (await post("/app/api/chat", { messages: said })).reply;
      if (mode === was) history.push({ role: "assistant", content: reply || "(No answer came back.)" });
    } catch (err) {
      if (mode === was) {
        history.pop();
        draft = text;
        if (err.signIn) toast("Sign in again to carry on", true);
        else history.push({ role: "assistant", error: true, content: `Couldn't reach ${was === "nova" ? "Nova" : "NovaBot"}: ${err.message}. Your question is back in the box to send again.` });
      }
    } finally {
      waiting = false;
      if (location.hash === at) N.show();
    }
  }

  // ---- The chats ----
  // (a chat's first question as its row's name: the start of it, on a few lines; the whole chat opens on a tap)
  const short = (t) => { const x = String(t).replace(/\s+/g, " ").trim(); return x.length > 40 ? `${x.slice(0, 38).replace(/\s+\S*$/, "")}…` : x; };
  const isToday = (v) => { const d = N.asDate(v); return !!d && d.toDateString() === new Date().toDateString(); };
  // (one compact line each, so a page holds several: the start of the question, when, and its state as the row's
  // colour, Needs a person amber, live with someone green, done grey, with the words for it read out and in the
  // line's end; everything else, the whole chat, a tap away)
  function chatRow(c) {
    const state = c.live === "staff" ? `Live${c.live_name ? ` · ${c.live_name}` : ""}` : c.ticket === "needs-person" ? "Needs a person" : c.ticket === "done" ? "Done" : "";
    const color = c.live === "staff" ? "green" : c.ticket === "needs-person" ? "amber" : c.ticket === "done" ? "grey" : "";
    return N.inbox.withButton(N.row({ href: `#today/bot/chat/${encodeURIComponent(c.chat_id)}`, title: short(c.first_question || "(no question)"), text: [state, N.ago(c.last || c.started), plural(c.messages || 0, "message"), c.enquiries ? "enquiry" : "", c.assigned_name ? `${c.assigned_name}'s on it` : ""].filter(Boolean).join(" · "), card: true, color, cls: `bot-chat${c.ticket === "done" ? " done-row" : ""}` }),
      `<button type="button" class="inbox-more" data-mark-chat="${esc(c.chat_id)}" aria-label="Mark this chat">${N.inbox.DOTS}</button>`);
  }

  // ---- Facts learned from the chats, waiting for a yes ----
  const fromBot = (p) => /novabot/i.test(String(p.source_app || ""));
  function factHtml(p) {
    const ref = String(p.source_ref || "");
    const where = [p.scope === "customer" ? "customer" : p.scope, p.target || p.path].filter(Boolean).join(" · ");
    const meta = [where, N.ago(p.created_at)].filter(Boolean).join(" · ");
    return `<li class="bot-fact" data-fact="${esc(p.id)}"><p class="bot-fact-text" data-content-card>${esc(p.edited ?? p.fact)}</p>
      <p class="bot-fact-meta small muted">${esc(meta)}${ref ? ` · <a href="#today/bot/chat/${encodeURIComponent(ref)}">the chat</a>` : ""}</p>
      <div class="bot-fact-btns"><button type="button" class="btn main" data-yes>${icon("check")} Yes</button><button type="button" class="btn danger" data-no>No</button></div></li>`;
  }

  N.section({
    id: "bot",
    name: "Website bot",
    tile: "portal",
    async draw(box, rest, ui) {
      await Promise.all([N.css("bot.css"), N.css("inbox.css")]);
      ui.title("Website bot");
      if (rest[0] === "chat") return N.inbox.drawChat(box, rest[1], ui);
      // (a question from Booking tools: at the top, ready to send)
      const handed = window.NovaPhoneBotAsk;
      if (handed) {
        const want = handed.mode === "customer" ? "customer" : "nova";
        if (want !== mode) { mode = want; history = []; }
        draft = handed.text || "";
        window.NovaPhoneBotAsk = null;
        asking = true;
      }
      if (!asking && !history.length && rest[0] === "customer") mode = "customer";
      let filter = FILTERS.some(([f]) => f === rest[0]) ? rest[0] : "all";
      const [r, mem] = await Promise.all([
        N.api(`${A}conversations`),
        N.api(`${A}memory/pending`, MEM).catch((err) => { if (err.signIn) throw err; return { failed: err.message }; }),
      ]);
      const all = r.conversations || [];
      const needs = r.needsPerson || all.filter((c) => c.ticket === "needs-person").length;
      const today = all.filter((c) => isToday(c.started)).length;
      let facts = Array.isArray(mem.pending) ? mem.pending.filter(fromBot) : [];
      const status = () => `<p class="bot-status"><span><b>${plural(today, "chat")}</b> today</span><span><b>${needs}</b> need${needs === 1 ? "s" : ""} a person</span><span><b>${facts.length}</b> ${facts.length === 1 ? "fact" : "facts"} to approve</span></p>`;
      const shown = () => all.filter((c) => filter === "all" || c.ticket === filter);
      const chatsHtml = () => (shown().length ? N.list(shown().map(chatRow)) : empty({ icon: "chat", title: filter === "needs-person" ? "No chats waiting for a person" : filter === "done" ? "No chats marked done yet" : "No chats in the last 90 days" }));
      const factsHtml = () => (mem.locked ? `<p class="small muted">The facts need a Portal sign-in. <a href="/portal/?app=1&next=${encodeURIComponent("/phone/#today/bot")}">Sign in</a></p>`
        : mem.failed ? `<p class="small muted">The facts didn't load just now: ${esc(mem.failed)}</p>`
        : facts.length ? `<ul class="bot-facts" data-pg>${facts.map(factHtml).join("")}</ul>` : `<p class="small muted bot-none">${icon("check")} Nothing waiting: new facts from the chats appear here for a yes or no.</p>`);
      box.innerHTML = `${asking || history.length ? askHtml() : ""}${status()}
        <div class="chips bot-filters" role="group" aria-label="Which chats">${FILTERS.map(([f, l]) => `<button type="button" class="chip" data-filter="${f}" aria-pressed="${f === filter}">${l}${f === "needs-person" && needs ? ` <span class="n">${needs}</span>` : ""}</button>`).join("")}</div>
        <div class="bot-chats">${chatsHtml()}</div>
        <h3 class="h">Learned from the chats${facts.length ? ` · ${facts.length}` : ""}</h3>
        <div class="bot-learned">${factsHtml()}</div>`;
      wireAsk(box);
      const wireChats = () => box.querySelectorAll("[data-mark-chat]").forEach((b) => b.addEventListener("click", () => {
        const c = all.find((x) => String(x.chat_id) === b.dataset.markChat);
        if (c) N.inbox.markSheet(c.chat_id, c.ticket, () => N.show());
      }));
      wireChats();
      box.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
        filter = b.dataset.filter;
        if (location.hash.startsWith("#today/bot")) history_(filter);
        box.querySelectorAll("[data-filter]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.filter === filter)));
        box.querySelector(".bot-chats").innerHTML = chatsHtml();
        wireChats();
      }));
      const wireFacts = () => box.querySelectorAll("[data-fact]").forEach((li) => li.querySelectorAll("[data-yes], [data-no]").forEach((b) => b.addEventListener("click", () => decide(li, b.hasAttribute("data-yes") ? "approve" : "reject"))));
      async function decide(li, action) {
        const p = facts.find((x) => String(x.id) === li.dataset.fact);
        if (!p) return;
        const buttons = li.querySelectorAll("button");
        buttons.forEach((b) => (b.disabled = true));
        const gone = () => {
          facts = facts.filter((x) => x !== p);
          box.querySelector(".bot-status").outerHTML = status();
          box.querySelector(".bot-learned").innerHTML = factsHtml();
          const h = box.querySelector(".bot-learned").previousElementSibling;
          if (h) h.textContent = `Learned from the chats${facts.length ? ` · ${facts.length}` : ""}`;
          wireFacts();
        };
        try {
          await N.api(`${A}memory/pending/${encodeURIComponent(p.id)}`, { ...MEM, method: "POST", body: JSON.stringify({ action }) });
          gone();
          toast(action === "approve" ? "Remembered" : "Dropped: it won't be remembered");
        } catch (err) {
          if (err.signIn) return toast("Signed out: sign in again", true);
          if (err.status === 404) { toast("Someone already dealt with that one."); gone(); return; }
          if (err.status && err.status < 500) { toast(`${err.message || "That didn't work"}. It was dropped, not remembered.`, true); gone(); return; }
          toast(err.message, true);
          buttons.forEach((b) => (b.disabled = false));
        }
      }
      wireFacts();
    },
  });
  // (the address follows the filter, so Back and a reload keep it)
  function history_(filter) { history_.t = filter; window.history.replaceState(window.history.state, "", filter === "all" ? "#today/bot" : `#today/bot/${filter}`); }
})();
