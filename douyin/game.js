// 对局流程：从 src/main.js 搬来，把网页界面换成"发生了什么"的记录，由两个场景各自去画。
import { Sim, rng } from '../src/sim.js';
import { WORLDS, worldAt, RUNES, HUES } from '../src/worlds.js';
import { SKINS } from '../src/art.js';
import { drive } from '../src/bot.js';
import { save, persist, dayNumber } from './save.js';

const STEP = 1 / 120, FEED_SPEED = 3.7;
export class Game {
  constructor(stage, audio) {
    Object.assign(this, { stage, audio, state: 'title', mode: 'climb', floor: 0, clock: 0, acc: 0, scale: 1, scaleTo: 1, run: null, result: null, demoT: 0, sim: null, feed: false, auto: false, idle: 0, held: null });
    this.pops = []; this.toastNow = null; this.intro = null; this.shown = 0; this.lag = 0;
  }
  get skin() { return SKINS.find((s) => s.id === save.skin) || SKINS[0]; }
  dailyWorld(n) { const r = rng(n * 7919), w = WORLDS[n % WORLDS.length]; return { ...w, need: 3, grow: 2, speed: 5.4 + (n % 3) * 0.2, N: 9 + Math.floor(r() * 2), index: n % WORLDS.length }; }
  pop(p, text, big) { this.pops.push({ x: p[0], y: p[1], text, big, t: 0 }); if (this.pops.length > 8) this.pops.shift(); }
  toast(text, sub = '', color = '#fff') { this.toastNow = { text, sub, color, t: 0 }; }

  // ---------------------------------------------------------------- 流程
  demo(i = Math.min(save.start, WORLDS.length - 1)) {
    this.sim = new Sim({ world: { ...worldAt(i), need: 4, rival: 0 }, seed: (Math.random() * 1e9) | 0 });
    this.stage.build(this.sim, this.skin, { instant: true }); this.sim.events.length = 0; this.audio.setWorld(this.sim.world); this.demoWait = undefined;
  }
  home() { this.state = 'title'; this.stage.view = 'title'; this.scale = this.scaleTo = 1; this.intro = null; this.run = null; this.held = null; this.demo(); this.audio.setDuck(0.75); }
  start(m) {
    this.mode = m; this.audio.setDuck(1); save.stats.games++; persist(); this.newRun(); this.floor = m === 'climb' ? save.start : 0; this.shown = 0; this.enter({ score: 0 });
  }
  newRun() { this.run = { lit: 0, combo: 0, time: 0, len: 0, faces: 0, day: dayNumber() }; }
  enter({ score, energy, combo }) {
    const { mode, floor, run } = this, w = mode === 'daily' ? this.dailyWorld(run.day) : mode === 'zen' ? { ...worldAt((save.stats.games + floor) % WORLDS.length), index: 0 } : worldAt(floor);
    const seed = mode === 'daily' ? run.day * 104729 : (Math.random() * 2 ** 31) | 0;
    this.sim = new Sim({ world: w, seed, mode, score, energy, combo }); this.stage.build(this.sim, this.skin); this.sim.events.length = 0; this.audio.setWorld(w);
    this.stage.view = 'play'; this.state = 'intro'; this.clock = 0; this.acc = 0; this.scale = this.scaleTo = 1; this.stage.hide = this.sim.body.len; this.pops = []; this.toastNow = null;
    this.intro = { head: mode === 'daily' ? `今日立方 #${run.day}` : mode === 'zen' ? '禅：咬到自己只会断尾' : `第 ${floor + 1} 层`, name: w.zh, tip: w.tipZh };
    if (mode === 'climb' && floor + 1 > save.stats.world) { save.stats.world = floor + 1; persist(); }
  }
  pause() { if (this.state !== 'play' && this.state !== 'intro') return; this.back = this.state; this.state = 'paused'; this.audio.setDuck(0.35); }
  resume() { if (this.state !== 'paused') return; this.state = this.back || 'play'; this.audio.setDuck(1); }
  dive() { if (this.state === 'play' && this.sim.dive()) save.seen.dive = 1; }

