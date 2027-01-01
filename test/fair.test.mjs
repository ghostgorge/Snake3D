// 公平性：难归难，不能有躲不掉的死法。和曲线测试分开，可以并行跑。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, rng } from '../src/sim.js';
import { WORLDS, worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';


// 固定种子，所以结果每次一样。"熟手"偶尔看错一步，"满分"从不看错，用来确认死亡来自失误而不是运气。
const rate = (w, skill, n) => { let win = 0; for (let g = 0; g < n; g++) { const r = rng(g * 977 + w * 31 + 7), s = new Sim({ world: worldAt(w), seed: g * 101 + w }); while (!s.over && s.time < 200) { drive(s, skill, r); s.tick(1 / 60); s.events.length = 0; } win += s.over === 'win'; } return win / n; };
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, pct = (a) => a.map((x) => Math.round(x * 100)).join(' ');

test('难得公平：从不看错的机器人，每一层都至少能过七成', () => {
  const r = WORLDS.map((_, w) => rate(w, 1, 14)); assert.ok(Math.min(...r) >= 0.7, pct(r)); assert.ok(avg(r) > 0.88, pct(r));
});
