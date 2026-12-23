// 自动驾驶：标题画面的演示蛇，也是平衡测试里的"玩家"。
import { opp } from './topo.js';

/** 选一个屏幕方向按下去；skill 0..1，越低越容易犯错 */
export function drive(sim, skill = 1, rand = Math.random) {
  const b = sim.body, h = b.head, cube = sim.cube;
  if (sim.ice[h.cell] || b.turned || b.t > 0.4 || b.botAt === h.id) return;
  b.botAt = h.id;
  const len = b.solidLen;
  const bad = (c) => !!sim.danger(c) || sim.lavaState(c) > 0 || (sim.crack[c] > 0);
  const goals = [...sim.items.values()].map((i) => i.cell);
  const field = cube.dist(goals, bad);
  const tail = b.cells[Math.min(len, b.cells.length - 1)].cell;
  let best = -1, bs = -1e9;
  for (let s = 0; s < 4; s++) {
    const d = sim.world4(s);
    if (d === opp(h.din)) continue;
    let m = cube.next(h.cell, d), md = cube.turn(h.cell, d);
    if (bad(m)) continue;
    // 冰面会一路滑到底，要看滑出去之后的格子
    let slide = 0, dead = false;
    while (sim.ice[m] && slide++ < 12) { const q = cube.next(m, md); md = cube.turn(m, md); if (bad(q)) { dead = true; break; } m = q; }
    if (dead) continue;
    const room = cube.dist(m, bad, 14);
    let n = 0; for (let i = 0; i < room.length; i++) n += room[i] >= 0;
    const canTail = cube.dist(m, (c) => bad(c) && c !== tail, 40)[tail] >= 0;
    let v = -(field[m] < 0 ? 80 : field[m]) + (n < len + 6 ? -120 : 0) + (canTail ? 6 : 0) + (d === h.din ? 0.4 : 0);
    v += (1 - skill) * (rand() - 0.5) * 30;
    if (v > bs) { bs = v; best = s; }
  }
  if (best >= 0) { if (sim.world4(best) !== h.dout) sim.press(best); }
  else if (sim.energy >= 3) sim.dive();
}
