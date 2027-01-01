// 打包成一个自带全部资源的 HTML：双击就能离线玩，丢到任何静态托管也能玩。
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';

const b64 = async (f) => `data:font/woff2;base64,${(await readFile(f)).toString('base64')}`;
const unlock = process.argv.includes('--unlock');                 // 审阅用：所有层都能直接选，写到 dist/unlock.html
const out = unlock ? 'dist/unlock.html' : 'dist/index.html';
export async function bundle() {
  const js = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2021', write: false, legalComments: 'eof', define: { UNLOCK: String(unlock) } });
  const css = await build({ stdin: { contents: (await readFile('src/style.css', 'utf8')).replace('FONT_QK', await b64('assets/qk-subset.woff2')).replace('FONT_RUBIK', await b64('assets/rubik-subset.woff2')), loader: 'css' }, minify: true, write: false });
  const html = (await readFile('src/index.html', 'utf8')).replace('/*CSS*/', () => css.outputFiles[0].text).replace('/*JS*/', () => js.outputFiles[0].text.replaceAll('</script', '<\\/script'));
  await mkdir('dist', { recursive: true }); await writeFile(out, html); return html.length;
}
const size = await bundle(); console.log(`${out}  ${(size / 1024).toFixed(0)} KB`);
if (process.argv.includes('--serve')) createServer(async (_, r) => { try { await bundle(); r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(await readFile(out)); } catch (e) { r.end(`<pre>${e.message}</pre>`); } }).listen(5173, () => console.log('http://localhost:5173'));
