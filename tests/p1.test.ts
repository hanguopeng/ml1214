import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState, mergePersisted, useGame } from '../src/game/store';
import { RESOURCE_STAGE } from '../src/data/resource';
import { DUNGEON_FLOORS } from '../src/data/stages';
import { CHAPTERS } from '../src/data/stages';
import { SPECIES_MAP } from '../src/data/species';
import { rollResourceRewards } from '../src/game/progression';
import { isPowerSave, setPowerSave, subscribePowerSave } from '../src/game/powerSave';
import { resetClock, setClock } from '../src/game/clock';
import { mulberry32 } from '../src/game/rng';
import { todayStr } from '../src/game/constants';
import type { Monster } from '../src/game/types';

const NOW = new Date('2026-12-21T10:00:00').getTime();
const DAY = 24 * 60 * 60 * 1000;

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

/** 强队 + 已通关 1-4（解锁资源本）的存档，体力 50 便于验证扣体力 */
function resetUnlocked(now = NOW) {
  const base = createInitialState(now);
  const strong: Monster = { ...base.monsters[0], star: 6, level: 30 };
  useGame.setState(
    {
      ...base,
      monsters: [strong],
      team: [strong.id],
      clearedStages: ['1-1', '1-2', '1-3', '1-4'],
      resources: { ...base.resources, stamina: 50 },
    },
    false
  );
}

// ==================== 省电模式 ====================

describe('省电模式（设置开关）', () => {
  afterEach(() => setPowerSave(false));

  it('默认关闭；旧档缺字段补齐为 false，非法值回退，开启值保留', () => {
    const initial = createInitialState(NOW);
    expect(initial.settings.powerSave).toBe(false);

    const oldSave = { ...initial, settings: { sfx: true, music: true, autoBattle: false, speed: 2, autoStrategy: 'default' } };
    expect(mergePersisted(oldSave, initial).settings.powerSave).toBe(false);

    const bad = { ...initial, settings: { ...initial.settings, powerSave: 'yes' } };
    expect(mergePersisted(bad, initial).settings.powerSave).toBe(false);

    const on = { ...initial, settings: { ...initial.settings, powerSave: true } };
    const merged = mergePersisted(on, initial);
    expect(merged.settings.powerSave).toBe(true);
    // 不影响其它设置字段
    expect(merged.settings.sfx).toBe(initial.settings.sfx);
    expect(merged.settings.speed).toBe(initial.settings.speed);
  });

  it('updateSettings 可开关省电模式且不改动其他设置', () => {
    reset();
    const before = useGame.getState().settings;
    useGame.getState().updateSettings({ powerSave: true });
    expect(useGame.getState().settings).toEqual({ ...before, powerSave: true });
    useGame.getState().updateSettings({ powerSave: false });
    expect(useGame.getState().settings.powerSave).toBe(false);
    expect(useGame.getState().settings.autoStrategy).toBe(before.autoStrategy);
  });

  it('setPowerSave 同步状态并通知订阅者（重复设置不重复通知）', () => {
    let calls = 0;
    const unsub = subscribePowerSave(() => {
      calls++;
    });
    expect(isPowerSave()).toBe(false);
    setPowerSave(true);
    expect(isPowerSave()).toBe(true);
    expect(calls).toBe(1);
    setPowerSave(true);
    expect(calls).toBe(1);
    setPowerSave(false);
    expect(isPowerSave()).toBe(false);
    expect(calls).toBe(2);
    unsub();
    setPowerSave(true);
    expect(calls).toBe(2);
  });

  it('样式包含 html.power-save 动效压缩规则，设置页有开关', () => {
    const a11y = readFileSync(resolve(process.cwd(), 'src/styles/a11y.css'), 'utf8');
    expect(a11y).toContain('html.power-save *');
    expect(a11y).toContain('animation-duration: 0.001ms !important');
    const settings = readFileSync(resolve(process.cwd(), 'src/modals/SettingsModal.tsx'), 'utf8');
    expect(settings).toContain('toggle-power-save');
  });
});

// ==================== 资源本 ====================

