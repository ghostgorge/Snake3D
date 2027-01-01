import { Sim, rng } from './sim.js';
import { WORLDS, CUBES, worldAt, RUNES, HUES } from './worlds.js';
import { SKINS } from './art.js';
import { Stage } from './stage.js';
import { Audio } from './audio.js';
import { UI, touch } from './ui.js';
import { save, persist, L, dayNumber } from './save.js';
import { drive } from './bot.js';
import { canFull, desktop, isFull, setFull } from './full.js';

const STEP = 1 / 120;
const audio = new Audio();
let stage;
try { stage = new Stage(document.getElementById('gl')); } catch (e) {
  document.body.insertAdjacentHTML('beforeend', '<div class="screen" style="display:grid;place-items:center;padding:24px;text-align:center;color:#fff;font-size:18px;z-index:9">这个浏览器没有开启 WebGL，游戏画面画不出来。请换用新版 Chrome、Edge、Safari 或 Firefox。<br>WebGL is unavailable. Please try a recent Chrome, Edge, Safari or Firefox.</div>');
  throw e;
}
let sim, state = 'title', mode = 'climb', floor = 0, clock = 0, acc = 0, scale = 1, scaleTo = 1, run = null, result = null, hintT = 0, demoT = 0;

const skin = () => SKINS.find((s) => s.id === save.skin) || SKINS[0];
const dailyWorld = (n) => { const r = rng(n * 7919), w = CUBES[n % CUBES.length]; return { ...w, need: 3, grow: 3, speed: 5.5 + (n % 3) * 0.2, N: 9 + Math.floor(r() * 2), index: n % CUBES.length }; };

const ui = new UI({
  play: (m) => start(m), pause: () => pause(), resume: () => { state = 'play'; audio.setDuck(1); }, again: () => start(mode), home: () => home(),
  dive: () => dive(), click: () => { audio.start(); audio.play('ui'); }, dailyWorld, preview: (i) => demo(i),
  settings: () => { audio.music = save.music; audio.sfx = save.sfx; audio.volume(); stage.calm = save.calm; },
  skin: (s) => { stage.snake.setSkin(s); }, full: (v) => full(v),
});
audio.music = save.music; audio.sfx = save.sfx; stage.calm = save.calm;

/** 切换全屏。exe 会记住，下次启动直接全屏 */
function full(v) { if (!canFull()) return; setFull(v); save.full = v; persist(); const c = document.querySelector('#s-full'); if (c) c.checked = v; }

// ------------------------------------------------------------------ 流程
function demo(i = Math.min(save.start, WORLDS.length - 1)) {
  sim = new Sim({ world: { ...worldAt(i), need: WORLDS[i].shape ? 2 : 4, rival: 0, tide: 0, storm: 0, more: undefined }, seed: (Math.random() * 1e9) | 0 });
  stage.build(sim, skin(), { instant: true }); sim.events.length = 0; ui.theme(sim.world); audio.setWorld(sim.world); demoT = 0;
}
function home() { state = 'title'; stage.view = 'title'; scale = scaleTo = 1; stage.slow = 1; ui.intro(null); ui.screen('title'); demo(); audio.setDuck(0.75); }

function start(m) {
  mode = m; audio.start(); audio.setDuck(1); save.stats.games++; persist();
  run = { lit: 0, combo: 0, time: 0, len: 0, faces: 0, day: dayNumber() };
  floor = m === 'climb' ? save.start : 0; ui.close(); ui.screen('play'); ui.resetHud(0);
  enter({ score: 0, lives: m === 'climb' ? 1 : 0 });
}
/** 搭好第 floor 层并入场 */
function enter({ score, energy, combo, lives }) {
  const w = mode === 'daily' ? dailyWorld(run.day) : mode === 'zen' ? { ...worldAt((save.stats.games + floor) % WORLDS.length), index: 0 } : worldAt(floor);
  const seed = mode === 'daily' ? run.day * 104729 : (Math.random() * 2 ** 31) | 0;
  sim = new Sim({ world: w, seed, mode, score, energy, combo, lives });
  stage.build(sim, skin()); sim.events.length = 0; ui.theme(w); ui.netKey = ''; ui.hud(sim, 0);
  audio.setWorld(w); stage.view = 'play'; state = 'intro'; clock = 0; acc = 0; scale = scaleTo = 1; stage.hide = sim.body.len; hintT = 0;
  ui.intro(w, mode === 'daily' ? L(`今日立方 #${run.day}`, `Daily cube #${run.day}`) : mode === 'zen' ? L('禅：咬到自己只会断尾', 'Zen: biting yourself only trims your tail') : L(`第 ${floor + 1} 层`, `Floor ${floor + 1}`));
  if (mode === 'climb' && floor + 1 > save.stats.world) { save.stats.world = floor + 1; persist(); }
}
function pause() { if (state !== 'play') return; state = 'paused'; audio.setDuck(0.35); ui.pause(); }
function dive() { if (state === 'play' && sim.dive()) save.seen.dive = 1; }

