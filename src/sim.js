// 一局游戏的全部规则。不碰渲染、不碰声音、不碰 DOM，只往 events 里写"发生了什么"。
// 同一个种子 + 同一串输入 = 同一局，这让每日挑战公平，也让 AI 能拿来做平衡测试。
import { makeCube, cross, opp, rollDir, diveDir, faceU, faceV, spinDir } from './topo.js';
import { RUNES } from './worlds.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = (a, r) => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export const LATE = 0.5;        // 进格后这么久以内按转向，当格就转
export const GRACE = 0.13;      // 撞上之前的"最后一口气"（秒）
export const DIVE_COST = 3;
export const COMBO_TIME = 6.5;
export const LAVA = { period: 6.4, warn: 1.4, hot: 1.5 };
export const CRUMBLE = { crack: 0.45, back: 5.5 };
export const BOLT = { every: 2.7, warn: 1.4 };                                   // 落雷：间隔、预警
export const DARK = { period: 14, dim: 6.5, black: 7.5, dawn: 12, day: 13 };     // 雷雨的明暗：一轮 14 秒，黑 4.5 秒
export const TIDE = { period: 19, rise: 8, full: 11, fall: 15.5, high: 0.36, air: 5 };
export const TWIST = { every: 7.5, warn: 1.3, turn: 0.5 };
export const SPORE = { every: 5, cap: 30, grow: 4 };
export const MAX_LIVES = 3, SAFE = 2.6;                                          // 掉一条命之后的无敌时间

const ramp = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

/** 一条蛇。cells[0] 是头所在格；t 是头在这一格里走了多少（0 = 刚跨进来，1 = 正要跨出去）。 */
export class Body {
  constructor(cube, cell, dir, len) {
    this.cube = cube;
    this.len = len;
    this.pending = 0;
    this.grow = 0;
    this.t = 0;
    this.serial = 0;
    this.cells = [{ cell, din: dir, dout: dir, id: this.serial++ }];
    // 向后铺身体
    let c = cell, d = opp(dir);
    for (let i = 0; i <= len; i++) {
      const n = cube.next(c, d), nd = cube.turn(c, d);
      this.cells.push({ cell: n, din: opp(nd), dout: opp(nd), id: this.serial++ });
      c = n; d = nd;
    }
    // 修正铺设时跨棱边那一格的出口方向
    for (let i = this.cells.length - 1; i > 0; i--) {
      const e = this.cells[i], f = this.cells[i - 1];
      for (let k = 0; k < 6; k++) if (cube.nbr[e.cell * 6 + k] === f.cell) { e.dout = k; e.din = k; }
    }
  }
  get head() { return this.cells[0]; }
  /** 真正占着格子的节数 */
  get solidLen() { return this.len + this.grow; }
  advance(cell, dir, warp) {
    this.cells[0].warpOut = warp;
    this.len += this.grow;
    if (this.pending > 0) { this.pending--; this.grow = 1; } else this.grow = 0;
    this.cells.unshift({ cell, din: dir, dout: dir, id: this.serial++, warpIn: warp });
    if (this.cells.length > this.len + 2) this.cells.length = this.len + 2;
  }
}

export class Sim {
  constructor({ world, seed = 1, mode = 'climb', score = 0, energy = DIVE_COST, combo = 0, lives = 0 }) {
    this.world = world;
    this.mode = mode;
    this.zen = mode === 'zen';
    this.cube = makeCube(world.N);
    this.rand = rng(seed);
    this.seed = seed;
    this.events = [];
    this.time = 0;
    this.score = score;
    this.combo = combo;
    this.comboT = 0;
    this.maxCombo = 0;
    this.energy = energy;
    this.eaten = 0;
    this.effects = {};
    this.lives = lives;
    this.air = TIDE.air;
    this.queue = [];
    this.wantDive = 0;
    this.grace = GRACE;
    this.over = null;
    this.stats = { dives: 0, close: 0, gold: 0, runes: 0, rival: 0, turns: 0, bugs: 0 };

    const n = this.cube.count;
    this.solid = new Uint8Array(n);
    this.ice = new Uint8Array(n);
    this.lava = new Int8Array(n).fill(-1);
    this.crack = new Float32Array(n);          // >0 表示塌陷倒计时
    this.occ = new Uint8Array(n);              // 位：1 自己 2 影蛇 4 甲虫
    this.belt = new Int8Array(n).fill(-1);     // 传送带的方向（世界轴向）
    this.bugs = []; this.bugT = 0; this.bugId = 0;
    this.bolts = []; this.boltT = 3.2;
    this.twist = null; this.twistT = 5;
    this.sporeT = SPORE.every;
    this.hearts = mode === 'climb' ? 1 : 0;    // 每层最多掉落一颗生命
    this.items = new Map();                    // cell -> item
    this.faces = Array.from({ length: 6 }, () => ({ count: 0, need: world.need, lit: false }));
    this.itemId = 0;
    this.runeT = 7;
    this.lastEat = -1;

    // 出生在正面（+Z）中间偏下，朝屏幕上方
    this.up = 1;
    const N = world.N, mid = Math.floor(N / 2);
    const start = this._cellOn(2, mid, 1);
    this.body = new Body(this.cube, start, 1, 4);
    this._mark();
    this._terrain();
    // 每个面自己的刷新顺序：和玩家先去哪个面无关，每日挑战人人一样
    this.order = Array.from({ length: 6 }, (_, f) => {
      const r = rng((seed ^ Math.imul(f + 1, 0x9e3779b1)) >>> 0);
      const cells = [];
      for (let c = f * N * N; c < (f + 1) * N * N; c++) cells.push(c);
      return { cells: shuffle(cells, r), at: 0 };
    });
    for (let f = 0; f < 6; f++) this._spawnFruit(f);
    this.rival = null;
    if (!this.zen) for (let f = 0; f < 6; f++) for (let k = 0; k < (world.spores || 0); k++) this._spawnSpore(f);
    if (!this.zen) for (let k = 0; k < (world.bugs || 0); k++) this._spawnBug();
    this.rivalT = world.rival && !this.zen ? 2.5 : Infinity;
    this.events.length = 0;
  }

