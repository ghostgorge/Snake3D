// 两个场景共用的画法：六面罗盘、飘字、大字提示
import { opp } from '../src/topo.js';
import { HUES } from '../src/worlds.js';
import { F, C } from './hud.js';
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2); };

/** 以当前面为中心展开，上下左右就是往那边会翻到的面，最右边是正对面 */
export function net(hud, sim, cx, y, cell = 46, blink = 0) {
  const f = sim.face, gap = 5, x0 = cx - (cell * 5 + gap * 4) / 2, ink = sim.world.ink, { g } = hud;
  const gold = new Set(); for (const i of sim.items.values()) if (i.kind === 'gold') gold.add(sim.cube.face[i.cell]);
  for (const [k, r, c] of [[sim.up, 0, 1], [opp(sim.right), 1, 0], [f, 1, 1], [sim.right, 1, 2], [opp(sim.up), 2, 1], [opp(f), 1, 4]]) {
    const q = sim.faces[k], x = x0 + c * (cell + gap), yy = y + r * (cell + gap);
    if (k === f) hud.box(x - 5, yy - 5, cell + 10, cell + 10, 15, ink);
    if (q.lit) hud.box(x, yy, cell, cell, 11, HUES[k].css); else { if (k === f) hud.box(x, yy, cell, cell, 11, sim.world.sky[0]); g.save(); g.globalAlpha = 0.46; hud.box(x, yy, cell, cell, 11, ink); g.restore(); }
    if (gold.has(k)) { g.beginPath(); g.arc(x + cell / 2, yy + cell / 2, blink ? 10 : 7, 0, 7); g.fillStyle = C.GOLD; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); }
    else if (!q.lit) { const n = q.need - q.count; for (let i = 0; i < n; i++) { const two = n > 2, px = x + cell / 2 + (n === 1 ? 0 : two ? (i % 2 ? 9 : -9) * (n === 3 && i === 2 ? 0 : 1) : i ? 9 : -9), py = yy + cell / 2 + (two ? (i > 1 ? 9 : -9) : 0); g.beginPath(); g.arc(px, py, 7.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(px, py, 5.4, 0, 7); g.fillStyle = HUES[k].css; g.fill(); } }
  }
  return y + cell * 3 + gap * 2;
}
export function pops(hud, game) {
  for (const p of game.pops) { const k = p.t / 0.85, a = k < 0.18 ? k / 0.18 : 1 - (k - 0.18) / 0.82; hud.text(p.text, Math.max(70, Math.min(650, p.x / hud.S)), p.y / hud.S - 40 - k * 80, (p.big ? 58 : 42) * (k < 0.18 ? 0.6 + k * 3 : 1.12), { font: F.num, color: '#fff', stroke: 10, alpha: Math.max(0, a) }); }
}
export function shout(hud, game, y) {
  const t = game.toastNow; if (!t) return; const a = t.t < 0.2 ? t.t / 0.2 : t.t > 1.2 ? Math.max(0, 1 - (t.t - 1.2) / 0.3) : 1, s = 0.5 + 0.5 * ease(t.t / 0.24), b = hud.band(y - 60, y + 90);
  hud.text(t.text, 360, y, 92 * s, { font: F.disp, color: t.color, stroke: 20, max: b.w, alpha: a }); if (t.sub) hud.text(t.sub, 360, y + 74, 38 * s, { color: '#fff', stroke: 11, max: b.w, alpha: a });
}
/** 有东西在动，界面层就得重画 */
export const moving = (game) => game.pops.length > 0 || !!game.toastNow || game.shown !== game.sim.score;
