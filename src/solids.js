// 立方体以外的形状：四种正多面体，加上方环、立体十字、阶梯塔。
//
// 关键在于把任意表面都切成四边形。正多边形的面从中心连到每条边的中点，切成几块"风筝形"，再各自细分，
// 于是每个格子恰好 4 条边、4 个邻居。从一条边进、从对边出，就是"直走"，和立方体上完全一样。
//
// 每个格子自带一套局部坐标：0、1、3、4 是四条边（逆时针），2 是法线，5 是反法线。
// 这样 topo.js 里 opp 和 cross 的公式原样成立，规则、机器人和机关不用区分是不是立方体。
import { AX } from './topo.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), nor = (a) => mul(a, 1 / (len(a) || 1)), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mean = (l) => mul(l.reduce(add), 1 / l.length);
const CODE = [0, 1, 3, 4], EDGE = [0, 1, -1, 2, 3, -1];          // 边号 0..3 ↔ 方向码

/** 凸多面体：给顶点，自己找出所有的面，再把每个面切成风筝形的细格 */
function polyhedron(vs, n, R) {
  vs = vs.map((v) => mul(nor(v), R)); const faces = new Map(), quads = [];
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) for (let k = j + 1; k < vs.length; k++) {
    let m = nor(crs(sub(vs[j], vs[i]), sub(vs[k], vs[i]))), d = dot(m, vs[i]); if (d < 0) { m = mul(m, -1); d = -d; }
    if (d < 1e-6 || vs.some((v) => dot(m, v) > d + 1e-6)) continue;
    const on = vs.map((_, x) => x).filter((x) => Math.abs(dot(m, vs[x]) - d) < 1e-6); faces.set(on.join(), { on, m });
  }
  [...faces.values()].forEach(({ on, m }, f) => {
    const C = mean(on.map((i) => vs[i])), u = nor(sub(vs[on[0]], C)), w = crs(m, u), ang = (i) => Math.atan2(dot(sub(vs[i], C), w), dot(sub(vs[i], C), u));
    const P = on.sort((a, b) => ang(a) - ang(b)).map((i) => vs[i]);
    P.forEach((A, i) => {
      const M = mix(A, P[(i + 1) % P.length], 0.5), L = mix(A, P[(i + P.length - 1) % P.length], 0.5), at = (x, y) => mix(mix(A, M, x / n), mix(L, C, x / n), y / n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) quads.push({ v: [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)], f, k: (x + y) & 1 });
    });
  });
  return quads;
}

/** 积木体：has(x,y,z) 判断某个小方块在不在，zone(小方块, 朝向) 决定露出来的这一格算哪个面 */
function blocks(nx, ny, nz, has, zone, s) {
  const quads = [], inside = (p) => p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < nx && p[1] < ny && p[2] < nz && has(...p), mid = [nx / 2, ny / 2, nz / 2];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (has(x, y, z)) AX.forEach((d, f) => {
    if (inside(add([x, y, z], d))) return;
    const u = AX[((f % 3) + 1) % 3], w = crs(d, u), o = add([x + 0.5, y + 0.5, z + 0.5], mul(d, 0.5)), c = (a, b) => mul(sub(add(add(o, mul(u, a / 2)), mul(w, b / 2)), mid), s);
    quads.push({ v: [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], f: zone([x, y, z], f), k: (x + y + z) & 1, at: [x, y, z], ax: f });
  });
  quads.solid = inside; quads.scale = s; quads.mid = mid; return quads;
}

