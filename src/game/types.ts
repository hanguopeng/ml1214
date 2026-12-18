// ============ 全局核心类型定义 ============

export type Element = 'fire' | 'water' | 'wind' | 'light' | 'dark';
export type Role = 'attack' | 'defense' | 'support' | 'speed';

export type StatKey = 'hp' | 'atk' | 'def' | 'spd' | 'critRate' | 'critDmg' | 'acc' | 'res';

/** 符文属性词条 */
export type RuneStat =
  | 'atkFlat'
  | 'hpFlat'
  | 'defFlat'
  | 'spdFlat'
  | 'atkPct'
  | 'hpPct'
  | 'defPct'
  | 'critRate'
  | 'critDmg'
  | 'acc'
  | 'res';

export type RuneSetId =
  | 'fatal'
  | 'guard'
  | 'endure'
  | 'swift'
  | 'blade'
  | 'focus'
  | 'vampire'
  | 'violent'
  | 'revenge';

export type StatusId =
  | 'ATK_UP'
  | 'DEF_UP'
  | 'SPD_UP'
  | 'CRIT_UP'
  | 'SHIELD'
  | 'ATK_DOWN'
  | 'DEF_DOWN'
  | 'SPD_DOWN'
  | 'STUN'
  | 'FREEZE'
  | 'BURN'
  | 'POISON';

export type SkillIcon =
  | 'sword'
  | 'claw'
  | 'flame'
  | 'frost'
  | 'wind'
  | 'light'
  | 'dark'
  | 'heal'
  | 'shield'
  | 'buff'
  | 'debuff'
  | 'star'
  | 'bolt'
  | 'poison'
  | 'moon'
  | 'drop'
  | 'song'
  | 'boom'
  | 'eye';

export type PixelIconName =
  | 'sword'
  | 'claw'
  | 'flame'
  | 'frost'
  | 'wind'
  | 'light'
  | 'dark'
  | 'heal'
  | 'shield'
  | 'buff'
  | 'debuff'
  | 'star'
  | 'bolt'
  | 'poison'
  | 'moon'
  | 'drop'
  | 'song'
  | 'boom'
  | 'eye'
  | 'heart'
  | 'drop'
  | 'stamina'
  | 'gem'
  | 'scroll'
  | 'gold'
  | 'home'
  | 'paw'
  | 'rune'
  | 'lock'
  | 'unlock'
  | 'gear'
  | 'sound'
  | 'music'
  | 'back'
  | 'close'
  | 'plus'
  | 'check'
  | 'info'
  | 'speed'
  | 'auto'
  | 'trash'
  | 'up'
  | 'down'
  | 'potion'
  | 'book'
  | 'gift'
  | 'crown'
  | 'clock'
  | 'swap';

// ============ 技能 ============

export type SkillSide = 'enemy' | 'ally' | 'self';

export type EffectScope =
  | 'targets'
  | 'allEnemies'
  | 'allAllies'
  | 'otherAllies'
  | 'self'
  | 'randomEnemy'
  | 'lowestAlly';

export interface DamageEffect {
  type: 'damage';
  scope: EffectScope;
  /** 每段倍率（1 = 100% 攻击） */
  mult: number;
  hits?: number;
  /** 无视防御百分比 0-100 */
  ignoreDef?: number;
  /** 目标每损失1%生命，增伤 bonusMissingHp% */
  bonusMissingHp?: number;
  /** 附加目标最大生命值百分比伤害 */
  targetMaxHpPct?: number;
  /** 本次伤害吸血比例 0-1 */
  lifesteal?: number;
  /** 命中后击退行动条比例 0-1 */
  reduceAtb?: number;
}

export interface HealEffect {
  type: 'heal';
  scope: EffectScope;
  atkPct?: number;
  hpPct?: number;
  flat?: number;
}

export interface ShieldEffect {
  type: 'shield';
  scope: EffectScope;
  atkPct?: number;
  hpPct?: number;
  turns: number;
}

export interface StatusEffect {
  type: 'status';
  scope: EffectScope;
  status: StatusId;
  turns: number;
  /** 基础命中率 0-1（增益可填 1） */
  chance: number;
}

