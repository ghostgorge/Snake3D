// 一局游戏的全部规则。不碰渲染、不碰声音、不碰 DOM，只往 events 里写"发生了什么"。
// 同一个种子 + 同一串输入 = 同一局，这让每日挑战公平，也让 AI 能拿来做平衡测试。
import { makeCube, cross, opp, rollDir, diveDir, faceU } from './topo.js';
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
  constructor({ world, seed = 1, mode = 'climb', score = 0, energy = DIVE_COST, combo = 0 }) {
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
    this.queue = [];
    this.wantDive = 0;
    this.grace = GRACE;
    this.over = null;
    this.stats = { dives: 0, close: 0, gold: 0, runes: 0, rival: 0, turns: 0 };

    const n = this.cube.count;
    this.solid = new Uint8Array(n);
    this.ice = new Uint8Array(n);
    this.lava = new Int8Array(n).fill(-1);
    this.crack = new Float32Array(n);          // >0 表示塌陷倒计时
    this.occ = new Uint8Array(n);
    this.items = new Map();                    // cell -> item
    this.faces = Array.from({ length: 6 }, () => ({ count: 0, need: world.need, lit: false }));
    this.itemId = 0;
    this.runeT = 9;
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
  isHole(c) { return this.crack[c] > 0 && this.crack[c] < CRUMBLE.back - CRUMBLE.crack; }

  _mark() {
    this.occ.fill(0);
    const b = this.body;
    for (let i = 0; i < b.solidLen && i < b.cells.length; i++) this.occ[b.cells[i].cell] = 1;
    if (this.rival) for (let i = 0; i < this.rival.solidLen && i < this.rival.cells.length; i++) this.occ[this.rival.cells[i].cell] |= 2;
  }

  /** 头进入 c 会怎样：'' 安全，否则是死因 */
  danger(c) {
    if (this.solid[c]) return 'rock';
    if (this.isHole(c)) return 'hole';
    if (this.occ[c] && !this.effects.ghost) return this.occ[c] & 1 ? 'self' : 'rival';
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
      if (!relax && (near[c] >= 0 || this.ice[c] || this.lava[c] >= 0)) continue;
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
      if (!this.solid[c] && !this.occ[c] && !this.items.has(c) && this.lava[c] < 0 && !this.ice[c] && !this.crack[c] && ok(c)) return c;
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
    const pool = ['ghost', 'slow', 'magnet', 'double'];
    if (this.body.len > 16) pool.push('trim', 'trim');
    this._put(c, { kind: 'rune', rune: pool[Math.floor(this.rand() * pool.length)], ttl: 14, max: 14 });
  }

  // ---------------------------------------------------------------- 主循环
  get speed() {
    const lit = this.faces.filter((f) => f.lit).length;
    return this.world.speed * (1 + lit * 0.03) * (this.effects.slow ? 0.62 : 1) * (this.zen ? 0.85 : 1);
  }
  get mult() { return Math.min(9, Math.max(1, this.combo)) * (this.effects.double ? 2 : 1); }

  tick(dt) {
    if (this.over) return;
    this.time += dt;
    if (this.combo && (this.comboT -= dt) <= 0) { this.combo = 0; this.events.push({ type: 'combo0' }); }
    if (this.wantDive > 0) this.wantDive -= dt;
    for (const k in this.effects) if ((this.effects[k] -= dt) <= 0) { delete this.effects[k]; this.events.push({ type: 'expire', rune: k }); }
    if ((this.runeT -= dt) <= 0) { this.runeT = 12 + this.rand() * 5; this._spawnRune(); }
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
    if (this.over) return;

    const b = this.body, h = b.head;
    this._steer();
    b.t += dt * this.speed;
    if (this.lavaState(h.cell) === 2) return this._die('lava');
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
        if (this.danger(p) || this.lavaState(p)) return false;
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
    return true;
  }

  // ---------------------------------------------------------------- 吃
  _pull(c) {
    const near = this.cube.dist(c, null, 2);
    for (const it of [...this.items.values()]) if (near[it.cell] > 0) {
      this.items.delete(it.cell); this.events.push({ type: 'pull', item: it, to: c }); this._take(it, c, true);
    }
  }
  _take(it, c) {
    this.items.delete(it.cell);
    if (it.kind === 'rune') {
      this.stats.runes++;
      if (it.rune === 'trim') {
        const cut = Math.max(0, Math.min(Math.floor(this.body.len / 3), this.body.len - 5));
        this._shorten(cut);
      } else this.effects[it.rune] = RUNES[it.rune].dur;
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
    const bad = (c) => this.solid[c] || this.occ[c] || this.isHole(c) || this.lavaState(c) === 2;
    const next = this.cube.next(h.cell, h.dout);
    if (bad(next)) return this._rivalDies();
    // 礼让：要踏进的格子离玩家的头不到三步，就停住等一等。
    // 不然它会在撞上前 0.2 秒才冒出来，谁也反应不过来
    if ((r.wait || 0) < 9 && this.cube.dist(this.body.head.cell, null, 3)[next] >= 0) { r.wait = (r.wait || 0) + 1; r.t = 0.8; return; }
    r.wait = 0;
    r.advance(next, this.cube.turn(h.cell, h.dout), false);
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
}