const ph = (1 + Math.sqrt(5)) / 2, pm = [1, -1], cyc = (l) => l.flatMap(([a, b, c]) => [[a, b, c], [b, c, a], [c, a, b]]);
const far = (v, a, b) => (v < a ? -1 : v >= b ? 1 : 0);
const SHAPES = {
  tetra: { make: () => polyhedron([[0, 1, 0], ...[0, 1, 2].map((i) => { const t = Math.PI / 6 + i * Math.PI * 2 / 3; return [Math.cos(t) * 0.943, -1 / 3, Math.sin(t) * 0.943]; })], 7, 9), taper: 0.3 },
  octa: { make: () => polyhedron(cyc(pm.map((s) => [s, 0, 0])), 5, 8) },
  dodeca: { make: () => polyhedron([...pm.flatMap((a) => pm.flatMap((b) => pm.map((c) => [a, b, c]))), ...cyc(pm.flatMap((a) => pm.map((b) => [0, a / ph, b * ph])))], 3, 7) },
  icosa: { make: () => polyhedron(cyc(pm.flatMap((a) => pm.map((b) => [0, a, b * ph]))), 3, 7.3) },
  /** 方环：前、后、四条外沿，洞壁单独算一个面 */
  ring: { make: () => blocks(12, 12, 4, (x, y) => far(x, 4, 8) || far(y, 4, 8), (p, f) => { const k = f % 3, c = p[k]; return k === 2 || c === (f < 3 ? 11 : 0) ? f : 6; }, 0.94), start: [[-5, -3, 9], [0, 1, 0]] },
  /** 立体十字：一条手臂算一个面 */
  cross: { make: () => blocks(12, 12, 12, (x, y, z) => [x, y, z].filter((v) => far(v, 4, 8)).length < 2, (p) => { const k = p.findIndex((v) => far(v, 4, 8)); return far(p[k], 4, 8) > 0 ? k : k + 3; }, 0.92), start: [[-1, -5, 2], [0, 1, 0]] },
  /** 阶梯塔：三层，每层的墙和台面各算一个面，塔尖连墙带顶算一个 */
  tower: { make: () => { const r = (y) => Math.floor(y / 3) * 2; return blocks(12, 9, 12, (x, y, z) => { const a = r(y); return x >= a && x < 12 - a && z >= a && z < 12 - a; }, ([, y], f) => (f === 4 ? 0 : y >= 6 ? 5 : Math.floor(y / 3) * 2 + (f === 1 ? 2 : 1)), 0.96); }, start: [[-3, -3, 9], [1, 0, 0]] },
};
export const isSolid = (id) => !!SHAPES[id];
const cache = new Map();

export function makeSolid(id) {
  if (cache.has(id)) return cache.get(id);
  const spec = SHAPES[id], quads = spec.make(), n = quads.length, block = quads.solid;
  const key = (p) => p.map((x) => Math.round(x * 1e3)).join(), edges = new Map(), pos = new Float32Array(n * 3), face = new Uint8Array(n), nbr = new Int32Array(n * 6).fill(-1), out = new Int8Array(n * 6).fill(-1);
  quads.forEach((q, c) => {
    q.c = mean(q.v); q.n = nor(crs(sub(q.v[2], q.v[0]), sub(q.v[3], q.v[1]))); pos.set(q.c, c * 3); face[c] = q.f;
    q.m = q.v.map((v, e) => mix(v, q.v[(e + 1) % 4], 0.5)); q.d = q.m.map((m) => nor(sub(m, q.c))); q.size = (len(sub(q.m[0], q.m[2])) + len(sub(q.m[1], q.m[3]))) / 2;
    for (let e = 0; e < 4; e++) { const a = key(q.v[e]), b = key(q.v[(e + 1) % 4]), k = a < b ? `${a}|${b}` : `${b}|${a}`; if (!edges.has(k)) edges.set(k, []); edges.get(k).push([c, e]); }
  });
  for (const [[a, i], [b, j]] of edges.values()) {          // 每条边恰好属于两个格子：从 a 的 i 边出去，就从 b 的 j 边进来，朝 j 的对边走
    nbr[a * 6 + CODE[i]] = b; out[a * 6 + CODE[i]] = CODE[(j + 2) % 4]; nbr[b * 6 + CODE[j]] = a; out[b * 6 + CODE[j]] = CODE[(i + 2) % 4];
  }
  const F = Math.max(...face) + 1, cells = Array.from({ length: F }, () => []); for (let c = 0; c < n; c++) cells[face[c]].push(c);

  // 六种颜色给所有面上色，相邻的面不同色，且尽量把颜色用匀
  const touch = Array.from({ length: F }, () => new Set()), corner = new Map();
  quads.forEach((q) => q.v.forEach((v) => { const k = key(v); if (!corner.has(k)) corner.set(k, new Set()); corner.get(k).add(q.f); }));
  for (const s of corner.values()) for (const a of s) for (const b of s) if (a !== b) touch[a].add(b);
  const side = (a, b) => cells[a].some((c) => CODE.some((d) => face[nbr[c * 6 + d]] === b));          // 共边比共点更不能撞色
  const hue = Array(F).fill(-1), used = Array(6).fill(0);
  for (let f = 0; f < F; f++) { let best = 0, bs = 1e9; for (let h = 0; h < 6; h++) { const s = [...touch[f]].filter((g) => hue[g] === h).reduce((a, g) => a + (side(f, g) ? 1000 : 100), 0) + used[h] * 4 + ((h - f + 24) % 6) * 0.1; if (s < bs) { bs = s; best = h; } } hue[f] = best; used[best]++; }

  const dist = (src, block, limit = 1e9) => {
    const o = new Int16Array(n).fill(-1), q = Array.isArray(src) ? src.slice() : [src]; for (const s of q) o[s] = 0;
    for (let h = 0; h < q.length; h++) { const c = q[h]; if (o[c] >= limit) continue; for (const d of CODE) { const m = nbr[c * 6 + d]; if (o[m] < 0 && !(block && block(m))) { o[m] = o[c] + 1; q.push(m); } } }
    return o;
  };
  // 穿心：积木体沿法线直穿，凸多面体穿过中心
  const byPlace = new Map(quads.map((q, c) => [q.at && `${q.at}|${q.ax}`, c])), anti = new Int32Array(n);
  quads.forEach((q, c) => {
    if (block) { let p = q.at; const d = AX[q.ax]; while (block(sub(p, d))) p = sub(p, d); anti[c] = byPlace.get(`${p}|${(q.ax + 3) % 6}`); return; }
    const d = nor(mul(q.c, -1)); let bs = -9; quads.forEach((o, i) => { const s = dot(nor(o.c), d); if (s > bs) { bs = s; anti[c] = i; } });
  });
  const R = Math.max(...quads.flatMap((q) => q.v.map(len))), half = [0, 1, 2].map((k) => Math.max(...quads.map((q) => Math.abs(q.c[k]))));
  const near = (c, v) => CODE.reduce((a, d) => (dot(quads[c].d[EDGE[d]], v) > dot(quads[c].d[EDGE[a]], v) ? d : a), 0);
  const [goal, run] = spec.start || [[0, -R * 0.35, R], [0, 1, 0]]; let cell = 0; quads.forEach((q, c) => { const v = (x) => len(sub(quads[x].c, goal)) - quads[x].n[2] * 3; if (v(c) < v(cell)) cell = c; });

  const solid = {
    id, N: R * 1.13, count: n, pos, face, nbr, anti, F, cells, hue, half, quads, taper: spec.taper || 0, blocky: !!block, dist,
    next: (c, d) => nbr[c * 6 + d], turn: (c, d) => out[c * 6 + d],
    nrm: () => 2, normal: (c) => quads[c].n, vec: (c, d) => (d % 3 === 2 ? mul(quads[c].n, d === 2 ? 1 : -1) : quads[c].d[EDGE[d]]), mid: (c, d) => quads[c].m[EDGE[d]],
    tangents: () => CODE, size: (c) => quads[c].size, near, view: null,
    start: { cell, up: near(cell, [0, 1, 0]), dir: near(cell, run) },
  };
  /** 棱上的法线：两侧取平均；凹角里要多抬一点，蛇身才不会陷进墙里 */
  solid.rise = (c, d) => { const a = quads[c], b = quads[nbr[c * 6 + d]], u = add(a.n, b.n), l = len(u); return l < 1e-3 ? { u: a.n, k: 1 } : { u: mul(u, 1 / l), k: dot(a.d[EDGE[d]], b.n) < -0.01 ? 2 / l : 1 }; };
  solid.view = views(solid, block && quads);
  cache.set(id, solid); return solid;
}

