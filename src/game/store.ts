import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  BattleMode,
  BattleResultInfo,
  CheckinState,
  CollectionMilestoneDef,
  ComputedStats,
  DailyState,
  GachaResult,
  GameStats,
  Items,
  MissionDef,
  Monster,
  MonsterPresets,
  PlayerInfo,
  PresetSlot,
  Resources,
  RewardSummary,
  ResourceStageDef,
  Rune,
  Settings,
  StageDef,
  DungeonFloorDef,
  TeamPreset,
  TowerState,
  WeeklyState,
} from './types';
import {
  LEVEL_CAP,
  MAX_PLAYER_LEVEL,
  MAX_STAR,
  POTION_EXP,
  SHOP_PRICES,
  STAMINA_REGEN_MS,
  STAR_UP_COST,
  TEAM_PRESET_MAX,
  TOWER_MAX_FLOOR,
  UNIT_EXP_NEED,
  WEEKLY_MAX_TURNS,
  maxStamina,
  todayStr,
  weekKeyStr,
} from './constants';
import { SPECIES_MAP, getSpecies } from '../data/species';
import { RUNE_SETS } from '../data/runes';
import { MISSION_MAP, MISSIONS } from '../data/missions';
import { ACHIEVEMENTS, ACHIEVEMENT_MAP } from '../data/achievements';
import { DAILY_MISSIONS, DAILY_MISSION_MAP } from '../data/daily';
import { COLLECTION_MILESTONES, COLLECTION_MILESTONE_MAP } from '../data/collection';
import { CHAPTERS, DUNGEON_FLOORS, DUNGEON_MAP, STAGES, STAGE_MAP, getStage } from '../data/stages';
import { CHECKIN_REWARDS, type CheckinReward } from '../data/checkin';
import { RESOURCE_STAGE, STONE_STAGE } from '../data/resource';
import { WEEKLY_SCORE_TIERS, towerFloorReward, type WeeklyTierDef } from '../data/tower';
import { computeMonsterStats, addMonsterExp, maxLevelOf, computeStats } from './stats';
import { collectionBonus, withBonus } from './bonds';
import {
  AWAKEN_COST,
  AWAKEN_REQ,
  CONTRACT_MAP,
  awakenRequirements,
  canSignStar,
  contractResetRefund,
  contractSignCost,
  type ContractCost,
} from './contracts';
import {
  chooseBestRunes,
  generateRune,
  reforgeCost,
  reforgeRuneSub,
  runeDismantleDust,
  runeIsLocked,
  runeReforgeCount,
  runeSellValue,
  upgradeRuneMax,
  upgradeRuneOnce,
  type ReforgeResult,
  type UpgradeResult,
} from './runes';
import { mulberry32, uid } from './rng';
import { performGacha } from './gacha';
import { achievementProgress, dailyMissionProgress, missionProgress } from './missions';
import {
  addPlayerExp,
  calcStars,
  computeStaminaRegen,
  emptyRewardSummary,
  grantTeamExp,
  mergeRewardSummaries,
  rollDungeonRewards,
  rollResourceRewards,
  rollStageRewards,
  summarizeRewards,
  type RolledRewards,
} from './progression';
import { buildAllyUnits, buildEnemyWaves } from './battle/units';
import { simulateBattle } from './battle/simulate';
import { skillLevelOf, skillUpgradeCost } from './skills';
import { clockNow } from './clock';
import {
  CURRENT_SAVE_VERSION,
  SAVE_KEY,
  allowSaveWrites,
  backupCurrentSave,
  createSaveStorage,
  exportSave,
  importSave,
  migrateForPersist,
} from './save';
import { msSinceFirstSeen, track, trackOnce } from './telemetry';

export interface GameData {
  version: number;
  onboarded: boolean;
  /** 是否跳过了 7 步新手引导卡 */
  tutorialSkipped: boolean;
  /** 7 步新手引导是否已全部完成（可选，旧档缺省视为 false） */
  tutorialDone?: boolean;
  player: PlayerInfo;
  resources: Resources;
  items: Items;
  monsters: Monster[];
  team: string[];
  runes: Rune[];
  discovered: string[];
  summonPity: number;
  stats: GameStats;
  missionsClaimed: string[];
  achievementsClaimed: string[];
  collectionClaimed: string[];
  runePresets: Record<string, MonsterPresets>;
  /** 预设编队（队伍方案）：2026-12-28 新增，旧档缺省补 []，不升存档版本 */
  teamPresets: TeamPreset[];
  stageStars: Record<string, number>;
  clearedStages: string[];
  clearedDungeonFloors: number[];
  /** 无尽爬塔状态（W3 / version 2） */
  tower: TowerState;
  /** 7 日累计签到状态（W3 / version 2） */
  checkin: CheckinState;
  /** 塔顶周常计分关状态（W3 / version 2） */
  weekly: WeeklyState;
  settings: Settings;
  staminaTs: number;
  daily: DailyState;
  lastSeen: number;
}

export interface SweepOutcome {
  summary: RewardSummary | null;
  wins: number;
  attempts: number;
  reason: '' | 'stamina' | 'defeat' | 'locked' | 'team' | 'limit';
}

export interface RuneUpgradeOutcome {
  levelsGained: number;
  spent: number;
  rolls: UpgradeResult['rolls'];
  levels: number[];
  newLevel: number;
}

export interface TowerReward {
  gold: number;
  runeDust: number;
  potionSmall: number;
  potionMedium: number;
  potionLarge: number;
  playerExp: number;
  unitExp: number;
}

export type RewardPatch = MissionDef['reward'];

export interface CheckinOutcome {
  day: number;
  reward: CheckinReward;
  totalDays: number;
}

export interface WeeklyScoreOutcome {
  score: number;
  bestScore: number;
  /** 本次新达成并领取的档位下标（0-based） */
  newTiers: number[];
  /** 本次领取的合并奖励；没有新档位时为 null */
  reward: RewardPatch | null;
}

export interface WeeklyChallengeOutcome extends WeeklyScoreOutcome {
  turns: number;
  timedOut: boolean;
  victory: boolean;
}

/** 签订契约结果：ok=false 时 reason 标明失败原因（invalid 灵兽/分支不存在，star 未到 4★，same 已签同一分支，gold/stones 资源不足） */
export interface ContractOutcome {
  ok: boolean;
  reason?: 'invalid' | 'star' | 'same' | 'gold' | 'stones';
  cost?: ContractCost;
  switched?: boolean;
}

/** 觉醒结果：ok=false 时 reason 标明失败原因（awakened 已觉醒不可逆，star/level/contract 未满足条件，gold/dust/stones 资源不足） */
export interface AwakenOutcome {
  ok: boolean;
  reason?: 'invalid' | 'awakened' | 'star' | 'level' | 'contract' | 'gold' | 'dust' | 'stones';
}

/** 跨周时重置爬塔周奖励进度（保留历史最高层） */
export function freshTower(tower: TowerState, now: number): TowerState {
  const key = weekKeyStr(now);
  if (tower.weekKey === key) return tower;
  return { bestFloor: tower.bestFloor, weekKey: key, weekCleared: 0 };
}

/** 跨周时重置塔顶周常计分关进度 */
export function freshWeekly(weekly: WeeklyState, now: number): WeeklyState {
  const key = weekKeyStr(now);
  if (weekly.weekKey === key) return weekly;
  return { weekKey: key, bestScore: 0, claimedTiers: [] };
}

function emptyDaily(date: string): DailyState {
  return {
    date,
    staminaBought: 0,
    counters: { battlesWon: 0, summons: 0, runeUpgrades: 0, dungeonClears: 0, resourceRuns: 0, stoneRuns: 0 },
    claimed: [],
  };
}

/** 跨日时把每日状态重置为空白（同日原样返回） */
function freshDaily(daily: DailyState, now: number): DailyState {
  const today = todayStr(now);
  return daily.date === today ? daily : emptyDaily(today);
}

/** 预设编队清洗：只接受结构合法的条目，限制数量上限，队伍去重并最多 4 只（旧档缺省 / 非法值回退） */
function sanitizeTeamPresets(input: unknown, fallback: TeamPreset[]): TeamPreset[] {
  if (!Array.isArray(input)) return fallback;
  const out: TeamPreset[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const o = raw as Partial<TeamPreset>;
    const id = typeof o.id === 'string' && o.id ? o.id : '';
    const name = typeof o.name === 'string' && o.name.trim() ? o.name.trim().slice(0, 12) : '';
    const team = Array.isArray(o.team)
      ? Array.from(new Set(o.team.filter((x): x is string => typeof x === 'string'))).slice(0, 4)
      : [];
    if (!id || !name || team.length === 0) continue;
    out.push({ id, name, team, savedAt: typeof o.savedAt === 'number' ? o.savedAt : 0 });
    if (out.length >= TEAM_PRESET_MAX) break;
  }
  return out;
}

function clonePresets(src: Record<string, MonsterPresets>): Record<string, MonsterPresets> {
  const out: Record<string, MonsterPresets> = {};
  for (const [k, v] of Object.entries(src)) {
    const p: MonsterPresets = {};
    if (v.a) p.a = { runes: { ...v.a.runes }, savedAt: v.a.savedAt };
    if (v.b) p.b = { runes: { ...v.b.runes }, savedAt: v.b.savedAt };
    out[k] = p;
  }
  return out;
}

function rewardOutcome(r: MissionDef['reward']): Partial<RewardSummary> {
  return {
    gold: r.gold ?? 0,
    gems: r.gems ?? 0,
    scrolls: r.scrolls ?? 0,
    potionSmall: r.potionSmall ?? 0,
    potionMedium: r.potionMedium ?? 0,
    potionLarge: r.potionLarge ?? 0,
    runeDust: r.runeDust ?? 0,
  };
}

function applyReward(s: GameData, r: MissionDef['reward']): Pick<GameData, 'resources' | 'items'> {
  return {
    resources: {
      ...s.resources,
      gold: s.resources.gold + (r.gold ?? 0),
      gems: s.resources.gems + (r.gems ?? 0),
      scrolls: s.resources.scrolls + (r.scrolls ?? 0),
      runeDust: s.resources.runeDust + (r.runeDust ?? 0),
    },
    items: {
      ...s.items,
      potionSmall: s.items.potionSmall + (r.potionSmall ?? 0),
      potionMedium: s.items.potionMedium + (r.potionMedium ?? 0),
      potionLarge: s.items.potionLarge + (r.potionLarge ?? 0),
    },
  };
}