  _cellOn(f, u, v) {
    // 正面 +Z：U = +X, V = +Y
    return f * this.world.N * this.world.N + v * this.world.N + u;
  }

  // ---------------------------------------------------------------- 方向
  get face() { return this.cube.face[this.body.head.cell]; }
  get right() { return cross(this.up, this.face); }
  /** 屏幕方向 0上 1右 2下 3左 → 世界轴向 */
  world4(s) { return s === 0 ? this.up : s === 1 ? this.right : s === 2 ? opp(this.up) : opp(this.right); }

  press(s) {
    if (this.over) return;
    if (this.queue.length < 2 && this.queue[this.queue.length - 1] !== s) this.queue.push(s);
    else if (this.queue.length === 2) this.queue[1] = s;
  }
  dive() {
    if (this.over) return false;
    if (this.energy < DIVE_COST) { this.events.push({ type: 'nodive' }); return false; }
    this.wantDive = 0.6;
    return true;
  }

  // ---------------------------------------------------------------- 地形
  _terrain() {
    const { cube, world, rand } = this, N = world.N;
    const near = cube.dist(this.body.head.cell, null, 6);
    const free = (c) => near[c] < 0 && !this.solid[c] && !this.ice[c] && this.lava[c] < 0;
    const inFace = (f) => f * N * N + Math.floor(rand() * N * N);
    const openAround = (c) => {
      for (let d = 0; d < 6; d++) {
        const m = cube.nbr[c * 6 + d];
        if (m < 0) continue;
        if (this.solid[m]) return false;
        for (let e = 0; e < 6; e++) { const k = cube.nbr[m * 6 + e]; if (k >= 0 && k !== c && this.solid[k]) return false; }
      }
      return true;
    };
    if (!this.zen) for (let f = 0; f < 6; f++) for (let k = 0, tries = 0; k < (world.rocks || 0) && tries < 200; tries++) {
      const c = inFace(f);
      if (free(c) && openAround(c)) { this.solid[c] = 1; k++; }      // 石头两两隔开，保证没有死胡同
    }
    const blob = (f, size, ok) => {
      for (let tries = 0; tries < 60; tries++) {
        const c = inFace(f);
        if (!ok(c)) continue;
        const cells = [c], u = faceU(f);
        for (let g = 0; cells.length < size && g < 40; g++) {
          const m = cube.nbr[cells[Math.floor(rand() * cells.length)] * 6 + (u + Math.floor(rand() * 6)) % 6];
          if (m >= 0 && cube.face[m] === f && ok(m) && !cells.includes(m)) cells.push(m);
        }
        return cells;
      }
      return [];
    };
    for (let f = 0; f < 6; f++) for (let k = 0; k < (world.ice || 0); k++) for (const c of blob(f, 6, free)) this.ice[c] = 1;
    if (!this.zen) for (let f = 0; f < 6; f++) for (let k = 0; k < (world.lava || 0); k++) {
      const phase = Math.floor(rand() * 64);
      for (const c of blob(f, 5, free)) this.lava[c] = phase;
    }
    // 传送带：三格一条的直线，出口前方两格不能是石头，免得把人直接送进墙里
    if (!this.zen) for (let f = 0; f < 6; f++) for (let k = 0, tries = 0; k < (world.belts || 0) && tries < 200; tries++) {
      const d = [faceU(f), faceV(f), opp(faceU(f)), opp(faceV(f))][Math.floor(rand() * 4)], run = [inFace(f)];
      for (let i = 0; i < 4; i++) run.push(cube.next(run[i], d));
      const on = run.slice(0, 3);
      if (on.some((c) => cube.face[c] !== f || !free(c) || this.belt[c] >= 0) || run.some((c) => this.solid[c] || this.belt[c] >= 0)) continue;
      for (const c of on) this.belt[c] = d; k++;
    }
  }

