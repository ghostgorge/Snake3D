// 所有造型：果实、装饰、石头、道具、皮肤贴图。没有任何外部素材，全部由代码生成。
// 约定：道具类几何体的"上"是 +Z，方便直接套用 (U, V, 面法线) 的格子坐标系。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HUES, RUNES } from './worlds.js';

const C = (h) => new THREE.Color(h);

/** 给几何体刷上顶点色，并统一成可合并的格式 */
export function paint(geo, color, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3), c = C(color), t = new THREE.Color();
  for (let i = 0; i < n; i++) { t.copy(c); if (fn) fn(t, g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)); a.set([t.r, t.g, t.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
  return g.applyMatrix4(m);
};
const zUp = (g) => g.rotateX(Math.PI / 2);
const merge = (list) => mergeGeometries(list, false);
const lathe = (pts, seg = 18) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

const leaf = (len = 0.24, w = 0.1, color = 0x3f9e3a) => {
  const g = new THREE.SphereGeometry(1, 8, 6); g.scale(len / 2, 0.02, w / 2); g.translate(len / 2, 0, 0); return paint(g, color);
};
const stem = (h = 0.16, color = 0x6b4326) => paint(new THREE.CylinderGeometry(0.018, 0.028, h, 6), color);
const shade = (amt = 0.16) => (c, x, y) => c.offsetHSL(0, 0, Math.max(-amt, Math.min(amt, y * amt * 2)));

export function fruitGeo(f) {
  const col = HUES[f].fruit;
  let g;
  if (f === 0) {          // 苹果
    g = [paint(lathe([[0, -0.24], [0.1, -0.29], [0.21, -0.25], [0.3, -0.08], [0.31, 0.06], [0.25, 0.2], [0.13, 0.25], [0.04, 0.2], [0, 0.17]]), col, shade()),
      at(stem(), 0, 0.27, 0, 0, 0, -0.2), at(leaf(), 0.02, 0.3, 0, 0, 0.5, 0.4)];
  } else if (f === 1) {   // 青梨
    g = [paint(lathe([[0, -0.3], [0.14, -0.3], [0.27, -0.2], [0.29, -0.06], [0.22, 0.09], [0.14, 0.2], [0.11, 0.28], [0.05, 0.33], [0, 0.33]]), col, shade()),
      at(stem(), 0, 0.39, 0, 0, 0, 0.25), at(leaf(0.22), 0, 0.38, 0, 0, 2.4, 0.3)];
  } else if (f === 2) {   // 蓝莓
    g = [paint(new THREE.SphereGeometry(0.29, 18, 14), col, shade()), at(paint(new THREE.CylinderGeometry(0.1, 0.12, 0.06, 5), 0x1a3a8c), 0, 0.28, 0),
      ...[0, 1, 2, 3, 4].map((i) => at(paint(new THREE.ConeGeometry(0.045, 0.1, 4), 0x24489e), Math.cos(i * 1.257) * 0.11, 0.33, Math.sin(i * 1.257) * 0.11))];
  } else if (f === 3) {   // 橙子
    g = [paint(new THREE.SphereGeometry(0.3, 18, 14), col, shade()), at(paint(new THREE.SphereGeometry(0.045, 6, 5), 0x4e7d2a), 0, 0.29, 0), at(leaf(0.28, 0.14, 0x3c9440), 0, 0.31, 0, 0, 0.8, 0.25), at(leaf(0.2, 0.1, 0x57b04c), 0, 0.31, 0, 0, 3.4, 0.35)];
  } else if (f === 4) {   // 柠檬
    g = [at(paint(lathe([[0, -0.36], [0.05, -0.33], [0.09, -0.28], [0.2, -0.18], [0.255, 0], [0.2, 0.18], [0.09, 0.28], [0.05, 0.33], [0, 0.36]]), col, shade(0.1)), 0, 0, 0, 0, 0, 1.15), at(leaf(0.24), 0.28, 0.17, 0, 0, 0.5, 0.7)];
  } else {                // 葡萄
    const p = [[0, -0.22, 0, 0.13], [-0.11, -0.07, 0.08, 0.14], [0.12, -0.07, 0.06, 0.14], [0, -0.07, -0.13, 0.14], [-0.17, 0.1, 0, 0.14], [0.16, 0.1, -0.04, 0.14], [0.02, 0.1, 0.16, 0.14], [0, 0.1, -0.14, 0.14], [0, 0.14, 0, 0.14]];
    g = [...p.map(([x, y, z, r], i) => at(paint(new THREE.SphereGeometry(r, 12, 9), col, (c) => c.offsetHSL(0, 0, (i % 3) * 0.04 - 0.03)), x, y, z)), at(stem(0.18), 0, 0.31, 0), at(leaf(0.28, 0.2), 0, 0.3, 0, 0, 0.6, 0.3)];
  }
  return zUp(merge(g));
}

export function goldGeo() {
  return zUp(merge([paint(lathe([[0, -0.28], [0.12, -0.33], [0.25, -0.28], [0.34, -0.1], [0.35, 0.07], [0.29, 0.22], [0.15, 0.28], [0.05, 0.22], [0, 0.19]], 22), 0xffc21a), at(stem(0.2, 0xb87a10), 0, 0.32, 0, 0, 0, -0.2), at(leaf(0.3, 0.14, 0xffe27a), 0.02, 0.36, 0, 0, 0.5, 0.4)]));
}

export function decorGeo(kind) {
  if (kind === 'flower') return zUp(merge([
    at(paint(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 5), 0x3f8f45), 0, 0.08, 0),
    ...[0, 1, 2, 3, 4].map((i) => at(paint(new THREE.SphereGeometry(0.062, 7, 5), 0xffffff), Math.cos(i * 1.257) * 0.075, 0.17, Math.sin(i * 1.257) * 0.075, 0, 0, 0, [1, 0.45, 1])),
    at(paint(new THREE.SphereGeometry(0.045, 7, 5), 0xffcf3a), 0, 0.185, 0)]));
  if (kind === 'tuft') return zUp(merge([-0.5, -0.1, 0.35, 0.7].map((r, i) => at(paint(new THREE.ConeGeometry(0.03, 0.24 + i % 2 * 0.08, 4), 0xffffff, (c, x, y) => c.multiplyScalar(0.7 + y * 1.4)), r * 0.09, 0.1, (i % 2 - 0.5) * 0.08, (i % 2 - 0.5) * 0.5, 0, -r * 0.7))));
  if (kind === 'shard') return zUp(merge([[0, 0, 0.3, 0], [0.08, 0.03, 0.18, -0.45], [-0.07, -0.05, 0.2, 0.5]].map(([x, z, h, r]) => at(paint(new THREE.CylinderGeometry(0, 0.05, h, 5), 0xffffff, (c, px, y) => c.multiplyScalar(0.8 + y)), x, h * 0.42, z, 0, 0, r))));
  if (kind === 'lantern') return zUp(merge([
    at(paint(new THREE.SphereGeometry(0.085, 9, 7), 0xffffff), 0, 0.15, 0, 0, 0, 0, [1, 0.85, 1]),
    at(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8), 0xffd76a), 0, 0.225, 0), at(paint(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 8), 0xffd76a), 0, 0.075, 0),
    at(paint(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 4), 0xffd76a), 0, 0.03, 0)]));
  if (kind === 'reed') return zUp(merge([[-0.05, 0.3, -0.16], [0.03, 0.38, 0.06], [0.09, 0.24, 0.34]].map(([x, h, r]) => at(paint(new THREE.CapsuleGeometry(0.022, h, 2, 6), 0xffffff, (c, px, y) => c.multiplyScalar(0.72 + (y + h / 2) * 0.9)), x, h / 2, (x * 7 % 1) * 0.06, 0, 0, -r))));
  // star
  return zUp(merge([at(paint(new THREE.OctahedronGeometry(0.09), 0xffffff), 0, 0.17, 0, 0, 0, 0, [0.7, 1.5, 0.7]), at(paint(new THREE.OctahedronGeometry(0.045), 0xffffff), 0.1, 0.08, 0.05)]));
}