/** 签到奖励入账：体力按上限封顶，其余与任务奖励同口径 */
function applyCheckinReward(s: GameData, r: CheckinReward['reward']): Pick<GameData, 'resources' | 'items'> {
  const cap = maxStamina(s.player.level);
  return {
    resources: {
      ...s.resources,
      gold: s.resources.gold + (r.gold ?? 0),
      runeDust: s.resources.runeDust + (r.runeDust ?? 0),
      stamina: r.stamina ? Math.min(cap, s.resources.stamina + r.stamina) : s.resources.stamina,
    },
    items: {
      ...s.items,
      potionSmall: s.items.potionSmall + (r.potionSmall ?? 0),
      potionMedium: s.items.potionMedium + (r.potionMedium ?? 0),
      potionLarge: s.items.potionLarge + (r.potionLarge ?? 0),
    },
  };
}

function emptyStats(): GameStats {
  return {
    totalSummons: 0,
    tenPulls: 0,
    stageClears: {},
    dungeonClears: {},
    towerClears: {},
    runeUpgrades: 0,
    runeEquips: 0,
    teamEdits: 0,
    starUps: 0,
    maxStar: 2,
    battlesWon: 0,
  };
}

function starterRune(
  setId: Rune['setId'],
  slot: number,
  grade: number,
  targetLevel: number,
  rng: () => number,
  id: string
): Rune {
  let rune = generateRune(setId, slot, grade, rng, id);
  for (let i = 0; i < targetLevel; i++) {
    const res = upgradeRuneOnce(rune, rng);
    if (!res) break;
    rune = res.rune;
  }
  return rune;
}

export function createInitialState(now = clockNow()): GameData {
  const rng = mulberry32(20261215);
  const carry: Monster = {
    id: uid('m'),
    speciesId: 'chiyan',
    star: 4,
    level: 10,
    exp: 0,
    runes: {},
    locked: true,
    createdAt: now,
  };
  const healer: Monster = {
    id: uid('m'),
    speciesId: 'lushui',
    star: 3,
    level: 8,
    exp: 0,
    runes: {},
    locked: false,
    createdAt: now + 1,
  };
  // P0-7：初始两只 2★ 伙伴 Lv.5（不再 Lv.1 只出手无输出），与主力等级差缩小，全队都能贡献输出
  const fodder1: Monster = {
    id: uid('m'),
    speciesId: 'huomiao',
    star: 2,
    level: 5,
    exp: 0,
    runes: {},
    locked: false,
    createdAt: now + 2,
  };
  const fodder2: Monster = {
    id: uid('m'),
    speciesId: 'shuidi',
    star: 2,
    level: 5,
    exp: 0,
    runes: {},
    locked: false,
    createdAt: now + 3,
  };

  // 新手礼装：4 件猛攻 + 2 件守护（3★ +3），直接穿在赤焰狐身上
  const starterRunes: Rune[] = [];
  const fatalSlots = [1, 2, 3, 4];
  const guardSlots = [5, 6];
  fatalSlots.forEach((slot, i) => {
    const r = starterRune('fatal', slot, 3, 3, rng, `r_starter_f${i}`);
    r.equippedBy = carry.id;
    carry.runes[slot] = r.id;
    starterRunes.push(r);
  });
  guardSlots.forEach((slot, i) => {
    const r = starterRune('guard', slot, 3, 3, rng, `r_starter_g${i}`);
    r.equippedBy = carry.id;
    carry.runes[slot] = r.id;
    starterRunes.push(r);
  });

  // 背包里的额外符文
  const extraRunes: Rune[] = [
    generateRune('blade', 4, 2, rng, 'r_starter_e1'),
    generateRune('blade', 4, 2, rng, 'r_starter_e2'),
    generateRune('swift', 2, 2, rng, 'r_starter_e3'),
    generateRune('focus', 6, 2, rng, 'r_starter_e4'),
    generateRune('fatal', 1, 2, rng, 'r_starter_e5'),
    generateRune('guard', 5, 2, rng, 'r_starter_e6'),
  ];

  // P0-7：两只 2★ 伙伴各穿 6 件致命 4★+2 符文（独立随机序列，不影响背包额外符文的属性）
  // 单只输出占比因此从 ~88% 降到 ~74%，且升星消耗它们时符文会自动卸下回背包
  const fodderRng = mulberry32(20261216);
  for (const fodder of [fodder1, fodder2]) {
    for (let slot = 1; slot <= 6; slot++) {
      const r = starterRune('blade', slot, 4, 2, fodderRng, `r_starter_${fodder.speciesId}_${slot}`);
      r.equippedBy = fodder.id;
      fodder.runes[slot] = r.id;
      starterRunes.push(r);
    }
  }

  return {
    version: CURRENT_SAVE_VERSION,
    onboarded: false,
    tutorialSkipped: false,
    tutorialDone: false,
    player: { name: '星契师', level: 1, exp: 0 },
    resources: { stamina: 80, gems: 1500, scrolls: 30, gold: 30000, runeDust: 30, contractStones: 2 },
    items: { potionSmall: 10, potionMedium: 3, potionLarge: 0 },
    monsters: [carry, healer, fodder1, fodder2],
    team: [carry.id, healer.id, fodder1.id, fodder2.id],
    runes: [...starterRunes, ...extraRunes],
    discovered: ['chiyan', 'lushui', 'huomiao', 'shuidi'],
    summonPity: 0,
    stats: { ...emptyStats(), maxStar: 4 },
    missionsClaimed: [],
    achievementsClaimed: [],
    collectionClaimed: [],
    runePresets: {},
    teamPresets: [],
    stageStars: {},
    clearedStages: [],
    clearedDungeonFloors: [],
    tower: { bestFloor: 0, weekKey: weekKeyStr(now), weekCleared: 0 },
    checkin: { lastDate: '', totalDays: 0, claimed: [] },
    weekly: { weekKey: weekKeyStr(now), bestScore: 0, claimedTiers: [] },
    settings: { sfx: true, music: true, autoBattle: false, speed: 2, autoStrategy: 'default', powerSave: false },
    staminaTs: now,
    daily: emptyDaily(todayStr(now)),
    lastSeen: now,
  };
}

function cloneData(s: GameData): GameData {
  return {
    version: s.version,
    onboarded: s.onboarded,
    tutorialSkipped: s.tutorialSkipped,
    tutorialDone: s.tutorialDone,
    player: { ...s.player },
    resources: { ...s.resources },
    items: { ...s.items },
    monsters: s.monsters.map((m) => ({ ...m, runes: { ...m.runes } })),
    team: [...s.team],
    runes: s.runes.map((r) => ({
      ...r,
      main: { ...r.main },
      subs: r.subs.map((x) => ({ ...x })),
    })),
    discovered: [...s.discovered],
    summonPity: s.summonPity,
    stats: {
      ...s.stats,
      stageClears: { ...s.stats.stageClears },
      dungeonClears: { ...s.stats.dungeonClears },
      towerClears: { ...s.stats.towerClears },
    },
    missionsClaimed: [...s.missionsClaimed],
    achievementsClaimed: [...s.achievementsClaimed],
    collectionClaimed: [...s.collectionClaimed],
    runePresets: clonePresets(s.runePresets),
    teamPresets: (s.teamPresets ?? []).map((p) => ({ ...p, team: [...p.team] })),
    stageStars: { ...s.stageStars },
    clearedStages: [...s.clearedStages],
    clearedDungeonFloors: [...s.clearedDungeonFloors],
    tower: { ...s.tower },
    checkin: { ...s.checkin, claimed: [...s.checkin.claimed] },
    weekly: { ...s.weekly, claimedTiers: [...s.weekly.claimedTiers] },
    settings: { ...s.settings },
    staminaTs: s.staminaTs,
    daily: { ...s.daily, counters: { ...s.daily.counters }, claimed: [...s.daily.claimed] },
    lastSeen: s.lastSeen,
  };
}

function pickData(s: GameData): GameData {
  return {
    version: s.version,
    onboarded: s.onboarded,
    tutorialSkipped: s.tutorialSkipped,
    tutorialDone: s.tutorialDone,
    player: s.player,
    resources: s.resources,
    items: s.items,
    monsters: s.monsters,
    team: s.team,
    runes: s.runes,
    discovered: s.discovered,
    summonPity: s.summonPity,
    stats: s.stats,
    missionsClaimed: s.missionsClaimed,
    achievementsClaimed: s.achievementsClaimed,
    collectionClaimed: s.collectionClaimed,
    runePresets: s.runePresets,
    teamPresets: s.teamPresets,
    stageStars: s.stageStars,
    clearedStages: s.clearedStages,
    clearedDungeonFloors: s.clearedDungeonFloors,
    tower: s.tower,
    checkin: s.checkin,
    weekly: s.weekly,
    settings: s.settings,
    staminaTs: s.staminaTs,
    daily: s.daily,
    lastSeen: s.lastSeen,
  };
}

