// Nova Phone: #fixer, the old address of the Fixer. The Fixer was switched off (24 Oct 2026) and then taken out of
// Nova Phone (the user, 28 Oct 2026: "comb through the entire nova phone … to get rid of tests"). Its one live
// part, Auto-fix on this device, is in Settings now, so an old link to #fixer opens Settings.
(() => {
  "use strict";
  const N = window.NovaPhone;
  N.section({
    id: "fixer", name: "Settings",
    draw(box) { box.innerHTML = N.skeleton(2); queueMicrotask(() => location.replace("#settings")); },
  });
})();