function finish(win) {
  const lit = sim.faces.map((f) => f.lit), s = save.stats; run.time += sim.time; run.combo = Math.max(run.combo, sim.maxCombo); run.len = Math.max(run.len, sim.body.len);
  const key = mode === 'zen' ? 'zen' : 'climb'; let best = save.best[key] || 0, record = false;
  s.len = Math.max(s.len, run.len);
  if (mode === 'daily') {
    const old = save.daily[run.day], n = lit.filter(Boolean).length; best = old?.score || 0; record = sim.score > best;
    if (win && !old?.win) s.daily++;
    if (!old || (win && (!old.win || run.time < old.time)) || (!old.win && n > old.lit)) save.daily[run.day] = { win: win || !!old?.win, time: run.time, lit: Math.max(n, old?.lit || 0), score: Math.max(best, sim.score) }; else old.score = Math.max(best, sim.score);
  } else if (sim.score > best) { record = true; save.best[key] = sim.score; }
  const unlocked = SKINS.filter((k) => k.need && !save.owned.includes(k.id) && s[k.need.stat] >= k.need.n); save.owned.push(...unlocked.map((k) => k.id)); persist();
  result = { shape: sim.world.shape, hue: sim.cube.hue, mode, win, why: sim.why, score: sim.score, best: Math.max(best, sim.score), record, lit, floor: floor + 1, len: run.len, combo: run.combo, time: run.time, day: run.day, unlocked };
}

