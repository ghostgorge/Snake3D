// 分享：立方体展开图。文字版是方块表情，图片版是一张海报。
import { HUES } from './worlds.js';
import { L } from './save.js';

// 展开图：上 / 左 前 右 后 / 下
export const NET = [[null, 1, null, null], [3, 2, 0, 5], [null, 4, null, null]];
/** 立方体摊成展开图；多面体没有固定的摊法，按行排开 */
export const tiles = (r) => { if (!r.shape) return NET; const w = r.lit.length > 8 ? 5 : 4, rows = []; for (let i = 0; i < r.lit.length; i += w) rows.push(Array.from({ length: w }, (_, k) => (i + k < r.lit.length ? i + k : null))); return rows; };
export const netEmoji = (r) => tiles(r).map((row) => row.map((f) => (f === null ? (r.shape ? '' : '⬛') : r.lit[f] ? HUES[r.hue[f]].emoji : '⬜')).join('')).join('\n');

const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export function shareText(r) {
  const head = r.mode === 'daily' ? L(`立方之蛇 #${r.day}`, `Cube Serpent #${r.day}`) : L('立方之蛇', 'Cube Serpent');
  const n = r.lit.filter(Boolean).length;
  const line = r.mode === 'daily'
    ? (n === 6 ? L(`六面全亮 ${mmss(r.time)}`, `All six lit in ${mmss(r.time)}`) : L(`点亮 ${n}/6 面`, `${n}/6 faces lit`))
    : L(`爬到第 ${r.floor} 层`, `Reached floor ${r.floor}`);
  const url = /^https?:/.test(location.protocol) && !/localhost$|^127\./.test(location.hostname) && self === top ? `\n${location.origin}${location.pathname}` : '';
  return `${head}\n${line} · ${L(`${r.score} 分`, `${r.score} pts`)}\n${netEmoji(r)}${url}`;
}

export function poster(r, w) {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const g = c.getContext('2d');
  if (r.shot) g.drawImage(r.shot, 0, 0); else { g.fillStyle = w.sky[0]; g.fillRect(0, 0, 900, 1200); }
  const word = (t, x, y, size, font, fill = '#fff', stroke = 18, align = 'left', weight = 400) => { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = stroke; g.strokeStyle = '#17323a'; if (stroke) g.strokeText(t, x, y); g.fillStyle = fill; g.fillText(t, x, y); };
  word(L('立方之蛇', 'Cube Serpent'), 56, 150, 116, 'QK, Rubik, sans-serif');
  if (r.mode === 'daily') word('#' + r.day, 844, 146, 74, 'QK, Rubik, sans-serif', '#ffd23f', 16, 'right');
  g.fillStyle = '#fffdf6'; g.beginPath(); g.roundRect(40, 968, 820, 192, 34); g.fill();
  word(String(r.score), 80, 1072, 92, 'Rubik, sans-serif', '#17323a', 0, 'left', 900);
  word(r.mode === 'daily' ? (r.lit.every(Boolean) ? L(`六面全亮 · ${mmss(r.time)}`, `All six lit · ${mmss(r.time)}`) : L(`点亮 ${r.lit.filter(Boolean).length} / 6 面`, `${r.lit.filter(Boolean).length} / 6 faces`)) : L(`爬到第 ${r.floor} 层`, `Reached floor ${r.floor}`), 82, 1124, 34, '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", Rubik, sans-serif', '#17323a', 0, 'left', 600);
  const net = tiles(r), s = net.length > 3 ? 39 : 52; net.forEach((row, y) => row.forEach((f, x) => { if (f === null) return; g.fillStyle = r.lit[f] ? HUES[r.hue[f]].css : '#dfe5e1'; g.beginPath(); g.roundRect(820 - net[0].length * s + x * s, 992 + (3 - Math.min(3, net.length)) * 26 + y * s, s - 6, s - 6, 10); g.fill(); }));
  return c.toDataURL('image/jpeg', 0.9);
}
export { mmss };