describe('资源本：数据与产出约束', () => {
  it('单次 5 体力、每日 5 次、1-4 解锁，怪物物种合法，无符文 / 灵兽产出字段', () => {
    expect(RESOURCE_STAGE.cost).toBe(5);
    expect(RESOURCE_STAGE.dailyLimit).toBe(5);
    expect(RESOURCE_STAGE.unlockStage).toBe('1-4');
    for (const wave of RESOURCE_STAGE.waves) {
      expect(wave.length).toBeGreaterThan(0);
      for (const e of wave) expect(SPECIES_MAP[e.speciesId], `未知物种 ${e.speciesId}`).toBeTruthy();
    }
    expect('runeChance' in RESOURCE_STAGE).toBe(false);
    expect('fodderDrops' in RESOURCE_STAGE).toBe(false);
  });

  it('每体力金币 / 灵兽经验 / 星契师经验均不超过秘境最高层的每体力产出', () => {
    const perStam = (v: number) => v / RESOURCE_STAGE.cost;
    const maxGold = Math.max(...DUNGEON_FLOORS.map((f) => (f.gold[0] + f.gold[1]) / 2 / f.cost));
    const maxUnitExp = Math.max(...DUNGEON_FLOORS.map((f) => f.unitExp / f.cost));
    const maxPlayerExp = Math.max(...DUNGEON_FLOORS.map((f) => f.playerExp / f.cost));
    expect(perStam((RESOURCE_STAGE.gold[0] + RESOURCE_STAGE.gold[1]) / 2)).toBeLessThanOrEqual(maxGold);
    expect(perStam(RESOURCE_STAGE.unitExp)).toBeLessThanOrEqual(maxUnitExp);
    expect(perStam(RESOURCE_STAGE.playerExp)).toBeLessThanOrEqual(maxPlayerExp);
  });

  it('rollResourceRewards 只产金币 / 灵露 / 经验，区间与配置一致', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r = rollResourceRewards(RESOURCE_STAGE, mulberry32(seed));
      expect(r.gold).toBeGreaterThanOrEqual(RESOURCE_STAGE.gold[0]);
      expect(r.gold).toBeLessThanOrEqual(RESOURCE_STAGE.gold[1]);
      expect(r.unitExp).toBe(RESOURCE_STAGE.unitExp);
      expect(r.playerExp).toBe(RESOURCE_STAGE.playerExp);
      expect(r.potionSmall).toBeGreaterThanOrEqual(RESOURCE_STAGE.potionDrops.small[0]);
      expect(r.potionSmall).toBeLessThanOrEqual(RESOURCE_STAGE.potionDrops.small[1]);
      expect(r.potionMedium).toBeLessThanOrEqual(1);
      expect(r.potionLarge).toBeLessThanOrEqual(1);
      expect(r.runes).toHaveLength(0);
      expect(r.fodderSpecies).toHaveLength(0);
      expect(r.gems).toBe(0);
      expect(r.scrolls).toBe(0);
      expect(r.runeDust).toBe(0);
      expect(r.firstClear).toBe(false);
    }
  });
});

describe('资源本：store 扫荡', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('未通关 1-4 时不可扫荡，不扣体力不改状态', () => {
    const before = useGame.getState();
    const res = useGame.getState().sweepResource(1);
    expect(res).toMatchObject({ wins: 0, attempts: 0, summary: null, reason: 'locked' });
    const after = useGame.getState();
    expect(after.resources.stamina).toBe(before.resources.stamina);
    expect(after.daily.counters.resourceRuns).toBe(0);
    expect(after.resources.gold).toBe(before.resources.gold);
  });

  it('扫荡 1 次：扣 5 体力、只产金币 / 灵露 / 经验，不产符文与灵兽，每日计数 +1', () => {
    resetUnlocked();
    const before = useGame.getState();
    const res = useGame.getState().sweepResource(1);
    expect(res.wins).toBe(1);
    expect(res.attempts).toBe(1);
    expect(res.reason).toBe('');
    expect(res.summary).not.toBeNull();
    const sum = res.summary!;
    expect(sum.gold).toBeGreaterThanOrEqual(RESOURCE_STAGE.gold[0]);
    expect(sum.gold).toBeLessThanOrEqual(RESOURCE_STAGE.gold[1]);
    expect(sum.unitExp).toBe(RESOURCE_STAGE.unitExp);
    expect(sum.playerExp).toBe(RESOURCE_STAGE.playerExp);
    expect(sum.runes).toHaveLength(0);
    expect(sum.fodders).toHaveLength(0);
    expect(sum.runeDust).toBe(0);
    expect(sum.firstClear).toBe(false);
    expect(sum.runs).toBe(1);

    const after = useGame.getState();
    expect(after.resources.stamina).toBe(before.resources.stamina - RESOURCE_STAGE.cost);
    expect(after.resources.gold).toBe(before.resources.gold + sum.gold);
    expect(after.resources.runeDust).toBe(before.resources.runeDust);
    expect(after.runes.length).toBe(before.runes.length);
    expect(after.monsters.length).toBe(before.monsters.length);
    expect(after.clearedStages).toEqual(before.clearedStages);
    expect(after.clearedDungeonFloors).toEqual(before.clearedDungeonFloors);
    expect(after.daily.counters.resourceRuns).toBe(1);
    expect(after.daily.counters.battlesWon).toBe(before.daily.counters.battlesWon + 1);
    expect(after.stats.battlesWon).toBe(before.stats.battlesWon + 1);
    // 星契师经验入账（未升级时经验增加；升级时等级提升）
    expect(after.player.level > before.player.level || after.player.exp > before.player.exp).toBe(true);
  });

  it('每日上限 5 次：一次请求 8 次只结算 5 次并返回 limit；第 6 次不再扣体力', () => {
    resetUnlocked();
    const before = useGame.getState();
    const res = useGame.getState().sweepResource(8);
    expect(res.wins).toBe(RESOURCE_STAGE.dailyLimit);
    expect(res.attempts).toBe(RESOURCE_STAGE.dailyLimit);
    expect(res.reason).toBe('limit');
    expect(res.summary!.runs).toBe(RESOURCE_STAGE.dailyLimit);
    let s = useGame.getState();
    expect(s.daily.counters.resourceRuns).toBe(RESOURCE_STAGE.dailyLimit);
    // 扫荡期间升级不发放升级体力：体力严格等于「初始 - 5 × 单次消耗」
    const spent = RESOURCE_STAGE.dailyLimit * RESOURCE_STAGE.cost;
    expect(s.resources.stamina).toBe(before.resources.stamina - spent);

    const goldAfter = s.resources.gold;
    const staminaAfter = s.resources.stamina;
    const again = useGame.getState().sweepResource(1);
    expect(again).toMatchObject({ wins: 0, attempts: 0, summary: null, reason: 'limit' });
    s = useGame.getState();
    expect(s.resources.gold).toBe(goldAfter);
    expect(s.resources.stamina).toBe(staminaAfter);
    expect(s.daily.counters.resourceRuns).toBe(RESOURCE_STAGE.dailyLimit);
  });

  it('跨日后每日次数重置，可再次扫荡 5 次', () => {
    resetUnlocked();
    useGame.getState().sweepResource(RESOURCE_STAGE.dailyLimit);
    expect(useGame.getState().daily.counters.resourceRuns).toBe(RESOURCE_STAGE.dailyLimit);
    expect(useGame.getState().sweepResource(1).reason).toBe('limit');

    setClock(() => NOW + DAY);
    useGame.setState({ resources: { ...useGame.getState().resources, stamina: 50 } }, false);
    const res = useGame.getState().sweepResource(1);
    expect(res.wins).toBe(1);
    expect(res.reason).toBe('');
    const s = useGame.getState();
    expect(s.daily.date).toBe(todayStr(NOW + DAY));
    expect(s.daily.counters.resourceRuns).toBe(1);
  });

  it('体力不足返回 stamina；空队伍返回 team', () => {
    resetUnlocked();
    useGame.setState({ resources: { ...useGame.getState().resources, stamina: RESOURCE_STAGE.cost - 1 } }, false);
    expect(useGame.getState().sweepResource(1)).toMatchObject({ wins: 0, attempts: 0, reason: 'stamina' });

    resetUnlocked();
    useGame.setState({ team: [] }, false);
    expect(useGame.getState().sweepResource(1)).toMatchObject({ wins: 0, attempts: 0, reason: 'team' });
  });

  it('旧档每日计数缺少 resourceRuns 时补齐为 0，不破坏已有计数', () => {
    const initial = createInitialState(NOW);
    const merged = mergePersisted(
      {
        ...initial,
        daily: { date: todayStr(NOW), staminaBought: 0, counters: { battlesWon: 2, summons: 1, runeUpgrades: 3, dungeonClears: 4 }, claimed: [] },
      },
      initial
    );
    expect(merged.daily.counters).toEqual({ battlesWon: 2, summons: 1, runeUpgrades: 3, dungeonClears: 4, resourceRuns: 0, stoneRuns: 0 });
  });
});

