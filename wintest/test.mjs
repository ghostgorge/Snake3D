import { chromium } from 'playwright-core';
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, 'out'), exe = join(here, 'CubeSerpent.exe'); mkdirSync(out, { recursive: true });
const log = []; const say = (k, v) => { const s = `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`; log.push(s); console.log(s); writeFileSync(join(out, 'log.txt'), log.join('\n')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => { try { return execSync(`powershell -NoProfile -Command "${c}"`, { encoding: 'utf8' }).trim(); } catch (e) { return 'ERR ' + e.message.slice(0, 200); } };
const shot = (n) => ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${join(out, n)}.png')`);
const procs = () => ps(`(Get-Process CubeSerpent -ErrorAction SilentlyContinue | Measure-Object).Count`);
const win = () => ps(`Get-Process CubeSerpent -ErrorAction SilentlyContinue | ForEach-Object { $_.MainWindowTitle + '|' + $_.Responding }`);
const env = { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333 --enable-unsafe-swiftshader --ignore-gpu-blocklist' };
const start = (a = [], e = env) => spawn(exe, a, { env: e, detached: true, stdio: 'ignore' }).unref();
const attach = async () => { for (let i = 0; i < 40; i++) { try { const b = await chromium.connectOverCDP('http://127.0.0.1:9333'); const p = b.contexts()[0].pages()[0]; if (p) { await p.waitForSelector('#title:not([hidden])', { timeout: 15000 }); return [b, p]; } await b.close(); } catch { /* 还没好 */ } await sleep(500); } throw new Error('连不上窗口'); };
const step = async (n, f) => { try { say(n, (await f()) ?? 'ok'); } catch (e) { say('FAIL ' + n, e.message.split('\n')[0]); } };
say('版本信息', ps(`(Get-Item '${exe}').VersionInfo | ForEach-Object { $_.FileDescription + ' / ' + $_.FileVersion + ' / ' + $_.OriginalFilename }`));
say('WebView2', ps(`(Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue).pv`));
// 一、不加任何参数的普通启动，看窗口真的出来
await step('普通启动', async () => { start([], process.env); await sleep(9000); shot('1-plain'); const w = win(); ps('Stop-Process -Name CubeSerpent -Force'); await sleep(2500); return w; });
// 二、带调试口启动，真实操作
await step('操作', async () => {
  const t0 = Date.now(); start(); let [b, p] = await attach(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); say('启动到首页毫秒', Date.now() - t0);
  say('地址', p.url()); say('环境', await p.evaluate(() => ({ secure: isSecureContext, dpr: devicePixelRatio, size: [innerWidth, innerHeight], lang: navigator.language, gl: (() => { const g = document.createElement('canvas').getContext('webgl2'); return g ? g.getParameter(g.VERSION) : null; })(), shell: !!window.runtime?.WindowFullscreen })));
  await step('点开始并进入游戏', async () => { await p.click('#play'); await p.waitForSelector('#hud:not([hidden])'); await sleep(4000); shot('2-play'); return p.evaluate(() => document.querySelector('#score').textContent); });
  await step('Esc 暂停', async () => { await p.keyboard.press('Escape'); await p.waitForSelector('#panel h2', { timeout: 8000 }); return p.textContent('#panel h2'); });
  await step('设置里有全屏，勾上', async () => { await p.click('#s-full'); await sleep(2500); shot('3-full'); return p.evaluate(async () => ({ native: await window.runtime.WindowIsFullscreen(), size: [innerWidth, innerHeight], screen: [screen.width, screen.height], saved: JSON.parse(localStorage['cube-serpent-3']).full })); });
  await step('F11 退出全屏', async () => { const g = await p.$('#go'); g && await g.click(); await p.keyboard.press('F11'); await sleep(2000); return p.evaluate(async () => ({ native: await window.runtime.WindowIsFullscreen(), saved: JSON.parse(localStorage['cube-serpent-3']).full })); });
  await step('剪贴板', () => p.evaluate(async () => { try { await navigator.clipboard.writeText('立方之蛇'); return 'ok'; } catch (e) { return e.name; } }));
  await step('重复双击', async () => { start(); await sleep(4000); return '进程数 ' + procs(); });
  await p.evaluate(() => { const s = JSON.parse(localStorage['cube-serpent-3']); s.best.climb = 4321; s.stats.world = 3; s.full = true; localStorage['cube-serpent-3'] = JSON.stringify(s); });
  say('页面报错', errs); await sleep(1500); await b.close();
  ps('(Get-Process CubeSerpent).CloseMainWindow()'); await sleep(3500); say('关窗后进程数', procs());
});
await step('再次启动：存档还在，自动全屏', async () => { start(); const [b, p] = await attach(); await sleep(2000); shot('4-again'); const r = await p.evaluate(async () => ({ best: document.querySelector('#bestLine').textContent, floors: [...document.querySelectorAll('#floors button')].filter((x) => !x.disabled).length, full: await window.runtime.WindowIsFullscreen() })); await b.close(); ps('Stop-Process -Name CubeSerpent -Force'); await sleep(2000); return r; });
await step('浏览器退路', async () => { start(['--browser'], process.env); await sleep(9000); shot('5-browser'); const f = join(process.env.LOCALAPPDATA, 'CubeSerpent3', '立方之蛇.html'); return { file: existsSync(f) && statSync(f).size, same: existsSync(f) && readFileSync(f).equals(readFileSync(join(here, '..', 'dist', 'index.html'))), win: ps(`Get-Process msedge,chrome,firefox -ErrorAction SilentlyContinue | Where-Object MainWindowTitle | ForEach-Object { $_.ProcessName + '|' + $_.MainWindowTitle }`), left: procs() }; });
process.exit(0);
