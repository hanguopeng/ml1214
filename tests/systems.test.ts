import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  achievementViews,
  collectionViews,
  createInitialState,
  dailyMissionViews,
  sortMissionViews,
  useGame,
} from '../src/game/store';
import { SPECIES_LIST } from '../src/data/species';
import { DAILY_MISSIONS } from '../src/data/daily';
import { ACHIEVEMENTS } from '../src/data/achievements';
import { COLLECTION_MILESTONES } from '../src/data/collection';
import { todayStr } from '../src/game/constants';
import { resetClock, setClock } from '../src/game/clock';

const NOW = new Date('2026-12-16T10:00:00').getTime();

function reset(now = Date.now()) {
  useGame.setState(createInitialState(now), false);
}

describe('每日任务', () => {
  beforeEach(() => {
    // 固定时钟，避免测试依赖真实日期（跨日重置用例依赖 NOW 与 NOW+24h 分属两天）
    setClock(() => NOW);
    reset(NOW);
  });
  afterEach(() => resetClock());

  it('战斗、召唤、强化符文会累计到每日计数', () => {
    const s0 = useGame.getState();
    const carry = s0.monsters[0];
    const extraRune = s0.runes.find((r) => !r.equippedBy)!;

    useGame.getState().summon(10);
    useGame.getState().upgradeRune(extraRune.id, 'one');
    useGame.getState().resolveBattleRewards({
      mode: 'story',
      id: '1-1',
      survivors: 4,
      teamIds: [carry.id],
    });
    useGame.getState().resolveBattleRewards({
      mode: 'dungeon',
      id: '1',
      survivors: 4,
      teamIds: [carry.id],
    });

    const s = useGame.getState();
    expect(s.daily.date).toBe(todayStr(NOW));
    expect(s.daily.counters.summons).toBe(10);
    expect(s.daily.counters.runeUpgrades).toBe(1);
    expect(s.daily.counters.battlesWon).toBe(2);
    expect(s.daily.counters.dungeonClears).toBe(1);

    const views = dailyMissionViews(s);
    const byId = Object.fromEntries(views.map((v) => [v.def.id, v]));
    expect(byId.d_summon1.complete).toBe(true);
    expect(byId.d_rune1.complete).toBe(true);
    expect(byId.d_battle1.complete).toBe(true);
    expect(byId.d_battle3.complete).toBe(false);
    expect(byId.d_battle3.progress).toBe(2);
    expect(byId.d_dungeon1.complete).toBe(true);
  });

  it('每日任务领取后发奖且不可重复领取', () => {
    useGame.getState().summon(1);
    const before = useGame.getState();
    const gold0 = before.resources.gold;
    const res = useGame.getState().claimDailyMission('d_summon1');
    expect(res).not.toBeNull();
    expect(res!.gold).toBe(1500);
    const after = useGame.getState();
    expect(after.resources.gold).toBe(gold0 + 1500);
    expect(after.daily.claimed).toContain('d_summon1');
    expect(useGame.getState().claimDailyMission('d_summon1')).toBeNull();
    // 未完成的任务不可领取
    expect(useGame.getState().claimDailyMission('d_battle3')).toBeNull();
    // 不存在的任务返回 null
    expect(useGame.getState().claimDailyMission('nope')).toBeNull();
  });

  it('跨日后每日计数与已领取状态重置', () => {
    useGame.getState().summon(1);
    expect(useGame.getState().claimDailyMission('d_summon1')).not.toBeNull();
    expect(useGame.getState().daily.claimed).toContain('d_summon1');

    useGame.getState().tickStamina(NOW + 24 * 60 * 60 * 1000);
    const s = useGame.getState();
    expect(s.daily.date).toBe(todayStr(NOW + 24 * 60 * 60 * 1000));
    expect(s.daily.counters).toEqual({ battlesWon: 0, summons: 0, runeUpgrades: 0, dungeonClears: 0, resourceRuns: 0, stoneRuns: 0 });
    expect(s.daily.claimed).toEqual([]);
    expect(useGame.getState().claimDailyMission('d_summon1')).toBeNull();
  });

  it('战斗设置：自动战斗开关持久化到 settings 且保留其他字段', () => {
    const before = useGame.getState().settings;
    useGame.getState().updateSettings({ autoBattle: true });
    expect(useGame.getState().settings).toEqual({ ...before, autoBattle: true });
    useGame.getState().updateSettings({ autoBattle: false });
    expect(useGame.getState().settings.autoBattle).toBe(false);
    expect(useGame.getState().settings.autoStrategy).toBe(before.autoStrategy);
  });

  it('每日任务定义完整且指标可解析', () => {
    expect(DAILY_MISSIONS.length).toBeGreaterThanOrEqual(4);
    const ids = DAILY_MISSIONS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of DAILY_MISSIONS) {
      expect(m.target).toBeGreaterThan(0);
      expect(m.metric.startsWith('daily')).toBe(true);
    }
  });

  it('可领取的每日任务排在列表最前，其余保持原顺序', () => {
    const carry = useGame.getState().monsters[0];
    useGame.getState().resolveBattleRewards({
      mode: 'story',
      id: '1-1',
      survivors: 4,
      teamIds: [carry.id],
    });
    useGame.getState().summon(1);
    // 先领取原本排第一的每日首胜，让后面的「每日召唤」成为唯一可领取项
    expect(useGame.getState().claimDailyMission('d_battle1')).not.toBeNull();
    const sorted = sortMissionViews(dailyMissionViews(useGame.getState()));
    expect(sorted.map((v) => v.def.id)).toEqual([
      'd_summon1',
      'd_battle1',
      'd_battle3',
      'd_rune1',
      'd_dungeon1',
    ]);
    expect(sorted[0].complete && !sorted[0].claimed).toBe(true);
  });
});

