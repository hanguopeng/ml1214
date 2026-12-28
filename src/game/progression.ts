import type {
  DungeonFloorDef,
  Monster,
  ResourceStageDef,
  RewardBundle,
  RewardSummary,
  Rune,
  RuneSetId,
  StageDef,
} from './types';
import {
  LEVEL_CAP,
  MAX_PLAYER_LEVEL,
  PLAYER_EXP_NEED,
  UNIT_EXP_NEED,
  maxStamina,
} from './constants';
import { STORY_RUNE_SETS } from '../data/stages';
import { generateRune, generateRuneForFloor } from './runes';
import { clamp, pickOne, randInt, uid, type Rng } from './rng';
import { addMonsterExp, maxLevelOf } from './stats';

export interface RolledRewards {
  firstClear: boolean;
  gold: number;
  gems: number;
  scrolls: number;
  playerExp: number;
  unitExp: number;
  potionSmall: number;
  potionMedium: number;
  potionLarge: number;
  runeDust: number;
  /** 契约石（剧情副本概率掉落 + 契约本固定产出） */
  contractStones: number;
  fodderSpecies: string[];
  /** 掉落灵兽的星级（章节越高掉落越高星，默认 2★） */
  fodderStar: number;
  runes: Rune[];
}

function emptyRolled(firstClear: boolean): RolledRewards {
  return {
    firstClear,
    gold: 0,
    gems: 0,
    scrolls: 0,
    playerExp: 0,
    unitExp: 0,
    potionSmall: 0,
    potionMedium: 0,
    potionLarge: 0,
    runeDust: 0,
    contractStones: 0,
    fodderSpecies: [],
    fodderStar: 2,
    runes: [],
  };
}

/** 剧情副本契约石掉落概率：第 1 章不产（新手期），第 2 章起 8% + 每章 +2% */
export function storyStoneChance(chapter: number): number {
  return chapter >= 2 ? 0.08 + 0.02 * (chapter - 2) : 0;
}

function addFirstClear(out: RolledRewards, fc: Partial<RewardBundle>) {
  out.gold += fc.gold ?? 0;
  out.gems += fc.gems ?? 0;
  out.scrolls += fc.scrolls ?? 0;
  out.potionSmall += fc.potionSmall ?? 0;
  out.potionMedium += fc.potionMedium ?? 0;
  out.potionLarge += fc.potionLarge ?? 0;
  out.runeDust += fc.runeDust ?? 0;
  out.contractStones += fc.contractStones ?? 0;
}

export function rollStageRewards(
  stage: StageDef,
  isFirstClear: boolean,
  rng: Rng,
  now = Date.now(),
  idFactory: (prefix: string) => string = uid
): RolledRewards {
  const out = emptyRolled(isFirstClear);
  out.gold = randInt(rng, stage.gold[0], stage.gold[1]);
  out.playerExp = stage.playerExp;
  out.unitExp = stage.unitExp;

  out.potionSmall += randInt(rng, stage.potionDrops.small[0], stage.potionDrops.small[1]);
  if (rng() < stage.potionDrops.mediumChance) out.potionMedium += 1;
  if (rng() < stage.potionDrops.largeChance) out.potionLarge += 1;

  if (stage.fodderDrops.length > 0 && rng() < stage.fodderChance) {
    out.fodderSpecies.push(pickOne(rng, stage.fodderDrops));
    out.fodderStar = stage.fodderStar ?? 2;
  }

  if (stage.runeChance > 0 && rng() < stage.runeChance) {
    const grade = pickOne(rng, stage.runeGrades);
    const sets = (STORY_RUNE_SETS[stage.chapter] ?? ['fatal', 'guard']) as RuneSetId[];
    const setId = pickOne(rng, sets);
    const slot = randInt(rng, 1, 6);
    out.runes.push(generateRune(setId, slot, grade, rng, idFactory('r')));
  }

  if (rng() < stage.scrollChance) out.scrolls += 1;

  const stoneChance = storyStoneChance(stage.chapter);
  if (stoneChance > 0 && rng() < stoneChance) out.contractStones += 1;

  if (isFirstClear) addFirstClear(out, stage.firstClear);
  return out;
}