  // ---------------------------------------------------------------- 推荐页和详情页之间接着玩
  /** 推荐页：同一套规则，慢一点、咬到自己只断尾；没人点时蛇自己玩给你看 */
  feedNew() {
    const w = worldAt(0); this.mode = 'climb'; this.floor = 0; this.newRun(); this.sim = new Sim({ world: { ...w, speed: FEED_SPEED }, seed: (Math.random() * 1e9) | 0, mode: 'climb' }); this.sim.zen = true;
    this.stage.build(this.sim, this.skin, { instant: true }); this.sim.events.length = 0; this.audio.setWorld(w); this.audio.setDuck(1);
    this.stage.view = 'play'; this.state = 'play'; this.auto = true; this.idle = 0; this.clock = 9; this.acc = 0; this.scale = this.scaleTo = 1; this.stage.hide = 0; this.intro = null; this.pops = []; this.toastNow = null; this.shown = 0; this.result = null;
  }
  repaint() {          // 重新搭好立方体后，把已经点亮的方块涂回去
    const { sim, stage } = this, NN = sim.cube.N ** 2;
    sim.faces.forEach((f, i) => { const k = f.lit ? NN : Math.round(NN * 0.72 * f.count / f.need); for (let j = 0; j < k; j++) stage.paintAt[i * NN + (f.lit ? j : (j * 7) % NN)] = stage.time - 5; });
    stage.fresh = false; if (sim.rival) stage.on({ type: 'rival', cell: sim.rival.head.cell });
  }
  toFeed() {
    if (this.feed) return; this.feed = true;
    const live = this.mode === 'climb' && this.floor === 0 && ['play', 'intro', 'paused'].includes(this.state) && !this.sim.over;
    if (live) { this.state = 'play'; this.stage.hide = 0; this.stage.snake.group.visible = true; this.sim.zen = true; this.sim.world = { ...this.sim.world, speed: FEED_SPEED }; this.auto = true; this.idle = 0; this.clock = 9; this.scale = this.scaleTo = 1; this.intro = null; this.audio.setDuck(1); return; }
    const going = ['play', 'intro', 'paused', 'ascend'].includes(this.state) && this.run && !(this.state === 'ascend' && this.mode === 'daily');
    this.held = going ? { sim: this.sim, mode: this.mode, floor: this.floor, run: this.run, next: this.state === 'ascend' } : null; this.feedNew();
  }
  /** 返回 true 表示接着玩，false 表示从首页开始 */
  toDetail() {
    const fromFeed = this.feed; this.feed = false; this.auto = false; this.pops = []; this.toastNow = null;
    if (this.held) {
      const h = this.held; this.held = null; Object.assign(this, { mode: h.mode, floor: h.floor, run: h.run, sim: h.sim, shown: h.sim.score, acc: 0, scale: 1, scaleTo: 1, intro: null }); this.audio.setDuck(1);
      if (h.next) { this.floor++; this.enter({ score: h.sim.score, energy: h.sim.energy, combo: 0 }); return true; }
      this.stage.build(this.sim, this.skin, { instant: true }); this.repaint(); this.audio.setWorld(this.sim.world); this.audio.lit = this.sim.faces.filter((f) => f.lit).length; this.stage.view = 'play'; this.stage.hide = 0; this.back = 'play'; this.state = 'paused'; this.audio.setDuck(0.35); return true;
    }
    if (fromFeed && this.played && !this.sim.over && this.state === 'play') {
      this.sim.zen = false; this.sim.world = worldAt(0); this.state = 'intro'; this.clock = 0.2; this.stage.hide = 0; this.warm = true; this.audio.setDuck(1); this.intro = { head: '接着这一局', name: '点亮每个面', tip: '滑动转向，轻点穿心' }; return true;
    }
    this.home(); return false;
  }
  /** 推荐页单击：点在蛇头哪一侧，蛇就往哪边拐；点在正前方不拐 */
  tap(px, py) {
    if (this.state !== 'play') return; this.auto = false; this.played = true; this.idle = 0; this.sim.queue.length = 0;
    const [hx, hy] = this.stage.project(this.stage.snake.pos), dx = px - hx, dy = py - hy, go = [0, 1, 2, 3].find((s) => this.sim.world4(s) === this.sim.body.head.dout) ?? 0;
    const side = go % 2 ? dy : dx, ahead = go === 0 ? -dy : go === 1 ? dx : go === 2 ? dy : -dx;
    if (ahead > 0 && Math.abs(side) < ahead * 0.35) return; this.sim.press(go % 2 ? (side > 0 ? 2 : 0) : side > 0 ? 1 : 3);
  }

