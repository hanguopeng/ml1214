import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/game/rng';
import { performGacha } from '../src/game/gacha';
import { GACHA_PITY } from '../src/game/constants';
import { SUMMON_POOL } from '../src/data/species';

function seqIds() {
  let n = 0;
  return (prefix: string) => `${prefix}_${++n}`;
}

describe('召唤系统', () => {
  it('单抽概率与卡池对应，NEW 标记正确', () => {
    const rng = mulberry32(123);
    const out = performGacha(1, 0, ['chiyan'], rng, 1000, seqIds());
    expect(out.results.length).toBe(1);
    const r = out.results[0];
    expect(SUMMON_POOL[r.rarity]).toContain(r.speciesId);
    expect(r.isNew).toBe(r.speciesId !== 'chiyan');
    expect(out.monsters[0].star).toBe(r.rarity);
    expect(out.monsters[0].level).toBe(1);
  });

  it('十连必得至少一只 4★ 以上', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = mulberry32(seed);
      const out = performGacha(10, 0, [], rng, 1000, seqIds());
      expect(out.results.length).toBe(10);
      expect(out.results.some((r) => r.rarity >= 4)).toBe(true);
    }
  });

  it('60 抽保底 5★：第 60 抽必出 5★', () => {
    // 使用一个不会自然出 5★ 的序列：每次 rng 返回 0.99（落在 2★ 区间），但保底强制 5★
    let calls = 0;
    const fakeRng = () => {
      calls++;
      // 稀有度判定时给 0.99；选取物种时给 0.0
      return calls % 2 === 1 ? 0.99 : 0;
    };
    const out = performGacha(1, GACHA_PITY - 1, [], fakeRng, 1000, seqIds());
    expect(out.results[0].rarity).toBe(5);
    expect(out.pityAfter).toBe(0);
  });

  it('连续 1000 抽的 5★ 实际概率接近 5% 且不低于保底水平', () => {
    const rng = mulberry32(2026);
    let pity = 0;
    let fives = 0;
    for (let i = 0; i < 1000; i++) {
      const out = performGacha(1, pity, [], rng, 1000, seqIds());
      pity = out.pityAfter;
      if (out.results[0].rarity === 5) fives++;
      expect(pity).toBeLessThan(GACHA_PITY);
    }
    expect(fives).toBeGreaterThan(45);
    expect(fives).toBeLessThan(90);
  });

  it('首十连新手保底：必出至少一只 5★，且不计入也不重置 60 抽保底', () => {
    // 不会自然出 5★ 的序列：稀有度判定给 0.99（2★ 区间），其余取值给 0
    let calls = 0;
    const noFiveRng = () => (++calls % 2 === 1 ? 0.99 : 0);
    const out = performGacha(10, 30, [], noFiveRng, 1000, seqIds(), { firstTenPull: true });
    expect(out.results.length).toBe(10);
    expect(out.results.filter((r) => r.rarity === 5).length).toBe(1);
    expect(out.monsters.some((m) => m.star === 5)).toBe(true);
    // 新手保底独立于 60 抽保底：pity 仍按本次 10 抽自然累计（30 + 10 = 40），不被清零
    expect(out.pityAfter).toBe(40);
  });

  it('首十连新手保底：多种子必出 5★，且只影响本来无 5★ 的十连', () => {
    let naturallyWithoutFive = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const plain = performGacha(10, 0, [], mulberry32(seed), 1000, seqIds());
      if (!plain.results.some((r) => r.rarity === 5)) naturallyWithoutFive++;
      const guaranteed = performGacha(10, 0, [], mulberry32(seed), 1000, seqIds(), { firstTenPull: true });
      expect(guaranteed.results.some((r) => r.rarity === 5)).toBe(true);
      expect(guaranteed.results.length).toBe(10);
      expect(guaranteed.monsters.length).toBe(10);
    }
    // 约六成十连本来没有 5★，首十连保底正好覆盖这部分玩家
    expect(naturallyWithoutFive).toBeGreaterThan(100);
    expect(naturallyWithoutFive).toBeLessThan(250);
  });

  it('第二次十连起不再强制 5★（仅首次十连触发）', () => {
    let calls = 0;
    const noFiveRng = () => (++calls % 2 === 1 ? 0.99 : 0);
    const second = performGacha(10, 10, [], noFiveRng, 1000, seqIds(), { firstTenPull: false });
    expect(second.results.some((r) => r.rarity === 5)).toBe(false);
    expect(second.results.some((r) => r.rarity >= 4)).toBe(true); // 十连 4★ 保底仍在
    expect(second.pityAfter).toBe(20);
  });
});