  /** 0 平静 1 预警 2 喷发 */
  lavaState(c) {
    const p = this.lava[c];
    if (p < 0) return 0;
    const t = (this.time + (p / 64) * LAVA.period) % LAVA.period;
    return t > LAVA.period - LAVA.hot ? 2 : t > LAVA.period - LAVA.hot - LAVA.warn ? 1 : 0;
  }
  lavaPhase(c) {
    const t = (this.time + (this.lava[c] / 64) * LAVA.period) % LAVA.period;
    return Math.max(0, Math.min(1, (t - (LAVA.period - LAVA.hot - LAVA.warn)) / LAVA.warn));
  }
  /** 雷雨的天光：1 全亮，0 全黑。只看时间，所以同一局人人一样 */
  get light() {
    if (!this.world.storm) return 1;
    const t = this.time % DARK.period;
    return 1 - ramp((t - DARK.dim) / (DARK.black - DARK.dim)) + ramp((t - DARK.dawn) / (DARK.day - DARK.dawn));
  }
  /** 水位 0..1，以及某格是否被淹 */
  tideAt(time = this.time) {
    if (!this.world.tide || this.zen) return 0;
    const t = time % TIDE.period;
    return ramp((t - TIDE.rise) / (TIDE.full - TIDE.rise)) - ramp((t - TIDE.fall) / (TIDE.period - TIDE.fall));
  }
  waterY(k = this.tideAt()) { const N = this.world.N; return -N / 2 - 0.6 + k * (TIDE.high * N + 0.6); }
  under(c, y = this.waterY()) { return this.cube.pos[c * 3 + 1] < y; }
  isHole(c) { return this.crack[c] > 0 && this.crack[c] < CRUMBLE.back - CRUMBLE.crack; }

  _mark() {
    this.occ.fill(0);
    const b = this.body;
    for (let i = 0; i < b.solidLen && i < b.cells.length; i++) this.occ[b.cells[i].cell] = 1;
    if (this.rival) for (let i = 0; i < this.rival.solidLen && i < this.rival.cells.length; i++) this.occ[this.rival.cells[i].cell] |= 2;
    for (const g of this.bugs) this.occ[g.cell] |= 4;
  }

  /** 头进入 c 会怎样：'' 安全，否则是死因 */
  danger(c) {
    if (this.effects.star) return '';
    if (this.solid[c]) return 'rock';
    if (this.isHole(c)) return 'hole';
    if (this.occ[c] && !this.effects.ghost) return this.occ[c] & 1 ? 'self' : this.occ[c] & 2 ? 'rival' : 'bug';
    if (this.lavaState(c) === 2) return 'lava';
    return '';
  }

  // ---------------------------------------------------------------- 刷新
  _spawnFruit(f) {
    const o = this.order[f], n = o.cells.length;
    const near = this.cube.dist(this.body.head.cell, null, 3);
    for (let relax = 0; relax < 2; relax++) for (let i = 0; i < n; i++) {
      const c = o.cells[(o.at + i) % n];
      if (this.solid[c] || this.occ[c] || this.items.has(c) || this.crack[c] > 0) continue;
      if (!relax && (near[c] >= 0 || this.ice[c] || this.lava[c] >= 0 || this.belt[c] >= 0)) continue;
      o.at = (o.at + i + 1) % n;
      return this._put(c, { kind: 'fruit', face: f });
    }
    return null;
  }
  _put(cell, item) {
    item.cell = cell; item.id = this.itemId++; item.born = this.time;
    this.items.set(cell, item);
    this.events.push({ type: 'spawn', item });
    return item;
  }
  _randomFree(ok) {
    for (let i = 0; i < 300; i++) {
      const c = Math.floor(this.rand() * this.cube.count);
      if (!this.solid[c] && !this.occ[c] && !this.items.has(c) && this.lava[c] < 0 && !this.ice[c] && !this.crack[c] && this.belt[c] < 0 && ok(c)) return c;
    }
    return -1;
  }
  _spawnGold() {
    const here = this.face;
    const c = this._randomFree((x) => this.cube.face[x] !== here && this.faces[this.cube.face[x]].lit)
    const cell = c >= 0 ? c : this._randomFree((x) => this.cube.face[x] === opp(here));
    if (cell >= 0) this._put(cell, { kind: 'gold', ttl: 11, max: 11 });
  }
  _spawnRune() {
    const near = this.cube.dist(this.body.head.cell, (c) => this.solid[c], 13);
    const c = this._randomFree((x) => near[x] > 4);
    if (c < 0) return;
    const pool = ['ghost', 'slow', 'magnet', 'double', 'star', 'star'], len = this.body.len;
    if (len > 12) pool.push('trim', 'trim');
    if (len > 24) pool.push('trim', 'trim', 'trim');       // 越长越容易掉减短
    if (this.hearts > 0 && this.lives < MAX_LIVES) pool.push('heart', 'heart');
    this._put(c, { kind: 'rune', rune: pool[Math.floor(this.rand() * pool.length)], ttl: 14, max: 14 });
  }

