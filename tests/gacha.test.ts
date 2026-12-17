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
});
