// 用真实的键盘、鼠标和触屏事件把打包后的游戏走一遍。需要 Playwright 和 Chromium。
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = new URL('../dist/index.html', import.meta.url).href + '#debug';
const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const only = process.argv[2], browser = await chromium.launch({ args });
let failed = 0;

const jobs = [];
const run = (name, opt, fn) => { if (!only || name.includes(only)) jobs.push(() => one(name, opt, fn)); };
async function one(name, opt, fn) {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 300 }, locale: 'zh-CN', ...opt }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.setDefaultTimeout(12000);
  const st = () => page.evaluate(() => ({ state: cube.state, head: cube.sim.body.head.cell, face: cube.sim.face, energy: cube.sim.energy, over: cube.sim.over, modal: cube.ui.modal, len: cube.sim.body.len, mode: cube.sim.mode }));
  const until = (s) => page.waitForFunction((s) => cube.state === s, s);
  try {
    await page.goto(url); await page.waitForFunction(() => window.cube); await page.evaluate(() => { cube.stage.lower(); cube.stage.lower(); });   // 软件渲染用最低画质
    await fn({ page, st, until, ctx }); assert.deepEqual(errors, [], '页面报错');
    console.log('✓', name);
  } catch (e) { failed++; console.log('✗', name, '\n   ', e.message.split('\n').slice(0, 6).join('\n    '), errors.slice(0, 2), (e.stack.match(/e2e\.mjs:\d+:\d+/g) || []).join(' '), JSON.stringify(await st().catch(() => 0))); }
  await ctx.close();
}
/** 让蛇头远离障碍并停在面中央附近，便于测按键本身 */
const calm = (page) => page.evaluate(() => { cube.sim.solid.fill(0); });

