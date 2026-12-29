// 抖音小站版入口：只管首屏就绪、生命周期、安全区、字体和切场景。
import { Stage } from '../src/stage.js';
import { SKINS, drawIcon } from '../src/art.js';
import { face } from '../src/face.js';
import { Audio } from './audio.js';
import { Game } from './game.js';
import { Hud, F, C } from './hud.js';
import { net, pops, shout, moving } from './parts.js';
import { save, persist, loadCloud, dayNumber } from './save.js';
import { createFeed } from './scenes/feed.js';

const ready = dy.deferFeedReady();
const canvas = document.getElementById('gl');
const stage = new Stage(canvas), audio = new Audio(), hud = new Hud(stage.scene, stage.renderer), game = new Game(stage, audio);
hud.free = (px, py) => { const x = px / hud.S, y = py / hud.S, s = hud.safe; return x >= s.l && x <= s.r && y >= s.t && y <= s.b && !hud.avoid.some((a) => x >= a.l && x <= a.r && y >= a.t && y <= a.b); };
const app = { stage, audio, game, hud, save, persist, dayNumber, F, C, net, pops, shout, moving, SKINS, drawIcon, face };
const feed = createFeed(app);
let detail = null, asking = null, active = null, wanted = '', visible = false, raf = null, last = performance.now(), sent = false, slow = 0, warm = 0, failed = false;

function mount(s) { if (active === s) return; active?.unmount(); active = s; hud.down = null; hud.where = wanted; hud.layout(); s.mount(); hud.dirty = true; }
function loadDetail() { return asking ||= import('./scenes/detail.js').then((m) => { detail = m.createDetail(app); }).catch((e) => { asking = null; throw e; }); }
function sync() {
  if (wanted !== 'detail') return mount(feed);
  if (detail) return mount(detail);
  loadDetail().then(() => { failed = false; if (wanted === 'detail') mount(detail); }, (e) => { failed = true; hud.dirty = true; console.error('[main] 详情加载失败', e); });
}
function layout() { stage.resize(); hud.resize(); active?.layout(); hud.dirty = true; }

function frame(now) {
  raf = null; if (!visible) return; const real = (now - last) / 1000, dt = Math.min(0.05, Math.max(0, real)); last = now; hud.t += dt;
  if (active) {
    game.tick(dt); audio.tick(dt); active.update(dt); stage.render(); if (hud.dirty) { hud.begin(); active.draw(); hud.end(); } hud.render();
    // 持续跑不到 40 帧就降一档画质；越卡降得越快。刚从后台回来的那一帧不算
    if (sent && warm++ > 8 && real < 2) { slow = real > 1 / 40 ? slow + Math.min(30, real * 40) : Math.max(0, slow - 2); if (slow > 120 && (stage.q || 0) < 2) { stage.lower(); slow = 0; } }
    if (!sent) { sent = true; ready(); setTimeout(() => { void fonts(); audio.start(); void loadCloud(() => { stage.calm = save.calm; if (stage.snake.skin.id !== save.skin) stage.snake.setSkin(game.skin); hud.dirty = true; }); setTimeout(() => { loadDetail().catch(() => { /* 进详情时会再试 */ }); }, 400); }, 0); }
  } else if (failed) { if (!game.sim) game.demo(); stage.update(dt); stage.render(); hud.begin(); hud.tile('retry', 180, hud.H / 2, 360, 104, () => { failed = false; sync(); }, { gold: true, label: '加载失败，点此重试' }); hud.end(); hud.render(); }
  tickOn();
}
function tickOn() { if (visible && raf === null) raf = requestAnimationFrame(frame); }

async function fonts() {
  for (const [k, file, name] of [['disp', 'fonts/qk.ttf', 'CubeQK'], ['body', 'fonts/body.ttf', 'CubeBody'], ['num', 'fonts/num.ttf', 'CubeNum']]) {
    try {
      let fam = dy.loadFont?.(file);
      if (!fam && typeof FontFace === 'function' && document.fonts) { const f = await new FontFace(name, `url(${file})`).load(); document.fonts.add(f); fam = name; }
      if (fam) F[k] = `${JSON.stringify(fam)}, ${k === 'num' ? F.body + ', ' : ''}sans-serif`;
    } catch (e) { console.warn('[main] 字体加载失败', file, e?.message || e); }
  }
  hud.dirty = true;
}

for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) canvas.addEventListener(type, (e) => {
  if (!visible) return; if (type === 'pointerdown') audio.start(); const r = canvas.getBoundingClientRect(); if (!(r.width > 0)) return;
  const px = (e.clientX - r.left) / r.width * innerWidth, py = (e.clientY - r.top) / r.height * innerHeight;
  if (active) active.onPointer(type, px, py, e.pointerId); else if (failed && type === 'pointerup') hud.at(px, py)?.fn();
});

const area = dy.watchSafeArea((s) => { hud.snap = s; hud.layout(); active?.layout(); });
addEventListener('resize', () => { if (!area?.supportsChanges) hud.snap = dy.refreshSafeArea?.() || hud.snap; layout(); });
dy.onLifecycleChange((s) => {
  const was = visible; visible = s.visible !== false && s.type !== 'hide'; const next = s.scene ?? 'feed', changed = next !== wanted; wanted = next;
  if (!visible) { audio.pause(true); active?.onPointer('pointercancel'); if (wanted === 'detail') game.pause(); if (raf !== null) { cancelAnimationFrame(raf); raf = null; } return; }
  if (!was) { last = performance.now(); warm = 0; if (sent) { audio.pause(false); void loadCloud(() => { hud.dirty = true; }); } }
  if (changed || !active) sync(); hud.dirty = true; tickOn();
});
addEventListener('pagehide', (e) => { if (e && e.persisted) return; area?.unsubscribe?.(); audio.pause(true); });
