// 十二层世界。每一层只引入一个新机制——延续原作"一次只放开一个变量"的教学思路。
// 难度由四样东西决定：地图大小 N、速度 speed、蛇最终多长（6 × need × grow）、机关密度。改完跑一次 npm run balance。
// 颜色集中在这里，UI 的底色与文字色也从当前世界取。

export const HUES = [
  // 面的身份色 = 果实色 = 分享方块色。顺序对应 topo 的面 0..5
  { key: 'red', emoji: '🟥', lit: 0xf26a5e, fruit: 0xe5352f, css: '#ef5a4e' },
  { key: 'green', emoji: '🟩', lit: 0x78c56e, fruit: 0x7cc21f, css: '#5fb857' },
  { key: 'blue', emoji: '🟦', lit: 0x5fa6ea, fruit: 0x2f62d9, css: '#4b93e2' },
  { key: 'orange', emoji: '🟧', lit: 0xf9a552, fruit: 0xff8a1c, css: '#f6953a' },
  { key: 'yellow', emoji: '🟨', lit: 0xf8d75e, fruit: 0xffd21f, css: '#f0c736' },
  { key: 'purple', emoji: '🟪', lit: 0xb48be0, fruit: 0x7d3fc0, css: '#a274d6' },
];

export const WORLDS = [
  {
    id: 'garden', zh: '晨园', en: 'Morning Garden',
    tipZh: '每个面吃满果实，就能点亮它', tipEn: 'Eat every fruit on a face to light it up',
    N: 9, speed: 4.6, need: 2, grow: 2,
    sky: ['#2fae9f', '#c8efcf'], ink: '#0d3b39', tile: [0xf6efdf, 0xece2cb], core: 0xb7835a,
    rock: 0x8c9a86, decor: 'flower', sun: 0xfff3d6, amb: [0xe8fff6, 0xc9a77c], mote: 0xffffff,
    bpm: 96, root: 60, mode: [0, 2, 4, 7, 9],
  },
  {
    id: 'dunes', zh: '石阵', en: 'Stone Dunes',
    tipZh: '石头会挡路，绕着走', tipEn: 'Rocks block the way. Steer around them',
    N: 10, speed: 4.7, need: 2, grow: 2, rocks: 2,
    sky: ['#ee7f3b', '#ffdf96'], ink: '#4d1f0c', tile: [0xfbe6bd, 0xf3d8a5], core: 0xb8603a,
    rock: 0xb4593a, decor: 'tuft', sun: 0xfff0cc, amb: [0xfff2d8, 0xd08a55], mote: 0xffe7b0,
    bpm: 100, root: 57, mode: [0, 2, 4, 7, 9],
  },
  {
    id: 'frost', zh: '霜湖', en: 'Frost Lake',
    tipZh: '冰面上转不了弯，看准再上', tipEn: 'No turning on ice. Line up before you slide',
    N: 10, speed: 4.9, need: 3, grow: 2, ice: 3, rocks: 1,
    sky: ['#2d7fd0', '#cfeefc'], ink: '#0b2c50', tile: [0xf7fbfd, 0xe3eef5], core: 0x6d9cc4,
    rock: 0x86b7dc, decor: 'shard', sun: 0xffffff, amb: [0xf2fbff, 0x86acd0], mote: 0xffffff,
    bpm: 92, root: 62, mode: [0, 3, 5, 7, 10],
  },
  {
    id: 'hollow', zh: '虫谷', en: 'Beetle Hollow',
    tipZh: '别撞上甲虫。围住它，或穿心落地震晕它', tipEn: 'Avoid the beetles. Box them in, or dive to squash them',
    N: 10, speed: 5.0, need: 3, grow: 2, bugs: 6,
    sky: ['#6f9e2f', '#f3edb0'], ink: '#24340b', tile: [0xeef0cf, 0xdfe4b6], core: 0x7c6a35,
    rock: 0x8d8a55, decor: 'tuft', sun: 0xfff6c8, amb: [0xfbffe0, 0x96a055], mote: 0xf7ffb8,
    bpm: 104, root: 59, mode: [0, 2, 4, 7, 9],
  },
  {
    id: 'storm', zh: '雷雨', en: 'Thunderstorm',
    tipZh: '天会忽明忽暗。红圈是落雷点，劈中身体会断尾', tipEn: 'The sky goes dark. Red rings mark lightning. It cuts your tail',
    N: 10, speed: 5.0, need: 3, grow: 2, storm: 1,
    sky: ['#2b3a5c', '#8fa6bd'], ink: '#f1f6ff', tile: [0xb9c6d3, 0xa8b7c6], core: 0x46566b,
    rock: 0x66788c, decor: 'reed', sun: 0xe9f1ff, amb: [0xdbe7f7, 0x51627a], mote: 0xbfd6f2, dark: true,
    bpm: 98, root: 57, mode: [0, 2, 3, 7, 10],
  },
  {
    id: 'forge', zh: '熔炉', en: 'Ember Forge',
    tipZh: '地砖发亮就快躲，岩浆要喷了', tipEn: 'Glowing tiles are about to erupt. Get off them',
    N: 10, speed: 5.2, need: 3, grow: 3, lava: 3,
    sky: ['#3b1420', '#dd4a2f'], ink: '#fff0e2', tile: [0x7d6a6c, 0x6f5d61], core: 0x3a2329,
    rock: 0xcbb0a2, decor: 'shard', sun: 0xffe0c2, amb: [0xffd9c4, 0x8c3a2a], mote: 0xffa155, dark: true,
    bpm: 112, root: 55, mode: [0, 3, 5, 7, 10],
  },
  {
    id: 'spore', zh: '菇林', en: 'Spore Wood',
    tipZh: '毒菇会让你猛长一截，还会越长越多', tipEn: 'Toxic caps make you grow, and they keep spreading',
    N: 10, speed: 5.2, need: 3, grow: 3, spores: 3,
    sky: ['#5b3a8c', '#e9b7dc'], ink: '#2a1446', tile: [0xefe2f2, 0xe1cfe8], core: 0x7a4f86,
    rock: 0x9b7bb0, decor: 'flower', sun: 0xffeefc, amb: [0xfdf0ff, 0x8f6aa8], mote: 0xffd6f6,
    bpm: 94, root: 61, mode: [0, 2, 4, 6, 9],
  },
  {
    id: 'temple', zh: '机关城', en: 'Clockwork Keep',
    tipZh: '踩上传送带，就得跟着箭头走', tipEn: 'Belts carry you the way their arrows point',
    N: 11, speed: 5.3, need: 3, grow: 2, belts: 2, rocks: 1,
    sky: ['#1f6f78', '#f0c987'], ink: '#0c2f35', tile: [0xf3e3c4, 0xe6d2ab], core: 0x8a5a33,
    rock: 0xa9793f, decor: 'star', sun: 0xfff1d0, amb: [0xf6fbf2, 0xa57c4a], mote: 0xffe2a6,
    bpm: 110, root: 58, mode: [0, 2, 4, 7, 9],
  },
  {
    id: 'market', zh: '灯市', en: 'Lantern Market',
    tipZh: '影蛇会抢果实，把它围死有重赏', tipEn: 'A shadow snake steals fruit. Trap it for a bounty',
    N: 11, speed: 5.4, need: 3, grow: 2, rival: 1,
    sky: ['#07263c', '#23707c'], ink: '#fff3d4', tile: [0x3e6077, 0x365468], core: 0x142f42,
    rock: 0xd79a55, decor: 'lantern', sun: 0xe6f3ff, amb: [0xbfe6f5, 0x234a5e], mote: 0xffcf6b, dark: true,
    bpm: 108, root: 57, mode: [0, 2, 5, 7, 9],
  },
  {
    id: 'tide', zh: '潮汐', en: 'Rising Tide',
    tipZh: '涨潮会淹没下半边。憋不住气之前，往高处爬或穿心上去', tipEn: 'The tide floods the lower half. Climb or dive up before you run out of air',
    N: 11, speed: 5.4, need: 3, grow: 2, tide: 1,
    sky: ['#0f7fa6', '#ffe3c2'], ink: '#06303f', tile: [0xfff3df, 0xf6e3c8], core: 0xd08f6a,
    rock: 0xe07a5f, decor: 'reed', sun: 0xfff3dc, amb: [0xeafcff, 0xd3a27e], mote: 0xffffff,
    bpm: 102, root: 60, mode: [0, 2, 4, 7, 11],
  },
  {
    id: 'void', zh: '虚空', en: 'Hollow Void',
    tipZh: '身后的地砖会塌，别走回头路', tipEn: 'Tiles crumble behind you. Never double back',
    N: 11, speed: 5.5, need: 3, grow: 2, crumble: 1,
    sky: ['#0b0f12', '#3d4d4b'], ink: '#f4f7f2', tile: [0xf2f1ec, 0xdedcd5], core: 0x20282a,
    rock: 0x556061, decor: 'star', sun: 0xffffff, amb: [0xe9f2f0, 0x4d5c5b], mote: 0xd9fff0, dark: true,
    bpm: 118, root: 53, mode: [0, 2, 3, 7, 9],
  },
  {
    id: 'rubik', zh: '魔方', en: 'Twisting Cube',
    tipZh: '整层会像魔方一样转动，用身体压住就转不了', tipEn: 'Whole layers twist like a puzzle cube. Your body can hold them still',
    N: 11, speed: 5.7, need: 3, grow: 3, twist: 1, rocks: 1, bugs: 3,
    sky: ['#c5283d', '#ffc857'], ink: '#4a0d17', tile: [0xfdfbf5, 0xefeae0], core: 0x2b2b33,
    rock: 0x4c4f5e, decor: 'star', sun: 0xfff6e6, amb: [0xfffaf0, 0xc98a5a], mote: 0xfff0c2,
    bpm: 120, root: 55, mode: [0, 2, 4, 7, 9],
  },
];

