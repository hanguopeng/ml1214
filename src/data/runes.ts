import type { RuneSetDef, RuneSetId, RuneStat, StatKey } from '../game/types';

export const RUNE_SETS: Record<RuneSetId, RuneSetDef> = {
  fatal: {
    id: 'fatal',
    name: '猛攻',
    icon: 'sword',
    color: '#ff7a5c',
    two: { desc: '攻击力 +15%', bonus: { atkPct: 15 } },
    four: { desc: '额外攻击力 +25%', bonus: { atkPct: 25 } },
    lore: '以攻为守，最纯粹的伤害增幅。',
  },
  guard: {
    id: 'guard',
    name: '守护',
    icon: 'heart',
    color: '#58e08a',
    two: { desc: '生命 +15%', bonus: { hpPct: 15 } },
    four: { desc: '额外生命 +25%', bonus: { hpPct: 25 } },
    lore: '生生不息的灵息，让灵兽更加坚韧。',
  },
  endure: {
    id: 'endure',
    name: '坚韧',
    icon: 'shield',
    color: '#6fb6ff',
    two: { desc: '防御力 +15%', bonus: { defPct: 15 } },
    four: { desc: '额外防御力 +25%', bonus: { defPct: 25 } },
    lore: '如山岳般沉稳，削弱一切来袭的锋芒。',
  },
  swift: {
    id: 'swift',
    name: '迅捷',
    icon: 'wind',
    color: '#7fe9ff',
    two: { desc: '速度 +12%', bonus: { spdPct: 12 } },
    four: { desc: '额外速度 +12%', bonus: { spdPct: 12 } },
    lore: '先手就是优势，风会眷顾跑得最快的灵兽。',
  },
  blade: {
    id: 'blade',
    name: '致命',
    icon: 'eye',
    color: '#ffd75e',
    two: { desc: '暴击率 +12%', bonus: { critRate: 12 } },
    four: { desc: '暴击伤害 +35%', bonus: { critDmg: 35 } },
    lore: '洞悉弱点，一击定胜负。',
  },
  focus: {
    id: 'focus',
    name: '集中',
    icon: 'star',
    color: '#b07cff',
    two: { desc: '效果命中 +20%', bonus: { acc: 20 } },
    four: { desc: '额外效果命中 +20%', bonus: { acc: 20 } },
    lore: '凝神静气，让控制与减益更难被抵抗。',
  },
  vampire: {
    id: 'vampire',
    name: '吸血',
    icon: 'drop',
    color: '#ff6b9e',
    two: { desc: '吸血 +8%', bonus: { lifesteal: 8 } },
    four: { desc: '额外吸血 +10%', bonus: { lifesteal: 10 } },
    lore: '汲取敌人的生命，越战越勇。',
  },
  violent: {
    id: 'violent',
    name: '暴走',
    icon: 'bolt',
    color: '#ff9f43',
    two: { desc: '攻击力 +8%', bonus: { atkPct: 8 } },
    four: { desc: '行动后 20% 概率获得额外回合', bonus: { violentChance: 20 } },
    lore: '难以压制的战意，有时能连续行动两次！',
  },
  revenge: {
    id: 'revenge',
    name: '反击',
    icon: 'claw',
    color: '#8fe08a',
    two: { desc: '防御力 +8%', bonus: { defPct: 8 } },
    four: { desc: '受到攻击后 15% 概率反击', bonus: { counterChance: 15 } },
    lore: '挨打可不是白挨的，反手就是一爪。',
  },
  // ===== 内容扩容第一批（2026-12-21）：2 套新符文，只复用 SetBonus 现有字段 =====
  breaker: {
    id: 'breaker',
    name: '破军',
    icon: 'flame',
    color: '#ffb14a',
    two: { desc: '攻击力 +10%、暴击率 +8%', bonus: { atkPct: 10, critRate: 8 } },
    four: { desc: '攻击力 +12%、暴击伤害 +30%', bonus: { atkPct: 12, critDmg: 30 } },
    lore: '以命换命的狂战之道，越是孤注一掷，越能打出致命一击。',
  },
  aegis: {
    id: 'aegis',
    name: '圣佑',
    icon: 'buff',
    color: '#9fe8d8',
    two: { desc: '生命 +10%、效果抵抗 +15%', bonus: { hpPct: 10, res: 15 } },
    four: { desc: '防御力 +20%、效果抵抗 +15%', bonus: { defPct: 20, res: 15 } },
    lore: '以星辉织成的守护结界，将一切诅咒与减益拒之门外。',
  },
};

