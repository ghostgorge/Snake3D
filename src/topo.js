// 立方体表面的拓扑。纯整数，零浮点误差。
//
// 六个世界轴向用下标 0..5 表示：+X +Y +Z -X -Y -Z，相反方向永远是 (i+3)%6。
// 一个格子属于一个面（面用它的外法线轴向命名），走出面的边缘就翻到相邻面上，
// 前进方向随之变成"原来那个面的反法线"。没有墙，也就没有撞墙。

export const AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
export const opp = (i) => (i + 3) % 6;

const idx = (v) => AX.findIndex((a) => a[0] === v[0] && a[1] === v[1] && a[2] === v[2]);
const CROSS = AX.map((a) => AX.map((b) => idx([
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])));
export const cross = (a, b) => CROSS[a][b];

export const faceU = (f) => ((f % 3) + 1) % 3;
export const faceV = (f) => cross(f, faceU(f));

/** 走了一步之后屏幕的"上"变成哪个方向：它和前进方向的相对关系不变。n、h 是原来的法线和前进方向，n2、h2 是新的 */
export const carry = (up, n, h, n2, h2) => (up === h ? h2 : up === opp(h) ? opp(h2) : up === cross(n, h) ? cross(n2, h2) : opp(cross(n2, h2)));

/** 翻过棱边：从面 n 朝方向 d 走出去时，附着在蛇身上的任意轴向怎么变。 */
export const rollDir = (x, n, d) =>
  x === n ? d : x === opp(n) ? opp(d) : x === d ? opp(n) : x === opp(d) ? n : x;

/** 穿心：绕 (n × h) 轴转 180°，前进方向在屏幕上保持不变。 */
export const diveDir = (x, n, h) => {
  const a = cross(n, h);
  return x === a || x === opp(a) ? x : opp(x);
};

/** 绕坐标轴 a（0..2）转 90° 之后，轴向 x 变成哪个轴向 */
export const spinDir = (x, a, sign) => {
  const k = x % 3; if (k === a) return x;
  const u = (a + 1) % 3, to = k === u ? (a + 2) % 3 : u, flip = (k === u ? 1 : -1) * sign * (x < 3 ? 1 : -1);
  return flip > 0 ? to : to + 3;
};

const cache = new Map();

export function makeCube(N) {
  if (cache.has(N)) return cache.get(N);
  const count = 6 * N * N;
  const pos = new Float32Array(count * 3);
  const face = new Uint8Array(count);
  const p2 = new Int16Array(count * 3);       // 两倍坐标，避免半格
  const lookup = new Map();
  const key = (x, y, z) => (x + 64) * 16384 + (y + 64) * 128 + (z + 64);
  let id = 0;
  for (let f = 0; f < 6; f++) {
    const n = AX[f], U = AX[faceU(f)], V = AX[faceV(f)];
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const a = 2 * u - N + 1, b = 2 * v - N + 1;
      for (let k = 0; k < 3; k++) {
        p2[id * 3 + k] = n[k] * N + U[k] * a + V[k] * b;
        pos[id * 3 + k] = p2[id * 3 + k] / 2;
      }
      face[id] = f;
      // 同一个棱边位置会被两个面共享坐标吗？不会：法线分量是 N，切向最大 N-1。
      lookup.set(key(p2[id * 3], p2[id * 3 + 1], p2[id * 3 + 2]), id);
      id++;
    }
  }
  const nbr = new Int32Array(count * 6).fill(-1);
  const anti = new Int32Array(count);
  for (let c = 0; c < count; c++) {
    const f = face[c], n = AX[f];
    const p = [p2[c * 3], p2[c * 3 + 1], p2[c * 3 + 2]];
    anti[c] = lookup.get(key(...p.map((q, k) => (n[k] ? -q : q))));
    for (let d = 0; d < 6; d++) {
      if (d === f || d === opp(f)) continue;
      const D = AX[d];
      const along = p[0] * D[0] + p[1] * D[1] + p[2] * D[2];
      let q;
      if (along < N - 1) q = p.map((v, k) => v + 2 * D[k]);
      else q = p.map((v, k) => (D[k] ? D[k] * N : n[k] ? n[k] * (N - 1) : v));
      nbr[c * 6 + d] = lookup.get(key(...q));
    }
  }
  const mid = Math.floor(N / 2);
  const cube = {
    N, count, pos, face, nbr, anti,
    // 下面这几项是和 solids.js 共用的接口：法线、切向、棱边中点、面的清单……
    F: 6, hue: [0, 1, 2, 3, 4, 5], cells: [0, 1, 2, 3, 4, 5].map((f) => Array.from({ length: N * N }, (_, i) => f * N * N + i)), half: [N / 2, N / 2, N / 2],
    nrm: (c) => face[c], normal: (c) => AX[face[c]], vec: (c, d) => AX[d], size: () => 1,
    mid: (c, d) => [0, 1, 2].map((k) => pos[c * 3 + k] + AX[d][k] * 0.5),
    tangents: (c) => { const u = faceU(face[c]), v = faceV(face[c]); return [u, v, opp(u), opp(v)]; },
    near: (c, v) => [0, 1, 2, 3, 4, 5].reduce((a, d) => { const k = (x) => (x % 3 === face[c] % 3 ? -9 : AX[x][0] * v[0] + AX[x][1] * v[1] + AX[x][2] * v[2]); return k(d) > k(a) ? d : a; }, 0),      // 最接近向量 v 的那个方向
    start: { cell: 2 * N * N + N + mid, up: 1, dir: 1 },          // 正面（+Z）中间偏下，朝屏幕上方
    next: (c, d) => nbr[c * 6 + d],
    /** 从 c 朝 d 走一步之后的前进方向 */
    turn: (c, d) => (face[nbr[c * 6 + d]] === face[c] ? d : opp(face[c])),
    /** 像魔方那样转一层：绕 axis 轴的第 layer 层转 90°。返回 Map(原格 → 新格)；最外层会带上整个端面 */
    slab(axis, layer, sign) {
      const out = new Map(), u = (axis + 1) % 3, v = (axis + 2) % 3, h = 2 * layer - N + 1;
      for (let c = 0; c < count; c++) {
        const f = face[c];
        if (f % 3 === axis ? layer !== (f < 3 ? N - 1 : 0) : p2[c * 3 + axis] !== h) continue;
        const q = [0, 0, 0]; q[axis] = p2[c * 3 + axis]; q[v] = sign * p2[c * 3 + u]; q[u] = -sign * p2[c * 3 + v];
        out.set(c, lookup.get(key(...q)));
      }
      return out;
    },
    /** 广度优先距离场；block(cell) 为真则不可通过 */
    dist(src, block, limit = 1e9) {
      const out = new Int16Array(count).fill(-1);
      const q = Array.isArray(src) ? src.slice() : [src];
      for (const s of q) out[s] = 0;
      for (let h = 0; h < q.length; h++) {
        const c = q[h];
        if (out[c] >= limit) continue;
        for (let d = 0; d < 6; d++) {
          const m = nbr[c * 6 + d];
          if (m >= 0 && out[m] < 0 && !(block && block(m))) { out[m] = out[c] + 1; q.push(m); }
        }
      }
      return out;
    },
  };
  cache.set(N, cube);
  return cube;
}
