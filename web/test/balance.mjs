// 用不同水平的自动驾驶打每一层，看通关率、用时、长度、死因。node test/balance.mjs [局数]
import { Sim } from '../src/sim.js';
import { worldAt } from '../src/worlds.js';
import { drive } from '../src/bot.js';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
const G = +process.argv[2] || 24, DT = 1 / 60;
if (isMainThread) {
  const jobs = [];
  for (const skill of [1, 0.6]) for (let w = 0; w < 9; w++) jobs.push(new Promise((ok) => new Worker(new URL(import.meta.url), { argv: [G], workerData: { skill, w } }).on('message', ok)));
  console.log((await Promise.all(jobs)).join('\n'));
} else {
  const { skill, w } = workerData;
  {
    let win = 0, T = 0, L = 0, S = 0; const why = {};
    for (let g = 0; g < G; g++) {
      const s = new Sim({ world: worldAt(w, () => ((g * 7 + w * 3) % 10) / 10), seed: g * 101 + w });
      while (!s.over && s.time < 200) { drive(s, skill); s.tick(DT); s.events.length = 0; }
      if (s.over === 'win') { win++; T += s.time; L += s.body.len; S += s.score; } else why[s.why || 'timeout'] = (why[s.why || 'timeout'] || 0) + 1;
    }
    parentPort.postMessage(`skill ${skill} ${String(w + 1).padStart(2)} ${worldAt(w, () => 0.1).zh.padEnd(8)} 通关 ${(100 * win / G).toFixed(0).padStart(3)}%  均时 ${(T / win || 0).toFixed(0)}s  终长 ${(L / win || 0).toFixed(0)}  得分 ${(S / win || 0).toFixed(0)}  死因 ${JSON.stringify(why)}`);
  }
}