  finish(win) {
    const { sim, run, mode, floor } = this, lit = sim.faces.map((f) => f.lit), s = save.stats; run.time += sim.time; run.combo = Math.max(run.combo, sim.maxCombo); run.len = Math.max(run.len, sim.body.len);
    const key = mode === 'zen' ? 'zen' : 'climb'; let best = save.best[key] || 0, record = false; s.len = Math.max(s.len, run.len);
    if (mode === 'daily') {
      const old = save.daily[run.day], n = lit.filter(Boolean).length; best = old?.score || 0; record = sim.score > best; if (win && !old?.win) s.daily++;
      if (!old || (win && (!old.win || run.time < old.time)) || (!old.win && n > old.lit)) save.daily[run.day] = { win: win || !!old?.win, time: run.time, lit: Math.max(n, old?.lit || 0), score: Math.max(best, sim.score) }; else old.score = Math.max(best, sim.score);
    } else if (sim.score > best) { record = true; save.best[key] = sim.score; }
    const unlocked = SKINS.filter((k) => k.need && !save.owned.includes(k.id) && s[k.need.stat] >= k.need.n); save.owned.push(...unlocked.map((k) => k.id)); persist();
    this.result = { mode, win, why: sim.why, score: sim.score, best: Math.max(best, sim.score), record, lit, floor: floor + 1, world: sim.world.zh, len: run.len, combo: run.combo, time: run.time, day: run.day, unlocked };
  }

  // ---------------------------------------------------------------- 事件 → 声音、提示、统计
  buzz(long) { try { (long ? dy.vibrateLong : dy.vibrateShort)?.({}); } catch { /* 不支持就算了 */ } }
  react(e) {
    const { stage, audio, sim, run } = this;
    if (this.state !== 'title' || e.type !== 'rival') stage.on(e); if (this.state === 'title') return;
    const at = (c) => stage.project(stage.cellPos(c, 0.8)), s = this.auto ? {} : save.stats, me = !this.auto;
    switch (e.type) {
      case 'turn': if (me) { audio.play('turn'); save.seen.turn = 1; } break;
      case 'eat': audio.play('eat', sim.combo - 1); s.eat++; this.pop(at(e.cell), `+${e.pts}`); if (me) this.buzz(); if (e.charged) audio.play('charge'); break;
      case 'gold': audio.play('gold'); s.gold++; this.pop(at(e.cell), `+${e.pts}`, true); if (me) this.buzz(); break;
      case 'rune': audio.play('rune'); this.toast(RUNES[e.item.rune].zh, RUNES[e.item.rune].dZh); break;
      case 'light': s.faces++; run.faces++; audio.lit = e.lit; audio.play('light', e.lit - 1); if (me) this.buzz(); save.seen.light ||= me ? 1 : 0; if (e.lit < 6) { this.toast(`${['红', '绿', '蓝', '橙', '黄', '紫'][e.face]}面点亮`, `${e.lit} / 6　+${e.bonus}`, HUES[e.face].css); this.scale = 0.35; } break;
      case 'dive': audio.play('dive'); s.dives++; if (me) this.buzz(); break;
      case 'nodive': if (me) audio.play('nodive'); break;
      case 'close': audio.play('close'); this.pop(at(e.cell), `好险！+${e.pts}`); break;
      case 'fall': if (Math.random() < 0.3) audio.play('fall'); break;
      case 'steal': this.pop(at(e.item.cell), '被抢了'); audio.play('nodive'); break;
      case 'rival': this.toast('影蛇来了', '别撞它，围住它'); break;
      case 'rivaldie': audio.play('gold'); this.toast('影蛇困死了', `+${e.pts}`); break;
      case 'cut': audio.play('pop', 4); break;
      case 'die': audio.play('die'); audio.setDuck(0.3); this.buzz(true); this.state = 'dying'; this.clock = 0; this.scale = 0.05; this.scaleTo = 1; run.pop = 0; if (this.feed) this.result = {}; else this.finish(false); break;
      case 'win':
        audio.play('win'); this.buzz(true); s.cubes++; this.state = 'ascend'; this.clock = 0; this.scale = 0.25; this.scaleTo = 1; run.pop = 0; run.left = false; this.toast('全部点亮', `蜕皮 +${e.shed}　速度 +${e.speedy}`, '#ffd23f'); if (this.feed) break;
        if (this.mode === 'daily') this.finish(true); else { run.time += sim.time; run.combo = Math.max(run.combo, sim.maxCombo); run.len = Math.max(run.len, sim.body.len); s.len = Math.max(s.len, sim.body.len); persist(); } break;
    }
  }

