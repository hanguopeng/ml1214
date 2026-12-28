import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkinView,
  createInitialState,
  isTowerFloorUnlocked,
  isWeeklyUnlocked,
  useGame,
  weeklyView,
} from '../src/game/store';
import { CHECKIN_REWARDS } from '../src/data/checkin';
import { TOWER_FLOORS, getTowerFloor } from '../src/data/towerFloors';
import { WEEKLY_SCORE_TIERS, towerFloorReward } from '../src/data/tower';
import { CHECKIN_DAYS, TOWER_MAX_FLOOR, WEEKLY_MAX_TURNS, maxStamina, weekKeyStr } from '../src/game/constants';
import { getBattleDef } from '../src/game/battle/defs';
import { buildAllyUnits, buildEnemyWaves } from '../src/game/battle/units';
import { simulateBattle, weeklyDamageScore } from '../src/game/battle/simulate';
import {
  MAX_REFORGE_COUNT,
  generateRune,
  reforgeCost,
  reforgeRuneSub,
  runeDismantleDust,
  upgradeRuneOnce,
} from '../src/game/runes';
import { mulberry32 } from '../src/game/rng';
import { resetClock, setClock } from '../src/game/clock';
import { getSpecies, SPECIES_MAP } from '../src/data/species';
import type { EnemySpec, Monster, Role, Rune, RuneSetId } from '../src/game/types';

const NOW = new Date('2026-12-16T10:00:00').getTime();
const DAY = 24 * 60 * 60 * 1000;

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

// ==================== 重铸 / 分解 / 锁定 ====================

function makeRune(over: Partial<Rune> = {}): Rune {
  return {
    id: 'r_test',
    setId: 'fatal',
    slot: 1,
    grade: 4,
    level: 6,
    main: { stat: 'atkPct', base: 0.1, value: 0.16 },
    subs: [
      { stat: 'hpPct', value: 5.1 },
      { stat: 'critRate', value: 4.2 },
      { stat: 'spdFlat', value: 6 },
    ],
    equippedBy: null,
    reforgeCount: 0,
    locked: false,
    ...over,
  };
}

describe('符文定向重铸（纯函数）', () => {
  it('重铸费用随次数递增（×1.0 → ×2.0），满 5 次返回 null', () => {
    const c0 = reforgeCost({ grade: 4, reforgeCount: 0 })!;
    expect(c0).toEqual({ gold: 8000, dust: 40, multiplier: 1 });
    const c1 = reforgeCost({ grade: 4, reforgeCount: 1 })!;
    expect(c1.multiplier).toBe(1.25);
    expect(c1.gold).toBe(10000);
    expect(c1.dust).toBe(50);
    const c4 = reforgeCost({ grade: 4, reforgeCount: 4 })!;
    expect(c4.multiplier).toBe(2);
    expect(c4.gold).toBe(16000);
    expect(c4.dust).toBe(80);
    expect(reforgeCost({ grade: 4, reforgeCount: 5 })).toBeNull();
    expect(MAX_REFORGE_COUNT).toBe(5);
  });

  it('只重掷指定下标副属性：主属性 / 其它副属性 / 等级 / 星级不变，且不与已有属性重复', () => {
    const rune = makeRune();
    for (let seed = 1; seed <= 30; seed++) {
      const res = reforgeRuneSub(rune, 1, mulberry32(seed))!;
      expect(res).not.toBeNull();
      expect(res.subIndex).toBe(1);
      expect(res.rune.main).toEqual(rune.main);
      expect(res.rune.level).toBe(rune.level);
      expect(res.rune.grade).toBe(rune.grade);
      expect(res.rune.setId).toBe(rune.setId);
      expect(res.rune.slot).toBe(rune.slot);
      expect(res.rune.subs[0]).toEqual(rune.subs[0]);
      expect(res.rune.subs[2]).toEqual(rune.subs[2]);
      expect(res.rune.subs[1]).toEqual(res.after);
      expect(res.rune.reforgeCount).toBe(1);
      // 新词条不能与主属性或其它副属性重复
      const used = new Set([rune.main.stat, rune.subs[0].stat, rune.subs[2].stat]);
      expect(used.has(res.after.stat)).toBe(false);
      expect(res.after.value).toBeGreaterThan(0);
      expect(res.before).toEqual(rune.subs[1]);
      // 原对象不可变
      expect(rune.subs[1]).toEqual({ stat: 'critRate', value: 4.2 });
    }
  });

  it('非法下标 / 已满 5 次返回 null', () => {
    const rune = makeRune();
    expect(reforgeRuneSub(rune, -1, mulberry32(1))).toBeNull();
    expect(reforgeRuneSub(rune, 3, mulberry32(1))).toBeNull();
    expect(reforgeRuneSub(makeRune({ reforgeCount: 5 }), 0, mulberry32(1))).toBeNull();
  });

  it('分解粉尘表：1~6★ → 1/2/5/12/30/70', () => {
    expect([1, 2, 3, 4, 5, 6].map((g) => runeDismantleDust({ grade: g }))).toEqual([1, 2, 5, 12, 30, 70]);
  });
});

