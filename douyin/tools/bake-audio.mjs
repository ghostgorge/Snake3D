// 把 src/audio.js 实时合成的音乐和音效离线录成 MP3：抖音小站不允许运行时合成。
// 改了 audio.js 或 worlds.js 的调式、速度后重跑：node douyin/tools/bake-audio.mjs（需要 Playwright、Chromium 和 ffmpeg）
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const RATE = 44100, root = new URL('../', import.meta.url).pathname, tmp = mkdtempSync(join(tmpdir(), 'bake-'));
const js = (await build({ stdin: { contents: "export * from './src/audio.js'; export * from './src/worlds.js';", resolveDir: join(root, '..') }, bundle: true, format: 'iife', globalName: 'G', write: false })).outputFiles[0].text;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), page = await browser.newPage();
await page.addScriptTag({ content: js });
await page.evaluate((RATE) => {
  /** 用原来的整条声音链路（混响、压缩、音量）离线录 sec 秒 */
  window.bake = async (sec, world, fn) => {
    const off = new OfflineAudioContext(1, Math.ceil(sec * RATE), RATE), a = new G.Audio();
    Object.defineProperty(off, 'state', { value: 'running' });
    window.AudioContext = function () { return off; }; const si = window.setInterval; window.setInterval = () => 0; a.setWorld(world); a.start(); window.setInterval = si;
    a.mBus.gain.cancelScheduledValues(0); a.mBus.gain.setValueAtTime(a.music * 0.55, 0); a.sBus.gain.cancelScheduledValues(0); a.sBus.gain.setValueAtTime(a.sfx * 0.85, 0);
    fn(a, off); return (await off.startRendering()).getChannelData(0);
  };
  window.b64 = (f) => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
}, RATE);
const mp3 = (b64, out, rate) => { const raw = join(tmp, 'x.f32'); writeFileSync(raw, Buffer.from(b64, 'base64')); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', raw, '-ar', RATE, '-ac', 1, '-b:a', rate, '-map_metadata', '-1', out]); return readFileSync(out).length; };
const ids = await page.evaluate(() => G.WORLDS.map((w) => w.id)), map = { pad: 0.1, mark: 0.05, music: {}, sfx: {} };
let total = 0;
for (const [i, id] of ids.entries()) {
  const dir = join(root, i ? 'detail/assets/music' : 'assets/music'); mkdirSync(dir, { recursive: true });
  // 音乐：点亮 0..5 面各录一条，4 小节一循环。录两遍取第二遍，回声自然接上；首尾各多录 0.1 秒，解码延迟再怎么偏都能无缝循环
  for (let lit = 0; lit < 6; lit++) {
    const r = await page.evaluate(async ([i, lit, pad, RATE]) => { const w = G.WORLDS[i], sp = 60 / w.bpm / 4, len = 64 * sp; const d = await bake(len * 3, w, (a) => { a.lit = lit; for (let n = 0; n < 192; n++) a._bar(n, n * sp + ((n + 1) % 2 ? 0 : sp * 0.12), sp); }); return { len, b: b64(d.slice(Math.round((len - pad) * RATE), Math.round((len * 2 + pad) * RATE))) }; }, [i, lit, map.pad, RATE]);
    map.music[id] = r.len; total += mp3(r.b, join(dir, `${id}-${lit}.mp3`), '64k');
  }
  // 音效：跟着世界的调式走，每个世界一条拼好的音轨
  const list = [['turn', 0, 0.12], ...Array.from({ length: 15 }, (_, v) => ['eat', v, 0.8]), ...[0, 1, 2, 3, 4, 5].map((v) => ['light', v, 1.5]), ['gold', 0, 1], ['rune', 0, 0.8], ['dive', 0, 1], ['nodive', 0, 0.3], ['charge', 0, 0.7], ['close', 0, 0.3], ['die', 0, 1.3], ...Array.from({ length: 13 }, (_, v) => ['pop', v * 2, 0.12]), ['fall', 0, 0.22], ['win', 0, 1.5], ['ui', 0, 0.5]];
  const r = await page.evaluate(async ([i, list, mark, RATE]) => {
    const out = [], at = {}; let t = 0.3;
    for (const [k, v, sec] of list) { at[`${k}${v}`] = [+t.toFixed(3), sec]; out.push([t, await bake(sec, G.WORLDS[i], (a) => a.play(k, v)), sec]); t += sec + 0.05; }
    const all = new Float32Array(Math.ceil(t * RATE)); for (let n = 0; n < 40; n++) all[Math.round(mark * RATE) + n] = n % 2 ? -0.9 : 0.9;      // 对齐用的记号
    for (const [t0, d, sec] of out) { const o = Math.round(t0 * RATE); for (let n = 0; n < d.length; n++) all[o + n] = d[n] * Math.min(1, (d.length - n) / (RATE * 0.03)); }
    return { at, b: b64(all) };
  }, [i, list, map.mark, RATE]);
  map.sfx = r.at; total += mp3(r.b, join(dir, `${id}-sfx.mp3`), '80k');
}
writeFileSync(join(root, 'audio-map.js'), `// 由 tools/bake-audio.mjs 生成\nexport default ${JSON.stringify(map)};\n`);
await browser.close(); console.log(`音频共 ${(total / 1e6).toFixed(2)} MB`);
