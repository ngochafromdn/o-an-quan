// Procedural sound for Ô Ăn Quan. Everything is synthesised with the Web Audio
// API (no audio files): countryside music (đàn tranh + sáo trúc + birds),
// rustles, stone drops, coin "tinh tinh" chimes and win/lose stingers.

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freq = (name) => {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  const midi = 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] ? 1 : 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
};
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const store = {
  get(k, d) { try { const v = localStorage.getItem("oaq-" + k); return v == null ? d : v === "1"; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("oaq-" + k, v ? "1" : "0"); } catch { /* storage blocked */ } },
};

// G major pentatonic (ngũ cung): G A B D E
const SCALE_HI = ["G5", "A5", "B5", "D6", "E6", "G6", "A6"].map(freq);

// Melody: 16 bars of 4 beats, a lilting "lý"-style tune.
const MELODY = `D5:2 E5:1 D5:1 B4:2 A4:1 G4:1 A4:2 B4:1 D5:1 E5:4
G5:2 E5:1 D5:1 E5:1 D5:1 B4:2 A4:1 B4:1 A4:1 G4:1 E4:2 G4:2
D5:1.5 E5:.5 G5:2 E5:1 D5:1 B4:2 D5:1 B4:1 A4:1 G4:1 A4:4
B4:1 D5:1 E5:2 D5:1 B4:1 A4:1 G4:1 E4:1 G4:1 A4:1 B4:1 G4:4`
  .split(/\s+/).map((t) => { const [n, b] = t.split(":"); return [n, +b]; });