export function rockGeo() {
  const j = (g, s) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * Math.sin(p.getX(i) * 91 + p.getY(i) * 57 + p.getZ(i) * 33 + s); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); return g; };
  const lit = (c, x, y) => c.multiplyScalar(0.72 + Math.max(0, y + 0.3) * 0.5);
  return zUp(merge([
    at(paint(j(new THREE.IcosahedronGeometry(0.42, 0), 1), 0xffffff, lit), 0, 0.26, 0, 0, 0.4, 0, [1, 1.05, 1]),
    at(paint(j(new THREE.IcosahedronGeometry(0.22, 0), 4), 0xffffff, lit), 0.24, 0.12, 0.2), at(paint(j(new THREE.IcosahedronGeometry(0.17, 0), 7), 0xffffff, lit), -0.28, 0.1, 0.18)]));
}

/** 甲虫：敌人一律是"深色 + 玫红"，和影蛇同一套语言，绝不会和果实混。头朝 -Y */
export function bugGeo() {
  const B = 0x2a2140, R = 0xff4d6d, S = (a = 14, b = 10) => new THREE.SphereGeometry(1, a, b);
  const shell = paint(S(18, 12), B, (c, x, y) => c.offsetHSL(0, 0, Math.max(0, y) * 0.1));
  return zUp(merge([at(shell, 0, 0.2, -0.05, 0, 0, 0, [0.35, 0.27, 0.38]), at(paint(S(), 0x191428), 0, 0.17, 0.3, 0, 0, 0, [0.22, 0.17, 0.17]),
    at(paint(S(10, 14), R), 0, 0.225, -0.05, 0, 0, 0, [0.025, 0.255, 0.37]),
    ...[1, -1].flatMap((s) => [
      ...[[0.17, 0.07, 0.085], [0.2, -0.17, 0.07]].map(([x, z, k]) => at(paint(S(12, 8), R), s * x, 0.2 + 0.27 * Math.sqrt(1 - (x / 0.35) ** 2 - ((z + 0.05) / 0.38) ** 2), z, 0, 0, s * -0.55, [k, 0.02, k])),
      at(paint(S(10, 8), 0xffffff), s * 0.11, 0.26, 0.38, 0, 0, 0, 0.085), at(paint(S(8, 6), 0x14101f), s * 0.095, 0.265, 0.45, 0, 0, 0, 0.042),
      at(paint(new THREE.BoxGeometry(0.17, 0.035, 0.05), 0x191428), s * 0.11, 0.345, 0.41, 0, 0, s * 0.5),      // 凶巴巴的眉毛
      at(paint(new THREE.CapsuleGeometry(0.018, 0.16, 2, 5), R), s * 0.1, 0.38, 0.46, 0.7, 0, s * -0.35),
      ...[-0.24, -0.02, 0.18].map((z, i) => at(paint(new THREE.CapsuleGeometry(0.03, 0.2, 2, 5), 0x191428), s * 0.36, 0.09, z, (i - 1) * -0.3, 0, s * 1.05))])]));
}
/** 毒菇：矮胖的紫伞，荧光绿斑点 */
export function sporeGeo() {
  const cap = paint(lathe([[0, 0.13], [0.3, 0.1], [0.37, 0.13], [0.36, 0.21], [0.27, 0.34], [0.13, 0.42], [0, 0.44]], 20), 0x6d28b8, (c, x, y) => c.offsetHSL(0, 0, (y - 0.25) * 0.4));
  const spot = (a, e, k) => at(paint(new THREE.SphereGeometry(1, 9, 7), 0xc6ff4a), Math.cos(a) * Math.cos(e) * 0.335, 0.14 + Math.sin(e) * 0.3, Math.sin(a) * Math.cos(e) * 0.335, 0, 0, 0, k);
  return zUp(merge([at(paint(lathe([[0, 0], [0.15, 0.01], [0.13, 0.08], [0.12, 0.16], [0, 0.17]], 12), 0xf3e6ff)), cap, spot(0.3, 0.5, 0.075), spot(1.9, 0.75, 0.085), spot(3.2, 0.4, 0.07), spot(4.5, 0.7, 0.08), spot(5.5, 0.35, 0.06), spot(0, 1.5, 0.08)]));
}
/** 一道折来折去的闪电，从原点往 +Z 伸出去 */
export function boltGeo(rand = Math.random) {
  const pts = []; for (let i = 0; i <= 9; i++) pts.push(new THREE.Vector3(i ? (rand() - 0.5) * 1.1 * Math.min(1, i / 3) : 0, i ? (rand() - 0.5) * 1.1 * Math.min(1, i / 3) : 0, i * 1.5));
  const path = new THREE.CurvePath(); for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
  return new THREE.TubeGeometry(path, 36, 0.085, 5);
}

