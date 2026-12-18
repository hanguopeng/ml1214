import type {
  Monster,
  Role,
  Rune,
  RuneSetId,
  RuneStat,
  RuneSubStat,
  SetBonus,
} from './types';
import {
  MAIN_BASE,
  PERCENT_STATS,
  RUNE_SET_ORDER,
  RUNE_SETS,
  RUNE_STAT_ORDER,
  SLOT_MAIN_OPTIONS,
} from '../data/runes';
import { clamp, pickOne, randInt, round1, type Rng, uid } from './rng';

export const MAX_RUNE_LEVEL = 15;

/** 单枚符文最多定向重铸次数 */
export const MAX_REFORGE_COUNT = 5;
/** 第 1~5 次重铸的费用倍率 */
export const REFORGE_MULTIPLIERS = [1.0, 1.25, 1.5, 1.75, 2.0] as const;
/** 分解各星级符文产出的符文粉尘 */
export const RUNE_DUST_BY_GRADE: Record<number, number> = { 1: 1, 2: 2, 3: 5, 4: 12, 5: 30, 6: 70 };

export function runeReforgeCount(rune: Pick<Rune, 'reforgeCount'>): number {
  return Math.max(0, Math.min(MAX_REFORGE_COUNT, rune.reforgeCount ?? 0));
}

export function runeIsLocked(rune: Pick<Rune, 'locked'>): boolean {
  return rune.locked === true;
}

/** 分解该符文可获得的符文粉尘 */
export function runeDismantleDust(rune: Pick<Rune, 'grade'>): number {
  return RUNE_DUST_BY_GRADE[rune.grade] ?? 0;
}

/** 下一次定向重铸的消耗：金币 2000×grade×倍率，粉尘 10×grade×倍率；已满 5 次返回 null */
export function reforgeCost(rune: Pick<Rune, 'grade' | 'reforgeCount'>): { gold: number; dust: number; multiplier: number } | null {
  const n = runeReforgeCount(rune);
  if (n >= MAX_REFORGE_COUNT) return null;
  const multiplier = REFORGE_MULTIPLIERS[n];
  return {
    gold: Math.round(2000 * rune.grade * multiplier),
    dust: Math.round(10 * rune.grade * multiplier),
    multiplier,
  };
}

export interface ReforgeResult {
  rune: Rune;
  subIndex: number;
  before: RuneSubStat;
  after: RuneSubStat;
  cost: { gold: number; dust: number; multiplier: number };
}

/**
 * 定向重铸：只重掷指定下标的副属性（词条从同池随机，必与主属性及其它副属性不同），
 * 其余副属性与主属性、强化等级保持不变；reforgeCount + 1。
 */
export function reforgeRuneSub(rune: Rune, subIndex: number, rng: Rng): ReforgeResult | null {
  const cost = reforgeCost(rune);
  if (!cost) return null;
  if (subIndex < 0 || subIndex >= rune.subs.length) return null;
  const before = rune.subs[subIndex];
  const used = new Set<RuneStat>([rune.main.stat, ...rune.subs.filter((_, i) => i !== subIndex).map((s) => s.stat)]);
  const pool = RUNE_STAT_ORDER.filter((s) => !used.has(s));
  const stat = pool.length > 0 ? pickOne(rng, pool) : before.stat;
  const value = rollSubValue(stat, rune.grade, rng);
  const next: Rune = {
    ...rune,
    main: { ...rune.main },
    subs: rune.subs.map((s, i) => (i === subIndex ? { stat, value } : { ...s })),
    reforgeCount: runeReforgeCount(rune) + 1,
  };
  return { rune: next, subIndex, before: { ...before }, after: { stat, value }, cost };
}

export function isPercentStat(stat: RuneStat): boolean {
  return PERCENT_STATS.includes(stat);
}

export function mainValueAtLevel(base: number, level: number, stat: RuneStat): number {
  const raw = base * (1 + 0.085 * level);
  return isPercentStat(stat) ? round1(raw) : Math.round(raw);
}

export function upgradeCost(rune: Pick<Rune, 'grade' | 'level'>): number {
  if (rune.level >= MAX_RUNE_LEVEL) return 0;
  return 80 * rune.grade * (rune.level + 1);
}

export function runeSellValue(rune: Pick<Rune, 'grade' | 'level'>): number {
  return 300 * rune.grade + 120 * rune.grade * rune.level;
}

export function runeScore(rune: Rune): number {
  return rune.grade * 100 + rune.level * 5 + rune.subs.length * 8;
}

