// 打包 Windows 程序：dist/index.html → release/CubeSerpent.exe。需要 Go 1.22 以上，任何系统都能编译。
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const here = fileURLToPath(new URL('.', import.meta.url)), root = join(here, '..'), out = join(root, 'release', 'CubeSerpent.exe');
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { cwd: here, stdio: 'inherit', env: { ...process.env, ...env } });

// 版本号以 package.json 为准
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')), wr = join(here, 'winres', 'winres.json');
const json = JSON.parse(readFileSync(wr, 'utf8')), v = json.RT_VERSION['#1']['0000'], four = `${version}.0`;
json.RT_MANIFEST['#1']['0409'].identity.version = v.fixed.file_version = v.fixed.product_version = four; v.info['0804'].FileVersion = v.info['0804'].ProductVersion = version;
writeFileSync(wr, JSON.stringify(json, null, 2) + '\n');

mkdirSync(join(here, 'game'), { recursive: true }); mkdirSync(join(root, 'release'), { recursive: true });
copyFileSync(join(root, 'dist', 'index.html'), join(here, 'game', 'index.html'));
run('go', ['run', 'github.com/tc-hib/go-winres@v0.3.3', 'make', '--arch', 'amd64']);
run('go', ['build', '-trimpath', '-tags', 'desktop,production', '-ldflags', '-s -w -H windowsgui', '-o', out, '.'], { GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' });
console.log(`release/CubeSerpent.exe  ${(statSync(out).size / 1048576).toFixed(1)} MB`);