// ------------------------------------------------------------------ 贴图
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const tex = (c, repeat) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/** 道具图标，画在 100×100 的坐标系里。UI 的状态胶囊也用同一套。 */
export const ICONS = {
  heart(g) { g.beginPath(); g.moveTo(50, 80); g.bezierCurveTo(8, 50, 18, 18, 38, 20); g.bezierCurveTo(46, 21, 50, 29, 50, 33); g.bezierCurveTo(50, 29, 54, 21, 62, 20); g.bezierCurveTo(82, 18, 92, 50, 50, 80); g.fill(); },
  star(g) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 15 : 33; g.lineTo(50 + Math.cos(a) * k, 52 + Math.sin(a) * k); } g.closePath(); g.fill(); g.lineWidth = 6; g.stroke(); },
  air(g) { g.lineWidth = 8; for (const [x, y, k] of [[42, 58, 22], [70, 32, 11], [74, 66, 6]]) { g.beginPath(); g.arc(x, y, k, 0, 7); g.stroke(); } },
  trim(g) { g.beginPath(); g.moveTo(18, 66); g.bezierCurveTo(34, 24, 46, 84, 60, 50); g.stroke(); g.beginPath(); g.moveTo(66, 24); g.lineTo(66, 76); g.setLineDash([9, 9]); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(82, 42, 5, 0, 7); g.fill(); },
  ghost(g) { g.beginPath(); g.arc(50, 45, 27, Math.PI, 0); g.lineTo(77, 78); g.lineTo(64, 68); g.lineTo(50, 79); g.lineTo(36, 68); g.lineTo(23, 78); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(41, 46, 5.5, 0, 7); g.arc(60, 46, 5.5, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; },
  slow(g) { g.beginPath(); g.moveTo(28, 22); g.lineTo(72, 22); g.lineTo(54, 50); g.lineTo(72, 78); g.lineTo(28, 78); g.lineTo(46, 50); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(37, 74); g.lineTo(63, 74); g.lineTo(50, 58); g.fill(); },
  magnet(g) { g.beginPath(); g.moveTo(29, 24); g.lineTo(29, 50); g.arc(50, 50, 21, Math.PI, 0, true); g.lineTo(71, 24); g.lineWidth = 15; g.stroke(); g.globalCompositeOperation = 'destination-out'; g.fillRect(18, 34, 64, 4); g.globalCompositeOperation = 'source-over'; },
  double(g) { g.font = '900 50px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('×2', 50, 53); },
};
export function drawIcon(g, key, size, color) {
  g.save(); g.scale(size / 100, size / 100); g.fillStyle = g.strokeStyle = color; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; ICONS[key](g); g.restore();
}
export function runeTexture(key) {
  const col = '#' + RUNES[key].color.toString(16).padStart(6, '0');
  const icon = canvas(256, 256, (g) => drawIcon(g, key, 256, '#1d2b33'));
  return tex(canvas(256, 256, (g) => { g.fillStyle = col; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#ffffffcc'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke(); g.drawImage(icon, 32, 32, 192, 192); }));
}

export function beamTexture() {
  return tex(canvas(8, 128, (g) => { const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = l; g.fillRect(0, 0, 8, 128); }));
}

/** 传送带：两道朝 +Y 的人字箭头，纵向可以无缝循环滚动 */
export function beltTexture() {
  return tex(canvas(128, 128, (g) => {
    g.fillStyle = '#2d4a55'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1e343d'; g.fillRect(0, 0, 12, 128); g.fillRect(116, 0, 12, 128);
    g.strokeStyle = '#ffd23f'; g.lineWidth = 17; g.lineCap = g.lineJoin = 'round'; for (const y of [-32, 32, 96, 160]) { g.beginPath(); g.moveTo(34, y + 15); g.lineTo(64, y - 13); g.lineTo(94, y + 15); g.stroke(); }
  }), true);
}

/** 冰面：一块带斜向反光和裂纹的玻璃，和任何一种点亮色都不会混 */
export function iceTexture() {
  return tex(canvas(128, 128, (g) => {
    g.fillStyle = '#b9ecff'; g.fillRect(0, 0, 128, 128); g.lineCap = 'round'; g.strokeStyle = '#ffffff';
    g.lineWidth = 15; g.beginPath(); g.moveTo(26, 84); g.lineTo(84, 26); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(48, 98); g.lineTo(98, 48); g.stroke();
    g.strokeStyle = '#4fb3e2'; g.lineWidth = 7; g.strokeRect(4, 4, 120, 120); g.lineWidth = 2.5; g.beginPath(); g.moveTo(94, 120); g.lineTo(86, 98); g.lineTo(104, 84); g.moveTo(86, 98); g.lineTo(70, 104); g.stroke();
  }));
}

// ------------------------------------------------------------------ 皮肤
// 贴图横向是身体前后（4 格一循环），纵向绕身一周，中线是背脊。
const W = 512, H = 256;
const fill = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
const belly = (g, c, k = 0.2) => { g.fillStyle = c; g.fillRect(0, 0, W, H * k); g.fillRect(0, H * (1 - k), W, H * k); };
const dot = (g, x, y, rx, ry = rx) => { for (const o of [-W, 0, W]) { g.beginPath(); g.ellipse(x + o, y, rx, ry, 0, 0, 7); g.fill(); } };

export const SKINS = [
  { id: 'sprout', zh: '芽芽', en: 'Sprout', head: 0x2fae60, line: 0x0c4a33, hat: 'leaf', need: null,
    draw(g) { fill(g, '#2fae60'); belly(g, '#d8f5a8'); g.fillStyle = '#8fe388'; for (let i = 0; i < 8; i++) dot(g, i * 64 + 32, H / 2, 19, 25); g.fillStyle = '#1f8f4f'; for (let i = 0; i < 8; i++) { dot(g, i * 64, H * 0.36, 8, 11); dot(g, i * 64, H * 0.64, 8, 11); } } },
  { id: 'koi', zh: '锦鲤', en: 'Koi', head: 0xfff6ea, line: 0x6b2413, hat: 'koi', need: { stat: 'gold', n: 10, zh: '累计吃到 10 颗金苹果', en: 'Eat 10 golden apples' },
    draw(g) { fill(g, '#fff6ea'); g.fillStyle = '#f2552c'; dot(g, 70, 118, 62, 58); dot(g, 120, 160, 40, 40); dot(g, 330, 132, 74, 66); dot(g, 400, 96, 34, 32); g.fillStyle = '#272230'; dot(g, 205, 110, 24, 18); dot(g, 222, 150, 14, 20); dot(g, 470, 150, 20, 26); } },
  { id: 'bee', zh: '蜜蜜', en: 'Bumble', head: 0xffc928, line: 0x33210a, hat: 'bee', need: { stat: 'eat', n: 150, zh: '累计吃到 150 颗果实', en: 'Eat 150 fruits' },
    draw(g) { fill(g, '#ffc928'); g.fillStyle = '#33260f'; for (let i = 0; i < 4; i++) g.fillRect(i * 128 + 64, 0, 56, H); } },
  { id: 'porcelain', zh: '青花', en: 'Porcelain', head: 0xfafcff, line: 0x1c3f9c, hat: 'swirl', need: { stat: 'faces', n: 60, zh: '累计点亮 60 个面', en: 'Light 60 faces' },
    draw(g) {
      fill(g, '#fafcff'); g.strokeStyle = g.fillStyle = '#2350b8'; g.lineWidth = 7; g.lineCap = 'round';
      g.fillRect(0, H * 0.2, W, 7); g.fillRect(0, H * 0.8 - 7, W, 7); g.lineWidth = 3; g.strokeRect(-5, H * 0.24, W + 10, H * 0.52);
      for (let i = 0; i < 4; i++) { const x = i * 128 + 64; g.lineWidth = 6; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.047) * 21, H / 2 + Math.sin(k * 1.047) * 25, 13, 9, k * 1.047, 0, 7); g.stroke(); } dot(g, x, H / 2, 8, 9); g.lineWidth = 5; g.beginPath(); g.arc(x + 64, H * 0.42, 13, 0.4, 5); g.stroke(); g.beginPath(); g.arc(x + 64, H * 0.58, 13, 3.5, 8.2); g.stroke(); }
      for (let i = 0; i < 16; i++) { dot(g, i * 32 + 16, H * 0.1, 6); dot(g, i * 32 + 16, H * 0.9, 6); }
    } },
  { id: 'melon', zh: '瓜瓜', en: 'Melon', head: 0x5ec45a, line: 0x0b3a20, hat: 'curl', need: { stat: 'len', n: 60, zh: '单局长度达到 60', en: 'Reach length 60 in one run' },
    draw(g) { fill(g, '#6fce62'); g.fillStyle = '#17713a'; for (let i = 0; i < 8; i++) { g.beginPath(); const x = i * 64 + 18; g.moveTo(x, 0); for (let y = 0; y <= H; y += 16) g.lineTo(x + (y / 16 % 2 ? 13 : 0), y); for (let y = H; y >= 0; y -= 16) g.lineTo(x + 26 + (y / 16 % 2 ? 13 : 0), y); g.fill(); } } },
  { id: 'magma', zh: '熔岩', en: 'Magma', head: 0x33262b, line: 0xff7a26, hat: 'horn', glow: true, need: { stat: 'world', n: 6, zh: '抵达第六层「熔炉」', en: 'Reach floor 6' },
    draw(g) { fill(g, '#33262b'); g.strokeStyle = '#ff8a2a'; g.lineWidth = 9; g.lineJoin = 'round'; for (let i = 0; i < 6; i++) { const x = i * 85; for (const o of [0, W, -W]) { g.beginPath(); g.moveTo(x + o, 0); g.lineTo(x + o + 30, 50); g.lineTo(x + o + 4, 96); g.lineTo(x + o + 40, 140); g.lineTo(x + o + 14, 196); g.lineTo(x + o + 36, 256); g.moveTo(x + o + 40, 140); g.lineTo(x + o + 85 + 4, 96); g.stroke(); } } } },
  { id: 'cube', zh: '魔方', en: 'Hexahue', head: 0x23272e, line: 0x111317, hat: 'cube', need: { stat: 'cubes', n: 6, zh: '累计点亮 6 个完整立方体', en: 'Complete 6 cubes' },
    draw(g) { fill(g, '#23272e'); const cs = HUES.map((h) => h.css); for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) { g.fillStyle = cs[(i * 5 + j * 2 + (i * j) % 3) % 6]; g.beginPath(); g.roundRect(i * 42.67 + 3, j * 42.67 + 3, 36.6, 36.6, 8); g.fill(); } } },
  { id: 'white', zh: '白娘子', en: 'Lady White', head: 0xfffafa, line: 0x7c2f49, hat: 'pin', need: { stat: 'daily', n: 7, zh: '完成 7 次今日立方', en: 'Clear 7 daily cubes' },
    draw(g) { fill(g, '#fffafa'); belly(g, '#ffdbe4', 0.24); g.strokeStyle = '#efb3c4'; g.lineWidth = 4; for (let i = 0; i < 16; i++) for (let j = 0; j < 5; j++) { g.beginPath(); g.arc(i * 32 + (j % 2) * 16, 76 + j * 26, 16, -1.2, 1.2); g.stroke(); } } },
];
export const skinTexture = (s) => tex(canvas(W, H, (g) => s.draw(g)), true);

