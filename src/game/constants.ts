import type { Element, PixelIconName, Role, StatusId } from './types';

export const ELEMENTS: Record<
  Element,
  {
    name: string;
    color: string;
    dark: string;
    light: string;
    strongAgainst: Element;
    icon: PixelIconName;
    desc: string;
  }
> = {
  fire: {
    name: '火',
    color: '#ff6b4a',
    dark: '#a82f2f',
    light: '#ffd0a8',
    strongAgainst: 'wind',
    icon: 'flame',
    desc: '克制风，被水克制',
  },
  water: {
    name: '水',
    color: '#4fb6ff',
    dark: '#2456b8',
    light: '#c8efff',
    strongAgainst: 'fire',
    icon: 'drop',
    desc: '克制火，被风克制',
  },
  wind: {
    name: '风',
    color: '#58e08a',
    dark: '#1f8a5c',
    light: '#d6ffe2',
    strongAgainst: 'water',
    icon: 'wind',
    desc: '克制水，被火克制',
  },
  light: {
    name: '光',
    color: '#ffd75e',
    dark: '#b47a1e',
    light: '#fff3c4',
    strongAgainst: 'dark',
    icon: 'light',
    desc: '克制暗，被暗克制',
  },
  dark: {
    name: '暗',
    color: '#b07cff',
    dark: '#5b34a8',
    light: '#e7d8ff',
    strongAgainst: 'light',
    icon: 'dark',
    desc: '克制光，被光克制',
  },
};

export const ELEMENT_ORDER: Element[] = ['fire', 'water', 'wind', 'light', 'dark'];

export const ROLES: Record<Role, { name: string; desc: string; icon: PixelIconName }> = {
  attack: { name: '攻击', desc: '高输出，擅长快速击破敌人', icon: 'sword' },
  defense: { name: '防御', desc: '坚固前排，能削弱敌人或保护队友', icon: 'shield' },
  support: { name: '辅助', desc: '治疗、增益与行动条操控', icon: 'heal' },
  speed: { name: '敏捷', desc: '高速行动，控制与多段打击', icon: 'wind' },
};

export const STATUS_META: Record<
  StatusId,
  {
    name: string;
    kind: 'buff' | 'debuff';
    icon: PixelIconName;
    color: string;
    desc: string;
  }
> = {
  ATK_UP: { name: '攻击提升', kind: 'buff', icon: 'buff', color: '#ff8f5a', desc: '攻击力 +30%' },
  DEF_UP: { name: '防御提升', kind: 'buff', icon: 'shield', color: '#6fc3ff', desc: '防御力 +30%' },
  SPD_UP: { name: '速度提升', kind: 'buff', icon: 'wind', color: '#6fe39a', desc: '速度 +30%' },
  CRIT_UP: { name: '暴击提升', kind: 'buff', icon: 'eye', color: '#ffd75e', desc: '暴击率 +25%' },
  SHIELD: { name: '护盾', kind: 'buff', icon: 'shield', color: '#9fe8ff', desc: '吸收伤害，回合结束消失' },
  ATK_DOWN: { name: '攻击降低', kind: 'debuff', icon: 'debuff', color: '#c98bff', desc: '攻击力 -30%' },
  DEF_DOWN: { name: '破甲', kind: 'debuff', icon: 'debuff', color: '#ff7a5c', desc: '防御力 -50%' },
  SPD_DOWN: { name: '减速', kind: 'debuff', icon: 'debuff', color: '#8fa0ff', desc: '速度 -30%' },
  STUN: { name: '眩晕', kind: 'debuff', icon: 'star', color: '#ffe066', desc: '无法行动 1 回合' },
  FREEZE: { name: '冰冻', kind: 'debuff', icon: 'frost', color: '#8fe6ff', desc: '无法行动 1 回合' },
  BURN: { name: '灼烧', kind: 'debuff', icon: 'flame', color: '#ff8b4a', desc: '回合开始时受到伤害' },
  POISON: { name: '中毒', kind: 'debuff', icon: 'poison', color: '#a6e05a', desc: '回合开始时受到伤害' },
};

export const BUFF_IDS: StatusId[] = ['ATK_UP', 'DEF_UP', 'SPD_UP', 'CRIT_UP', 'SHIELD'];
export const DEBUFF_IDS: StatusId[] = [
  'ATK_DOWN',
  'DEF_DOWN',
  'SPD_DOWN',
  'STUN',
  'FREEZE',
  'BURN',
  'POISON',
];

