import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/game/rng';
import {
  aggregateRunes,
  chooseBestRunes,
  generateRune,
  mainValueAtLevel,
  upgradeCost,
  upgradeRuneMax,
  upgradeRuneOnce,
  MAX_RUNE_LEVEL,
} from '../src/game/runes';
import type { Monster, Rune } from '../src/game/types';

function leveled(setId: Rune['setId'], slot: number, grade: number, level: number, seed = 1): Rune {
  const rng = mulberry32(seed);
  let rune = generateRune(setId, slot, grade, rng, `r_${seed}`);
  for (let i = 0; i < level; i++) {
    const res = upgradeRuneOnce(rune, rng);
    if (res) rune = res.rune;
  }
  return rune;
}

describe('符文系统', () => {
  it('生成符文时主属性与槽位匹配，副属性不重复且不与主属性冲突', () => {
    const rng = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const slot = (i % 6) + 1;
      const r = generateRune('fatal', slot, (i % 6) + 1, rng);
      expect(r.slot).toBe(slot);
      expect(r.level).toBe(0);
      expect(r.equippedBy).toBeNull();
      if (slot === 1) expect(r.main.stat).toBe('atkFlat');
      if (slot === 2) expect(r.main.stat).toBe('spdFlat');
      if (slot === 3) expect(r.main.stat).toBe('defFlat');
      if (slot === 5) expect(r.main.stat).toBe('hpFlat');
      const stats = r.subs.map((s) => s.stat);
      expect(new Set(stats).size).toBe(stats.length);
      expect(stats).not.toContain(r.main.stat);
      expect(r.subs.length).toBeLessThanOrEqual(4);
    }
  });

  it('新套装「破军 / 圣佑」按 2 件 / 4 件叠加复合词条', () => {
    // 仅统计套装加成：总面板 = 符文自身主/副词条 + 套装加成
    const own = (runes: Rune[], stat: Rune['main']['stat']) =>
      runes.reduce(
        (a, r) =>
          a +
          (r.main.stat === stat ? r.main.value : 0) +
          r.subs.filter((s) => s.stat === stat).reduce((x, s) => x + s.value, 0),
        0
      );
    const round1 = (n: number) => Number(n.toFixed(1));

    const breaker4 = [1, 2, 3, 4].map((s) => leveled('breaker', s, 5, 0, s + 30));
    const bagg = aggregateRunes(breaker4);
    expect(bagg.atkPct).toBe(round1(own(breaker4, 'atkPct') + 22)); // 10 + 12
    expect(bagg.critRate).toBe(round1(own(breaker4, 'critRate') + 8));
    expect(bagg.critDmg).toBe(round1(own(breaker4, 'critDmg') + 30));
    expect(bagg.activeSets.find((s) => s.setId === 'breaker')?.lines).toEqual([
      '攻击力 +10%、暴击率 +8%',
      '攻击力 +12%、暴击伤害 +30%',
    ]);

    const aegis2 = [1, 2].map((s) => leveled('aegis', s, 5, 0, s + 40));
    const aagg = aggregateRunes(aegis2);
    expect(aagg.hpPct).toBe(round1(own(aegis2, 'hpPct') + 10));
    expect(aagg.res).toBe(round1(own(aegis2, 'res') + 15));
    expect(aagg.defPct).toBe(round1(own(aegis2, 'defPct'))); // 2 件套不触发防御加成
    expect(aagg.activeSets.find((s) => s.setId === 'aegis')?.lines).toEqual(['生命 +10%、效果抵抗 +15%']);
  });

  it('强化每 3 级提升一次副属性，+15 满级后不可再强化', () => {
    const rng = mulberry32(7);
    let rune = generateRune('blade', 4, 5, rng, 'test');
    const beforeSubs = rune.subs.length;
    const res = upgradeRuneMax(rune, 10_000_000, rng);
    rune = res.rune;
    expect(rune.level).toBe(15);
    expect(res.levelsGained).toBe(15);
    expect(res.levels).toEqual([3, 6, 9, 12, 15]);
    expect(res.rolls.length).toBe(5);
    expect(rune.subs.length).toBeGreaterThanOrEqual(beforeSubs);
    expect(rune.subs.length).toBeLessThanOrEqual(4);
    expect(rune.main.value).toBe(mainValueAtLevel(rune.main.base, 15, rune.main.stat));
    expect(upgradeRuneOnce(rune, rng)).toBeNull();
  });

  it('金币不足时自动强化会停在可负担的等级', () => {
    const rng = mulberry32(9);
    const rune = generateRune('fatal', 1, 3, rng, 'poor');
    const costOne = upgradeCost(rune);
    const res = upgradeRuneMax(rune, costOne, rng);
    expect(res.levelsGained).toBe(1);
    expect(res.spent).toBe(costOne);
  });

  it('套装效果按 2 件 / 4 件生效', () => {
    const fatal4 = [1, 2, 3, 4].map((s) => leveled('fatal', s, 3, 0, s));
    const guard2 = [5, 6].map((s) => leveled('guard', s, 3, 0, s + 10));
    const agg = aggregateRunes([...fatal4, ...guard2]);
    expect(agg.atkPct).toBe(40); // 15 + 25
    expect(agg.hpPct).toBeGreaterThanOrEqual(15);
    expect(agg.activeSets.find((s) => s.setId === 'guard')?.lines).toEqual(['生命 +15%']);
    expect(agg.setCounts.fatal).toBe(4);
    expect(agg.setCounts.guard).toBe(2);
    expect(agg.activeSets.find((s) => s.setId === 'fatal')?.lines.length).toBe(2);

    const violent = [1, 2, 3, 4].map((s) => leveled('violent', s, 3, 0, s + 20));
    const vagg = aggregateRunes(violent);
    expect(vagg.violentChance).toBe(20);
    expect(vagg.atkPct).toBeGreaterThanOrEqual(8);
    expect(vagg.activeSets.find((s) => s.setId === 'violent')?.lines).toEqual(['攻击力 +8%', '行动后 20% 概率获得额外回合']);

    const revenge = [1, 2, 3, 4].map((s) => leveled('revenge', s, 3, 0, s + 30));
    expect(aggregateRunes(revenge).counterChance).toBe(15);
  });

  it('一键配装不会抢占其他灵兽的符文，并优先选择更高评分', () => {
    const low = leveled('fatal', 1, 2, 0, 1);
    const high = leveled('fatal', 1, 6, 12, 2);
    const stolen = leveled('fatal', 2, 5, 6, 3);
    stolen.equippedBy = 'other';
    const monster: Monster = {
      id: 'me',
      speciesId: 'chiyan',
      star: 4,
      level: 10,
      exp: 0,
      runes: {},
      locked: false,
      createdAt: 0,
    };
    const chosen = chooseBestRunes(monster, [low, high, stolen], 'attack');
    expect(chosen[1]).toBe(high.id);
    expect(chosen[2]).toBeUndefined();
  });
});