describe('符文重铸 / 分解 / 锁定（store）', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('reforgeRune 扣金币与粉尘，只改指定副属性，次数 +1', () => {
    const rune = makeRune({ id: 'r1' });
    const base = useGame.getState();
    useGame.setState({
      runes: [rune],
      resources: { ...base.resources, gold: 50000, runeDust: 100 },
    });
    const cost = reforgeCost(rune)!;
    const out = useGame.getState().reforgeRune('r1', 0)!;
    expect(out).not.toBeNull();
    expect(out.subIndex).toBe(0);
    const s = useGame.getState();
    expect(s.resources.gold).toBe(50000 - cost.gold);
    expect(s.resources.runeDust).toBe(100 - cost.dust);
    const next = s.runes.find((r) => r.id === 'r1')!;
    expect(next.reforgeCount).toBe(1);
    expect(next.subs[0]).toEqual(out.after);
    expect(next.subs[1]).toEqual(rune.subs[1]);
    expect(next.subs[2]).toEqual(rune.subs[2]);
    expect(next.main).toEqual(rune.main);
  });

  it('金币或粉尘不足、已满 5 次、非法下标时重铸失败且不扣资源', () => {
    const rune = makeRune({ id: 'r1' });
    const base = useGame.getState();
    useGame.setState({ runes: [rune], resources: { ...base.resources, gold: 50000, runeDust: 5 } });
    const before = useGame.getState();
    expect(useGame.getState().reforgeRune('r1', 0)).toBeNull();
    expect(useGame.getState().resources).toEqual(before.resources);
    expect(useGame.getState().runes[0]).toEqual(rune);

    useGame.setState({ resources: { ...base.resources, gold: 100, runeDust: 100 } });
    expect(useGame.getState().reforgeRune('r1', 0)).toBeNull();
    expect(useGame.getState().runes[0]).toEqual(rune);

    useGame.setState({ resources: { ...base.resources, gold: 999999, runeDust: 999 } });
    expect(useGame.getState().reforgeRune('r1', 9)).toBeNull();

    useGame.setState({ runes: [makeRune({ id: 'r1', reforgeCount: 5 })] });
    expect(useGame.getState().reforgeRune('r1', 0)).toBeNull();
  });

  it('同一枚符文最多重铸 5 次，第 6 次失败', () => {
    const rune = makeRune({ id: 'r1' });
    const base = useGame.getState();
    useGame.setState({ runes: [rune], resources: { ...base.resources, gold: 999999, runeDust: 999 } });
    for (let i = 0; i < 5; i++) {
      expect(useGame.getState().reforgeRune('r1', 0)).not.toBeNull();
    }
    const s = useGame.getState();
    expect(s.runes[0].reforgeCount).toBe(5);
    const gold5 = s.resources.gold;
    const dust5 = s.resources.runeDust;
    expect(useGame.getState().reforgeRune('r1', 0)).toBeNull();
    expect(useGame.getState().resources.gold).toBe(gold5);
    expect(useGame.getState().resources.runeDust).toBe(dust5);
  });

  it('分解符文获得粉尘；已装备或已锁定的符文不可分解', () => {
    const r1 = makeRune({ id: 'r1', grade: 4 });
    const r2 = makeRune({ id: 'r2', grade: 5, equippedBy: 'm1' });
    const r3 = makeRune({ id: 'r3', grade: 6, locked: true });
    const base = useGame.getState();
    useGame.setState({ runes: [r1, r2, r3], resources: { ...base.resources, runeDust: 10 } });

    expect(useGame.getState().dismantleRune('r2')).toBeNull();
    expect(useGame.getState().dismantleRune('r3')).toBeNull();
    expect(useGame.getState().dismantleRune('nope')).toBeNull();
    expect(useGame.getState().resources.runeDust).toBe(10);

    const res = useGame.getState().dismantleRune('r1')!;
    expect(res.dust).toBe(12);
    const s = useGame.getState();
    expect(s.resources.runeDust).toBe(22);
    expect(s.runes.map((r) => r.id)).toEqual(['r2', 'r3']);
  });

  it('dismantleLowRunes 只分解未装备未锁定的 1~3★，跳过 4★+ / 已装备 / 已锁定', () => {
    const base = useGame.getState();
    const runes: Rune[] = [
      makeRune({ id: 'a', grade: 1 }),
      makeRune({ id: 'b', grade: 2 }),
      makeRune({ id: 'c', grade: 3 }),
      makeRune({ id: 'd', grade: 4 }),
      makeRune({ id: 'e', grade: 2, equippedBy: 'm1' }),
      makeRune({ id: 'f', grade: 3, locked: true }),
    ];
    useGame.setState({ runes, resources: { ...base.resources, runeDust: 0 } });
    const out = useGame.getState().dismantleLowRunes();
    expect(out).toEqual({ count: 3, dust: 1 + 2 + 5 });
    const s = useGame.getState();
    expect(s.resources.runeDust).toBe(8);
    expect(s.runes.map((r) => r.id)).toEqual(['d', 'e', 'f']);
    // 再调用一次没有可分解的
    expect(useGame.getState().dismantleLowRunes()).toEqual({ count: 0, dust: 0 });
  });

  it('锁定符文：不可出售、不被整理清理；解锁后恢复', () => {
    const base = useGame.getState();
    const runes: Rune[] = [
      makeRune({ id: 'a', grade: 2, locked: true }),
      makeRune({ id: 'b', grade: 2 }),
    ];
    useGame.setState({ runes, resources: { ...base.resources, gold: 0 } });
    expect(useGame.getState().sellRune('a')).toBe(0);
    const res = useGame.getState().cleanupRunes();
    expect(res.count).toBe(1);
    expect(useGame.getState().runes.map((r) => r.id)).toEqual(['a']);

    // 解锁后可以出售
    const lockedNow = useGame.getState().toggleRuneLock('a');
    expect(lockedNow).toBe(false);
    expect(useGame.getState().runes[0].locked).toBe(false);
    expect(useGame.getState().sellRune('a')).toBeGreaterThan(0);
    expect(useGame.getState().runes).toHaveLength(0);
  });
});