/** 资源本单次奖励：只产金币 / 灵露 / 经验（契约本另产契约石），无符文、无灵兽、无首通 */
export function rollResourceRewards(stage: ResourceStageDef, rng: Rng): RolledRewards {
  const out = emptyRolled(false);
  out.gold = randInt(rng, stage.gold[0], stage.gold[1]);
  out.playerExp = stage.playerExp;
  out.unitExp = stage.unitExp;
  out.potionSmall = randInt(rng, stage.potionDrops.small[0], stage.potionDrops.small[1]);
  if (rng() < stage.potionDrops.mediumChance) out.potionMedium += 1;
  if (rng() < stage.potionDrops.largeChance) out.potionLarge += 1;
  if (stage.contractStones) out.contractStones = randInt(rng, stage.contractStones[0], stage.contractStones[1]);
  return out;
}

export function rollDungeonRewards(
  floor: DungeonFloorDef,
  isFirstClear: boolean,
  rng: Rng,
  now = Date.now(),
  idFactory: (prefix: string) => string = uid
): RolledRewards {
  const out = emptyRolled(isFirstClear);
  out.gold = randInt(rng, floor.gold[0], floor.gold[1]);
  out.playerExp = floor.playerExp;
  out.unitExp = floor.unitExp;

  const count = randInt(rng, floor.runeCount[0], floor.runeCount[1]);
  for (let i = 0; i < count; i++) {
    out.runes.push(generateRuneForFloor(floor.sets, floor.gradeWeights, rng));
  }

  if (rng() < floor.potionChance.small) out.potionSmall += 1;
  if (rng() < floor.potionChance.medium) out.potionMedium += 1;
  if (rng() < floor.potionChance.large) out.potionLarge += 1;

  if (isFirstClear) addFirstClear(out, floor.firstClear);
  return out;
}

export interface PlayerExpOutcome {
  level: number;
  exp: number;
  levelsGained: number;
  staminaGain: number;
}

export function addPlayerExp(level: number, exp: number, gain: number): PlayerExpOutcome {
  let lv = level;
  let ex = exp + Math.max(0, gain);
  let gained = 0;
  while (lv < MAX_PLAYER_LEVEL && ex >= PLAYER_EXP_NEED(lv)) {
    ex -= PLAYER_EXP_NEED(lv);
    lv += 1;
    gained += 1;
  }
  if (lv >= MAX_PLAYER_LEVEL) {
    lv = MAX_PLAYER_LEVEL;
    ex = 0;
  }
  return { level: lv, exp: ex, levelsGained: gained, staminaGain: gained * 30 };
}

export function calcStars(survivors: number, totalAllies: number): number {
  if (survivors <= 0) return 0;
  if (survivors >= totalAllies) return 3;
  if (survivors >= Math.ceil(totalAllies / 2)) return 2;
  return 1;
}

export interface TeamExpOutcome {
  monsters: Monster[];
  levelUps: { monsterId: string; speciesId: string; from: number; to: number }[];
  expGained: number;
}

/** 给上阵队伍的全部灵兽（含狗粮）发放经验 */
export function grantTeamExp(monsters: Monster[], teamIds: string[], unitExp: number): TeamExpOutcome {
  const idSet = new Set(teamIds);
  const levelUps: { monsterId: string; speciesId: string; from: number; to: number }[] = [];
  const next = monsters.map((m) => {
    if (!idSet.has(m.id)) return m;
    const before = m.level;
    const res = addMonsterExp(m, unitExp);
    if (res.levelsGained > 0) {
      levelUps.push({ monsterId: m.id, speciesId: m.speciesId, from: before, to: res.monster.level });
    }
    return res.monster;
  });
  return { monsters: next, levelUps, expGained: unitExp };
}

/** 计算当前体力恢复 */
export function computeStaminaRegen(
  stamina: number,
  playerLevel: number,
  lastTs: number,
  now: number,
  regenMs: number
): { stamina: number; ts: number } {
  const cap = maxStamina(playerLevel);
  if (stamina >= cap) return { stamina: cap, ts: now };
  const elapsed = now - lastTs;
  if (elapsed <= 0) return { stamina, ts: lastTs };
  const ticks = Math.floor(elapsed / regenMs);
  if (ticks <= 0) return { stamina, ts: lastTs };
  const newStamina = Math.min(cap, stamina + ticks);
  const used = newTsTicks(stamina, ticks, cap);
  return { stamina: newStamina, ts: lastTs + used * regenMs };
}