export interface GameStore extends GameData {
  completeOnboarding: (name: string) => void;
  /** 跳过 7 步新手引导卡 */
  skipTutorial: () => void;
  /** 标记 7 步新手引导已完成 */
  completeTutorial: () => void;
  tickStamina: (now?: number) => void;
  spendStamina: (amount: number) => boolean;
  summon: (count: 1 | 10) => GachaResult[] | null;
  toggleLock: (monsterId: string) => void;
  usePotion: (monsterId: string, size: 'small' | 'medium' | 'large') => { levelsGained: number; from: number; to: number } | null;
  setTeam: (ids: string[]) => void;
  autoTeamFodder: () => void;
  recommendTeam: () => void;
  starUp: (monsterId: string, materialIds: string[]) => number | null;
  /** 技能升级：消耗金币，等级受星级上限约束（2★=1 ~ 6★=5）；返回新等级与消耗，失败返回 null */
  upgradeSkill: (monsterId: string, skillId: string) => { level: number; cost: number } | null;
  /** 星契契约：签订 / 切换分支（已签时切换 5 折；4★ 起可签订） */
  signContract: (monsterId: string, branchId: string) => ContractOutcome;
  /** 重置契约：清空分支并退还 30% 金币（契约石不退） */
  resetContract: (monsterId: string) => { ok: boolean; refund?: number };
  /** 觉醒：6★ + Lv.30 + 已签契约，消耗金币 / 符文粉尘 / 契约石；不可逆（再次调用返回 reason='awakened'） */
  awaken: (monsterId: string) => AwakenOutcome;
  equipRune: (runeId: string, monsterId: string) => boolean;
  unequipRune: (runeId: string) => void;
  quickEquip: (monsterId: string) => number;
  upgradeRune: (runeId: string, mode: 'one' | 'max') => RuneUpgradeOutcome | null;
  sellRune: (runeId: string) => number;
  cleanupRunes: () => { count: number; gold: number };
  /** 符文定向重铸：只重掷指定下标的副属性；金币或粉尘不足 / 已满 5 次返回 null */
  reforgeRune: (runeId: string, subIndex: number) => ReforgeResult | null;
  /** 切换符文锁定（锁定的符文不可出售 / 分解 / 批量清理）；返回切换后的锁定状态 */
  toggleRuneLock: (runeId: string) => boolean;
  /** 分解单枚符文获得粉尘（已装备或已锁定不可分解） */
  dismantleRune: (runeId: string) => { dust: number } | null;
  /** 批量分解未装备、未锁定的 1~3★ 符文 */
  dismantleLowRunes: () => { count: number; dust: number };
  /** 7 日累计签到：同日不可重复，断签不清零；已领完 7 天返回 null */
  claimCheckin: () => CheckinOutcome | null;
  /** 塔顶周常计分关结算：按本次得分更新最高分并自动发放新达成档位的奖励（周重置） */
  resolveWeeklyScore: (score: number) => WeeklyScoreOutcome;
  claimMission: (missionId: string) => Partial<RewardSummary> | null;
  claimDailyMission: (missionId: string) => Partial<RewardSummary> | null;
  claimAchievement: (achievementId: string) => Partial<RewardSummary> | null;
  claimCollectionReward: (milestoneId: string) => Partial<RewardSummary> | null;
  saveRunePreset: (monsterId: string, slot: PresetSlot) => boolean;
  /** 把方案符文穿到灵兽身上（会从其他灵兽处取下同符文并卸下当前装备）；返回成功装备的件数 */
  applyRunePreset: (monsterId: string, slot: PresetSlot) => number;
  deleteRunePreset: (monsterId: string, slot: PresetSlot) => boolean;
  /** 预设编队：保存当前队伍为方案（名称为空时自动命名「方案 N」；已满 5 个返回 null） */
  saveTeamPreset: (name?: string) => TeamPreset | null;
  /** 应用方案：自动忽略已不在背包中的灵兽；返回实际上阵数量（0 表示方案已失效） */
  applyTeamPreset: (presetId: string) => { applied: number; missing: number } | null;
  renameTeamPreset: (presetId: string, name: string) => boolean;
  deleteTeamPreset: (presetId: string) => boolean;
  buyStamina: () => boolean;
  buyScroll: () => boolean;
  buyGold: () => boolean;
  updateSettings: (partial: Partial<Settings>) => void;
  resolveBattleRewards: (info: {
    mode: BattleMode;
    id: string;
    survivors: number;
    teamIds: string[];
  }) => RewardSummary | null;
  sweep: (mode: BattleMode, id: string, runs: number) => SweepOutcome;
  /** 资源本扫荡：每日限次、每次固定体力；只产金币 / 灵露 / 经验 */
  sweepResource: (runs: number) => SweepOutcome;
  /** 契约本扫荡：每日限次、每次固定体力；产出契约石与少量金币 / 灵露 */
  sweepContract: (runs: number) => SweepOutcome;
  resetSave: () => void;
  /** 导出存档为 JSON 文本（starbond-save 格式） */
  exportSaveData: () => string;
  /** 从导出的 JSON 文本导入存档：先备份当前档，高版本拒绝且不覆盖 */
  importSaveData: (text: string) => { ok: true } | { ok: false; error: 'parse' | 'version' | 'invalid' };
}

/** 把一次胜利的奖励应用到数据草稿（供单场结算与连续扫荡共用） */
function applyWinToDraft(
  draft: GameData,
  mode: BattleMode,
  id: string,
  survivors: number,
  teamIds: string[],
  rng: () => number,
  now: number,
  opts: { noLevelStamina?: boolean } = {}
): RewardSummary {
  let rolled: RolledRewards;
  let stars = 0;
  const validTeamIds = teamIds.filter((tid) => draft.monsters.some((m) => m.id === tid));
  const totalAllies = Math.max(1, validTeamIds.length);

  if (mode === 'story') {
    const stage = getStage(id);
    const firstClear = !draft.clearedStages.includes(id);
    rolled = rollStageRewards(stage, firstClear, rng, now);
    stars = calcStars(survivors, totalAllies);
    if (firstClear) draft.clearedStages.push(id);
    draft.stageStars[id] = Math.max(draft.stageStars[id] ?? 0, stars);
    draft.stats.stageClears[id] = (draft.stats.stageClears[id] ?? 0) + 1;
  } else if (mode === 'dungeon') {
    const floor = DUNGEON_MAP[Number(id)];
    if (!floor) throw new Error(`Unknown dungeon floor ${id}`);
    const firstClear = !draft.clearedDungeonFloors.includes(floor.floor);
    rolled = rollDungeonRewards(floor, firstClear, rng, now);
    stars = calcStars(survivors, totalAllies);
    if (firstClear) {
      draft.clearedDungeonFloors.push(floor.floor);
      draft.clearedDungeonFloors.sort((a, b) => a - b);
    }
    draft.stats.dungeonClears[String(floor.floor)] = (draft.stats.dungeonClears[String(floor.floor)] ?? 0) + 1;
  } else if (mode === 'tower') {
    const floorNum = Number(id);
    if (!Number.isInteger(floorNum) || floorNum < 1 || floorNum > TOWER_MAX_FLOOR) {
      throw new Error(`Unknown tower floor ${id}`);
    }
    const prevWeekCleared = draft.tower.weekCleared;
    const newlyCleared = floorNum > prevWeekCleared;
    // 周奖励：本周首次通过时补发 weekCleared+1 ~ 当前层（允许跨周后直接挑战已解锁高层）
    let gold = 0;
    let runeDust = 0;
    let potionSmall = 0;
    let potionMedium = 0;
    let potionLarge = 0;
    let playerExp = 0;
    let unitExp = 0;
    if (newlyCleared) {
      const from = Math.max(1, prevWeekCleared + 1);
      const to = Math.min(TOWER_MAX_FLOOR, floorNum);
      for (let f = from; f <= to; f++) {
        const rw = towerFloorReward(f);
        gold += rw.gold;
        runeDust += rw.runeDust;
        potionSmall += rw.potionSmall;
        potionMedium += rw.potionMedium;
        potionLarge += rw.potionLarge;
        playerExp += rw.playerExp;
        unitExp += rw.unitExp;
      }
    }
    rolled = {
      firstClear: newlyCleared,
      gold,
      gems: 0,
      scrolls: 0,
      playerExp,
      unitExp,
      potionSmall,
      potionMedium,
      potionLarge,
      runeDust,
      contractStones: 0,
      fodderSpecies: [],
      fodderStar: 2,
      runes: [],
    };
    stars = calcStars(survivors, totalAllies);
    draft.tower = {
      bestFloor: Math.max(draft.tower.bestFloor, floorNum),
      weekKey: draft.tower.weekKey,
      weekCleared: Math.max(prevWeekCleared, floorNum),
    };
    draft.stats.towerClears[String(floorNum)] = (draft.stats.towerClears[String(floorNum)] ?? 0) + 1;
  } else {
    throw new Error(`Mode ${mode} is settled by resolveWeeklyScore`);
  }

  // 星契羁绊（图鉴收集加成）：只加成非战斗收益（金币 / 灵兽经验 / 符文粉尘），按战斗前的图鉴数计算
  const bond = collectionBonus(draft.discovered.length);
  rolled.gold = withBonus(rolled.gold, bond.goldPct);
  rolled.unitExp = withBonus(rolled.unitExp, bond.unitExpPct);
  rolled.runeDust = withBonus(rolled.runeDust, bond.dustPct);

  draft.resources.gold += rolled.gold;
  draft.resources.gems += rolled.gems;
  draft.resources.scrolls += rolled.scrolls;
  draft.resources.runeDust += rolled.runeDust;
  draft.resources.contractStones += rolled.contractStones;
  draft.items.potionSmall += rolled.potionSmall;
  draft.items.potionMedium += rolled.potionMedium;
  draft.items.potionLarge += rolled.potionLarge;

  const fodders: { speciesId: string; monsterId: string; star?: number }[] = [];
  const fodderStar = rolled.fodderStar ?? 2;
  rolled.fodderSpecies.forEach((sp, i) => {
    const m: Monster = {
      id: uid('m'),
      speciesId: sp,
      star: fodderStar,
      level: 1,
      exp: 0,
      runes: {},
      locked: false,
      createdAt: now + i,
    };
    draft.monsters.push(m);
    if (!draft.discovered.includes(sp)) draft.discovered.push(sp);
    fodders.push({ speciesId: sp, monsterId: m.id, star: fodderStar });
  });

  draft.runes.push(...rolled.runes);

  // 上阵灵兽（含狗粮）获得经验
  const expRes = grantTeamExp(draft.monsters, validTeamIds, rolled.unitExp);
  draft.monsters = expRes.monsters;

  const pExp = addPlayerExp(draft.player.level, draft.player.exp, rolled.playerExp);
  draft.player = { ...draft.player, level: pExp.level, exp: pExp.exp };
  // 扫荡（opts.noLevelStamina）不发放升级体力，避免升级回体覆盖扫荡消耗
  if (pExp.levelsGained > 0 && !opts.noLevelStamina) {
    draft.resources.stamina = Math.min(maxStamina(pExp.level), draft.resources.stamina + pExp.staminaGain);
    draft.staminaTs = now;
  }
  draft.stats.battlesWon += 1;
  const daily = freshDaily(draft.daily, now);
  draft.daily = {
    ...daily,
    counters: {
      ...daily.counters,
      battlesWon: daily.counters.battlesWon + 1,
      dungeonClears: daily.counters.dungeonClears + (mode === 'dungeon' ? 1 : 0),
    },
  };
  draft.lastSeen = now;

  return summarizeRewards(rolled, expRes.levelUps, pExp.levelsGained, stars, fodders);
}

/** 资源本 / 契约本单次胜利结算：只发金币 / 灵露 / 经验（契约本另发契约石），累计每日次数（不产符文与灵兽） */
function applyResourceWinToDraft(
  draft: GameData,
  rolled: RolledRewards,
  survivors: number,
  teamIds: string[],
  now: number,
  opts: { noLevelStamina?: boolean; counter?: 'resourceRuns' | 'stoneRuns' } = {}
): RewardSummary {
  const validTeamIds = teamIds.filter((tid) => draft.monsters.some((m) => m.id === tid));
  const totalAllies = Math.max(1, validTeamIds.length);
  const stars = calcStars(survivors, totalAllies);

  // 星契羁绊：资源本同样享受金币 / 灵兽经验加成（不产粉尘）
  const bond = collectionBonus(draft.discovered.length);
  rolled.gold = withBonus(rolled.gold, bond.goldPct);
  rolled.unitExp = withBonus(rolled.unitExp, bond.unitExpPct);

  draft.resources.gold += rolled.gold;
  draft.resources.contractStones += rolled.contractStones;
  draft.items.potionSmall += rolled.potionSmall;
  draft.items.potionMedium += rolled.potionMedium;
  draft.items.potionLarge += rolled.potionLarge;

  const expRes = grantTeamExp(draft.monsters, validTeamIds, rolled.unitExp);
  draft.monsters = expRes.monsters;

  const pExp = addPlayerExp(draft.player.level, draft.player.exp, rolled.playerExp);
  draft.player = { ...draft.player, level: pExp.level, exp: pExp.exp };
  if (pExp.levelsGained > 0 && !opts.noLevelStamina) {
    draft.resources.stamina = Math.min(maxStamina(pExp.level), draft.resources.stamina + pExp.staminaGain);
    draft.staminaTs = now;
  }

  draft.stats.battlesWon += 1;
  const daily = freshDaily(draft.daily, now);
  const counter = opts.counter ?? 'resourceRuns';
  draft.daily = {
    ...daily,
    counters: {
      ...daily.counters,
      battlesWon: daily.counters.battlesWon + 1,
      [counter]: daily.counters[counter] + 1,
    },
  };
  draft.lastSeen = now;
  return summarizeRewards(rolled, expRes.levelUps, pExp.levelsGained, stars, []);
}