describe('成就系统', () => {
  beforeEach(() => reset());

  it('成就进度覆盖战斗、收集、图鉴与秘境指标', () => {
    const base = createInitialState(NOW);
    const s = {
      ...base,
      stats: { ...base.stats, battlesWon: 10, maxStar: 6 },
      discovered: SPECIES_LIST.slice(0, 12).map((sp) => sp.id),
      clearedStages: Array.from({ length: 12 }, (_, i) => `1-${i + 1}`),
      clearedDungeonFloors: [1, 2, 3, 4, 5],
    };
    const views = achievementViews(s);
    const byId = Object.fromEntries(views.map((v) => [v.def.id, v]));
    expect(byId.a_battles_10.complete).toBe(true);
    expect(byId.a_battles_10.claimed).toBe(false);
    expect(byId.a_battles_100.complete).toBe(false);
    expect(byId.a_max_star_6.complete).toBe(true);
    expect(byId.a_codex_10.complete).toBe(true);
    expect(byId.a_codex_25.complete).toBe(false);
    expect(byId.a_codex_29.complete).toBe(false);
    expect(byId.a_stage_12.complete).toBe(true);
    expect(byId.a_stage_20.complete).toBe(false);
    expect(byId.a_stage_24.complete).toBe(false);
    expect(byId.a_floor_5.complete).toBe(true);
    expect(byId.a_floor_15.complete).toBe(false);
    expect(byId.a_floor_5.progress).toBe(5);
  });

  it('成就可以领取一次，奖励进入背包', () => {
    const base = createInitialState(NOW);
    useGame.setState({ ...base, stats: { ...base.stats, battlesWon: 10 } }, false);
    const gold0 = useGame.getState().resources.gold;
    const potion0 = useGame.getState().items.potionSmall;
    const res = useGame.getState().claimAchievement('a_battles_10');
    expect(res).not.toBeNull();
    expect(res!.gold).toBe(3000);
    const s = useGame.getState();
    expect(s.resources.gold).toBe(gold0 + 3000);
    expect(s.items.potionSmall).toBe(potion0 + 3);
    expect(s.achievementsClaimed).toContain('a_battles_10');
    expect(useGame.getState().claimAchievement('a_battles_10')).toBeNull();
    expect(useGame.getState().claimAchievement('a_battles_100')).toBeNull();
  });

  it('成就定义 id 唯一且目标为正', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(10);
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of ACHIEVEMENTS) {
      expect(a.target).toBeGreaterThan(0);
    }
  });

  it('可领取的成就排在已领取/未完成成就之前', () => {
    const base = createInitialState(NOW);
    useGame.setState(
      {
        ...base,
        stats: { ...base.stats, battlesWon: 10 },
        clearedDungeonFloors: [1, 2, 3, 4, 5],
        achievementsClaimed: ['a_battles_10'],
      },
      false
    );
    const sorted = sortMissionViews(achievementViews(useGame.getState()));
    expect(sorted[0].def.id).toBe('a_floor_5');
    expect(sorted[0].complete && !sorted[0].claimed).toBe(true);
    expect(sorted[1].def.id).toBe('a_battles_10');
  });
});