// ==================== 签到 ====================

describe('7 日累计签到', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('奖励只含体力 / 金币 / 灵露 / 符文粉尘，不含卷轴与钻石', () => {
    expect(CHECKIN_REWARDS).toHaveLength(CHECKIN_DAYS);
    expect(CHECKIN_REWARDS.map((r) => r.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const r of CHECKIN_REWARDS) {
      const raw = r.reward as Record<string, unknown>;
      expect(raw.scrolls).toBeUndefined();
      expect(raw.gems).toBeUndefined();
      const total = Object.values(r.reward).reduce((s, x) => s + (x ?? 0), 0);
      expect(total).toBeGreaterThan(0);
    }
    // 第 5~7 天含符文粉尘
    expect(CHECKIN_REWARDS[4].reward.runeDust).toBeGreaterThan(0);
    expect(CHECKIN_REWARDS[5].reward.runeDust).toBeGreaterThan(0);
    expect(CHECKIN_REWARDS[6].reward.runeDust).toBeGreaterThan(0);
  });

  it('初始状态可签到；同日不可重复领取', () => {
    const v0 = checkinView({ checkin: useGame.getState().checkin }, NOW);
    expect(v0.totalDays).toBe(0);
    expect(v0.canClaim).toBe(true);
    expect(v0.nextDay).toBe(1);
    expect(v0.days[0].current).toBe(true);
    expect(v0.days[0].claimed).toBe(false);

    const s0 = useGame.getState();
    const gold0 = s0.resources.gold;
    const potion0 = s0.items.potionSmall;
    const out = useGame.getState().claimCheckin()!;
    expect(out.day).toBe(1);
    expect(out.totalDays).toBe(1);
    const s1 = useGame.getState();
    expect(s1.checkin.totalDays).toBe(1);
    expect(s1.checkin.lastDate).toBe('2026-12-16');
    expect(s1.checkin.claimed).toEqual([1]);
    expect(s1.resources.gold).toBe(gold0 + 3000);
    expect(s1.items.potionSmall).toBe(potion0 + 3);

    const gold1 = s1.resources.gold;
    expect(useGame.getState().claimCheckin()).toBeNull();
    expect(useGame.getState().resources.gold).toBe(gold1);
    const v1 = checkinView({ checkin: useGame.getState().checkin }, NOW);
    expect(v1.canClaim).toBe(false);
    expect(v1.nextDay).toBe(2);
    expect(v1.days[0].claimed).toBe(true);
    expect(v1.days[1].current).toBe(true);
  });

  it('连续 7 天领取全部奖励；第 8 天不可再领；不发卷轴与钻石', () => {
    const s0 = useGame.getState();
    const scrolls0 = s0.resources.scrolls;
    const gems0 = s0.resources.gems;
    const dust0 = s0.resources.runeDust;
    let expectedGold = 0;
    let expectedDust = 0;
    for (let d = 0; d < 7; d++) {
      setClock(() => NOW + d * DAY);
      const out = useGame.getState().claimCheckin();
      expect(out, `第 ${d + 1} 天应可签到`).not.toBeNull();
      expect(out!.day).toBe(d + 1);
      expectedGold += CHECKIN_REWARDS[d].reward.gold ?? 0;
      expectedDust += CHECKIN_REWARDS[d].reward.runeDust ?? 0;
    }
    const s7 = useGame.getState();
    expect(s7.checkin.totalDays).toBe(7);
    expect(s7.checkin.claimed).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(s7.resources.gold).toBe(s0.resources.gold + expectedGold);
    expect(s7.resources.runeDust).toBe(dust0 + expectedDust);
    expect(s7.resources.scrolls).toBe(scrolls0);
    expect(s7.resources.gems).toBe(gems0);

    setClock(() => NOW + 7 * DAY);
    expect(useGame.getState().claimCheckin()).toBeNull();
    const v = checkinView({ checkin: useGame.getState().checkin }, NOW + 7 * DAY);
    expect(v.canClaim).toBe(false);
    expect(v.nextDay).toBe(0);
    expect(v.days.every((d) => d.claimed)).toBe(true);
  });

  it('断签不清零：隔天签到累计天数继续 +1；体力奖励按上限封顶', () => {
    setClock(() => NOW);
    expect(useGame.getState().claimCheckin()!.day).toBe(1);
    // 跳过两天（断签），第 4 天再签 → 第 2 天奖励
    setClock(() => NOW + 3 * DAY);
    const s = useGame.getState();
    const cap = maxStamina(s.player.level);
    useGame.setState({ resources: { ...s.resources, stamina: cap } });
    const out = useGame.getState().claimCheckin()!;
    expect(out.day).toBe(2);
    expect(out.reward.reward.stamina).toBe(30);
    expect(useGame.getState().checkin.totalDays).toBe(2);
    expect(useGame.getState().resources.stamina).toBe(cap);

    // 第 3 天奖励不含体力：领取时只做自然恢复（不超过上限），不会额外 +体力
    setClock(() => NOW + 4 * DAY);
    const s2 = useGame.getState();
    useGame.setState({ resources: { ...s2.resources, stamina: 50 } });
    const out3 = useGame.getState().claimCheckin()!;
    expect(out3.day).toBe(3);
    expect(out3.reward.reward.stamina).toBeUndefined();
    const staminaAfter = useGame.getState().resources.stamina;
    expect(staminaAfter).toBeLessThanOrEqual(maxStamina(s2.player.level));
    expect(staminaAfter).toBeGreaterThanOrEqual(50);
  });
});

