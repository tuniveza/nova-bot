// Nova Phone's sounds: space ambient, to go with the Cosmo Glass look (the user: calm, relaxing, therapeutic;
// quiet, slow to swell, warm, sparse, never the same twice running). Nova Desk's sound effects (shared/sfx.js)
// sound every tap; on a phone that's too much, so these are only for the moments that matter: something saved,
// sent, deleted, gone wrong, a message, a switch, a new theme.
// Made live with Web Audio (no files), around D (D lydian, voiced in open fourths and fifths, like Nova Desk's):
// crystal chimes that swell in slowly and shimmer as they fade, a soft deep drone under the big moments
// (welcome, done, a message), a breath of "solar wind" (soft filtered noise) for opening and closing, and now
// and then a faint star twinkle, low-passed so it's never piercing. All in a dark room of reverb.
// Each place has its own colour, in the same key: Calendar an orbital chime that drifts across, Notes soft
// stardust, Quests a kalimba made of ice, Index droplets in a cavern, Observatory the wide night sky, Today and
// Inbox deeper, like a planet. Every play picks its notes afresh and is detuned a hair, so no two are alike.
// On or off is Nova Desk's own setting ("nova-sfx", on unless switched off), so both apps agree; the quiet extras
// (a sheet opening and closing, a switch) are "nova-sfx-extra", off unless switched on.
// Loaded once the first screen is up (phone.js); NovaPhone.sound(kind) plays one:
//   tap, open, close, on, off, pick, send, done, remove, error, message, welcome, theme
// Quiet by design: the loudest moment stays near -27 dB; at most one sound every 0.9 s and 20 a minute.
// Still when idle: the sound engine sleeps 20 s after the last sound and while Nova Phone is hidden.
(() => {
  "use strict";
  if (window.NovaPhoneSound) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  const read = (k) => { try { return localStorage.getItem(k); } catch (err) { return null; } };
  const enabled = () => read("nova-sfx") !== "off";
  const extraOn = () => enabled() && read("nova-sfx-extra") === "on";
  // D lydian: D E F# G# A B C#
  const f = (semi) => 293.66 * 2 ** (semi / 12); // from D4
  const N = { D3: f(-12), A3: f(-5), B3: f(-3), D4: f(0), E4: f(2), Fs4: f(4), Gs4: f(6), A4: f(7), B4: f(9), Cs5: f(11), D5: f(12), E5: f(14), Fs5: f(16), Gs5: f(18), A5: f(19), B5: f(21), Cs6: f(23), E6: f(26) };
  let ctx = null, dry = null, wet = null, sleepTimer = 0;

  function engine() {
    if (!AC || !enabled()) return null;
    if (!ctx) {
      try { ctx = new AC({ latencyHint: "interactive" }); } catch (err) { return null; }
      const master = ctx.createGain();
      master.gain.value = 0.36; // (the same level as Nova Desk's)
      // (a gentle limiter, so nothing ever jumps out)
      const calm = ctx.createDynamicsCompressor();
      calm.threshold.value = -24; calm.knee.value = 12; calm.ratio.value = 4; calm.attack.value = 0.01; calm.release.value = 0.3;
      master.connect(calm).connect(ctx.destination);
      dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
      // The room: a long, dark tail of noise, made once (space, not a small room)
      const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.2; }
      const verb = ctx.createConvolver(); verb.buffer = ir;
      const dark = ctx.createBiquadFilter(); dark.type = "lowpass"; dark.frequency.value = 2200;
      wet = ctx.createGain(); wet.gain.value = 0.5;
      wet.connect(dark).connect(verb).connect(master);
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(sleep, 20000);
    return ctx;
  }
  function sleep() { if (ctx && ctx.state === "running") ctx.suspend().catch(() => {}); }
  // (a tap wakes it, so the sound after it plays straight away; iPhones only allow sound after a tap)
  addEventListener("pointerdown", () => { if (enabled() && ctx && ctx.state !== "running") engine(); }, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { clearTimeout(sleepTimer); sleep(); } });

  // Out to the speakers and the room; gives back the pan, so a sound can drift across
  const out = (node, pan, room) => {
    let n = node, p = null;
    if (ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); n.connect(p); n = p; }
    n.connect(dry);
    if (room > 0) { const s = ctx.createGain(); s.gain.value = room; n.connect(s).connect(wet); }
    return p && p.pan;
  };
  const env = (g, t, peak, attack, length) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + length);
  };
  const osc = (type, freq, t, end) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.start(t); o.stop(end); return o; };

  // A crystal chime: a tone that swells in slowly, a twin a few cents sharp so it shimmers as it fades, and a
  // faint glassy overtone (2.76 times up, like a rubbed glass) that melts away first, all low-passed warm.
  // orbit: drifts across left and right as it rings; glide: rises into its note (a droplet)
  function glass(freq, at, { gain = 0.016, length = 1.4, pan = 0, attack = 0.09, sparkle = 0.4, room = 0.55, wave = "sine", partial = 2.76, orbit = 0, glide = 1 } = {}) {
    const t = ctx.currentTime + at, end = t + attack + length + 0.05, g = ctx.createGain(), lp = ctx.createBiquadFilter();
    freq *= jitter();
    lp.type = "lowpass"; lp.frequency.value = Math.min(2200, freq * 3); lp.Q.value = 0.2;
    env(g, t, gain, attack, length);
    const a = osc(wave, freq, t, end), b = osc("sine", freq * 1.0026, t, end), bg = ctx.createGain();
    if (glide !== 1) { a.frequency.setValueAtTime(freq * glide, t); a.frequency.exponentialRampToValueAtTime(freq, t + 0.12); }
    bg.gain.value = 0.5;
    a.connect(g); b.connect(bg).connect(g);
    if (sparkle > 0) {
      const s = osc("sine", freq * partial * jitter(), t, end), sg = ctx.createGain();
      env(sg, t, gain * 0.12 * sparkle, attack, length * 0.35);
      s.connect(sg).connect(lp);
    }
    g.connect(lp);
    const p = out(lp, pan, room);
    if (p && orbit) { p.setValueAtTime(pan - orbit, t); p.linearRampToValueAtTime(pan + orbit, t + (attack + length) * 0.6); p.linearRampToValueAtTime(pan, t + attack + length); }
  }
  // A soft deep drone under the big moments: a low tone and its octave, swelling in slowly, gently swaying
  function drone(freq, at, { gain = 0.01, length = 2.6 } = {}) {
    const t = ctx.currentTime + at, end = t + length + 0.05, g = ctx.createGain(), sway = ctx.createGain(), depth = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + length * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    sway.gain.value = 0.8; depth.gain.value = 0.2;
    osc("sine", 0.3 + Math.random() * 0.15, t, end).connect(depth).connect(sway.gain);
    const a = osc("sine", freq * jitter(), t, end), b = osc("sine", freq * 2.003 * jitter(), t, end), bg = ctx.createGain();
    bg.gain.value = 0.35;
    a.connect(sway); b.connect(bg).connect(sway);
    sway.connect(g); out(g, 0, 0.5);
  }
  // A pad swell: two soft triangles per note, a few cents apart, through a filter that opens and closes slowly
  function pad(freqs, at, { gain = 0.005, length = 2.6 } = {}) {
    const t = ctx.currentTime + at, end = t + length + 0.05;
    freqs.forEach((fr, i) => {
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.value = 0.3;
      lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1000, t + length * 0.45); lp.frequency.linearRampToValueAtTime(350, t + length);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + length * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc("triangle", fr * 0.9965 * jitter(), t, end).connect(lp); osc("triangle", fr * 1.0035 * jitter(), t, end).connect(lp);
      lp.connect(g); out(g, (i / Math.max(1, freqs.length - 1) - 0.5) * 0.7, 0.7);
    });
  }
  // Solar wind: soft noise through a slowly moving band, drifting across
  let noise = null;
  const noiseSrc = () => {
    if (!noise) { const n = ctx.sampleRate * 2; noise = ctx.createBuffer(1, n, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    const s = ctx.createBufferSource(); s.buffer = noise; return s;
  };
  function wind(at, { from = 400, to = 1300, gain = 0.01, length = 0.7, panFrom = -0.3, panTo = 0.3 } = {}) {
    const t = ctx.currentTime + at, s = noiseSrc(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = "bandpass"; bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + length);
    lp.type = "lowpass"; lp.frequency.value = 1600;
    env(g, t, gain, length * 0.45, length * 0.55);
    s.connect(bp).connect(lp).connect(g);
    const p = out(g, panFrom, 0.5);
    if (p) { p.setValueAtTime(panFrom, t); p.linearRampToValueAtTime(panTo, t + length); }
    s.start(t, Math.random()); s.stop(t + length + 0.05);
  }
  // A star twinkle: a faint high tone that flickers as it fades, low-passed so it's never piercing
  function twinkle(freq, at, { gain = 0.0035, pan = (Math.random() - 0.5) * 1.2 } = {}) {
    const t = ctx.currentTime + at, end = t + 1.1, g = ctx.createGain(), flick = ctx.createGain(), depth = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 2000;
    env(g, t, gain, 0.06, 0.95);
    flick.gain.value = 0.7; depth.gain.value = 0.3;
    osc("sine", 7 + Math.random() * 4, t, end).connect(depth).connect(flick.gain);
    osc("sine", freq * jitter(), t, end).connect(flick).connect(g).connect(lp);
    out(lp, pan, 0.8);
  }
  // Stardust: a few tiny grains of soft noise scattered over a moment (Notes: like soft paper)
  function dust(at, { gain = 0.006, grains = 4 } = {}) {
    for (let i = 0; i < grains; i++) {
      const t = ctx.currentTime + at + Math.random() * 0.3, s = noiseSrc(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = "bandpass"; bp.Q.value = 1.6; bp.frequency.value = 900 + Math.random() * 900;
      env(g, t, gain * (0.5 + Math.random() * 0.5), 0.012, 0.07);
      s.connect(bp).connect(g); out(g, (Math.random() - 0.5) * 0.8, 0.4);
      s.start(t, Math.random()); s.stop(t + 0.12);
    }
  }
  let jit = 1;
  const jitter = () => jit * (1 + (Math.random() - 0.5) * 0.004);
  // Never the same choice twice running (per list)
  const lastPick = {};
  const pick = (a, key) => {
    let i = Math.floor(Math.random() * a.length);
    if (key && a.length > 1 && i === lastPick[key]) i = (i + 1 + Math.floor(Math.random() * (a.length - 1))) % a.length;
    if (key) lastPick[key] = i;
    return a[i];
  };

  // Each place's colour, in the same key: its voice, an octave, how long it rings, how glassy
  const COLOURS = {
    calendar: { voice: "orbit", up: 1, ring: 1.3, sparkle: 0.5 },
    notes: { voice: "dust", up: 1, ring: 0.8, sparkle: 0.1 },
    quests: { voice: "ice", up: 1, ring: 0.75, sparkle: 0.9 },
    today: { voice: "deep", up: 0.5, ring: 1.4, sparkle: 0.3 }, inbox: { voice: "deep", up: 0.5, ring: 1.4, sparkle: 0.3 },
    money: { voice: "glass", up: 1, ring: 1, sparkle: 0.3 },
    board: { voice: "glass", up: 1, ring: 0.9, sparkle: 0.45 },
    index: { voice: "drop", up: 1, ring: 1, sparkle: 0.4 },
    observatory: { voice: "sky", up: 0.5, ring: 1.8, sparkle: 0.5 },
  };
  const colour = () => COLOURS[(location.hash.slice(1).split("/")[0] || "today")] || { voice: "glass", up: 1, ring: 1, sparkle: 0.4 };
  // One note in a place's own voice
  function tone(c, fr, at, o = {}) {
    const v = { sparkle: c.sparkle, ...o, length: (o.length || 1.2) * c.ring };
    if (c.voice === "orbit") v.orbit = 0.55;
    else if (c.voice === "dust") { v.wave = "triangle"; v.attack = 0.07; }
    else if (c.voice === "ice") { v.attack = 0.025; v.partial = 5.4; v.gain = (o.gain || 0.016) * 0.9; }
    else if (c.voice === "drop") { v.glide = 0.93; v.room = 0.8; }
    else if (c.voice === "deep" || c.voice === "sky") v.room = 0.75;
    if (c.voice === "sky") v.pan = (o.pan || 0) * 1.6;
    glass(fr * c.up, at, v);
  }
  // A chord that swells in together (a hair apart, never a run); sometimes only its outer notes
  const voiced = (list) => (list.length > 2 && Math.random() < 0.4 ? [list[0], list[list.length - 1]] : list);
  const bloom = (c, freqs, at, o) => voiced(freqs).forEach((fr, i, a) => tone(c, fr, at + i * 0.04, { pan: (i / Math.max(1, a.length - 1) - 0.5) * 0.8, ...o }));
  const flourish = (c, at) => { if (c.voice === "dust") dust(at); else if (c.voice === "sky" || Math.random() < 0.5) twinkle(pick([N.Cs6, N.E6, N.B5], "tw"), at); };

  const SOUNDS = {
    tap: (c) => tone(c, pick([N.D4, N.E4, N.A4, N.Cs5], "tap"), 0, { gain: 0.014, length: 0.4, sparkle: 0, room: 0.3 }),
    pick: (c) => tone(c, pick([N.E5, N.Gs5, N.B5, N.Cs5], "pick"), 0, { gain: 0.016, length: 0.8 }),
    open: (c) => { wind(0, { from: 350, to: 1300, gain: 0.011, length: 0.75 }); bloom(c, [N.B4, N.E5, N.A5], 0.1, { gain: 0.014, length: 1.3 }); },
    close: (c) => { wind(0, { from: 1200, to: 320, gain: 0.01, length: 0.6, panFrom: 0.3, panTo: -0.3 }); bloom(c, [N.D4, N.A4], 0.06, { gain: 0.0125, length: 0.9, sparkle: 0.15 }); },
    on: (c) => bloom(c, [N.E5, N.B5], 0, { gain: 0.017, length: 1 }),
    off: (c) => bloom(c, [N.A4, N.D5], 0, { gain: 0.016, length: 0.8, sparkle: 0.15 }),
    send: (c) => { wind(0, { from: 450, to: 1500, gain: 0.01, length: 0.6, panFrom: -0.5, panTo: 0.6 }); bloom(c, [N.D5, N.A5], 0.08, { gain: 0.016, length: 1.3 }); twinkle(pick([N.E6, N.Cs6], "tw"), 0.35); },
    done: (c) => { drone(N.D3, 0, { gain: 0.009, length: 2.6 }); bloom(c, pick([[N.A4, N.E5, N.B5], [N.B4, N.E5, N.A5], [N.Fs4, N.Cs5, N.Gs5]], "done"), 0.12, { gain: 0.015, length: 1.7, attack: 0.12 }); flourish(c, 0.5); },
    remove: () => { glass(N.A3, 0, { gain: 0.02, length: 0.6, sparkle: 0, room: 0.35, attack: 0.05 }); wind(0.03, { from: 1100, to: 260, gain: 0.008, length: 0.55, panFrom: 0.2, panTo: -0.3 }); },
    error: () => bloom({ voice: "glass", up: 1, ring: 1, sparkle: 0 }, [N.D4, N.Gs4], 0, { gain: 0.018, length: 0.6, wave: "triangle", attack: 0.05, room: 0.3 }),
    message: (c) => { drone(N.D3, 0, { gain: 0.006, length: 2 }); tone(c, N.A5, 0.04, { gain: 0.016, length: 1.2, pan: -0.2 }); tone(c, N.E5, 0.22, { gain: 0.015, length: 1.5, pan: 0.25 }); },
    welcome: () => { drone(N.D3, 0, { gain: 0.011, length: 3 }); pad([N.A3, N.E4], 0.1, { gain: 0.004, length: 2.8 }); [N.A4, N.E5, N.B5].forEach((x, i) => glass(x, 0.25 + i * 0.09, { gain: 0.016, length: 2, attack: 0.15, pan: (i - 1) * 0.35, room: 0.7 })); twinkle(pick([N.Gs5, N.Cs6], "tw"), 0.9); },
    theme: () => { pad([N.D3 * 2, N.A4], 0, { gain: 0.003, length: 2.4 }); pick([[N.B4, N.E5, N.A5], [N.Cs5, N.Fs5, N.B5], [N.A4, N.D5, N.Gs5]], "theme").forEach((x, i) => glass(x, 0.1 + i * 0.07, { gain: 0.011, length: 1.8, pan: (i - 1) * 0.4, attack: 0.2, sparkle: 0.7, room: 0.7 })); twinkle(N.Cs6, 0.5); twinkle(N.E6, 1.0); },
  };
  const EXTRA = new Set(["open", "close", "tap"]);

  // How often: never two at once, never a run of them
  let last = 0, lastKind = "", times = [];
  function play(kind) {
    const fn = SOUNDS[kind];
    if (!fn || !enabled() || (EXTRA.has(kind) && !extraOn()) || document.hidden) return false;
    const now = Date.now();
    times = times.filter((t) => now - t < 60000);
    if (now - last < 900 || times.length >= (EXTRA.has(kind) ? 12 : 20)) return false;
    if (!engine()) return false;
    last = now; times.push(now);
    // (the same sound twice running is pitched a little apart, so it's never quite the same)
    jit = kind === lastKind ? pick([0.997, 1.003, 0.995]) : 1;
    lastKind = kind;
    try { fn(colour()); } catch (err) {}
    return true;
  }
  // Switched on in Settings: a quiet hello (the tap that switched it on lets it play)
  function setEnabled(on) {
    try { localStorage.setItem("nova-sfx", on ? "on" : "off"); } catch (err) {}
    if (on) { last = 0; play("welcome"); } else sleep();
    window.dispatchEvent(new CustomEvent("novasfxchange", { detail: { on: !!on } }));
  }
  function setExtra(on) {
    try { localStorage.setItem("nova-sfx-extra", on ? "on" : "off"); } catch (err) {}
    if (on) { last = 0; play("open"); }
    window.dispatchEvent(new CustomEvent("novasfxchange", { detail: { on: enabled(), extra: !!on } }));
  }
  // The quiet extras, by themselves: a switch flipped anywhere in Nova Phone, a sheet opening and closing
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t && t.matches && t.matches('input[role="switch"]') && extraOn() && !t.closest("[data-sfx='none']")) { last = 0; play(t.checked ? "on" : "off"); }
  });

  window.NovaPhoneSound = { play, enabled, extra: extraOn, setEnabled, setExtra, kinds: Object.keys(SOUNDS) };
})();