describe('图鉴收集里程碑', () => {
  beforeEach(() => reset());

  it('按已发现种数判断里程碑完成状态', () => {
    const base = createInitialState(NOW);
    const views0 = collectionViews(base);
    const c5 = views0.find((v) => v.def.id === 'c_5')!;
    expect(c5.complete).toBe(false);
    expect(c5.progress).toBe(base.discovered.length);

    const with10 = { ...base, discovered: SPECIES_LIST.slice(0, 10).map((sp) => sp.id) };
    const views = collectionViews(with10);
    const byId = Object.fromEntries(views.map((v) => [v.def.id, v]));
    expect(byId.c_5.complete).toBe(true);
    expect(byId.c_10.complete).toBe(true);
    expect(byId.c_15.complete).toBe(false);
    expect(byId.c_29.complete).toBe(false);
    expect(byId.c_5.progress).toBe(5);
  });

  it('里程碑奖励可领取一次并发放奖励', () => {
    const base = createInitialState(NOW);
    useGame.setState({ ...base, discovered: SPECIES_LIST.slice(0, 10).map((sp) => sp.id) }, false);
    expect(useGame.getState().claimCollectionReward('c_15')).toBeNull();
    const gold0 = useGame.getState().resources.gold;
    const res = useGame.getState().claimCollectionReward('c_5');
    expect(res).not.toBeNull();
    expect(res!.gold).toBe(3000);
    expect(useGame.getState().resources.gold).toBe(gold0 + 3000);
    expect(useGame.getState().collectionClaimed).toContain('c_5');
    expect(useGame.getState().claimCollectionReward('c_5')).toBeNull();

    const gems0 = useGame.getState().resources.gems;
    const scrolls0 = useGame.getState().resources.scrolls;
    useGame.getState().claimCollectionReward('c_10');
    expect(useGame.getState().resources.gems).toBe(gems0 + 150);
    expect(useGame.getState().resources.scrolls).toBe(scrolls0 + 2);
    expect(useGame.getState().collectionClaimed).toEqual(['c_5', 'c_10']);
  });

  it('里程碑需求递增且奖励存在', () => {
    const needs = COLLECTION_MILESTONES.map((m) => m.need);
    expect([...needs].sort((a, b) => a - b)).toEqual(needs);
    expect(new Set(needs).size).toBe(needs.length);
    for (const m of COLLECTION_MILESTONES) {
      expect(Object.keys(m.reward).length).toBeGreaterThan(0);
    }
  });
});