export const RUNE_SET_ORDER: RuneSetId[] = [
  'fatal',
  'guard',
  'endure',
  'swift',
  'blade',
  'focus',
  'vampire',
  'violent',
  'revenge',
  'breaker',
  'aegis',
];

export const RUNE_STAT_LABEL: Record<RuneStat, string> = {
  atkFlat: '攻击力',
  hpFlat: '生命',
  defFlat: '防御力',
  spdFlat: '速度',
  atkPct: '攻击力%',
  hpPct: '生命%',
  defPct: '防御力%',
  critRate: '暴击率',
  critDmg: '暴击伤害',
  acc: '效果命中',
  res: '效果抵抗',
};

export const PERCENT_STATS: RuneStat[] = [
  'atkPct',
  'hpPct',
  'defPct',
  'critRate',
  'critDmg',
  'acc',
  'res',
];

export const RUNE_STAT_ORDER: RuneStat[] = [
  'atkFlat',
  'hpFlat',
  'defFlat',
  'spdFlat',
  'atkPct',
  'hpPct',
  'defPct',
  'critRate',
  'critDmg',
  'acc',
  'res',
];

export const SLOT_NAMES: Record<number, string> = {
  1: '利爪',
  2: '疾风',
  3: '甲胄',
  4: '瞳晶',
  5: '心核',
  6: '星印',
};

/** 各槽位主属性可选词条 */
export const SLOT_MAIN_OPTIONS: Record<number, RuneStat[]> = {
  1: ['atkFlat'],
  2: ['spdFlat'],
  3: ['defFlat'],
  4: ['critRate', 'atkPct', 'critDmg'],
  5: ['hpFlat'],
  6: ['acc', 'res', 'atkPct', 'hpPct', 'defPct'],
};

/** 主属性 +0 时的基础值（按星级 1-6） */
export const MAIN_BASE: Record<RuneStat, number[]> = {
  atkFlat: [10, 18, 28, 40, 55, 72],
  spdFlat: [4, 6, 9, 12, 16, 20],
  defFlat: [8, 14, 22, 32, 44, 58],
  hpFlat: [60, 110, 180, 260, 360, 480],
  atkPct: [5, 6.5, 8, 10, 12.5, 15],
  hpPct: [5, 6.5, 8, 10, 12.5, 15],
  defPct: [5, 6.5, 8, 10, 12.5, 15],
  critRate: [5, 6.5, 8, 10, 12.5, 15],
  critDmg: [5, 6.5, 8, 10, 12.5, 15],
  acc: [5, 6.5, 8, 10, 12.5, 15],
  res: [5, 6.5, 8, 10, 12.5, 15],
};

export function formatRuneStat(stat: RuneStat, value: number): string {
  const isPct = PERCENT_STATS.includes(stat);
  const v = isPct ? Number(value.toFixed(1)) : Math.round(value);
  return `${RUNE_STAT_LABEL[stat]} +${v}${isPct ? '%' : ''}`;
}

export function runeStatShort(stat: RuneStat): string {
  const isPct = PERCENT_STATS.includes(stat);
  return `${RUNE_STAT_LABEL[stat]}${isPct ? '' : ''}`;
}

export const STAT_LABEL: Record<StatKey, string> = {
  hp: '生命',
  atk: '攻击',
  def: '防御',
  spd: '速度',
  critRate: '暴击率',
  critDmg: '暴击伤害',
  acc: '效果命中',
  res: '效果抵抗',
};
