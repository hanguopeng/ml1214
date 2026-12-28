import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BOND_DUST_CAP, BOND_FULL_CODEX, BOND_GOLD_CAP, collectionBonus, nextBondTier, withBonus } from '../src/game/bonds';
import { createInitialState, useGame } from '../src/game/store';
import { SPECIES_LIST } from '../src/data/species';
import { towerFloorReward } from '../src/data/tower';
import { resetClock, setClock } from '../src/game/clock';

const NOW = new Date('2026-12-28T10:00:00').getTime();

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

describe('星契羁绊（图鉴收集加成）', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('档位：每 5 种 +1% 金币/灵兽经验，25 种 +5%，集齐 29 种 +6%；粉尘每 10 种 +1% 封顶 +2%', () => {
    expect(collectionBonus(0)).toEqual({ goldPct: 0, unitExpPct: 0, dustPct: 0 });
    expect(collectionBonus(4)).toEqual({ goldPct: 0, unitExpPct: 0, dustPct: 0 });
    expect(collectionBonus(5)).toEqual({ goldPct: 1, unitExpPct: 1, dustPct: 0 });
    expect(collectionBonus(10)).toEqual({ goldPct: 2, unitExpPct: 2, dustPct: 1 });
    expect(collectionBonus(20)).toEqual({ goldPct: 4, unitExpPct: 4, dustPct: 2 });
    expect(collectionBonus(25)).toEqual({ goldPct: 5, unitExpPct: 5, dustPct: 2 });
    expect(collectionBonus(28)).toEqual({ goldPct: 5, unitExpPct: 5, dustPct: 2 });
    expect(collectionBonus(29)).toEqual({ goldPct: 6, unitExpPct: 6, dustPct: 2 });
    expect(collectionBonus(100)).toEqual({ goldPct: 6, unitExpPct: 6, dustPct: 2 });
    expect(collectionBonus(-3)).toEqual({ goldPct: 0, unitExpPct: 0, dustPct: 0 });
    expect(collectionBonus(NaN)).toEqual({ goldPct: 0, unitExpPct: 0, dustPct: 0 });
    // 上限常量与满档一致，避免后续被随手调大
    expect(collectionBonus(BOND_FULL_CODEX).goldPct).toBe(BOND_GOLD_CAP + 1);
    expect(collectionBonus(BOND_FULL_CODEX).dustPct).toBe(BOND_DUST_CAP);
    expect(BOND_FULL_CODEX).toBe(SPECIES_LIST.length);
  });

  it('withBonus 取整：pct 为 0 或 amount 为 0 时原样返回', () => {
    expect(withBonus(920, 0)).toBe(920);
    expect(withBonus(0, 6)).toBe(0);
    expect(withBonus(920, 2)).toBe(938);
    expect(withBonus(3000, 6)).toBe(3180);
    expect(withBonus(37, 2)).toBe(38);
  });

  it('nextBondTier：给出下一档所需数量与加成，满档返回 null', () => {
    expect(nextBondTier(0)).toEqual({ remain: 5, at: 5, goldPct: 1, dustPct: 0 });
    expect(nextBondTier(5)).toEqual({ remain: 5, at: 10, goldPct: 2, dustPct: 1 });
    expect(nextBondTier(25)).toEqual({ remain: 4, at: 29, goldPct: 6, dustPct: 2 });
    expect(nextBondTier(28)).toEqual({ remain: 1, at: 29, goldPct: 6, dustPct: 2 });
    expect(nextBondTier(29)).toBeNull();
    expect(nextBondTier(35)).toBeNull();
  });

  it('战斗结算：图鉴 4 种无加成，10 种金币 +2%（星塔固定奖励验证），粉尘加成在高层可见', () => {
    const teamId = useGame.getState().monsters[0].id;
    const base = towerFloorReward(1);
    expect(base.gold).toBe(920);

    const r0 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '1', survivors: 4, teamIds: [teamId] })!;
    expect(r0.gold).toBe(920);

    reset();
    useGame.setState({ discovered: SPECIES_LIST.slice(0, 10).map((s) => s.id) });
    const r10 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '1', survivors: 4, teamIds: [teamId] })!;
    expect(r10.gold).toBe(withBonus(920, 2));
    expect(r10.gold).toBe(938);

    // 20 种（+4% 金币 / +2% 粉尘）：星塔 1~20 层累计金币与粉尘都按加成发放
    reset();
    useGame.setState({ discovered: SPECIES_LIST.slice(0, 20).map((s) => s.id) });
    const sumGold = Array.from({ length: 20 }, (_, i) => towerFloorReward(i + 1).gold).reduce((a, b) => a + b, 0);
    const sumDust = Array.from({ length: 20 }, (_, i) => towerFloorReward(i + 1).runeDust).reduce((a, b) => a + b, 0);
    const r20 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '20', survivors: 4, teamIds: [teamId] })!;
    expect(r20.gold).toBe(withBonus(sumGold, 4));
    expect(r20.runeDust).toBe(withBonus(sumDust, 2));
  });

  it('周常档位奖励同样享受加成：满图鉴金币 +6%', () => {
    const r0 = useGame.getState().resolveWeeklyScore(6000);
    expect(r0.newTiers).toEqual([0]);
    expect(r0.reward!.gold).toBe(3000);

    reset();
    useGame.setState({ discovered: SPECIES_LIST.map((s) => s.id) });
    const rFull = useGame.getState().resolveWeeklyScore(6000);
    expect(rFull.reward!.gold).toBe(withBonus(3000, 6));
    expect(rFull.reward!.gold).toBe(3180);
  });
});