export interface StripEffect {
  type: 'strip';
  scope: EffectScope;
  count: number;
}

export interface AtbEffect {
  type: 'atb';
  scope: EffectScope;
  /** 正数为拉条，负数为推条，范围 -1 ~ 1 */
  delta: number;
  chance?: number;
}

export interface CleanseEffect {
  type: 'cleanse';
  scope: EffectScope;
  /** 不填则净化全部减益 */
  count?: number;
}

export type SkillEffect =
  | DamageEffect
  | HealEffect
  | ShieldEffect
  | StatusEffect
  | StripEffect
  | AtbEffect
  | CleanseEffect;

export interface SkillDef {
  id: string;
  name: string;
  desc: string;
  icon: SkillIcon;
  /** 冷却回合，0 为无冷却 */
  cooldown: number;
  side: SkillSide;
  /** true 时自动作用于全体，无需选择目标 */
  aoe: boolean;
  effects: SkillEffect[];
}

export interface LeaderSkill {
  stat: 'atk' | 'hp' | 'def' | 'spd' | 'critRate' | 'critDmg' | 'acc' | 'res';
  /** 百分比数值：atk/hp/def/spd 为百分比，其余为百分点 */
  value: number;
  scope: 'all' | 'element';
  element?: Element;
  desc: string;
}

// ============ 灵兽 ============

export interface SpeciesBaseStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

export interface Species {
  id: string;
  name: string;
  title: string;
  element: Element;
  role: Role;
  /** 初始星级（召唤/掉落时的星级） */
  baseStar: 2 | 3 | 4 | 5;
  base: SpeciesBaseStats;
  skills: SkillDef[];
  leader?: LeaderSkill;
  lore: string;
  /** 是否为狗粮/素材类灵兽 */
  isFodder?: boolean;
  /** 像素立绘尺寸（格子数） */
  spriteSize: number;
}

export interface Monster {
  id: string;
  speciesId: string;
  star: number;
  level: number;
  exp: number;
  /** 槽位(1-6) -> 符文ID */
  runes: Record<number, string>;
  locked: boolean;
  createdAt: number;
}

// ============ 符文 ============

export interface RuneSubStat {
  stat: RuneStat;
  value: number;
}

export interface Rune {
  id: string;
  setId: RuneSetId;
  slot: number;
  grade: number; // 1-6 星
  level: number; // 0-15
  main: { stat: RuneStat; base: number; value: number };
  subs: RuneSubStat[];
  equippedBy: string | null;
}

export interface RuneSetDef {
  id: RuneSetId;
  name: string;
  icon: PixelIconName;
  color: string;
  two: { desc: string; bonus: SetBonus };
  four?: { desc: string; bonus: SetBonus };
  lore: string;
}

export interface SetBonus {
  atkPct?: number;
  hpPct?: number;
  defPct?: number;
  spdPct?: number;
  critRate?: number;
  critDmg?: number;
  acc?: number;
  res?: number;
  lifesteal?: number;
  violentChance?: number;
  counterChance?: number;
}

export interface ComputedStats {
  hp: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number;
  critDmg: number;
  acc: number;
  res: number;
  lifesteal: number;
  violentChance: number;
  counterChance: number;
  setCounts: Partial<Record<RuneSetId, number>>;
  activeSets: { setId: RuneSetId; count: number; lines: string[] }[];
  power: number;
}

// ============ 关卡 / 秘境 ============

export interface EnemySpec {
  speciesId: string;
  star: number;
  level: number;
  boss?: boolean;
  name?: string;
}

export type StageTheme = 'meadow' | 'volcano' | 'temple';

export interface StageDef {
  id: string;
  chapter: number;
  index: number;
  name: string;
  desc: string;
  theme: StageTheme;
  cost: number;
  gold: [number, number];
  playerExp: number;
  unitExp: number;
  waves: EnemySpec[][];
  fodderDrops: string[];
  fodderChance: number;
  runeChance: number;
  runeGrades: number[];
  potionDrops: { small: [number, number]; mediumChance: number; largeChance: number };
  scrollChance: number;
  firstClear: Partial<RewardBundle>;
}

