// 自动驾驶：标题画面的演示蛇，也是平衡测试里的"玩家"。
import { opp } from './topo.js';

/** 选一个屏幕方向按下去；skill 0..1，越低越容易犯错 */
export function drive(sim, skill = 1, rand = Math.random) {
  const b = sim.body, h = b.head, cube = sim.cube;
  if (sim.ice[h.cell] || b.turned || b.t > 0.4 || b.botAt === h.id) return;
  b.botAt = h.id;
  // 走神：这一格没看路，直着走。速度越快、天越黑，越容易看漏，和真人一样
  if (skill < 1 && rand() < (1 - skill) * 0.1 * (sim.speed / 4.8) ** 2 * (2.2 - 1.2 * sim.light)) return;
  const len = b.solidLen;
  const bugs = new Set(); for (const g of sim.bugs) { bugs.add(g.cell); bugs.add(cube.next(g.cell, g.dir)); }
  // 涨潮：水下的格子只要游得回岸上就算能走，气量按"回岸要几格"来算
  let shore = null, reach = 0;
  if (sim.tidal) { const dry = []; for (let c = 0; c < cube.count; c++) if (!sim.floods(c) && !sim.solid[c]) dry.push(c); shore = cube.dist(dry, (c) => !!sim.solid[c]); reach = (sim.air - 1.2) * sim.speed; }
  const deep = (c) => !!shore && shore[c] > 0 && shore[c] + 2 > reach, sunk = deep(h.cell) || (!!shore && shore[h.cell] > 0 && shore[h.cell] + 4 > reach);
  const bad = (c) => !!sim.danger(c) || (!sim.effects.star && (sim.lavaState(c) > 0 || sim.crack[c] > 0 || bugs.has(c) || sim.items.get(c)?.kind === 'spore' || (!sunk && deep(c)) || sim.marked(c)));
  let goals = [...sim.items.values()].filter((i) => i.kind !== 'spore').map((i) => i.cell);
  if (sunk) {                                                   // 快被淹了：先往水面上走，攒够能量就直接穿心
    if (sim.energy >= 3 && !sim.floods(cube.anti[h.cell])) return void sim.dive();
    goals = []; for (let c = 0; c < cube.count; c++) if (!sim.floods(c) && !bad(c)) goals.push(c);
  }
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
    while ((sim.ice[m] || sim.belt[m] >= 0) && slide++ < 12) { if (sim.belt[m] >= 0 && sim.belt[m] !== opp(md)) md = sim.belt[m]; const q = cube.next(m, md); md = cube.turn(m, md); if (bad(q)) { dead = true; break; } m = q; }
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