// ------------------------------------------------------------------ 事件 → 声音、提示、统计
const hueName = (f) => { const h = sim.cube.hue[f], k = HUES[h].key; return ['红绿蓝橙黄紫'[h], k[0].toUpperCase() + k.slice(1)]; };
function react(e) {
  if (state !== 'title') stage.on(e); else if (!['rival'].includes(e.type)) stage.on(e);
  if (state === 'title') return;
  const at = (c) => stage.project(stage.cellPos(c, 0.8)), s = save.stats, buzz = (p) => { if (touch() && navigator.vibrate) try { navigator.vibrate(p); } catch { /* 不支持 */ } };
  switch (e.type) {
    case 'turn': audio.play('turn'); if (!save.seen.turn) { save.seen.turn = 1; hintT = 0; } break;
    case 'eat': audio.play('eat', sim.combo - 1); s.eat++; ui.pop(at(e.cell), `+${e.pts}`); buzz(12); if (e.charged) audio.play('charge'); break;
    case 'gold': audio.play('gold'); s.gold++; ui.pop(at(e.cell), `+${e.pts}`, true); buzz([10, 30, 20]); break;
    case 'rune': audio.play(e.item.rune === 'heart' ? 'life' : e.item.rune === 'star' ? 'star' : 'rune'); if (e.item.rune === 'heart') buzz([15, 30, 15]); ui.toast(L(RUNES[e.item.rune].zh, RUNES[e.item.rune].en), L(RUNES[e.item.rune].dZh, RUNES[e.item.rune].dEn)); break;
    case 'light': {
      const F = sim.F, step = e.lit * 6 / F, h = hueName(e.face); s.faces++; run.faces++; audio.lit = Math.floor(step); audio.play('light', Math.max(0, Math.ceil(step) - 1)); buzz([15, 40, 35]);
      if (e.lit < F) { ui.toast(L(`${h[0]}面点亮`, `${h[1]} face lit`), `${e.lit} / ${F}　+${e.bonus}${sim.world.belts ? L('　箭头反转', '　Belts reversed') : ''}`, HUES[sim.cube.hue[e.face]].css); scale = F > 8 ? 0.6 : 0.35; } break;
    }
    case 'rise': if (e.kind === 'rock') audio.play('pop', 1); break;
    case 'dive': audio.play('dive'); s.dives = (s.dives || 0) + 1; buzz(25); break;
    case 'nodive': audio.play('nodive'); break;
    case 'close': audio.play('close'); ui.pop(at(e.cell), L(`好险！+${e.pts}`, `Close! +${e.pts}`)); break;
    case 'fall': if (Math.random() < 0.3) audio.play('fall'); break;
    case 'steal': ui.pop(at(e.item.cell), L('被抢了', 'Stolen')); audio.play('nodive'); break;
    case 'rival': ui.toast(L('影蛇来了', 'Shadow snake'), L('别撞它，围住它', 'Avoid it. Trap it')); break;
    case 'rivaldie': audio.play('gold'); audio.play('die'); ui.toast(L('影蛇困死了', 'Shadow trapped'), `+${e.pts}`); break;
    case 'cut': audio.play('pop', 4); break;
    case 'belt': audio.play('turn'); break;
    case 'hurt': audio.play('hurt'); buzz([60, 30, 60]); scale = 0.25; ui.toast(L('丢了一条命', 'Life lost'), L('趁无敌快走开', 'Invincible for a moment. Move!'), '#ff8f9b'); break;
    case 'smash': audio.play('smash'); ui.pop(at(e.cell), `+${e.pts}`); buzz(20); break;
    case 'bugdie': audio.play('smash'); if (e.pts) ui.pop(at(e.cell), e.boxed ? L(`围死了 +${e.pts}`, `Boxed in +${e.pts}`) : `+${e.pts}`, e.boxed); buzz(20); break;
    case 'squash': audio.play('pop', 2); break;
    case 'spore': if (e.good) { audio.play('pop', 8); ui.pop(at(e.cell), `+${e.pts}`); } else { audio.play('spore'); buzz([30, 30, 30]); ui.toast(L('吃到毒菇', 'Toxic cap'), L('身体暴长，连击断了', 'You grow. Combo lost'), '#c79bff'); } break;
    case 'mark': audio.play('mark'); break;
    case 'bolt': audio.play('bolt'); break;
    case 'zap': ui.pop(at(e.cell), L('尾巴劈断了', 'Tail cut')); buzz(30); break;
    case 'tide': { const k = sim.isle, h = k >= 0 && hueName(k); audio.play('tide'); ui.toast(k >= 0 ? L('大潮', 'Spring tide') : L('涨潮了', 'Tide rising'), k < 0 ? L('往高处走', 'Get to high ground') : sim.world.shape ? L('往塔尖爬', 'Climb to the top') : L(`只有${h[0]}面不会被淹`, `Only the ${h[1].toLowerCase()} face stays dry`), '#8fe3ff'); break; }
    case 'twistwarn': audio.play('mark'); break;
    case 'twist': audio.play('twist'); buzz(25); if (!save.seen.twist) { save.seen.twist = 1; ui.toast(L('整层转动', 'Layer twist'), L('果实和石头换了位置', 'Fruit and rocks moved')); } break;
    case 'die': audio.play('die'); audio.setDuck(0.3); buzz([60, 40, 90]); state = 'dying'; clock = 0; scale = 0.05; scaleTo = 1; ui.hint(''); run.pop = 0; finish(false); break;
    case 'win': audio.play('win'); buzz([20, 40, 20, 40, 60]); s.cubes++; state = 'ascend'; clock = 0; scale = 0.25; scaleTo = 1; run.pop = 0; run.left = false; ui.hint(''); ui.toast(sim.cube.slab ? L('六面全亮', 'Cube complete') : L('全部点亮', 'All faces lit'), L(`蜕皮 +${e.shed}　速度 +${e.speedy}`, `Shed +${e.shed}　Speed +${e.speedy}`), '#ffd23f'); if (mode === 'daily') finish(true); else { run.time += sim.time; run.combo = Math.max(run.combo, sim.maxCombo); run.len = Math.max(run.len, sim.body.len); s.len = Math.max(s.len, sim.body.len); persist(); } break;
  }
}