/** 头饰。局部坐标：+Y 朝上，+Z 朝前。这是皮肤的"记忆点"，剪影要一眼能认。 */
export function hatGeo(kind) {
  const S = (r, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b);
  switch (kind) {
    case 'leaf': return merge([at(paint(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 6), 0x3f9a3f), 0, 0.42, -0.06, -0.15),
      at(paint(S(1), 0x9be25a), 0.17, 0.55, -0.08, 0, 0.35, 0.35, [0.19, 0.035, 0.11]), at(paint(S(1), 0x7fd14b), -0.17, 0.55, -0.08, 0, -0.35, -0.35, [0.19, 0.035, 0.11])]);
    case 'koi': return merge([1, -1].flatMap((s) => [at(paint(S(1), 0xf2552c), s * 0.47, 0.02, -0.12, 0.2, s * 0.6, s * -0.25, [0.2, 0.03, 0.13]), at(paint(new THREE.CylinderGeometry(0.012, 0.02, 0.3, 5), 0xf2552c), s * 0.25, -0.05, 0.52, 1.2, 0, s * -0.7)]).concat(at(paint(S(1), 0xf2552c), 0, 0.33, -0.05, 0, 0, 0, [0.2, 0.1, 0.24])));
    case 'bee': return merge([1, -1].flatMap((s) => [at(paint(new THREE.CylinderGeometry(0.016, 0.02, 0.26, 5), 0x33210a), s * 0.12, 0.48, 0.08, 0.4, 0, s * -0.4), at(paint(S(0.055), 0x33210a), s * 0.17, 0.6, 0.13), at(paint(S(1), 0xe8f6ff), s * 0.36, 0.36, -0.36, 0.2, s * 0.5, s * 0.5, [0.24, 0.025, 0.14])]));
    case 'swirl': return merge([at(paint(new THREE.TorusGeometry(0.13, 0.035, 6, 18), 0x2350b8), 0, 0.37, -0.06, Math.PI / 2), at(paint(S(0.05), 0x2350b8), 0, 0.4, -0.06)]);
    case 'curl': { const c = new THREE.CatmullRomCurve3([[0, 0.34, -0.08], [0.02, 0.48, -0.1], [0.12, 0.56, -0.06], [0.16, 0.48, 0.02], [0.08, 0.46, 0]].map((p) => new THREE.Vector3(...p))); return merge([paint(new THREE.TubeGeometry(c, 16, 0.026, 6), 0x2c7a34), at(paint(S(1), 0x57b04c), -0.12, 0.42, -0.1, 0, 0.3, -0.2, [0.13, 0.025, 0.09])]); }
    case 'horn': return merge([1, -1].map((s) => at(paint(new THREE.ConeGeometry(0.07, 0.32, 7), 0xff8a2a, (c, x, y) => c.lerp(C(0x5a1d0d), Math.max(0, 0.5 - y * 2.4))), s * 0.23, 0.45, -0.12, -0.5, 0, s * -0.35)));
    case 'cube': { const g = []; for (let i = 0; i < 8; i++) g.push(at(paint(new THREE.BoxGeometry(0.115, 0.115, 0.115), HUES[(i * 5) % 6].lit), ((i & 1) - 0.5) * 0.13, 0.5 + ((i >> 1 & 1) - 0.5) * 0.13, -0.06 + ((i >> 2) - 0.5) * 0.13)); return merge(g).rotateY(0.5); }
    case 'pin': return merge([at(paint(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), 0xe8b23a), 0, 0.42, -0.12, 0, 0, 1.45), at(paint(S(0.075), 0xd8274a), 0.33, 0.46, -0.12), at(paint(S(0.045), 0xd8274a), -0.31, 0.39, -0.12), at(paint(S(1), 0x2a1a20), 0, 0.33, -0.18, 0, 0, 0, [0.22, 0.13, 0.2])]);
  }
  return null;
}
