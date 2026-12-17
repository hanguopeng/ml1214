import { describe, expect, it } from 'vitest';
import { addMonsterExp, computeStats, maxLevelOf } from '../src/game/stats';
import { addPlayerExp, calcStars, computeStaminaRegen, grantTeamExp, msToNextStamina } from '../src/game/progression';
import { getSpecies } from '../src/data/species';
import { mulberry32 } from '../src/game/rng';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import type { Monster, Rune } from '../src/game/types';
import { UNIT_EXP_NEED, maxStamina } from '../src/game/constants';

const monster = (over: Partial<Monster> = {}): Monster => ({
  id: 'm1',
  speciesId: 'chiyan',
  star: 2,
  level: 1,
  exp: 0,
  runes: {},
  locked: false,
  createdAt: 0,
  ...over,
});

describe('成长与体力', () => {
  it('灵兽经验升级不会超过星级等级上限，多余经验作废', () => {
    let m = monster();
    const r1 = addMonsterExp(m, 10000);
    expect(r1.monster.level).toBe(10);
    expect(r1.monster.exp).toBe(0);
    expect(r1.levelsGained).toBe(9);
    expect(r1.wasted).toBe(true);
    const r2 = addMonsterExp(r1.monster, 500);
    expect(r2.levelsGained).toBe(0);
    expect(r2.wasted).toBe(true);
    m = r1.monster;
    expect(maxLevelOf(m.star)).toBe(10);
  });

  it('升星后等级上限提升 5 级，基础属性随星级成长', () => {
    const sp = getSpecies('chiyan');
    const a = computeStats(sp, 4, 10, []);
    const b = computeStats(sp, 5, 10, []);
    expect(b.hp).toBeGreaterThan(a.hp);
    expect(b.atk).toBeGreaterThan(a.atk);
    expect(maxLevelOf(4)).toBe(20);
    expect(maxLevelOf(5)).toBe(25);
    expect(maxLevelOf(6)).toBe(30);
  });

  it('符文属性正确计入面板', () => {
    const sp = getSpecies('chiyan');
    const rng = mulberry32(5);
    let r: Rune = generateRune('fatal', 1, 3, rng, 'x');
    const base = computeStats(sp, 4, 10, []);
    const withRune = computeStats(sp, 4, 10, [r]);
    expect(withRune.atk).toBeGreaterThan(base.atk);
    // 4 件猛攻 + 2 件守护
    const runes: Rune[] = [];
    for (const slot of [1, 2, 3, 4]) runes.push(generateRune('fatal', slot, 3, rng, `f${slot}`));
    for (const slot of [5, 6]) runes.push(generateRune('guard', slot, 3, rng, `g${slot}`));
    const full = computeStats(sp, 4, 10, runes);
    expect(full.setCounts.fatal).toBe(4);
    expect(full.atk).toBeGreaterThan(base.atk * 1.3);
    expect(full.hp).toBeGreaterThan(base.hp * 1.1);
    void r;
  });

  it('玩家经验可连续升级并返还体力', () => {
    const out = addPlayerExp(1, 0, 5000);
    expect(out.level).toBeGreaterThan(1);
    expect(out.levelsGained).toBe(out.level - 1);
    expect(out.staminaGain).toBe(out.levelsGained * 30);
  });

  it('星级评价：4 人存活 3 星，2-3 人 2 星，1 人 1 星', () => {
    expect(calcStars(4, 4)).toBe(3);
    expect(calcStars(3, 4)).toBe(2);
    expect(calcStars(2, 4)).toBe(2);
    expect(calcStars(1, 4)).toBe(1);
    expect(calcStars(0, 4)).toBe(0);
  });

  it('体力恢复按时间累积，不会超过上限', () => {
    const now = 1_000_000;
    const cap = maxStamina(1);
    const r1 = computeStaminaRegen(50, 1, now, now + 60_000 * 5 + 10, 60_000);
    expect(r1.stamina).toBe(55);
    expect(r1.ts).toBe(now + 5 * 60_000);
    const r2 = computeStaminaRegen(cap - 2, 1, now, now + 60_000 * 10, 60_000);
    expect(r2.stamina).toBe(cap);
    expect(r2.ts).toBe(now + 2 * 60_000);
    expect(msToNextStamina(cap, 1, now, now + 1000, 60_000)).toBe(0);
  });

  it('队伍经验会同时发放给狗粮', () => {
    const a = monster({ id: 'a', star: 4, level: 10 });
    const fodder = monster({ id: 'f', star: 2, level: 1 });
    const out = grantTeamExp([a, fodder], ['a', 'f'], UNIT_EXP_NEED(1));
    expect(out.monsters.find((m) => m.id === 'f')!.level).toBe(2);
    expect(out.levelUps.some((l) => l.monsterId === 'f')).toBe(true);
  });
});