// ==================== 星塔 / 周常（store） ====================

describe('星塔与周常（store）', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('层解锁与周常解锁条件', () => {
    expect(isTowerFloorUnlocked({ tower: { bestFloor: 0, weekKey: 'x', weekCleared: 0 } }, 1)).toBe(true);
    expect(isTowerFloorUnlocked({ tower: { bestFloor: 0, weekKey: 'x', weekCleared: 0 } }, 2)).toBe(false);
    expect(isTowerFloorUnlocked({ tower: { bestFloor: 4, weekKey: 'x', weekCleared: 0 } }, 5)).toBe(true);
    expect(isTowerFloorUnlocked({ tower: { bestFloor: 4, weekKey: 'x', weekCleared: 0 } }, 6)).toBe(false);
    expect(isWeeklyUnlocked({ tower: { bestFloor: 29, weekKey: 'x', weekCleared: 0 } })).toBe(false);
    expect(isWeeklyUnlocked({ tower: { bestFloor: 30, weekKey: 'x', weekCleared: 0 } })).toBe(true);
  });

  it('爬塔通关不耗体力、不产符文/狗粮，发金币与粉尘等奖励，更新最高层与本周已领', () => {
    const s0 = useGame.getState();
    const teamId = s0.monsters[0].id;
    const stamina0 = s0.resources.stamina;
    const gold0 = s0.resources.gold;
    const dust0 = s0.resources.runeDust;
    const runes0 = s0.runes.length;
    const monsters0 = s0.monsters.length;
    const rw = towerFloorReward(1);

    const sum = useGame.getState().resolveBattleRewards({
      mode: 'tower',
      id: '1',
      survivors: 4,
      teamIds: [teamId],
    })!;
    expect(sum).not.toBeNull();
    expect(sum.firstClear).toBe(true);
    expect(sum.gold).toBe(rw.gold);
    expect(sum.runeDust).toBe(rw.runeDust);
    expect(sum.runes).toHaveLength(0);
    expect(sum.fodders).toHaveLength(0);
    const s = useGame.getState();
    expect(s.resources.stamina).toBe(stamina0);
    expect(s.resources.gold).toBe(gold0 + rw.gold);
    expect(s.resources.runeDust).toBe(dust0 + rw.runeDust);
    expect(s.runes.length).toBe(runes0);
    expect(s.monsters.length).toBe(monsters0);
    expect(s.tower.bestFloor).toBe(1);
    expect(s.tower.weekCleared).toBe(1);
    expect(s.stats.towerClears['1']).toBe(1);
    expect(s.clearedStages).toEqual(s0.clearedStages);
    expect(s.clearedDungeonFloors).toEqual(s0.clearedDungeonFloors);
  });

  it('同周重复通关同一层不再发奖，但最高层与通关次数继续累计', () => {
    const teamId = useGame.getState().monsters[0].id;
    const sum1 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '1', survivors: 4, teamIds: [teamId] })!;
    expect(sum1.firstClear).toBe(true);
    const s1 = useGame.getState();
    const gold1 = s1.resources.gold;
    const dust1 = s1.resources.runeDust;

    const sum2 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '1', survivors: 4, teamIds: [teamId] })!;
    expect(sum2.firstClear).toBe(false);
    expect(sum2.gold).toBe(0);
    expect(sum2.runeDust).toBe(0);
    const s2 = useGame.getState();
    expect(s2.resources.gold).toBe(gold1);
    expect(s2.resources.runeDust).toBe(dust1);
    expect(s2.tower.bestFloor).toBe(1);
    expect(s2.tower.weekCleared).toBe(1);
    expect(s2.stats.towerClears['1']).toBe(2);
  });

  it('跨周后周奖励重置，可再次领取同层奖励；历史最高层保留', () => {
    const teamId = useGame.getState().monsters[0].id;
    // 直接通关第 3 层：补发 1~3 层奖励
    const sum3 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '3', survivors: 4, teamIds: [teamId] })!;
    const expectGold = [1, 2, 3].reduce((acc, f) => acc + towerFloorReward(f).gold, 0);
    const expectDust = [1, 2, 3].reduce((acc, f) => acc + towerFloorReward(f).runeDust, 0);
    expect(sum3.firstClear).toBe(true);
    expect(sum3.gold).toBe(expectGold);
    expect(sum3.runeDust).toBe(expectDust);
    expect(useGame.getState().tower.bestFloor).toBe(3);
    expect(useGame.getState().tower.weekCleared).toBe(3);

    // 同一周再打第 2 层：不再发奖
    const sum2 = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '2', survivors: 4, teamIds: [teamId] })!;
    expect(sum2.firstClear).toBe(false);
    expect(sum2.gold).toBe(0);

    // 下一周（+7 天）
    setClock(() => NOW + 7 * DAY);
    const goldBefore = useGame.getState().resources.gold;
    const dustBefore = useGame.getState().resources.runeDust;
    const rw1 = towerFloorReward(1);
    const sumNext = useGame.getState().resolveBattleRewards({ mode: 'tower', id: '1', survivors: 4, teamIds: [teamId] })!;
    expect(sumNext.firstClear).toBe(true);
    expect(sumNext.gold).toBe(rw1.gold);
    const s = useGame.getState();
    expect(s.resources.gold).toBe(goldBefore + rw1.gold);
    expect(s.resources.runeDust).toBe(dustBefore + rw1.runeDust);
    expect(s.tower.bestFloor).toBe(3);
    expect(s.tower.weekCleared).toBe(1);
    expect(s.tower.weekKey).toBe(weekKeyStr(NOW + 7 * DAY));
  });

  it('非法层数抛错；扫荡不支持爬塔 / 周常', () => {
    const teamId = useGame.getState().monsters[0].id;
    expect(() =>
      useGame.getState().resolveBattleRewards({ mode: 'tower', id: '31', survivors: 4, teamIds: [teamId] })
    ).toThrow();
    expect(() =>
      useGame.getState().resolveBattleRewards({ mode: 'tower', id: '0', survivors: 4, teamIds: [teamId] })
    ).toThrow();
    expect(useGame.getState().sweep('tower', '1', 1)).toMatchObject({ wins: 0, attempts: 0, summary: null });
    expect(useGame.getState().sweep('weekly', 'weekly', 1)).toMatchObject({ wins: 0, attempts: 0, summary: null });
  });

  it('resolveBattleRewards 对 weekly 返回 null 且不改状态', () => {
    const before = useGame.getState();
    const res = useGame.getState().resolveBattleRewards({
      mode: 'weekly',
      id: 'weekly',
      survivors: 4,
      teamIds: [before.monsters[0].id],
    });
    expect(res).toBeNull();
    const after = useGame.getState();
    expect(after.resources).toEqual(before.resources);
    expect(after.weekly).toEqual(before.weekly);
  });
});

