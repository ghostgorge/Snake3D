// 详情页：完整玩法。首页、对局、暂停、结算、皮肤都直接画在场景里，没有弹窗。
import { HUES, WORLDS, RUNES } from '../../src/worlds.js';
const NET = [[null, 1, null, null], [3, 2, 0, 5], [null, 4, null, null]], COMBO = 6.5;
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const WHY = { self: '咬到了自己', rock: '撞上了石头', lava: '被岩浆烫到了', hole: '踩空掉了下去', rival: '撞上了影蛇' };

export function createDetail(app) {
  const { game, hud, stage, audio, save, persist, F, C, net, pops, shout, moving, SKINS, drawIcon, face, dayNumber } = app;
  let page = '', key = '', ptr = null, need = '', faces = new Map(), icons = new Map(), since = 0;
  const ink = () => game.sim.world.ink, edge = () => (game.sim.world.dark ? C.DARK : ink()), click = (f) => () => { audio.start(); audio.play('ui'); f(); hud.dirty = true; };
  const avatar = (s) => { let c = faces.get(s.id); if (!c) { c = face(s, 160); faces.set(s.id, c); } return c; };
  const rune = (k) => { let c = icons.get(k); if (!c) { c = document.createElement('canvas'); c.width = c.height = 64; const i = document.createElement('canvas'); i.width = i.height = 64; const g = c.getContext('2d'); g.fillStyle = '#' + RUNES[k].color.toString(16).padStart(6, '0'); g.fillRect(0, 0, 64, 64); drawIcon(i.getContext('2d'), k, 64, '#17323a'); g.drawImage(i, 0, 0); icons.set(k, c); } return c; };
  const title = (s, y, size = 88, w = hud.band(y - size / 2, y + size / 2).w) => { for (const o of [9, 5]) hud.text(s, 360, y + o, size, { font: F.disp, color: edge(), stroke: 12, line: edge(), max: w }); hud.text(s, 360, y, size, { font: F.disp, color: '#fff', stroke: 12, line: edge(), max: w }); };

  function home() {
    const { safe, H } = hud, dark = game.sim.world.dark, sub = dark ? '#fff' : ink(), y = safe.t + 90; title('立方之蛇', y, 150); hud.text('爬遍六个面，把整个立方体点亮', 360, y + 116, 34, { color: sub, max: hud.band(y + 90, y + 140).w });
    const max = Math.min(save.stats.world, WORLDS.length), rows = max > 1 ? 104 : 0, best = save.best.climb ? 54 : 0, h = 118 + 34 + rows + 128 + best, y0 = safe.b - h - 10, b = hud.band(y0, safe.b), w = Math.min(560, b.w), x = 360 - w / 2;
    hud.tile('play', x, y0, w, 112, click(() => game.start('climb')), { gold: true, label: '开始', size: 62, font: F.disp }); let yy = y0 + 150;
    if (max > 1) { const s = (w - 5 * 8) / 6; for (let i = 0; i < 6; i++) { const on = i < max, me = i === save.start, xx = x + i * (s + 8), g = hud.g; g.save(); g.globalAlpha = me ? 1 : on ? 0.34 : 0.14; hud.box(xx, yy, s, 80, 18, me ? ink() : '#fff'); g.restore(); hud.text(on ? String(i + 1) : '·', xx + s / 2, yy + 42, 36, { font: F.num, color: me ? (dark ? '#17323a' : '#fff') : sub, alpha: on ? 1 : 0.5 }); if (on) hud.hits.push({ id: 'f' + i, x: xx, y: yy - 4, w: s + 8, h: 88, fn: click(() => { save.start = i; persist('start'); game.demo(i); }) }); } yy += rows; }
    const c = (w - 36) / 3, d = save.daily[dayNumber()], fresh = SKINS.filter((s) => s.need && save.owned.includes(s.id) && !save.seen['skin-' + s.id]).length;
    hud.tile('daily', x, yy, c, 118, click(() => game.start('daily')), { icon: 'daily', label: '今日立方', size: 30, tag: d?.win ? '完成' : '新' });
    hud.tile('skins', x + c + 18, yy, c, 118, click(() => { page = 'skins'; need = ''; for (const s of SKINS) if (save.owned.includes(s.id)) save.seen['skin-' + s.id] = 1; persist(); }), { icon: 'skins', label: '皮肤', size: 30, tag: fresh ? String(fresh) : '' });
    hud.tile('zen', x + (c + 18) * 2, yy, c, 118, click(() => game.start('zen')), { icon: 'zen', label: '禅', size: 30 });
    if (best) hud.text(`最高分 ${save.best.climb}`, 360, yy + 160, 30, { color: sub });
  }

  function play() {
    const { safe } = hud, sim = game.sim, T = safe.t + 14, b = hud.band(T, T + 150), dark = ink();
    hud.text(String(Math.round(game.shown)), b.l + 4, T + 34, 72, { font: F.num, color: dark, align: 'left', max: 180 });
    if (sim.combo > 1) { const g = hud.g; g.save(); g.globalAlpha = 0.2; hud.box(b.l + 4, T + 78, 150, 38, 12, dark); g.restore(); const k = Math.max(0, Math.min(1, sim.comboT / COMBO)); if (k > 0.05) hud.box(b.l + 4, T + 78, 150 * k, 38, 12, C.GOLD); hud.text(`连击 ×${sim.mult}`, b.l + 16, T + 98, 27, { align: 'left' }); }
    Object.keys(sim.effects).forEach((k, i) => { const y = T + 130 + i * 56, s = `${RUNES[k].zh} ${Math.ceil(sim.effects[k])}`; hud.box(b.l + 4, y, hud.measure(s, 27) + 68, 48, 14, C.PAPER); hud.g.drawImage(rune(k), b.l + 9, y + 6, 36, 36); hud.text(s, b.l + 54, y + 25, 27, { align: 'left' }); });
    net(hud, sim, 360, T, 46, Math.floor(hud.t * 4) % 2);
    if (game.state === 'play' || game.state === 'intro') {
      hud.tile('pause', b.r - 88, T, 84, 80, click(() => game.pause()), { icon: 'pause' });
      const R = 78, cy = safe.b - R - 26, ready = sim.energy >= 3, { g } = hud, p = ready ? 1 + 0.04 * Math.sin(hud.t * 5.7) : 1;
      if (ready) { g.beginPath(); g.arc(360, cy, R * 0.86 * p, 0, 7); g.fillStyle = C.GOLD; g.fill(); }
      g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.save(); g.beginPath(); g.arc(360, cy, R * p, -Math.PI / 2 + i * 2.094 + 0.18, -Math.PI / 2 + (i + 1) * 2.094 - 0.18); g.lineWidth = 13; g.strokeStyle = ready ? C.GOLD2 : dark; g.globalAlpha = ready || i < sim.energy ? 1 : 0.25; g.stroke(); g.restore(); }
      g.save(); g.globalAlpha = ready ? 1 : 0.4; g.lineWidth = 11; g.lineJoin = 'round'; g.strokeStyle = ready ? C.DARK : dark; g.beginPath(); g.moveTo(360, cy - 36); g.lineTo(360, cy + 26); g.moveTo(338, cy + 6); g.lineTo(360, cy + 28); g.lineTo(382, cy + 6); g.stroke(); g.restore();
      hud.text('穿心', 360, cy + 52, 25, { color: ready ? C.DARK : dark });
      hud.hit('dive', 360 - R, cy - R, R * 2, R * 2, null);
      const tip = game.intro, y = cy - R - 40;
      if (tip) { const w = Math.min(hud.band(y - 200, y).w, Math.max(400, hud.measure(tip.tip, 32) + 80)); hud.box(360 - w / 2, y - 186, w, 186, 34, C.DARK); hud.text(tip.head, 360, y - 150, 28, { color: C.GOLD, max: w - 40 }); hud.text(tip.name, 360, y - 96, 64, { font: F.disp, color: '#fff', max: w - 40 }); hud.text(tip.tip, 360, y - 36, 32, { color: '#fff', max: w - 40 }); }
      else { const s = !save.seen.turn ? '滑动屏幕转向，手指不用抬起' : !save.seen.light && !sim.faces.some((f) => f.lit) ? '吃满一个面的果实，把它点亮' : !save.seen.dive && ready ? '轻点屏幕，从立方体对面钻出来' : ''; if (s) { const w = Math.min(hud.band(y - 80, y).w, hud.measure(s, 32) + 60); hud.box(360 - w / 2, y - 72, w, 72, 22, C.DARK); hud.text(s, 360, y - 35, 32, { color: '#fff', max: w - 30 }); } }
    }
    pops(hud, game); shout(hud, game, T + 290);
  }

  function paused() {
    const { safe } = hud, y0 = safe.b - 430, b = hud.band(y0, safe.b), w = Math.min(560, b.w), x = 360 - w / 2; title('暂停', safe.t + 240, 110);
    hud.text('滑动转向　轻点穿心', 360, safe.t + 330, 34, { color: '#fff', stroke: 10 });
    hud.tile('calm', x, y0, w, 88, click(() => { save.calm = !save.calm; stage.calm = save.calm; persist('calm'); }), { label: `减少镜头晃动：${save.calm ? '开' : '关'}`, size: 34 });
    hud.tile('go', x, y0 + 120, w, 112, click(() => game.resume()), { gold: true, label: '继续', size: 58, font: F.disp });
    hud.tile('re', x, y0 + 268, w / 2 - 10, 96, click(() => game.start(game.mode)), { label: '重新开始' }); hud.tile('home', 360 + 10, y0 + 268, w / 2 - 10, 96, click(() => game.home()), { label: '回首页' });
  }

  function result() {
    const r = game.result, { safe, g } = hud, un = r.unlocked.length ? 96 : 0, y0 = safe.b - 560 - un, b = hud.band(y0, safe.b), w = Math.min(600, b.w), x = 360 - w / 2, dark = game.sim.world.dark;
    title(r.win ? '全部点亮！' : WHY[r.why] || '', safe.t + 80, 92); hud.text(r.mode === 'daily' ? `今日立方 #${r.day}` : r.mode === 'zen' ? '禅' : `第 ${r.floor} 层 · ${r.world}`, 360, safe.t + 158, 32, { color: dark ? '#fff' : ink() });
    hud.box(x, y0 + 8, w, 290 + un, 34, C.EDGE); hud.box(x, y0, w, 290 + un, 34, C.PAPER);
    hud.text(String(r.score), x + 34, y0 + 74, 108, { font: F.num, align: 'left', max: w * 0.5 });
    const s = r.record ? '新纪录' : `最高分 ${r.best}`; if (r.record) { const tw = hud.measure(s, 32) + 36; hud.box(x + 34, y0 + 132, tw, 52, 26, C.GOLD); hud.text(s, x + 34 + tw / 2, y0 + 159, 32); } else hud.text(s, x + 36, y0 + 158, 32, { align: 'left', color: '#51666b' });
    NET.forEach((row, i) => row.forEach((f, j) => { if (f !== null) hud.box(x + w - 34 - 4 * 48 + j * 48, y0 + 34 + i * 48, 43, 43, 9, r.lit[f] ? HUES[f].css : '#dfe5e1'); }));
    [['长度', r.len], ['最高连击', r.combo], ['用时', mmss(r.time)]].forEach(([k, v], i) => { const cx = x + 34 + i * (w - 60) / 3; hud.text(k, cx, y0 + 214, 28, { align: 'left', color: '#51666b' }); hud.text(String(v), cx, y0 + 256, 42, { align: 'left', font: F.num }); });
    if (un) { hud.box(x + 24, y0 + 290, w - 48, 76, 20, '#e4f5d6'); g.drawImage(avatar(r.unlocked[0]), x + 36, y0 + 294, 68, 68); hud.text(`解锁皮肤：${r.unlocked.map((u) => u.zh).join('、')}`, x + 118, y0 + 329, 32, { align: 'left', max: w - 160 }); }
    const y = y0 + 330 + un; hud.tile('go', x, y, w, 108, click(() => game.start(game.mode)), { gold: true, label: '再来一次', size: 56, font: F.disp }); hud.tile('home', x, y + 138, w, 84, click(() => game.home()), { label: '回首页' });
  }

  function skins() {
    const { safe, g } = hud, y0 = safe.b - 590, b = hud.band(y0, safe.b), w = Math.min(620, b.w), x = 360 - w / 2, c = (w - 3 * 14) / 4; title('皮肤', safe.t + 80, 100);
    SKINS.forEach((s, i) => { const own = save.owned.includes(s.id), me = save.skin === s.id, xx = x + (i % 4) * (c + 14), yy = y0 + Math.floor(i / 4) * 196; hud.hits.push({ id: 's' + i, x: xx, y: yy, w: c, h: 182, fn: click(() => { if (own) { save.skin = s.id; persist('skin'); stage.snake.setSkin(s); need = ''; } else need = `${s.need.zh}（${Math.min(save.stats[s.need.stat], s.need.n)}/${s.need.n}）`; }) });
      hud.box(xx, yy + 7, c, 176, 26, me ? C.GOLD2 : C.EDGE); hud.box(xx, yy, c, 176, 26, me ? C.GOLD : C.PAPER); g.save(); if (!own) g.globalAlpha = 0.22; g.drawImage(avatar(s), xx + c / 2 - 54, yy + 14, 108, 108); g.restore(); hud.text(s.zh, xx + c / 2, yy + 148, 30, { alpha: own ? 1 : 0.55 }); });
    hud.text(need || '点一下换上，灰色的还没解锁', 360, y0 + 424, 32, { color: '#fff', stroke: 10, max: w }); hud.tile('ok', x, y0 + 464, w, 104, click(() => { page = ''; }), { gold: true, label: '好了', size: 54, font: F.disp });
  }

  const now = () => (page && game.state === 'title' ? page : ['title', 'paused', 'result'].includes(game.state) ? game.state : 'play');
  return {
    mount() { page = ''; ptr = null; key = ''; stage.sy = null; stage.far = null; game.toDetail(); },
    unmount() { ptr = null; if (game.state === 'title') page = ''; },
    layout() {},
    update(dt) {
      since += dt; const s = game.sim, n = now(); if (n !== 'title' && page && game.state !== 'title') page = '';
      let k = `${n}|${game.state}|${s.score}|${hud.down}|${save.skin}`; if (n === 'play') { k += `|${s.face}|${s.up}|${s.items.size}|${s.energy}|${!!game.intro}`; if ((s.combo > 1 || s.energy >= 3 || Object.keys(s.effects).length || moving(game)) && since > 0.045) { since = 0; hud.dirty = true; } }
      if (k !== key) { key = k; hud.dirty = true; }
    },
    draw() { ({ title: home, skins, paused, result, play })[now()](); },
    onPointer(type, px, py, id) {
      if (type === 'pointerdown') { if (ptr) return; const h = hud.at(px, py); if (h?.id === 'dive') { game.dive(); hud.dirty = true; return; } ptr = { id, x: px, y: py, sx: px, sy: py, t: performance.now(), h: h?.id, moved: false }; if (h) { hud.down = h.id; hud.dirty = true; } return; }
      if (!ptr || id !== ptr.id) return;
      if (type === 'pointermove') { if (ptr.h) return; const dx = px - ptr.x, dy = py - ptr.y, d = Math.hypot(dx, dy); if (d > 10) ptr.moved = true; if (d < 24) return; if (game.state === 'play' || game.state === 'intro') game.sim.press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); ptr.x = px; ptr.y = py; return; }
      const p = ptr; ptr = null; hud.down = null; hud.dirty = true; if (type === 'pointercancel') return;
      if (p.h) { const h = hud.at(px, py); if (h?.id === p.h) h.fn?.(); return; }
      if (!p.moved && performance.now() - p.t < 280 && hud.free(px, py)) game.dive();
    },
  };
}
