// 难度曲线：改了关卡参数之后，防止再出现某一层突然变难。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, rng } from '../src/sim.js';
import { WORLDS, worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';


// 固定种子，所以结果每次一样。"熟手"偶尔看错一步，"满分"从不看错，用来确认死亡来自失误而不是运气。
const rate = (w, skill, n) => { let win = 0; for (let g = 0; g < n; g++) { const r = rng(g * 977 + w * 31 + 7), s = new Sim({ world: worldAt(w), seed: g * 101 + w }); while (!s.over && s.time < 200) { drive(s, skill, r); s.tick(1 / 60); s.events.length = 0; } win += s.over === 'win'; } return win / n; };
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, pct = (a) => a.map((x) => Math.round(x * 100)).join(' ');

test('难度一路往上：把十九层切成四段，熟手的通关率一段比一段低，第二层不再是门槛', () => {
  const r = WORLDS.map((_, w) => rate(w, 0.85, 24)), part = [r.slice(0, 5), r.slice(5, 10), r.slice(10, 15), r.slice(15)].map(avg);
  for (let i = 1; i < 4; i++) assert.ok(part[i] < part[i - 1], `${pct(part)} ｜ ${pct(r)}`);
  assert.ok(part[0] > 0.7 && part[3] < 0.5, `${pct(part)} ｜ ${pct(r)}`); assert.ok(r[1] >= avg(r.slice(4, 8)) - 0.05, `第 2 层 ${pct(r)}`);
});