describe('周常计分关结算（store）', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('按最高分自动发档位奖励，重复/更低分不重发', () => {
    const s0 = useGame.getState();
    const gold0 = s0.resources.gold;
    const dust0 = s0.resources.runeDust;
    const potionS0 = s0.items.potionSmall;
    const potionM0 = s0.items.potionMedium;

    const o1 = useGame.getState().resolveWeeklyScore(7000);
    expect(o1.score).toBe(7000);
    expect(o1.bestScore).toBe(7000);
    expect(o1.newTiers).toEqual([0]);
    expect(o1.reward).toMatchObject({ gold: 3000, potionSmall: 3 });
    let s = useGame.getState();
    expect(s.resources.gold).toBe(gold0 + 3000);
    expect(s.items.potionSmall).toBe(potionS0 + 3);
    expect(s.weekly.bestScore).toBe(7000);
    expect(s.weekly.claimedTiers).toEqual([0]);
    expect(s.weekly.weekKey).toBe(weekKeyStr(NOW));

    // 更低分：不改变最高分、不发奖
    const o2 = useGame.getState().resolveWeeklyScore(5000);
    expect(o2.score).toBe(5000);
    expect(o2.bestScore).toBe(7000);
    expect(o2.newTiers).toEqual([]);
    expect(o2.reward).toBeNull();
    s = useGame.getState();
    expect(s.resources.gold).toBe(gold0 + 3000);

    // 更高分：补发新达成的档位（二档 15000 + 三档 30000）
    const o3 = useGame.getState().resolveWeeklyScore(31000);
    expect(o3.newTiers).toEqual([1, 2]);
    expect(o3.bestScore).toBe(31000);
    expect(o3.reward).toMatchObject({ gold: 5000 + 8000, runeDust: 20 + 40, potionMedium: 2 });
    s = useGame.getState();
    expect(s.resources.gold).toBe(gold0 + 3000 + 13000);
    expect(s.resources.runeDust).toBe(dust0 + 60);
    expect(s.items.potionMedium).toBe(potionM0 + 2);
    expect(s.weekly.claimedTiers).toEqual([0, 1, 2]);

    // 一次冲到四档：只补发未领取的四档
    const o4 = useGame.getState().resolveWeeklyScore(52000);
    expect(o4.newTiers).toEqual([3]);
    expect(o4.reward).toMatchObject({ gold: 12000, runeDust: 60, potionLarge: 1 });
  });

  it('weeklyView 展示最高分与档位状态；跨周重置最高分与已领档位', () => {
    const v0 = weeklyView({ weekly: useGame.getState().weekly }, NOW);
    expect(v0.bestScore).toBe(0);
    expect(v0.tiers).toHaveLength(WEEKLY_SCORE_TIERS.length);
    expect(v0.tiers.every((t) => !t.reached && !t.claimed)).toBe(true);

    useGame.getState().resolveWeeklyScore(16000);
    const v1 = weeklyView({ weekly: useGame.getState().weekly }, NOW);
    expect(v1.bestScore).toBe(16000);
    expect(v1.tiers.map((t) => t.reached)).toEqual([true, true, false, false]);
    expect(v1.tiers.map((t) => t.claimed)).toEqual([true, true, false, false]);

    // 跨周：视图立即反映重置（不依赖写入）
    const nextWeek = NOW + 7 * DAY;
    const v2 = weeklyView({ weekly: useGame.getState().weekly }, nextWeek);
    expect(v2.bestScore).toBe(0);
    expect(v2.tiers.every((t) => !t.reached && !t.claimed)).toBe(true);
    expect(v2.weekKey).toBe(weekKeyStr(nextWeek));

    // 跨周后再次结算：可重新领一档
    setClock(() => nextWeek);
    const goldBefore = useGame.getState().resources.gold;
    const o = useGame.getState().resolveWeeklyScore(6500);
    expect(o.newTiers).toEqual([0]);
    expect(o.bestScore).toBe(6500);
    expect(useGame.getState().resources.gold).toBe(goldBefore + 3000);
    expect(useGame.getState().weekly.claimedTiers).toEqual([0]);
  });

  it('非法分数（NaN / 负数）按 0 处理', () => {
    expect(useGame.getState().resolveWeeklyScore(Number.NaN).score).toBe(0);
    expect(useGame.getState().resolveWeeklyScore(-100).score).toBe(0);
    expect(useGame.getState().weekly.bestScore).toBe(0);
  });
});