// ==================== 试玩修复 P0-5：扫荡体力净减少 / 掉落星级 ====================

describe('主线扫荡：连续 10 次体力严格等于 初始 - 10×消耗（升级不返体力）', () => {
  beforeEach(() => setClock(() => NOW));
  afterEach(() => resetClock());

  function setup() {
    const base = createInitialState(NOW);
    const strong: Monster = { ...base.monsters[0], star: 6, level: 30 };
    useGame.setState(
      {
        ...base,
        monsters: [strong],
        team: [strong.id],
        clearedStages: ['1-1'],
        stageStars: { '1-1': 3 },
        resources: { ...base.resources, stamina: 50 },
      },
      false
    );
    return { strong };
  }

  it('扫荡 1-1 十次：玩家升级但体力净减少 10×4=40，不因升级回体', () => {
    setup();
    const before = useGame.getState();
    const res = useGame.getState().sweep('story', '1-1', 10);
    expect(res.wins).toBe(10);
    expect(res.reason).toBe('');
    const after = useGame.getState();
    expect(after.player.level).toBeGreaterThan(before.player.level);
    expect(after.resources.stamina).toBe(50 - 10 * 4);
    expect(after.resources.gold).toBeGreaterThan(before.resources.gold);
  });

  it('扫荡后体力不足：剩余 9 体力时只扫 2 次，返回 stamina 且体力 = 1', () => {
    setup();
    useGame.setState({ resources: { ...useGame.getState().resources, stamina: 9 } }, false);
    const res = useGame.getState().sweep('story', '1-1', 10);
    expect(res.wins).toBe(2);
    expect(res.reason).toBe('stamina');
    expect(useGame.getState().resources.stamina).toBe(1);
  });

  it('3 章起灵宠掉落带星级（3★ 起），1 章仍为 2★', () => {
    const chapters = CHAPTERS.flatMap((c) => c.stages);
    const ch1 = chapters.filter((s) => s.chapter === 1);
    const ch3 = chapters.filter((s) => s.chapter === 3);
    expect(ch1.every((s) => (s.fodderStar ?? 2) === 2)).toBe(true);
    expect(ch3.every((s) => s.fodderStar === 3)).toBe(true);
  });
});
