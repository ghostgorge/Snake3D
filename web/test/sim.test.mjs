import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, LATE, DIVE_COST, rng } from '../src/sim.js';
import { WORLDS, worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';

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

test('AI 能通关全部六层，长度与内部数组始终一致', () => {
  for (let w = 0; w < WORLDS.length; w++) {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = new Sim({ world: worldAt(w), seed });
      run(s, 240, (q) => { drive(q, 1); assert.ok(q.body.cells.length >= Math.min(q.body.len + 1, q.body.serial)); q.events.length = 0; });
      if (s.over === 'win') wins++;
    }
    assert.ok(wins >= 3, `${WORLDS[w].zh} 六局只赢 ${wins} 局`);
  }
});

test('影蛇不会突然钻到玩家脸前：三步之内必须先停下等', () => {
  let moves = 0, waited = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = mk(4, { seed });
    run(s, 40, () => {
      drive(s, 1); s.events.length = 0;
      const r = s.rival, w = r?.wait || 0, near = r && s.cube.dist(s.body.head.cell, null, 3), was = r?.head.cell;
      if (r) { const tick = s._tickRival; s._tickRival = function (dt) { tick.call(this, dt); if (this.rival === r && r.head.cell !== was) { moves++; const d = near[r.head.cell]; if (d >= 0 && d < 3) { waited++; assert.equal(w, 9, `离头 ${d} 步却没有等`); } } s._tickRival = tick; }; }
    });
  }
  assert.ok(moves > 200, `影蛇走了 ${moves} 步`); assert.ok(waited < moves * 0.2, `${waited}/${moves}`);
});
