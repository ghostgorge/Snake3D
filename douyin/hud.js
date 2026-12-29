// 画在独立画布上的界面层，作为一张贴图叠在 3D 画面上面。按钮的绘制和命中用同一份矩形。
// 坐标系：宽固定 720，高按屏幕比例。
import * as THREE from 'three';

export const F = { disp: 'sans-serif', body: 'sans-serif', num: 'sans-serif' };
const DARK = '#17323a', PAPER = '#fffdf6', EDGE = '#c9d3cf', GOLD = '#ffd23f', GOLD2 = '#cf8f00';
export const ICON = {
  pause: (g) => { g.moveTo(8, 5); g.lineTo(8, 19); g.moveTo(16, 5); g.lineTo(16, 19); },
  daily: (g) => { g.rect(5, 7, 14, 12); g.moveTo(5, 11); g.lineTo(19, 11); g.moveTo(9, 4); g.lineTo(9, 8); g.moveTo(15, 4); g.lineTo(15, 8); },
  skins: (g) => { g.moveTo(5, 17); g.bezierCurveTo(5, 10, 10, 8, 12, 12); g.bezierCurveTo(14, 15, 19, 15, 19, 7); g.moveTo(20.6, 5.6); g.arc(19, 5.6, 1.6, 0, 7); },
  zen: (g) => { g.moveTo(12, 20); g.bezierCurveTo(7, 20, 4, 17, 4, 13); g.bezierCurveTo(7, 13, 9, 14, 12, 17); g.bezierCurveTo(15, 14, 17, 13, 20, 13); g.bezierCurveTo(20, 17, 17, 20, 12, 20); g.moveTo(12, 17); g.bezierCurveTo(9, 13, 9, 8, 12, 4); g.bezierCurveTo(15, 8, 15, 13, 12, 17); },
};

