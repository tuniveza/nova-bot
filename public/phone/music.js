// Nova Phone: Today in music (Nova Desk's front page "Today in music", agent-shell.md 80). A musician's quote of the
// day, then cards: the Top 10 worldwide (live, from Nova Bot's /music-world), popular genres, budget gear (what
// each does), the song of the day and the music industry's money. A tap on a card opens its list.
// The hand-picked parts are Nova Desk's own (agent/assets/music-data.js), so both apps show the same day's picks.
//   #music  #music/top  #music/genres  #music/gear  #music/song  #music/money
(() => {
  "use strict";
  const N = window.NovaPhone;
  const { esc, icon, row, list, empty } = N;
  const data = () => (window.NOVA_MUSIC ? Promise.resolve(window.NOVA_MUSIC) : N.script(N.asset("/agent/music-data.js")).then(() => window.NOVA_MUSIC));
  // Today's picks: the same all day, new ones tomorrow (as Nova Desk)
  const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  const pick = (a, salt = 0) => a[(today() + salt) % a.length];
  const cover = (u) => `/music-world/img?u=${encodeURIComponent(String(u).replace(/\d+x\d+bb/, "300x300bb"))}`;
  const img = (src, cls = "music-art") => `<img class="${cls}" alt="" loading="lazy" decoding="async" width="56" height="56" src="${esc(src)}">`;
  const initials = (n) => String(n).split(/\s+/).map((w) => w[0]).slice(0, 2).join("");
  const lyrics = (s) => `https://genius.com/search?q=${encodeURIComponent(`${s.artist} ${String(s.title).replace(/"/g, "")}`)}`;
  // The live Top 10 (kept an hour on this phone, as Nova Desk keeps it). The last chart that loaded stays
  // saved, so when the charts can't be had the card shows it, says how old it is and why, instead of nothing.
  //   { top: [...], at, source, stale?, note? }   (top: [] and a note when there's nothing at all)
  const KEEP = "nova-music-top";
  const APPLE_TOP = "https://music.apple.com/playlist/top-100-global/pl.d25f5d1181894928af76c85c967f8f31";
  const saved = () => { try { const c = JSON.parse(localStorage.getItem(KEEP) || "null"); return c && c.top?.length ? c : null; } catch (err) { return null; } };
  // "Try again" asks Nova Bot afresh (not this phone's hour-old copy). phone.js redraws on any [data-again];
  // this capture listener runs first and marks the redraw as fresh.
  let fresh = false;
  document.addEventListener("click", (e) => { if (e.target.closest?.("[data-music-again]")) fresh = true; }, true);
  async function top() {
    const again = fresh; fresh = false;
    const c = saved();
    if (!again && c && Date.now() - c.at < 3600000) return c;
    let d = null, why = "";
    try {
      const r = await fetch("/music-world", { credentials: "same-origin", cache: again ? "reload" : "default" });
      d = await r.json().catch(() => null);
      if (!r.ok && !d?.note) why = `Nova Bot answered ${r.status}.`;
    } catch (err) { why = navigator.onLine === false ? "This phone is offline." : "Nova Bot didn't answer."; }
    if (d && d.top && d.top.length) {
      const got = { at: (d.stale && Date.parse(d.updated)) || Date.now(), top: d.top, source: d.source || "", stale: !!d.stale, note: d.stale ? d.note || "" : "" };
      if (got.stale && c && c.at > got.at) return { ...c, stale: true, note: got.note };
      if (!c || got.at >= c.at) { try { localStorage.setItem(KEEP, JSON.stringify(got)); } catch (err) {} }
      return got;
    }
    why = (d && d.note) || why || "Apple's charts can't be reached just now.";
    if (c) return { ...c, stale: true, note: `${why} This is the last chart this phone saved.` };
    return { top: [], note: why };
  }
  const when = (at) => {
    const d = new Date(at);
    return d.toDateString() === new Date().toDateString() ? `today at ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?([ap]m)$/i, (m, x) => "\u00a0" + x.toLowerCase())}` : d.toLocaleDateString([], { day: "numeric", month: "short" });
  };
  const about = (src) => (/iTunes/.test(src || "") ? "Top songs on the iTunes Store across 12 countries, updated through the day" : "Most played on Apple Music across 12 countries, updated through the day");
  const appleLink = `<a class="btn" href="${APPLE_TOP}" target="_blank" rel="noopener">Apple Music's Top 100 ↗</a>`;
  const againBtn = (words) => `<button type="button" class="btn" data-again data-music-again>${icon("refresh")} ${esc(words)}</button>`;

  N.section({
    id: "music",
    name: "Today in music",
    async draw(box, [part], ui) {
      await N.css("music.css");
      const D = await data().catch(() => null);
      if (!D) throw new Error("Today in music didn't load. Check the connection and try again.");
      if (part) ui.back("#music"); else ui.back("#more");
      const song = pick(D.songs, 3), withPhoto = D.gear.filter((g) => g.photo), gear = pick(withPhoto.length ? withPhoto : D.gear, 5), quote = D.quotes[today() % D.quotes.length];
      if (part === "top") {
        ui.title("Top 10 worldwide");
        const t = await top();
        box.innerHTML = t.top.length
          ? `${t.stale ? `<p class="small music-src">${esc(`${t.note} From ${when(t.at)}.`)}</p>` : ""}${list(t.top.map((s, i) => row({ lead: s.art ? img(cover(s.art)) : `<b>${i + 1}</b>`, title: `${i + 1}. ${s.title}`, text: s.artist })))}<p class="small muted music-src">${esc(about(t.source))}</p>${t.stale ? `<div class="btns two">${againBtn("Check for a newer chart")}${appleLink}</div>` : ""}`
          : empty({ icon: "music", title: "The charts can't be shown just now", text: `${t.note} Apple Music's own Top 100 opens below, or try again in a few minutes.`, action: `<div class="btns two">${appleLink}${againBtn("Try again")}</div>` });
      } else if (part === "genres") {
        ui.title("Popular genres");
        box.innerHTML = list(D.genres.map((g) => row({ lead: img(cover(g.cover)), title: g.name, text: g.line })));
      } else if (part === "gear") {
        ui.title("Popular budget gear");
        box.innerHTML = `${list(D.gear.map((g) => row({ lead: g.photo ? img(`/music-world/file/${encodeURIComponent(g.photo)}`) : icon("sound"), title: g.name, text: `${g.kind}: ${g.does} · ${g.price}` })))}<p class="small muted music-src">Prices are rough and change by shop and country</p>`;
      } else if (part === "song") {
        ui.title("Song of the day");
        box.innerHTML = `<div class="card music-song">${img(cover(song.cover), "music-big")}<h2 class="card-title">${esc(song.title)}</h2><p class="muted">${esc(song.artist)} · ${esc(song.year)}</p><p>${esc(song.about)}</p></div>
          <a class="btn wide" href="${esc(lyrics(song))}" target="_blank" rel="noopener">Read the lyrics on Genius ↗</a>`;
      } else if (part === "money") {
        ui.title("Music industry");
        box.innerHTML = `<div class="card"><p class="kicker">Worldwide</p><h2 class="card-title">${esc(D.revenue.headline)}</h2><p class="muted">${esc(D.revenue.sub)}</p></div>${list(D.revenue.bites.map((b) => row({ lead: icon("star"), title: b })))}<p class="small muted music-src">${esc(D.revenue.source)}</p>`;
      } else {
        const t = (await top()).top;
        box.innerHTML = `
          <figure class="card music-quote">
            <span class="music-face"><img alt="" loading="lazy" width="56" height="56" src="/music-world/photo/${encodeURIComponent(quote.wiki)}"><b aria-hidden="true">${esc(initials(quote.who))}</b></span>
            <blockquote>“${esc(quote.text)}”</blockquote>
            <figcaption class="small muted">${esc(quote.who)} · ${esc(quote.when)}${quote.attributed ? " · attributed" : ""}</figcaption>
          </figure>
          ${list([
            row({ href: "#music/top", lead: t[0] && t[0].art ? img(cover(t[0].art)) : icon("globe"), title: "Top 10 worldwide", text: t[0] ? `#1 ${t[0].title} · ${t[0].artist}` : "Can't be reached just now: tap for Apple Music's own" }),
            row({ href: "#music/genres", lead: img(cover(D.genres[0].cover)), title: "Popular genres", text: D.genres.slice(0, 4).map((g) => g.name).join(", ") }),
            row({ href: "#music/gear", lead: gear.photo ? img(`/music-world/file/${encodeURIComponent(gear.photo)}`) : icon("sound"), title: "Budget gear", text: `${gear.name}: ${gear.does.toLowerCase()}` }),
            row({ href: "#music/song", lead: img(cover(song.cover)), title: "Song of the day", text: `${song.title} · ${song.artist}` }),
            row({ href: "#music/money", lead: icon("money"), title: "Music industry", text: `${D.revenue.headline} in 2025, up 6.4%` }),
          ])}
          ${list([row({ href: "#settings", lead: icon("sound"), title: "Background music", text: "On or off, its volume and variation: in Settings" })])}`;
      }
      // (a picture that can't be found goes; the initials or icon show instead)
      box.addEventListener("error", (e) => { if (e.target.tagName === "IMG") { const f = e.target.closest(".music-face"); if (f) e.target.remove(); else e.target.replaceWith(Object.assign(document.createElement("span"), { className: "music-art music-none", innerHTML: icon("music") })); } }, true);
    },
  });
})();
