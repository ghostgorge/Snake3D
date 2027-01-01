// 蛇的外形：一根每帧重建的软管 + 一个有表情的头。
// 逻辑按格子走，画面沿曲线走：每格是一段贝塞尔，翻棱边时是一段绕着棱的圆弧，切线处处连续。
import * as THREE from 'three';
import { AX, opp } from './topo.js';
import { skinTexture, hatGeo } from './art.js';

const RING = 12, K = 8, H = 0.33, R = 0.33;      // 每圈顶点、每格分段、离地高度、身体半径
const EDGE = 3;                                  // 跨棱边的格子里，前 3 段给圆弧
const v3 = () => new THREE.Vector3();

const pushOut = (mat, d) => {
  mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${d.toFixed(3)};`); };
  return mat;
};

/** 一格之内的中心线：K+1 个采样点的位置和"上"方向。算一次就缓存在格子记录上。 */
/** 多面体上的一格：三点贝塞尔，棱上的法线由两侧取平均，翻棱自然圆滑 */
function bend(q, e) {
  const key = `${e.din}|${e.dout}|${e.warpIn ? 1 : 0}${e.warpOut ? 1 : 0}`; if (e.key === key) return e.pts; e.key = key;
  const pts = e.pts || (e.pts = new Float32Array((K + 1) * 6)), back = opp(e.din), n = q.normal(e.cell), P = e.cell * 3, A = q.mid(e.cell, back), D = q.mid(e.cell, e.dout), a = q.rise(e.cell, back), d = q.rise(e.cell, e.dout), io = q.vec(e.cell, e.dout), ii = q.vec(e.cell, e.din);
  for (let k = 0; k <= K; k++) { const t = k / K, s = 1 - t; for (let x = 0; x < 3; x++) {
    const c = q.pos[P + x], from = e.warpIn ? c - n[x] * 0.9 : A[x] + a.u[x] * H * a.k, to = e.warpOut ? c - n[x] * 0.9 : D[x] + d.u[x] * H * d.k;
    pts[k * 6 + x] = s * s * from + 2 * s * t * (c + n[x] * H) + t * t * to;
    pts[k * 6 + 3 + x] = e.warpIn ? -io[x] * s + n[x] * t : e.warpOut ? n[x] * s + ii[x] * t : s * s * a.u[x] + 2 * s * t * n[x] + t * t * d.u[x];
  } }
  return pts;
}
function curve(cube, e, prev) {
  if (!cube.slab) return bend(cube, e);
  const f = cube.face[e.cell], pf = prev && !e.warpIn ? cube.face[prev.cell] : f;
  const key = `${e.dout}|${pf}|${e.warpIn ? 1 : 0}${e.warpOut ? 1 : 0}`;
  if (e.key === key) return e.pts;
  e.key = key;
  const pts = e.pts || (e.pts = new Float32Array((K + 1) * 6));
  const n = AX[f], i = AX[e.din], o = AX[e.dout], np = AX[pf], p = cube.pos, c = e.cell * 3;
  const arc = pf !== f, a = arc ? EDGE : 0;
  for (let k = 0; k <= K; k++) for (let x = 0; x < 3; x++) {
    const P = p[c + x];
    let q, u;
    if (k < a) {
      const th = (k / a) * Math.PI / 2;
      u = np[x] * Math.cos(th) + n[x] * Math.sin(th);
      q = P - i[x] * 0.5 + u * H;
    } else {
      const t = (k - a) / (K - a), s = 1 - t;
      const A = e.warpIn ? P - n[x] * 0.9 : P - i[x] * 0.5 + n[x] * H;
      const D = e.warpOut ? P - n[x] * 0.9 : P + o[x] * 0.5 + n[x] * H;
      q = s * s * A + 2 * s * t * (P + n[x] * H) + t * t * D;
      u = n[x];
      if (e.warpIn) u = -o[x] * s + n[x] * t;
      if (e.warpOut) u = n[x] * s + i[x] * t;
    }
    pts[k * 6 + x] = q; pts[k * 6 + 3 + x] = u;
  }
  return pts;
}

export class SnakeMesh {
  constructor(skin, max = 190) {
    this.group = new THREE.Group();
    this.max = max * K + 8;
    const g = this.geo = new THREE.BufferGeometry(), nv = this.max * (RING + 1);
    this.P = new Float32Array(nv * 3); this.N = new Float32Array(nv * 3); this.UV = new Float32Array(nv * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.UV, 2).setUsage(THREE.DynamicDrawUsage));
    const ix = new Uint32Array((this.max - 1) * RING * 6);
    for (let r = 0, k = 0; r < this.max - 1; r++) for (let j = 0; j < RING; j++) {
      const a = r * (RING + 1) + j, b = a + RING + 1;
      ix.set([a, b, a + 1, b, b + 1, a + 1], k); k += 6;
    }
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
    this.line = pushOut(new THREE.MeshBasicMaterial({ side: THREE.BackSide }), 0.045);
    this.tube = new THREE.Mesh(g, this.mat); this.tube.castShadow = this.tube.receiveShadow = true;
    this.rim = new THREE.Mesh(g, this.line);
    this.tube.frustumCulled = this.rim.frustumCulled = false;
    this.group.add(this.tube, this.rim);
    this._head();
    this.setSkin(skin);
    this.bulges = [];
    this.kick = v3(); this.pos = v3(); this.nrm = v3(); this.fwd = v3();
    this.mouth = 0; this.blink = 2; this.time = 0; this.alpha = 1;
  }

  _head() {
    const h = this.head = new THREE.Group(), std = (c, r = 0.42) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const skull = new THREE.SphereGeometry(0.44, 24, 18); skull.scale(1, 0.84, 1.12);
    this.headMat = std(0xffffff);
    const ball = new THREE.Mesh(skull, this.headMat); ball.castShadow = true;
    const rim = new THREE.Mesh(skull, this.line);
    this.gape = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 10), new THREE.MeshBasicMaterial({ color: 0x7d1626 })); this.gape.position.set(0, 0.02, 0.33);
    const eye = new THREE.SphereGeometry(0.15, 16, 12), pup = new THREE.SphereGeometry(0.093, 12, 10), gl = new THREE.SphereGeometry(0.034, 8, 6);
    const white = std(0xffffff, 0.2), black = std(0x14181c, 0.15), shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.eyes = [1, -1].map((s) => {
      const e = new THREE.Group(); e.position.set(s * 0.225, 0.235, 0.2);
      const p = new THREE.Mesh(pup, black), g = new THREE.Mesh(gl, shine), r = new THREE.Mesh(eye, this.line);
      p.position.set(s * 0.01, 0.075, 0.05); g.position.set(s * 0.02 + 0.03, 0.163, 0.07);
      e.add(new THREE.Mesh(eye, white), p, g, r); e.pupil = p; e.shine = g;
      const x = new THREE.Group(); for (const a of [0.78, -0.78]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.035, 0.05), black); b.rotation.y = a; x.add(b); }
      x.position.y = 0.14; x.visible = false; e.add(x); e.cross = x;
      h.add(e); return e;
    });
    this.cheeks = new THREE.MeshBasicMaterial({ color: 0xff8a8a, transparent: true, opacity: 0.75 });
    for (const s of [1, -1]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), this.cheeks); c.scale.set(1, 0.5, 1); c.position.set(s * 0.33, 0.13, 0.31); h.add(c); }
    const t = this.tongue = new THREE.Group(), red = new THREE.MeshBasicMaterial({ color: 0xe23a52 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.26), red); bar.position.z = 0.13; t.add(bar);
    for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.12), red); b.position.set(s * 0.035, 0, 0.29); b.rotation.y = s * 0.5; t.add(b); }
    t.position.set(0, -0.06, 0.42);
    this.hatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    this.hat = new THREE.Mesh(new THREE.BufferGeometry(), this.hatMat); this.hat.castShadow = true;
    h.add(ball, rim, this.gape, t, this.hat);
    this.group.add(h);
  }

  setSkin(s) {
    this.skin = s;
    this.mat.map?.dispose(); this.mat.map = skinTexture(s);
    this.mat.emissive.set(s.glow ? 0xffffff : 0); this.mat.emissiveMap = s.glow ? this.mat.map : null; this.mat.emissiveIntensity = s.glow ? 0.55 : 0;
    this.mat.needsUpdate = true;
    this.headMat.color.set(s.head); this.line.color.set(s.line);
    const g = hatGeo(s.hat); this.hat.visible = !!g; if (g) { this.hat.geometry.dispose(); this.hat.geometry = g; }
  }
  setGhost(on) {
    for (const m of [this.mat, this.headMat]) { m.transparent = on; m.opacity = on ? 0.5 : 1; }
  }
  /** 无敌：整条蛇泛金光。k 为 0 时恢复皮肤本来的样子 */
  setStar(k) {
    if (!k && !this.starOn) return; this.starOn = !!k; const glow = this.skin.glow;
    this.mat.emissive.set(k ? 0xffb300 : glow ? 0xffffff : 0); this.mat.emissiveIntensity = k ? 0.35 + k * 0.45 : glow ? 0.55 : 0;
    this.headMat.emissive.set(k ? 0xffb300 : 0); this.headMat.emissiveIntensity = k * 0.5; this.line.color.set(k ? 0xff9d00 : this.skin.line);
  }
  gulp() { this.bulges.push(this.time); this.mouth = 0; this.squash = 1; }
  dispose() { this.geo.dispose(); this.mat.map?.dispose(); this.mat.dispose(); this.line.dispose(); }

  /** 头在中心线上的位置（不含 kick），kick 计算要用 */
  static headAt(cube, body, out, t = body.t) {
    const p = curve(cube, body.cells[0], body.cells[1]), k = Math.min(K - 1e-4, t * K), i = Math.floor(k), f = k - i;
    return out.set(...[0, 1, 2].map((x) => p[i * 6 + x] * (1 - f) + p[i * 6 + 6 + x] * f));
  }

  update(dt, body, { near = 9, dead = false, hide = 0, look = null } = {}) {
    const cube = body.cube, cells = body.cells, t = body.t;
    this.time += dt;
    this.kick.multiplyScalar(Math.exp(-dt * 16));
    const total = Math.max(0.4, body.len + (body.grow ? t : 0) - hide);          // 可见长度
    const { P, N, UV } = this;
    const wave = this.time * 7;
    this.bulges = this.bulges.filter((b) => (this.time - b) * 16 < total + 2);
    let ring = 0, s = 0;
    const p = v3(), u = v3(), nx = v3(), T = v3(), B = v3(), last = v3(), q = v3();
    const put = (i, k, f, s) => {
      const c = curve(cube, cells[i], cells[i + 1]), a = k * 6, b = Math.min(K, k + 1) * 6;
      p.set(c[a] + (c[b] - c[a]) * f, c[a + 1] + (c[b + 1] - c[a + 1]) * f, c[a + 2] + (c[b + 2] - c[a + 2]) * f);
      u.set(c[a + 3] + (c[b + 3] - c[a + 3]) * f, c[a + 4] + (c[b + 4] - c[a + 4]) * f, c[a + 5] + (c[b + 5] - c[a + 5]) * f).normalize();
      const lo = Math.max(0, k - (f < 1e-6 ? 1 : 0)) * 6, hi = Math.min(K, k + 1) * 6;
      T.set(c[hi] - c[lo], c[hi + 1] - c[lo + 1], c[hi + 2] - c[lo + 2]).normalize();
      B.crossVectors(T, u).normalize(); u.crossVectors(B, T).normalize();
      const w = Math.min(1, s / 2) * 0.055 * Math.sin(s * 2.1 + wave * 0.6) * (dead ? 0 : 1);
      p.addScaledVector(B, w).addScaledVector(this.kick, Math.exp(-s / 0.55));
      const rest = total - s;
      let r = R * (0.94 + 0.06 * Math.sin(s * 0.9)) * Math.min(1, Math.pow(Math.max(0, rest) / 1.9 + 0.02, 0.6));
      for (const b0 of this.bulges) { const d = s - (this.time - b0) * 16; r += 0.13 * Math.exp(-d * d * 1.6); }
      if (cells[i].warpIn && k + f < 1.2) r *= (k + f) / 1.2;
      if (cells[i].warpOut && k + f > K - 1.2) r *= (K - k - f) / 1.2;
      for (let j = 0; j <= RING; j++) {
        const th = Math.PI + (j / RING) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), o = (ring * (RING + 1) + j);
        nx.copy(u).multiplyScalar(cs).addScaledVector(B, sn);
        P[o * 3] = p.x + nx.x * r; P[o * 3 + 1] = p.y + nx.y * r; P[o * 3 + 2] = p.z + nx.z * r;
        N[o * 3] = nx.x; N[o * 3 + 1] = nx.y; N[o * 3 + 2] = nx.z;
        UV[o * 2] = s / 4; UV[o * 2 + 1] = j / RING;
      }
      if (ring === 0) { this.pos.copy(p); this.nrm.copy(u); this.fwd.copy(T); }
      ring++;
    };
    // 从头到尾：先是头所在的精确位置，再是每格固定的采样点，最后是尾尖的精确位置
    const kk = Math.min(K - 1e-4, t * K); let k0 = Math.floor(kk);
    put(0, k0, kk - k0, 0);
    if (kk - k0 < 0.02) k0--;
    outer: for (let i = 0; i < cells.length && ring < this.max - 2; i++) {
      for (let k = i === 0 ? k0 : K; k >= 0; k--) {
        s = i + t - k / K;
        if (s >= total) break outer;
        if (k === K && i > 0 && !cells[i].warpOut) continue;       // 与下一格的起点重合
        put(i, Math.min(k, K - 1), k === K ? 1 : 0, s);
      }
    }
    { // 尾尖
      const x = total - t, i = Math.max(0, Math.min(cells.length - 1, Math.ceil(x - 1e-6))), k = Math.max(0, Math.min(K - 1e-3, (i - x) * K));
      put(i, Math.floor(k), k - Math.floor(k), total);
    }
    this.geo.setDrawRange(0, (ring - 1) * RING * 6);
    for (const a of ['position', 'normal', 'uv']) this.geo.attributes[a].needsUpdate = true;

    // ---- 头
    const h = this.head;
    q.crossVectors(this.nrm, this.fwd);
    h.matrixAutoUpdate = true;
    h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(q, this.nrm, this.fwd));
    h.position.copy(this.pos).addScaledVector(this.nrm, 0.05);
    this.squash = (this.squash || 0) * Math.exp(-dt * 9);
    const sq = this.squash * 0.22, sink = cells[0].warpIn ? Math.min(1, t * 2.2) : 1;
    h.scale.set((1 + sq) * sink, (1 - sq * 0.6) * sink, (1 - sq * 0.3) * sink);
    const open = dead ? 0.35 : Math.max(0, Math.min(1, (2.1 - near) / 1.3));
    this.mouth += (open - this.mouth) * Math.min(1, dt * 18);
    this.gape.scale.set(1, 0.55, 0.2 + this.mouth * 1.05); this.gape.visible = this.mouth > 0.04;
    this.blink -= dt; if (this.blink < 0) this.blink = 2.2 + Math.random() * 3;
    const lid = this.blink < 0.12 ? 0.12 : 1;
    for (const e of this.eyes) {
      e.scale.y = dead ? 1 : lid; e.cross.visible = dead; e.pupil.visible = e.shine.visible = !dead;
      if (look) { last.copy(look).sub(this.pos); const lx = last.dot(q), lz = last.dot(this.fwd), m = Math.hypot(lx, lz) || 1; e.pupil.position.x += (lx / m * 0.055 - e.pupil.position.x) * Math.min(1, dt * 8); e.pupil.position.z += (lz / m * 0.05 + 0.015 - e.pupil.position.z) * Math.min(1, dt * 8); }
    }
    const flick = (this.time % 2.6) - 2.0; this.tongue.visible = dead || (flick > 0 && this.mouth < 0.2);
    this.tongue.scale.z = dead ? 0.9 : Math.max(0.05, Math.sin(Math.min(1, flick / 0.5) * Math.PI)); this.tongue.rotation.x = Math.sin(this.time * 34) * 0.16;
    this.hat.rotation.x = Math.sin(this.time * 7) * 0.05 - sq * 0.8; this.hat.rotation.z = Math.sin(this.time * 5.3) * 0.05;
  }
}