  /** 毒菇：吃了猛长一截。每个面先种几朵，之后在老菇旁边冒新的 */
  _spawnSpore(f = -1) {
    const old = [...this.items.values()].filter((i) => i.kind === 'spore');
    if (f < 0 && old.length >= SPORE.cap) return;
    const near = this.cube.dist(this.body.head.cell, null, 4), seed = old.length && old[Math.floor(this.rand() * old.length)].cell;
    const by = f < 0 && old.length ? this.cube.dist(seed, null, 2) : null;
    const c = this._randomFree((x) => near[x] < 0 && (f < 0 || this.cube.face[x] === f) && (!by || by[x] > 0));
    if (c >= 0) this._put(c, { kind: 'spore' });
  }

  // ---------------------------------------------------------------- 主循环
  get speed() {
    const lit = this.faces.filter((f) => f.lit).length;
    return this.world.speed * (1 + lit * 0.03) * (this.effects.slow ? 0.62 : 1) * (this.zen ? 0.85 : 1) * (this.belt[this.body.head.cell] >= 0 ? 1.3 : 1);
  }
  get mult() { return Math.min(9, Math.max(1, this.combo)) * (this.effects.double ? 2 : 1); }

  tick(dt) {
    if (this.over) return;
    this.time += dt;
    if (this.combo && (this.comboT -= dt) <= 0) { this.combo = 0; this.events.push({ type: 'combo0' }); }
    if (this.wantDive > 0) this.wantDive -= dt;
    for (const k in this.effects) if ((this.effects[k] -= dt) <= 0) {
      // 效果到点时头正压在危险上：最多再宽限一秒让人走出来
      if (this.effects[k] > -1 && (k === 'star' || k === 'ghost') && this._inside()) continue;
      delete this.effects[k]; this.events.push({ type: 'expire', rune: k });
    }
    if ((this.runeT -= dt) <= 0) { this.runeT = 10 + this.rand() * 4; this._spawnRune(); }
    for (const it of this.items.values()) if (it.ttl !== undefined && (it.ttl -= dt) <= 0) {
      this.items.delete(it.cell); this.events.push({ type: 'gone', item: it });
    }
    if (this.world.crumble && !this.zen) for (let c = 0; c < this.crack.length; c++) if (this.crack[c] > 0) {
      const was = this.isHole(c);
      this.crack[c] = Math.max(0, this.crack[c] - dt);
      if (!was && this.isHole(c)) this.events.push({ type: 'fall', cell: c });
      if (was && !this.isHole(c)) { this.crack[c] = 0; this.events.push({ type: 'regrow', cell: c }); }
    }
    if ((this.rivalT -= dt) <= 0) this._spawnRival();
    if (this.rival) this._tickRival(dt);
    if (!this.zen) {
      if (this.world.bugs) this._tickBugs(dt);
      if (this.world.spores && (this.sporeT -= dt) <= 0) { this.sporeT = SPORE.every; this._spawnSpore(); }
      if (this.world.twist) this._tickTwist(dt);
      if (this.world.tide) this._tickTide(dt);
      if (this.world.storm) this._tickStorm(dt);
    }
    if (this.over) return;

    const b = this.body, h = b.head;
    this._steer();
    b.t += dt * this.speed;
    if (this.lavaState(h.cell) === 2 && !this.effects.star) return this._die('lava');
    if (b.t < 1) return;

    // ---- 正要跨出这一格
    if (this.wantDive > 0 && this._dive()) return;
    const c = this.cube.next(h.cell, h.dout), why = this.danger(c);
    if (why) {
      if (this.zen && why === 'self') this._bite(c);
      else {
        if (this.grace === GRACE) this.events.push({ type: 'danger' });
        if ((this.grace -= dt) > 0) { b.t = 0.999; return; }
        return this._die(why);
      }
    }
    if (this.grace < GRACE) this.grace = GRACE;
    const nf = this.cube.face[c], of = this.face, dir = this.cube.turn(h.cell, h.dout);
    if (nf !== of) { this.up = rollDir(this.up, of, h.dout); this.events.push({ type: 'edge', from: of, to: nf }); }
    this._enter(c, dir, false);
  }

  _enter(c, dir, warp) {
    const b = this.body, over = b.t - 1;
    const leaving = b.grow ? -1 : b.cells[Math.min(b.len, b.cells.length - 1)].cell;
    b.advance(c, dir, warp);
    b.t = Math.max(0, Math.min(0.4, over));
    b.turned = false;
    if (this.effects.star) this._smash(c);
    const bd = this.belt[c];
    if (bd >= 0 && bd !== opp(dir)) {                       // 迎着箭头上去不会掉头，只是直穿过去
      b.turned = true;
      if (bd !== dir) { b.head.dout = bd; this.events.push({ type: 'belt', cell: c, old: dir, t: b.t }); }
    }
    this._mark();
    if (this.world.crumble && !this.zen && leaving >= 0 && !this.occ[leaving] && !this.items.has(leaving)) {
      this.crack[leaving] = CRUMBLE.back; this.events.push({ type: 'crack', cell: leaving });
    }
    this.events.push({ type: 'step', cell: c });
    if (this.effects.magnet) this._pull(c);
    const it = this.items.get(c);
    if (it) this._take(it, c);
    this._steer();
  }