/** 新手提示只在需要的那一刻出现，学会了就再也不出现 */
function hints(dt) {
  hintT += dt; const t = touch(), g = save.seen;
  if (!g.turn) return ui.hint(t ? L('滑动屏幕转向', 'Swipe to turn') : L('用 <kbd>方向键</kbd> 或 <kbd>WASD</kbd> 转向', 'Turn with <kbd>arrow keys</kbd> or <kbd>WASD</kbd>'));
  if (!g.light) { if (sim.faces.some((f) => f.lit)) { g.light = 1; persist(); } else return ui.hint(clock > 3.4 && hintT < 12 ? L('吃满一个面的果实，把它点亮', 'Eat all the fruit on a face to light it up') : ''); }
  if (!g.dive) return ui.hint(sim.energy >= 3 ? (t ? L('轻点屏幕，从立方体对面钻出来', 'Tap to dive through to the other side') : L('按 <kbd>空格</kbd> 穿过立方体，从对面钻出来', 'Press <kbd>Space</kbd> to dive through the cube')) : '');
  ui.hint('');
}

// ------------------------------------------------------------------ 主循环
let last = performance.now(), lag = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  if (raw < 0.25 && !document.hidden) { lag = raw > 1 / 40 ? lag + 1 : Math.max(0, lag - 2); if (lag > 70 && (stage.q || 0) < 2) { stage.lower(); lag = 0; } }
  tickFrame(dt); stage.render();
}
function tickFrame(dt) {
  if (state === 'paused') { stage.update(0, 0); return; }
  clock += dt; scale += (scaleTo - scale) * (1 - Math.exp(-dt * 5)); let sdt = 0;
  if (state === 'title') { demoT += dt; sdt = dt; }
  else if (state === 'play') sdt = dt * scale;
  else if (state === 'intro') {
    const k = clock - 1.15; stage.snake.group.visible = k > 0; stage.hide = Math.max(0, sim.body.len * (1 - k / 0.35)); if (k > 0.35) { stage.hide = 0; state = 'play'; }
  }
  if (sdt > 0) {
    acc += sdt; let n = 0;
    while (acc >= STEP && n++ < 12) { acc -= STEP; if (state === 'title') drive(sim, 1); if (!sim.over) sim.tick(STEP); if (sim.events.length) { const ev = sim.events.splice(0); ev.forEach(react); } }
    if (acc > STEP * 4) acc = 0;
  }
  if (state === 'title' && sim.over) { if ((run ||= {}).wait === undefined) run.wait = 1.6; if ((run.wait -= dt) < 0) { run.wait = undefined; demo(); } }
  if (state === 'play') { ui.hud(sim, dt); hints(dt); if (clock > 3.4) ui.intro(null); }
  if (state === 'dying') {
    if (!result.shot && clock > 0.06) result.shot = stage.snapshot(900, 1200);
    ui.hud(sim, dt); ui.intro(null); const n = Math.floor(Math.max(0, clock - 0.45) / 0.028), L0 = sim.body.len;
    while (run.pop < Math.min(n, L0)) { const c = sim.body.cells[Math.max(0, L0 - run.pop - 1)]; if (c && run.pop % (L0 > 40 ? 2 : 1) === 0) { stage.burst(stage.cellPos(c.cell), stage.normal(c.cell), [skin().head, 0xffffff], 4, 3, 0.13, 0.6); if (run.pop % 3 === 0) audio.play('pop', run.pop % 24); } run.pop++; stage.hide = run.pop; }
    if (clock > 1.25 + Math.min(0.5, L0 * 0.01)) { state = 'result'; stage.view = 'result'; ui.screen('none'); ui.result(result, stage, sim.world); }
  }
  if (state === 'ascend') {
    ui.hud(sim, dt); ui.intro(null); if (clock > 0.35) stage.view = 'spin';
    const n = Math.floor(Math.max(0, clock - 0.9) / 0.024), L0 = sim.body.len; while (run.pop < Math.min(n, L0)) { const c = sim.body.cells[Math.max(0, L0 - run.pop - 1)]; if (c) { stage.burst(stage.cellPos(c.cell), stage.normal(c.cell), [0xffd23a, 0xffffff], 3, 4, 0.12, 0.6); if (run.pop % 3 === 0) audio.play('pop', Math.min(24, run.pop / 2)); } run.pop++; stage.hide = run.pop; if (run.pop >= L0) stage.snake.group.visible = false; }
    if (mode === 'daily' && !result.shot && clock > 0.84) result.shot = stage.snapshot(900, 1200);
    const end = 1.5 + L0 * 0.024;
    if (mode === 'daily') { if (clock > end + 0.5) { state = 'result'; stage.view = 'result'; ui.screen('none'); audio.setDuck(0.6); ui.result(result, stage, sim.world); } }
    else if (clock > end && !run.left) { run.left = true; stage.leave(); } else if (run.left && clock > end + 0.95) { floor++; enter({ score: sim.score, energy: sim.energy, combo: 0, lives: sim.lives }); }
  }
  // 画面用插值后的时间推进，所以慢动作里也不卡
  stage.update(state === 'dying' || state === 'ascend' ? dt * Math.max(0.12, scale) : state === 'play' ? dt * (0.4 + 0.6 * scale) : dt, sdt || dt);
}