describe('符文配装方案', () => {
  beforeEach(() => reset());

  it('保存当前装备为方案 A/B，并可在方案间切换', () => {
    const s0 = useGame.getState();
    const carry = s0.monsters[0];
    const healer = s0.monsters[1];
    expect(Object.keys(carry.runes).length).toBe(6);

    // 保存初始 6 件为方案 A
    expect(useGame.getState().saveRunePreset(carry.id, 'a')).toBe(true);
    expect(useGame.getState().runePresets[carry.id]?.a?.runes).toEqual(carry.runes);

    // 给主力换上一件新符文（替换槽位 4）后保存为方案 B
    const blade = s0.runes.find((r) => r.id === 'r_starter_e1')!;
    expect(blade.slot).toBe(4);
    expect(useGame.getState().equipRune(blade.id, carry.id)).toBe(true);
    expect(useGame.getState().monsters.find((m) => m.id === carry.id)!.runes[4]).toBe(blade.id);
    expect(useGame.getState().saveRunePreset(carry.id, 'b')).toBe(true);

    // 把新符文转给治疗，再应用方案 B：符文从治疗身上取回
    expect(useGame.getState().equipRune(blade.id, healer.id)).toBe(true);
    expect(useGame.getState().monsters.find((m) => m.id === healer.id)!.runes[4]).toBe(blade.id);
    expect(useGame.getState().applyRunePreset(carry.id, 'b')).toBe(6);
    let s = useGame.getState();
    expect(s.monsters.find((m) => m.id === carry.id)!.runes[4]).toBe(blade.id);
    expect(s.monsters.find((m) => m.id === healer.id)!.runes[4]).toBeUndefined();
    expect(s.runes.find((r) => r.id === blade.id)!.equippedBy).toBe(carry.id);

    // 切回方案 A：新符文被卸下，原符文回到槽位 4
    const starterSlot4 = carry.runes[4];
    expect(useGame.getState().applyRunePreset(carry.id, 'a')).toBe(6);
    s = useGame.getState();
    expect(s.monsters.find((m) => m.id === carry.id)!.runes).toEqual(carry.runes);
    expect(s.monsters.find((m) => m.id === carry.id)!.runes[4]).toBe(starterSlot4);
    expect(s.runes.find((r) => r.id === blade.id)!.equippedBy).toBeNull();
  });

  it('方案中的符文已不存在时跳过对应槽位', () => {
    const s0 = useGame.getState();
    const carry = s0.monsters[0];
    useGame.getState().saveRunePreset(carry.id, 'a');
    const runeId = carry.runes[1];
    // 卸下并出售该符文
    useGame.getState().unequipRune(runeId);
    expect(useGame.getState().sellRune(runeId)).toBeGreaterThan(0);
    const applied = useGame.getState().applyRunePreset(carry.id, 'a');
    expect(applied).toBe(5);
    const s = useGame.getState();
    expect(s.monsters.find((m) => m.id === carry.id)!.runes[1]).toBeUndefined();
    expect(Object.keys(s.monsters.find((m) => m.id === carry.id)!.runes).length).toBe(5);
  });

  it('没有装备的灵兽不能保存方案；删除方案后返回失败', () => {
    const s0 = useGame.getState();
    // P0-7：初始两只 2★ 伙伴已穿符文，改用未配装的露水灵鲤（monsters[1]）验证
    const fodder = s0.monsters[1];
    expect(useGame.getState().saveRunePreset(fodder.id, 'a')).toBe(false);
    expect(useGame.getState().applyRunePreset(fodder.id, 'a')).toBe(0);
    expect(useGame.getState().deleteRunePreset(fodder.id, 'a')).toBe(false);

    const carry = s0.monsters[0];
    useGame.getState().saveRunePreset(carry.id, 'a');
    useGame.getState().saveRunePreset(carry.id, 'b');
    expect(useGame.getState().deleteRunePreset(carry.id, 'a')).toBe(true);
    expect(useGame.getState().runePresets[carry.id]?.a).toBeUndefined();
    expect(useGame.getState().runePresets[carry.id]?.b).toBeDefined();
    expect(useGame.getState().deleteRunePreset(carry.id, 'b')).toBe(true);
    expect(useGame.getState().runePresets[carry.id]).toBeUndefined();
  });

  it('升星消耗的素材灵兽会清理其符文方案', () => {
    const base = createInitialState(NOW);
    const target = base.monsters[2];
    const mat = base.monsters[3];
    const extraMat = { ...mat, id: 'm_extra_mat', createdAt: mat.createdAt + 10 };
    const withPreset = {
      ...base,
      monsters: base.monsters.map((m) =>
        m.id === target.id ? { ...m, level: 10, exp: 0 } : m
      ).concat([extraMat]),
      team: [base.monsters[0].id, base.monsters[1].id],
      runePresets: { [mat.id]: { a: { runes: {}, savedAt: 1 } } },
    };
    useGame.setState(withPreset, false);
    const newStar = useGame.getState().starUp(target.id, [mat.id, extraMat.id]);
    expect(newStar).toBe(3);
    expect(useGame.getState().runePresets[mat.id]).toBeUndefined();
    expect(useGame.getState().monsters.some((m) => m.id === mat.id)).toBe(false);
  });
});