  /** 头是不是正压在别的东西上（无敌、幽身到点时用） */
  _inside() {
    const h = this.body.head.cell, hit = (b, from) => b.cells.some((e, i) => i >= from && i < b.solidLen && e.cell === h);
    return hit(this.body, 1) || (this.rival && hit(this.rival, 0)) || this.lavaState(h) === 2;
  }
  /** 无敌时踏进一格：石头、甲虫、影蛇都撞碎 */
  _smash(c) {
    if (this.solid[c]) { this.solid[c] = 0; const pts = 20 * this.mult; this.score += pts; this.events.push({ type: 'smash', cell: c, pts }); }
    for (const g of this.bugs.filter((x) => x.cell === c)) this._bugDies(g);
    if (this.occ[c] & 2) this._rivalDies();
  }

  _steer() {
    const b = this.body, h = b.head;
    while (this.queue.length) {
      if (b.turned || this.ice[h.cell]) return;
      const d = this.world4(this.queue[0]);
      if (d === h.dout || d === opp(h.din)) { this.queue.shift(); continue; }
      const why = b.t >= LATE && this.danger(this.cube.next(h.cell, h.dout));
      if (b.t < LATE || why) {
        this.queue.shift();
        const old = h.dout;
        h.dout = d; b.turned = true; this.stats.turns++;
        this.events.push({ type: 'turn', cell: h.cell, old, t: b.t });
        if (why && b.t > 0.8 && !this.danger(this.cube.next(h.cell, d))) {
          this.stats.close++; const pts = 5 * this.mult; this.score += pts;
          this.events.push({ type: 'close', cell: h.cell, pts });
        }
      }
      return;
    }
  }

  // ---------------------------------------------------------------- 穿心
  /** 穿过立方体中心，从正对面钻出来。落点被占时找最近的、前方有路的格子。 */
  diveTarget() {
    const h = this.body.head, n = this.face;
    const dir = diveDir(h.dout, n, h.dout);
    const clear = (c) => {
      let p = c, d = dir;
      for (let i = 0; i < 4; i++) {
        if (this.danger(p) || this.lavaState(p) || this.belt[p] >= 0 || this.marked(p)) return false;
        const q = this.cube.next(p, d); d = this.cube.turn(p, d); p = q;
      }
      return true;
    };
    const a = this.cube.anti[h.cell], face = this.cube.face[a];
    if (clear(a)) return { cell: a, dir };
    const ds = this.cube.dist(a, null, 4);
    let best = -1;
    for (let c = 0; c < ds.length; c++) if (ds[c] > 0 && this.cube.face[c] === face && clear(c) && (best < 0 || ds[c] < ds[best])) best = c;
    return best < 0 ? null : { cell: best, dir };
  }
  _dive() {
    const tgt = this.diveTarget();
    this.wantDive = 0;
    if (!tgt) { this.events.push({ type: 'nodive' }); return false; }
    const n = this.face, h = this.body.head, from = h.cell;
    this.up = diveDir(this.up, n, h.dout);
    this.energy = 0;
    this.stats.dives++;
    this.grace = GRACE;
    this.events.push({ type: 'dive', from, to: tgt.cell });
    this._enter(tgt.cell, tgt.dir, true);
    if (!this.over) this._shock(tgt.cell);
    return true;
  }
  /** 穿心落地的震波：两格之内的甲虫和毒菇都震碎 */
  _shock(c) {
    const near = this.cube.dist(c, null, 2);
    for (const g of this.bugs.filter((x) => near[x.cell] >= 0)) this._bugDies(g);
    for (const it of [...this.items.values()]) if (it.kind === 'spore' && near[it.cell] >= 0) { this.items.delete(it.cell); this.events.push({ type: 'squash', item: it, cell: it.cell }); }
  }

