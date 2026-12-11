/* Nova Ambient: Nova's never-ending music for all of Nova Agent: dreamy space pop (Cosmo Glass).
   Everything is made live with the Web Audio API, no libraries; the one file is the singers' notes
   (music/voices.mp3, fetched when the music starts).
   Gentle, catchy little songs (80–106 bpm) in major keys, with common pop chords (I–V–vi–IV and
   friends), one chord a bar. Each piece has its own small band of warm instruments, a round bass
   with a little sub, a soft beat, and a real sung voice: short wordless lines of "ooh" and "aah"
   on the tune, and quiet "ooh" harmonies from a second singer in the chorus. Each song opens with a short
   riff, has verses and a chorus whose hook comes back every 8 to 12 bars, lifts into each chorus
   (soft toms and a rush of air), and now and then has a breakdown. Spacey through its pads, its
   reverb and its echo. No drones: every chord is struck again each bar and fades within a second
   or two, and the bass plays short notes. Kept low so it sits behind everything, never the same twice.

   Pieces: seven take turns, each for a few minutes, crossfading into the next (never the same
   piece twice running). Each one's band is chosen by the seed from its own set:
     Satellite  synth plucks or a nylon guitar; a lead synth or mallet riff; brass or strings
                answering; shaker or tambourine; brass stabs; an eighth-note bass
     Moonstone  soft electric piano; a mallet or lead synth riff; strings or e-piano answering;
                finger snaps or shaker; string swells; a half-time brushed beat
     Comet      the brightest: muted guitar or synth plucks; a lead synth riff; brass or synth
                answering; tambourine or shaker; brass stabs or a mallet line; soft claps
     Opal       warm pads that breathe each bar, with muted-guitar taps; a mallet or e-piano riff;
                strings or e-piano answering; a shaker; string swells or a mallet line; a rim click
     Stardust   electric piano or nylon guitar; a lead synth or mallet riff; brass or e-piano
                answering; snaps or tambourine; brass stabs or string swells; soft claps
     Halo       slow: synth plucks or nylon guitar over soft pads; an e-piano or mallet riff;
                strings answering; a shaker; string swells; a half-time beat with a rim click
     Quartz     muted guitar or electric piano; a lead synth or mallet riff; e-piano or brass
                answering; tambourine or snaps; a mallet line or brass stabs; a brushed beat
   All of them are in A, D or E major (the notes around D lydian, the sound effects' key), so
   they always fit.

   The voice: real singers (VocalSet, CC BY 4.0: the credit is in the file's own comment below and
   in Settings), one sustained note each 4 semitones apart, played a touch faster or slower to each
   note of the tune, with a scoop into it and a little vibrato on held notes. The tunes are still
   written from lines of words (their rhythm and shape); they're sung as "ooh" and "aah". Everything
   sung goes through voicePhrase().

   Options (both off to begin with, remembered on the device, heard from the next bar):
     NovaAmbient.longNotes() / setLongNotes(on)  "nova-music-long": pads, keys and harmonies
                                                 ring through their chord
     NovaAmbient.crystals() / setCrystals(on)    "nova-music-crystal": glass keys and plucks, an
                                                 ice kalimba, glass pads, crystal chimes, bells
                                                 and star twinkles instead of the warm band

   Seeds: every listen is generated from a seed (a short code like "K7M2QX"). The seed
   chooses the order of the pieces, each piece's key, its tempo, its progressions, its words
   and tunes, its bass, when the beat plays, the size of the reverb and the echo. A new random
   seed each session; a liked one can be kept (it then plays every time) or typed back in to
   hear that variation again.
     NovaAmbient.seed()            the seed playing now
     NovaAmbient.setSeed("K7M2QX") play that variation (crossfades)
     NovaAmbient.newSeed()         a fresh random variation
     NovaAmbient.keepSeed(true)    play this seed every time (false: a new one each session)
     NovaAmbient.piece()           { id, name } of the piece playing now
     window 'novaambientseed' event (every page and panel): { seed, kept, piece, long, crystals }

   One player for the whole app: it plays in Nova Agent's main page, so it carries on
   while panels open and close. Inside a panel this file just hands over to that one.
   On or off is remembered on the device ("nova-music"); when it was on, it starts
   again on the first tap (browsers only allow sound after a tap). It pauses (fading
   out) while the app is hidden and fades back in when it's shown again.
   The colour of the theme tints it, subtly: warm themes a touch darker, cool a touch airier.

   Usage (from a tap/click handler):
     NovaAmbient.toggle().then(playing => ...)
     NovaAmbient.setVolume(0.4)
     NovaAmbient.onchange = playing => updateButton(playing)
     window.addEventListener('novaambientchange', e => e.detail.on)  // every page, every panel
*/
(function () {
  'use strict';
  if (window.NovaAmbient) return;

  // Inside a panel: use the main page's player (same site), so there's only ever one
  let main = null;
  try { if (window.top !== window && window.top.NovaAmbient) main = window.top.NovaAmbient; } catch (e) { /* another site's page */ }
  if (main) {
    const call = (name, ...args) => (typeof main[name] === 'function' ? main[name](...args) : null);
    const here = {
      start: () => main.start(),
      stop: () => main.stop(),
      toggle: () => main.toggle(),
      setVolume: (v) => main.setVolume(v),
      isPlaying: () => main.isPlaying(),
      wanted: () => main.wanted(),
      nudge: () => main.nudge(),
      seed: () => call('seed'),
      setSeed: (s) => call('setSeed', s),
      newSeed: () => call('newSeed'),
      keepSeed: (on) => call('keepSeed', on),
      keepFor: (mode) => call('keepFor', mode),
      keepMode: () => call('keepMode'),
      volume: () => call('volume'),
      keptSeed: () => call('keptSeed'),
      piece: () => call('piece'),
      longNotes: () => call('longNotes'),
      setLongNotes: (on) => call('setLongNotes', on),
      crystals: () => call('crystals'),
      setCrystals: (on) => call('setCrystals', on),
      pieces: main.pieces,
      onchange: null
    };
    window.addEventListener('novaambientchange', (e) => {
      if (typeof here.onchange === 'function') { try { here.onchange(e.detail.on); } catch (err) { /* listener's problem */ } }
    });
    window.NovaAmbient = here;
    return;
  }

  const KEY = 'nova-music';
  const SEED_KEY = 'nova-music-seed';   // a kept seed (plays every time); none: a new one each session
  const LAST_KEY = 'nova-music-last';   // the seed heard most recently (so it can be found again)
  const LONG_KEY = 'nova-music-long';   // "on": long notes (pads and keys ring through their chord)
  const CRYSTAL_KEY = 'nova-music-crystal'; // "on": crystal chimes, glass and stars instead of the warm instruments

  // ---- Seeds: a small, fast, repeatable random number generator ------------------
  const SEED_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  function randomSeed() {
    let s = '';
    const n = new Uint32Array(6);
    try { crypto.getRandomValues(n); } catch (e) { for (let i = 0; i < 6; i++) n[i] = Math.floor(Math.random() * 4294967296); }
    for (let i = 0; i < 6; i++) s += SEED_CHARS[n[i] % SEED_CHARS.length];
    return s;
  }
  function cleanSeed(s) {
    const v = String(s == null ? '' : s).toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 12);
    return v || null;
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  // mulberry32: one stream of numbers in [0, 1) from a 32-bit number
  function rngFrom(n) {
    let a = n >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Each part of the music has its own stream, so the same seed always gives the same choices
  // whatever order the scheduler happens to ask in
  const stream = (seed, label) => rngFrom(hashStr(seed + '|' + label));
  const rr = (r, a, b) => a + r() * (b - a);

  // ---- The sung voices: one file of real singers' notes, loaded when the music starts ----------
  // music/voices.mp3 (470 KB): single sustained "ooh" and "aah" notes from VocalSet by J. Wilkins,
  // P. Seetharaman, A. Wahl and B. Pardo (ISMIR 2018, https://doi.org/10.5281/zenodo.1442513,
  // CC BY 4.0), re-pitched (formants kept), levelled and joined. The lead is their singer "female8",
  // the harmonies "female4". Each note: who sings it, its vowel, its pitch, and where it is in the file.
  const VOICE_CLIPS = [
    { who: 'lead', v: 'oo', midi: 64, at: 0.3, len: 3.4 },
    { who: 'lead', v: 'oo', midi: 68, at: 4.1, len: 3.4 },
    { who: 'lead', v: 'oo', midi: 72, at: 7.9, len: 3.4 },
    { who: 'lead', v: 'oo', midi: 76, at: 11.7, len: 3.4 },
    { who: 'lead', v: 'aa', midi: 64, at: 15.5, len: 3.4 },
    { who: 'lead', v: 'aa', midi: 68, at: 19.3, len: 3.4 },
    { who: 'lead', v: 'aa', midi: 72, at: 23.1, len: 3.4 },
    { who: 'lead', v: 'aa', midi: 76, at: 26.9, len: 3.4 },
    { who: 'choir', v: 'oo', midi: 56, at: 30.7, len: 3.4 },
    { who: 'choir', v: 'oo', midi: 60, at: 34.5, len: 3.4 },
    { who: 'choir', v: 'oo', midi: 64, at: 38.3, len: 3.4 },
    { who: 'choir', v: 'oo', midi: 68, at: 42.1, len: 3.4 },
    { who: 'choir', v: 'oo', midi: 72, at: 45.9, len: 3.4 },
    { who: 'choir', v: 'aa', midi: 56, at: 49.7, len: 3.4 },
    { who: 'choir', v: 'aa', midi: 60, at: 53.5, len: 3.4 },
    { who: 'choir', v: 'aa', midi: 64, at: 57.3, len: 3.4 },
    { who: 'choir', v: 'aa', midi: 68, at: 61.1, len: 3.4 },
    { who: 'choir', v: 'aa', midi: 72, at: 64.9, len: 3.4 }
  ];
  const VOICE_URL = (() => { try { return new URL('music/voices.mp3', document.currentScript.src).href; } catch (e) { return '/phone/music/voices.mp3'; } })();
  // (how loud the voices sit, matched to the old made-up voice by measuring both offline)
  const VOX = 6.5;
  let voiceBuf = null, voiceLoad = null;
  function voices(ctx) {
    if (voiceBuf) return Promise.resolve(voiceBuf);
    if (!voiceLoad) {
      voiceLoad = fetch(window.NovaAmbientVoices || VOICE_URL, { credentials: 'same-origin' })
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
        // (the callback form: Safari 16's decodeAudioData has no promise)
        .then((ab) => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)))
        .then((b) => (voiceBuf = b))
        .catch(() => { voiceLoad = null; return null; });   // (tried again the next time it starts)
    }
    return voiceLoad;
  }
  const pk = (r, list) => list[Math.floor(r() * list.length)];
  function weighted(r, items, weights) {
    let x = r() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) { if ((x -= weights[i]) <= 0) return items[i]; }
    return items[items.length - 1];
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---- Keys and chords -----------------------------------------------------------------
  // Every key is one of the three note-sets around D lydian (A major's notes; D major's, one
  // note away; E major's, one note away the other side), so the sound effects always fit.
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  const MODE_DEG = { ionian: 0, dorian: 1, lydian: 3, mixolydian: 4, aeolian: 5 };
  function makeKey(r, modes) {
    const home = weighted(r, [9, 2, 4], [0.55, 0.3, 0.15]);
    const mode = pk(r, modes);
    const d = MODE_DEG[mode];
    const steps = [];
    for (let i = 0; i < 7; i++) steps.push((MAJOR[(d + i) % 7] - MAJOR[d] + 12) % 12);
    return { tonic: (home + MAJOR[d]) % 12, steps, mode };
  }
  // Semitones above the key's tonic of scale step n (any whole number, up or down)
  const semi = (key, n) => 12 * Math.floor(n / 7) + key.steps[((n % 7) + 7) % 7];
  // The MIDI note of the tonic nearest to a note
  const tonicNear = (key, near) => near + ((((key.tonic - near) % 12) + 18) % 12) - 6;
  function quality(key, d) {
    const third = semi(key, d + 2) - semi(key, d), fifth = semi(key, d + 4) - semi(key, d);
    return fifth !== 7 ? 'dim' : third === 4 ? 'maj' : 'min';
  }
  // Wandering chords on the scale's major and minor chords: moves by fourths and fifths a little
  // more likely, home a little more likely, the ones heard lately less likely
  function Harmony(key, r) {
    const ok = [0, 1, 2, 3, 4, 5, 6].filter((d) => quality(key, d) !== 'dim');
    let cur = 0;
    const recent = [0];
    return {
      next() {
        const opts = ok.filter((d) => d !== cur);
        const w = opts.map((d) => {
          const m = (((d - cur) % 7) + 7) % 7;
          let x = m === 3 || m === 4 ? 1.4 : m === 1 || m === 6 ? 1 : 0.85;
          if (d === 0) x *= 1.3;
          return x / (1 + 2 * recent.filter((q) => q === d).length);
        });
        cur = weighted(r, opts, w);
        recent.push(cur);
        if (recent.length > 5) recent.shift();
        return cur;
      },
      get cur() { return cur; }
    };
  }
  // Voicings: which chord tones (0 root, 1 third, 2 fifth, 3 seventh, 4 ninth, 5 eleventh) in which octave
  const STYLES = {
    open:   [[0, 0], [2, 0], [4, 0], [1, 1], [3, 1]],
    wide:   [[0, 0], [2, 0], [1, 1], [4, 1], [2, 2]],
    eleven: [[0, 0], [2, 0], [3, 0], [4, 1], [5, 1]],
    air:    [[0, 0], [2, 0], [4, 0], [1, 1]],
    sus:    [[0, 0], [2, 0], [0, 1], [4, 1]],
    pop:    [[0, 0], [1, 0], [2, 0], [0, 1]]
  };
  // A chord's notes in a style, placed near a centre (and near the last chord, so they move
  // smoothly), with any muddy close rubs in the low register taken out
  function voice(key, d, style, center, prev) {
    const root = semi(key, d);
    const q = quality(key, d);
    const offs = [];
    for (const [k, oct] of STYLES[style]) {
      let kk = k;
      const t = semi(key, d + 2 * k) - root;
      if (k === 4 && t % 12 === 1) kk = 2;                                  // no flat ninths
      if (k === 5 && !((q === 'min' && t % 12 === 5) || (q === 'maj' && t % 12 === 6))) kk = 2; // only lush elevenths
      offs.push(semi(key, d + 2 * kk) + 12 * oct);
    }
    const mean = offs.reduce((a, b) => a + b, 0) / offs.length;
    const target = prev ? 0.5 * center + 0.5 * prev.reduce((a, b) => a + b, 0) / prev.length : center;
    const base = tonicNear(key, Math.round(target - mean));
    const notes = [];
    for (const n of offs.map((o) => o + base).sort((x, y) => x - y)) {
      if (notes.some((m) => n - m === 0 || (n - m <= 1 && n < 70) || (n - m <= 2 && n < 55))) continue;
      notes.push(n);
    }
    return notes;
  }
  const bassOf = (key, d, lo) => { const pc = (key.tonic + semi(key, d)) % 12; return lo + ((pc - lo) % 12 + 12) % 12; };

  // A soft curve for the very end: does nothing at all to anything quieter than −10 dBFS (the
  // music is far below that), and rounds off anything louder so it can never clip
  function safetyCurve() {
    const n = 4097, c = new Float32Array(n), T = 0.3;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x);
      c[i] = a <= T ? x : Math.sign(x) * (T + (1 - T) * Math.tanh((a - T) / (1 - T)));
    }
    return c;
  }

  // =====================================================================================
  // The engine: one seed's music on one audio context (the live one, or an offline one for checks)
  // =====================================================================================
  const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const PIECE_NAMES = { satellite: 'Satellite', moonstone: 'Moonstone', comet: 'Comet', opal: 'Opal', stardust: 'Stardust', halo: 'Halo', quartz: 'Quartz' };
  // How loud each piece sits, so they all match (measured offline, by rendering each piece)
  const TRIM = { satellite: 0.86, moonstone: 0.86, comet: 0.8, opal: 0.92, stardust: 0.8, halo: 0.95, quartz: 0.86 };

  function Engine(ctx, dest, seed, opts) {
    opts = opts || {};
    const S = (label) => stream(seed, label);
    const prog = S('programme');
    let tone = opts.tone || 0;      // −1 warm theme … +1 cool theme
    const bright = () => 1 + 0.05 * tone;
    const held = new Set();          // long-running sources, stopped when the engine goes
    const stats = { lead: 0, bass: 0, chord: 0, drum: 0, voice: 0 }; // notes played, per player (for checks)
    // Which players are heard (checks and the test player; normally all of them)
    let mix = { solo: opts.solo || null, mute: opts.mute || null };
    // (a part's name may have a group: 'chords/pads' is heard with 'chords' and on its own)
    // (mute may also be a list, for the test player's parts row)
    const heard = (name) => { const is = (x) => x === name || x === name.split('/')[0]; const muted = [].concat(mix.mute || []); return !(mix.solo && !is(mix.solo)) && !muted.some(is); };

    // ---- Small helpers --------------------------------------------------------
    function gain(value) { const g = ctx.createGain(); g.gain.value = value; return g; }
    function osc(type, freq) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; return o; }
    function filter(type, freq, q) {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      return f;
    }
    // Stereo placement; very old Safari has no StereoPanner, so just pass through.
    function panner(v) {
      if (!ctx.createStereoPanner) return gain(1);
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, v));
      return p;
    }
    // Glide a parameter from wherever it is now to a new value (no clicks).
    function glide(param, value, seconds) {
      const now = ctx.currentTime;
      const current = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(current, now);
      param.linearRampToValueAtTime(value, now + seconds);
    }
    // A soft swell: fade up, hold, then fade away. Returns when it's silent.
    function envelope(g, t, peak, attack, hold, release) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak, t + hold);
      g.gain.setTargetAtTime(0, t + hold, release / 5);
      return t + hold + release + 0.5;
    }
    // When a sound finishes, unplug all its nodes so nothing piles up over hours.
    // (links: [from, toParam] connections from shared wobblers into this sound's params)
    function disposeWhenDone(source, nodes, links) {
      source.onended = () => {
        for (const n of nodes) { try { n.disconnect(); } catch (e) { /* already gone */ } }
        if (links) for (const [from, to] of links) { try { from.disconnect(to); } catch (e) { /* already gone */ } }
      };
    }

    // ---- Reverb: a procedural "big room" impulse response -----------------------
    // Stereo noise that decays over several seconds and gets darker as it fades.
    function makeImpulse(seconds, r) {
      const rate = ctx.sampleRate;
      const len = Math.floor(rate * seconds);
      const buf = ctx.createBuffer(2, len, rate);
      const dark = rr(r, 0.65, 0.85);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let smooth = 0;
        for (let i = 0; i < len; i++) {
          const t = i / rate;
          const k = 0.9 - dark * (i / len);                 // brightness falls over time
          smooth += k * ((r() * 2 - 1) - smooth);
          const fadeIn = Math.min(1, i / (rate * 0.01));    // no sharp start
          d[i] = smooth * Math.exp(-6.9 * t / seconds) * (1 - i / len) * fadeIn;
        }
      }
      return buf;
    }

    // Looping noise beds (white, pink or brown), made once, seamless where they loop
    const noiseCache = {};
    function loopNoise(kind) {
      if (noiseCache[kind]) return noiseCache[kind];
      const rate = ctx.sampleRate, len = Math.floor(rate * 6), fade = Math.floor(rate * 0.5);
      const buf = ctx.createBuffer(2, len, rate);
      const r = S('noise:' + kind);
      for (let ch = 0; ch < 2; ch++) {
        const g = new Float32Array(len + fade);
        let b0 = 0, b1 = 0, b2 = 0, br = 0, peak = 1e-9;
        for (let i = 0; i < g.length; i++) {
          const x = r() * 2 - 1;
          if (kind === 'pink') {
            b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913;
            g[i] = b0 + b1 + b2 + x * 0.1848;
          } else if (kind === 'brown') {
            br = (br + 0.02 * x) / 1.02; g[i] = br;
          } else g[i] = x;
        }
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          d[i] = i < fade ? g[i] * Math.sqrt(i / fade) + g[len + i] * Math.sqrt(1 - i / fade) : g[i];
          peak = Math.max(peak, Math.abs(d[i]));
        }
        for (let i = 0; i < len; i++) d[i] /= peak;
      }
      noiseCache[kind] = buf;
      return buf;
    }
    function noiseSource(kind, r) {
      const s = ctx.createBufferSource();
      s.buffer = loopNoise(kind);
      s.loop = true;
      s.loopStart = 0; s.loopEnd = s.buffer.duration;
      s.playbackRate.value = r ? rr(r, 0.97, 1.03) : 1;
      return s;
    }

    // ---- The mixing desk (once per engine) ---------------------------------------------
    // Master: gentle compressor, a soft top end like an old tape, then the engine's fader.
    const fader = gain(opts.instant ? 1 : 0);
    fader.connect(dest);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 3;
    comp.attack.value = 0.05; comp.release.value = 0.6;
    // (a record's mix, not a game's: the low end lifted, a clearer top, a drier room)
    const warmBase = rr(prog, 8800, 10400);
    const warm = filter('lowpass', warmBase * (1 + 0.07 * tone), 0.3);
    // (and a trim after the compressor: the fuller mix sits as quietly as the old one did)
    const trim = gain(0.42);
    comp.connect(warm).connect(trim).connect(fader);
    const weight = ctx.createBiquadFilter();
    weight.type = 'lowshelf'; weight.frequency.value = 130; weight.gain.value = 5;
    weight.connect(comp);
    // Reverb send/return: its size is part of the seed.
    const reverbIn = gain(1);
    const verb = ctx.createConvolver();
    const roomSize = rr(prog, 4.6, 7.2);
    verb.buffer = makeImpulse(roomSize, S('room'));
    const verbOut = gain(0.55);
    reverbIn.connect(verb);
    verb.connect(verbOut);
    verbOut.connect(weight);
    // Two soft, darkened echoes (one for the piece playing, one for the piece coming in), each
    // piece setting its own echo time while its line is quiet.
    const lines = [0, 1].map(() => {
      const delay = ctx.createDelay(2);
      delay.delayTime.value = 0.52;                 // roughly a dotted eighth
      const echoTone = filter('lowpass', 2200, 0.3);
      const back = gain(0.35);
      const echoOut = gain(0.3);
      delay.connect(echoTone).connect(back).connect(delay); // feedback loop
      echoTone.connect(echoOut);
      echoOut.connect(weight);
      echoOut.connect(reverbIn);
      return { input: delay, back, echoTone };
    });

    // ---- Pieces: each one plays for a few minutes, then crossfades into the next ----------
    let index = 0;
    let pieces = [];
    let switchAt = Infinity;
    let fadeNext = 0.05;
    let last = null;
    const order = [];
    const history = [];
    function nextName() {
      if (opts.piece) return opts.piece;
      if (opts.first && !history.length) return opts.first;   // test player: start on this piece
      if (!order.length) {
        const names = Object.keys(BUILD);
        for (let i = names.length - 1; i > 0; i--) { const j = Math.floor(prog() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
        if (names[0] === last) names.push(names.shift());
        order.push(...names);
      }
      return order.shift();
    }
    const equalPower = (up, level) => {
      const c = new Float32Array(33);
      for (let i = 0; i < 33; i++) { const x = i / 32; c[i] = level * (up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2)); }
      return c;
    };
    function begin(t, fadeIn) {
      const name = nextName();
      last = name;
      const len = opts.piece ? Infinity : (opts.pieceSeconds || rr(prog, 240, 480));
      const fadeOut = opts.fadeSeconds || rr(prog, 16, 26);
      const end = t + len + fadeOut;
      const i = index++;
      const r = (label) => S('p' + i + ':' + name + ':' + label);
      const line = lines[i % 2];
      const trim = TRIM[name] || 1;
      const p = { id: name, name: PIECE_NAMES[name], i, t0: t, end, fadeAt: end - fadeOut, r, line, schedule: () => {} };
      p.ins = [gain(0), gain(0), gain(0)];
      p.ins[0].connect(weight); p.ins[1].connect(reverbIn); p.ins[2].connect(line.input);
      for (const g of p.ins) {
        g.gain.setValueCurveAtTime(equalPower(true, trim), t, Math.max(0.05, fadeIn));
        if (isFinite(end)) g.gain.setValueCurveAtTime(equalPower(false, trim), end - fadeOut, fadeOut);
      }
      // A piece's echo: its own time and feedback, set while its line is quiet
      line.input.delayTime.setValueAtTime(rr(r('echo'), 0.38, 0.7), t);
      line.back.gain.setValueAtTime(rr(r('echo'), 0.28, 0.4), t);
      // A bus into the piece's dry, reverb and echo sends
      p.layer = (dry, wet, echo) => {
        const g = gain(1);
        if (dry) g.connect(gain(dry)).connect(p.ins[0]);
        if (wet) g.connect(gain(wet)).connect(p.ins[1]);
        if (echo) g.connect(gain(echo)).connect(p.ins[2]);
        return g;
      };
      // Events may still begin a little way into the fade-out
      p.alive = (at) => at < end - fadeOut * 0.6;
      // Keep a source going for the whole piece
      p.hold = (src) => {
        held.add(src);
        src.start(t);
        if (isFinite(end)) src.stop(end + 0.5);
        src.onended = () => { held.delete(src); try { src.disconnect(); } catch (e) { /* gone */ } };
        return src;
      };
      BUILD[name](p);
      pieces.push(p);
      history.push({ id: name, at: t });
      switchAt = t + len;
      fadeNext = fadeOut;
      return p;
    }

    // ================= Space pop: a soft voice and warm pop instruments, on a gentle pop song =================
    // Each piece is a calm little song (80–106 bpm, chosen by the seed), played by its own band of
    // warm instruments (chosen by the seed from the piece's own set, so the pieces sound different):
    //   chords  a soft electric piano, mellow synth plucks, a muted guitar, a nylon guitar or warm pads,
    //           struck again every bar, with a soft pad under the chorus
    //   bass    a round synth bass with a little sub, short notes in a pop rhythm the kick locks into
    //   voice   a soft sung voice: a few short lines of words, "ooh", "ah" and "la" in between, quiet
    //           "ooh" harmonies in the chorus (all through voicePhrase, so it can be swapped)
    //   lead    a short riff that comes back (a warm lead synth, a wooden mallet or the e-piano), and
    //           answers to the voice (soft brass, strings, e-piano or a synth pluck)
    //   colour  in the chorus: soft brass stabs, short string swells or a mallet line
    //   drums   a soft beat (a round kick, a brushed snare, a soft clap or a rim click, light hats)
    //           and the band's shaker, tambourine or finger snaps; soft toms and a rush of air lift
    //           into each chorus
    // Catchy on purpose: the hook (the chorus line) is a short tune with a repeated note and one leap,
    // sung exactly the same each time; the riff (the hook's shape, played) opens the song and comes
    // back between lines; the chorus comes round every 8 to 12 bars.
    // Nothing is held for long: every chord is struck again each bar and fades within a second or two,
    // and the bass is short notes. Long notes on (setLongNotes): pads, keys and harmonies ring through
    // their chord (never across chords). Crystals on (setCrystals): glass keys and plucks, an ice
    // kalimba, glass pads, crystal chimes, bells and star twinkles instead of the warm instruments.

    // Progressions as scale steps of a major key (0 = I, 3 = IV, 4 = V, 5 = vi), one chord a bar
    const PROGS = {
      verse: [[0, 4, 5, 3], [5, 3, 0, 4], [0, 5, 3, 4], [3, 0, 4, 5], [0, 3, 5, 4], [5, 4, 3, 4], [0, 2, 3, 4], [1, 4, 0, 5]],
      chorus: [[3, 4, 0, 5], [0, 4, 5, 3], [3, 0, 4, 5], [5, 3, 0, 4], [0, 3, 4, 4], [3, 4, 2, 5], [0, 4, 3, 3]],
      bridge: [[3, 4, 5, 5], [5, 3, 5, 4], [3, 5, 4, 4], [1, 3, 4, 4]]
    };
    // Sung rhythms, by how many syllables a line has: [beat, length in beats], ending by beat 5 so
    // there's a breath after it
    const RHYTHMS = {
      2: [[[0, 1], [1, 2.5]], [[0.5, 0.5], [1, 2.5]]],
      3: [[[0, 1], [1, 1], [2, 2.5]], [[0.5, 0.5], [1, 1.5], [2.5, 2]], [[0, 0.5], [0.5, 1], [1.5, 2.5]]],
      4: [[[0, 0.5], [0.5, 0.5], [1, 1], [2, 2.5]], [[0, 1], [1, 0.5], [1.5, 1.5], [3, 2]], [[0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 2]]],
      5: [[[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 2]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 2]], [[0.5, 0.5], [1, 0.5], [1.5, 1], [2.5, 0.5], [3, 2]]]
    };
    // Melody shapes, as scale steps from note to note: mostly steps, a leap, repeated notes (very pop)
    // The hook's shapes: a repeated note and one leap, so it sticks
    const HOOK_SHAPES = [[0, 0, 3, -1, -1, -1, 0], [0, 2, 0, 0, -1, -1, 0], [0, 0, -2, 4, -1, -1, 0], [2, 0, 0, -1, -1, 2, -1], [0, -1, 0, 3, -1, -2, 0]];
    // The riff: one bar, played (the hook's shape on an instrument)
    const RIFFS = [[[0, 0.5], [0.5, 0.5], [1.5, 0.5], [2, 1]], [[0, 0.5], [0.75, 0.25], [1, 0.5], [2.5, 0.5], [3, 0.75]], [[0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1.5]], [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 1]]];
    const SHAPES = [[2, -1, -1, 2, -1, -1], [0, 1, 1, -2, 0, -1], [-1, -1, 3, -1, 0, -1], [4, -1, -1, -1, 1, -2], [1, 1, -1, 2, -2, -1], [0, 2, -1, -1, 0, 1], [-2, 1, 1, 1, -1, -2]];
    // What's played in each two-bar slot of a section: v/v2 a verse line, h/h2 the hook line (h2
    // coming home), o "ooh"/"la" on their own, r the riff, a the lead answering the voice, - a rest
    const SLOTS = {
      intro: [['r', 'r'], ['r', '-'], ['-', 'r']],
      verse: [['v', 'r', 'v2', '-'], ['v', '-', 'v2', 'a'], ['v', 'a', 'v', 'r'], ['v', 'r', 'v2', 'a']],
      chorus: [['h', 'a', 'h2', '-'], ['h', 'r', 'h2', 'a'], ['h', 'a', 'h2', 'r']],
      bridge: [['-', 'o'], ['r', '-'], ['o', 'r']]
    };
    // "ooh", "ah", "la" and "mm" (sung after a line now and then, or on their own)
    const FILLS = [['oo', 'oo'], ['l.a', 'l.a'], ['a', 'oo'], ['mm', 'mm'], ['oo', 'a']];
    // The words, as sung syllables: each a few sounds joined by dots (vowels: a ae e i ee aw o u oo uh
    // er, and ai ay ow oy, which glide; consonants: m n ng l r w y s z sh f v th h p b t d k g)
    const LINES = {
      'drift with me': ['d.r.i.f.t', 'w.i.th', 'm.ee'],
      'under glass and stars': ['uh.n', 'd.er', 'g.l.a.s', 'ae.n.d', 's.t.a.r.z'],
      'falling slow through light': ['f.aw', 'l.i.ng', 's.l.o', 'th.r.oo', 'l.ai.t'],
      'hold the night': ['h.o.l.d', 'th.uh', 'n.ai.t'],
      'crystal sky': ['k.r.i.s', 't.uh.l', 's.k.ai'],
      'all the stars are near': ['aw.l', 'th.uh', 's.t.a.r.z', 'a.r', 'n.ee.r'],
      'moonlight on the stone': ['m.oo.n', 'l.ai.t', 'aw.n', 'th.uh', 's.t.o.n'],
      'slow and bright': ['s.l.o', 'ae.n.d', 'b.r.ai.t'],
      'we are light': ['w.ee', 'a.r', 'l.ai.t'],
      'quiet as the moon': ['k.w.ai', 'uh.t', 'ae.z', 'th.uh', 'm.oo.n'],
      'stay a while': ['s.t.ay', 'uh', 'w.ai.l'],
      'glow in the dark': ['g.l.o', 'i.n', 'th.uh', 'd.a.r.k'],
      'orbit round the sun': ['aw.r', 'b.i.t', 'r.ow.n.d', 'th.uh', 's.uh.n'],
      'silver in the blue': ['s.i.l', 'v.er', 'i.n', 'th.uh', 'b.l.oo'],
      'carry me home': ['k.ae', 'r.ee', 'm.ee', 'h.o.m'],
      'shine on': ['sh.ai.n', 'aw.n'],
      'opal sky': ['o', 'p.uh.l', 's.k.ai'],
      'come down slow': ['k.uh.m', 'd.ow.n', 's.l.o'],
      'light years away': ['l.ai.t', 'y.ee.r.z', 'uh', 'w.ay'],
      'close your eyes': ['k.l.o.z', 'y.aw.r', 'ai.z'],
      'stone and starlight': ['s.t.o.n', 'ae.n.d', 's.t.a.r', 'l.ai.t'],
      'still the sky': ['s.t.i.l', 'th.uh', 's.k.ai'],
      'a quiet glow': ['uh', 'k.w.ai', 'uh.t', 'g.l.o']
    };
    // Bass, one bar each: [beat, what, length in beats]. R root, 5 fifth, 3 third, 8 octave, A a note
    // leading into the next chord's root. All short.
    const BASS = {
      round: [[[0, 'R', 1], [1.5, 'R', 0.4], [2, 'R', 1], [3, '5', 0.4], [3.5, 'A', 0.4]], [[0, 'R', 1.25], [2, '5', 0.9], [3, 'R', 0.6]], [[0, 'R', 1], [1.5, '5', 0.4], [2.5, 'R', 0.9], [3.5, 'A', 0.4]]],
      half: [[[0, 'R', 1.25], [2.5, 'R', 0.4], [3, '5', 0.6]], [[0, 'R', 1], [1.5, '8', 0.4], [3, 'R', 0.6]]],
      eighths: [[[0, 'R', 0.3], [0.5, 'R', 0.3], [1, 'R', 0.3], [1.5, 'R', 0.3], [2, 'R', 0.3], [2.5, 'R', 0.3], [3, '5', 0.3], [3.5, 'R', 0.3]], [[0, 'R', 0.6], [1, 'R', 0.3], [1.5, 'R', 0.3], [2, 'R', 0.6], [3, '8', 0.3], [3.5, 'A', 0.3]]],
      bounce: [[[0, 'R', 0.6], [0.75, 'R', 0.2], [1.5, '5', 0.4], [2, 'R', 0.6], [2.75, 'R', 0.2], [3.5, 'A', 0.4]], [[0, 'R', 0.9], [1.5, 'R', 0.4], [2, '3', 0.4], [2.5, '5', 0.4], [3, '8', 0.4], [3.5, '5', 0.4]]]
    };
    // Glass keys, how they're played in a bar: [beat, length in beats]
    const KEYS_COMP = [[[0, 1.5], [2, 1], [3.5, 0.4]], [[0, 1], [1.5, 1], [3, 0.9]], [[0, 2], [2.5, 1.2]], [[0, 0.7], [0.75, 0.7], [2, 1.5]]];
    const KEYS_LONG = [[[0, 3.6]], [[0, 2], [2.5, 1.4]]];
    // Arpeggios (glass plucks or the ice kalimba): when the notes fall in a bar, and the chord notes' order
    const ARP_RHYTHMS = [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.75, 1.5, 2, 2.75, 3.5], [0, 1, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 3]];
    const ARP_ORDERS = [[0, 1, 2, 3], [0, 2, 1, 3], [0, 1, 2, 3, 2, 1], [3, 2, 1, 0, 1, 2], [0, 2, 3, 1]];
    // The pieces: each one's band is chosen by the seed from its own set (comp: the chords; lead: the
    // riff; answer: what answers the voice; perc: extra percussion; color: the chorus's colour), with
    // its bell and stars for crystals on, and the hook lines it sings (the verses take other lines)
    const POP = {
      satellite: { bpm: [88, 96], comp: ['pluck', 'nylon'], pad: 0.8, voicing: 'air', bass: 'eighths', beat: 'pop', snare: 'brush', lead: ['lead', 'mallet'], answer: ['brass', 'strings'],
        perc: ['shaker', 'tamb'], color: ['stabs', 'none'], bell: 'chime', mel: [64, 79], extras: ['stars'], hooks: ['orbit round the sun', 'drift with me', 'we are light'] },
      moonstone: { bpm: [80, 88], comp: ['keys'], voicing: 'pop', bass: 'round', beat: 'half', snare: 'brush', lead: ['mallet', 'lead'], answer: ['strings', 'epiano'],
        perc: ['snaps', 'shaker'], color: ['strings', 'none'], bell: 'vibes', mel: [62, 77], hooks: ['moonlight on the stone', 'hold the night', 'close your eyes'] },
      comet: { bpm: [98, 106], comp: ['guitar', 'pluck'], pad: 0.6, voicing: 'air', bass: 'bounce', beat: 'pop', snare: 'clap', lead: ['lead', 'synth'], answer: ['brass', 'synth'],
        perc: ['tamb', 'shaker'], color: ['stabs', 'mallet'], bell: 'chime', mel: [64, 79], hooks: ['falling slow through light', 'shine on', 'glow in the dark'] },
      opal: { bpm: [82, 90], comp: ['pad'], voicing: 'air', bass: 'half', beat: 'half', snare: 'rim', lead: ['mallet', 'epiano'], answer: ['strings', 'epiano'],
        perc: ['shaker', 'none'], color: ['strings', 'mallet'], bell: 'bowl', mel: [62, 76], extras: ['stars'], hooks: ['opal sky', 'silver in the blue', 'stay a while'] },
      stardust: { bpm: [90, 98], comp: ['keys', 'nylon'], pad: 0.6, voicing: 'pop', bass: 'bounce', beat: 'pop', snare: 'clap', lead: ['lead', 'mallet'], answer: ['brass', 'epiano'],
        perc: ['snaps', 'tamb'], color: ['stabs', 'strings'], bell: 'chime', mel: [64, 79], extras: ['stars'], hooks: ['all the stars are near', 'under glass and stars', 'slow and bright'] },
      halo: { bpm: [80, 86], comp: ['pluck', 'nylon'], pad: 0.9, voicing: 'sus', bass: 'half', beat: 'half', snare: 'rim', lead: ['epiano', 'mallet'], answer: ['strings'],
        perc: ['shaker', 'none'], color: ['strings', 'none'], bell: 'vibes', mel: [62, 77], hooks: ['carry me home', 'a quiet glow', 'still the sky'] },
      quartz: { bpm: [92, 102], comp: ['guitar', 'keys'], voicing: 'pop', bass: 'round', beat: 'pop', snare: 'brush', lead: ['lead', 'mallet'], answer: ['epiano', 'brass'],
        perc: ['tamb', 'snaps'], color: ['mallet', 'stabs'], bell: 'bowl', mel: [64, 79], extras: ['stars'], hooks: ['crystal sky', 'stone and starlight', 'light years away'] }
    };

    // ---- The instruments (shared by every piece) ------------------------------------------
    // One short burst of noise, made once, for the drums (each hit starts somewhere else in it)
    let burst = null;
    function noiseBurst() {
      if (burst) return burst;
      const rate = ctx.sampleRate, len = Math.floor(rate * 2);
      burst = ctx.createBuffer(1, len, rate);
      const d = burst.getChannelData(0), r = S('burst');
      for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
      return burst;
    }
    function noiseHit(r) {
      const s = ctx.createBufferSource();
      s.buffer = noiseBurst();
      return { src: s, offset: rr(r, 0, 1.5) };
    }

    // ---- The crystal instruments (crystals on) ---------------------------------------------------
    // Glass keys: a soft electric piano made of glass (FM: a sine tine that mellows as it rings)
    function rhodes(bus, midi, t, len, level, pan) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan);
      place.connect(bus);
      const amp = gain(0);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.01);
      amp.gain.setTargetAtTime(level * 0.5, t + 0.02, 0.5);
      amp.gain.setTargetAtTime(0, t + Math.max(0.08, len), 0.15);
      amp.connect(place);
      const carrier = osc('sine', f), mod = osc('sine', f * 2), depth = gain(0);
      depth.gain.setValueAtTime(f * 0.7, t);
      depth.gain.setTargetAtTime(f * 0.05, t, 0.25);
      mod.connect(depth).connect(carrier.frequency);
      carrier.connect(amp);
      const end = t + Math.max(0.08, len) + 1;
      for (const o of [carrier, mod]) { o.start(t); o.stop(end); }
      disposeWhenDone(carrier, [carrier, mod, depth, amp, place]);
    }
    // A glass pad: a pure sine and a soft triangle a few cents apart, an octave of glass above, the
    // filter blooming as it swells in, then letting go (it's struck again each bar: never held long)
    function glassPad(bus, midi, t, len, level, pan, r, attack, release) {
      stats.chord++;
      const f = mtof(midi);
      const out = gain(0), place = panner(pan);
      out.connect(place).connect(bus);
      const lp = filter('lowpass', f * 1.5, 0.5);
      const a = osc('sine', f), b = osc('triangle', f), c = osc('sine', f * 2), cAmt = gain(0.1);
      const spread = rr(r, 3, 6);
      a.detune.value = -spread; b.detune.value = spread;
      a.connect(out); b.connect(lp).connect(out); c.connect(cAmt).connect(out);
      lp.frequency.setValueAtTime(f * 1.5, t);
      lp.frequency.linearRampToValueAtTime(Math.min(3200, f * rr(r, 3, 4.5)) * bright(), t + attack + len * 0.4);
      lp.frequency.linearRampToValueAtTime(f * 1.8, t + len + release);
      const end = envelope(out, t, level, attack, len, release);
      for (const o of [a, b, c]) { o.start(t); o.stop(end); }
      disposeWhenDone(a, [a, b, c, cAmt, lp, out, place]);
    }
    // A tapped glass: a sine with a soft octave that fades first
    function glassPluck(bus, midi, t, level, pan, ring) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan), amp = gain(0), upAmt = gain(0);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.012);
      amp.gain.setTargetAtTime(0, t + 0.015, ring);
      upAmt.gain.setValueAtTime(0.25, t);
      upAmt.gain.setTargetAtTime(0, t, ring * 0.3);
      const a = osc('sine', f), b = osc('sine', f * 2);
      a.connect(amp); b.connect(upAmt).connect(amp);
      amp.connect(place).connect(bus);
      const end = t + ring * 6 + 0.1;
      a.start(t); b.start(t); a.stop(end); b.stop(end);
      disposeWhenDone(a, [a, b, upAmt, amp, place]);
    }
    // The bass: a round sine with a little sub an octave down, a soft saw whose filter closes as the
    // note plays (round, not buzzy) and an octave above so small speakers hear it. Always short.
    function bassNote(bus, midi, t, len, level) {
      stats.bass++;
      const f = mtof(midi), hold = Math.max(0.08, len);
      const amp = gain(0), lp = filter('lowpass', 900 * bright(), 0.7);
      lp.frequency.setValueAtTime(900 * bright(), t);
      lp.frequency.setTargetAtTime(380 * bright(), t, 0.14);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.012);
      amp.gain.setTargetAtTime(level * 0.62, t + 0.02, 0.22);
      amp.gain.setTargetAtTime(0, t + hold, 0.06);
      const sub = osc('sine', f), deep = osc('sine', f / 2), deepAmt = gain(f / 2 >= 30 ? 0.3 : 0);
      const body = osc('sawtooth', f), bodyAmt = gain(0.26), up = osc('sine', f * 2), upAmt = gain(0.16);
      sub.connect(amp); deep.connect(deepAmt).connect(amp);
      body.connect(bodyAmt).connect(lp); up.connect(upAmt).connect(lp);
      lp.connect(amp);
      amp.connect(bus);
      const end = t + hold + 0.5;
      for (const o of [sub, deep, body, up]) { o.start(t); o.stop(end); }
      disposeWhenDone(sub, [sub, deep, deepAmt, body, bodyAmt, up, upAmt, lp, amp]);
    }
    // The bells that answer the voice (and the ice kalimba that plays chords in some pieces)
    function bell(kind, bus, midi, t, len, level, pan, r) {
      const f = mtof(midi);
      const place = panner(pan);
      place.connect(bus);
      const amp = gain(0);
      amp.connect(place);
      const nodes = [amp, place];
      const srcs = [];
      let end;
      if (kind === 'chime') {
        // A crystal chime: a pure tone with two glassy, inharmonic partials that fade first
        const a = osc('sine', f), b = osc('sine', f * 2.76), bAmt = gain(0), c = osc('sine', f * 5.4), cAmt = gain(0);
        bAmt.gain.setValueAtTime(0.2, t); bAmt.gain.setTargetAtTime(0, t, 0.3);
        cAmt.gain.setValueAtTime(f * 5.4 < 5200 ? 0.04 : 0, t); cAmt.gain.setTargetAtTime(0, t, 0.08);
        a.connect(amp); b.connect(bAmt).connect(amp); c.connect(cAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.006);
        amp.gain.setTargetAtTime(0, t + 0.01, 0.6 + Math.min(0.4, len * 0.15));
        end = t + 4.5;
        srcs.push(a, b, c); nodes.push(bAmt, cAmt);
      } else if (kind === 'bowl') {
        // A small singing bowl: a soft strike, two tones a breath apart that slowly beat, a glassy partial
        const a = osc('sine', f), b = osc('sine', f * rr(r, 1.0015, 1.0035)), bAmt = gain(0.6), c = osc('sine', f * 2.71), cAmt = gain(0);
        cAmt.gain.setValueAtTime(0.12, t); cAmt.gain.setTargetAtTime(0, t, 0.5);
        a.connect(amp); b.connect(bAmt).connect(amp); c.connect(cAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.02);
        amp.gain.setTargetAtTime(level * 0.5, t + 0.03, 0.4);
        amp.gain.setTargetAtTime(0, t + Math.max(0.4, Math.min(len, long() ? 2.5 : 1)), 0.45);
        end = t + Math.max(0.4, len) + 3.5;
        srcs.push(a, b, c); nodes.push(bAmt, cAmt);
      } else if (kind === 'ice') {
        // Ice kalimba: a tine's pure tone, a quick glassy overtone and an octave that fades first
        const a = osc('sine', f), b = osc('sine', f * 3.9), bAmt = gain(0), c = osc('sine', f * 2), cAmt = gain(0);
        bAmt.gain.setValueAtTime(0.1, t); bAmt.gain.setTargetAtTime(0, t, 0.05);
        cAmt.gain.setValueAtTime(0.14, t); cAmt.gain.setTargetAtTime(0, t, 0.25);
        a.connect(amp); b.connect(bAmt).connect(amp); c.connect(cAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.004);
        amp.gain.setTargetAtTime(0, t + 0.008, 0.4);
        end = t + 2.8;
        srcs.push(a, b, c); nodes.push(bAmt, cAmt);
      } else {
        // vibes: a vibraphone, a pure bar, a quieter fourth partial that fades fast, a slow shimmer
        const a = osc('sine', f), b = osc('sine', f * 4), bAmt = gain(0);
        bAmt.gain.setValueAtTime(level * 0.12, t);
        bAmt.gain.setTargetAtTime(0, t, 0.08);
        a.connect(amp); b.connect(bAmt).connect(amp);
        amp.gain.setValueAtTime(0, t);
        amp.gain.linearRampToValueAtTime(level, t + 0.006);
        amp.gain.setTargetAtTime(0, t + 0.01, Math.min(0.9, 0.35 + len * 0.3));
        const trem = osc('sine', 5.2), tremAmt = gain(level * 0.22);
        trem.connect(tremAmt).connect(amp.gain);
        end = t + 3.5;
        srcs.push(a, b, trem); nodes.push(bAmt, tremAmt);
      }
      for (const o of srcs) { o.start(t); o.stop(end); }
      disposeWhenDone(srcs[0], [...srcs, ...nodes]);
    }

    // ---- The warm pop instruments (crystals off, the start) -------------------------------------
    // A soft electric piano (Rhodes-like FM: a warm tine that mellows as it rings, a slow tremolo)
    function epiano(bus, midi, t, len, level, pan) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan), amp = gain(0);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.008);
      amp.gain.setTargetAtTime(level * 0.5, t + 0.02, 0.45);
      amp.gain.setTargetAtTime(0, t + Math.max(0.08, len), 0.15);
      amp.connect(place).connect(bus);
      const carrier = osc('sine', f), mod = osc('sine', f), depth = gain(0), lp = filter('lowpass', 2600 * bright(), 0.4);
      depth.gain.setValueAtTime(f * 1.1, t);
      depth.gain.setTargetAtTime(f * 0.12, t, 0.3);
      mod.connect(depth).connect(carrier.frequency);
      const trem = osc('sine', 4.6), tremAmt = gain(level * 0.12);
      trem.connect(tremAmt).connect(amp.gain);
      carrier.connect(lp).connect(amp);
      const end = t + Math.max(0.08, len) + 1;
      for (const o of [carrier, mod, trem]) { o.start(t); o.stop(end); }
      disposeWhenDone(carrier, [carrier, mod, depth, trem, tremAmt, lp, amp, place]);
    }
    // A gentle pad that moves with the chords: two soft saws a few cents apart and a triangle, a dark
    // filter that blooms as it swells in, then lets go (struck again each bar: never held long)
    function warmPad(bus, midi, t, len, level, pan, r, attack, release) {
      stats.chord++;
      const f = mtof(midi);
      const out = gain(0), place = panner(pan), lp = filter('lowpass', f * 1.2, 0.6);
      out.connect(place).connect(bus);
      const a = osc('sawtooth', f), b = osc('sawtooth', f), c = osc('triangle', f), cAmt = gain(0.8);
      const spread = rr(r, 6, 10);
      a.detune.value = -spread; b.detune.value = spread;
      a.connect(lp); b.connect(lp); c.connect(cAmt).connect(lp); lp.connect(out);
      lp.frequency.setValueAtTime(f * 1.2, t);
      lp.frequency.linearRampToValueAtTime(Math.min(1900, f * rr(r, 2.5, 3.5)) * bright(), t + attack + len * 0.4);
      lp.frequency.linearRampToValueAtTime(f * 1.3, t + len + release);
      const end = envelope(out, t, level, attack, len, release);
      for (const o of [a, b, c]) { o.start(t); o.stop(end); }
      disposeWhenDone(a, [a, b, c, cAmt, lp, out, place]);
    }
    // A mellow synth pluck: two saws a few cents apart through a soft filter that closes quickly
    function synthPluck(bus, midi, t, level, pan, decay) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan), amp = gain(0), lp = filter('lowpass', 2400, 0.9);
      const a = osc('sawtooth', f), b = osc('sawtooth', f);
      a.detune.value = -7; b.detune.value = 7;
      lp.frequency.setValueAtTime(Math.min(3600, f * 6) * bright(), t);
      lp.frequency.setTargetAtTime(Math.max(300, f * 1.2), t, decay * 0.5);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.005);
      amp.gain.setTargetAtTime(0, t + 0.01, decay);
      a.connect(lp); b.connect(lp); lp.connect(amp).connect(place).connect(bus);
      const end = t + decay * 6 + 0.1;
      a.start(t); b.start(t); a.stop(end); b.stop(end);
      disposeWhenDone(a, [a, b, lp, amp, place]);
    }
    // A warm muted-guitar pluck: a soft square and a triangle through a woody body, a tiny pick of
    // noise, damped quickly like a palm-muted string
    function mutedGuitar(bus, midi, t, level, pan, r) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan), amp = gain(0), lp = filter('lowpass', f * 4, 0.7), body = filter('peaking', 900, 1);
      body.gain.value = 4;
      const a = osc('square', f), aAmt = gain(0.35), b = osc('triangle', f);
      lp.frequency.setValueAtTime(Math.min(3500, f * 5) * bright(), t);
      lp.frequency.setTargetAtTime(f * 1.5, t, 0.05);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.003);
      amp.gain.setTargetAtTime(0, t + 0.006, 0.11);
      a.connect(aAmt).connect(lp); b.connect(lp); lp.connect(body).connect(amp).connect(place).connect(bus);
      const { src, offset } = noiseHit(r), pick = filter('bandpass', 2500, 1), pickAmt = gain(0);
      pickAmt.gain.setValueAtTime(level * 0.25, t); pickAmt.gain.setTargetAtTime(0, t, 0.006);
      src.connect(pick).connect(pickAmt).connect(place);
      src.start(t, offset, 0.06);
      const end = t + 0.9;
      a.start(t); b.start(t); a.stop(end); b.stop(end);
      disposeWhenDone(a, [a, aAmt, b, lp, body, amp, place, src, pick, pickAmt]);
    }
    // A short swell of soft synth brass or strings: saws a few cents apart, the filter opening as it
    // swells in (brass quicker, with a soft square an octave down; strings slower, with a gentle
    // vibrato), then letting go
    function swell(kind, bus, midi, t, len, level, pan, r) {
      const f = mtof(midi), strings = kind === 'strings';
      const place = panner(pan), out = gain(0), lp = filter('lowpass', f * 1.2, strings ? 0.5 : 1.2);
      out.connect(place).connect(bus);
      const a = osc('sawtooth', f), b = osc('sawtooth', f), c = osc(strings ? 'sawtooth' : 'square', f), cAmt = gain(strings ? 0.6 : 0.25);
      a.detune.value = rr(r, -9, -5); b.detune.value = rr(r, 5, 9); c.detune.value = strings ? rr(r, -2, 2) : -1200;
      a.connect(lp); b.connect(lp); c.connect(cAmt).connect(lp); lp.connect(out);
      const attack = strings ? Math.min(0.35, len * 0.5) : Math.min(0.09, len * 0.3);
      const hold = Math.max(attack + 0.05, len);
      lp.frequency.setValueAtTime(f * 1.2, t);
      lp.frequency.linearRampToValueAtTime(Math.min(3000, f * (strings ? 3.5 : 4.5)) * bright(), t + attack);
      lp.frequency.setTargetAtTime(f * 1.6, t + attack, strings ? 0.6 : 0.3);
      const end = envelope(out, t, level, attack, hold, strings ? 0.9 : 0.5);
      const srcs = [a, b, c], nodes = [cAmt, lp, out, place];
      if (strings) {
        const vib = osc('sine', rr(r, 4.6, 5.4)), vibAmt = gain(0);
        vibAmt.gain.setValueAtTime(0, t + 0.2);
        vibAmt.gain.linearRampToValueAtTime(9, t + 0.2 + Math.max(0.1, hold * 0.6));
        vib.connect(vibAmt); for (const o of srcs) vibAmt.connect(o.detune);
        srcs.push(vib); nodes.push(vibAmt);
      }
      for (const o of srcs) { o.start(t); o.stop(end); }
      disposeWhenDone(a, [...srcs, ...nodes]);
    }

    // A nylon-string pluck (Karplus-Strong: a burst of noise ringing round a short delay line), each
    // pitch worked out once and kept, then played back
    const nylonCache = {};
    function nylonBuffer(midi) {
      if (nylonCache[midi]) return nylonCache[midi];
      const rate = ctx.sampleRate, f = mtof(midi), len = Math.floor(rate * 1.4), period = Math.max(2, Math.round(rate / f));
      const buf = ctx.createBuffer(1, len, rate), d = buf.getChannelData(0), r = S('nylon:' + midi);
      const loop = new Float32Array(period);
      for (let i = 0; i < period; i++) loop[i] = (r() * 2 - 1) * 0.5;
      // (a softer pluck: the burst smoothed first)
      for (let k = 0; k < 2; k++) for (let i = 1; i < period; i++) loop[i] = 0.5 * (loop[i] + loop[i - 1]);
      let peak = 1e-9;
      for (let i = 0, j = 0; i < len; i++) {
        const next = (j + 1) % period;
        const v = loop[j];
        loop[j] = 0.4985 * (v + loop[next]);
        d[i] = v;
        peak = Math.max(peak, Math.abs(v));
        j = next;
      }
      for (let i = 0; i < len; i++) d[i] /= peak;
      return (nylonCache[midi] = buf);
    }
    function nylon(bus, midi, t, level, pan) {
      stats.chord++;
      const src = ctx.createBufferSource(), amp = gain(0), lp = filter('lowpass', 2600 * bright(), 0.5), place = panner(pan);
      src.buffer = nylonBuffer(midi);
      amp.gain.setValueAtTime(level, t);
      amp.gain.setTargetAtTime(0, t + 0.25, 0.25);
      src.connect(lp).connect(amp).connect(place).connect(bus);
      src.start(t);
      src.stop(t + 1.4);
      disposeWhenDone(src, [src, lp, amp, place]);
    }
    // A wooden mallet (marimba-like): a round tone, a quick woody overtone and a soft knock
    function mallet(bus, midi, t, level, pan, r) {
      stats.chord++;
      const f = mtof(midi);
      const place = panner(pan), amp = gain(0), a = osc('sine', f), b = osc('sine', f * 4), bAmt = gain(0), lp = filter('lowpass', 2400 * bright(), 0.5);
      bAmt.gain.setValueAtTime(0.18, t); bAmt.gain.setTargetAtTime(0, t, 0.02);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.003);
      amp.gain.setTargetAtTime(0, t + 0.006, 0.2);
      a.connect(amp); b.connect(bAmt).connect(amp); amp.connect(lp).connect(place).connect(bus);
      const end = t + 1.4;
      a.start(t); b.start(t); a.stop(end); b.stop(end);
      disposeWhenDone(a, [a, b, bAmt, amp, lp, place]);
    }
    // A warm lead synth for the riff: a triangle and a soft saw, gently filtered, a little glide in
    let lastLeadF = 0, lastLeadEnd = -9;
    function leadSynth(bus, midi, t, len, level, pan) {
      const f = mtof(midi), hold = Math.min(len, long() ? 2 : 0.9);
      const place = panner(pan), amp = gain(0), lp = filter('lowpass', Math.min(2400, f * 4) * bright(), 0.7);
      const a = osc('triangle', f), b = osc('sawtooth', f), bAmt = gain(0.3);
      b.detune.value = 6;
      const from = t - lastLeadEnd < 0.2 && lastLeadF ? lastLeadF : f;
      for (const o of [a, b]) { o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); }
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.02);
      amp.gain.setTargetAtTime(level * 0.7, t + 0.03, 0.2);
      amp.gain.setTargetAtTime(0, t + hold, 0.07);
      a.connect(lp); b.connect(bAmt).connect(lp); lp.connect(amp).connect(place).connect(bus);
      lastLeadF = f; lastLeadEnd = t + hold;
      const end = t + hold + 0.5;
      a.start(t); b.start(t); a.stop(end); b.stop(end);
      disposeWhenDone(a, [a, b, bAmt, lp, amp, place]);
    }
    // ---- The voice: real singers (VocalSet, CC BY 4.0) ------------------------------------------
    // One sung note: the singer's nearest recorded note (they're 4 semitones apart, so never more than
    // about 2 away), played that little bit faster or slower; "ooh" for round sounds (oo, o, u, ow,
    // aw, w) and hums, "aah" for the rest. A small scoop into the note (or a glide from the note just
    // before), a little vibrato on held notes, a soft start and end. The lead is one singer, the
    // harmonies another. Until the file has loaded (voices(), started with the music), the voice rests.
    let lastSung = { midi: 0, end: -99 };
    function sing(bus, midi, t, len, level, pan, r, syl, o) {
      o = o || {};
      stats.voice++;
      if (!voiceBuf) return;
      const who = o.harmony ? 'choir' : 'lead', w = String(syl || 'oo');
      const hum = /^(mm|m|n|hm)$/.test(w);
      const pool = VOICE_CLIPS.filter((c) => c.who === who && c.v === (hum || /oo|(^|\.)(o|ow|aw|u|w)(\.|$)/.test(w) ? 'oo' : 'aa'));
      // (out of the singer's range: an octave nearer)
      let m = midi;
      while (m < pool[0].midi - 3) m += 12;
      while (m > pool[pool.length - 1].midi + 3) m -= 12;
      const clip = pool.reduce((a, c) => (Math.abs(c.midi - m) < Math.abs(a.midi - m) ? c : a));
      const speed = Math.pow(2, (m - clip.midi) / 12);
      const t0 = Math.max(t - 0.02, 0), lasts = (clip.len - 0.4) / speed;
      const end = t + Math.min(len, lasts);
      const src = ctx.createBufferSource(), amp = gain(0), lp = filter('lowpass', hum ? 900 : 5200 * bright(), 0.5), place = panner(pan);
      src.buffer = voiceBuf;
      src.playbackRate.value = speed;
      src.connect(lp).connect(amp).connect(place).connect(bus);
      amp.gain.setValueAtTime(0, t0);
      amp.gain.linearRampToValueAtTime(level * VOX, t0 + (o.attack || 0.05));
      amp.gain.setTargetAtTime(0, end, 0.08);
      const from = !o.harmony && t0 - lastSung.end < 0.3 && lastSung.midi ? Math.max(-200, Math.min(200, (lastSung.midi - m) * 100)) : -35;
      src.detune.setValueAtTime(from, t0);
      src.detune.linearRampToValueAtTime(0, t + 0.07);
      const nodes = [src, lp, amp, place], stopAt = Math.min(end + 0.5, t0 + (clip.len + 0.3) / speed);
      if (len > 0.5) {
        const vib = osc('sine', rr(r, 4.8, 5.6)), vibAmt = gain(0);
        vibAmt.gain.setValueAtTime(0, t + 0.3);
        vibAmt.gain.linearRampToValueAtTime(o.harmony ? 6 : 14, t + Math.min(len, 1.4));
        vib.connect(vibAmt).connect(src.detune);
        vib.start(t0); vib.stop(stopAt);
        nodes.push(vib, vibAmt);
      }
      if (!o.harmony) lastSung = { midi: m, end };
      src.start(t0, clip.at);
      src.stop(stopAt);
      disposeWhenDone(src, nodes);
    }

    // Crystals on (an option, off to begin with): glass keys, glass plucks, an ice kalimba, glass
    // pads, crystal chimes, bells and star twinkles take the place of the warm pop instruments
    // (read live, so a change is heard from the next bar)
    const crystal = () => Boolean(opts.crystal && opts.crystal());
    // How loud the warm instruments sit (matched to the crystal ones by measuring them offline)
    const WARM = { keys: 0.019, pad: 0.018, under: 0.012, pluck: 0.018, guitar: 0.06, nylon: 0.048 };
    const LEAD = { lead: 0.04, mallet: 0.066, brass: 0.027, strings: 0.025, epiano: 0.048, synth: 0.031 };
    const BELL = { chime: 0.029, bowl: 0.031, ice: 0.029, vibes: 0.029 };
    // One note of the riff or of an answer: the piece's warm lead (crystals on: its bell, an octave up)
    function leadNote(kind, bellKind, bus, midi, t, len, level, pan, r) {
      stats.lead++;
      if (crystal()) {
        let m = midi + 12;
        while (m > 88) m -= 12;
        bell(bellKind, bus, m, t, len, level * BELL[bellKind], pan, r);
        return;
      }
      const v = level * LEAD[kind];
      if (kind === 'brass' || kind === 'strings') swell(kind, bus, midi, t, Math.min(len, long() ? 2.2 : 1.1), v, pan, r);
      else if (kind === 'epiano') epiano(bus, midi, t, Math.min(len, 1.2), v, pan);
      else if (kind === 'mallet') mallet(bus, midi, t, v, pan, r);
      else if (kind === 'synth') synthPluck(bus, midi, t, v, pan, 0.28);
      else leadSynth(bus, midi, t, len, v, pan);
    }
    // A sung phrase: the one place the voice is scheduled, so it can be swapped (for recorded clips,
    // say). ph: { bus, line (its words; null for "ooh" and "la"), notes: [{ t, midi, len, syl, accent }],
    // level, pan, r, harmony }
    function voicePhrase(ph) {
      for (const n of ph.notes) sing(ph.bus, n.midi, n.t, n.len, ph.level * (n.accent || 1), ph.pan, ph.r, n.syl, ph.harmony ? { harmony: true, attack: 0.22 } : null);
    }
    // ---- The drums: all soft, warm and round --------------------------------------------------
    function kick(bus, t, level) {
      stats.drum++;
      const o = osc('sine', 130), amp = gain(0), lp = filter('lowpass', 240, 0.5);
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + 0.004);
      amp.gain.setTargetAtTime(0, t + 0.03, 0.16);
      o.connect(lp).connect(amp).connect(bus);
      o.start(t); o.stop(t + 1.1);
      disposeWhenDone(o, [o, lp, amp]);
    }
    function noiseDrum(bus, t, level, pan, r, o) {
      stats.drum++;
      const { src, offset } = noiseHit(r);
      const f = filter(o.type, o.freq, o.q), lp = filter('lowpass', o.top || 5200, 0.3), amp = gain(0), place = panner(pan);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + o.attack);
      amp.gain.setTargetAtTime(0, t + o.attack + 0.002, o.decay);
      src.connect(f).connect(lp).connect(amp).connect(place).connect(bus);
      src.start(t, offset, o.decay * 8 + 0.05);
      disposeWhenDone(src, [src, f, lp, amp, place]);
    }
    const rim = (bus, t, level, pan, r) => noiseDrum(bus, t, level, pan, r, { type: 'bandpass', freq: 1200, q: 1.6, attack: 0.003, decay: 0.035, top: 3000 });
    const hat = (bus, t, level, pan, r) => noiseDrum(bus, t, level, pan, r, { type: 'highpass', freq: 6500, q: 0.7, attack: 0.002, decay: 0.022, top: 11000 });
    function brush(bus, t, level, pan, r) {
      // A brushed snare: a soft swish of noise and a little round body under it
      noiseDrum(bus, t, level, pan, r, { type: 'bandpass', freq: 2200, q: 0.7, attack: 0.006, decay: 0.08, top: 7000 });
      const o = osc('sine', 200), amp = gain(0);
      o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(level * 0.7, t + 0.004); amp.gain.setTargetAtTime(0, t + 0.01, 0.045);
      o.connect(amp).connect(bus);
      o.start(t); o.stop(t + 0.4);
      disposeWhenDone(o, [o, amp]);
    }
    function clap(bus, t, level, pan, r) {
      // A soft clap: three quick bursts and a short tail
      for (let i = 0; i < 3; i++) noiseDrum(bus, t + i * 0.011, level * (i === 2 ? 1 : 0.6), pan, r, { type: 'bandpass', freq: 1500, q: 1.1, attack: 0.002, decay: i === 2 ? 0.07 : 0.012, top: 6000 });
    }
    const SNARE = { brush, clap, rim };
    // More soft percussion: a shaker, a tambourine, finger snaps and soft toms (for fills)
    const shaker = (bus, t, level, pan, r) => noiseDrum(bus, t, level, pan, r, { type: 'highpass', freq: 3800, q: 0.5, attack: 0.01, decay: 0.035, top: 9000 });
    function tamb(bus, t, level, pan, r) {
      noiseDrum(bus, t, level, pan, r, { type: 'bandpass', freq: 8000, q: 1.5, attack: 0.002, decay: 0.06, top: 12000 });
      noiseDrum(bus, t + 0.012, level * 0.5, pan, r, { type: 'bandpass', freq: 6500, q: 2, attack: 0.002, decay: 0.04, top: 12000 });
    }
    function snap(bus, t, level, pan, r) {
      noiseDrum(bus, t, level, pan, r, { type: 'bandpass', freq: 2300, q: 2.2, attack: 0.001, decay: 0.022, top: 7000 });
    }
    function tom(bus, t, level, hz) {
      stats.drum++;
      const o = osc('sine', hz * 1.5), amp = gain(0);
      o.frequency.setValueAtTime(hz * 1.5, t); o.frequency.exponentialRampToValueAtTime(hz, t + 0.06);
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(level, t + 0.004); amp.gain.setTargetAtTime(0, t + 0.01, 0.11);
      o.connect(amp).connect(bus);
      o.start(t); o.stop(t + 0.8);
      disposeWhenDone(o, [o, amp]);
    }
    const PERC = { shaker, tamb, snaps: snap };

    // ---- Stars (crystals on): high notes of the key, now and then, like little stars twinkling ---------------------
    function stars(p, key, bus, r) {
      const o = { lo: 74, hi: 90, gap: [6, 14], level: 0.011 };
      const tonic = tonicNear(key, o.lo + 4);
      const notes = [-3, -2, 0, 1, 2, 4, 5, 7, 8, 9].map((n) => tonic + semi(key, n)).filter((m) => m >= o.lo && m <= o.hi);
      let next = p.t0 + rr(r, 3, 6);
      return (now, horizon) => {
        if (next < now - 0.5) next = now + rr(r, 1, 3);
        while (next < horizon && p.alive(next)) {
          const pick = pk(r, notes), gap = rr(r, o.gap[0], o.gap[1]);
          if (!crystal()) { next += gap; continue; }
          const f = mtof(pick), place = panner(rr(r, -0.7, 0.7)), body = gain(0);
          body.gain.setValueAtTime(0, next);
          body.gain.linearRampToValueAtTime(o.level, next + 0.01);
          body.gain.setTargetAtTime(0, next + 0.012, rr(r, 0.4, 0.7));
          const a = osc('sine', f);
          a.connect(body).connect(place).connect(bus);
          a.start(next); a.stop(next + 4);
          disposeWhenDone(a, [a, body, place]);
          next += gap;
        }
      };
    }

    // Long notes on: pads, keys and harmonies may ring through their chord (read live, so a change
    // is heard from the next bar)
    const long = () => Boolean(opts.long && opts.long());

    // ---- A piece plays ------------------------------------------------------------------------
    function song(p) {
      const cfg = POP[p.id];
      const r = p.r('groove'), rh = p.r('harmony'), rm = p.r('melody'), rb = p.r('bass'), rd = p.r('drums'), rv = p.r('voices'), rf = p.r('form'), rw = p.r('words');
      const key = makeKey(rh, ['ionian']);
      const fix = (d) => (quality(key, d) === 'dim' ? (d + 2) % 7 : d);
      const bpm = rr(r, cfg.bpm[0], cfg.bpm[1]);
      const beat = 60 / bpm;
      p.info = { bpm: Math.round(bpm), key: NOTE_NAMES[key.tonic] + ' major', beat, marks: [] };   // for the test player's readout
      // This piece's band, from its own set
      const rB = p.r('band');
      const band = { comp: pk(rB, cfg.comp), lead: pk(rB, cfg.lead), answer: pk(rB, cfg.answer), perc: pk(rB, cfg.perc), color: pk(rB, cfg.color) };
      p.info.band = band;
      const swing = rr(r, 0.5, 0.54);
      // A beat position (0, 0.5, 2.75...) in a bar starting at t0 (the off-beats a touch late)
      const at = (t0, pos) => {
        const whole = Math.floor(pos + 1e-9), f = pos - whole;
        return t0 + (whole + (Math.abs(f - 0.5) < 1e-6 ? swing : f)) * beat;
      };
      const loose = () => rr(rv, -0.006, 0.006);
      // The echo follows the beat (a dotted eighth)
      if (p.line) p.line.input.delayTime.setValueAtTime(Math.min(1.9, beat * 0.75), p.t0);

      // The players' buses (opts.solo, for checks: only one player heard; opts.mute: that one silent)
      p.parts = [];
      const solo = (name, g) => { if (!heard(name)) g.gain.value = 0; p.parts.push({ name, g }); return g; };
      const chordBus = solo('chords', p.layer(0.5, 0.5, 0.15));
      const padBus = solo('chords/pads', p.layer(0.35, 0.75, 0.05));
      const bassBus = solo('bass', p.layer(1, 0.05, 0));
      const voiceBus = solo('voice', p.layer(0.65, 0.4, 0.2));
      const choirBus = solo('voice', p.layer(0.35, 0.75, 0.08));
      const bellBus = solo('bells/lead', p.layer(0.45, 0.65, 0.3));   // 'bells' still covers it
      const drumBus = solo('drums', p.layer(0.9, 0.08, 0));
      const fxBus = solo('bells/stars', p.layer(0.5, 0.85, 0.35));
      const colorBus = solo('chords/colour', p.layer(0.4, 0.6, 0.2));
      const percBus = solo('drums/perc', p.layer(0.8, 0.15, 0));
      const chordTone = filter('lowpass', rr(r, 2200, 2800) * bright(), 0.4);
      chordTone.connect(chordBus);

      // Progressions: verse, chorus and breakdown, different
      const progV = pk(rh, PROGS.verse).map(fix);
      let progC = pk(rh, PROGS.chorus).map(fix);
      for (let i = 0; i < 6 && progC.join() === progV.join(); i++) progC = pk(rh, PROGS.chorus).map(fix);
      const progBr = pk(rh, PROGS.bridge).map(fix);

      // Melody: scale steps from the key's tonic, kept in the piece's own range
      const melBase = tonicNear(key, cfg.mel[0] + 4);
      const melMidi = (ix) => melBase + semi(key, ix);
      const isTone = (ix, d, withSeventh) => { const k = (((ix - d) % 7) + 7) % 7; return k === 0 || k === 2 || k === 4 || (withSeventh && k === 6); };
      function nearestTone(ix, d, withSeventh) {
        for (const o of [0, -1, 1, -2, 2, -3, 3]) if (isTone(ix + o, d, withSeventh)) return ix + o;
        return ix;
      }
      function inRange(ix) {
        while (melMidi(ix) > cfg.mel[1]) ix -= 7;
        while (melMidi(ix) < cfg.mel[0]) ix += 7;
        return ix;
      }
      // A sung line's tune: its words, a rhythm that fits them, a shape, and now and then an "ooh"
      // or "la" after it
      function makeMotif(line, start, tail, shapes) {
        const words = LINES[line].slice();
        const rhythm = pk(rm, RHYTHMS[words.length]).map((x) => x.slice());
        const last = rhythm[rhythm.length - 1];
        if (tail && last[0] + last[1] <= 5) {
          const e = last[0] + last[1];
          rhythm.push([e + 0.5, 0.5], [e + 1, 1.5]);
          words.push(...pk(rw, FILLS));
        }
        const shape = pk(rm, shapes || SHAPES);
        return { line, rhythm, words, start, fixed: Boolean(shapes), steps: rhythm.slice(1).map((_, i) => shape[i % shape.length]) };
      }
      const hookLine = pk(rw, cfg.hooks);
      const otherHooks = cfg.hooks.filter((x) => x !== hookLine);
      const hook2Line = rw() < 0.5 ? pk(rw, otherHooks) : hookLine;
      const versePool = Object.keys(LINES).filter((x) => !cfg.hooks.includes(x));
      const verseLine = () => pk(rw, versePool);
      const motifs = { hook: makeMotif(hookLine, 4 + Math.floor(rm() * 2), rm() < 0.6, HOOK_SHAPES) };
      motifs.hook2 = hook2Line === hookLine ? motifs.hook : makeMotif(hook2Line, motifs.hook.start, rm() < 0.4, HOOK_SHAPES);
      motifs.verse = [makeMotif(verseLine(), 1 + Math.floor(rm() * 3), rm() < 0.25), makeMotif(verseLine(), 1 + Math.floor(rm() * 3), rm() < 0.25)];
      // The riff: the hook's shape, played in one bar, a little higher
      const riffRhythm = pk(rm, RIFFS);
      motifs.riff = { rhythm: riffRhythm, start: motifs.hook.start + 2, fixed: true, steps: riffRhythm.slice(1).map((_, i) => motifs.hook.steps[i] == null ? -1 : motifs.hook.steps[i]) };

      // The form
      let section = null, sectionBar = 0;
      const kinds = [];
      // The next section is chosen a section ahead, so the bar before a chorus can lift into it. A
      // verse always leads to the chorus, so the hook comes round every 8 to 12 bars.
      let planned = 'intro';
      function pickNext(kind) {
        const recent = (n, k) => kinds.slice(-n).includes(k);
        if (kind === 'intro') return 'verse';
        if (kind === 'verse') return 'chorus';
        if (kind === 'chorus') return weighted(rf, ['verse', 'bridge', 'chorus'], [1.2, recent(4, 'bridge') ? 0 : 0.7, kinds.slice(-2).every((k) => k === 'chorus') ? 0 : 0.2]);
        return weighted(rf, ['chorus', 'verse'], [1.3, 0.6]);
      }
      function newSection() {
        const kind = planned;
        kinds.push(kind);
        planned = pickNext(kind);
        // New verse words now and then, so it's never quite the same
        if (kind === 'verse' && kinds.filter((k) => k === 'verse').length > 1 && rw() < 0.45) {
          const i = Math.floor(rw() * 2);
          motifs.verse[i] = makeMotif(verseLine(), motifs.verse[i].start, rm() < 0.25);
        }
        section = {
          kind,
          bars: kind === 'intro' || kind === 'bridge' ? 4 : 8,
          prog: kind === 'chorus' ? progC : kind === 'bridge' ? progBr : progV,
          drums: kind === 'intro' ? (rd() < 0.35 ? 'hats' : 'none') : kind === 'verse' ? (rd() < 0.8 ? 'light' : 'none') : kind === 'chorus' ? (rd() < 0.9 ? 'full' : 'light') : (rd() < 0.4 ? 'hats' : 'none'),
          slots: pk(rm, SLOTS[kind]),
          arp: { rhythm: pk(rv, ARP_RHYTHMS), order: pk(rv, ARP_ORDERS) },
          ooh: pk(rv, ['oo', 'oo', 'a', 'oo', 'mm']),
          oohs: kind === 'chorus' || (kind === 'bridge' && rv() < 0.5),
          perc: rd() < 0.6,
          next: planned
        };
        sectionBar = 0;
        p.info.marks.push({ kind, at: nextBar, bars: section.bars });
        if (p.info.marks.length > 4) p.info.marks.shift();
      }
      const chordAt = (bar) => section.prog[Math.min(bar, section.bars - 1) % section.prog.length];

      // Singing (or the lead answering) for one two-bar slot
      const VOICE = 0.036;
      function phrase(slot, t0, bar0) {
        const answer = slot === 'a', ooh = slot === 'o', riff = slot === 'r';
        const m = riff ? motifs.riff : slot === 'h' ? motifs.hook : slot === 'h2' ? motifs.hook2 : slot === 'v2' ? motifs.verse[1]
          : slot === 'v' || ooh ? motifs.verse[0] : section.kind === 'chorus' ? motifs.hook : motifs.verse[0];
        let steps = m.steps.slice();
        if (answer) steps = steps.map((s) => -s);
        // The verses: never quite the same twice (now and then one note moves). The hook and the
        // riff stay exactly the same, so they stick.
        else if (!m.fixed && steps.length > 1 && rm() < 0.25) steps[Math.floor(rm() * (steps.length - 1))] += rm() < 0.5 ? 1 : -1;
        const notes = answer || ooh ? m.rhythm.slice(0, Math.min(answer ? 4 : 3, m.rhythm.length)) : m.rhythm;
        const chordFor = (pos) => chordAt(bar0 + Math.floor(pos / 4));
        const fills = pk(rw, FILLS);
        const pan = rr(rv, -0.15, 0.15);
        const sung = [];
        let ix = nearestTone(m.start, chordFor(notes[0][0]), false);
        notes.forEach(([pos, dur], i) => {
          if (i) ix += steps[i - 1];
          const strong = Math.abs(pos - Math.round(pos)) < 1e-6 && Math.round(pos) % 2 === 0;
          const last = i === notes.length - 1;
          if (strong) ix = nearestTone(ix, chordFor(pos), true);
          if (last) ix = slot === 'h2' || answer ? nearestTone(ix, 0, false) : nearestTone(ix, chordFor(pos), false);
          ix = inRange(ix);
          const midi = melMidi(ix);
          const t = at(t0, pos) + loose();
          if (!p.alive(t)) return;
          if (answer || riff) leadNote(riff ? band.lead : band.answer, cfg.bell, bellBus, midi, t, dur * beat * 0.9, (riff ? 0.85 : 1) * rr(rv, 0.88, 1.04), pan + 0.2, rv);
          else sung.push({ t, midi, len: Math.min(long() ? 3.5 : 1.7, dur * beat * 0.92), syl: ooh ? fills[i % fills.length] : m.words[i], accent: rr(rv, 0.92, 1.04) });
        });
        if (sung.length) voicePhrase({ bus: voiceBus, line: ooh ? null : m.line, notes: sung, level: VOICE * (ooh ? 0.8 : 1), pan, r: rv });
      }
      // Quiet "ooh" harmonies, two voices on the chord (in the chorus, and some breakdowns)
      let prevOoh = null;
      function harmonyBar(t0, d) {
        if (!section.oohs || rv() < 0.15 || !p.alive(t0)) return;
        const notes = voice(key, d, 'pop', 63, prevOoh);
        prevOoh = notes;
        const two = notes.slice(1, 3);
        const len = long() ? beat * 3.6 : Math.min(1.7, beat * 2.5);
        two.forEach((m, i) => voicePhrase({ bus: choirBus, line: null, notes: [{ t: t0 + 0.03 + i * 0.02, midi: m, len, syl: section.ooh }], level: VOICE * 0.4, pan: i ? 0.45 : -0.45, r: rv, harmony: true }));
      }

      // Chords for one bar (struck again every bar). Crystals on: glass keys, glass plucks, an ice
      // kalimba and glass pads; off: a soft electric piano, mellow synth plucks, a muted guitar and
      // warm pads.
      let prevV = null, prevArp = null, prevPad = null, arpStep = 0;
      function chordsBar(t0, d) {
        const quiet = section.kind === 'intro' || section.kind === 'bridge';
        const glass = crystal();
        const notes = voice(key, d, cfg.voicing, 61, prevV);
        prevV = notes;
        const spread = (i, n, w) => (i / Math.max(1, n - 1) - 0.5) * w;
        if (band.comp === 'keys') {
          const pattern = long() ? (quiet ? KEYS_LONG[0] : pk(rv, KEYS_LONG)) : quiet ? pk(rv, [[[0, 1.5], [2.5, 1]], [[0, 2]]]) : pk(rv, KEYS_COMP);
          for (const [pos, len] of pattern) {
            const t = at(t0, pos) + loose();
            if (!p.alive(t)) continue;
            notes.forEach((m, i) => (glass ? rhodes : epiano)(chordTone, m, t + (pos === 0 ? i * rr(rv, 0.008, 0.02) : 0), len * beat * 0.92, glass ? 0.019 : WARM.keys, spread(i, notes.length, 0.8)));
          }
        } else if (band.comp === 'pluck' || band.comp === 'guitar' || band.comp === 'nylon') {
          const arp = voice(key, d, 'air', band.comp !== 'pluck' && !glass ? 60 : 67, prevArp);
          prevArp = arp;
          const { rhythm, order } = section.arp;
          for (const pos of quiet ? rhythm.slice(0, 4) : rhythm) {
            const t = at(t0, pos) + loose();
            if (!p.alive(t)) continue;
            const m = arp[order[arpStep++ % order.length] % arp.length], pan = Math.sin(arpStep * 1.3) * 0.5, lvl = (pos === 0 ? 1.15 : 1) * rr(rv, 0.85, 1.05);
            if (band.comp === 'pluck') {
              if (glass) glassPluck(chordTone, m, t, 0.024 * lvl, pan, 0.42);
              else synthPluck(chordTone, m, t, WARM.pluck * lvl, pan, 0.2);
            } else if (glass) { stats.chord++; bell('ice', chordTone, m, t, 0.3, 0.035 * lvl, pan, rv); }
            else if (band.comp === 'nylon') nylon(chordTone, m, t, WARM.nylon * lvl, pan);
            else mutedGuitar(chordTone, m, t, WARM.guitar * lvl, pan, rv);
          }
        } else {
          // Pads, struck again each bar, breathing in and out, and a soft tap on an off-beat
          const hold = long() ? beat * 4 - 0.5 : Math.min(1.1, beat * 1.6);
          notes.forEach((m, i) => (glass ? glassPad : warmPad)(padBus, m, t0 + rr(rv, 0, 0.08), hold, glass ? 0.019 : WARM.pad, spread(i, notes.length, 1.1), rv, 0.3, long() ? 1.6 : 1.1));
          const t = at(t0, pk(rv, [1.5, 2.5, 3.5]));
          if (!quiet && rv() < 0.7 && p.alive(t)) {
            if (glass) glassPluck(chordTone, pk(rv, notes) + 12, t, 0.01, rr(rv, -0.5, 0.5), 0.55);
            else mutedGuitar(chordTone, pk(rv, notes), t, WARM.guitar * 0.7, rr(rv, -0.5, 0.5), rv);
          }
        }
        // A soft pad under the chorus and the breakdown (struck each bar, short)
        if (cfg.pad && (section.kind === 'chorus' || section.kind === 'bridge') && p.alive(t0)) {
          const pn = voice(key, d, 'air', 59, prevPad);
          prevPad = pn;
          const hold = long() ? beat * 4 - 0.5 : Math.min(1, beat * 1.4);
          pn.forEach((m, i) => (glass ? glassPad : warmPad)(padBus, m, t0 + rr(rv, 0, 0.1), hold, (glass ? 0.013 : WARM.under) * cfg.pad, spread(i, pn.length, 1.1), rv, 0.35, long() ? 1.6 : 1));
        }
      }
      // Bass for one bar: short notes on the chord's root, in a simple pop rhythm
      function bassBar(t0, d, next) {
        if (section.kind === 'intro' && sectionBar < 2) return [];
        const played = [];
        // (the bar before a chorus: the bass stops on beat 4, a breath before the drop)
        const lift = section.next === 'chorus' && sectionBar === section.bars - 1;
        const interval = (k) => semi(key, d + k) - semi(key, d);
        const low = (m, hi) => { while (m > hi) m -= 12; while (m < 33) m += 12; return m; };
        const root = bassOf(key, d, 33);
        const style = section.kind === 'bridge' || section.kind === 'intro' ? 'half' : cfg.bass;
        const drop = section.kind === 'chorus' ? 0.08 : 0.22;
        pk(rb, BASS[style]).forEach(([pos, what, len]) => {
          let m = root;
          if (what === '5') m = root + interval(4);
          else if (what === '3') m = root + interval(2);
          else if (what === '8') m = root + 12;
          else if (what === 'A') {
            let nr = bassOf(key, next, 33);
            if (Math.abs(nr - root) > 6) nr += nr > root ? -12 : 12;
            const below = semi(key, next) - semi(key, next - 1), above = semi(key, next + 1) - semi(key, next);
            m = rb() < 0.55 ? nr - below : nr + above;
            if (next === d) m = root + interval(4);
          }
          m = low(m, 52);
          // Now and then a note is left out, so the line breathes
          if (pos > 0 && rb() < drop) return;
          if (lift && pos >= 3) return;
          const t = at(t0, pos) + loose();
          if (!p.alive(t)) return;
          bassNote(bassBus, m, t, len * beat * 0.9, 0.095 * (pos === 0 ? 1 : 0.9) * rr(rv, 0.9, 1.05));
          played.push(pos);
        });
        return played;
      }
      // The beat, in sixteenths of a bar (0–15); the kick joins the bass on its off-beat notes
      function drumsBar(t0, bassPos) {
        // (none while the piece fades out: the next one comes in gently, without them)
        const mode = section.drums;
        if (mode === 'none' || t0 > p.fadeAt - 1) return;
        const lift = section.next === 'chorus' && sectionBar === section.bars - 1;
        const step = (s) => at(t0, s / 4) + loose();
        const snare = SNARE[cfg.snare];
        const sn = cfg.snare === 'rim' ? 0.0105 : cfg.snare === 'clap' ? 0.01 : 0.013;
        const hit = (fn, s, level, pan) => { const t = step(s); if (p.alive(t)) fn(drumBus, t, level, pan, rd); };
        if (mode === 'hats') {
          for (const s of [2, 6, 10, 14]) if (rd() > 0.2) hit(hat, s, 0.0022 * rr(rd, 0.7, 1.1), 0.3);
          if (sectionBar % 2 === 0 && rd() < 0.5) { const t = step(0); if (p.alive(t)) kick(drumBus, t, 0.03); }
          return;
        }
        const halfTime = cfg.beat === 'half' || mode === 'light';
        const kicks = halfTime ? [0, ...(rd() < 0.5 ? [10] : [])] : [0, 8, ...(rd() < 0.35 ? [10] : rd() < 0.3 ? [7] : [])];
        if (mode === 'full') for (const pos of bassPos || []) if ([0.75, 1.5, 2.5, 2.75].includes(pos) && !kicks.includes(pos * 4) && rd() < 0.55) kicks.push(pos * 4);
        for (const s of kicks) { const t = step(s); if (p.alive(t)) kick(drumBus, t, s === 0 ? 0.085 : s % 4 ? 0.052 : 0.065); }
        for (const s of halfTime ? [8] : [4, 12]) if (!(lift && s === 12) && (mode === 'full' || rd() < 0.85)) hit(snare, s, sn * (mode === 'light' ? 0.75 : 1) * rr(rd, 0.85, 1.05), 0.12);
        const hats = lift ? [8, 9, 10, 11, 12, 13, 14, 15] : mode === 'light' ? [4, 12] : [2, 6, 10, 14, ...(rd() < 0.25 ? [15] : [])];
        for (const s of hats) if (rd() > 0.15) hit(hat, s, (lift ? 0.0012 + 0.00012 * (s - 8) : s === 15 ? 0.0012 : 0.0024) * rr(rd, 0.7, 1.1), 0.3);
      }
      // The piece's colour in the chorus: soft brass stabs on the off-beats, short string swells on
      // each chord, or a wooden mallet line (crystals on: none, the stars and bells colour it instead)
      function colorBar(t0, d) {
        if (band.color === 'none' || section.kind !== 'chorus' || crystal() || !p.alive(t0) || rv() < 0.2) return;
        const top = voice(key, d, 'pop', 66, null).slice(-3);
        const place = (i) => (i / Math.max(1, top.length - 1) - 0.5) * 0.9;
        if (band.color === 'stabs') {
          for (const pos of pk(rv, [[1.5, 3.5], [2.5], [1.5, 2.5]])) {
            const t = at(t0, pos) + loose();
            if (p.alive(t)) top.forEach((m, i) => swell('brass', colorBus, m, t, beat * 0.35, LEAD.brass * 0.22, place(i), rv));
          }
        } else if (band.color === 'strings') {
          top.forEach((m, i) => swell('strings', colorBus, m, t0 + 0.02 * i, long() ? beat * 3.5 : Math.min(1.4, beat * 2), LEAD.strings * 0.25, place(i), rv));
        } else {
          const arp = voice(key, d, 'air', 72, null);
          [0.5, 1, 1.5, 2.5, 3].forEach((pos, i) => {
            if (rv() < 0.25) return;
            const t = at(t0, pos) + loose();
            if (p.alive(t)) mallet(colorBus, arp[i % arp.length], t, LEAD.mallet * 0.2, Math.sin(i * 1.7) * 0.5, rv);
          });
        }
      }
      // The band's extra percussion (a shaker, a tambourine or finger snaps), in the chorus and some verses
      function percBar(t0) {
        if (band.perc === 'none' || t0 > p.fadeAt - 1 || !(section.kind === 'chorus' || (section.kind === 'verse' && section.perc))) return;
        const fn = PERC[band.perc];
        const hits = band.perc === 'shaker' ? [2, 6, 10, 14] : [4, 12];
        const lvl = band.perc === 'shaker' ? 0.0032 : band.perc === 'tamb' ? 0.0028 : 0.006;
        for (const s of hits) {
          const t = at(t0, s / 4) + loose();
          if (p.alive(t) && rd() > 0.12) fn(percBus, t, lvl * rr(rd, 0.75, 1.1), band.perc === 'snaps' ? -0.25 : 0.4, rd);
        }
      }
      // The lift into the chorus, in the bar before it: a soft tom fill and a short rush of air
      function liftBar(t0) {
        if (t0 > p.fadeAt - 1) return;
        [[12, 150], [13, 130], [14, 115], [15, 100]].forEach(([s, hz], i) => { const t = at(t0, s / 4) + loose(); if (p.alive(t)) tom(drumBus, t, 0.03 + 0.006 * i, hz); });
        const t = at(t0, 2), len = beat * 2;
        if (!p.alive(t)) return;
        const src = noiseSource('pink', rd), bp = filter('bandpass', 600, 1.2), amp = gain(0);
        bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(3500, t + len);
        amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(0.004, t + len * 0.9); amp.gain.linearRampToValueAtTime(0, t + len + 0.05);
        src.connect(bp).connect(amp).connect(colorBus);
        src.start(t); src.stop(t + len + 0.1);
        disposeWhenDone(src, [src, bp, amp]);
      }

      const extras = (cfg.extras || []).map((x) => (x === 'stars' ? stars(p, key, fxBus, p.r('stars')) : null)).filter(Boolean);

      let nextBar = p.t0 + 0.15;
      newSection();
      p.schedule = (now, horizon) => {
        if (nextBar < now - 0.5) nextBar = now + 0.15;
        for (const x of extras) x(now, horizon);
        while (nextBar < horizon && p.alive(nextBar)) {
          if (sectionBar >= section.bars) newSection();
          const t0 = nextBar;
          const d = chordAt(sectionBar);
          const nextD = sectionBar + 1 < section.bars ? chordAt(sectionBar + 1) : section.prog[0];
          chordsBar(t0, d);
          const bassPos = bassBar(t0, d, nextD);
          drumsBar(t0, bassPos);
          percBar(t0);
          colorBar(t0, d);
          if (section.next === 'chorus' && sectionBar === section.bars - 1) liftBar(t0);
          harmonyBar(t0, d);
          if (sectionBar % 2 === 0) {
            const slot = section.slots[sectionBar / 2] || '-';
            if (slot !== '-') phrase(slot, t0, sectionBar);
          }
          sectionBar++;
          nextBar += beat * 4;
        }
      };
    }

    const BUILD = Object.fromEntries(Object.keys(POP).map((id) => [id, song]));

    // ---- Lookahead scheduling ----------------------------------------------------------
    function tick(now, ahead) {
      const horizon = now + ahead;
      if (!pieces.length && switchAt === Infinity) begin(now + 0.1, 0.05);
      while (switchAt < horizon) begin(switchAt, fadeNext);
      for (const p of pieces) if (p.t0 < horizon) p.schedule(now, horizon);
      pieces = pieces.filter((p) => {
        if (p.end < now - 10) { for (const g of p.ins) { try { g.disconnect(); } catch (e) { /* gone */ } } return false; }
        return true;
      });
    }
    function current(now) {
      let p = null;
      for (const q of pieces) if (q.t0 <= now + 0.5 && (!p || q.t0 > p.t0)) p = q;
      return p ? { id: p.id, name: p.name } : null;
    }
    return {
      seed,
      fader,
      roomSize,
      tick,
      current,
      history,
      stats,
      fadeIn(seconds) { glide(fader.gain, 1, seconds); },
      fadeOut(seconds) { glide(fader.gain, 0, seconds); },
      // Test player only: solo or mute a player now (voice, chords, bass, bells, drums)
      setMix(m) {
        mix = { solo: (m && m.solo) || null, mute: (m && m.mute) || null };
        for (const p of pieces) for (const x of p.parts || []) glide(x.g.gain, heard(x.name) ? 1 : 0, 0.3);
      },
      // Test player only: what's playing now (piece, section, bar, bpm, key, when it changes)
      info(now) {
        let p = null;
        for (const q of pieces) if (q.t0 <= now + 0.5 && (!p || q.t0 > p.t0)) p = q;
        if (!p) return null;
        const i = p.info || { marks: [] };
        let m = null;
        for (const x of i.marks) if (x.at <= now) m = x;
        return {
          id: p.id, name: p.name, bpm: i.bpm, key: i.key,
          section: m ? m.kind : null, bar: m ? Math.min(m.bars, Math.floor((now - m.at) / (4 * i.beat)) + 1) : 0, bars: m ? m.bars : 0,
          playedFor: Math.max(0, now - p.t0), changeIn: isFinite(switchAt) ? Math.max(0, switchAt - now) : null,
          // the instruments it uses: the seed's band, and the piece's bass, beat, snare, bell and stars
          band: i.band ? { ...i.band, bass: POP[p.id].bass, beat: POP[p.id].beat, snare: POP[p.id].snare, bell: POP[p.id].bell, stars: (POP[p.id].extras || []).includes('stars') } : null
        };
      },
      setTone(t) {
        tone = Math.max(-1, Math.min(1, Number(t) || 0));
        glide(warm.frequency, warmBase * (1 + 0.07 * tone), 6);
      },
      dispose() {
        for (const s of held) { try { s.stop(); } catch (e) { /* not started */ } }
        held.clear();
        try { fader.disconnect(); } catch (e) { /* gone */ }
      }
    };
  }

  // =====================================================================================
  // The live player
  // =====================================================================================
  const MAX_GAIN = 0.5;      // master level at volume 1 (quiet on purpose: it sits behind everything)
  const FADE_IN = 4;         // seconds
  const FADE_OUT = 2;        // seconds
  const SEED_FADE = 8;       // seconds, from one variation to another

  let ctx = null;            // the AudioContext, created on the first start()
  let master = null;         // the volume knob
  let engine = null;         // the variation playing now
  let playing = false;
  let paused = false;        // hidden: faded out and suspended, still "on"
  let volume = 0.4;
  let timer = null;          // lookahead scheduler interval
  let stopTimer = null;      // pending "suspend after fade-out"
  let pauseTimer = null;
  let liveOpts = null;       // test player only (_live): the piece to start on, solo/mute; null in Nova Agent

  // This session's seed: the kept one, or a fresh one
  function keptSeed() { try { return cleanSeed(localStorage.getItem(SEED_KEY)); } catch (e) { return null; } }
  // How long the same music plays (the gear's "Same music for"): each visit (a new one every time,
  // the start), a day, a week, or always (the kept seed). A day or a week keeps the seed with an end
  // time ("nova-music-keep": { mode, seed, until }); after it, a fresh one starts the next stretch.
  const KEEP_KEY = 'nova-music-keep';
  const KEEP_MS = { day: 24 * 3600e3, week: 7 * 24 * 3600e3 };
  function keepRecord() { try { return JSON.parse(localStorage.getItem(KEEP_KEY) || 'null'); } catch (e) { return null; } }
  function keepMode() { return keptSeed() ? 'always' : (keepRecord() && KEEP_MS[keepRecord().mode] ? keepRecord().mode : 'visit'); }
  function startingSeed() {
    const kept = keptSeed();
    if (kept) return kept;
    const r = keepRecord();
    if (r && KEEP_MS[r.mode]) {
      if (cleanSeed(r.seed) && Date.now() < r.until) return cleanSeed(r.seed);
      const fresh = randomSeed();
      remember(KEEP_KEY, JSON.stringify({ mode: r.mode, seed: fresh, until: Date.now() + KEEP_MS[r.mode] }));
      return fresh;
    }
    return randomSeed();
  }
  let seed = startingSeed();

  // Long notes (an option, off to begin with): read live by the engine, so it's heard from the next bar
  function readLong() { try { return localStorage.getItem(LONG_KEY) === 'on'; } catch (e) { return false; } }
  let longNotes = readLong();
  window.addEventListener('storage', (e) => { if (e.key === LONG_KEY) longNotes = e.newValue === 'on'; });
  // Crystals (an option, off to begin with), read live the same way
  function readCrystals() { try { return localStorage.getItem(CRYSTAL_KEY) === 'on'; } catch (e) { return false; } }
  let crystals = readCrystals();
  window.addEventListener('storage', (e) => { if (e.key === CRYSTAL_KEY) crystals = e.newValue === 'on'; });

  // The theme's colour, as a tilt from warm (−1) to cool (+1), for a subtle tint
  function themeTone() {
    try {
      const s = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      let rgb = null;
      const hex = s.match(/^#([0-9a-f]{6})$/i);
      if (hex) rgb = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16) / 255);
      const fn = s.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i);
      if (fn) rgb = [fn[1], fn[2], fn[3]].map((v) => Number(v) / 255);
      if (!rgb) return 0;
      const [r, g, b] = rgb, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
      if (c < 0.05) return 0;
      let h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
      h = (h * 60 + 360) % 360;
      const sat = c / (1 - Math.abs(mx + mn - 1) || 1);
      return Math.max(-1, Math.min(1, Math.cos(((h - 215) * Math.PI) / 180) * Math.min(1, sat * 1.4)));
    } catch (e) { return 0; }
  }
  function retint() { setTimeout(() => { if (engine) engine.setTone(themeTone()); }, 80); }
  window.addEventListener('novathemechange', retint);
  window.addEventListener('novalookchange', retint);
  window.addEventListener('storage', (e) => { if (e.key === 'nova-theme' || e.key === 'nova-look') retint(); });

  function tick() {
    if (!ctx || ctx.state !== 'running' || !engine) return;
    // Hidden (another window or app): plan 30 s ahead, since the browser only wakes us now and
    // then, so the music carries on in the background as it always has
    engine.tick(ctx.currentTime, document.hidden ? 30 : 1.5);
  }

  // ---- Context setup (lazy, inside a user gesture for iOS) --------------------
  function ensureContext() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    // Let iOS treat this as media playback (plays with the ringer switch off).
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* not supported */ }
    try { ctx = new AC({ latencyHint: 'playback' }); } catch (e) { ctx = new AC(); }
    master = ctx.createGain();
    master.gain.value = 0;
    const safety = ctx.createWaveShaper();
    safety.curve = safetyCurve();
    master.connect(safety).connect(ctx.destination);
    engine = Engine(ctx, master, seed, { instant: true, tone: themeTone(), long: () => longNotes, crystal: () => crystals, ...liveOpts });
    remember(LAST_KEY, seed);
    return true;
  }

  // Older iOS only unlocks audio after something actually plays in a tap.
  function unlock() {
    const s = ctx.createBufferSource();
    s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    s.connect(ctx.destination);
    s.onended = () => s.disconnect();
    s.start(0);
  }

  function glideMaster(value, seconds) {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(value, now + seconds);
  }

  // Hidden: fade out and rest (no sound, no work); shown: fade back in where it left off
  function pauseHidden() {
    if (!playing || !ctx || paused) return;
    paused = true;
    glideMaster(0, 0.8);
    clearTimeout(pauseTimer);
    pauseTimer = setTimeout(() => {
      if (!paused) return;
      clearInterval(timer);
      timer = null;
      ctx.suspend().catch(() => {});
    }, 1000);
  }
  function resumeShown() {
    if (!paused || !ctx) return;
    paused = false;
    clearTimeout(pauseTimer);
    ctx.resume().catch(() => {}).then(() => {
      if (!playing || paused) return;
      if (!timer) timer = setInterval(tick, 200);
      tick();
      glideMaster(volume * MAX_GAIN, 2.5);
    });
  }

  // If the OS interrupted us (phone call, other app), try again on the next tap.
  function wake() {
    if (paused && !document.hidden) return resumeShown();
    if (playing && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  document.addEventListener('pointerdown', wake, true);
  document.addEventListener('touchend', wake, { capture: true, passive: true });
  document.addEventListener('keydown', wake, true);
  // The music keeps playing while Nova Agent is in the background (as before); back in view, it
  // picks up straight away if the system had paused it
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  function setPlaying(value) {
    if (playing === value) return;
    playing = value;
    if (typeof api.onchange === 'function') {
      try { api.onchange(playing); } catch (e) { /* listener's problem, not ours */ }
    }
    tellEveryPage('novaambientchange', { on: playing });
  }

  // Tell this page and every panel inside it (they show the music switch too)
  function tellEveryPage(type, detail) {
    (function tell(w) {
      try { w.dispatchEvent(new w.CustomEvent(type, { detail })); } catch (e) { return; }
      for (let i = 0; i < w.frames.length; i++) tell(w.frames[i]);
    })(window);
  }
  function tellSeed() { tellEveryPage('novaambientseed', { seed, kept: keptSeed() === seed, piece: piece(), long: longNotes, crystals }); }

  // On or off, remembered on this device
  function wanted() {
    try {
      const v = localStorage.getItem(KEY);
      if (v) return v === 'on';
      return false;
    } catch (e) { return false; }
  }
  function remember(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* private window */ }
  }

  // A tap anywhere (here or in a panel): music that was on last time starts again
  function nudge() {
    if (playing) return wake();
    if (starting || !wanted()) return;
    start(false).catch(() => {});
  }
  let starting = false;
  document.addEventListener('pointerdown', nudge, true);
  document.addEventListener('keydown', nudge, true);

  // ---- Public API ---------------------------------------------------------------
  async function start(save = true) {
    if (save) remember(KEY, 'on');
    if (!ensureContext()) return;
    starting = true;
    clearTimeout(stopTimer);
    stopTimer = null;
    unlock();
    voices(ctx);
    // resume() can hang while iOS has us "interrupted", so don't wait forever.
    await Promise.race([
      ctx.resume().catch(() => {}),
      new Promise((r) => setTimeout(r, 1500))
    ]);
    paused = false;
    if (!timer) timer = setInterval(tick, 200);
    tick();
    glideMaster(volume * MAX_GAIN, FADE_IN);
    starting = false;
    setPlaying(true);
    tellSeed();
  }

  function stop() {
    remember(KEY, 'off');
    if (!ctx || !playing) return;
    setPlaying(false);
    paused = false;
    clearTimeout(pauseTimer);
    glideMaster(0, FADE_OUT);
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (playing) return;                 // started again during the fade
      clearInterval(timer);
      timer = null;
      ctx.suspend().catch(() => {});
    }, FADE_OUT * 1000 + 200);
  }

  async function toggle() {
    if (playing) stop();
    else await start();
    return playing;
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (ctx && playing && !paused) glideMaster(volume * MAX_GAIN, 0.4);
  }

  // Another variation: the old one fades away as the new one fades in
  function setSeed(code) {
    const s = cleanSeed(code);
    if (!s) return seed;
    const wasKept = keptSeed() === seed;
    seed = s;
    if (wasKept) remember(SEED_KEY, s);
    const r = keepRecord();
    if (r && KEEP_MS[r.mode]) remember(KEEP_KEY, JSON.stringify({ ...r, seed: s }));
    if (ctx) {
      remember(LAST_KEY, s);
      const old = engine;
      engine = Engine(ctx, master, s, { tone: themeTone(), long: () => longNotes, crystal: () => crystals });
      if (ctx.state === 'running') {
        tick();
        engine.fadeIn(SEED_FADE);
        if (old) { old.fadeOut(SEED_FADE); setTimeout(() => old.dispose(), SEED_FADE * 1000 + 3000); }
      } else {
        // Not playing: swap straight away
        engine.fadeIn(0.01);
        if (old) old.dispose();
      }
    }
    tellSeed();
    return seed;
  }
  function keepSeed(on) {
    try {
      if (on) localStorage.setItem(SEED_KEY, seed);
      else localStorage.removeItem(SEED_KEY);
    } catch (e) { /* private window */ }
    tellSeed();
    return Boolean(on);
  }
  function keepFor(mode) {
    if (mode === 'always') { keepSeed(true); try { localStorage.removeItem(KEEP_KEY); } catch (e) {} }
    else {
      keepSeed(false);
      if (KEEP_MS[mode]) remember(KEEP_KEY, JSON.stringify({ mode, seed, until: Date.now() + KEEP_MS[mode] }));
      else try { localStorage.removeItem(KEEP_KEY); } catch (e) {}
    }
    tellSeed();
    return keepMode();
  }
  function piece() {
    if (!engine || !ctx) return null;
    return engine.current(ctx.currentTime);
  }
  function setCrystals(on) {
    crystals = Boolean(on);
    remember(CRYSTAL_KEY, crystals ? 'on' : 'off');
    tellSeed();
    return crystals;
  }
  function setLongNotes(on) {
    longNotes = Boolean(on);
    remember(LONG_KEY, longNotes ? 'on' : 'off');
    tellSeed();
    return longNotes;
  }

  // The saved volume (Portal's Options → Ambient music volume; 40 out of 100 to begin with)
  try {
    const saved = JSON.parse(localStorage.getItem('nova-options') || '{}').volume;
    volume = (typeof saved === 'number' ? saved : 40) / 100;
  } catch (e) { volume = 0.4; }
  window.addEventListener('storage', (e) => {
    if (e.key !== 'nova-options') return;
    try { const v = JSON.parse(e.newValue || '{}').volume; if (typeof v === 'number') setVolume(v / 100); } catch (err) { /* ignore */ }
  });

  // ---- Offline checks (scripts/audio-levels.mjs, test/audio-levels.spec.ts) ---------------
  // Render a seed's music without a speaker and measure it: peak and loudness, in dBFS.
  async function render(o) {
    o = o || {};
    const rate = o.rate || 44100, seconds = o.seconds || 60;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const octx = new OAC(2, Math.ceil(rate * seconds), rate);
    await voices(octx);
    const vol = octx.createGain();
    vol.gain.value = (o.volume == null ? 0.4 : o.volume) * MAX_GAIN;
    const safety = octx.createWaveShaper();
    safety.curve = safetyCurve();
    // Measure before the safety curve, so it can't hide anything
    vol.connect(octx.destination);
    const eng = Engine(octx, vol, cleanSeed(o.seed) || randomSeed(), { instant: true, piece: o.piece, pieceSeconds: o.pieceSeconds, fadeSeconds: o.fadeSeconds, tone: o.tone || 0, long: () => Boolean(o.longNotes), crystal: () => Boolean(o.crystals), solo: o.solo });
    eng.tick(0, seconds);
    const buf = await octx.startRendering();
    let peak = 0, peakAt = 0, sum = 0, loud = 0;
    const win = Math.floor(rate * 0.4);
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    for (let i = 0, w = 0, n = 0; i < L.length; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (a > peak) { peak = a; peakAt = i / rate; }
      const e = (L[i] * L[i] + R[i] * R[i]) / 2;
      sum += e; w += e; n++;
      if (n === win) { loud = Math.max(loud, w / n); w = 0; n = 0; }
    }
    const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
    const out = {
      seed: eng.seed,
      pieces: eng.history.map((h) => h.id),
      room: eng.roomSize,
      peakDb: db(peak),
      peakAt,
      rmsDb: db(Math.sqrt(sum / L.length)),
      loudestDb: db(Math.sqrt(loud)),   // the loudest 0.4 s, as RMS
      clipped: peak >= 1,
      notes: { ...eng.stats }           // how many notes each player played
    };
    if (o.analyse || o.wav) {
      // How much of the sound is bass (under 150 Hz, a two-pole low-pass), and the longest quiet gap
      const k = Math.exp(-2 * Math.PI * 150 / rate);
      let y1 = 0, y2 = 0, lowSum = 0, gap = 0, longest = 0, wsum = 0, wn = 0;
      const gw = Math.floor(rate * 0.1);
      for (let i = 0; i < L.length; i++) {
        const x = (L[i] + R[i]) / 2;
        y1 = (1 - k) * x + k * y1; y2 = (1 - k) * y1 + k * y2;
        lowSum += y2 * y2;
        wsum += x * x; wn++;
        if (wn === gw) { if (Math.sqrt(wsum / wn) < 3e-4) { gap += 0.1; longest = Math.max(longest, gap); } else gap = 0; wsum = 0; wn = 0; }
      }
      out.lowShare = lowSum / Math.max(1e-12, L.reduce((a, x, i) => a + ((x + R[i]) / 2) ** 2, 0));
      out.longestGap = longest;
    }
    if (o.wav) {
      // A 16-bit WAV of it, as base64 (scripts/music-previews.mjs saves these)
      const n = L.length, bytes = new Uint8Array(44 + n * 4), v = new DataView(bytes.buffer);
      const str = (at, t) => { for (let i = 0; i < t.length; i++) bytes[at + i] = t.charCodeAt(i); };
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 4, true);
      const gainUp = o.wavGain || 1;
      for (let i = 0; i < n; i++) {
        v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i] * gainUp)) * 32767, true);
        v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i] * gainUp)) * 32767, true);
      }
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      out.wav = btoa(bin);
    }
    return out;
  }

  // ---- Test player only (scripts/music-player.sh) -------------------------------------------
  // Nothing in Nova Agent calls these; unused, the music is exactly as above.
  //   _live({ seed, piece, stay, fade })  play this seed starting on this piece (stay: keep on it,
  //                                       no auto change); crossfades over fade seconds (3)
  //   _mix({ solo, mute })                'voice', 'chords', 'bass', 'bells' (the lead: riff and answers)
  //                                       or 'drums', or one part: 'chords/pads', 'chords/colour',
  //                                       'bells/lead', 'bells/stars', 'drums/perc'; {} = all heard.
  //                                       mute may be a list: { mute: ['drums', 'bells/lead'] }
  //   (crystals and long notes: the public setCrystals(on) and setLongNotes(on))
  //   _info()                             { seed, voices (the singers loaded), id, name, section, bar, bars, bpm, key, playedFor, changeIn,
  //                                         band: { comp, lead, answer, perc, color, bass, beat, snare, bell, stars } }
  function live(o) {
    o = o || {};
    seed = cleanSeed(o.seed) || seed;
    liveOpts = { ...(liveOpts || {}), first: o.piece || null, piece: o.stay && o.piece ? o.piece : null };
    if (ctx) {
      const old = engine, fade = o.fade == null ? 3 : o.fade;
      engine = Engine(ctx, master, seed, { tone: themeTone(), long: () => longNotes, crystal: () => crystals, ...liveOpts });
      if (ctx.state === 'running') {
        tick();
        engine.fadeIn(fade);
        if (old) { old.fadeOut(fade); setTimeout(() => old.dispose(), fade * 1000 + 3000); }
      } else {
        engine.fadeIn(0.01);
        if (old) old.dispose();
      }
    }
    tellSeed();
    return seed;
  }
  function liveMix(m) {
    liveOpts = { ...(liveOpts || {}), solo: (m && m.solo) || null, mute: (m && m.mute && [].concat(m.mute).length ? m.mute : null) };
    if (engine) engine.setMix(liveOpts);
  }
  function liveInfo() {
    const i = engine && ctx ? engine.info(ctx.currentTime) : null;
    return i ? { seed, voices: Boolean(voiceBuf), ...i } : { seed, voices: Boolean(voiceBuf) };
  }

  const api = {
    start: () => start(true), stop, toggle, setVolume, isPlaying: () => playing, wanted, nudge,
    seed: () => seed, setSeed, newSeed: () => setSeed(randomSeed()), keepSeed, keptSeed, keepFor, keepMode, volume: () => volume, piece,
    longNotes: () => longNotes, setLongNotes, crystals: () => crystals, setCrystals,
    pieces: Object.keys(PIECE_NAMES).map((id) => ({ id, name: PIECE_NAMES[id] })),
    onchange: null,
    _render: render,
    _live: live, _mix: liveMix, _info: liveInfo
  };
  window.NovaAmbient = api;
})();