/**
 * 把持久化数据与当前初始档合并：只做默认值补齐与不变量修复；
 * 跨版本结构转换在 save/migrations.ts 的迁移链里完成。
 */
export function mergePersisted(persisted: unknown, current: GameData): GameData {
  const p = (persisted && typeof persisted === 'object' ? persisted : {}) as Partial<GameData>;
  const arr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
  const obj = <T extends object>(v: unknown, fallback: T): T =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : fallback;
  const resourcesIn = obj(p.resources, {} as Partial<Resources>);
  const runeDustIn =
    typeof resourcesIn.runeDust === 'number' && Number.isFinite(resourcesIn.runeDust) ? resourcesIn.runeDust : 0;
  // 契约石为后续新增字段：旧档缺省补 0（不升存档版本）
  const contractStonesIn =
    typeof resourcesIn.contractStones === 'number' && Number.isFinite(resourcesIn.contractStones)
      ? Math.max(0, Math.floor(resourcesIn.contractStones))
      : 0;
  const towerIn = obj(p.tower, {} as Partial<TowerState>);
  const tower = freshTower(
    {
      bestFloor:
        typeof towerIn.bestFloor === 'number' && Number.isFinite(towerIn.bestFloor)
          ? Math.max(0, Math.min(TOWER_MAX_FLOOR, Math.floor(towerIn.bestFloor)))
          : 0,
      weekKey: typeof towerIn.weekKey === 'string' ? towerIn.weekKey : '',
      weekCleared:
        typeof towerIn.weekCleared === 'number' && Number.isFinite(towerIn.weekCleared)
          ? Math.max(0, Math.min(TOWER_MAX_FLOOR, Math.floor(towerIn.weekCleared)))
          : 0,
    },
    clockNow()
  );
  const checkinIn = obj(p.checkin, {} as Partial<CheckinState>);
  const checkin: CheckinState = {
    lastDate: typeof checkinIn.lastDate === 'string' ? checkinIn.lastDate : '',
    totalDays:
      typeof checkinIn.totalDays === 'number' && Number.isFinite(checkinIn.totalDays)
        ? Math.max(0, Math.min(CHECKIN_REWARDS.length, Math.floor(checkinIn.totalDays)))
        : 0,
    claimed: arr<number>(checkinIn.claimed, []).filter((n): n is number => typeof n === 'number'),
  };
  const weeklyIn = obj(p.weekly, {} as Partial<WeeklyState>);
  const weekly = freshWeekly(
    {
      weekKey: typeof weeklyIn.weekKey === 'string' ? weeklyIn.weekKey : '',
      bestScore:
        typeof weeklyIn.bestScore === 'number' && Number.isFinite(weeklyIn.bestScore)
          ? Math.max(0, Math.floor(weeklyIn.bestScore))
          : 0,
      claimedTiers: arr<number>(weeklyIn.claimedTiers, []).filter((n): n is number => typeof n === 'number'),
    },
    clockNow()
  );
  const merged: GameData = {
    version: typeof p.version === 'number' ? p.version : current.version,
    onboarded: typeof p.onboarded === 'boolean' ? p.onboarded : current.onboarded,
    // 旧档（无 tutorialSkipped 字段）若已有进度则默认跳过引导，避免打扰老玩家
    tutorialSkipped:
      typeof p.tutorialSkipped === 'boolean'
        ? p.tutorialSkipped
        : arr(p.clearedStages, []).length > 0 ||
          (typeof p.stats?.battlesWon === 'number' && p.stats.battlesWon > 0),
    tutorialDone: typeof p.tutorialDone === 'boolean' ? p.tutorialDone : (current.tutorialDone ?? false),
    player: { ...current.player, ...obj(p.player, {}) },
    resources: { ...current.resources, ...resourcesIn, runeDust: runeDustIn, contractStones: contractStonesIn },
    items: { ...current.items, ...obj(p.items, {}) },
    monsters: arr(p.monsters, current.monsters),
    team: arr(p.team, current.team).filter((id): id is string => typeof id === 'string'),
    runes: arr(p.runes, current.runes).map((r) =>
      r ? { ...r, reforgeCount: runeReforgeCount(r), locked: runeIsLocked(r) } : r
    ),
    discovered: arr(p.discovered, current.discovered),
    summonPity: typeof p.summonPity === 'number' ? p.summonPity : current.summonPity,
    stats: {
      ...emptyStats(),
      ...obj(p.stats, {}),
      stageClears: { ...(p.stats?.stageClears ?? {}) },
      dungeonClears: { ...(p.stats?.dungeonClears ?? {}) },
      towerClears: { ...(p.stats?.towerClears ?? {}) },
    },
    missionsClaimed: arr(p.missionsClaimed, current.missionsClaimed),
    achievementsClaimed: arr(p.achievementsClaimed, current.achievementsClaimed),
    collectionClaimed: arr(p.collectionClaimed, current.collectionClaimed),
    runePresets: obj(p.runePresets, current.runePresets),
    teamPresets: sanitizeTeamPresets(p.teamPresets, current.teamPresets ?? []),
    stageStars: obj(p.stageStars, current.stageStars),
    clearedStages: arr(p.clearedStages, current.clearedStages),
    clearedDungeonFloors: arr(p.clearedDungeonFloors, current.clearedDungeonFloors),
    tower,
    checkin,
    weekly,
    settings: {
      ...current.settings,
      ...obj(p.settings, {} as Partial<Settings>),
      // 省电模式为后续新增的可选字段：旧档缺失或类型非法时回退默认值，不升存档版本
      powerSave:
        typeof (p.settings as Partial<Settings> | undefined)?.powerSave === 'boolean'
          ? Boolean((p.settings as Partial<Settings>).powerSave)
          : current.settings.powerSave,
    },
    staminaTs: typeof p.staminaTs === 'number' ? p.staminaTs : current.staminaTs,
    daily: {
      ...current.daily,
      ...obj(p.daily, {}),
      counters: { ...current.daily.counters, ...(p.daily?.counters ?? {}) },
      claimed: arr(p.daily?.claimed, current.daily.claimed),
    },
    lastSeen: typeof p.lastSeen === 'number' ? p.lastSeen : current.lastSeen,
  };
  // 不变量修复：队伍只能引用已存在的灵兽且最多 4 人；符文主人不存在时卸下
  const monsterIds = new Set(merged.monsters.filter((m) => m && typeof m.id === 'string').map((m) => m.id));
  merged.team = merged.team.filter((id) => monsterIds.has(id)).slice(0, 4);
  merged.runes = merged.runes.map((r) =>
    r && r.equippedBy && !monsterIds.has(r.equippedBy) ? { ...r, equippedBy: null } : r
  );
  return merged;
}

