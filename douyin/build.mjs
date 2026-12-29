// 抖音小站版：npm run build:douyin → dist-douyin/，再由官方 CLI 打成 dist-douyin.zip。
// 平台只认 Three.js r160，而网页版用的是新版：这里换成 r160，并把 stage.js 里 r160 没有的几处写法换掉，网页版源码不动。
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';

const OUT = 'dist-douyin', SWAP = [
  ["this.lite = matchMedia('(pointer: coarse)').matches;", 'this.lite = true;'],
  ['r.toneMapping = THREE.NeutralToneMapping;', 'neutral(); r.toneMapping = THREE.CustomToneMapping;'],
  ['this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;', 'this.scene.environment = pm.fromScene(dim(new RoomEnvironment(r)), 0.04).texture;'],
  ['this.scene.environmentIntensity = 0.35;', ''],
  ['[this.lite ? 1.75 : 2, 1.25, 1]', '[1.5, 1.3, 1.1]'],
  ["(this.portrait ? 1.5 : 1.2) : 1);", "(this.portrait ? 1.95 : 1.2) : this.far ?? 1);"], ["this.portrait ? 0.27 :", "this.portrait ? 0.2 :"],
  ["title && this.portrait ? 0.03 :", "title && this.portrait ? -0.025 :"], ["title ? (this.portrait ? 1.22 :", "title ? (this.portrait ? 1.32 :"],
  ["(this.portrait ? 0.005 : -0.012)", "(this.portrait ? this.sy ?? 0.005 : -0.012)"],
];
const HELP = `
// r160 没有 NeutralToneMapping：把同一条曲线（Khronos PBR Neutral）接到自定义色调映射上
function neutral() { THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', \`vec3 CustomToneMapping( vec3 color ) {
  const float S = 0.8 - 0.04; const float D = 0.15; color *= toneMappingExposure;
  float x = min( color.r, min( color.g, color.b ) ); float o = x < 0.08 ? x - 6.25 * x * x : 0.04; color -= o;
  float p = max( color.r, max( color.g, color.b ) ); if ( p < S ) return color;
  float d = 1. - S; float n = 1. - d * d / ( p + d - S ); color *= n / p; float g = 1. - 1. / ( D * ( p - n ) + 1. ); return mix( color, vec3( n ), g ); }\`); }
// r160 没有场景级环境光强度：把环境本身调暗到 0.35，效果一样
function dim(s) { s.traverse((o) => { if (o.isLight) o.intensity *= 0.35; else if (o.isMesh && o.material.isMeshBasicMaterial) o.material.color.multiplyScalar(0.35); }); return s; }
`;
const port = { name: 'r160', setup(b) { b.onLoad({ filter: /src[\\/]stage\.js$/ }, async (a) => { let s = await readFile(a.path, 'utf8'); for (const [x, y] of SWAP) { if (s.split(x).length !== 2) throw new Error(`stage.js 改过了，抖音版的替换对不上：${x}`); s = s.replace(x, () => y); } return { contents: s + HELP, loader: 'js' }; });
  // 只是报错文字，但会被校验误认成 THREE.BufferGeometryUtils 这个不存在的导出
  b.onLoad({ filter: /BufferGeometryUtils\.js$/ }, async (a) => ({ contents: (await readFile(a.path, 'utf8')).replaceAll('THREE.BufferGeometryUtils', 'BufferGeometryUtils'), loader: 'js' })); } };

await rm(OUT, { recursive: true, force: true }); await mkdir(OUT, { recursive: true });
const opt = { bundle: true, format: 'esm', target: 'es2020', charset: 'utf8', legalComments: 'inline', alias: { 'three/addons': 'three-r160/addons' }, external: ['three'], plugins: [port] };
await build({ ...opt, entryPoints: ['douyin/main.js'], outfile: `${OUT}/main.js`, external: ['three', './scenes/detail.js'] });
await build({ ...opt, entryPoints: ['douyin/scenes/detail.js'], outfile: `${OUT}/scenes/detail.js` });
await cp('node_modules/three-r160/build/three.module.js', `${OUT}/vendor/three/build/three.module.js`); await cp('node_modules/three-r160/LICENSE', `${OUT}/vendor/three/LICENSE`);
for (const f of ['index.html', 'openplay.json', 'douyin-interact-bridge-sdk.js', '.dy', 'assets', 'fonts', 'detail']) if (existsSync(`douyin/${f}`)) await cp(`douyin/${f}`, `${OUT}/${f}`, { recursive: true });
console.log(`${OUT}/ 已生成`);
if (process.argv.includes('--pack')) {
  const local = `${homedir()}/.local/bin/douyin-interact-bridge-cli`, cli = existsSync(local) ? local : 'douyin-interact-bridge-cli';
  execFileSync(cli, ['pack', OUT, '--out', 'dist-douyin.zip', '--json'], { stdio: 'inherit' });
}
