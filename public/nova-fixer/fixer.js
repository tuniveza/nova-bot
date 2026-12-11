// Nova Fixer (30 Oct 2026, the user: "can you remove the backend from the nova phone and nova desk put that into
// another web app called nova fixer" … "nova fixer should be indepdently seperate app from nova phone and nova desk").
// The Backend's places, every one kept with its name: Index, Manual, Computer, Console and Observatory. Each tool is
// one tap along the top (#index, #computer, #console, #observatory) and shows under it, at full size, in Nova
// Fixer's own frame; the Manual opens over everything (#manual, or ?). The last tool used opens next time.
// Signed in the same way as everything else (Portal's sign-in): signed out, it says so and links to the sign-in.
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const frame = $("nf-frame"), note = $("nf-note"), home = $("nf-home");
  // [the tool's own address, its name] (the addresses Nova Bot knows them by)
  const TOOLS = {
    index: ["/app/memory/", "Index"],
    computer: ["/computer/", "Computer"],
    console: ["/console/", "Console"],
    observatory: ["/observatory/", "Observatory"],
  };
  const KEY = "nova-fixer/tool";
  const store = {
    get() { try { return localStorage.getItem(KEY) || ""; } catch (err) { return ""; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch (err) {} },
  };
  let signedOut = false;

  // Back to the app this device uses: Nova Phone on a phone or an upright tablet, Nova Desk on a computer
  const onPhone = () => /^(phone-|tablet-up)/.test((window.NovaForm && window.NovaForm.get().form) || document.documentElement.dataset.form || "");
  function homeLink() {
    const phone = onPhone();
    home.href = phone ? "/phone/" : "/agent/";
    home.textContent = phone ? "Nova Phone" : "Nova Desk";
  }

  function show(id) {
    const tool = TOOLS[id];
    for (const a of document.querySelectorAll(".nf-tool[data-tool]")) {
      if (a.dataset.tool === id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    document.title = `${tool[1]} · Nova Fixer`;
    store.set(id);
    if (signedOut) return;
    frame.title = tool[1];
    if (frame.getAttribute("src") !== tool[0]) frame.setAttribute("src", tool[0]);
    frame.hidden = false;
  }
  function route() {
    const want = location.hash.replace(/^#/, "").split("/")[0];
    if (want === "manual" && window.NovaManual) {
      // (the Manual opens over the tool in use; the address goes back to that tool)
      const last = TOOLS[store.get()] ? store.get() : "index";
      history.replaceState(null, "", "#" + last);
      show(last);
      window.NovaManual.open();
      return;
    }
    if (TOOLS[want]) return show(want);
    const last = TOOLS[store.get()] ? store.get() : "index";
    history.replaceState(null, "", "#" + last);
    show(last);
  }

  // Who's signed in (Portal's sign-in, the same cookie as Nova Phone and Nova Desk)
  async function checkSignIn() {
    let res = null;
    try { res = await fetch("/auth/me", { credentials: "same-origin", headers: { Accept: "application/json" } }); } catch (err) { return; } // (offline for a moment: the tools say so themselves)
    if (res.status !== 401 && res.status !== 403) return;
    signedOut = true;
    frame.hidden = true;
    frame.removeAttribute("src");
    const where = onPhone() ? ["/phone/#signin", "Sign in on Nova Phone"] : ["/agent/", "Sign in on Nova Desk"];
    note.innerHTML = `<b>Sign in first.</b> <span>Nova Fixer uses the same sign-in as Nova Phone and Nova Desk. Sign in there, then come back here.</span> <a class="nf-btn" href="${where[0]}">${where[1]}</a>`;
    note.hidden = false;
  }

  homeLink();
  if (window.NovaForm && window.NovaForm.on) window.NovaForm.on(homeLink);
  addEventListener("hashchange", route);
  route();
  checkSignIn();
})();