  // ---------------------------------------------------------------- 吃
  _pull(c) {
    const near = this.cube.dist(c, null, 2);
    for (const it of [...this.items.values()]) if (near[it.cell] > 0 && it.kind !== 'spore') {
      this.items.delete(it.cell); this.events.push({ type: 'pull', item: it, to: c }); this._take(it, c, true);
    }
  }
  _take(it, c) {
    this.items.delete(it.cell);
    if (it.kind === 'spore') {
      const good = !!this.effects.star, pts = good ? 20 * this.mult : 0;
      if (good) this.score += pts; else { this.body.pending += SPORE.grow; this.combo = 0; }
      this.events.push({ type: 'spore', item: it, cell: c, good, pts });
      return;
    }
    if (it.kind === 'rune') {
      this.stats.runes++;
      if (it.rune === 'trim') {
        const cut = Math.max(0, Math.min(Math.floor(this.body.len / 3), this.body.len - 5));
        this._shorten(cut);
      } else if (it.rune === 'heart') { this.hearts--; this.lives = Math.min(MAX_LIVES, this.lives + 1); } else this.effects[it.rune] = RUNES[it.rune].dur;
      this.events.push({ type: 'rune', item: it, cell: c });
      return;
    }
    this.combo++; this.comboT = COMBO_TIME; this.maxCombo = Math.max(this.maxCombo, this.combo);
    const pts = (it.kind === 'gold' ? 50 : 10) * this.mult;
    this.score += pts;
    if (it.kind === 'gold') {
      this.stats.gold++; this.energy = DIVE_COST;
      this.events.push({ type: 'gold', item: it, cell: c, pts });
      return;
    }
    this.eaten++;
    this.body.pending += this.world.grow;
    const wasFull = this.energy >= DIVE_COST;
    this.energy = Math.min(DIVE_COST, this.energy + 1);
    const f = this.faces[it.face];
    f.count++;
    this.events.push({ type: 'eat', item: it, cell: c, pts, frac: f.count / f.need, charged: !wasFull && this.energy >= DIVE_COST });
    if (f.count < f.need) this._spawnFruit(it.face);
    else {
      f.lit = true;
      const lit = this.faces.filter((x) => x.lit).length;
      const bonus = 100 * lit;
      this.score += bonus; this.comboT = COMBO_TIME + 1.5;
      this.events.push({ type: 'light', face: it.face, cell: c, lit, bonus });
      if (lit === 6) this._win(c);
      else this._spawnGold();
    }
  }
  _shorten(n) {
    if (n <= 0) return;
    const b = this.body, tail = b.cells.slice(b.len - n + 1, b.len + 1).map((e) => e.cell);
    b.len -= n; b.pending = 0; b.cells.length = Math.min(b.cells.length, b.len + 2);
    this._mark();
    this.events.push({ type: 'cut', cells: tail });
  }
  _bite(c) {
    const b = this.body, i = b.cells.findIndex((e, k) => k > 0 && e.cell === c);
    if (i > 0) { this._shorten(b.len - Math.max(3, i - 1)); this.combo = 0; }
  }

  _win(cell) {
    this.over = 'win';
    const shed = this.body.len * 10;
    const speedy = Math.max(0, Math.round((150 - this.time) * 5));
    this.score += shed + speedy;
    this.events.push({ type: 'win', cell, shed, speedy, len: this.body.len, time: this.time });
  }
  _die(why) {
    if (this.lives > 0) {                                   // 还有命：短一截、无敌一会儿，原地接着走
      this.lives--; this.combo = 0; this.grace = GRACE; this.air = TIDE.air; this.wantDive = 0;
      this.effects.star = Math.max(this.effects.star || 0, SAFE);
      this.events.push({ type: 'hurt', why, cell: this.body.head.cell, lives: this.lives });
      this._shorten(Math.max(0, Math.min(Math.floor(this.body.len / 3), this.body.len - 5)));
      return;
    }
    this.over = 'dead';
    this.why = why;
    this.events.push({ type: 'die', why, cell: this.body.head.cell });
  }

  // ---------------------------------------------------------------- 影蛇
  _spawnRival() {
    this.rivalT = Infinity;
    const ds = this.cube.dist(this.body.head.cell, null);
    const c = this._randomFree((x) => ds[x] > this.world.N * 1.4);
    if (c < 0) { this.rivalT = 2; return; }
    const f = this.cube.face[c];
    for (let d = 0; d < 6; d++) {
      if (d === f || d === opp(f)) continue;
      const b = new Body(this.cube, c, d, 6);
      if (b.cells.some((e) => this.solid[e.cell] || this.occ[e.cell])) continue;
      this.rival = b; this._mark();
      this.events.push({ type: 'rival', cell: c });
      return;
    }
    this.rivalT = 1;
  }
  _tickRival(dt) {
    const r = this.rival;
    r.t += dt * this.world.speed * 0.78;
    if (r.t < 1) return;
    r.t -= 1;
    const h = r.head;
    const bad = (c) => this.solid[c] || (this.occ[c] && !(this.occ[c] === 4)) || this.isHole(c) || this.lavaState(c) === 2;
    const next = this.cube.next(h.cell, h.dout);
    if (bad(next)) return this._rivalDies();
    // 礼让：要踏进的格子离玩家的头不到三步，就停住等一等。
    // 不然它会在撞上前 0.2 秒才冒出来，谁也反应不过来
    if ((r.wait || 0) < 9 && this.cube.dist(this.body.head.cell, null, 3)[next] >= 0) { r.wait = (r.wait || 0) + 1; r.t = 0.8; return; }
    r.wait = 0;
    r.advance(next, this.cube.turn(h.cell, h.dout), false);
    for (const g of this.bugs.filter((x) => x.cell === next)) this._bugDies(g, true);
    this._mark();
    const it = this.items.get(next);
    if (it) {
      this.items.delete(next);
      this.events.push({ type: 'steal', item: it });
      if (r.len < 16) r.pending += 2;
      if (it.kind === 'fruit') this._spawnFruit(it.face);
    }
    // 玩家正前方两格留给玩家：影蛇不会突然插到脸前
    const ahead = new Set(); let c = this.body.head.cell, d = this.body.head.dout;
    for (let i = 0; i < 3; i++) { const m = this.cube.next(c, d); d = this.cube.turn(c, d); c = m; ahead.add(m); }
    r.head.dout = this._rivalThink(r, bad, ahead);
  }
  _rivalThink(r, bad, ahead) {
    const h = r.head, opts = [];
    for (let d = 0; d < 6; d++) { const m = this.cube.nbr[h.cell * 6 + d]; if (m >= 0 && d !== opp(h.din) && !bad(m)) opts.push([d, m]); }
    if (!opts.length) return h.din;
    // 影蛇是胆小的小偷：只惦记离自己更近的果实，也不往玩家头边凑。这样撞上它总是玩家自己走过去的
    const pd = this.cube.dist(this.body.head.cell, null), rd = this.cube.dist(h.cell, null);
    const goals = [...this.items.values()].filter((i) => i.kind === 'fruit' && rd[i.cell] < pd[i.cell]).map((i) => i.cell);
    const field = goals.length ? this.cube.dist(goals, bad) : null;
    let best = opts[0][0], bs = -1e9;
    for (const [d, m] of opts) {
      const room = this.cube.dist(m, bad, 5).reduce((a, v) => a + (v >= 0), 0);
      const s = -(!field ? 0 : field[m] < 0 ? 60 : field[m]) + Math.min(room, 24) * 0.8 - (pd[m] <= 2 ? 40 : 0) + (d === h.din ? 0.3 : 0) - (ahead.has(m) ? 200 : 0) + this.rand() * 2;
      if (s > bs) { bs = s; best = d; }
    }
    return best;
  }
  _rivalDies() {
    const r = this.rival, cells = r.cells.slice(0, r.len).map((e) => e.cell);
    this.rival = null; this._mark(); this.rivalT = 9;
    const pts = 150 * (this.effects.double ? 2 : 1);
    this.score += pts; this.energy = DIVE_COST; this.stats.rival++;
    this.events.push({ type: 'rivaldie', cells, pts });
  }

