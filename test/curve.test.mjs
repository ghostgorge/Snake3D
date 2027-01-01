// 难度曲线：改了关卡参数之后，防止再出现某一层突然变难。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, rng } from '../src/sim.js';
import { WORLDS, worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';


test('难度：相邻两层之间没有断崖（普通玩家机器人，固定种子）', () => {
  const rate = WORLDS.map((_, w) => { let bad = 0, t = 0; for (let g = 0; g < 14; g++) { const r = rng(g * 977 + w * 31 + 7), s = new Sim({ world: worldAt(w), seed: g * 101 + w }); while (!s.over && s.time < 120) { drive(s, 0.6, r); s.tick(1 / 60); s.events.length = 0; } t += s.time; bad += s.over === 'dead'; } return bad / t * 60; });
  assert.ok(rate[1] < 0.8, `第 2 层每分钟失误 ${rate[1].toFixed(2)}，旧版是 1.20`); assert.ok(Math.max(...rate) < 1.2, rate.map((x) => x.toFixed(2)).join(' '));
});
