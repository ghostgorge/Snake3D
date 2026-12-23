import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCube, opp, cross, rollDir, diveDir, faceU } from '../src/topo.js';

for (const N of [8, 9, 10, 11]) test(`N=${N} 拓扑`, () => {
  const q = makeCube(N);
  assert.equal(q.count, 6 * N * N);
  for (let c = 0; c < q.count; c++) {
    let k = 0;
    for (let d = 0; d < 6; d++) {
      const m = q.nbr[c * 6 + d];
      if (d === q.face[c] || d === opp(q.face[c])) { assert.equal(m, -1); continue; }
      k++;
      assert.ok(m >= 0 && m < q.count);
      // 走一步再原路退回，必须回到原地
      const nd = q.turn(c, d);
      assert.equal(q.next(m, opp(nd)), c);
      // 距离：同面相邻 1，跨棱边 √0.5
      const dx = [0, 1, 2].map((i) => q.pos[c * 3 + i] - q.pos[m * 3 + i]);
      const L = Math.hypot(...dx);
      assert.ok(Math.abs(L - (q.face[m] === q.face[c] ? 1 : Math.SQRT1_2)) < 1e-6);
    }
    assert.equal(k, 4);
    assert.equal(q.anti[q.anti[c]], c);
    assert.equal(q.face[q.anti[c]], opp(q.face[c]));
  }
});

test('一直直行，4N 步绕立方体一圈回到原地，方向不变', () => {
  const q = makeCube(9);
  for (const f of [0, 1, 2, 3, 4, 5]) {
    let c = f * 81 + 40, d = faceU(f); const c0 = c, d0 = d;
    for (let i = 0; i < 36; i++) { const n = q.next(c, d); d = q.turn(c, d); c = n; }
    assert.equal(c, c0); assert.equal(d, d0);
  }
});

test('翻棱边与穿心之后，屏幕方向保持不变', () => {
  for (let n = 0; n < 6; n++) for (let up = 0; up < 6; up++) {
    if (up === n || up === opp(n)) continue;
    const right = cross(up, n);
    for (const h of [up, right, opp(up), opp(right)]) {
      // 翻棱边：新面 = h，新前进方向 = 反 n，它在新标架里必须还是同一个屏幕方向
      const u2 = rollDir(up, n, h), n2 = h, r2 = cross(u2, n2), h2 = opp(n);
      const before = [up, right, opp(up), opp(right)].indexOf(h);
      assert.equal([u2, r2, opp(u2), opp(r2)].indexOf(h2), before);
      // 穿心
      const u3 = diveDir(up, n, h), n3 = opp(n), r3 = cross(u3, n3), h3 = diveDir(h, n, h);
      assert.equal([u3, r3, opp(u3), opp(r3)].indexOf(h3), before);
    }
  }
});