// ==================== 战斗定义 / 星塔数值 / 周常得分（模拟） ====================

const ROLE_SETS: Record<Role, RuneSetId[]> = {
  attack: ['fatal', 'fatal', 'fatal', 'fatal', 'blade', 'blade'],
  defense: ['guard', 'guard', 'guard', 'guard', 'endure', 'endure'],
  support: ['swift', 'swift', 'swift', 'swift', 'guard', 'guard'],
  speed: ['swift', 'swift', 'swift', 'swift', 'blade', 'blade'],
};

let runeSeq = 0;

function makeRunesFor(role: Role, grade: number, level: number, seed: number): Rune[] {
  const rng = mulberry32(seed);
  const sets = ROLE_SETS[role];
  const runes: Rune[] = [];
  for (let slot = 1; slot <= 6; slot++) {
    let cur = generateRune(sets[slot - 1], slot, grade, rng, `w3_${seed}_${runeSeq++}`);
    for (let i = 0; i < level; i++) {
      const res = upgradeRuneOnce(cur, rng);
      if (res) cur = res.rune;
    }
    runes.push(cur);
  }
  return runes;
}

interface TeamSpec {
  id: string;
  speciesId: string;
  star: number;
  level: number;
  grade?: number;
  runeLevel?: number;
}

interface Team {
  monsters: Monster[];
  runes: Rune[];
}

function makeTeam(specs: TeamSpec[], seed = 1): Team {
  const monsters: Monster[] = [];
  const runes: Rune[] = [];
  let i = 0;
  for (const sp of specs) {
    const species = getSpecies(sp.speciesId);
    const rs = sp.grade ? makeRunesFor(species.role, sp.grade, sp.runeLevel ?? 0, seed + i * 17) : [];
    const m: Monster = { id: sp.id, speciesId: sp.speciesId, star: sp.star, level: sp.level, exp: 0, runes: {}, locked: false, createdAt: 0 };
    for (const r of rs) {
      r.equippedBy = sp.id;
      m.runes[r.slot] = r.id;
    }
    monsters.push(m);
    runes.push(...rs);
    i++;
  }
  return { monsters, runes };
}