  // ---------------------------------------------------------------- 甲虫：占一格、沿直线巡逻，碰壁才拐弯
  _bugOk(c) { return !this.solid[c] && !this.occ[c] && !this.isHole(c) && this.lavaState(c) !== 2 && this.belt[c] < 0 && this.items.get(c)?.kind !== 'spore'; }
  _spawnBug() {
    const near = this.cube.dist(this.body.head.cell, null, 7), others = this.bugs.length ? this.cube.dist(this.bugs.map((g) => g.cell), null, 3) : null;
    const c = this._randomFree((x) => near[x] < 0 && !(others?.[x] >= 0));
    if (c < 0) return;
    const f = this.cube.face[c], dir = [faceU(f), faceV(f), opp(faceU(f)), opp(faceV(f))][Math.floor(this.rand() * 4)];
    const g = { id: this.bugId++, cell: c, from: c, dir, was: dir, t: this.rand(), stuck: 0 };
    this.bugs.push(g); this._mark(); this.events.push({ type: 'bug', cell: c });
  }
  _tickBugs(dt) {
    if (this.bugs.length < this.world.bugs && (this.bugT -= dt) <= 0) { this.bugT = 7; this._spawnBug(); }
    let near = null;
    for (const g of [...this.bugs]) {
      if ((g.t += dt * this.world.speed * 0.36) < 1) continue;
      g.t -= 1; near ||= this.cube.dist(this.body.head.cell, null, 2);
      const f = this.cube.face[g.cell], all = [g.dir, cross(f, g.dir), opp(cross(f, g.dir)), opp(g.dir)], open = all.filter((d) => this._bugOk(this.cube.next(g.cell, d)));
      if (!open.length) { g.from = g.cell; g.was = g.dir; if (++g.stuck >= 2) this._bugDies(g, false, true); continue; }
      g.stuck = 0;
      const go = open.filter((d) => near[this.cube.next(g.cell, d)] < 0);          // 离玩家的头两步之内不主动凑近，撞上它总是玩家自己走过去的
      g.from = g.cell; g.was = g.dir;
      if (!go.length) continue;
      let d = go[0];
      if (d !== g.dir || this.rand() < 0.1) { const side = go.filter((x) => x !== opp(g.dir)); d = side.length ? side[Math.floor(this.rand() * side.length)] : go[0]; }
      const to = this.cube.next(g.cell, d); g.dir = this.cube.turn(g.cell, d); g.was = d; g.cell = to; this._mark();
    }
  }
  _bugDies(g, quiet = false, boxed = false) {
    this.bugs = this.bugs.filter((x) => x !== g); this.bugT = 7; this._mark();
    const pts = quiet ? 0 : (boxed ? 80 : 30) * this.mult; this.score += pts; if (!quiet) this.stats.bugs++;
    this.events.push({ type: 'bugdie', cell: g.cell, id: g.id, pts, boxed });
  }