export const MAX_STAR = 6;
export const MIN_STAR = 2;
/** 每个星级对应的等级上限 */
export const LEVEL_CAP: Record<number, number> = { 1: 5, 2: 10, 3: 15, 4: 20, 5: 25, 6: 30 };
/** 升星所需同星级素材数量：2→3 需要 2 个，3→4 需要 3 个 ... */
/** 升星所需同星级素材数：2★→3★ 2 只、3★→4★ 3 只、4★→5★ 4 只、5★→6★ 3 只（P0-6 方案 B：不做觉醒，下调 6★ 门槛） */
export const STAR_UP_COST: Record<number, number> = { 2: 2, 3: 3, 4: 4, 5: 3 };

export const STAR_MULT = (star: number) => 1 + 0.22 * (star - 2);
export const LEVEL_MULT = (level: number) => 1 + 0.115 * (level - 1);

export const POTION_EXP = { small: 300, medium: 1500, large: 6000 } as const;
export const POTION_META = {
  small: { name: '小灵露', key: 'potionSmall', color: '#7fe08a', icon: 'potion' as PixelIconName },
  medium: { name: '中灵露', key: 'potionMedium', color: '#6fc3ff', icon: 'potion' as PixelIconName },
  large: { name: '大灵露', key: 'potionLarge', color: '#ffcf5c', icon: 'potion' as PixelIconName },
};

/** 体力恢复：每 60 秒 1 点 */
export const STAMINA_REGEN_MS = 60 * 1000;
export const maxStamina = (playerLevel: number) => Math.min(200, 100 + (playerLevel - 1) * 2);

export const PLAYER_EXP_NEED = (level: number) => 80 + (level - 1) * 70;
export const UNIT_EXP_NEED = (level: number) => Math.round(70 * Math.pow(1.18, level - 1) + 25 * level);
export const MAX_PLAYER_LEVEL = 50;

export const SHOP_PRICES = {
  staminaPack: { gems: 50, stamina: 40, dailyLimit: 3 },
  scroll: { gems: 100, amount: 1 },
  goldPack: { gems: 100, gold: 10000 },
} as const;

export const GACHA_RATES: { rarity: number; rate: number }[] = [
  { rarity: 5, rate: 0.05 },
  { rarity: 4, rate: 0.25 },
  { rarity: 3, rate: 0.4 },
  { rarity: 2, rate: 0.3 },
];
export const GACHA_COST = { singleScrolls: 1, singleGems: 100, tenScrolls: 10, tenGems: 1000 };
export const GACHA_PITY = 60;

export const ELEMENT_ADVANTAGE = 1.25;
export const ELEMENT_DISADVANTAGE = 0.8;
/** 单个目标身上的护盾总量上限（占目标生命上限比例） */
export const SHIELD_MAX_HP_RATIO = 0.5;

export const BUFF_VALUES = {
  ATK_UP: 0.3,
  DEF_UP: 0.3,
  SPD_UP: 0.3,
  CRIT_UP: 25,
  ATK_DOWN: 0.3,
  DEF_DOWN: 0.5,
  SPD_DOWN: 0.3,
  BURN_RATIO: 0.6,
  POISON_RATIO: 0.35,
} as const;

export function formatNum(n: number): string {
  if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '亿';
  if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
  return String(Math.round(n));
}

export function formatPercent(v: number, digits = 0): string {
  return `${Number(v.toFixed(digits))}%`;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function todayStr(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 当前周标识：以周一 00:00 所在日期（YYYY-MM-DD）为键，用于周常重置（爬塔周奖励 / 塔顶计分关） */
export function weekKeyStr(now = Date.now()): string {
  const d = new Date(now);
  const diff = (d.getDay() + 6) % 7; // 距离本周一的天数（周日=0 → 6）
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff, 0, 0, 0, 0);
  return todayStr(monday.getTime());
}

/** 无尽爬塔 / 周常计分关 / 7 日签到 相关常量 */
export const TOWER_MAX_FLOOR = 30;
/** 星契契约：签订最低星级（tier 1 在养成中段 4★ 开放）；觉醒条件：6★ + Lv.30 + 已签契约 */
export const CONTRACT_MIN_STAR = 4;
/** 觉醒全属性加成（生命 / 攻击 / 防御 +8%；速度不变以免打乱出手顺序） */
export const AWAKEN_STAT_PCT = 0.08;
/** 预设编队（队伍方案）数量上限 */
export const TEAM_PRESET_MAX = 5;
export const CHECKIN_DAYS = 7;
export const WEEKLY_MAX_TURNS = 40; // 约 8 回合（4 名我方 + 1 名 BOSS，每回合 5 次行动）
