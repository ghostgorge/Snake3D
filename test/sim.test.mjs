import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, LATE, DIVE_COST, rng } from '../src/sim.js';
import { WORLDS, worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';
import { opp } from '../src/topo.js';

const DT = 1 / 120;
const mk = (w = 0, o = {}) => new Sim({ world: { ...worldAt(w), ...(o.world || {}) }, seed: 5, ...o });
const run = (s, sec, f) => { for (let i = 0; i < sec / DT && !s.over; i++) { f && f(s, i); s.tick(DT); } };

test('开局不按键不会死：原版 1.4 秒就撞墙', () => {
  for (let w = 0; w < 3; w++) for (let seed = 1; seed < 20; seed++) {
    const s = new Sim({ world: { ...worldAt(w), rocks: 0 }, seed });
    run(s, 12);
    assert.notEqual(s.over, 'dead', `world ${w} seed ${seed} 死因 ${s.why}`);
  }
});

test('四个方向键都往屏幕对应方向走，翻过棱边以后依然成立', () => {
  const s = mk(0);
  const seen = new Set();
  const r = rng(3);
  for (let i = 0; i < 400; i++) {
    const heading = [0, 1, 2, 3].find((k) => s.world4(k) === s.body.head.dout);
    const k = (heading + (r() < 0.5 ? 1 : 3)) % 4;
    s.occ.fill(0); s.items.clear(); s.body.len = 3; s.body.pending = 0;
    s.press(k);
    for (let j = 0; j < 60 && s.queue.length; j++) s.tick(DT);
    assert.equal(s.world4(k), s.body.head.dout);
    seen.add(s.face);
    for (let j = 0; j < 40 * (1 + Math.floor(r() * 6)); j++) { s.occ.fill(0); s.tick(DT); }
    assert.equal(s.world4(k), s.body.head.dout, '翻面后屏幕方向变了');
    assert.equal(s.over, null);
  }
  assert.equal(seen.size, 6);
});

test('反向键被忽略，不会原地自杀', () => {
  const s = mk(0); const d = s.body.head.dout;
  s.press(2); s.tick(DT);
  assert.equal(s.body.head.dout, d); assert.equal(s.queue.length, 0);
});

test('连按两下可以快速掉头', () => {
  const s = mk(0);
  s.press(1); s.press(2);
  run(s, 0.6);
  assert.equal(s.world4(2), s.body.head.dout); assert.equal(s.over, null);
});

test('过半格之后的转向顺延到下一格', () => {
  const s = mk(0); while (s.body.t < LATE + 0.05) s.tick(DT);
  const c = s.body.head.cell; s.press(1); s.tick(DT);
  assert.equal(s.queue.length, 1);
  while (s.body.head.cell === c) s.tick(DT);
  s.tick(DT); assert.equal(s.body.head.dout, s.world4(1));
});

test('撞上之前的最后一口气可以救回来，并计一次惊险', () => {
  const s = mk(0); const next = s.cube.next(s.body.head.cell, s.body.head.dout);
  s.solid[next] = 1;
  while (s.body.t < 0.99) s.tick(DT);
  s.tick(DT); assert.equal(s.over, null);
  s.press(1); s.tick(DT); s.tick(DT); run(s, 0.3);
  assert.equal(s.over, null); assert.equal(s.stats.close, 1);
});

test('没有自救就会死', () => {
  const s = mk(0); s.solid[s.cube.next(s.body.head.cell, s.body.head.dout)] = 1;
  run(s, 1); assert.equal(s.over, 'dead'); assert.equal(s.why, 'rock');
});

test('穿心：到对面、消耗能量、方向在屏幕上不变、落点安全', () => {
  const s = mk(0); s.items.clear(); const f = s.face;
  assert.ok(s.dive()); run(s, 0.5);
  assert.equal(s.cube.face[s.body.head.cell], (f + 3) % 6);
  assert.equal(s.energy, 0); assert.equal(s.world4(0), s.body.head.dout);
  assert.equal(s.dive(), false);
  run(s, 1); assert.equal(s.over, null);
});

test('吃果实：长大、充能、面计数；集满点亮', () => {
  const s = mk(0); s.energy = 0;
  const h = s.body.head, c = s.cube.next(h.cell, h.dout);
  s.items.clear(); s.items.set(c, { kind: 'fruit', face: 2, cell: c, id: 999 });
  s.faces[2].count = s.faces[2].need - 1;
  run(s, 0.3);
  assert.ok(s.faces[2].lit); assert.equal(s.energy, 1);
  assert.ok(s.events.some((e) => e.type === 'light' && e.lit === 1));
  const L = s.body.len; run(s, 1); assert.ok(s.body.len >= L + 1);
});

test('追着尾巴尖走是安全的', () => {
  const s = mk(0); s.items.clear(); s.body.len = 3; s.body.pending = 0; s._mark();
  for (const k of [1, 2, 3, 0, 1, 2, 3, 0]) { s.press(k); const id = s.body.head.id; while (s.body.head.id === id && !s.over) s.tick(DT); }
  assert.equal(s.over, null);
});

test('冰面上不能转弯', () => {
  const s = mk(0); s.items.clear(); s.ice[s.body.head.cell] = 1; const d = s.body.head.dout;
  s.press(1); s.tick(DT); assert.equal(s.body.head.dout, d); assert.equal(s.queue.length, 1);
  run(s, 0.3); assert.equal(s.queue.length, 0);
});

test('同一天的每日挑战：每个面的果实顺序与先吃哪个面无关', () => {
  const a = mk(1, { seed: 77 }), b = mk(1, { seed: 77 });
  assert.deepEqual(a.order.map((o) => o.cells.slice(0, 9)), b.order.map((o) => o.cells.slice(0, 9)));
  assert.deepEqual([...a.solid], [...b.solid]);
});

test('禅模式咬到自己只会断尾', () => {
  const s = new Sim({ world: worldAt(0), seed: 2, mode: 'zen' }); s.items.clear(); s.body.pending = 20;
  run(s, 5); const before = s.body.len; assert.ok(before > 15);
  for (const k of [1, 2, 3]) { s.press(k); const id = s.body.head.id; while (s.body.head.id === id) s.tick(DT); }
  run(s, 1.5); assert.equal(s.over, null); assert.ok(s.body.len < before);
});



// ------------------------------------------------------------------ 命、道具和新机关
const at = (id, o = {}) => mk(WORLDS.findIndex((w) => w.id === id), o);
const ahead = (s, n = 1) => { let c = s.body.head.cell, d = s.body.head.dout; for (let i = 0; i < n; i++) { const m = s.cube.next(c, d); d = s.cube.turn(c, d); c = m; } return c; };

test('有备用命时撞上去不会结束：掉一条命、短一截、撞碎石头继续走', () => {
  const s = mk(0, { lives: 1 }); s.body.len = 12; s.runeT = 99; const c = ahead(s); s.solid[c] = 1;
  run(s, 1); assert.equal(s.over, null); assert.equal(s.lives, 0); assert.equal(s.solid[c], 0); assert.ok(s.effects.star > 0); assert.ok(s.events.some((e) => e.type === 'hurt'));
  s.effects.star = 0.001; run(s, 0.1); s.solid[ahead(s)] = 1; run(s, 1); assert.equal(s.over, 'dead');
});
test('无敌到点时头正压在自己身上，会多宽限一会儿，但不能无限赖着', () => {
  const s = mk(0); s.effects.star = 0.05; s.body.cells[3].cell = s.body.head.cell; s._inside = () => true; run(s, 0.5); assert.ok('star' in s.effects); run(s, 1); assert.ok(!('star' in s.effects));
});
test('生命道具加一条命，最多三条；每层只掉一颗；每日挑战不掉', () => {
  const s = mk(0, { lives: 1 }); s._take({ kind: 'rune', rune: 'heart', cell: 0 }, 0); assert.equal(s.lives, 2); assert.equal(s.hearts, 0);
  assert.equal(mk(0, { mode: 'daily' }).hearts, 0); s.lives = 3; s._take({ kind: 'rune', rune: 'heart', cell: 0 }, 0); assert.equal(s.lives, 3);
});
test('甲虫从不主动走进蛇头两步以内，撞上算死，穿心落地能震死', () => {
  let steps = 0;
  for (let seed = 1; seed <= 8; seed++) { const s = at('hollow', { seed }); run(s, 25, () => { drive(s, 1); s.events.length = 0; const was = new Map(s.bugs.map((g) => [g, g.cell])), near = s.cube.dist(s.body.head.cell, null, 2), f = s._tickBugs; s._tickBugs = function (dt) { s._tickBugs = f; f.call(this, dt); for (const g of this.bugs) if (was.has(g) && was.get(g) !== g.cell) { steps++; assert.ok(near[g.cell] < 0); } }; }); }
  assert.ok(steps > 400, `甲虫走了 ${steps} 步`);
  const s = at('hollow'); const g = s.bugs[0]; g.cell = g.from = ahead(s); g.t = -99; s._mark(); run(s, 1); assert.equal(s.why, 'bug');
  const q = at('hollow'), t = q.diveTarget().cell, h = q.bugs[0]; h.cell = h.from = q.cube.next(t, q.cube.face[t] % 3 === 0 ? 1 : 0); h.t = -99; q._mark(); const n = q.bugs.length; q.dive(); run(q, 0.4); assert.ok(q.stats.dives === 1 && !q.bugs.includes(h), `${n} → ${q.bugs.length}`);
});
test('落雷先预警再劈：劈中身体断尾，劈中头才算死', () => {
  const s = at('storm'); s.body.len = 4; s.runeT = 99; s.boltT = 0; s.tick(DT); assert.equal(s.bolts.length, 1); assert.ok(s.bolts[0].t > 1.2);
  const q = at('storm'); q.boltT = 99; q.solid.fill(0); run(q, 2); q.body.pending = 12; run(q, 5); const len = q.body.len, c = q.body.cells[7].cell; q.bolts = [{ cell: c, cells: [c], t: 0.001 }]; q.tick(DT); assert.equal(q.over, null); assert.ok(q.body.len < len && q.body.len >= 3);
  const d = at('storm'), h = d.body.head.cell; d.bolts = [{ cell: h, cells: [h], t: 0.001 }]; d.tick(DT); assert.equal(d.why, 'bolt');
});
test('雷雨的明暗只跟时间走，一轮 14 秒里亮着的不少于一半', () => {
  const s = at('storm'); let lit = 0; for (let t = 0; t < 14; t += 0.1) { s.time = t; assert.ok(s.light >= 0 && s.light <= 1); lit += s.light > 0.5; } assert.ok(lit >= 70 && lit < 90, String(lit)); assert.equal(at('garden').light, 1);
});
test('传送带强制转向，带上按键无效，出来才生效；迎着箭头只是穿过', () => {
  const s = mk(0); const c = ahead(s), r = s.right; s.belt[c] = r; while (s.body.head.cell !== c) s.tick(DT); assert.equal(s.body.head.dout, r); s.press(0); s.tick(DT); assert.equal(s.body.head.dout, r);
  const q = mk(0), m = ahead(q); q.belt[m] = opp(q.body.head.dout); const d = q.body.head.dout; while (q.body.head.cell !== m) q.tick(DT); assert.equal(q.body.head.dout, d);
});
test('毒菇让身体变长、断连击，磁石不吸它；无敌时吃掉反而加分', () => {
  const s = mk(0); s.items.clear(); s.combo = 5; s.comboT = 9; s.effects.magnet = 5; const c = ahead(s, 2); s._put(c, { kind: 'spore' }); while (s.body.head.cell !== ahead({ cube: s.cube, body: { head: s.body.head } }, 0) || s.items.size) { s.tick(DT); if (s.body.head.cell === c) break; }
  assert.equal(s.body.head.cell, c); assert.equal(s.combo, 0); assert.ok(s.body.pending + s.body.grow >= 4);
  const q = mk(0); q.effects.star = 5; const before = q.score; q._take({ kind: 'spore', cell: 0 }, 0); assert.ok(q.score > before); assert.equal(q.body.pending, 0);
});
test('涨潮：底面会被淹、顶面不会；憋气用完才淹死，出水马上恢复', () => {
  const s = at('tide'); s.time = 12; const y = s.waterY(); for (let c = 0; c < s.cube.count; c++) { const f = s.cube.face[c]; if (f === 4) assert.ok(s.under(c, y)); if (f === 1) assert.ok(!s.under(c, y)); } s.time = 2; assert.equal(s.tideAt(), 0);
  const q = at('tide'); q.solid.fill(0); q.time = 11; q.tideAt = () => 1; q.under = () => true; for (const t of [4, 2]) { q.items.clear(); q.body.head; let n = 0; while (n++ < t / DT && !q.over) { q.occ.fill(0); q.tick(DT); } if (t === 4) { assert.equal(q.over, null); assert.ok(q.air < 1.5); } } assert.equal(q.why, 'drown');
});
test('魔方扭转：不碰蛇，石头果实一个不多一个不少，格子互不重叠', () => {
  let turns = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = at('rubik', { seed }); s.runeT = 1e9; const rocks = s.solid.reduce((a, b) => a + b, 0), turn = s._turnSlab;
    s._turnSlab = function (w) { const body = this.body.cells.map((e) => e.cell).join(), n = this.items.size, kinds = [...this.items.values()].map((i) => i.id).sort().join(); turn.call(this, w); turns++; assert.equal(this.body.cells.map((e) => e.cell).join(), body); assert.equal(this.items.size, n); assert.equal([...this.items.values()].map((i) => i.id).sort().join(), kinds); assert.equal(this.solid.reduce((a, b) => a + b, 0), rocks); for (const [c, i] of this.items) { assert.equal(i.cell, c); assert.ok(!this.solid[c] && !(this.occ[c] & 3)); } };
    run(s, 60, () => { drive(s, 1); s.events.length = 0; });
  }
  assert.ok(turns > 12, `转了 ${turns} 次`);
});