/** 随机生成一条副属性数值（随星级成长） */
export function rollSubValue(stat: RuneStat, grade: number, rng: Rng): number {
  const r = rng();
  switch (stat) {
    case 'atkFlat':
      return Math.max(1, Math.round((4 + r * 2) * grade));
    case 'hpFlat':
      return Math.max(1, Math.round((20 + r * 8) * grade));
    case 'defFlat':
      return Math.max(1, Math.round((3 + r * 1.5) * grade));
    case 'spdFlat':
      return Math.max(1, Math.round(1 + r * 2 + grade * 0.7));
    case 'atkPct':
    case 'hpPct':
    case 'defPct':
      return round1(2 + (0.7 + r * 0.5) * grade);
    case 'critRate':
      return round1(1.5 + (0.5 + r * 0.3) * grade);
    case 'critDmg':
      return round1(3 + (1.2 + r * 0.8) * grade);
    case 'acc':
    case 'res':
      return round1(3 + (1.2 + r * 0.8) * grade);
  }
}

function subPoolFor(mainStat: RuneStat): RuneStat[] {
  return RUNE_STAT_ORDER.filter((s) => s !== mainStat);
}

function addSubValue(existing: number, add: number, stat: RuneStat): number {
  return isPercentStat(stat) ? round1(existing + add) : Math.round(existing + add);
}

export function generateRune(
  setId: RuneSetId,
  slot: number,
  grade: number,
  rng: Rng,
  id?: string
): Rune {
  const g = clamp(Math.round(grade), 1, 6);
  const s = clamp(Math.round(slot), 1, 6);
  const options = SLOT_MAIN_OPTIONS[s];
  const mainStat = pickOne(rng, options);
  const base = MAIN_BASE[mainStat][g - 1];
  const main = { stat: mainStat, base, value: mainValueAtLevel(base, 0, mainStat) };

  const subCountByGrade: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: rng() < 0.5 ? 3 : 2, 5: 3, 6: rng() < 0.55 ? 4 : 3 };
  const count = Math.min(4, subCountByGrade[g]);
  const pool = subPoolFor(mainStat);
  const subs: RuneSubStat[] = [];
  for (let i = 0; i < count; i++) {
    const stat = pickOne(rng, pool);
    pool.splice(pool.indexOf(stat), 1);
    subs.push({ stat, value: rollSubValue(stat, g, rng) });
  }
  return {
    id: id ?? uid('r'),
    setId,
    slot: s,
    grade: g,
    level: 0,
    main,
    subs,
    equippedBy: null,
  };
}

export function generateRuneForFloor(
  sets: RuneSetId[],
  gradeWeights: Record<number, number>,
  rng: Rng
): Rune {
  const grades = Object.keys(gradeWeights)
    .map(Number)
    .sort((a, b) => a - b);
  const total = grades.reduce((s, g) => s + gradeWeights[g], 0);
  let r = rng() * total;
  let grade = grades[grades.length - 1];
  for (const g of grades) {
    r -= gradeWeights[g];
    if (r <= 0) {
      grade = g;
      break;
    }
  }
  const setId = pickOne(rng, sets);
  const slot = randInt(rng, 1, 6);
  return generateRune(setId, slot, grade, rng);
}

export interface UpgradeResult {
  rune: Rune;
  cost: number;
  levelsGained: number;
  rolls: { stat: RuneStat; value: number; isNew: boolean }[];
  levels: number[];
}

/** 强化一次（+1），+3/+6/+9/+12/+15 时追加或强化一条副属性 */
export function upgradeRuneOnce(rune: Rune, rng: Rng): UpgradeResult | null {
  if (rune.level >= MAX_RUNE_LEVEL) return null;
  const cost = upgradeCost(rune);
  const next: Rune = {
    ...rune,
    main: { ...rune.main },
    subs: rune.subs.map((s) => ({ ...s })),
  };
  next.level += 1;
  next.main.value = mainValueAtLevel(next.main.base, next.level, next.main.stat);
  const rolls: { stat: RuneStat; value: number; isNew: boolean }[] = [];
  const levels: number[] = [];
  if (next.level % 3 === 0) {
    levels.push(next.level);
    const canAdd = next.subs.length < 4;
    const addNew = canAdd && (next.subs.length === 0 || rng() < 0.65);
    if (addNew) {
      const pool = subPoolFor(next.main.stat).filter((s) => !next.subs.some((x) => x.stat === s));
      if (pool.length > 0) {
        const stat = pickOne(rng, pool);
        const value = rollSubValue(stat, next.grade, rng);
        next.subs.push({ stat, value });
        rolls.push({ stat, value, isNew: true });
      } else {
        const idx = Math.floor(rng() * next.subs.length);
        const value = rollSubValue(next.subs[idx].stat, next.grade, rng);
        next.subs[idx].value = addSubValue(next.subs[idx].value, value, next.subs[idx].stat);
        rolls.push({ stat: next.subs[idx].stat, value, isNew: false });
      }
    } else if (next.subs.length > 0) {
      const idx = Math.floor(rng() * next.subs.length);
      const value = rollSubValue(next.subs[idx].stat, next.grade, rng);
      next.subs[idx].value = addSubValue(next.subs[idx].value, value, next.subs[idx].stat);
      rolls.push({ stat: next.subs[idx].stat, value, isNew: false });
    }
  }
  return { rune: next, cost, levelsGained: 1, rolls, levels };
}