const ROOTS = ["G3", "E3", "D3", "A3", "G3", "E3", "D3", "E3", "G3", "E3", "G3", "A3", "E3", "D3", "E3", "G3"];
const FIFTH = { G3: "D4", E3: "B3", D3: "A3", A3: "E4" };
const OCT = { G3: "G4", E3: "E4", D3: "D4", A3: "A4" };
const UPPER = { E4: "G4", G4: "A4", A4: "B4", B4: "D5", D5: "E5", E5: "G5", G5: "A5" };
const BPM = 78;

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = store.get("music", true);
    this.sfxOn = store.get("sfx", true);
    this.playing = false;
    this.loopIndex = 0;
    this.timers = [];
    this.buses = [];
  }

  // Must be called from a user gesture the first time (autoplay policy).
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
      this.master.connect(comp).connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = 0.85; this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.master);
      this.reverb = c.createConvolver();
      this.reverb.buffer = this._impulse(2.6, 2.2);
      this.wet = c.createGain(); this.wet.gain.value = 0.32;
      this.wet.connect(this.reverb).connect(this.master);
      this.noise = this._noiseBuffer(2);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  _impulse(seconds, decay) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  _noiseBuffer(seconds) {
    const c = this.ctx, len = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _out(dest, wet = 0) {
    const g = this.ctx.createGain();
    g.connect(dest);
    if (wet) { const w = this.ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.wet); }
    return g;
  }

  // ------------------------------------------------------------ building blocks
  _bell(f, t, gain = 0.3, dur = 1.4, dest = this.sfx, wet = 0.5) {
    const c = this.ctx, out = this._out(dest, wet);
    const partials = [[1, 1], [2, 0.45], [2.76, 0.32], [4.07, 0.16], [5.4, 0.09]];
    for (const [ratio, amp] of partials) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine";
      o.frequency.value = f * ratio;
      const d = dur / Math.sqrt(ratio);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out);
      o.start(t); o.stop(t + d + 0.05);
    }
  }

  _noise(t, dur, { gain = 0.2, type = "bandpass", f = 2000, Q = 1, dest = this.sfx, wet = 0 } = {}) {
    const c = this.ctx, src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise;
    flt.type = type; flt.frequency.value = f; flt.Q.value = Q;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(this._out(dest, wet));
    src.start(t, rand(0, 1.5)); src.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------ sound effects
  get now() { return this.ctx.currentTime + 0.01; }
  _ok() { return this.sfxOn && this.ensure(); }

  // leaves / cloth "xào xạc" as the hand moves
  rustle(intensity = 1, dur = 0.3) {
    if (!this._ok()) return;
    const c = this.ctx, t = this.now;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(rand(2400, 3400), t);
    bp.frequency.linearRampToValueAtTime(rand(3600, 5200), t + dur);
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 700;
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    const grains = Math.max(5, Math.round(dur / 0.022));
    for (let i = 0; i < grains; i++) {
      const gt = t + (i / grains) * dur + rand(0, 0.01);
      const shape = Math.sin((i / grains) * Math.PI); // swell in the middle
      g.gain.linearRampToValueAtTime(rand(0.04, 0.2) * intensity * (0.35 + shape), gt + 0.006);
      g.gain.linearRampToValueAtTime(0.004, gt + 0.02);
    }
    g.gain.linearRampToValueAtTime(0, t + dur + 0.04);
    src.connect(bp).connect(hp).connect(g).connect(this._out(this.sfx, 0.15));
    src.start(t, rand(0, 1.5)); src.stop(t + dur + 0.1);
  }

  // a gold nugget dropping into a wooden pit: "cộc" + a tiny "tink"
  drop() {
    if (!this._ok()) return;
    const c = this.ctx, t = this.now;
    const o = c.createOscillator(), g = c.createGain();
    const f0 = rand(190, 240);
    o.type = "sine";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.42, t + 0.08);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(this._out(this.sfx, 0.1));
    o.start(t); o.stop(t + 0.16);
    this._noise(t, 0.035, { gain: 0.3, f: rand(1600, 2400), Q: 2.5 });
    this._bell(rand(3000, 3900), t + 0.006, 0.05, 0.28, this.sfx, 0.2);
  }

  // scooping nuggets into the hand: rustle + clatter of small clinks
  pickup(count = 5) {
    if (!this._ok()) return;
    this.rustle(1, 0.3);
    const t = this.now, n = Math.min(count, 6);
    for (let i = 0; i < n; i++) {
      const ti = t + 0.03 + i * rand(0.025, 0.045);
      this._bell(rand(2600, 4200), ti, 0.06, 0.2, this.sfx, 0.15);
      this._noise(ti, 0.02, { gain: 0.1, f: 3500, Q: 3 });
    }
  }

  // UI: a wooden "mõ" knock
  click() {
    if (!this._ok()) return;
    const c = this.ctx, t = this.now, o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(1180, t);
    o.frequency.exponentialRampToValueAtTime(820, t + 0.05);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(this._out(this.sfx, 0.15));
    o.start(t); o.stop(t + 0.1);
    this._noise(t, 0.015, { gain: 0.12, type: "highpass", f: 3000 });
  }

  // selecting a pit: soft single chime
  select() {
    if (!this._ok()) return;
    this._bell(freq("D6"), this.now, 0.1, 0.6);
  }

  // capturing: coins "tinh tinh"; the Quan ingot gets a big gong-like bell
  capture(points = 5, ingot = false) {
    if (!this._ok()) return;
    const t = this.now, n = Math.min(Math.max(points - (ingot ? 10 : 0), 1), 10);
    for (let i = 0; i < n; i++) {
      this._bell(pick(SCALE_HI) * (Math.random() < 0.3 ? 2 : 1), t + i * 0.06 + rand(0, 0.015), 0.11, 0.7);
    }
    if (ingot) {
      const tb = t + n * 0.06;
      this._bell(freq("G4"), tb, 0.32, 3, this.sfx, 0.6);
      this._bell(freq("D5"), tb + 0.01, 0.2, 2.6, this.sfx, 0.6);
      this._bell(freq("B5"), tb + 0.02, 0.14, 2.2, this.sfx, 0.6);
      for (let i = 0; i < 8; i++) this._bell(pick(SCALE_HI) * 2, tb + 0.15 + i * 0.07, 0.05, 0.5);
    }
  }

  // win: rising pentatonic "tinh tinh tinh", sparkles, a full bell chord
  win() {
    if (!this._ok()) return;
    this._duck(4);
    const t = this.now;
    ["G5", "A5", "B5", "D6", "E6", "G6"].forEach((n, i) => this._bell(freq(n), t + i * 0.11, 0.26, 1.4));
    ["E6", "G6"].forEach((n, i) => this._bell(freq(n), t + 0.8 + i * 0.16, 0.22, 1.2));
    const tc = t + 1.25;
    ["G5", "B5", "D6", "G6"].forEach((n, i) => this._bell(freq(n), tc + i * 0.012, 0.2, 3.2, this.sfx, 0.7));
    for (let i = 0; i < 18; i++) this._bell(pick(SCALE_HI) * 2, tc + 0.1 + i * rand(0.05, 0.11), 0.05, 0.6);
  }

  // lose: a gentle đàn bầu-like falling slide
  lose() {
    if (!this._ok()) return;
    this._duck(3.5);
    const c = this.ctx, t = this.now, out = this._out(this.sfx, 0.5);
    const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    const lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sine"; o2.type = "triangle";
    o.frequency.setValueAtTime(freq("D5"), t);
    o2.frequency.setValueAtTime(freq("D5") * 2, t);
    const path = [["D5", 0.5], ["B4", 0.8], ["B4", 1.2], ["A4", 1.5], ["A4", 1.9], ["G4", 2.3]];
    for (const [n, dt] of path) {
      o.frequency.linearRampToValueAtTime(freq(n), t + dt);
      o2.frequency.linearRampToValueAtTime(freq(n) * 2, t + dt);
    }
    lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(6, t + 1);
    lfo.connect(lg); lg.connect(o.frequency);
    const g2 = c.createGain(); g2.gain.value = 0.12;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.08);
    g.gain.setValueAtTime(0.22, t + 2.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
    o.connect(g); o2.connect(g2).connect(g); g.connect(out);
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + 3.5); }
  }

  reseed() {
    if (!this._ok()) return;
    this.rustle(0.7, 0.4);
  }

  // ------------------------------------------------------------ music
  _duck(seconds) {
    if (!this.playing) return;
    const g = this.music.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.08, t, 0.1);
    g.setTargetAtTime(0.32, t + seconds, 0.8);
  }

  _tranh(f, t, gain, dest, bend = false) {
    const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(4200, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + 0.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    lp.connect(g).connect(dest);
    for (const [ratio, amp, type] of [[1, 1, "triangle"], [2, 0.35, "sine"], [3, 0.12, "sine"]]) {
      const o = c.createOscillator(), og = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f * ratio, t);
      if (bend) { // "nhấn": press the string up and let it fall back
        o.frequency.setValueAtTime(f * ratio, t + 0.18);
        o.frequency.linearRampToValueAtTime(f * ratio * 1.059, t + 0.34);
        o.frequency.linearRampToValueAtTime(f * ratio, t + 0.7);
      }
      og.gain.value = amp;
      o.connect(og).connect(lp);
      o.start(t); o.stop(t + 2.3);
    }
  }

  _sao(f, t, dur, gain, dest, grace) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator();
    const g = c.createGain(), g2 = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = "sine"; o2.type = "triangle"; g2.gain.value = 0.08;
    if (grace) { // "luyến": flick from the note above
      o.frequency.setValueAtTime(grace, t);
      o.frequency.setValueAtTime(f, t + 0.07);
      o2.frequency.setValueAtTime(grace * 2, t);
      o2.frequency.setValueAtTime(f * 2, t + 0.07);
    } else {
      o.frequency.setValueAtTime(f, t);
      o2.frequency.setValueAtTime(f * 2, t);
    }
    lfo.frequency.value = 5.3;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(dur, 0.5));
    lfo.connect(lg); lg.connect(o.frequency);
    const end = t + dur;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.07);
    g.gain.setValueAtTime(gain * 0.85, Math.max(t + 0.08, end - 0.12));
    g.gain.linearRampToValueAtTime(0, end + 0.08);
    o.connect(g); o2.connect(g2).connect(g); g.connect(dest);
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(end + 0.1); }
    // breath
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), bg = c.createGain();
    src.buffer = this.noise; bp.type = "bandpass"; bp.frequency.value = f * 2; bp.Q.value = 1.2;
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(gain * 0.12, t + 0.05);
    bg.gain.linearRampToValueAtTime(0, end + 0.05);
    src.connect(bp).connect(bg).connect(dest);
    src.start(t, rand(0, 1)); src.stop(end + 0.1);
  }

  _pad(t, dur, dest) {
    const c = this.ctx;
    for (const [n, a] of [["G2", 0.05], ["D3", 0.035], ["G3", 0.02]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = freq(n);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + 3);
      g.gain.setValueAtTime(a, t + dur - 2);
      g.gain.linearRampToValueAtTime(0, t + dur + 1);
      o.connect(g).connect(dest);
      o.start(t); o.stop(t + dur + 1.2);
    }
  }

  _bird(t, dest) {
    const c = this.ctx, pan = c.createStereoPanner ? c.createStereoPanner() : null;
    const out = c.createGain(); out.gain.value = 1;
    if (pan) { pan.pan.value = rand(-0.8, 0.8); out.connect(pan).connect(dest); } else out.connect(dest);
    const tweets = Math.floor(rand(2, 5)), base = rand(2600, 4200);
    for (let i = 0; i < tweets; i++) {
      const ti = t + i * rand(0.09, 0.16), o = c.createOscillator(), g = c.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(base, ti);
      o.frequency.exponentialRampToValueAtTime(base * rand(1.3, 1.7), ti + 0.035);
      o.frequency.exponentialRampToValueAtTime(base * rand(0.8, 1), ti + 0.08);
      g.gain.setValueAtTime(0, ti);
      g.gain.linearRampToValueAtTime(rand(0.025, 0.05), ti + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ti + 0.09);
      o.connect(g).connect(out);
      o.start(ti); o.stop(ti + 0.1);
    }
  }

  _scheduleLoop(t0) {
    const c = this.ctx, beat = 60 / BPM, bus = c.createGain();
    bus.connect(this.music);
    const w = c.createGain(); w.gain.value = 0.4; bus.connect(w); w.connect(this.wet);
    this.buses.push(bus);
    const flute = this.loopIndex % 2 === 0;

    // accompaniment: đàn tranh bass + rolling arpeggio
    ROOTS.forEach((r, bar) => {
      const tb = t0 + bar * 4 * beat;
      this._tranh(freq(r), tb, 0.16, bus);
      this._tranh(freq(FIFTH[r]), tb + 1 * beat, 0.08, bus);
      this._tranh(freq(OCT[r]), tb + 1.5 * beat, 0.07, bus);
      this._tranh(freq(FIFTH[r]), tb + 2.5 * beat, 0.07, bus);
      if (bar % 2) this._tranh(freq(OCT[r]) * 1.5, tb + 3 * beat, 0.05, bus);
    });

    // melody: sáo trúc on even loops, đàn tranh (with nhấn bends) on odd loops
    let tm = t0;
    for (const [n, b] of MELODY) {
      const f = freq(n), d = b * beat;
      if (flute) this._sao(f, tm, d * 0.95, 0.09, bus, b >= 1 && UPPER[n] && Math.random() < 0.5 ? freq(UPPER[n]) : 0);
      else this._tranh(f * 2, tm, 0.12, bus, b >= 2);
      tm += d;
    }
    this._pad(t0, 64 * beat, bus);
    return 64 * beat;
  }

  startMusic() {
    if (this.playing || !this.musicOn || !this.ensure()) return;
    this.playing = true;
    const c = this.ctx;
    this.music.gain.cancelScheduledValues(c.currentTime);
    this.music.gain.setTargetAtTime(0.32, c.currentTime, 0.8);
    const loop = (t) => {
      if (!this.playing) return;
      const len = this._scheduleLoop(t);
      this.loopIndex++;
      this.timers.push(setTimeout(() => loop(t + len), (t + len - c.currentTime - 1.5) * 1000));
      if (this.buses.length > 2) this.buses.shift().disconnect();
    };
    loop(c.currentTime + 0.15);
    const birds = () => {
      if (!this.playing) return;
      this._bird(c.currentTime + 0.05, this.music);
      this.timers.push(setTimeout(birds, rand(4500, 11000)));
    };
    this.timers.push(setTimeout(birds, 2500));
  }

  stopMusic() {
    if (!this.playing) return;
    this.playing = false;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const c = this.ctx, t = c.currentTime;
    this.music.gain.cancelScheduledValues(t);
    this.music.gain.setTargetAtTime(0, t, 0.25);
    const old = this.buses; this.buses = [];
    setTimeout(() => old.forEach((b) => b.disconnect()), 1500);
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    store.set("music", this.musicOn);
    this.musicOn ? this.startMusic() : this.stopMusic();
    return this.musicOn;
  }

  toggleSfx() {
    this.sfxOn = !this.sfxOn;
    store.set("sfx", this.sfxOn);
    return this.sfxOn;
  }
}