export interface ChapterDef {
  id: number;
  name: string;
  subtitle: string;
  desc: string;
  theme: StageTheme;
  stages: StageDef[];
}

export interface DungeonFloorDef {
  floor: number;
  name: string;
  desc: string;
  theme: 'cave';
  cost: number;
  waves: EnemySpec[][];
  sets: RuneSetId[];
  gradeWeights: Record<number, number>;
  runeCount: [number, number];
  gold: [number, number];
  unitExp: number;
  playerExp: number;
  potionChance: { small: number; medium: number; large: number };
  firstClear: Partial<RewardBundle>;
}

// ============ 奖励 / 存档 ============

export interface RewardBundle {
  gold: number;
  gems: number;
  scrolls: number;
  playerExp: number;
  unitExp: number;
  potionSmall: number;
  potionMedium: number;
  potionLarge: number;
  fodderSpecies: string[];
  runeIds: string[];
}

export interface RewardSummary {
  gold: number;
  gems: number;
  scrolls: number;
  playerExp: number;
  unitExp: number;
  potionSmall: number;
  potionMedium: number;
  potionLarge: number;
  fodders: { speciesId: string; monsterId: string }[];
  runes: Rune[];
  levelUps: { monsterId: string; speciesId: string; from: number; to: number }[];
  playerLevelUps: number;
  firstClear: boolean;
  stars: number;
  runs?: number;
}

export interface Resources {
  stamina: number;
  gems: number;
  scrolls: number;
  gold: number;
}

export interface Items {
  potionSmall: number;
  potionMedium: number;
  potionLarge: number;
}

export interface PlayerInfo {
  name: string;
  level: number;
  exp: number;
}

export interface GameStats {
  totalSummons: number;
  tenPulls: number;
  stageClears: Record<string, number>;
  dungeonClears: Record<string, number>;
  runeUpgrades: number;
  runeEquips: number;
  starUps: number;
  maxStar: number;
  battlesWon: number;
}

/** 自动战斗策略：默认 / 优先大招 / 优先治疗 / 保留技能 */
export type AutoStrategy = 'default' | 'burst' | 'heal' | 'hold';

export interface Settings {
  sfx: boolean;
  music: boolean;
  autoBattle: boolean;
  speed: number;
  autoStrategy: AutoStrategy;
}

export interface DailyCounters {
  battlesWon: number;
  summons: number;
  runeUpgrades: number;
  dungeonClears: number;
}

export interface DailyState {
  date: string;
  staminaBought: number;
  /** 当日累计计数（每日重置） */
  counters: DailyCounters;
  /** 已领取的每日任务 id */
  claimed: string[];
}

export interface MissionDef {
  id: string;
  title: string;
  desc: string;
  metric: string;
  target: number;
  reward: Partial<Omit<RewardBundle, 'runeIds' | 'fodderSpecies'>>;
  icon: PixelIconName;
}

/** 成就：与任务共用展示结构，额外带一个等级标签 */
export interface AchievementDef extends MissionDef {
  tier?: 'bronze' | 'silver' | 'gold';
}

/** 图鉴收集里程碑奖励 */
export interface CollectionMilestoneDef {
  id: string;
  /** 需要发现的灵兽种数 */
  need: number;
  title: string;
  desc: string;
  reward: Partial<Omit<RewardBundle, 'runeIds' | 'fodderSpecies'>>;
  icon: PixelIconName;
}

/** 符文配装方案槽位：A / B 两套 */
export type PresetSlot = 'a' | 'b';

export interface RunePreset {
  /** 槽位(1-6) -> 符文ID */
  runes: Record<number, string>;
  savedAt: number;
}

export interface MonsterPresets {
  a?: RunePreset;
  b?: RunePreset;
}

export interface GachaResult {
  speciesId: string;
  rarity: number;
  monsterId: string;
  isNew: boolean;
}

export type BattleMode = 'story' | 'dungeon';

export interface BattleResultInfo {
  victory: boolean;
  turns: number;
  survivors: number;
  mvp?: { unitId: string; speciesId: string; name: string; damage: number };
}