// ---------------------------------------------------------------- 3.2：越到后面越凶
const light = (s, n) => { for (let f = 0; f < n; f++) { s.faces[f].lit = true; s.faces[f].count = s.faces[f].need; } s._heat = s.heat; };
test('大潮淹掉五个面：第二次涨潮起只有一面露在水上，朝向每次会变，而且提前 3 秒预警', () => {
  const dry = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const s = at('tide', { seed }); s.solid.fill(0); let warned = -1;
    for (let i = 0; i < 60 / DT; i++) {
      s.occ.fill(0); s.items.clear(); s.body.len = 3; s.body.pending = 0; s.air = 4.5; s.over = null; s.tick(DT);
      for (const e of s.events.splice(0)) if (e.type === 'tide') { warned = s.time; if (e.sea.i === 0) assert.equal(e.sea.big, false, '第一次是小潮'); else assert.equal(e.sea.big, true); }
      if (s.tideAt() > 0.999 && s.sea.big) {
        const y = s.waterY(), up = s.cube.cells.map((l) => l.filter((c) => !s.under(c, y)).length); assert.equal(up.filter((n) => n > 0).length, 1, '只剩一面'); assert.equal(up[s.isle], s.cube.cells[s.isle].length, '那一面整面都是干的');
        dry.add(s.isle); assert.ok(s.time - warned > 5, `从预警到涨满 ${s.time - warned}`);
      }
    }
  }
  assert.ok(dry.size >= 4, [...dry].join());
});
test('虚空的洞要 14 秒才长回来，后期 24 秒', () => {
  for (const [lit, want] of [[0, 14], [5, 24]]) {
    const s = at('void'); light(s, lit); const c = s.body.cells[s.body.len].cell; let t0 = -1, t1 = -1;
    for (let i = 0; i < 40 / DT && t1 < 0; i++) { s.items.clear(); s.occ.fill(0); s.solid.fill(0); s.over = null; s.effects.star = 9; if (t0 >= 0) s.body.t = 0; s.tick(DT); for (const e of s.events.splice(0)) { if (e.type === 'fall' && e.cell === c && t0 < 0) t0 = s.time; if (e.type === 'regrow' && e.cell === c) t1 = s.time; } }
    assert.ok(t0 >= 0 && Math.abs(t1 - t0 - want) < 1.2, `点亮 ${lit} 面：洞开了 ${(t1 - t0).toFixed(1)} 秒`);
  }
});
test('魔方越转越勤，点亮两面后会两层一起转；格子一一对应，不丢不重', () => {
  const count = (lit) => { const s = at('rubik'); let n = 0, two = 0; for (let i = 0; i < 60 / DT; i++) { light(s, lit); s.over = null; s.effects.star = 9; if (i % 30 === 0) drive(s, 1); if (s.twist) { if (s.twist.layers === 2) two++; const m = s.twist.map; assert.deepEqual([...m.keys()].sort((a, b) => a - b), [...m.values()].sort((a, b) => a - b)); } s.tick(DT); n += s.events.splice(0).filter((e) => e.type === 'twist').length; } return [n, two]; };
  const [a, a2] = count(0), [b, b2] = count(4); assert.ok(a >= 8 && b > a, `前期 ${a} 次/分，后期 ${b} 次/分`); assert.equal(a2, 0); assert.ok(b2 > 0);
});
test('每点亮一面机关升级：冒新石头、冰面变大、传送带反转；新石头不贴着蛇、不压果实、不堵死路', () => {
  const rise = (id) => { const s = at(id, { seed: 9 }); let n = 0; for (let k = 0; k < 5; k++) { light(s, k + 1); s._escalate(); const near = s.cube.dist(s.body.head.cell, null, 6); for (const e of s.events.splice(0)) if (e.type === 'rise') for (const c of e.cells) { n++; assert.ok(near[c] < 0, '离蛇头太近'); assert.ok(!s.items.has(c), '压住道具'); } } const open = []; for (let c = 0; c < s.cube.count; c++) if (!s.solid[c]) open.push(c); const d = s.cube.dist(open[0], (c) => !!s.solid[c]); assert.ok(open.every((c) => d[c] >= 0), '有格子走不到'); return n; };
  for (const id of ['dunes', 'frost', 'forge', 'ring', 'cross']) assert.ok(rise(id) > 0, id);
  const s = at('temple'), was = s.belt.slice(); light(s, 1); s._escalate(); for (let c = 0; c < was.length; c++) assert.equal(s.belt[c], was[c] < 0 ? -1 : opp(was[c])); assert.ok(s.events.some((e) => e.type === 'flip'));
});