/** 在金币允许范围内连续强化（最多到 +15） */
export function upgradeRuneMax(
  rune: Rune,
  gold: number,
  rng: Rng
): { rune: Rune; spent: number; levelsGained: number; rolls: UpgradeResult['rolls']; levels: number[] } {
  let cur = rune;
  let spent = 0;
  let levelsGained = 0;
  const rolls: UpgradeResult['rolls'] = [];
  const levels: number[] = [];
  while (cur.level < MAX_RUNE_LEVEL) {
    const cost = upgradeCost(cur);
    if (spent + cost > gold) break;
    const res = upgradeRuneOnce(cur, rng);
    if (!res) break;
    cur = res.rune;
    spent += res.cost;
    levelsGained++;
    rolls.push(...res.rolls);
    levels.push(...res.levels);
  }
  return { rune: cur, spent, levelsGained, rolls, levels };
}

export interface RuneAggregate {
  atkFlat: number;
  hpFlat: number;
  defFlat: number;
  spdFlat: number;
  atkPct: number;
  hpPct: number;
  defPct: number;
  spdPct: number;
  critRate: number;
  critDmg: number;
  acc: number;
  res: number;
  lifesteal: number;
  violentChance: number;
  counterChance: number;
  setCounts: Partial<Record<RuneSetId, number>>;
  activeSets: { setId: RuneSetId; count: number; lines: string[] }[];
}

export function emptyAggregate(): RuneAggregate {
  return {
    atkFlat: 0,
    hpFlat: 0,
    defFlat: 0,
    spdFlat: 0,
    atkPct: 0,
    hpPct: 0,
    defPct: 0,
    spdPct: 0,
    critRate: 0,
    critDmg: 0,
    acc: 0,
    res: 0,
    lifesteal: 0,
    violentChance: 0,
    counterChance: 0,
    setCounts: {},
    activeSets: [],
  };
}

function applyBonus(agg: RuneAggregate, bonus: SetBonus) {
  agg.atkPct += bonus.atkPct ?? 0;
  agg.hpPct += bonus.hpPct ?? 0;
  agg.defPct += bonus.defPct ?? 0;
  agg.spdPct += bonus.spdPct ?? 0;
  agg.critRate += bonus.critRate ?? 0;
  agg.critDmg += bonus.critDmg ?? 0;
  agg.acc += bonus.acc ?? 0;
  agg.res += bonus.res ?? 0;
  agg.lifesteal += bonus.lifesteal ?? 0;
  agg.violentChance += bonus.violentChance ?? 0;
  agg.counterChance += bonus.counterChance ?? 0;
}

function addStat(agg: RuneAggregate, stat: RuneStat, value: number) {
  switch (stat) {
    case 'atkFlat':
      agg.atkFlat += value;
      break;
    case 'hpFlat':
      agg.hpFlat += value;
      break;
    case 'defFlat':
      agg.defFlat += value;
      break;
    case 'spdFlat':
      agg.spdFlat += value;
      break;
    case 'atkPct':
      agg.atkPct += value;
      break;
    case 'hpPct':
      agg.hpPct += value;
      break;
    case 'defPct':
      agg.defPct += value;
      break;
    case 'critRate':
      agg.critRate += value;
      break;
    case 'critDmg':
      agg.critDmg += value;
      break;
    case 'acc':
      agg.acc += value;
      break;
    case 'res':
      agg.res += value;
      break;
  }
}

