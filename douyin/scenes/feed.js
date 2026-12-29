// 推荐页：刷到就在玩。只用单击：点哪边，蛇就往哪边拐。
import { F, C } from '../hud.js';
import { net, pops, shout, moving } from '../parts.js';

export function createFeed(app) {
  const { game, hud, stage } = app; let ripple = null, key = '', busy = false, busyAt = 0;
  return {
    mount() { busy = false; ripple = null; key = ''; game.toFeed(); this.layout(); },
    unmount() { ripple = null; },
    layout() {          // 立方体放在上方文字和下方按钮之间
      const { safe, H } = hud, top = safe.t + 320, bot = safe.b - 130, mid = (top + bot) / 2; stage.sy = (mid - H / 2) / -H; stage.far = Math.max(1.22, Math.min(1.5, (720 * 1.06) / Math.max(420, bot - top + 90)));
    },
    leave() { if (busy && performance.now() - busyAt < 2500) return; busy = true; busyAt = performance.now(); try { const p = dy.enterDetail?.(); p?.then?.(() => { busy = false; }, () => { busy = false; }); } catch (e) { busy = false; console.warn('[feed] 进入详情失败', e); } },
    onTap(px, py) { ripple = { x: px / hud.S, y: py / hud.S, t: 0 }; game.tap(px, py); },
    update(dt) {
      if (ripple && (ripple.t += dt) > 0.45) ripple = null;
      const s = game.sim, k = `${game.auto}|${s.score}|${s.face}|${s.up}|${s.items.size}|${hud.down}|${Math.floor(hud.t * 2) % 2}`; if (k !== key || ripple || moving(game)) { key = k; hud.dirty = true; }
    },
    draw() {
      const { safe } = hud, sim = game.sim, lit = sim.faces.filter((f) => f.lit).length, y = safe.t + 58, b = hud.band(safe.t, safe.t + 110), ink = sim.world.ink;
      for (const o of [10, 6]) hud.text('立方之蛇', 360, y + o, 104, { font: F.disp, color: ink, stroke: 12, line: ink, max: b.w }); hud.text('立方之蛇', 360, y, 104, { font: F.disp, color: '#fff', stroke: 12, line: ink, max: b.w });
      net(hud, sim, 360, y + 86, 40, Math.floor(hud.t * 4) % 2);
      const by = Math.min(safe.b - 128, hud.H - 200), hb = hud.band(by - 80, by + 126), w = Math.min(480, hb.w);
      hud.text(game.auto ? '点一下，蛇就往那边拐' : lit ? `已点亮 ${lit} / 6 面` : '吃满一个面的果实，把它点亮', 360, by - 40, 34, { color: '#fff', stroke: 10, max: hb.w });
      hud.tile('enter', 360 - w / 2, by, w, 104, () => this.leave(), { gold: true, label: game.held ? (game.held.mode === 'daily' ? '继续今日立方' : game.held.mode === 'zen' ? '继续禅模式' : `继续第 ${game.held.floor + 1} 层`) : game.played ? '接着点亮每个面' : '挑战全部世界', size: 50, font: F.disp });
      if (ripple) { const { g } = hud, q = ripple.t / 0.45; g.save(); g.globalAlpha = 1 - q; g.beginPath(); g.arc(ripple.x, ripple.y, 24 + q * 46, 0, 7); g.lineWidth = 8 * (1 - q) + 2; g.strokeStyle = '#fff'; g.stroke(); g.restore(); }
      pops(hud, game); shout(hud, game, safe.t + 330);
    },
    onPointer(type, px, py) {
      if (type === 'pointerdown') { const h = hud.at(px, py); this.p = { x: px, y: py, h: h?.id, t: performance.now() }; if (h) { hud.down = h.id; hud.dirty = true; } }
      else if (type === 'pointerup') { const p = this.p; this.p = null; hud.down = null; hud.dirty = true; if (!p) return; const h = hud.at(px, py); if (p.h) { if (h?.id === p.h) h.fn(); } else if (Math.hypot(px - p.x, py - p.y) <= 14 && performance.now() - p.t < 700 && hud.free(px, py)) this.onTap(px, py); }
      else if (type === 'pointercancel') { this.p = null; hud.down = null; hud.dirty = true; }
    },
  };
}
