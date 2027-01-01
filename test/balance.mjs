// 用不同水平的自动驾驶打每一层，看通关率、用时、长度、死因。node test/balance.mjs [局数] [水平,水平] [层数]
// skill 1 = 几乎不犯错；0.6 = 普通玩家：会走神、会选错路。每层都不带备用命，只比较关卡本身的难度。
// 难度值 = -ln(通关率)，大致等于"打通一次之前要失误几回"，理想的曲线是一条斜线。
import { Sim, rng } from '../src/sim.js';
import { worldAt, WORLDS } from '../src/worlds.js';
import { drive } from '../src/bot.js';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
const G = +process.argv[2] || 24, DT = 1 / 60;
if (isMainThread) {
  const todo = []; for (const skill of (process.argv[3] || '1,0.6').split(',').map(Number)) for (let w = 0; w < (+process.argv[4] || WORLDS.length + 3); w++) todo.push({ skill, w });
  const out = new Array(todo.length); let at = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { while (at < todo.length) { const i = at++; out[i] = await new Promise((ok) => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: todo[i] }).on('message', ok)); } }));
  console.log(out.join('\n'));
} else {
  const { skill, w } = workerData;
  let win = 0, T = 0, L = 0, S = 0, all = 0; const why = {};
  for (let g = 0; g < G; g++) {
    const r = rng(g * 977 + w * 31 + 7), s = new Sim({ world: worldAt(w, r), seed: g * 101 + w });
    while (!s.over && s.time < 300) { drive(s, skill, r); s.tick(DT); s.events.length = 0; }
    all += s.time;
    if (s.over === 'win') { win++; T += s.time; L += s.body.len; S += s.score; } else why[s.why || 'timeout'] = (why[s.why || 'timeout'] || 0) + 1;
  }
  parentPort.postMessage(`skill ${skill} ${String(w + 1).padStart(2)} ${worldAt(w, () => 0.1).zh.padEnd(8)} 通关 ${(100 * win / G).toFixed(0).padStart(3)}%  每分钟失误 ${((G - win) / all * 60).toFixed(2)}  难度值 ${(-Math.log(Math.max(0.5, win) / G)).toFixed(2)}  均时 ${(T / win || 0).toFixed(0)}s  终长 ${(L / win || 0).toFixed(0)}  得分 ${(S / win || 0).toFixed(0)}  死因 ${JSON.stringify(why)}`);
}
