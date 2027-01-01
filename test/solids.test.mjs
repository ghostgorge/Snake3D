// 多面体拓扑：和立方体共用一套规则接口，所以这里验证的是"规则假设的每一条在这些形状上都成立"。
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSolid } from '../src/solids.js';
import { makeCube, opp, cross, carry, rollDir, diveDir } from '../src/topo.js';

const IDS = { tetra: 4, octa: 8, dodeca: 12, icosa: 20, ring: 7, cross: 6, tower: 6 };
for (const [id, F] of Object.entries(IDS)) test(`${id}：每格四邻、来回可逆、直走成环、面数正确`, () => {
  const q = makeSolid(id); assert.equal(q.F, F); assert.ok(q.count > 450 && q.count < 720, `${q.count} 格`);
  for (let c = 0; c < q.count; c++) for (const d of q.tangents(c)) {
    const m = q.next(c, d), h = q.turn(c, d); assert.ok(m >= 0 && m !== c);
    assert.equal(q.next(m, opp(h)), c, '原路退回'); assert.equal(q.turn(m, opp(h)), opp(d));
    const a = q.vec(c, d), b = q.vec(c, cross(d, 2)), n = q.normal(c); const x = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; assert.ok((x[0] * n[0] + x[1] * n[1] + x[2] * n[2]) * (b && 1) < 0, '右手系');
  }
  assert.ok(q.dist(0, null).every((x) => x >= 0), '整个表面连通');
  for (let c = 0; c < q.count; c += 7) for (const d of q.tangents(c)) { let x = c, h = d, k = 0; do { const m = q.next(x, h); h = q.turn(x, h); x = m; } while (++k < 400 && !(x === c && h === d)); assert.ok(k >= 12 && k < 200, `${id} 一圈 ${k} 格`); }
  for (const l of q.cells) { const on = new Set(l), seen = q.dist(l[0], (m) => !on.has(m)); assert.ok(l.every((c) => seen[c] >= 0), '每个面自己连成一片'); assert.ok(l.length >= 25, `${l.length} 格`); }
  for (let c = 0; c < q.count; c++) { assert.ok(q.anti[c] >= 0 && q.anti[c] !== c); for (const d of q.tangents(c)) { const m = q.next(c, d); if (q.face[m] !== q.face[c]) assert.notEqual(q.hue[q.face[m]], q.hue[q.face[c]], '相邻的面不同色'); } const v = q.view(c), n = q.normal(c); assert.ok(v.every(Number.isFinite) && v[0] * n[0] + v[1] * n[1] + v[2] * n[2] > 0.1, `${id} 第 ${c} 格从镜头方向看得见`); }
});
test('屏幕方向的传递公式，在立方体上和原来的翻棱、穿心公式逐一相同', () => {
  for (let n = 0; n < 6; n++) for (let h = 0; h < 6; h++) for (let up = 0; up < 6; up++) { if (h % 3 === n % 3 || up % 3 === n % 3) continue; assert.equal(carry(up, n, h, h, opp(n)), rollDir(up, n, h)); assert.equal(carry(up, n, h, opp(n), diveDir(h, n, h)), diveDir(up, n, h)); }
  const q = makeCube(9); for (let c = 0; c < q.count; c += 5) for (const d of q.tangents(c)) assert.equal(q.turn(c, d) % 3 === q.nrm(q.next(c, d)) % 3, false);
});