export class Hud {
  constructor(scene, renderer) {
    this.renderer = renderer; this.c = document.createElement('canvas'); this.g = this.c.getContext('2d'); this.hits = []; this.dirty = true; this.down = null; this.snap = null; this.where = 'feed'; this.t = 0; this.last = -1;
    this.mat = new THREE.ShaderMaterial({ name: 'hud', transparent: true, depthTest: false, depthWrite: false, toneMapped: false, premultipliedAlpha: true, uniforms: { map: { value: null } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'precision highp float; varying vec2 v; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, v); }' });
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); m.frustumCulled = false; this.scene.add(m);
    this.resize();
  }
  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), r = Math.min(2, Math.max(1, devicePixelRatio || 1)); this.w = w; this.h = h; this.S = w / 720; this.H = h / this.S; this.k = this.S * r;
    const cw = Math.round(w * r), ch = Math.round(h * r);
    if (this.c.width !== cw || this.c.height !== ch || !this.tex) {
      this.c.width = cw; this.c.height = ch; this.tex?.dispose();
      const t = this.tex = new THREE.CanvasTexture(this.c); t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.premultiplyAlpha = true; this.mat.uniforms.map.value = t;
    }
    this.layout();
  }
  /** 安全区换算到 720 坐标；拿不到快照时用官方给的对称保守留边 */
  layout() {
    const s = this.snap?.safeArea, S = this.S, d = this.where === 'detail', side = d ? 0.12 : 0.2;
    this.safe = s ? { l: Math.max(0, s.left / S), t: Math.max(0, s.top / S), r: Math.min(720, s.right / S), b: Math.min(this.H, s.bottom / S) } : { l: 720 * side, t: this.H * 0.15, r: 720 * (1 - side), b: this.H * (d ? 0.9 : 0.75) };
    if (d) this.safe.b = Math.min(this.safe.b, this.H - 84 / S);          // 平台的音乐键在右下角，但不在避让区里
    this.avoid = (this.snap?.avoidAreas || []).map((a) => ({ l: a.left / S, t: a.top / S, r: a.right / S, b: a.bottom / S })); this.dirty = true;
  }
  /** 这一段高度里，左右对称、不碰平台控件的最宽范围 */
  band(y0, y1, gap = 16) {
    let l = this.safe.l, r = this.safe.r;
    for (const a of this.avoid) { if (a.b + gap <= y0 || a.t - gap >= y1) continue; if (a.r + gap <= 360) l = Math.max(l, a.r + gap); else if (a.l - gap >= 360) r = Math.min(r, a.l - gap); }
    const half = Math.max(0, Math.min(360 - l, r - 360)); return { l: 360 - half, r: 360 + half, w: half * 2 };
  }
  begin() { const { g } = this; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.c.width, this.c.height); g.setTransform(this.k, 0, 0, this.k, 0, 0); g.globalAlpha = 1; this.hits = []; }
  end() { this.tex.needsUpdate = true; this.dirty = false; this.last = this.t; }
  hit(id, x, y, w, h, fn) { const mw = Math.max(88, w), mh = Math.max(88, h); this.hits.push({ id, x: x - (mw - w) / 2, y: y - (mh - h) / 2, w: mw, h: mh, fn }); }
  at(px, py) { const x = px / this.S, y = py / this.S; for (let i = this.hits.length - 1; i >= 0; i--) { const b = this.hits[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b; } return null; }

  rr(x, y, w, h, r) { const { g } = this; r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  box(x, y, w, h, r, color) { this.rr(x, y, w, h, r); this.g.fillStyle = color; this.g.fill(); }
  /** 文字：放不下就等比缩小；stroke 是描边粗细 */
  text(s, x, y, size, { font = F.body, color = DARK, align = 'center', max = 0, stroke = 0, line = DARK, alpha = 1 } = {}) {
    const { g } = this; g.save(); g.globalAlpha *= alpha; g.textAlign = align; g.textBaseline = 'middle'; g.font = `${Math.round(size)}px ${font}`;
    if (max) { const w = g.measureText(s).width + stroke; if (w > max) g.font = `${Math.floor(size * max / w)}px ${font}`; }
    if (stroke) { g.lineJoin = 'round'; g.miterLimit = 2; g.lineWidth = stroke; g.strokeStyle = line; g.strokeText(s, x, y); }
    g.fillStyle = color; g.fillText(s, x, y); g.restore();
  }
  measure(s, size, font = F.body) { this.g.font = `${Math.round(size)}px ${font}`; return this.g.measureText(s).width; }
  icon(k, x, y, size, color) { const { g } = this; g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = color; g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round'; g.beginPath(); ICON[k](g); g.stroke(); g.restore(); }
  /** 地砖按钮：有厚度，按下去会沉 */
  tile(id, x, y, w, h, fn, { gold = false, label = '', size = 34, icon = '', tag = '', font = F.body, on = true } = {}) {
    const press = this.down === id, d = gold ? 14 : 9, o = press ? d - 3 : 0; if (on) this.hit(id, x, y, w, h + d, fn);
    this.box(x, y + d, w, h, gold ? 34 : 26, gold ? GOLD2 : EDGE); this.box(x, y + o, w, h, gold ? 34 : 26, gold ? GOLD : PAPER);
    const cx = x + w / 2, cy = y + o + h / 2;
    if (icon) { this.icon(icon, cx, label ? cy - 22 : cy, 46, DARK); if (label) this.text(label, cx, cy + 26, size, { font, max: w - 16 }); } else this.text(label, cx, cy + 2, size, { font, max: w - 28 });
    if (tag) { const tw = Math.max(38, this.measure(tag, 24) + 22); this.box(x + w - tw + 10, y - 16 + o, tw, 38, 19, '#ef5a4e'); this.text(tag, x + w - tw / 2 + 10, y + 4 + o, 24, { color: '#fff' }); }
  }
  render() { const r = this.renderer, a = r.autoClear; r.autoClear = false; r.render(this.scene, this.cam); r.autoClear = a; }
}
export const C = { DARK, PAPER, EDGE, GOLD, GOLD2 };
