// 让机器人真的把每一层打通。比较慢，和规则测试分开，可以并行跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, rng } from '../src/sim.js';
import { WORLDS, worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';

const DT = 1 / 120;
const run = (s, sec, f) => { for (let i = 0; i < sec / DT && !s.over; i++) { f && f(s, i); s.tick(DT); } };

for (let w = 0; w < WORLDS.length; w++) test(`AI 能通关第 ${w + 1} 层「${WORLDS[w].zh}」，内部数组始终一致`, () => {
  {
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
    const s = new Sim({ world: worldAt(WORLDS.findIndex((w) => w.rival)), seed });
    run(s, 40, () => {
      drive(s, 1); s.events.length = 0;
      const r = s.rival, w = r?.wait || 0, near = r && s.cube.dist(s.body.head.cell, null, 3), was = r?.head.cell;
      if (r) { const tick = s._tickRival; s._tickRival = function (dt) { tick.call(this, dt); if (this.rival === r && r.head.cell !== was) { moves++; const d = near[r.head.cell]; if (d >= 0 && d < 3) { waited++; assert.equal(w, 9, `离头 ${d} 步却没有等`); } } s._tickRival = tick; }; }
    });
  }
  assert.ok(moves > 200, `影蛇走了 ${moves} 步`); assert.ok(waited < moves * 0.2, `${waited}/${moves}`);
});