  // ---------------------------------------------------------------- 雷雨：先亮红圈，再劈下来
  marked(c) { return this.bolts.some((b) => b.cells.includes(c)); }
  _tickStorm(dt) {
    if ((this.boltT -= dt) <= 0) {
      this.boltT = BOLT.every * (0.85 + this.rand() * 0.5);
      const near = this.cube.dist(this.body.head.cell, null, 8), chase = this.rand() < 0.7;
      const c = this._randomFree((x) => (chase ? near[x] >= 3 : near[x] < 0));
      if (c >= 0) { const cells = [c]; for (let d = 0; d < 6; d++) { const m = this.cube.nbr[c * 6 + d]; if (m >= 0) cells.push(m); } const b = { cell: c, cells, t: BOLT.warn }; this.bolts.push(b); this.events.push({ type: 'mark', cell: c, bolt: b }); }
    }
    for (const b of [...this.bolts]) if ((b.t -= dt) <= 0) {
      this.bolts.splice(this.bolts.indexOf(b), 1); this.events.push({ type: 'bolt', cell: b.cell, bolt: b });
      for (const g of this.bugs.filter((x) => b.cells.includes(x.cell))) this._bugDies(g);
      for (const c of b.cells) if (this.items.get(c)?.kind === 'spore') { const it = this.items.get(c); this.items.delete(c); this.events.push({ type: 'squash', item: it, cell: c }); }
      if (this.rival && this.rival.cells.some((e, i) => i < this.rival.solidLen && b.cells.includes(e.cell))) this._rivalDies();
      if (this.effects.star) continue;
      const i = this.body.cells.findIndex((e, k) => k < this.body.solidLen && b.cells.includes(e.cell));
      if (i === 0 || i === 1) { this._die('bolt'); if (this.over) return; } else if (i > 1) { const n = this.body.len - Math.max(3, i); if (n > 0) { this.events.push({ type: 'zap', cell: this.body.cells[i].cell, n }); this._shorten(n); } }
    }
  }

  // ---------------------------------------------------------------- 潮汐：头在水下就开始憋气
  _tickTide(dt) {
    const k = this.tideAt(), up = this.time % TIDE.period;
    if (up >= TIDE.rise - 1.2 && up - dt < TIDE.rise - 1.2) this.events.push({ type: 'tide' });
    this.wet = k > 0 && this.under(this.body.head.cell);
    if (!this.wet) { this.air = Math.min(TIDE.air, this.air + dt * 6); return; }
    if (!this.effects.star && (this.air -= dt) <= 0) { this.air = TIDE.air; this._die('drown'); }
  }
  /** 这一格现在或涨满之后会不会被淹 */
  floods(c) { return !!this.world.tide && !this.zen && this.time % TIDE.period > TIDE.rise - 1.5 && this.time % TIDE.period < TIDE.fall + 1.5 && this.under(c, this.waterY(1)); }

  // ---------------------------------------------------------------- 魔方：整层转 90°
  _tickTwist(dt) {
    const w = this.twist;
    if (w) {
      if ((w.t -= dt) > 0) return;
      this.twist = null; this.twistT = TWIST.every;
      if (this._slabFree(w.map, 2)) this._turnSlab(w); else this.events.push({ type: 'jam', twist: w });
      return;
    }
    if ((this.twistT -= dt) > 0) return;
    this.twistT = 1.5; const N = this.world.N;
    for (let i = 0; i < 24; i++) {
      const axis = Math.floor(this.rand() * 3), layer = Math.floor(this.rand() * N), sign = this.rand() < 0.5 ? 1 : -1, map = this.cube.slab(axis, layer, sign);
      if (!this._slabFree(map, 4)) continue;
      this.twist = { axis, layer, sign, map, t: TWIST.warn }; this.events.push({ type: 'twistwarn', twist: this.twist }); return;
    }
  }
  /** 有蛇压着、或离头太近的层不能转 */
  _slabFree(map, gap) {
    const near = this.cube.dist(this.body.head.cell, null, gap);
    for (const c of map.keys()) if (near[c] >= 0 || this.occ[c] & 3) return false;
    return !this.body.cells.some((e) => map.has(e.cell)) && !this.rival?.cells.some((e) => map.has(e.cell));
  }
  _turnSlab({ axis, sign, map, layer }) {
    for (const k of ['solid', 'ice', 'lava', 'crack', 'belt']) { const a = this[k], old = a.slice(); for (const [c, to] of map) a[to] = k === 'belt' && old[c] >= 0 ? spinDir(old[c], axis, sign) : old[c]; }
    const moved = [...this.items.values()].filter((it) => map.has(it.cell));
    for (const it of moved) this.items.delete(it.cell);
    for (const it of moved) { it.cell = map.get(it.cell); this.items.set(it.cell, it); }
    for (const g of this.bugs) if (map.has(g.cell)) { g.cell = map.get(g.cell); g.from = g.cell; g.dir = g.was = spinDir(g.dir, axis, sign); }
    for (const b of this.bolts) { if (map.has(b.cell)) b.cell = map.get(b.cell); }
    this._mark();
    this.events.push({ type: 'twist', axis, sign, map, layer, items: moved });
  }
}
