// Placeholder audio: every sound is synthesized, so nothing needs licensing or loading.
const N = { D3: 146.8, G3: 196, A3: 220, B3: 246.9, D4: 293.7, E4: 329.6, Fs4: 370, G4: 392, A4: 440, B4: 493.9, D5: 587.3, Fs5: 740 };
const EVENING = ['D4', null, 'A4', null, 'B4', 'Fs4', null, 'G4', null, 'E4', 'D4', null, 'A3', null, 'Fs4', null];       // Bella's D A B F# G
const NIGHT = ['D3', 'D4', null, 'D3', 'G3', null, 'D3', 'A3', 'D3', 'D4', null, 'B3', 'G3', null, 'A3', 'Fs4'];           // with Indy's D G underneath

export class Audio {
  constructor() { this.muted = false; this.mode = null; this.step = 0; this.next = 0; this.last = {}; }
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = this.ctx = new C(); this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.5;
      const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
      this.music = c.createGain(); this.music.gain.value = 0.35; this.music.connect(this.out);
      const b = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }
  mute(v) { this.muted = v; if (this.out) this.out.gain.value = v ? 0 : 0.5; }
  suspend() { this.ctx?.suspend().catch(() => {}); }
  tone(f0, f1, d, { type = 'triangle', v = 0.25, at = 0, pan = 0, to = this.out } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner?.();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(to); } else g.connect(to); o.start(t); o.stop(t + d + 0.03);
  }
  hiss(d, f, v = 0.2, { at = 0, pan = 0, q = 1 } = {}) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner?.();
    s.buffer = this.noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(b).connect(g); if (p) { p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out); s.start(t, Math.random()); s.stop(t + d + 0.02);
  }
  play(name, pan = 0, cat) {
    if (!this.ctx || this.muted) return; const now = this.ctx.currentTime; if (now - (this.last[name] || -1) < 0.06) return; this.last[name] = now; const o = { pan };
    switch (name) {
      case 'ui': this.tone(520, 700, 0.08, { v: 0.12 }); break;
      case 'place': this.tone(180, 90, 0.14, { v: 0.3 }); this.hiss(0.08, 900, 0.12); break;
      case 'no': this.tone(200, 150, 0.16, { type: 'square', v: 0.07 }); break;
      case 'swing': this.hiss(0.12, 1500, 0.13); break;
      case 'hit': this.tone(240, 90, 0.11, { ...o, v: 0.26 }); this.hiss(0.05, 2200, 0.1, o); break;
      case 'slash': this.hiss(0.1, 4200, 0.12, { ...o, q: 4 }); break;
      case 'bark': this.tone(560, 260, 0.13, { type: 'sawtooth', v: 0.22 }); this.tone(640, 300, 0.14, { type: 'sawtooth', v: 0.2, at: 0.13 }); break;
      case 'roll': this.tone(90, 160, 0.6, { v: 0.25 }); this.hiss(0.5, 300, 0.15); break;
      case 'bounce': this.tone(150, 80, 0.1, { ...o, v: 0.14 }); break;
      case 'shot': this.tone(140, 45, 0.25, { ...o, v: 0.4 }); this.hiss(0.15, 500, 0.22, o); break;
      case 'net': for (let i = 0; i < 4; i++) this.tone(300 + i * 160, 900 + i * 160, 0.12, { ...o, at: i * 0.04, v: 0.14 }); break;
      case 'rearm': case 'creak': this.tone(300, 420, 0.25, { ...o, type: 'sawtooth', v: 0.05 }); break;
      case 'helmet': this.tone(1250, 900, 0.16, { ...o, type: 'square', v: 0.05 }); this.tone(1730, 1500, 0.3, { ...o, v: 0.09 }); this.tone(980, 860, 0.22, { ...o, v: 0.08, at: 0.24 }); this.tone(980, 900, 0.14, { ...o, v: 0.05, at: 0.42 }); break;       // clang, then it bounces
      case 'dazed': for (let i = 0; i < 4; i++) this.tone(1500 + (i % 2) * 380, 1750 + (i % 2) * 380, 0.09, { ...o, type: 'sine', v: 0.1, at: i * 0.13 }); break;       // little birds
      case 'getup': this.tone(330, 560, 0.18, { ...o, type: 'sawtooth', v: 0.05 }); break;
      case 'firstlight': for (let i = 0; i < 7; i++) this.tone(2100 + (i * 373) % 500, 2600 + (i * 291) % 600, 0.07, { type: 'sine', v: 0.06, at: i * 0.19 + (i > 3 ? 0.35 : 0), pan: i % 2 ? 0.5 : -0.5 }); break;
      case 'sunrise': ['D4', 'Fs4', 'A4', 'D5'].forEach((n, i) => this.tone(N[n], N[n], 1.6 - i * 0.2, { at: i * 0.12, v: 0.17 })); this.tone(N.D3, N.D3, 2, { type: 'sine', v: 0.25 }); break;
      case 'fall': this.tone(700, 120, 0.4, { ...o, v: 0.16 }); break;
      case 'pop': this.tone(200, 700, 0.12, { ...o, v: 0.16 }); break;
      case 'spawn': case 'scram': { // each cat type has its own voice
        const f = cat === 'chonk' ? 170 : cat === 'zoomie' ? 900 : 480, up = name === 'scram' ? 1.7 : 1.25;
        this.tone(f, f * up, 0.12, { ...o, type: 'sawtooth', v: 0.06 }); this.tone(f * up, f * 0.7, 0.24, { ...o, type: 'sawtooth', v: 0.06, at: 0.11 }); break; }
      case 'warn': this.tone(880, 880, 0.07, { ...o, type: 'square', v: 0.06 }); break;
      case 'smash': case 'wallbreak': this.tone(90, 30, 0.45, { ...o, v: 0.45 }); this.hiss(0.35, 240, 0.35, o); break;
      case 'chew': this.hiss(0.06, 1100, 0.07, o); break;
      case 'ouch': this.tone(620, 380, 0.16, { v: 0.2 }); break;
      case 'curl': this.tone(500, 200, 0.5, { v: 0.16 }); break;
      case 'laugh': for (let i = 0; i < 5; i++) this.tone(620 - i * 20, 520 - i * 20, 0.09, { at: i * 0.11, v: 0.17 }); break;
      case 'grab': this.tone(400, 250, 0.12, { ...o, v: 0.14 }); break;
      case 'saved': this.tone(N.B4, N.B4, 0.09, { v: 0.14 }); this.tone(N.Fs5, N.Fs5, 0.16, { v: 0.14, at: 0.08 }); break;
      case 'stolen': this.tone(300, 140, 0.4, { ...o, type: 'square', v: 0.08 }); break;
      case 'tap': this.tone(1200, 1000, 0.05, { type: 'square', v: 0.13 }); break;
      case 'now': this.tone(N.D4, N.D4, 0.14, { type: 'square', v: 0.12 }); this.tone(N.G4, N.G4, 0.14, { type: 'square', v: 0.12, at: 0.13 }); this.tone(N.D5, N.D5, 0.45, { type: 'square', v: 0.12, at: 0.26 }); this.tone(50, 42, 1.2, { v: 0.5 }); break;
      case 'turn': case 'rewind': this.tone(60, 75, 1.5, { type: 'sawtooth', v: 0.16 }); for (let i = 0; i < 8; i++) this.hiss(0.05, 700, 0.18, { at: i * 0.17 }); break;
      case 'turned': this.tone(80, 40, 0.3, { v: 0.45 }); break;
      case 'call': this.tone(N.A4, N.A4, 0.12, { ...o, v: 0.2 }); this.tone(N.D5, N.D5, 0.25, { ...o, v: 0.2, at: 0.12 }); break;
      case 'haul': this.tone(N.D3, N.D3, 0.5, { type: 'sawtooth', v: 0.16 }); break;
      case 'won': ['D4', 'A4', 'B4', 'Fs4', 'G4', 'D5'].forEach((n, i) => this.tone(N[n], N[n], 0.5, { at: i * 0.17, v: 0.2 })); break;
      case 'lost': ['A4', 'Fs4', 'E4', 'D4'].forEach((n, i) => this.tone(N[n], N[n] * 0.98, 0.5, { at: i * 0.25, v: 0.17 })); break;
      case 'squad': this.tone(700, 1000, 0.07, { v: 0.16 }); this.tone(800, 1100, 0.07, { v: 0.16, at: 0.09 }); break;
    }
  }
  setMusic(m) { if (this.mode !== m) { this.mode = m; this.step = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.3; } }
  tick(tense = 0) {                    // small step sequencer
    if (!this.ctx || !this.mode || this.muted || this.ctx.state !== 'running') return;
    const night = this.mode === 'night', len = night ? 0.19 - tense * 0.03 : 0.34, song = night ? NIGHT : EVENING;
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime;
    while (this.next < this.ctx.currentTime + 0.12) {
      const at = Math.max(0, this.next - this.ctx.currentTime), n = song[this.step % 16], to = this.music;
      if (n) this.tone(N[n], N[n], night ? 0.22 : 0.7, { type: night ? 'square' : 'sine', v: night ? 0.09 : 0.24, at, to });
      if (night && this.step % 4 === 0) this.tone(95, 45, 0.14, { v: 0.4, at, to });
      if (!night && this.step % 8 === 0) this.tone(N.D3, N.D3, 1.8, { type: 'sine', v: 0.2, at, to });
      this.step++; this.next += len;
    }
  }
}
