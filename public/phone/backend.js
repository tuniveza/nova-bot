// Nova Phone: #backend, the old address of the Backend. Nova's own workings (Index, Manual, Computer, Console,
// Observatory) were behind a hidden press-and-hold on the Agent tile, then one tap each in More's Backend group (the
// user, 28 Oct 2026: "get rid of the tunnel paths of buttons … one button and that's it"). Now they are their own
// app, Nova Fixer (the user, 30 Oct 2026: "remove the backend from the nova phone and nova desk put that into another
// web app called nova fixer"), so this address, and #more/backend, open Nova Fixer.
(() => {
  "use strict";
  const N = window.NovaPhone;
  N.section({
    id: "backend", name: "Nova Fixer", tile: "console",
    draw(box) { box.innerHTML = N.skeleton(2); queueMicrotask(() => location.replace("/nova-fixer/")); },
  });
  // (and Nova Phone's own Index, Computer, Console, Observatory and Manual open their tool in Nova Fixer, the user,
  // 31 Oct 2026: "yes make them open nova fixer"; the links to them in Today, You, notices and voice still arrive)
  for (const [id, name, tile, tool] of [["index", "Index", "index", "index"], ["computer", "Computer", "computer", "computer"], ["console", "Console", "console", "console"], ["observatory", "Observatory", "observatory", "observatory"], ["help", "Manual", "manual", "manual"]]) {
    N.section({ id, name, tile, draw(box) { box.innerHTML = N.skeleton(2); queueMicrotask(() => location.replace(`/nova-fixer/#${tool}`)); } });
  }
})();