// ------------------------------------------------------------------ 输入
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
// 屏幕键盘、按键映射软件和部分遥控器只给 key 不给 code，补上
const codeOf = (e) => e.code || (e.key === ' ' ? 'Space' : /^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key);
addEventListener('keydown', (e) => {
  const k = codeOf(e);
  if (k === 'F11' || (e.altKey && k === 'Enter')) { if (canFull()) { e.preventDefault(); if (!e.repeat) full(!isFull()); } return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const inPanel = ui.modal, form = /^(INPUT|SELECT)$/.test(document.activeElement?.tagName || '');
  if (inPanel) {
    if (k === 'Escape' && state !== 'result') { e.preventDefault(); ui.close(); }
    else if ((k === 'KeyP') && state === 'paused') ui.close();
    else if (k === 'KeyR' && (state === 'result' || state === 'paused')) { ui.onClose = null; ui.close(); start(mode); }
    else if ((k === 'Enter' || k === 'Space') && !form && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); if (!e.repeat) ui.primary(); }
    return;
  }
  if (k in KEYS && state !== 'title') { e.preventDefault(); if (!e.repeat && (state === 'play' || state === 'intro')) sim.press(KEYS[k]); return; }
  if (k === 'Space') { if (state === 'title') { if (document.activeElement?.tagName === 'BUTTON') return; e.preventDefault(); return void (e.repeat || ui.primary()); } e.preventDefault(); if (!e.repeat) dive(); return; }
  if (k === 'Enter' && state === 'title' && document.activeElement?.tagName !== 'BUTTON') return void ui.primary();
  if (k === 'Escape' || k === 'KeyP') return pause();
  if (k === 'KeyR' && state === 'play') return start(mode);
  if (k === 'KeyM') { const on = save.music + save.sfx > 0; save.music = on ? 0 : 0.55; save.sfx = on ? 0 : 0.8; audio.music = save.music; audio.sfx = save.sfx; audio.volume(); persist(); }
});
let ptr = null;
addEventListener('pointerdown', (e) => { audio.start(); if (e.target.closest('button,.panel,input')) return; if (state === 'play' || state === 'intro') ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; });
addEventListener('pointermove', (e) => {
  if (!ptr || e.pointerId !== ptr.id) return; const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y, d = Math.hypot(dx, dy); if (d > 10) ptr.moved = true; if (d < 24) return;
  sim.press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); ptr.x = e.clientX; ptr.y = e.clientY;      // 不抬手也能连续转向
});
addEventListener('pointerup', (e) => { if (ptr && e.pointerId === ptr.id) { if (!ptr.moved && performance.now() - ptr.t < 280 && e.pointerType !== 'mouse') dive(); ptr = null; } });
addEventListener('pointercancel', () => { ptr = null; });
addEventListener('contextmenu', (e) => { if (!e.target.closest('.panel')) e.preventDefault(); });
addEventListener('resize', () => stage.resize());
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') pause(); audio.pause(true); } else audio.pause(false); });
addEventListener('blur', () => { if (state === 'play') pause(); });

if (UNLOCK) save.stats.world = Math.max(save.stats.world, WORLDS.length);      // 只有 build.mjs --unlock 的审阅版会开
home();
if (desktop() && save.full) addEventListener('load', () => setTimeout(() => full(true), 250));      // 等外壳把窗口摆好再切，否则会被它改回去
if (location.hash === '#debug') window.cube = { get sim() { return sim; }, get state() { return state; }, stage, ui, audio, save, start, home, tickFrame, drive, Sim, worldAt, skins: SKINS, set floor(f) { floor = f; }, enter };
(document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame((t) => { last = t; frame(t); }));
