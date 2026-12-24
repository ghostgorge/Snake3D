// 存档只存在玩家自己的浏览器里。读不到（隐私模式、沙箱）就当新玩家，游戏照样能玩。
const KEY = 'cube-serpent-3';
const fresh = () => ({
  lang: (navigator.language || 'zh').startsWith('zh') ? 'zh' : 'en', music: 0.55, sfx: 0.8,
  calm: matchMedia('(prefers-reduced-motion:reduce)').matches, full: false, skin: 'sprout', start: 0, best: { climb: 0, zen: 0 },
  stats: { eat: 0, gold: 0, faces: 0, cubes: 0, len: 0, daily: 0, world: 1, games: 0 }, daily: {}, seen: {}, owned: ['sprout'],
});
export const save = (() => {
  const d = fresh();
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) for (const k in d) if (o[k] !== undefined) d[k] = typeof d[k] === 'object' && !Array.isArray(d[k]) ? { ...d[k], ...o[k] } : o[k]; } catch { /* 新玩家 */ }
  return d;
})();
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 存不了就算了 */ } };
export const L = (zh, en) => (save.lang === 'zh' ? zh : en);

/** 今日立方的期号。按玩家本地日期，跨零点换题。 */
export function dayNumber(d = new Date()) { return Math.max(1, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 1)) / 864e5) + 1); }