/** 每个格子配一个"从哪边看最清楚"的方向。凸的直接朝外看；带凹角和洞的，逐个方向试有没有东西挡着 */
function views(q, b) {
  let v = q.quads.map((c) => nor(add(c.n, mul(nor(c.c), q.id === 'tetra' ? 0.9 : 1.2))));
  if (b) {
    const dirs = Array.from({ length: 90 }, (_, i) => { const y = 1 - (2 * i + 1) / 90, r = Math.sqrt(1 - y * y), t = i * 2.39996; return [Math.cos(t) * r, y, Math.sin(t) * r]; });
    const clear = q.quads.map((c) => dirs.map((d) => { const f = dot(c.n, d); if (f < 0.12) return 0; let p = add(add(mul(c.c, 1 / b.scale), b.mid), mul(c.n, 0.05)); for (let i = 0; i < 44; i++) { p = add(p, mul(d, 0.4)); if (b.solid(p.map(Math.floor))) return 0; } return f; }));
    v = q.quads.map((c, i) => { const near = q.dist(i, null, 4), w = dirs.map((d, k) => { let s = 0; for (let m = 0; m < q.count; m++) if (near[m] >= 0) s += clear[m][k] * (5 - near[m]); return s * (clear[i][k] ? 1 : 0.35) + dot(nor(c.c), d) * 2; }), top = Math.max(...w); return nor(dirs.reduce((a, d, k) => (w[k] > top * 0.8 ? add(a, mul(d, (w[k] / top) ** 12)) : a), [0, 0, 0])); });
  }
  for (let t = 0; t < (b ? 5 : 2); t++) v = v.map((a, c) => nor(CODE.reduce((s, d) => add(s, v[q.nbr[c * 6 + d]]), mul(a, 2))));      // 抹平，镜头才不会一格一跳
  return (c) => v[c];
}