  // ---------------------------------------------------------------- 每帧
  tick(dt) {
    const { stage } = this; for (const p of this.pops) p.t += dt; this.pops = this.pops.filter((p) => p.t < 0.85); if (this.toastNow && (this.toastNow.t += dt) > 1.5) this.toastNow = null;
    if (this.state === 'paused') { stage.update(0, 0); return; }
    this.clock += dt; this.scale += (this.scaleTo - this.scale) * (1 - Math.exp(-dt * 5)); this.shown += (this.sim.score - this.shown) * (1 - Math.exp(-dt * 11)); if (Math.abs(this.sim.score - this.shown) < 0.6) this.shown = this.sim.score; let sdt = 0;
    if (this.state === 'title') sdt = dt; else if (this.state === 'play') sdt = dt * this.scale;
    else if (this.state === 'intro') { if (this.warm) { if (this.clock > 1.5) { this.warm = false; this.clock = 3; this.state = 'play'; } } else { const k = this.clock - 1.15; stage.snake.group.visible = k > 0; stage.hide = Math.max(0, this.sim.body.len * (1 - k / 0.35)); if (k > 0.35) { stage.hide = 0; this.state = 'play'; } } }
    if (this.feed && !this.auto && (this.idle += dt) > 9) this.auto = true;
    if (sdt > 0) {
      this.acc += sdt; let n = 0;
      while (this.acc >= STEP && n++ < 12) { this.acc -= STEP; if (this.state === 'title' || this.auto) drive(this.sim, 1); if (!this.sim.over) this.sim.tick(STEP); if (this.sim.events.length) for (const e of this.sim.events.splice(0)) this.react(e); }
      if (this.acc > STEP * 4) this.acc = 0;
    }
    const { sim, run } = this;
    if (this.state === 'title' && sim.over) { this.demoWait ??= 1.6; if ((this.demoWait -= dt) < 0) this.demo(); }
    if (this.state === 'play' && this.clock > 3.8) this.intro = null;
    if (this.state === 'dying' || this.state === 'ascend') {
      const up = this.state === 'ascend'; this.intro = null; if (up && this.clock > 0.35) stage.view = 'spin';
      const step = up ? 0.024 : 0.028, n = Math.floor(Math.max(0, this.clock - (up ? 0.9 : 0.45)) / step), L = sim.body.len;
      while (run.pop < Math.min(n, L)) { const c = sim.body.cells[Math.max(0, L - run.pop - 1)]; if (c && (up || run.pop % (L > 40 ? 2 : 1) === 0)) { stage.burst(stage.cellPos(c.cell), stage.normal(c.cell), up ? [0xffd23a, 0xffffff] : [this.skin.head, 0xffffff], up ? 3 : 4, up ? 4 : 3, 0.12, 0.6); if (run.pop % 3 === 0) this.audio.play('pop', up ? Math.min(24, run.pop / 2) : run.pop % 24); } run.pop++; stage.hide = run.pop; if (up && run.pop >= L) stage.snake.group.visible = false; }
      if (!up) { if (this.clock > 1.25 + Math.min(0.5, L * 0.01)) { if (this.feed) this.feedNew(); else { this.state = 'result'; stage.view = 'result'; } } }
      else {
        const end = 1.5 + L * step;
        if (this.mode === 'daily') { if (this.clock > end + 0.5) { this.state = 'result'; stage.view = 'result'; this.audio.setDuck(0.6); } }
        else if (this.clock > end && !run.left) { run.left = true; stage.leave(); }
        else if (run.left && this.clock > end + 0.95) { if (this.feed) this.feedNew(); else { this.floor++; this.enter({ score: sim.score, energy: sim.energy, combo: 0 }); } }
      }
    }
    stage.update(this.state === 'dying' || this.state === 'ascend' ? dt * Math.max(0.12, this.scale) : this.state === 'play' ? dt * (0.4 + 0.6 * this.scale) : dt, sdt || dt);
  }
}