function fixedWinRate(team: Team, waves: EnemySpec[][], trials = 20): number {
  let wins = 0;
  for (let i = 0; i < trials; i++) {
    const allies = buildAllyUnits(team.monsters, team.runes);
    const res = simulateBattle({ allies, waves: buildEnemyWaves(waves), seed: 1000 + i * 7919 });
    if (res.victory) wins++;
  }
  return wins / trials;
}

const STARTER = makeTeam([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 10, grade: 3, runeLevel: 3 },
  { id: 'heal', speciesId: 'lushui', star: 3, level: 8 },
  { id: 'f1', speciesId: 'huomiao', star: 2, level: 1 },
  { id: 'f2', speciesId: 'shuidi', star: 2, level: 1 },
]);

const ADVANCED = makeTeam([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 14, grade: 3, runeLevel: 6 },
  { id: 'heal', speciesId: 'huiguang', star: 4, level: 12, grade: 3, runeLevel: 3 },
  { id: 'tank', speciesId: 'guangtuan', star: 3, level: 12, grade: 3, runeLevel: 3 },
  { id: 'dps', speciesId: 'shuangjing', star: 4, level: 12, grade: 3, runeLevel: 3 },
]);

const MIDGAME = makeTeam([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 5, level: 24, grade: 4, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 5, level: 22, grade: 4, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 22, grade: 4, runeLevel: 9 },
  { id: 'yingren', speciesId: 'yingren', star: 5, level: 22, grade: 4, runeLevel: 9 },
]);

const GRADUATE = makeTeam([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28, grade: 5, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 6, level: 26, grade: 5, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25, grade: 5, runeLevel: 9 },
  { id: 'moyao', speciesId: 'moyao', star: 6, level: 26, grade: 5, runeLevel: 9 },
]);

