import type { ComputedStats, Monster, Rune, RuneSetId, Species } from './types';
import { AWAKEN_STAT_PCT, LEVEL_CAP, LEVEL_MULT, STAR_MULT, UNIT_EXP_NEED } from './constants';
import { aggregateRunes } from './runes';
import { clamp } from './rng';

export interface BaseComputedStats {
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
}

/** 计算一只灵兽的最终面板（基础 × 星级 × 等级 + 符文 + 套装；已觉醒生命/攻击/防御 +8%） */
export function computeStats(
  species: Species,
  star: number,
  level: number,
  runes: Rune[],
  awakened = false
): ComputedStats {
  const agg = aggregateRunes(runes);
  const sm = STAR_MULT(star);
  const lm = LEVEL_MULT(level);
  const baseHp = species.base.hp * sm * lm;
  const baseAtk = species.base.atk * sm * lm;
  const baseDef = species.base.def * sm * lm;
  const baseSpd = species.base.spd * (1 + 0.01 * (star - 2)); // 速度随星级小幅成长

  const aw = awakened ? 1 + AWAKEN_STAT_PCT : 1;
  const hp = Math.round((baseHp * (1 + agg.hpPct / 100) + agg.hpFlat) * aw);
  const atk = Math.round((baseAtk * (1 + agg.atkPct / 100) + agg.atkFlat) * aw);
  const def = Math.round((baseDef * (1 + agg.defPct / 100) + agg.defFlat) * aw);
  const spd = Math.round(baseSpd * (1 + agg.spdPct / 100) + agg.spdFlat);
  const critRate = clamp(10 + agg.critRate, 0, 100);
  const critDmg = 50 + agg.critDmg;
  const acc = clamp(agg.acc, 0, 100);
  const res = clamp(15 + agg.res, 0, 100);
  const lifesteal = agg.lifesteal / 100;
  const violentChance = agg.violentChance / 100;
  const counterChance = agg.counterChance / 100;

  const power = Math.round(
    hp * 0.12 +
      atk * 2.6 +
      def * 1.9 +
      spd * 4 +
      critRate * 9 +
      critDmg * 4 +
      acc * 2 +
      res * 2 +
      lifesteal * 100 * 2.5 +
      violentChance * 100 * 4 +
      counterChance * 100 * 3
  );

  return {
    hp,
    atk,
    def,
    spd,
    critRate,
    critDmg,
    acc,
    res,
    lifesteal,
    violentChance,
    counterChance,
    setCounts: agg.setCounts,
    activeSets: agg.activeSets,
    power,
  };
}

export function runesOfMonster(monster: Monster, allRunes: Rune[]): Rune[] {
  const ids = new Set(Object.values(monster.runes));
  return allRunes.filter((r) => ids.has(r.id));
}

export function computeMonsterStats(monster: Monster, species: Species, allRunes: Rune[]): ComputedStats {
  return computeStats(species, monster.star, monster.level, runesOfMonster(monster, allRunes), !!monster.awakened);
}

/** 仅计算基础面板（种族基础 × 星级 × 等级，不含符文与套装） */
export function computeBaseStats(species: Species, star: number, level: number): ComputedStats {
  return computeStats(species, star, level, []);
}

export function maxLevelOf(star: number): number {
  return LEVEL_CAP[star] ?? star * 5;
}

export function expToNext(monster: Pick<Monster, 'star' | 'level'>): number {
  const cap = maxLevelOf(monster.star);
  if (monster.level >= cap) return 0;
  return UNIT_EXP_NEED(monster.level);
}

export interface LevelUpOutcome {
  monster: Monster;
  levelsGained: number;
  expGained: number;
  wasted: boolean;
}

/** 给灵兽增加经验并处理升级（不超过当前星级等级上限） */
export function addMonsterExp(monster: Monster, amount: number): LevelUpOutcome {
  const cap = maxLevelOf(monster.star);
  if (monster.level >= cap || amount <= 0) {
    return { monster: { ...monster }, levelsGained: 0, expGained: 0, wasted: amount > 0 };
  }
  let level = monster.level;
  let exp = monster.exp + amount;
  let levelsGained = 0;
  while (level < cap) {
    const need = UNIT_EXP_NEED(level);
    if (exp < need) break;
    exp -= need;
    level++;
    levelsGained++;
  }
  let wasted = false;
  if (level >= cap) {
    level = cap;
    if (exp > 0) wasted = true;
    exp = 0;
  }
  return {
    monster: { ...monster, level, exp },
    levelsGained,
    expGained: amount,
    wasted,
  };
}

/** 星级提升后的属性对比（用于升星界面预览） */
export function previewStarUp(
  species: Species,
  monster: Monster,
  runes: Rune[]
): { before: ComputedStats; after: ComputedStats; capBefore: number; capAfter: number } {
  const before = computeStats(species, monster.star, monster.level, runes);
  const after = computeStats(species, Math.min(6, monster.star + 1), monster.level, runes);
  return {
    before,
    after,
    capBefore: maxLevelOf(monster.star),
    capAfter: maxLevelOf(Math.min(6, monster.star + 1)),
  };
}

export function setCountLabel(setId: RuneSetId, count: number): string {
  return `${setId}:${count}`;
}
