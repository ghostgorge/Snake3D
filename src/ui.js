// 界面层。只读游戏状态、只发回调，不改规则。
import { HUES, WORLDS, RUNES } from './worlds.js';
import { SKINS, drawIcon } from './art.js';
import { save, persist, L, dayNumber } from './save.js';
import { tiles, shareText, poster, mmss } from './share.js';
import { COMBO_TIME, DIVE_COST, MAX_LIVES } from './sim.js';
import { canFull, isFull } from './full.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
export const touch = () => matchMedia('(pointer: coarse)').matches;

/** 皮肤头像：一张小圆脸 */
export function face(skin, size = 124) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.scale(size / 100, size / 100);
  const t = document.createElement('canvas'); t.width = 512; t.height = 256; skin.draw(t.getContext('2d'));
  const line = '#' + skin.line.toString(16).padStart(6, '0'), head = '#' + skin.head.toString(16).padStart(6, '0');
  g.strokeStyle = line; g.lineWidth = 5;
  g.beginPath(); g.roundRect(24, 50, 52, 56, 22); g.stroke(); g.save(); g.clip(); g.translate(50, 78); g.rotate(Math.PI / 2); g.drawImage(t, 0, 40, 330, 176, -30, -27, 100, 54); g.restore();
  g.beginPath(); g.ellipse(50, 44, 35, 31, 0, 0, 7); g.stroke(); g.fillStyle = head; g.fill();
  const HAT = { leaf: '#8edc55', koi: '#f2552c', bee: '#33210a', swirl: '#2350b8', curl: '#2c7a34', horn: '#ff8a2a', cube: '#f8d75e', pin: '#d8274a' }[skin.hat]; g.fillStyle = HAT;
  if (skin.hat === 'leaf') for (const s of [1, -1]) { g.beginPath(); g.ellipse(50 + s * 11, 10, 12, 6, s * -0.4, 0, 7); g.fill(); }
  else if (skin.hat === 'horn' || skin.hat === 'bee') for (const s of [1, -1]) { g.beginPath(); g.moveTo(50 + s * 12, 18); g.lineTo(50 + s * 24, 1); g.lineTo(50 + s * 25, 20); g.fill(); }
  else { g.beginPath(); skin.hat === 'cube' ? g.roundRect(41, 3, 17, 17, 4) : g.arc(50, 13, skin.hat === 'koi' ? 10 : 7, 0, 7); g.fill(); }
  for (const s of [1, -1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(50 + s * 15, 40, 11.5, 0, 7); g.fill(); g.fillStyle = '#14181c'; g.beginPath(); g.arc(50 + s * 14, 41, 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(50 + s * 14 + 2.5, 38, 2.4, 0, 7); g.fill(); g.fillStyle = '#ff8a8abb'; g.beginPath(); g.ellipse(50 + s * 24, 55, 5, 3.4, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#14181c'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(50, 53, 6, 0.4, 2.7); g.stroke();
  return c;
}

export class UI {
  constructor(cb) {
    this.cb = cb; this.shown = 0; this.netKey = ''; this.chipKey = '';
    const arc = (a, b) => { const p = (t) => [50 + 46 * Math.cos(t), 50 + 46 * Math.sin(t)].map((v) => v.toFixed(1)).join(' '); return `<path d="M${p(a)}A46 46 0 0 1 ${p(b)}"/>`; };
    $('#arcs').innerHTML = [0, 1, 2].map((i) => arc(-Math.PI / 2 + i * 2.094 + 0.16, -Math.PI / 2 + (i + 1) * 2.094 - 0.16)).join('');
    $('#net').innerHTML = '<div></div>'.repeat(6) + '<em></em>';
    const heart = '<svg viewBox="0 0 24 24"><path d="M12 20C2 13 4 5 9 5c2 0 3 1.5 3 3 0-1.5 1-3 3-3 5 0 7 8-3 15z"/></svg>'; $('#lives').innerHTML = heart.repeat(MAX_LIVES);
    const on = (id, f) => $(id).addEventListener('click', (e) => { e.currentTarget.blur(); cb.click(); f(); });
    on('#play', () => cb.play('climb')); on('#daily', () => this.dailyPanel()); on('#zen', () => cb.play('zen')); on('#skins', () => this.skinPanel());
    on('#setBtn', () => this.settings()); on('#pauseBtn', () => cb.pause()); on('#langBtn', () => { save.lang = save.lang === 'zh' ? 'en' : 'zh'; persist(); this.lang(); });
    $('#diveBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); cb.dive(); });
    this.lang();
  }
  lang() {
    document.documentElement.lang = save.lang === 'zh' ? 'zh-CN' : 'en'; document.title = L('立方之蛇', 'Cube Serpent');
    document.querySelectorAll('[data-zh]').forEach((e) => { e.textContent = e.dataset[save.lang]; });
    $('#langBtn').textContent = L('EN', '中'); $('#pauseBtn').ariaLabel = L('暂停', 'Pause'); $('#setBtn').ariaLabel = L('设置', 'Settings'); this.title(); this.netKey = this.chipKey = '';
  }
  theme(w) { const r = document.documentElement.style; r.setProperty('--ink', w.ink); r.setProperty('--sky', w.sky[0]); document.body.classList.toggle('dark', !!w.dark); $('meta[name=theme-color]').content = w.sky[0]; }
  screen(name) { $('#title').hidden = name !== 'title'; $('#hud').hidden = name !== 'play'; if (name === 'title') { this.title(); this.hint(''); } }

  title() {
    const max = Math.min(save.stats.world, WORLDS.length), fl = $('#floors'); fl.innerHTML = '';
    if (max > 1) {
      const at = save.start = Math.min(save.start, max - 1), w = WORLDS[at], go = (d, text, label) => { const b = el('button', '', text), i = at + d; b.ariaLabel = label; b.disabled = i < 0 || i >= max; b.onclick = () => { save.start = i; persist(); this.cb.click(); this.cb.preview(i); this.title(); }; return b; };
      fl.append(go(-1, '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', L('上一层', 'Previous floor')), el('span', '', `${L(`从第 ${at + 1} 层开始`, `Start at floor ${at + 1}`)}<b>${L(w.zh, w.en)}</b>`), go(1, '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>', L('下一层', 'Next floor')));
    }
    fl.hidden = max <= 1;
    const d = save.daily[dayNumber()]; $('#dailyTag').textContent = d?.win ? '✓' : L('新', 'New');
    const fresh = SKINS.filter((s) => save.owned.includes(s.id) && !save.seen['skin-' + s.id] && s.need).length; $('#skinTag').textContent = fresh || '';
    $('#bestLine').textContent = save.best.climb ? L(`最高分 ${save.best.climb}`, `Best ${save.best.climb}`) : '';
  }

  // ---------------------------------------------------------------- 对局 HUD
  hud(sim, dt) {
    this.shown += (sim.score - this.shown) * (1 - Math.exp(-dt * 11)); if (sim.score - this.shown < 0.6) this.shown = sim.score;
    const s = String(Math.round(this.shown)); if ($('#score').textContent !== s) $('#score').textContent = s;
    const c = $('#combo'); c.classList.toggle('on', sim.combo > 1);
    if (sim.combo > 1) { c.firstChild.style.transform = `scaleX(${Math.max(0, Math.min(1, sim.comboT / COMBO_TIME))})`; c.lastChild.textContent = `×${sim.mult}`; }
    // 罗盘：以当前面为中心展开。上下左右就是按那个方向会翻到的面，最右边是正对面（穿心会到的面）
    // 多面体没有固定的展开图，就从蛇头往四个方向各直走一趟，看先碰到哪个面
    const f = sim.face, q = sim.cube, hue = q.hue, at = sim.body.head.cell, go = (s) => { if (q.slab) return sim.world4(s); let c = at, d = sim.world4(s); for (let i = 0; i < 40 && q.face[c] === f; i++) { const m = q.next(c, d); d = q.turn(c, d); c = m; } return q.face[c]; };
    if (this.netAt !== at || this.netUp !== sim.up) { this.netAt = at; this.netUp = sim.up; this.net = [[go(0), 1, 2], [go(3), 2, 1], [f, 2, 2], [go(1), 2, 3], [go(2), 3, 2], [q.face[q.anti[at]], 2, 5]]; }
    const order = this.net, isle = sim.tidal ? sim.isle : -1;
    const gold = new Set([...sim.items.values()].filter((i) => i.kind === 'gold').map((i) => sim.cube.face[i.cell]));
    const key = order.map(([k]) => `${k},${sim.faces[k].count}${gold.has(k)}${isle === k}`).join();
    if (key !== this.netKey) {
      this.netKey = key; const cells = $('#net').children;
      order.forEach(([k, r, col], i) => { const e = cells[i], q = sim.faces[k], left = q.need - q.count; e.style.gridArea = `${r}/${col}`; e.style.setProperty('--h', HUES[hue[k]].css); e.className = (q.lit ? 'lit ' : '') + (i === 2 ? 'cur ' : '') + (isle === k ? 'isle ' : '') + (gold.has(k) ? 'gold' : ''); e.innerHTML = q.lit || gold.has(k) ? '' : left > 4 ? `<u>${left}</u>` : '<b></b>'.repeat(left); });
      cells[6].textContent = sim.F === 6 && sim.cube.slab ? '' : `${sim.faces.filter((x) => x.lit).length}/${sim.F}`;
    }
    const btn = $('#diveBtn'); if (this.en !== sim.energy) { this.en = sim.energy; [...$('#arcs').children].forEach((p, i) => p.setAttribute('class', i < sim.energy ? 'f' : '')); btn.classList.toggle('ready', sim.energy >= DIVE_COST); }
    if (this.lv !== sim.lives) { const less = this.lv > sim.lives; this.lv = sim.lives; [...$('#lives').children].forEach((h, i) => h.classList.toggle('on', i < sim.lives)); $('#lives').hidden = sim.mode !== 'climb'; $('#lives').classList.toggle('bump', !less); void $('#lives').offsetWidth; }
    const fx = sim.wet ? { ...sim.effects, air: sim.air } : sim.effects, ef = Object.keys(fx), ck = ef.join(); const box = $('#chips');
    if (ck !== this.chipKey) { this.chipKey = ck; box.innerHTML = ''; for (const k of ef) { const e = el('div', 'chip'), cv = document.createElement('canvas'); cv.width = cv.height = 48; const g = cv.getContext('2d'); g.fillStyle = '#' + RUNES[k].color.toString(16).padStart(6, '0'); g.fillRect(0, 0, 48, 48); const ic = document.createElement('canvas'); ic.width = ic.height = 48; drawIcon(ic.getContext('2d'), k, 48, '#17323a'); g.drawImage(ic, 0, 0); e.append(cv, el('span', '', '')); box.append(e); } }
    ef.forEach((k, i) => { const t = `${L(RUNES[k].zh, RUNES[k].en)} ${Math.max(1, Math.ceil(fx[k]))}`; if (box.children[i].lastChild.textContent !== t) box.children[i].lastChild.textContent = t; });
  }
  resetHud(score = 0) { this.shown = score; this.netKey = this.chipKey = ''; this.en = this.lv = this.netAt = -1; $('#fx').innerHTML = ''; $('#toast').innerHTML = ''; }
  pop([x, y], text, big) { const e = el('div', 'pop' + (big ? ' big' : ''), text); e.style.transform = `translate(${x}px,${y - 30}px) translateX(-50%)`; $('#fx').append(e); setTimeout(() => e.remove(), 900); }
  toast(text, sub = '', color = '#fff') { const e = el('div', '', `${text}${sub ? `<small>${sub}</small>` : ''}`); e.style.setProperty('--c', color); $('#toast').replaceChildren(e); setTimeout(() => e.remove(), 1500); }
  hint(html) { const h = $('#hint'); if (this.hintNow === html) return; this.hintNow = html; if (html) h.innerHTML = html; h.classList.toggle('on', !!html); }
  intro(w, floor) { const e = $('#intro'); if (!w) { e.hidden = true; return; } e.hidden = false; e.children[0].textContent = floor; e.children[1].textContent = L(w.zh, w.en); e.children[2].textContent = L(w.tipZh, w.tipEn); }

  // ---------------------------------------------------------------- 面板
  open(html, { side = false, left = false, onClose = null } = {}) { const p = $('#panel'); p.innerHTML = html; p.style.animation = 'none'; void p.offsetWidth; p.style.animation = ''; $('#veil').hidden = false; $('#veil').scrollTop = 0; $('#veil').classList.toggle('side', side); $('#veil').classList.toggle('left', left); this.onClose = onClose; p.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.cb.click())); return p; }
  close() { if ($('#veil').hidden) return false; $('#veil').hidden = true; const f = this.onClose; this.onClose = null; f && f(); return true; }
  get modal() { return !$('#veil').hidden; }
  primary() { const b = document.querySelector(this.modal ? '#panel .gold' : '#title:not([hidden]) .gold'); b && b.click(); }

  _settings() { return `<div class="set"><label>${L('音乐', 'Music')}<input id="s-music" type="range" min="0" max="1" step=".05" value="${save.music}"></label><label>${L('音效', 'Sound')}<input id="s-sfx" type="range" min="0" max="1" step=".05" value="${save.sfx}"></label><label>${L('减少镜头晃动', 'Reduce camera motion')}<input id="s-calm" type="checkbox" ${save.calm ? 'checked' : ''}></label>${canFull() ? `<label>${L('全屏', 'Full screen')}<input id="s-full" type="checkbox" ${isFull() ? 'checked' : ''}></label>` : ''}</div>`; }
  _bind(p) { const f = () => { save.music = +p.querySelector('#s-music').value; save.sfx = +p.querySelector('#s-sfx').value; save.calm = p.querySelector('#s-calm').checked; persist(); this.cb.settings(); }; p.querySelectorAll('.set input:not(#s-full)').forEach((i) => i.addEventListener('input', f)); p.querySelector('#s-full')?.addEventListener('input', (e) => this.cb.full(e.currentTarget.checked)); }
  _keys() { return `<dl class="keys">${(touch() ? [[L('滑动', 'Swipe'), L('转向，手指不用抬起', 'Turn. No need to lift your finger')], [L('轻点', 'Tap'), L('穿心，从立方体对面钻出来', 'Dive through to the opposite face')]] : [[L('方向键 / WASD', 'Arrows / WASD'), L('转向', 'Turn')], [L('空格', 'Space'), L('穿心，从立方体对面钻出来', 'Dive through to the opposite face')], ['Esc / P', L('暂停', 'Pause')], ['R', L('重新开始', 'Restart')], ['M', L('静音', 'Mute')], ...(canFull() ? [['F11', L('全屏', 'Full screen')]] : [])]).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`; }
  settings() { const p = this.open(`<h2>${L('设置', 'Settings')}</h2>${this._settings()}${this._keys()}<div class="acts"><button class="tile gold big" id="ok">${L('好了', 'Done')}</button></div>`); this._bind(p); p.querySelector('#ok').onclick = () => this.close(); }
  pause() { const p = this.open(`<h2>${L('暂停', 'Paused')}</h2>${this._settings()}${this._keys()}<div class="acts"><button class="tile gold big" id="go">${L('继续', 'Resume')}</button><button class="tile" id="re">${L('重新开始', 'Restart')}</button><button class="tile" id="home">${L('回首页', 'Home')}</button></div>`, { onClose: () => this.cb.resume() }); this._bind(p); p.querySelector('#go').onclick = () => this.close(); p.querySelector('#re').onclick = () => { this.onClose = null; this.close(); this.cb.again(); }; p.querySelector('#home').onclick = () => { this.onClose = null; this.close(); this.cb.home(); }; }

  dailyPanel() {
    const n = dayNumber(), d = save.daily[n], w = this.cb.dailyWorld(n);
    const p = this.open(`<h2>${L('今日立方', 'Daily cube')} #${n}</h2><p class="sub">${L('所有人今天玩的是同一个立方体，明天换新的。', 'Everyone gets the same cube today. A new one arrives tomorrow.')}</p><div class="facts" style="grid-template-columns:repeat(2,minmax(0,1fr))"><dl><dt>${L('场景', 'World')}</dt><dd>${L(w.zh, w.en)}</dd></dl><dl><dt>${L('今日最佳', 'Best today')}</dt><dd>${d ? (d.win ? mmss(d.time) : L(`${d.lit}/6 面`, `${d.lit}/6 faces`)) : L('还没玩', 'Not played')}</dd></dl></div><div class="acts"><button class="tile gold big" id="go">${d ? L('再试一次', 'Try again') : L('开始', 'Play')}</button><button class="tile" id="no" style="grid-column:1/-1">${L('返回', 'Back')}</button></div>`);
    p.querySelector('#go').onclick = () => { this.close(); this.cb.play('daily'); }; p.querySelector('#no').onclick = () => this.close();
  }
  skinPanel() {
    const p = this.open(`<h2>${L('皮肤', 'Skins')}</h2><div class="skins"></div><p id="need"></p><div class="acts"><button class="tile gold big" id="ok">${L('好了', 'Done')}</button></div>`, { side: true, left: true, onClose: () => this.title() });
    const box = p.querySelector('.skins'), need = p.querySelector('#need');
    for (const s of SKINS) {
      const own = save.owned.includes(s.id), b = el('button', own ? '' : 'off'); b.append(face(s), el('span', '', L(s.zh, s.en))); b.ariaPressed = String(save.skin === s.id); if (own) save.seen['skin-' + s.id] = 1;
      b.onclick = () => { this.cb.click(); if (own) { save.skin = s.id; this.cb.skin(s); box.querySelectorAll('button').forEach((x) => { x.ariaPressed = String(x === b); }); need.textContent = ''; } else need.textContent = L(`${s.need.zh}（${Math.min(save.stats[s.need.stat], s.need.n)}/${s.need.n}）`, `${s.need.en} (${Math.min(save.stats[s.need.stat], s.need.n)}/${s.need.n})`); persist(); };
      box.append(b);
    }
    p.querySelector('#ok').onclick = () => this.close(); persist();
  }

  result(r, stage, w) {
    const why = { self: L('咬到了自己', 'You bit yourself'), rock: L('撞上了石头', 'You hit a rock'), lava: L('被岩浆烫到了', 'Burned by lava'), hole: L('踩空掉了下去', 'You fell through a hole'), rival: L('撞上了影蛇', 'You hit the shadow snake'), bug: L('撞上了甲虫', 'You hit a beetle'), bolt: L('被雷劈中了', 'Struck by lightning'), drown: L('憋不住气了', 'You ran out of air') }[r.why] || '';
    const win = r.win, net = tiles(r), mini = `<div class="mini" style="grid-template:repeat(${net.length},19px)/repeat(${net[0].length},19px)">${net.map((row, y) => row.map((f, x) => (f === null ? '' : `<i style="grid-area:${y + 1}/${x + 1};${r.lit[f] ? `background:${HUES[r.hue[f]].css}` : ''}"></i>`)).join('')).join('')}</div>`;
    const p = this.open(`<h2>${win ? L('六面全亮！', 'All six lit!') : why}</h2><p class="sub">${r.mode === 'daily' ? L(`今日立方 #${r.day}`, `Daily cube #${r.day}`) : r.mode === 'zen' ? L('禅', 'Zen') : L(`第 ${r.floor} 层 · ${w.zh}`, `Floor ${r.floor} · ${w.en}`)}</p><div class="num">${r.score}</div><span class="rec ${r.record ? 'new' : ''}">${r.record ? L('新纪录', 'New best') : L(`最高分 ${r.best}`, `Best ${r.best}`)}</span>
      <div class="facts">${mini}<dl><dt>${L('长度', 'Length')}</dt><dd>${r.len}</dd></dl><dl><dt>${L('最高连击', 'Best combo')}</dt><dd>${r.combo}</dd></dl><dl><dt>${L('用时', 'Time')}</dt><dd>${mmss(r.time)}</dd></dl></div>
      ${r.unlocked.map((s) => `<div class="unlock" data-s="${s.id}">${L(`解锁皮肤：${s.zh}`, `New skin: ${s.en}`)}</div>`).join('')}
      <div class="acts"><button class="tile gold big" id="go">${L('再来一次', 'Play again')}</button><button class="tile" id="sh">${L('分享', 'Share')}</button><button class="tile" id="home">${L('回首页', 'Home')}</button></div>`, { side: true });
    p.querySelectorAll('.unlock').forEach((e) => e.prepend(face(SKINS.find((s) => s.id === e.dataset.s))));
    p.querySelector('#go').onclick = () => { this.close(); this.cb.again(); }; p.querySelector('#home').onclick = () => { this.close(); this.cb.home(); };
    p.querySelector('#sh').onclick = () => this.share(r, stage, w);
  }
  share(r, stage, w) {
    const img = poster(r, w), text = shareText(r);
    const p = this.open(`<div class="share"><img alt="${L('战绩海报', 'Score poster')}" src="${img}"><pre></pre><div class="acts"><button class="tile gold big" id="cp">${L('复制战绩', 'Copy result')}</button><button class="tile" id="bk" style="grid-column:1/-1">${L('返回', 'Back')}</button></div><p class="sub">${touch() ? L('长按图片可以保存', 'Press and hold the image to save it') : L('右键图片可以保存', 'Right-click the image to save it')}</p></div>`, { side: true });
    p.querySelector('pre').textContent = text;
    p.querySelector('#cp').onclick = async (e) => { const b = e.currentTarget; let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { const s = getSelection(); s.selectAllChildren(p.querySelector('pre')); try { ok = document.execCommand('copy'); } catch { /* 留着选中状态，手动复制 */ } } b.textContent = ok ? L('已复制', 'Copied') : L('已选中，请手动复制', 'Selected. Copy it manually'); };
    p.querySelector('#bk').onclick = () => this.result(r, stage, w);
  }
}