describe('战斗定义注册表与星塔数据完整性', () => {
  it('30 层星塔：名称唯一、每 5 层 BOSS、奖励与公式一致、物种合法', () => {
    expect(TOWER_FLOORS).toHaveLength(TOWER_MAX_FLOOR);
    expect(TOWER_MAX_FLOOR).toBe(30);
    expect(TOWER_FLOORS.map((f) => f.floor)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(new Set(TOWER_FLOORS.map((f) => f.name)).size).toBe(30);
    for (const f of TOWER_FLOORS) {
      expect(f.boss).toBe(f.floor % 5 === 0);
      expect(f.waves.length).toBeGreaterThanOrEqual(1);
      for (const wave of f.waves) {
        expect(wave.length).toBeGreaterThan(0);
        for (const en of wave) expect(SPECIES_MAP[en.speciesId]).toBeDefined();
      }
      if (f.boss) {
        const lastWave = f.waves[f.waves.length - 1];
        expect(lastWave.some((en) => en.boss)).toBe(true);
      }
      expect(f.reward).toEqual(towerFloorReward(f.floor));
      expect(f.reward.gold).toBeGreaterThan(0);
      expect(f.reward.runeDust).toBeGreaterThan(0);
    }
    expect(getTowerFloor(30)).toBe(TOWER_FLOORS[29]);
    expect(getTowerFloor(0)).toBeUndefined();
    expect(getTowerFloor(31)).toBeUndefined();
  });

  it('BOSS 层按下一层档位发放（提前拿下一档，且下一层不回落）', () => {
    const normal = towerFloorReward(4);
    const boss = towerFloorReward(5);
    const next = towerFloorReward(6);
    expect(normal.gold).toBe(700 + 4 * 220);
    expect(boss.gold).toBe(700 + 6 * 220);
    expect(boss.runeDust).toBe(Math.round(5 + 6 * 1.5));
    expect(boss).toEqual(next);
  });

  it('getBattleDef 覆盖 story / dungeon / tower / weekly', () => {
    const story = getBattleDef('story', '1-1')!;
    expect(story.cost).toBeGreaterThan(0);
    expect(story.theme).toBe('meadow');
    expect(story.scoreMode).toBeUndefined();

    const dungeon = getBattleDef('dungeon', '1')!;
    expect(dungeon.cost).toBeGreaterThan(0);
    expect(dungeon.theme).toBe('cave');

    const tower = getBattleDef('tower', '30')!;
    expect(tower.cost).toBe(0);
    expect(tower.theme).toBe('temple');
    expect(tower.waves).toBe(TOWER_FLOORS[29].waves);
    expect(tower.name).toContain('30');

    const weekly = getBattleDef('weekly', 'weekly')!;
    expect(weekly.cost).toBe(0);
    expect(weekly.theme).toBe('temple');
    expect(weekly.maxActions).toBe(WEEKLY_MAX_TURNS);
    expect(weekly.scoreMode).toBe(true);
    expect(weekly.waves).toHaveLength(1);
    expect(weekly.waves[0]).toHaveLength(1);
    expect(weekly.waves[0][0].boss).toBe(true);

    expect(getBattleDef('story', 'nope')).toBeNull();
    expect(getBattleDef('dungeon', '999')).toBeNull();
    expect(getBattleDef('tower', '0')).toBeNull();
    expect(getBattleDef('tower', '31')).toBeNull();
  });
});

describe('星塔难度曲线（固定种子，n=20）', () => {
  it('新手队可通关 1~5 层', () => {
    for (const floor of [1, 3, 5]) {
      const r = fixedWinRate(STARTER, TOWER_FLOORS[floor - 1].waves, 20);
      console.log(`新手队 vs 星塔 ${floor}F: ${Math.round(r * 100)}%`);
      expect(r, `新手队 ${floor}F 胜率 ${Math.round(r * 100)}% 应 ≥80%`).toBeGreaterThanOrEqual(0.8);
    }
  });

  it('中后期队：11 层 ≥90%，30 层 ≤10%，25 层明显低于 11 层', () => {
    const r11 = fixedWinRate(MIDGAME, TOWER_FLOORS[10].waves, 20);
    const r25 = fixedWinRate(MIDGAME, TOWER_FLOORS[24].waves, 20);
    const r30 = fixedWinRate(MIDGAME, TOWER_FLOORS[29].waves, 20);
    console.log(`中后期队 vs 星塔 11F ${Math.round(r11 * 100)}%，25F ${Math.round(r25 * 100)}%，30F ${Math.round(r30 * 100)}%`);
    expect(r11).toBeGreaterThanOrEqual(0.9);
    expect(r30).toBeLessThanOrEqual(0.1);
    expect(r25).toBeLessThanOrEqual(r11);
  });

  it('毕业队：26 层 ≥80%，30 层 ≥40% 且高于中后期队', () => {
    const r26 = fixedWinRate(GRADUATE, TOWER_FLOORS[25].waves, 20);
    const r30 = fixedWinRate(GRADUATE, TOWER_FLOORS[29].waves, 20);
    const mid30 = fixedWinRate(MIDGAME, TOWER_FLOORS[29].waves, 20);
    console.log(`毕业队 vs 星塔 26F ${Math.round(r26 * 100)}%，30F ${Math.round(r30 * 100)}%（中后期 30F ${Math.round(mid30 * 100)}%）`);
    expect(r26).toBeGreaterThanOrEqual(0.8);
    expect(r30).toBeGreaterThanOrEqual(0.4);
    expect(r30).toBeGreaterThanOrEqual(mid30);
  });
});

describe('塔顶周常计分关（固定种子，n=20）', () => {
  const def = getBattleDef('weekly', 'weekly')!;

  function scores(team: Team, trials = 20): number[] {
    const out: number[] = [];
    for (let i = 0; i < trials; i++) {
      const allies = buildAllyUnits(team.monsters, team.runes);
      const res = simulateBattle(
        { allies, waves: buildEnemyWaves(def.waves), seed: 1000 + i * 7919 },
        { maxActions: def.maxActions }
      );
      expect(res.actions).toBeLessThanOrEqual(WEEKLY_MAX_TURNS);
      out.push(weeklyDamageScore(res.engine));
    }
    return out;
  }

  function median(arr: number[]): number {
    const a = [...arr].sort((x, y) => x - y);
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  it('得分随队伍成长显著提升；毕业队中位数达四档 50000，中后期队达三档 30000', () => {
    const adv = scores(ADVANCED);
    const mid = scores(MIDGAME);
    const grad = scores(GRADUATE);
    console.log(
      `周常得分中位数：进阶 ${Math.round(median(adv))}，中后期 ${Math.round(median(mid))}，毕业 ${Math.round(median(grad))}`
    );
    expect(median(grad)).toBeGreaterThanOrEqual(50000);
    expect(median(mid)).toBeGreaterThanOrEqual(30000);
    expect(median(grad)).toBeGreaterThan(median(mid));
    expect(median(mid)).toBeGreaterThan(median(adv));
    expect(Math.min(...grad)).toBeGreaterThanOrEqual(WEEKLY_SCORE_TIERS[2].score);
    expect(Math.min(...adv)).toBeGreaterThan(0);
  });

  it('weeklyDamageScore 只统计敌方承伤，确定性可复现', () => {
    const run = () => {
      const allies = buildAllyUnits(GRADUATE.monsters, GRADUATE.runes);
      const res = simulateBattle(
        { allies, waves: buildEnemyWaves(def.waves), seed: 424242 },
        { maxActions: def.maxActions }
      );
      return { score: weeklyDamageScore(res.engine), res };
    };
    const a = run();
    const b = run();
    expect(a.score).toBe(b.score);
    expect(a.score).toBeGreaterThan(0);
    const engine = a.res.engine;
    let enemyTaken = 0;
    for (const u of engine.allUnits()) {
      if (u.side === 'enemy') enemyTaken += engine.unitStats[u.id]?.taken ?? 0;
    }
    expect(a.score).toBe(Math.round(enemyTaken));
    expect(a.res.timedOut).toBe(true);
    expect(a.res.actions).toBe(WEEKLY_MAX_TURNS);
  });
});
