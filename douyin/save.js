// 进度存抖音云档。先读成功才允许写，读不到就只留在内存里，游戏照常能玩。
const fresh = () => ({ calm: false, skin: 'sprout', start: 0, best: { climb: 0, zen: 0 }, stats: { eat: 0, gold: 0, faces: 0, cubes: 0, len: 0, daily: 0, world: 1, games: 0, dives: 0 }, daily: {}, seen: {}, owned: ['sprout'] });
export const save = fresh();
let loaded = false, loading = false, dirty = false, saving = false, lastAt = 0, timer = null, touched = new Set();
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

/** 云档和读档期间的新进度合并：数字取大，收集取并集，刚改过的选择以玩家为准 */
function merge(o) {
  if (!o || typeof o !== 'object') return;
  for (const g of ['best', 'stats']) for (const k in save[g]) save[g][k] = Math.max(save[g][k], num(o[g]?.[k]));
  for (const k in o.seen || {}) save.seen[k] ||= o.seen[k];
  for (const id of Array.isArray(o.owned) ? o.owned : []) if (typeof id === 'string' && !save.owned.includes(id)) save.owned.push(id);
  for (const [n, d] of Object.entries(o.daily || {})) { const m = save.daily[n]; if (!d || typeof d !== 'object') continue; save.daily[n] = !m ? { win: !!d.win, time: num(d.time), lit: num(d.lit), score: num(d.score) } : { win: m.win || !!d.win, time: m.win && d.win ? Math.min(m.time, num(d.time, 1e9)) : d.win ? num(d.time) : m.time, lit: Math.max(m.lit, num(d.lit)), score: Math.max(m.score, num(d.score)) }; }
  if (!touched.has('skin') && save.owned.includes(o.skin)) save.skin = o.skin;
  if (!touched.has('start')) save.start = Math.max(0, Math.min(5, Math.floor(num(o.start))));
  if (!touched.has('calm')) save.calm = !!o.calm;
}
export async function loadCloud(done) {
  if (loaded || loading || typeof dy === 'undefined' || typeof dy.loadArchive !== 'function') return;
  loading = true;
  try {
    const r = await dy.loadArchive();
    if (!r?.ok) { console.warn('[save] 读档失败', r?.code, r?.logid); return; }
    if (r.exist && r.data) { try { merge(JSON.parse(r.data)); } catch (e) { console.warn('[save] 云档内容损坏，本次不覆盖', e); return; } }
    loaded = true; done?.(); if (dirty) queue();
  } catch (e) { console.warn('[save] 读档出错', e); } finally { loading = false; }
}
function queue() { if (loaded && dirty && !saving && timer === null) timer = setTimeout(() => { timer = null; void flush(); }, Math.max(0, 3200 - (Date.now() - lastAt))); }
async function flush() {
  if (!loaded || saving || !dirty) return; saving = true; dirty = false; lastAt = Date.now();
  const days = Object.keys(save.daily).sort((a, b) => b - a).slice(60); days.forEach((d) => delete save.daily[d]);
  try { const r = await dy.saveArchive(JSON.stringify(save)); if (!r?.ok) { dirty = true; console.warn('[save] 存档失败', r?.code, r?.logid); } } catch (e) { dirty = true; console.warn('[save] 存档出错', e); }
  lastAt = Date.now(); saving = false; if (dirty) queue();
}
/** 记下改动；key 是玩家主动选的那一项，之后读到的云档不会盖掉它 */
export function persist(key) { if (key) touched.add(key); dirty = true; queue(); }
export function dayNumber(d = new Date()) { return Math.max(1, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 1)) / 864e5) + 1); }