/** 汇总一组符文的词条与套装效果 */
export function aggregateRunes(runes: Rune[]): RuneAggregate {
  const agg = emptyAggregate();
  for (const rune of runes) {
    addStat(agg, rune.main.stat, rune.main.value);
    for (const sub of rune.subs) addStat(agg, sub.stat, sub.value);
    agg.setCounts[rune.setId] = (agg.setCounts[rune.setId] ?? 0) + 1;
  }
  for (const setId of RUNE_SET_ORDER) {
    const count = agg.setCounts[setId] ?? 0;
    if (count < 2) continue;
    const def = RUNE_SETS[setId];
    const lines: string[] = [];
    applyBonus(agg, def.two.bonus);
    lines.push(def.two.desc);
    if (count >= 4 && def.four) {
      applyBonus(agg, def.four.bonus);
      lines.push(def.four.desc);
    }
    agg.activeSets.push({ setId, count, lines });
  }
  // 修正小数误差
  for (const k of ['atkPct', 'hpPct', 'defPct', 'spdPct', 'critRate', 'critDmg', 'acc', 'res', 'lifesteal'] as const) {
    agg[k] = round1(agg[k]);
  }
  return agg;
}

export function countSets(runes: Rune[]): Partial<Record<RuneSetId, number>> {
  const counts: Partial<Record<RuneSetId, number>> = {};
  for (const r of runes) counts[r.setId] = (counts[r.setId] ?? 0) + 1;
  return counts;
}

// ============ 一键配装 ============

const ROLE_WEIGHTS: Record<Role, Partial<Record<RuneStat, number>>> = {
  attack: {
    atkPct: 3.0,
    atkFlat: 0.35,
    critRate: 2.2,
    critDmg: 1.4,
    spdFlat: 1.6,
    hpPct: 0.5,
    defPct: 0.3,
    acc: 0.4,
    res: 0.3,
    hpFlat: 0.02,
    defFlat: 0.1,
  },
  defense: {
    hpPct: 2.2,
    defPct: 2.2,
    spdFlat: 1.5,
    atkPct: 0.6,
    acc: 1.2,
    res: 1.2,
    critRate: 0.5,
    hpFlat: 0.05,
    defFlat: 0.4,
    atkFlat: 0.1,
    critDmg: 0.2,
  },
  support: {
    hpPct: 2.0,
    spdFlat: 2.4,
    defPct: 1.2,
    acc: 1.4,
    res: 0.8,
    atkPct: 0.4,
    critRate: 0.3,
    hpFlat: 0.04,
    defFlat: 0.25,
    critDmg: 0.1,
    atkFlat: 0.08,
  },
  speed: {
    spdFlat: 2.8,
    critRate: 1.6,
    atkPct: 1.5,
    acc: 1.4,
    critDmg: 1.0,
    hpPct: 0.8,
    defPct: 0.6,
    atkFlat: 0.25,
    hpFlat: 0.02,
    defFlat: 0.15,
    res: 0.4,
  },
};

export function scoreRuneForRole(rune: Rune, role: Role, currentCounts: Partial<Record<RuneSetId, number>> = {}): number {
  const w = ROLE_WEIGHTS[role];
  let score = rune.grade * 6 + rune.level * 0.6;
  const add = (stat: RuneStat, value: number) => {
    score += (w[stat] ?? 0.2) * value;
  };
  add(rune.main.stat, rune.main.value);
  for (const s of rune.subs) add(s.stat, s.value);
  // 套装联动加分：鼓励凑齐 2 / 4 件套
  const count = currentCounts[rune.setId] ?? 0;
  const def = RUNE_SETS[rune.setId];
  if (count === 1) {
    score += 26 + (def.four ? 10 : 0);
  } else if (count === 3 && def.four) {
    score += 42;
  } else if (count >= 2) {
    score += 8;
  }
  return score;
}

/** 为一支灵兽挑选当前可用的最优符文（不抢占其他灵兽的符文） */
export function chooseBestRunes(monster: Monster, allRunes: Rune[], role: Role): Record<number, string> {
  const available = allRunes.filter((r) => r.equippedBy === null || r.equippedBy === monster.id);
  const chosen: Record<number, string> = {};
  const counts: Partial<Record<RuneSetId, number>> = {};
  for (let slot = 1; slot <= 6; slot++) {
    const candidates = available.filter((r) => r.slot === slot);
    if (candidates.length === 0) continue;
    let best = candidates[0];
    let bestScore = -Infinity;
    for (const r of candidates) {
      const sc = scoreRuneForRole(r, role, counts);
      if (sc > bestScore) {
        bestScore = sc;
        best = r;
      }
    }
    chosen[slot] = best.id;
    counts[best.setId] = (counts[best.setId] ?? 0) + 1;
  }
  return chosen;
}
