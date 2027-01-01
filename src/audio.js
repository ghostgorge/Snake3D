// 声音全部实时合成。音乐是"长出来的"：点亮几个面，就叠几层声部。
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

export class Audio {
  constructor() { this.music = 0.55; this.sfx = 0.8; this.lit = 0; this.world = { bpm: 96, root: 60, mode: [0, 2, 4, 7, 9] }; this.on = false; this.step = 0; this.duck = 1; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A();
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 4; this.out.connect(c.destination);
    this.mBus = c.createGain(); this.sBus = c.createGain();
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000;
    this.mBus.connect(this.lp); this.lp.connect(this.out); this.sBus.connect(this.out);
    // 简单的回声空间
    const d = c.createDelay(1), f = c.createGain(), w = c.createGain(), t = c.createBiquadFilter(); d.delayTime.value = 0.29; f.gain.value = 0.32; w.gain.value = 0.22; t.type = 'lowpass'; t.frequency.value = 2400;
    this.echo = c.createGain(); this.echo.connect(d); d.connect(t); t.connect(f); f.connect(d); t.connect(w); w.connect(this.out);
    const n = c.createBuffer(1, c.sampleRate, c.sampleRate), a = n.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; this.noise = n;
    this.volume(); this.next = c.currentTime + 0.1; this.on = true;
    this.timer = setInterval(() => this._sched(), 60);
  }
  volume() { if (!this.ctx) return; const t = this.ctx.currentTime; this.mBus.gain.setTargetAtTime(this.music * 0.55 * this.duck, t, 0.1); this.sBus.gain.setTargetAtTime(this.sfx * 0.85, t, 0.02); }
  setWorld(w) { this.world = w; this.lit = 0; this._rain(!!w.storm); }
  /** 雨声：一段循环的低频噪声，换层时淡入淡出 */
  _rain(on) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (on && !this.rain) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = this.rain = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.35; g.gain.value = 0.0001; s.connect(f); f.connect(g); g.connect(this.sBus); s.start(); }
    this.rain?.gain.setTargetAtTime(on ? 0.1 : 0.0001, t, 0.5);
  }
  setDuck(k) { this.duck = k; this.volume(); if (this.lp) this.lp.frequency.setTargetAtTime(k < 0.6 ? 700 : 9000, this.ctx.currentTime, 0.12); }
  pause(p) { if (!this.ctx) return; p ? this.ctx.suspend() : this.ctx.resume(); this.next = this.ctx.currentTime + 0.1; }

  tone(m, t, dur, { type = 'sine', gain = 0.2, a = 0.004, bus = this.sBus, slide = 0, echo = 0, det = 0 } = {}) {
    if (m > 124) return;                      // 高到听不见的泛音不必合成
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(mtof(m), t); o.detune.value = det;
    if (slide) o.frequency.exponentialRampToValueAtTime(mtof(m + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus); if (echo) { const e = c.createGain(); e.gain.value = echo; g.connect(e); e.connect(this.echo); }
    o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(t, dur, { gain = 0.2, f0 = 4000, f1 = f0, q = 1, type = 'bandpass', bus = this.sBus } = {}) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b); b.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  mallet(m, t, g = 0.2, bus = this.sBus, echo = 0.35) { this.tone(m, t, 0.55, { gain: g, bus, echo }); this.tone(m + 12, t, 0.16, { gain: g * 0.4, bus }); this.tone(m + 28, t, 0.05, { gain: g * 0.22, bus, type: 'triangle' }); }
  note(i, oct = 0) { const s = this.world.mode, n = s.length; return this.world.root + s[((i % n) + n) % n] + 12 * (Math.floor(i / n) + oct); }

  // ---------------------------------------------------------------- 音乐
  _sched() { if (!this.on || this.ctx.state !== 'running') return; const sp = 60 / this.world.bpm / 4; if (this.next < this.ctx.currentTime - 0.3) this.next = this.ctx.currentTime + 0.05; while (this.next < this.ctx.currentTime + 0.2) { this._bar(this.step++, this.next + (this.step % 2 ? 0 : sp * 0.12), sp); this.next += sp; } }
  _bar(n, t, sp) {
    const s = n % 16, bar = Math.floor(n / 16) % 4, L = this.lit, B = this.mBus, ch = [0, 3, 1, 4][bar], h = (k) => { const x = Math.sin(k * 127.1 + this.world.root * 3.7) * 43758.5; return x - Math.floor(x); };
    // 底层：木琴动机，永远在
    const mel = [0, -1, 2, -1, 4, -1, 2, 1, -1, 3, -1, 2, -1, 1, -1, -1][s]; if (mel >= 0 && h(s + bar * 16) > 0.22) this.mallet(this.note(ch + mel, 1), t, 0.12, B, 0.4);
    if (L >= 1 && (s === 0 || s === 6 || s === 10)) this.tone(this.note(ch, -2), t, sp * 3.4, { type: 'triangle', gain: 0.34, bus: B });                                   // 1 贝斯
    if (L >= 2 && s % 2 === 0) this.hiss(t, s % 4 === 2 ? 0.07 : 0.03, { gain: s % 4 === 2 ? 0.1 : 0.05, f0: 8500, q: 0.8, bus: B });                                       // 2 沙锤
    if (L >= 3 && s % 4 !== 3) this.tone(this.note(ch + [0, 2, 4, 2][s % 4] + (s > 8 ? 1 : 0), 0), t, 0.2, { type: 'square', gain: 0.032, bus: B, echo: 0.3 });             // 3 拨弦
    if (L >= 4) { if (s % 8 === 0) this.tone(38, t, 0.22, { gain: 0.55, slide: -16, bus: B }); if (s % 8 === 4) { this.hiss(t, 0.13, { gain: 0.2, f0: 1800, q: 0.7, bus: B }); this.tone(62, t, 0.07, { gain: 0.1, type: 'triangle', bus: B }); } }   // 4 鼓
    if (L >= 5 && s === 0) for (const k of [0, 2, 4]) this.tone(this.note(ch + k, 0), t, sp * 16, { type: 'sawtooth', gain: 0.022, a: 0.35, bus: B, det: k * 4 - 4 });       // 5 铺底
    if (L >= 6 && s % 2 === 0) this.mallet(this.note(ch + s / 2, 2), t, 0.06, B, 0.5);                                                                                     // 6 满月
  }

  // ---------------------------------------------------------------- 音效
  play(k, v = 0) {
    if (!this.on || !this.sfx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime;
    switch (k) {
      case 'turn': this.hiss(t, 0.03, { gain: 0.05, f0: 2600, q: 2 }); break;
      case 'eat': { const i = Math.min(14, v); this.mallet(this.note(i, 1), t, 0.3); this.mallet(this.note(i + 2, 1), t + 0.055, 0.2); this.hiss(t, 0.06, { gain: 0.16, f0: 1500, f1: 500, q: 1.5 }); break; }
      case 'light': [0, 2, 4, 5, 7, 9].forEach((n, i) => this.mallet(this.note(n + v, 1), t + i * 0.055, 0.26)); this.tone(this.note(v, -1), t, 0.9, { type: 'triangle', gain: 0.3 }); this.hiss(t, 0.7, { gain: 0.1, f0: 900, f1: 9000, q: 0.6 }); break;
      case 'gold': [0, 4, 2, 5, 7].forEach((n, i) => this.tone(this.note(n, 2), t + i * 0.045, 0.4, { type: 'triangle', gain: 0.18, echo: 0.5 })); break;
      case 'rune': [0, 1, 2, 4].forEach((n, i) => this.tone(this.note(n, 1), t + i * 0.05, 0.25, { type: 'square', gain: 0.06, echo: 0.4 })); break;
      case 'dive': this.hiss(t, 0.55, { gain: 0.5, f0: 300, f1: 5200, q: 1.1 }); this.tone(76, t, 0.32, { gain: 0.25, slide: -34 }); this.tone(40, t + 0.26, 0.45, { gain: 0.28, slide: 26, echo: 0.5 }); break;
      case 'nodive': this.tone(50, t, 0.1, { type: 'square', gain: 0.06 }); this.tone(47, t + 0.08, 0.13, { type: 'square', gain: 0.06 }); break;
      case 'charge': this.tone(84, t, 0.3, { gain: 0.1, echo: 0.6 }); this.tone(91, t + 0.07, 0.35, { gain: 0.1, echo: 0.6 }); break;
      case 'close': this.hiss(t, 0.22, { gain: 0.3, f0: 900, f1: 5000, q: 2 }); break;
      case 'die': this.tone(52, t, 0.7, { type: 'sawtooth', gain: 0.16, slide: -24 }); this.hiss(t, 0.4, { gain: 0.5, f0: 900, f1: 90, q: 0.5, type: 'lowpass' }); [4, 2, 1, 0].forEach((n, i) => this.mallet(this.note(n, 0), t + 0.18 + i * 0.13, 0.2)); break;
      case 'pop': this.tone(70 + v, t, 0.07, { gain: 0.13, slide: 7 }); break;
      case 'fall': this.hiss(t, 0.16, { gain: 0.09, f0: 500, f1: 120, q: 0.8 }); break;
      case 'win': [0, 2, 4, 5, 7, 9, 10].forEach((n, i) => { this.mallet(this.note(n, 1), t + i * 0.09, 0.28); this.tone(this.note(n, 0), t + i * 0.09, 0.5, { type: 'triangle', gain: 0.12 }); }); break;
      case 'life': [0, 2, 4, 7].forEach((n, i) => this.mallet(this.note(n, 1), t + i * 0.09, 0.3)); break;
      case 'star': [0, 2, 4, 5, 7, 9, 11, 12].forEach((n, i) => this.tone(this.note(n, 1), t + i * 0.04, 0.3, { type: 'square', gain: 0.07, echo: 0.5 })); break;
      case 'hurt': this.tone(58, t, 0.35, { type: 'sawtooth', gain: 0.16, slide: -18 }); this.hiss(t, 0.25, { gain: 0.4, f0: 1400, f1: 200, q: 0.6, type: 'lowpass' }); this.tone(this.note(4, 1), t + 0.25, 0.4, { type: 'triangle', gain: 0.14, echo: 0.5 }); break;
      case 'smash': this.hiss(t, 0.2, { gain: 0.45, f0: 2200, f1: 260, q: 0.7 }); this.tone(44, t, 0.16, { gain: 0.4, slide: -14 }); this.mallet(this.note(5, 1), t + 0.04, 0.16); break;
      case 'spore': this.tone(50, t, 0.4, { type: 'sawtooth', gain: 0.1, slide: 7 }); this.tone(56, t + 0.05, 0.45, { type: 'sawtooth', gain: 0.08, slide: -9 }); break;
      case 'mark': this.tone(88, t, 0.07, { gain: 0.07, type: 'triangle' }); this.tone(88, t + 0.12, 0.07, { gain: 0.07, type: 'triangle' }); break;
      case 'bolt': this.hiss(t, 0.09, { gain: 0.6, f0: 7000, f1: 1500, q: 0.4 }); this.hiss(t + 0.03, 1.3, { gain: 0.6, f0: 420, f1: 50, q: 0.4, type: 'lowpass' }); this.tone(34, t, 0.5, { gain: 0.35, slide: -10 }); break;
      case 'tide': this.hiss(t, 1.8, { gain: 0.22, f0: 300, f1: 2400, q: 0.5 }); break;
      case 'twist': for (let i = 0; i < 5; i++) this.hiss(t + i * 0.085, 0.05, { gain: 0.3, f0: 1100 + i * 160, q: 3 }); this.tone(41, t + 0.42, 0.18, { gain: 0.4, slide: -8 }); break;
      case 'ui': this.mallet(this.note(2 + v, 1), t, 0.14); break;
    }
  }
}