run('键盘：开始、转向、空格穿心不会暂停', {}, async ({ page, st, until }) => {
  await page.click('#play'); await until('play'); await calm(page);
  const dirs = [['ArrowUp', 0], ['KeyD', 1], ['ArrowDown', 2], ['KeyA', 3]], d0 = await page.evaluate(() => [0, 1, 2, 3].find((s) => cube.sim.world4(s) === cube.sim.body.head.dout));
  const [key, want] = dirs.find(([, d]) => d % 2 !== d0 % 2);
  await page.evaluate(() => { window.turns = []; const p = cube.sim.press.bind(cube.sim); cube.sim.press = (d) => { turns.push(d); return p(d); }; });
  await page.keyboard.press(key); await page.waitForFunction(() => turns.length); assert.deepEqual(await page.evaluate(() => turns), [want]);
  await page.evaluate(() => { cube.sim.energy = 3; cube.sim.items.clear(); });
  const a = await st(); await page.keyboard.press('Space'); await page.waitForFunction((f) => cube.sim.face !== f && cube.sim.energy === 0, a.face);
  const b = await st(); assert.equal(b.state, 'play', '空格之后仍在游戏中'); assert.equal(b.modal, false);
});
run('键盘：Esc 暂停，P 继续，M 静音', {}, async ({ page, st, until }) => {
  await page.click('#play'); await until('play'); await calm(page);
  await page.keyboard.press('Escape'); await until('paused'); const a = await st(); await page.waitForTimeout(400); const b = await st();
  assert.ok(Number.isInteger(a.head)); assert.equal(a.head, b.head, '暂停时蛇不动'); await page.keyboard.press('KeyP'); await until('play'); await page.waitForFunction((h) => cube.sim.body.head.cell !== h, a.head);
  await page.keyboard.press('KeyM'); assert.equal(await page.evaluate(() => cube.save.music + cube.save.sfx), 0);
  await page.evaluate(() => dispatchEvent(new Event('blur'))); await until('paused'); await page.click('#go'); await until('play');
});
run('死亡、结算、R 重开、分享', { permissions: ['clipboard-read', 'clipboard-write'] }, async ({ page, st, until }) => {
  await page.click('#play'); await until('play'); assert.equal(await page.evaluate(() => cube.sim.lives), 1, '开局带一条备用命');
  await page.evaluate(() => { cube.sim.solid.fill(1); cube.sim.items.clear(); }); await page.waitForFunction(() => cube.sim.lives === 0 && cube.sim.effects.star > 0); assert.equal((await st()).state, 'play', '有命时不结束');
  await page.evaluate(() => { cube.sim.solid.fill(1); cube.sim.effects.star = 0.01; }); await until('dying'); await until('result');
  await page.click('#sh'); await page.click('#cp'); await page.waitForFunction(() => document.querySelector('#cp').textContent === '已复制');
  const text = await page.evaluate(() => navigator.clipboard.readText()); assert.match(text, /立方之蛇/); assert.doesNotMatch(text, /localhost|file:/); assert.ok((await page.getAttribute('.share img', 'src')).length > 20000, '海报有内容');
  await page.click('#bk'); await page.keyboard.press('KeyR'); await until('play'); assert.ok(!(await st()).over);
});
run('一层通关后进入下一层', {}, async ({ page, until }) => {
  await page.click('#play'); await until('play');
  await page.evaluate(() => { for (let i = 0; i < 40000 && !cube.sim.over && cube.sim.faces.filter((f) => f.lit).length < 6; i++) { cube.drive(cube.sim, 1); cube.sim.tick(1 / 120); } });
  assert.equal(await page.evaluate(() => cube.sim.faces.every((f) => f.lit)), true, '机器人通关'); await until('ascend'); await until('intro'); await until('play');
  assert.equal(await page.evaluate(() => cube.save.stats.world), 2);
});
run('每日与禅模式能开局，回首页', {}, async ({ page, st, until }) => {
  await page.click('#daily'); await page.click('#panel .gold'); await until('play'); assert.equal((await st()).mode, 'daily');
  await page.keyboard.press('KeyP'); await until('paused'); await page.click('#panel #home'); await until('title');
  await page.click('#zen'); await until('play'); assert.equal((await st()).mode, 'zen');
});
run('触屏：滑动转向、轻点穿心', { hasTouch: true, isMobile: true, viewport: { width: 300, height: 520 } }, async ({ page, st, until, ctx }) => {
  await page.tap('#play'); await until('play'); await calm(page); const cdp = await ctx.newCDPSession(page);
  await page.evaluate(() => { window.turns = []; const p = cube.sim.press.bind(cube.sim); cube.sim.press = (d) => { turns.push(d); return p(d); }; });
  const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await t('touchStart', 150, 300); await t('touchMove', 190, 302); await t('touchMove', 192, 345); await t('touchEnd');
  await page.waitForFunction(() => turns.length === 2); assert.deepEqual(await page.evaluate(() => turns), [1, 2], '不抬手连续两次转向');
  await page.evaluate(() => { cube.sim.energy = 3; cube.sim.items.clear(); }); const f = (await st()).face;
  await page.touchscreen.tap(150, 300); await page.waitForFunction((f) => cube.sim.face !== f && cube.sim.energy === 0, f); assert.equal((await st()).state, 'play');
});
for (const [from, to] of [[3, 6], [7, 10], [11, 14], [15, 17], [18, 20]]) run(`第 ${from}–${to} 层都能开局并真实跑起来`, {}, async ({ page, until }) => {
  await page.click('#play'); await until('play');
  for (let f = from; f <= to; f++) {
    await page.evaluate((f) => { cube.floor = f - 1; cube.enter({ score: 0, energy: 3, combo: 0, lives: 3 }); window.bot = setInterval(() => cube.state === 'play' && cube.drive(cube.sim, 1), 4); }, f);
    await until('intro'); await page.waitForFunction(() => cube.sim.time > 1.2); await page.evaluate(() => { const s = cube.sim; if (s.world.twist) s.twistT = 0; if (s.world.storm) s.boltT = 0; if (s.world.tide) s.time = 20; s.faces[s.face].count = s.faces[s.face].need; s.faces[s.face].lit = true; s._escalate(); });
    const t = await page.evaluate(() => cube.sim.time); await page.waitForFunction((t) => cube.sim.time > t + 2.2, t); await page.evaluate(() => clearInterval(window.bot));
  }
});
run('多面体：点亮全部面算通关，结算图与分享文字跟着面数走', { permissions: ['clipboard-read', 'clipboard-write'] }, async ({ page, until }) => {
  await page.click('#play'); await until('play');
  await page.evaluate(() => { cube.floor = 18; cube.enter({ score: 0, energy: 3, combo: 0, lives: 0 }); }); await until('play'); assert.equal(await page.evaluate(() => cube.sim.F), 20);
  await page.waitForFunction(() => document.querySelector('#net em').textContent === '0/20');
  await page.evaluate(() => { const s = cube.sim; for (let f = 0; f < 7; f++) { s.faces[f].lit = true; s.faces[f].count = s.faces[f].need; } s.lives = 0; s.effects = {}; s.items.clear(); s.solid.fill(1); }); await until('result');
  assert.equal(await page.locator('.mini i').count(), 20); await page.click('#sh'); await page.click('#cp'); await page.waitForFunction(() => document.querySelector('#cp').textContent === '已复制');
  const text = await page.evaluate(() => navigator.clipboard.readText()); assert.equal([...text].filter((c) => '🟥🟩🟦🟧🟨🟪⬜'.includes(c)).length, 20, text); assert.ok((await page.getAttribute('.share img', 'src')).length > 20000, '海报有内容');
});
run('首页选层：前后切换、到头禁用', {}, async ({ page }) => {
  await page.evaluate(() => { cube.save.stats.world = 5; cube.save.start = 3; cube.home(); }); const b = page.locator('#floors button'), t = page.locator('#floors span');
  assert.match(await t.textContent(), /第 4 层.*霜湖/); await b.nth(1).click(); assert.match(await t.textContent(), /第 5 层.*虫谷/); assert.equal(await b.nth(1).isDisabled(), true); await b.nth(0).click(); assert.match(await t.textContent(), /霜湖/);
});
// 软件渲染很吃 CPU，同时最多跑两项
await Promise.all([0, 1].map(async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close(); console.log(failed ? `${failed} 项失败` : '全部通过'); process.exit(failed ? 1 : 0);