function runResourceSweep(
  get: () => GameStore,
  set: (partial: Partial<GameStore>) => void,
  def: ResourceStageDef,
  counter: 'resourceRuns' | 'stoneRuns',
  runs: number
): SweepOutcome {
  get().tickStamina();
  const s = get();
  if (!s.clearedStages.includes(def.unlockStage)) {
    return { summary: null, wins: 0, attempts: 0, reason: 'locked' };
  }
  if (s.team.length === 0) return { summary: null, wins: 0, attempts: 0, reason: 'team' };
  const draft = cloneData(s);
  const now = clockNow();
  const rng = mulberry32((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
  let wins = 0;
  let attempts = 0;
  let reason: SweepOutcome['reason'] = '';
  let total: RewardSummary | null = null;
  const want = Math.max(0, Math.floor(runs));

  for (let i = 0; i < want; i++) {
    if (freshDaily(draft.daily, now).counters[counter] >= def.dailyLimit) {
      reason = 'limit';
      break;
    }
    if (draft.resources.stamina < def.cost) {
      reason = 'stamina';
      break;
    }
    const cap = maxStamina(draft.player.level);
    const wasFull = draft.resources.stamina >= cap;
    draft.resources.stamina -= def.cost;
    if (wasFull) draft.staminaTs = now;
    attempts++;

    const teamMonsters = draft.team
      .map((tid) => draft.monsters.find((m) => m.id === tid))
      .filter((m): m is Monster => !!m);
    if (teamMonsters.length === 0) {
      reason = 'team';
      break;
    }
    const allies = buildAllyUnits(teamMonsters, draft.runes);
    const waves = buildEnemyWaves(def.waves);
    const sim = simulateBattle({ allies, waves, seed: Math.floor(rng() * 0x7fffffff) });
    if (!sim.victory) {
      reason = 'defeat';
      break;
    }
    const rolled = rollResourceRewards(def, rng);
    const sum = applyResourceWinToDraft(draft, rolled, sim.survivors, draft.team, now, {
      noLevelStamina: true,
      counter,
    });
    total = total ? mergeRewardSummaries(total, sum) : sum;
    wins++;
  }

  if (attempts > 0) {
    draft.lastSeen = now;
    set({ ...draft });
  }
  if (total) total.runs = wins;
  return { summary: total, wins, attempts, reason };
}

export const useGame = create<GameStore>()(
  persist(
    (set, get) => ({
      ...createInitialState(),

      completeOnboarding: (name) => {
        get().tickStamina();
        const clean = name.trim().slice(0, 12) || '星契师';
        set({ onboarded: true, player: { ...get().player, name: clean } });
        track('onboard');
      },

      skipTutorial: () => {
        set({ tutorialSkipped: true });
      },

      completeTutorial: () => {
        set({ tutorialDone: true });
      },

      tickStamina: (now = clockNow()) => {
        const s = get();
        const { stamina, ts } = computeStaminaRegen(
          s.resources.stamina,
          s.player.level,
          s.staminaTs,
          now,
          STAMINA_REGEN_MS
        );
        const today = todayStr(now);
        const dailyChanged = s.daily.date !== today;
        const daily = dailyChanged ? emptyDaily(today) : s.daily;
        const tower = freshTower(s.tower, now);
        const weekly = freshWeekly(s.weekly, now);
        const weekChanged = tower !== s.tower || weekly !== s.weekly;
        if (stamina !== s.resources.stamina || ts !== s.staminaTs || dailyChanged || weekChanged) {
          set({
            resources: { ...s.resources, stamina },
            staminaTs: ts,
            daily,
            tower,
            weekly,
            lastSeen: now,
          });
        }
      },

      spendStamina: (amount) => {
        get().tickStamina();
        const s = get();
        if (s.resources.stamina < amount) return false;
        const wasFull = s.resources.stamina >= maxStamina(s.player.level);
        const now = clockNow();
        set({
          resources: { ...s.resources, stamina: s.resources.stamina - amount },
          staminaTs: wasFull ? now : s.staminaTs,
          lastSeen: now,
        });
        return true;
      },

      summon: (count) => {
        get().tickStamina();
        const s = get();
        const scrollCost = count === 1 ? SHOP_PRICES.scroll.amount : 10;
        const gemCost = count === 1 ? 100 : 1000;
        let useScrolls = s.resources.scrolls >= scrollCost;
        if (!useScrolls && s.resources.gems < gemCost) return null;
        const now = clockNow();
        const rng = mulberry32((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        // NEW 判定同时参考图鉴已发现与当前已拥有灵兽，避免重复单位被标 NEW
        const ownedForNew = new Set<string>([...s.discovered, ...s.monsters.map((m) => m.speciesId)]);
        const out = performGacha(count, s.summonPity, ownedForNew, rng, now, undefined, {
          firstTenPull: s.stats.tenPulls === 0,
        });
        const resources: Resources = useScrolls
          ? { ...s.resources, scrolls: s.resources.scrolls - scrollCost }
          : { ...s.resources, gems: s.resources.gems - gemCost };
        const discovered = [...s.discovered];
        for (const r of out.results) {
          if (!discovered.includes(r.speciesId)) discovered.push(r.speciesId);
        }
        const stats: GameStats = {
          ...s.stats,
          totalSummons: s.stats.totalSummons + count,
          tenPulls: s.stats.tenPulls + (count === 10 ? 1 : 0),
        };
        const dailyBase = freshDaily(s.daily, now);
        const daily: DailyState = {
          ...dailyBase,
          counters: { ...dailyBase.counters, summons: dailyBase.counters.summons + count },
        };
        set({
          resources,
          monsters: [...s.monsters, ...out.monsters],
          discovered,
          summonPity: out.pityAfter,
          stats,
          daily,
          lastSeen: now,
        });
        if (s.stats.totalSummons === 0) {
          const bestRarity = out.results.reduce((m, r) => Math.max(m, r.rarity), 0);
          track('summon_first', { count, bestRarity, pity: out.pityAfter });
        }
        return out.results;
      },

      toggleLock: (monsterId) => {
        set({
          monsters: get().monsters.map((m) => (m.id === monsterId ? { ...m, locked: !m.locked } : m)),
        });
      },

      usePotion: (monsterId, size) => {
        const s = get();
        const key = size === 'small' ? 'potionSmall' : size === 'medium' ? 'potionMedium' : 'potionLarge';
        const count = s.items[key];
        const monster = s.monsters.find((m) => m.id === monsterId);
        if (!monster || count <= 0) return null;
        if (monster.level >= maxLevelOf(monster.star)) return null;
        const res = addMonsterExp(monster, POTION_EXP[size]);
        if (res.levelsGained === 0 && res.wasted) return null;
        set({
          items: { ...s.items, [key]: count - 1 },
          monsters: s.monsters.map((m) => (m.id === monsterId ? res.monster : m)),
        });
        return { levelsGained: res.levelsGained, from: monster.level, to: res.monster.level };
      },

      setTeam: (ids) => {
        const s = get();
        const valid = ids.filter((id, i) => ids.indexOf(id) === i && s.monsters.some((m) => m.id === id)).slice(0, 4);
        const changed = valid.length !== s.team.length || valid.some((id, i) => s.team[i] !== id);
        set({
          team: valid,
          ...(changed ? { stats: { ...s.stats, teamEdits: (s.stats.teamEdits ?? 0) + 1 } } : {}),
        });
      },

      autoTeamFodder: () => {
        const s = get();
        const power = (m: Monster) => computeMonsterStats(m, getSpecies(m.speciesId), s.runes).power;
        const sorted = [...s.monsters].sort((a, b) => power(b) - power(a));
        if (sorted.length === 0) return;
        const leader = sorted[0];
        const fodders = s.monsters
          .filter((m) => m.id !== leader.id && !m.locked && SPECIES_MAP[m.speciesId]?.isFodder)
          .sort((a, b) => a.star - b.star || a.level - b.level || a.createdAt - b.createdAt);
        const team = [leader.id, ...fodders.slice(0, 3).map((m) => m.id)];
        if (team.length < 4) {
          const extras = sorted.filter((m) => !team.includes(m.id) && !m.locked && m.id !== leader.id);
          for (const m of extras) {
            if (team.length >= 4) break;
            team.push(m.id);
          }
        }
        set({ team });
      },

      recommendTeam: () => {
        const s = get();
        const sorted = [...s.monsters].sort(
          (a, b) =>
            computeMonsterStats(b, getSpecies(b.speciesId), s.runes).power -
            computeMonsterStats(a, getSpecies(a.speciesId), s.runes).power
        );
        set({ team: sorted.slice(0, 4).map((m) => m.id) });
      },

      starUp: (monsterId, materialIds) => {
        const s = get();
        const target = s.monsters.find((m) => m.id === monsterId);
        if (!target) return null;
        if (target.star >= MAX_STAR) return null;
        if (target.level < maxLevelOf(target.star)) return null;
        const need = STAR_UP_COST[target.star];
        if (!need || materialIds.length !== need) return null;
        const unique = Array.from(new Set(materialIds));
        if (unique.length !== need || unique.includes(monsterId)) return null;
        const mats: Monster[] = [];
        for (const id of unique) {
          const m = s.monsters.find((x) => x.id === id);
          if (!m || m.star !== target.star || m.locked || s.team.includes(m.id)) return null;
          mats.push(m);
        }
        const matSet = new Set(unique);
        const runes = s.runes.map((r) =>
          r.equippedBy && matSet.has(r.equippedBy) ? { ...r, equippedBy: null } : r
        );
        const newStar = target.star + 1;
        const monsters = s.monsters
          .filter((m) => !matSet.has(m.id))
          .map((m) => (m.id === monsterId ? { ...m, star: newStar, exp: 0 } : m));
        const runePresets = { ...s.runePresets };
        for (const id of unique) delete runePresets[id];
        set({
          monsters,
          runes,
          runePresets,
          stats: {
            ...s.stats,
            starUps: s.stats.starUps + 1,
            maxStar: Math.max(s.stats.maxStar, newStar),
          },
        });
        if (s.stats.starUps === 0) {
          trackOnce('starup_first', { star: newStar, elapsedMs: msSinceFirstSeen() });
        }
        return newStar;
      },

      upgradeSkill: (monsterId, skillId) => {
        const s = get();
        const monster = s.monsters.find((m) => m.id === monsterId);
        const skill = monster ? SPECIES_MAP[monster.speciesId]?.skills.find((k) => k.id === skillId) : undefined;
        if (!monster || !skill) return null;
        const cur = skillLevelOf(monster, skillId);
        const cost = skillUpgradeCost(monster.star, cur);
        if (cost === null || s.resources.gold < cost) return null;
        const level = cur + 1;
        set({
          resources: { ...s.resources, gold: s.resources.gold - cost },
          monsters: s.monsters.map((m) =>
            m.id === monsterId ? { ...m, skillLv: { ...(m.skillLv ?? {}), [skillId]: level } } : m
          ),
        });
        return { level, cost };
      },

      signContract: (monsterId, branchId) => {
        const s = get();
        const m = s.monsters.find((x) => x.id === monsterId);
        const br = CONTRACT_MAP[branchId];
        if (!m || !br || br.speciesId !== m.speciesId) return { ok: false, reason: 'invalid' };
        if (!canSignStar(m.star)) return { ok: false, reason: 'star' };
        if (m.contract === branchId) return { ok: false, reason: 'same' };
        const sp = getSpecies(m.speciesId);
        const switched = !!m.contract;
        const cost = contractSignCost(sp.baseStar, switched);
        if (s.resources.gold < cost.gold) return { ok: false, reason: 'gold' };
        if (s.resources.contractStones < cost.stones) return { ok: false, reason: 'stones' };
        set({
          monsters: s.monsters.map((x) => (x.id === monsterId ? { ...x, contract: branchId } : x)),
          resources: {
            ...s.resources,
            gold: s.resources.gold - cost.gold,
            contractStones: s.resources.contractStones - cost.stones,
          },
        });
        return { ok: true, cost, switched };
      },

      resetContract: (monsterId) => {
        const s = get();
        const m = s.monsters.find((x) => x.id === monsterId);
        if (!m || !m.contract) return { ok: false };
        const sp = getSpecies(m.speciesId);
        const refund = contractResetRefund(sp.baseStar);
        set({
          monsters: s.monsters.map((x) => (x.id === monsterId ? { ...x, contract: undefined } : x)),
          resources: { ...s.resources, gold: s.resources.gold + refund },
        });
        return { ok: true, refund };
      },

      awaken: (monsterId) => {
        const s = get();
        const m = s.monsters.find((x) => x.id === monsterId);
        if (!m) return { ok: false, reason: 'invalid' };
        if (m.awakened) return { ok: false, reason: 'awakened' };
        if (m.star < AWAKEN_REQ.star) return { ok: false, reason: 'star' };
        if (m.level < AWAKEN_REQ.level) return { ok: false, reason: 'level' };
        const reqs = awakenRequirements(m);
        if (reqs.some((r) => !r.ok)) return { ok: false, reason: 'contract' };
        if (s.resources.gold < AWAKEN_COST.gold) return { ok: false, reason: 'gold' };
        if (s.resources.runeDust < AWAKEN_COST.runeDust) return { ok: false, reason: 'dust' };
        if (s.resources.contractStones < AWAKEN_COST.stones) return { ok: false, reason: 'stones' };
        set({
          monsters: s.monsters.map((x) => (x.id === monsterId ? { ...x, awakened: true } : x)),
          resources: {
            ...s.resources,
            gold: s.resources.gold - AWAKEN_COST.gold,
            runeDust: s.resources.runeDust - AWAKEN_COST.runeDust,
            contractStones: s.resources.contractStones - AWAKEN_COST.stones,
          },
        });
        return { ok: true };
      },

      equipRune: (runeId, monsterId) => {
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        const monster = s.monsters.find((m) => m.id === monsterId);
        if (!rune || !monster) return false;
        const slot = rune.slot;
        const prevOwnerId = rune.equippedBy;
        const oldRuneId = monster.runes[slot];
        if (prevOwnerId === monsterId && oldRuneId === runeId) return true;

        const monsters = s.monsters.map((m) => {
          if (m.id === monsterId) {
            const nextRunes = { ...m.runes };
            nextRunes[slot] = runeId;
            return { ...m, runes: nextRunes };
          }
          if (prevOwnerId && m.id === prevOwnerId) {
            const nextRunes = { ...m.runes };
            for (const k of Object.keys(nextRunes)) {
              if (nextRunes[Number(k)] === runeId) delete nextRunes[Number(k)];
            }
            return { ...m, runes: nextRunes };
          }
          return m;
        });
        const runes = s.runes.map((r) => {
          if (r.id === runeId) return { ...r, equippedBy: monsterId };
          if (oldRuneId && r.id === oldRuneId) return { ...r, equippedBy: null };
          return r;
        });
        set({
          monsters,
          runes,
          stats: { ...s.stats, runeEquips: (s.stats.runeEquips ?? 0) + 1 },
        });
        trackOnce('rune_equip_first', { slot, grade: rune.grade });
        return true;
      },

      unequipRune: (runeId) => {
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        if (!rune || !rune.equippedBy) return;
        const ownerId = rune.equippedBy;
        const monsters = s.monsters.map((m) => {
          if (m.id !== ownerId) return m;
          const nextRunes = { ...m.runes };
          for (const k of Object.keys(nextRunes)) {
            if (nextRunes[Number(k)] === runeId) delete nextRunes[Number(k)];
          }
          return { ...m, runes: nextRunes };
        });
        const runes = s.runes.map((r) => (r.id === runeId ? { ...r, equippedBy: null } : r));
        set({ monsters, runes });
      },

      quickEquip: (monsterId) => {
        const s = get();
        const monster = s.monsters.find((m) => m.id === monsterId);
        if (!monster) return 0;
        const sp = getSpecies(monster.speciesId);
        const tempRunes = s.runes.map((r) => (r.equippedBy === monsterId ? { ...r, equippedBy: null } : r));
        const tempMonster: Monster = { ...monster, runes: {} };
        const chosen = chooseBestRunes(tempMonster, tempRunes, sp.role);
        const chosenIds = new Set(Object.values(chosen));
        const runes = tempRunes.map((r) => (chosenIds.has(r.id) ? { ...r, equippedBy: monsterId } : r));
        const monsters = s.monsters.map((m) => (m.id === monsterId ? { ...m, runes: chosen } : m));
        const equipped = Object.keys(chosen).length;
        set({
          runes,
          monsters,
          ...(equipped > 0
            ? { stats: { ...s.stats, runeEquips: (s.stats.runeEquips ?? 0) + 1 } }
            : {}),
        });
        return equipped;
      },

      upgradeRune: (runeId, mode) => {
        get().tickStamina();
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        if (!rune || rune.level >= 15) return null;
        const now = clockNow();
        const rng = mulberry32((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        const dailyBase = freshDaily(s.daily, now);
        if (mode === 'one') {
          const res = upgradeRuneOnce(rune, rng);
          if (!res) return null;
          if (s.resources.gold < res.cost) return null;
          set({
            resources: { ...s.resources, gold: s.resources.gold - res.cost },
            runes: s.runes.map((r) => (r.id === runeId ? res.rune : r)),
            stats: { ...s.stats, runeUpgrades: s.stats.runeUpgrades + 1 },
            daily: {
              ...dailyBase,
              counters: { ...dailyBase.counters, runeUpgrades: dailyBase.counters.runeUpgrades + 1 },
            },
          });
          return {
            levelsGained: 1,
            spent: res.cost,
            rolls: res.rolls,
            levels: res.levels,
            newLevel: res.rune.level,
          };
        }
        const res = upgradeRuneMax(rune, s.resources.gold, rng);
        if (res.levelsGained === 0) return null;
        set({
          resources: { ...s.resources, gold: s.resources.gold - res.spent },
          runes: s.runes.map((r) => (r.id === runeId ? res.rune : r)),
          stats: { ...s.stats, runeUpgrades: s.stats.runeUpgrades + res.levelsGained },
          daily: {
            ...dailyBase,
            counters: {
              ...dailyBase.counters,
              runeUpgrades: dailyBase.counters.runeUpgrades + res.levelsGained,
            },
          },
        });
        return {
          levelsGained: res.levelsGained,
          spent: res.spent,
          rolls: res.rolls,
          levels: res.levels,
          newLevel: res.rune.level,
        };
      },

      sellRune: (runeId) => {
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        if (!rune || rune.equippedBy || runeIsLocked(rune)) return 0;
        const gold = runeSellValue(rune);
        set({
          runes: s.runes.filter((r) => r.id !== runeId),
          resources: { ...s.resources, gold: s.resources.gold + gold },
        });
        return gold;
      },

      cleanupRunes: () => {
        const s = get();
        const junk = s.runes.filter((r) => !r.equippedBy && !runeIsLocked(r) && r.grade <= 2);
        if (junk.length === 0) return { count: 0, gold: 0 };
        const gold = junk.reduce((sum, r) => sum + runeSellValue(r), 0);
        const junkIds = new Set(junk.map((r) => r.id));
        set({
          runes: s.runes.filter((r) => !junkIds.has(r.id)),
          resources: { ...s.resources, gold: s.resources.gold + gold },
        });
        return { count: junk.length, gold };
      },

      reforgeRune: (runeId, subIndex) => {
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        if (!rune) return null;
        const cost = reforgeCost(rune);
        if (!cost) return null;
        if (s.resources.gold < cost.gold || s.resources.runeDust < cost.dust) return null;
        const now = clockNow();
        const rng = mulberry32((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        const res = reforgeRuneSub(rune, subIndex, rng);
        if (!res) return null;
        set({
          resources: {
            ...s.resources,
            gold: s.resources.gold - cost.gold,
            runeDust: s.resources.runeDust - cost.dust,
          },
          runes: s.runes.map((r) => (r.id === runeId ? res.rune : r)),
          lastSeen: now,
        });
        return res;
      },

      toggleRuneLock: (runeId) => {
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        if (!rune) return false;
        const next = !runeIsLocked(rune);
        set({ runes: s.runes.map((r) => (r.id === runeId ? { ...r, locked: next } : r)) });
        return next;
      },

      dismantleRune: (runeId) => {
        const s = get();
        const rune = s.runes.find((r) => r.id === runeId);
        if (!rune || rune.equippedBy || runeIsLocked(rune)) return null;
        const dust = runeDismantleDust(rune);
        set({
          runes: s.runes.filter((r) => r.id !== runeId),
          resources: { ...s.resources, runeDust: s.resources.runeDust + dust },
        });
        return { dust };
      },

      dismantleLowRunes: () => {
        const s = get();
        const junk = s.runes.filter((r) => !r.equippedBy && !runeIsLocked(r) && r.grade <= 3);
        if (junk.length === 0) return { count: 0, dust: 0 };
        const dust = junk.reduce((sum, r) => sum + runeDismantleDust(r), 0);
        const junkIds = new Set(junk.map((r) => r.id));
        set({
          runes: s.runes.filter((r) => !junkIds.has(r.id)),
          resources: { ...s.resources, runeDust: s.resources.runeDust + dust },
        });
        return { count: junk.length, dust };
      },

      claimCheckin: () => {
        get().tickStamina();
        const s = get();
        const now = clockNow();
        const today = todayStr(now);
        if (s.checkin.lastDate >= today) return null;
        if (s.checkin.totalDays >= CHECKIN_REWARDS.length) return null;
        const day = Math.min(CHECKIN_REWARDS.length, s.checkin.totalDays + 1);
        const def = CHECKIN_REWARDS[day - 1];
        if (!def || s.checkin.claimed.includes(day)) return null;
        const totalDays = day;
        set({
          checkin: {
            lastDate: today,
            totalDays,
            claimed: [...s.checkin.claimed, day],
          },
          ...applyCheckinReward(s, def.reward),
          lastSeen: now,
        });
        return { day, reward: def, totalDays };
      },

      resolveWeeklyScore: (rawScore) => {
        get().tickStamina();
        const s = get();
        const now = clockNow();
        const weekly = freshWeekly(s.weekly, now);
        const score = Math.max(0, Math.round(Number.isFinite(rawScore) ? rawScore : 0));
        const bestScore = Math.max(weekly.bestScore, score);
        const claimedTiers = [...weekly.claimedTiers];
        const newTiers: number[] = [];
        const reward: RewardPatch = {};
        WEEKLY_SCORE_TIERS.forEach((tier, i) => {
          if (bestScore >= tier.score && !claimedTiers.includes(i)) {
            newTiers.push(i);
            claimedTiers.push(i);
            reward.gold = (reward.gold ?? 0) + (tier.reward.gold ?? 0);
            reward.runeDust = (reward.runeDust ?? 0) + (tier.reward.runeDust ?? 0);
            reward.potionSmall = (reward.potionSmall ?? 0) + (tier.reward.potionSmall ?? 0);
            reward.potionMedium = (reward.potionMedium ?? 0) + (tier.reward.potionMedium ?? 0);
            reward.potionLarge = (reward.potionLarge ?? 0) + (tier.reward.potionLarge ?? 0);
          }
        });
        // 星契羁绊：周常档位金币 / 粉尘同样享受收集加成
        const bond = collectionBonus(s.discovered.length);
        if (reward.gold) reward.gold = withBonus(reward.gold, bond.goldPct);
        if (reward.runeDust) reward.runeDust = withBonus(reward.runeDust, bond.dustPct);
        const hasReward = newTiers.length > 0;
        set({
          weekly: { weekKey: weekly.weekKey, bestScore, claimedTiers },
          ...(hasReward ? applyReward(s, reward) : {}),
          lastSeen: now,
        });
        return { score, bestScore, newTiers, reward: hasReward ? reward : null };
      },

      claimMission: (missionId) => {
        const s = get();
        const def = MISSION_MAP[missionId];
        if (!def || s.missionsClaimed.includes(missionId)) return null;
        if (missionProgress(def, s.stats) < def.target) return null;
        set({
          missionsClaimed: [...s.missionsClaimed, missionId],
          ...applyReward(s, def.reward),
        });
        return rewardOutcome(def.reward);
      },

      claimDailyMission: (missionId) => {
        get().tickStamina();
        const s = get();
        const def = DAILY_MISSION_MAP[missionId];
        if (!def || s.daily.claimed.includes(missionId)) return null;
        if (dailyMissionProgress(def.metric, s.daily.counters) < def.target) return null;
        set({
          daily: { ...s.daily, claimed: [...s.daily.claimed, missionId] },
          ...applyReward(s, def.reward),
        });
        return rewardOutcome(def.reward);
      },

      claimAchievement: (achievementId) => {
        const s = get();
        const def = ACHIEVEMENT_MAP[achievementId];
        if (!def || s.achievementsClaimed.includes(achievementId)) return null;
        if (achievementProgress(def, s) < def.target) return null;
        set({
          achievementsClaimed: [...s.achievementsClaimed, achievementId],
          ...applyReward(s, def.reward),
        });
        return rewardOutcome(def.reward);
      },

      claimCollectionReward: (milestoneId) => {
        const s = get();
        const def = COLLECTION_MILESTONE_MAP[milestoneId];
        if (!def || s.collectionClaimed.includes(milestoneId)) return null;
        if (s.discovered.length < def.need) return null;
        set({
          collectionClaimed: [...s.collectionClaimed, milestoneId],
          ...applyReward(s, def.reward),
        });
        return rewardOutcome(def.reward);
      },

      saveRunePreset: (monsterId, slot) => {
        const s = get();
        const monster = s.monsters.find((m) => m.id === monsterId);
        if (!monster) return false;
        const validIds = new Set(s.runes.map((r) => r.id));
        const runes: Record<number, string> = {};
        for (const [k, id] of Object.entries(monster.runes)) {
          if (validIds.has(id)) runes[Number(k)] = id;
        }
        if (Object.keys(runes).length === 0) return false;
        const cur = s.runePresets[monsterId] ?? {};
        set({
          runePresets: {
            ...s.runePresets,
            [monsterId]: { ...cur, [slot]: { runes, savedAt: clockNow() } },
          },
        });
        return true;
      },

      applyRunePreset: (monsterId, slot) => {
        const s = get();
        const monster = s.monsters.find((m) => m.id === monsterId);
        const preset = s.runePresets[monsterId]?.[slot];
        if (!monster || !preset) return 0;
        const runeById = new Map(s.runes.map((r) => [r.id, r]));
        const entries = Object.entries(preset.runes)
          .map(([slotKey, runeId]) => [Number(slotKey), runeId] as const)
          .filter(([slotNum, runeId]) => {
            const r = runeById.get(runeId);
            return !!r && r.slot === slotNum;
          });
        if (entries.length === 0) return 0;
        const targetRuneIds = new Set(entries.map(([, id]) => id));

        // 目标灵兽当前装备全部卸下；方案符文从原主人身上取下
        const nextRunes = s.runes.map((r) =>
          r.equippedBy === monsterId && !targetRuneIds.has(r.id) ? { ...r, equippedBy: null } : { ...r }
        );
        const runeMap = new Map(nextRunes.map((r) => [r.id, r]));
        const stripped = s.monsters.map((m) => {
          if (m.id === monsterId) return { ...m, runes: {} as Record<number, string> };
          let changed = false;
          const next = { ...m.runes };
          for (const k of Object.keys(next)) {
            if (targetRuneIds.has(next[Number(k)])) {
              delete next[Number(k)];
              changed = true;
            }
          }
          return changed ? { ...m, runes: next } : m;
        });
        const applied: Record<number, string> = {};
        for (const [slotNum, runeId] of entries) {
          const r = runeMap.get(runeId);
          if (!r) continue;
          r.equippedBy = monsterId;
          applied[slotNum] = runeId;
        }
        const monsters = stripped.map((m) => (m.id === monsterId ? { ...m, runes: applied } : m));
        const appliedCount = Object.keys(applied).length;
        set({
          runes: nextRunes,
          monsters,
          ...(appliedCount > 0
            ? { stats: { ...s.stats, runeEquips: (s.stats.runeEquips ?? 0) + 1 } }
            : {}),
        });
        return appliedCount;
      },

      deleteRunePreset: (monsterId, slot) => {
        const s = get();
        const cur = s.runePresets[monsterId];
        if (!cur || !cur[slot]) return false;
        const next: MonsterPresets = { ...cur };
        delete next[slot];
        const runePresets = { ...s.runePresets };
        if (next.a || next.b) runePresets[monsterId] = next;
        else delete runePresets[monsterId];
        set({ runePresets });
        return true;
      },

      saveTeamPreset: (name) => {
        const s = get();
        const presets = s.teamPresets ?? [];
        const valid = s.team.filter((id, i) => s.team.indexOf(id) === i && s.monsters.some((m) => m.id === id)).slice(0, 4);
        if (valid.length === 0) return null;
        if (presets.length >= TEAM_PRESET_MAX) return null;
        const trimmed = (name ?? '').trim().slice(0, 12);
        const auto = `方案 ${presets.length + 1}`;
        const preset: TeamPreset = {
          id: uid('tp'),
          name: trimmed || auto,
          team: valid,
          savedAt: clockNow(),
        };
        set({ teamPresets: [...presets, preset] });
        return preset;
      },

      applyTeamPreset: (presetId) => {
        const s = get();
        const presets = s.teamPresets ?? [];
        const preset = presets.find((p) => p.id === presetId);
        if (!preset) return null;
        const existing = new Set(s.monsters.map((m) => m.id));
        const valid = preset.team.filter((id, i) => preset.team.indexOf(id) === i && existing.has(id)).slice(0, 4);
        const missing = preset.team.length - valid.length;
        if (valid.length === 0) return { applied: 0, missing };
        const changed = valid.length !== s.team.length || valid.some((id, i) => s.team[i] !== id);
        set({
          team: valid,
          ...(changed ? { stats: { ...s.stats, teamEdits: (s.stats.teamEdits ?? 0) + 1 } } : {}),
        });
        return { applied: valid.length, missing };
      },

      renameTeamPreset: (presetId, name) => {
        const s = get();
        const presets = s.teamPresets ?? [];
        const trimmed = name.trim().slice(0, 12);
        if (!trimmed) return false;
        const idx = presets.findIndex((p) => p.id === presetId);
        if (idx < 0) return false;
        const next = presets.map((p, i) => (i === idx ? { ...p, name: trimmed } : p));
        set({ teamPresets: next });
        return true;
      },

      deleteTeamPreset: (presetId) => {
        const s = get();
        const presets = s.teamPresets ?? [];
        const next = presets.filter((p) => p.id !== presetId);
        if (next.length === presets.length) return false;
        set({ teamPresets: next });
        return true;
      },

      buyStamina: () => {
        get().tickStamina();
        const s = get();
        const price = SHOP_PRICES.staminaPack;
        const cap = maxStamina(s.player.level);
        if (s.daily.staminaBought >= price.dailyLimit) return false;
        if (s.resources.gems < price.gems) return false;
        if (s.resources.stamina >= cap) return false;
        set({
          resources: {
            ...s.resources,
            gems: s.resources.gems - price.gems,
            stamina: Math.min(cap, s.resources.stamina + price.stamina),
          },
          daily: { ...s.daily, staminaBought: s.daily.staminaBought + 1 },
        });
        return true;
      },

      buyScroll: () => {
        const s = get();
        const price = SHOP_PRICES.scroll;
        if (s.resources.gems < price.gems) return false;
        set({
          resources: { ...s.resources, gems: s.resources.gems - price.gems, scrolls: s.resources.scrolls + price.amount },
        });
        return true;
      },

      buyGold: () => {
        const s = get();
        const price = SHOP_PRICES.goldPack;
        if (s.resources.gems < price.gems) return false;
        set({
          resources: { ...s.resources, gems: s.resources.gems - price.gems, gold: s.resources.gold + price.gold },
        });
        return true;
      },

      updateSettings: (partial) => {
        set({ settings: { ...get().settings, ...partial } });
      },

      resolveBattleRewards: ({ mode, id, survivors, teamIds }) => {
        if (mode === 'weekly') return null;
        get().tickStamina();
        const s = get();
        const draft = cloneData(s);
        const now = clockNow();
        const rng = mulberry32((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        const firstClear =
          mode === 'story'
            ? !s.clearedStages.includes(id)
            : mode === 'tower'
              ? Number(id) > s.tower.weekCleared
              : !s.clearedDungeonFloors.includes(Number(id));
        const summary = applyWinToDraft(draft, mode, id, survivors, teamIds, rng, now);
        set({ ...draft });
        track('battle_win', {
          mode,
          id,
          firstClear: firstClear ? 1 : 0,
          stars: summary.stars,
          survivors,
        });
        if (firstClear && mode === 'story' && id === '1-4') track('stage_1_4', { stars: summary.stars });
        if (firstClear && mode === 'dungeon' && Number(id) === 1) track('dungeon_1', { stars: summary.stars });
        return summary;
      },

      sweep: (mode, id, runs) => {
        if (mode !== 'story' && mode !== 'dungeon') {
          return { summary: null, wins: 0, attempts: 0, reason: 'locked' };
        }
        get().tickStamina();
        const s = get();
        if (mode === 'story') {
          if ((s.stageStars[id] ?? 0) <= 0) return { summary: null, wins: 0, attempts: 0, reason: 'locked' };
        } else {
          const floor = Number(id);
          if (!s.clearedDungeonFloors.includes(floor)) return { summary: null, wins: 0, attempts: 0, reason: 'locked' };
        }
        if (s.team.length === 0) return { summary: null, wins: 0, attempts: 0, reason: 'team' };
        const draft = cloneData(s);
        const now = clockNow();
        const rng = mulberry32((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);
        const stage: StageDef | undefined = mode === 'story' ? STAGE_MAP[id] : undefined;
        const floor: DungeonFloorDef | undefined = mode === 'dungeon' ? DUNGEON_MAP[Number(id)] : undefined;
        const def = stage ?? floor;
        if (!def) return { summary: null, wins: 0, attempts: 0, reason: 'locked' };

        let wins = 0;
        let attempts = 0;
        let reason: SweepOutcome['reason'] = '';
        let total: RewardSummary | null = null;

        for (let i = 0; i < runs; i++) {
          if (draft.resources.stamina < def.cost) {
            reason = 'stamina';
            break;
          }
          const cap = maxStamina(draft.player.level);
          const wasFull = draft.resources.stamina >= cap;
          draft.resources.stamina -= def.cost;
          if (wasFull) draft.staminaTs = now;
          attempts++;

          const teamMonsters = draft.team
            .map((tid) => draft.monsters.find((m) => m.id === tid))
            .filter((m): m is Monster => !!m);
          if (teamMonsters.length === 0) {
            reason = 'team';
            break;
          }
          const allies = buildAllyUnits(teamMonsters, draft.runes);
          const waves = buildEnemyWaves(def.waves);
          const sim = simulateBattle({ allies, waves, seed: Math.floor(rng() * 0x7fffffff) });
          if (!sim.victory) {
            reason = 'defeat';
            break;
          }
          const sum = applyWinToDraft(draft, mode, id, sim.survivors, draft.team, rng, now, { noLevelStamina: true });
          total = total ? mergeRewardSummaries(total, sum) : sum;
          wins++;
        }

        if (attempts > 0) {
          draft.lastSeen = now;
          set({ ...draft });
        }
        if (total) total.runs = wins;
        return { summary: total, wins, attempts, reason };
      },

      sweepResource: (runs) => runResourceSweep(get, set, RESOURCE_STAGE, 'resourceRuns', runs),

      sweepContract: (runs) => runResourceSweep(get, set, STONE_STAGE, 'stoneRuns', runs),

      resetSave: () => {
        allowSaveWrites();
        set({ ...createInitialState() });
      },

      exportSaveData: () => {
        const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
        return exportSave(pickData(get()) as unknown as Record<string, unknown>, appVersion, clockNow());
      },

      importSaveData: (text) => {
        const res = importSave(text);
        if (!res.ok) return res;
        backupCurrentSave();
        const next = mergePersisted(res.state, createInitialState());
        allowSaveWrites();
        set({ ...next });
        return { ok: true };
      },
    }),
    {
      name: SAVE_KEY,
      version: CURRENT_SAVE_VERSION,
      storage: createJSONStorage(() => createSaveStorage()),
      partialize: (state) => pickData(state),
      migrate: (persisted, version) => migrateForPersist(persisted, version) as unknown as GameStore,
      merge: (persisted, current) => ({ ...current, ...mergePersisted(persisted, current) }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.tickStamina();
        // 每日重置在 tickStamina 中处理
      },
    }
  )
);

// ============ 选择器与辅助函数 ============

export function monsterStats(state: Pick<GameData, 'runes'>, monster: Monster): ComputedStats {
  return computeMonsterStats(monster, getSpecies(monster.speciesId), state.runes);
}

export function teamMonsters(state: Pick<GameData, 'monsters' | 'team'>): Monster[] {
  return state.team
    .map((id) => state.monsters.find((m) => m.id === id))
    .filter((m): m is Monster => !!m);
}

export function teamPower(state: Pick<GameData, 'monsters' | 'team' | 'runes'>): number {
  return teamMonsters(state).reduce((sum, m) => sum + monsterStats(state, m).power, 0);
}

export function isDungeonUnlocked(state: Pick<GameData, 'clearedStages'>): boolean {
  return state.clearedStages.includes('1-4');
}

export function isStageUnlocked(state: Pick<GameData, 'clearedStages'>, stage: StageDef): boolean {
  const flatIndex = STAGES.findIndex((s) => s.id === stage.id);
  if (flatIndex <= 0) return true;
  const prev = STAGES[flatIndex - 1];
  return state.clearedStages.includes(prev.id);
}

export function isFloorUnlocked(state: Pick<GameData, 'clearedDungeonFloors'>, floor: number): boolean {
  if (floor <= 1) return true;
  return state.clearedDungeonFloors.includes(floor - 1);
}

export function eligibleStarUpMaterials(state: Pick<GameData, 'monsters' | 'team'>, monsterId: string): Monster[] {
  const target = state.monsters.find((m) => m.id === monsterId);
  if (!target) return [];
  return state.monsters.filter(
    (m) =>
      m.id !== monsterId &&
      m.star === target.star &&
      !m.locked &&
      !state.team.includes(m.id)
  );
}

export function autoSelectStarUpMaterials(
  state: Pick<GameData, 'monsters' | 'team'>,
  monsterId: string
): string[] {
  const target = state.monsters.find((m) => m.id === monsterId);
  if (!target) return [];
  const need = STAR_UP_COST[target.star] ?? 0;
  const candidates = eligibleStarUpMaterials(state, monsterId).sort((a, b) => {
    // 优先未培养（Lv.1）的狗粮，避免把玩家练过的单位自动喂掉
    const al = a.level > 1 ? 1 : 0;
    const bl = b.level > 1 ? 1 : 0;
    const af = SPECIES_MAP[a.speciesId]?.isFodder ? 0 : 1;
    const bf = SPECIES_MAP[b.speciesId]?.isFodder ? 0 : 1;
    return al - bl || af - bf || a.star - b.star || a.level - b.level || a.createdAt - b.createdAt;
  });
  return candidates.slice(0, need).map((m) => m.id);
}

export interface MissionView {
  def: MissionDef;
  progress: number;
  complete: boolean;
  claimed: boolean;
}

/** 可领取奖励的条目排在前面，其余保持原顺序 */
export function sortMissionViews(views: MissionView[]): MissionView[] {
  return [
    ...views.filter((v) => v.complete && !v.claimed),
    ...views.filter((v) => !(v.complete && !v.claimed)),
  ];
}

export function missionViews(state: Pick<GameData, 'stats' | 'missionsClaimed'>): MissionView[] {
  return MISSIONS.map((def) => {
    const progress = Math.min(def.target, missionProgress(def, state.stats));
    return {
      def,
      progress,
      complete: progress >= def.target,
      claimed: state.missionsClaimed.includes(def.id),
    };
  });
}

/** 7 步新手引导对应的任务 id（顺序即引导顺序） */
export const TUTORIAL_MISSION_IDS = [
  'm_summon',
  'm_stage11',
  'm_stage14',
  'm_dungeon1',
  'm_team',
  'm_star3',
  'm_equip',
] as const;

export interface TutorialStepView {
  id: string;
  title: string;
  desc: string;
  icon: MissionDef['icon'];
  progress: number;
  target: number;
  done: boolean;
}

export interface TutorialView {
  steps: TutorialStepView[];
  /** 第一个未完成步骤的下标；全部完成时为步骤总数 */
  currentIndex: number;
  current: TutorialStepView | null;
  doneCount: number;
  allDone: boolean;
  skipped: boolean;
}

export function tutorialView(
  state: Pick<GameData, 'stats' | 'tutorialSkipped'>
): TutorialView {
  const steps: TutorialStepView[] = [];
  for (const id of TUTORIAL_MISSION_IDS) {
    const def = MISSION_MAP[id];
    if (!def) continue;
    const raw = missionProgress(def, state.stats);
    const progress = Math.min(def.target, raw);
    steps.push({
      id: def.id,
      title: def.title,
      desc: def.desc,
      icon: def.icon,
      progress,
      target: def.target,
      done: raw >= def.target,
    });
  }
  const currentIndex = steps.findIndex((s) => !s.done);
  const allDone = currentIndex === -1;
  return {
    steps,
    currentIndex: allDone ? steps.length : currentIndex,
    current: allDone ? null : steps[currentIndex],
    doneCount: steps.filter((s) => s.done).length,
    allDone,
    skipped: state.tutorialSkipped,
  };
}

export function dailyMissionViews(state: Pick<GameData, 'daily'>): MissionView[] {
  return DAILY_MISSIONS.map((def) => {
    const progress = Math.min(def.target, dailyMissionProgress(def.metric, state.daily.counters));
    return {
      def,
      progress,
      complete: progress >= def.target,
      claimed: state.daily.claimed.includes(def.id),
    };
  });
}

export type AchievementViewState = Pick<
  GameData,
  'stats' | 'discovered' | 'clearedStages' | 'clearedDungeonFloors' | 'achievementsClaimed'
>;

export function achievementViews(state: AchievementViewState): MissionView[] {
  return ACHIEVEMENTS.map((def) => {
    const progress = Math.min(def.target, achievementProgress(def, state));
    return {
      def,
      progress,
      complete: progress >= def.target,
      claimed: state.achievementsClaimed.includes(def.id),
    };
  });
}

export interface CollectionView {
  def: CollectionMilestoneDef;
  progress: number;
  complete: boolean;
  claimed: boolean;
}

export function collectionViews(
  state: Pick<GameData, 'discovered' | 'collectionClaimed'>
): CollectionView[] {
  return COLLECTION_MILESTONES.map((def) => {
    const progress = Math.min(def.need, state.discovered.length);
    return {
      def,
      progress,
      complete: state.discovered.length >= def.need,
      claimed: state.collectionClaimed.includes(def.id),
    };
  });
}

export function getNextStage(state: Pick<GameData, 'clearedStages'>): StageDef {
  for (const ch of CHAPTERS) {
    for (const st of ch.stages) {
      if (!state.clearedStages.includes(st.id)) return st;
    }
  }
  return STAGES[STAGES.length - 1];
}

export function getNextFloor(state: Pick<GameData, 'clearedDungeonFloors'>): DungeonFloorDef {
  for (const f of DUNGEON_FLOORS) {
    if (!state.clearedDungeonFloors.includes(f.floor)) return f;
  }
  return DUNGEON_FLOORS[DUNGEON_FLOORS.length - 1];
}

export function runeSetSummary(rune: Rune): string {
  return RUNE_SETS[rune.setId].name;
}

/** 爬塔层解锁：第 1 层常开，其余需历史最高层达到上一层 */
export function isTowerFloorUnlocked(state: Pick<GameData, 'tower'>, floor: number): boolean {
  if (floor <= 1) return true;
  return state.tower.bestFloor >= floor - 1;
}

/** 周常计分关解锁：通关星塔第 30 层（历史最高层达到塔顶） */
export function isWeeklyUnlocked(state: Pick<GameData, 'tower'>): boolean {
  return state.tower.bestFloor >= TOWER_MAX_FLOOR;
}

export interface CheckinDayView {
  def: CheckinReward;
  claimed: boolean;
  /** 下一次签到将领取的这一天 */
  current: boolean;
}

export interface CheckinView {
  totalDays: number;
  /** 今日是否可签到（已领完 7 天 / 今日已签 / 时钟回拨均为 false） */
  canClaim: boolean;
  /** 下一次签到的天数编号（1~7）；已领完为 0 */
  nextDay: number;
  days: CheckinDayView[];
}

export function checkinView(state: Pick<GameData, 'checkin'>, now = clockNow()): CheckinView {
  const today = todayStr(now);
  const total = Math.max(0, Math.min(CHECKIN_REWARDS.length, state.checkin.totalDays));
  const allDone = total >= CHECKIN_REWARDS.length;
  const canClaim = !allDone && state.checkin.lastDate < today;
  const nextDay = allDone ? 0 : total + 1;
  return {
    totalDays: total,
    canClaim,
    nextDay,
    days: CHECKIN_REWARDS.map((def) => ({
      def,
      claimed: state.checkin.claimed.includes(def.day),
      current: def.day === nextDay,
    })),
  };
}

export interface WeeklyTierView {
  def: WeeklyTierDef;
  reached: boolean;
  claimed: boolean;
}

export interface WeeklyView {
  bestScore: number;
  weekKey: string;
  tiers: WeeklyTierView[];
}

export function weeklyView(state: Pick<GameData, 'weekly'>, now = clockNow()): WeeklyView {
  const w = freshWeekly(state.weekly, now);
  return {
    bestScore: w.bestScore,
    weekKey: w.weekKey,
    tiers: WEEKLY_SCORE_TIERS.map((def, i) => ({
      def,
      reached: w.bestScore >= def.score,
      claimed: w.claimedTiers.includes(i),
    })),
  };
}
