// 播放离线录好的音乐和音效。平台的音频节点只保证 gain.value 和基本播放，所以淡入淡出每帧自己算，暂停就是停掉、回来从原位接上。
// 接口和 src/audio.js 一样，游戏流程不用关心声音从哪来。
import { WORLDS } from '../src/worlds.js';
import MAP from './audio-map.js';

const dirOf = (id) => (id === WORLDS[0].id ? 'assets/music/' : 'detail/assets/music/');
export class Audio {
  constructor() { this.lit = 0; this.id = WORLDS[0].id; this.duck = 1; this.buf = new Map(); this.cur = null; this.held = false; this.fade = []; this.vol = 1; this.at0 = null; }
  start() {
    if (!this.ctx) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      try { this.ctx = new A(); } catch (e) { console.warn('[audio] 不可用', e); return; }
      this.m = this.ctx.createGain(); this.s = this.ctx.createGain(); this.m.connect(this.ctx.destination); this.s.connect(this.ctx.destination); this.s.gain.value = 1; this.m.gain.value = 1.5;
      this._want();
    }
    if (!this.held) this._wake();
  }
  /** 浏览器里要等第一次点按才放行；平台里没有这个接口也不影响 */
  _wake() { try { const p = this.ctx.resume?.(); p?.catch?.(() => { /* 等第一次点按 */ }); } catch { /* 没有就算了 */ } }
  /** 解码一次就缓存；换世界时丢掉旧世界的 */
  load(name) {
    let e = this.buf.get(name); if (e) return e.buf;
    const id = name.slice(0, name.lastIndexOf('-')); e = { buf: null }; this.buf.set(name, e);
    fetch(`${dirOf(id)}${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => new Promise((ok, no) => { const p = this.ctx.decodeAudioData(b, ok, no); p?.catch?.(() => {}); })).then((b) => {
      e.buf = b; e.at = 0;
      if (name.endsWith('sfx')) { try { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.25); let i = 0; while (i < n && Math.abs(d[i]) < 0.3) i++; if (i < n) e.at = i / b.sampleRate - MAP.mark; } catch { /* 读不到采样就按没有延迟算 */ } }
      this._music();
    }).catch((err) => { console.warn('[audio] 加载失败', name, err?.message || err); });
    return null;
  }
  _want() { if (!this.ctx) return; for (const k of [...this.buf.keys()]) if (!k.startsWith(this.id + '-')) this.buf.delete(k); this.load(`${this.id}-sfx`); this.load(`${this.id}-${Math.min(5, this.lit)}`); if (this.lit < 5) this.load(`${this.id}-${this.lit + 1}`); this._music(); }
  setWorld(w) { const id = WORLDS.some((x) => x.id === w.id) ? w.id : WORLDS[0].id; this.id = id; this._lit = 0; this._want(); }
  get lit() { return this._lit; }
  set lit(v) { this._lit = v; this._want?.(); }
  /** 换声部：新的一条从同一拍位置接上，和旧的交叉淡化 */
  _music() {
    if (!this.ctx || !this.m || this.held) return; const name = `${this.id}-${Math.min(5, this._lit)}`, e = this.buf.get(name); if (!e?.buf || this.cur?.name === name) return;
    const c = this.ctx, t = c.currentTime + 0.02, len = MAP.music[this.id], src = c.createBufferSource(), g = c.createGain(), old = this.cur, back = this.at0?.id === this.id ? this.at0.at % len : 0, at = old && old.id === this.id ? (t - old.t0) % len : back; this.at0 = null;
    src.buffer = e.buf; src.loop = true; src.loopStart = MAP.pad; src.loopEnd = MAP.pad + len; src.connect(g); g.connect(this.m);
    g.gain.value = 0; src.start(t, MAP.pad + at); if (old) this.fade.push(old);
    this.cur = { name, id: this.id, src, g, t0: t - at, v: 0 };
  }
  setDuck(k) { this.duck = k; }
  _stop(x) { try { x.src.stop(); x.src.disconnect(); x.g.disconnect(); } catch { /* 已停 */ } }
  /** 每帧：声部交叉淡化、整体音量渐变 */
  tick(dt) {
    if (!this.ctx || this.held) return; const c = this.cur; if (c && c.v < 1) { c.v = Math.min(1, c.v + dt * 4); c.g.gain.value = c.v; }
    if (this.fade.length) this.fade = this.fade.filter((x) => { x.v = Math.max(0, x.v - dt * 4); x.g.gain.value = x.v; if (x.v > 0) return true; this._stop(x); return false; });
    const d = this.duck - this.vol; if (Math.abs(d) > 0.004) { this.vol += d * (1 - Math.exp(-dt * 8)); this.m.gain.value = 1.5 * this.vol; }
  }
  pause(p) {
    if (this.held === p) return; this.held = p; if (!this.ctx) return;
    if (p) { for (const x of this.fade) this._stop(x); this.fade = []; if (this.cur) { this._stop(this.cur); this.at0 = { id: this.cur.id, at: Math.max(0, this.ctx.currentTime - this.cur.t0) }; this.cur = null; } }
    else { this._wake(); this._music(); }
  }
  play(k, v = 0) {
    if (!this.ctx || this.held) return; const e = this.buf.get(`${this.id}-sfx`); if (!e?.buf) return;
    if (k === 'eat') v = Math.min(14, v); else if (k === 'light') v = Math.min(5, v); else if (k === 'pop') v = Math.min(24, Math.round(v / 2) * 2); else v = 0;
    const c = MAP.sfx[`${k}${v}`]; if (!c) return; const s = this.ctx.createBufferSource(); s.buffer = e.buf; s.connect(this.s); s.start(this.ctx.currentTime, Math.max(0, c[0] + e.at), c[1]);
  }
}