const HAZARDS = { rocks: 3, ice: 3, bugs: 5, storm: 1, lava: 3, spores: 2, belts: 3, rival: 1, tide: 1, crumble: 1, twist: 1 };
const NONE = Object.fromEntries(Object.keys(HAZARDS).map((k) => [k, 0]));

/** 第 i 层（从 0 开始）。十二层之后进入轮回：旧世界换上随机的两种机关，越来越快。 */
export function worldAt(i, rand = Math.random) {
  if (i < WORLDS.length) return { ...WORLDS[i], index: i };
  const loop = i - WORLDS.length, base = WORLDS[loop % WORLDS.length], pool = Object.keys(HAZARDS), pick = {};
  for (let k = 0; k < 2; k++) { const [h] = pool.splice(Math.floor(rand() * pool.length), 1); pick[h] = HAZARDS[h]; }      // 不放回抽两种
  return {
    ...base, ...NONE, ...pick, index: i, N: 11, need: 4, grow: 3,
    speed: Math.min(8.5, 6 + loop * 0.2), zh: `轮回${loop + 1} · ${base.zh}`, en: `Loop ${loop + 1} · ${base.en}`,
    tipZh: '两种机关同时出现', tipEn: 'Two hazards at once',
  };
}

export const RUNES = {
  heart: { zh: '生命', en: 'Extra life', dur: 0, color: 0xff6b7a, dZh: '多一条命', dEn: 'One more life' },
  star: { zh: '无敌', en: 'Invincible', dur: 6, color: 0xffe14a, dZh: '撞碎石头和甲虫', dEn: 'Smash rocks and beetles' },
  air: { zh: '憋气', en: 'Air', dur: 0, color: 0x8fdcff },          // 不是道具，只借用状态胶囊的样式
  trim: { zh: '蜕尾', en: 'Trim', dur: 0, color: 0xff7f9d, dZh: '身体短一截', dEn: 'Shorter body' },
  ghost: { zh: '幽身', en: 'Ghost', dur: 6, color: 0xbfeaff, dZh: '穿过蛇身', dEn: 'Pass through bodies' },
  slow: { zh: '时缓', en: 'Slow', dur: 6, color: 0x7ad7c4, dZh: '时间变慢', dEn: 'Time slows' },
  magnet: { zh: '磁石', en: 'Magnet', dur: 9, color: 0xff5d5d, dZh: '吸来附近果实', dEn: 'Pulls fruit in' },
  double: { zh: '双倍', en: 'Double', dur: 10, color: 0xffc933, dZh: '得分翻倍', dEn: 'Double score' },
};