function newTsTicks(stamina: number, ticks: number, cap: number): number {
  // 如果恢复过程中达到上限，时间戳应停在满体力那一刻
  return Math.min(ticks, Math.max(0, cap - stamina));
}

/** 距离下一点体力恢复的毫秒数 */
export function msToNextStamina(stamina: number, playerLevel: number, lastTs: number, now: number, regenMs: number): number {
  if (stamina >= maxStamina(playerLevel)) return 0;
  const elapsed = now - lastTs;
  const rem = regenMs - (elapsed % regenMs);
  return rem <= 0 ? regenMs : rem;
}

export function summarizeRewards(
  rolled: RolledRewards,
  levelUps: TeamExpOutcome['levelUps'],
  playerLevelUps: number,
  stars: number,
  fodders: { speciesId: string; monsterId: string; star?: number }[]
): RewardSummary {
  return {
    gold: rolled.gold,
    gems: rolled.gems,
    scrolls: rolled.scrolls,
    playerExp: rolled.playerExp,
    unitExp: rolled.unitExp,
    potionSmall: rolled.potionSmall,
    potionMedium: rolled.potionMedium,
    potionLarge: rolled.potionLarge,
    runeDust: rolled.runeDust,
    contractStones: rolled.contractStones,
    fodders,
    runes: rolled.runes,
    levelUps,
    playerLevelUps,
    firstClear: rolled.firstClear,
    stars,
  };
}

export function mergeRewardSummaries(a: RewardSummary, b: RewardSummary): RewardSummary {
  return {
    gold: a.gold + b.gold,
    gems: a.gems + b.gems,
    scrolls: a.scrolls + b.scrolls,
    playerExp: a.playerExp + b.playerExp,
    unitExp: a.unitExp + b.unitExp,
    potionSmall: a.potionSmall + b.potionSmall,
    potionMedium: a.potionMedium + b.potionMedium,
    potionLarge: a.potionLarge + b.potionLarge,
    runeDust: a.runeDust + b.runeDust,
    contractStones: (a.contractStones ?? 0) + (b.contractStones ?? 0),
    fodders: [...a.fodders, ...b.fodders],
    runes: [...a.runes, ...b.runes],
    levelUps: [...a.levelUps, ...b.levelUps],
    playerLevelUps: a.playerLevelUps + b.playerLevelUps,
    firstClear: a.firstClear || b.firstClear,
    stars: Math.max(a.stars, b.stars),
    runs: (a.runs ?? 1) + (b.runs ?? 1),
  };
}

export function emptyRewardSummary(): RewardSummary {
  return {
    gold: 0,
    gems: 0,
    scrolls: 0,
    playerExp: 0,
    unitExp: 0,
    potionSmall: 0,
    potionMedium: 0,
    potionLarge: 0,
    runeDust: 0,
    contractStones: 0,
    fodders: [],
    runes: [],
    levelUps: [],
    playerLevelUps: 0,
    firstClear: false,
    stars: 0,
    runs: 0,
  };
}

export function unitExpProgress(monster: Monster): { need: number; pct: number; isMax: boolean } {
  const cap = maxLevelOf(monster.star);
  if (monster.level >= cap) return { need: 0, pct: 100, isMax: true };
  const need = UNIT_EXP_NEED(monster.level);
  return { need, pct: clamp((monster.exp / need) * 100, 0, 100), isMax: false };
}

export function playerExpProgress(level: number, exp: number): { need: number; pct: number; isMax: boolean } {
  if (level >= MAX_PLAYER_LEVEL) return { need: 0, pct: 100, isMax: true };
  const need = PLAYER_EXP_NEED(level);
  return { need, pct: clamp((exp / need) * 100, 0, 100), isMax: false };
}

export function maxLevelForStar(star: number): number {
  return LEVEL_CAP[star] ?? star * 5;
}

/** 体力显示：超过上限时显示「上限+溢出」（如 100+2），否则显示实际值 */
export function staminaDisplay(stamina: number, playerLevel: number): { text: string; overflow: number; full: boolean } {
  const cap = maxStamina(playerLevel);
  if (stamina > cap) return { text: `${cap}+${stamina - cap}`, overflow: stamina - cap, full: true };
  return { text: `${stamina}`, overflow: 0, full: stamina >= cap };
}
