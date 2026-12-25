import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createInitialState,
  mergePersisted,
  missionViews,
  tutorialView,
  useGame,
} from '../src/game/store';
import { missionProgress } from '../src/game/missions';
import { MISSIONS, MISSION_MAP } from '../src/data/missions';
import { resetClock, setClock } from '../src/game/clock';

const NOW = new Date('2026-12-18T10:00:00').getTime();

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

describe('新手引导链', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('MISSIONS 前 7 条按引导顺序排列，并包含首次编队 / 升星 / 配装任务', () => {
    expect(MISSIONS.slice(0, 7).map((m) => m.id)).toEqual([
      'm_summon',
      'm_stage11',
      'm_stage14',
      'm_dungeon1',
      'm_team',
      'm_star3',
      'm_equip',
    ]);
    expect(MISSION_MAP.m_team.metric).toBe('teamEdits');
    const equip = MISSION_MAP.m_equip;
    expect(equip).toBeDefined();
    expect(equip.metric).toBe('runeEquips');
    expect(equip.target).toBe(1);
    expect(equip.reward.gold).toBeGreaterThan(0);
    // 原有任务仍保留
    expect(MISSION_MAP.m_rune).toBeDefined();
    expect(MISSIONS.length).toBe(16);
  });

  it('新档 runeEquips 为 0，开局预装符文不计数；equipRune 递增并完成 m_equip', () => {
    const s0 = useGame.getState();
    expect(s0.stats.runeEquips).toBe(0);
    // 开局预装 6 件符文
    expect(Object.keys(s0.monsters[0].runes).length).toBe(6);
    expect(missionProgress(MISSION_MAP.m_equip, s0.stats)).toBe(0);

    const healer = s0.monsters[1];
    const extra = s0.runes.find((r) => r.id === 'r_starter_e1')!;
    expect(extra.equippedBy).toBeNull();
    expect(useGame.getState().equipRune(extra.id, healer.id)).toBe(true);

    const s1 = useGame.getState();
    expect(s1.stats.runeEquips).toBe(1);
    expect(missionProgress(MISSION_MAP.m_equip, s1.stats)).toBe(1);
    const view = missionViews(s1).find((v) => v.def.id === 'm_equip')!;
    expect(view.complete).toBe(true);
    expect(useGame.getState().claimMission('m_equip')).not.toBeNull();
  });

  it('quickEquip 与 applyRunePreset 成功时也累计 runeEquips', () => {
    const s0 = useGame.getState();
    const healer = s0.monsters[1];
    const n = useGame.getState().quickEquip(healer.id);
    expect(n).toBeGreaterThan(0);
    expect(useGame.getState().stats.runeEquips).toBe(1);

    reset();
    const carry = useGame.getState().monsters[0];
    expect(useGame.getState().saveRunePreset(carry.id, 'a')).toBe(true);
    expect(useGame.getState().applyRunePreset(carry.id, 'a')).toBe(6);
    expect(useGame.getState().stats.runeEquips).toBe(1);

    // 应用不存在/为空的方案不计数
    const fodder = useGame.getState().monsters[2];
    expect(useGame.getState().applyRunePreset(fodder.id, 'a')).toBe(0);
    expect(useGame.getState().stats.runeEquips).toBe(1);
  });

  it('missionProgress 支持 runeEquips 指标', () => {
    const base = createInitialState(NOW);
    const def = MISSION_MAP.m_equip;
    expect(missionProgress(def, { ...base.stats, runeEquips: 0 })).toBe(0);
    expect(missionProgress(def, { ...base.stats, runeEquips: 1 })).toBe(1);
    expect(missionProgress(def, { ...base.stats, runeEquips: 4 })).toBe(4);
  });

  it('tutorialView 按 7 步任务进度实时推进，全部完成时 allDone=true', () => {
    const base = createInitialState(NOW);
    const v0 = tutorialView({ stats: base.stats, tutorialSkipped: false });
    expect(v0.steps.map((s) => s.id)).toEqual([
      'm_summon',
      'm_stage11',
      'm_stage14',
      'm_dungeon1',
      'm_team',
      'm_star3',
      'm_equip',
    ]);
    expect(v0.currentIndex).toBe(0);
    expect(v0.current?.id).toBe('m_summon');
    expect(v0.allDone).toBe(false);
    expect(v0.doneCount).toBe(0);

    const step = (
      patch: Partial<typeof base.stats>
    ) => tutorialView({ stats: { ...base.stats, ...patch }, tutorialSkipped: false });

    const v1 = step({ totalSummons: 1 });
    expect(v1.currentIndex).toBe(1);
    expect(v1.current?.id).toBe('m_stage11');
    expect(v1.doneCount).toBe(1);

    const v2 = step({ totalSummons: 1, stageClears: { '1-1': 1 } });
    expect(v2.current?.id).toBe('m_stage14');

    const v3 = step({ totalSummons: 1, stageClears: { '1-1': 1, '1-4': 1 } });
    expect(v3.current?.id).toBe('m_dungeon1');

    const v4 = step({
      totalSummons: 1,
      stageClears: { '1-1': 1, '1-4': 1 },
      dungeonClears: { '1': 1 },
    });
    expect(v4.current?.id).toBe('m_team');

    const v4b = step({
      totalSummons: 1,
      stageClears: { '1-1': 1, '1-4': 1 },
      dungeonClears: { '1': 1 },
      teamEdits: 1,
    });
    expect(v4b.current?.id).toBe('m_star3');

    const v5 = step({
      totalSummons: 1,
      stageClears: { '1-1': 1, '1-4': 1 },
      dungeonClears: { '1': 1 },
      teamEdits: 1,
      starUps: 1,
    });
    expect(v5.current?.id).toBe('m_equip');

    const v6 = step({
      totalSummons: 1,
      stageClears: { '1-1': 1, '1-4': 1 },
      dungeonClears: { '1': 1 },
      teamEdits: 1,
      starUps: 1,
      runeEquips: 1,
    });
    expect(v6.allDone).toBe(true);
    expect(v6.current).toBeNull();
    expect(v6.currentIndex).toBe(7);
    expect(v6.doneCount).toBe(7);
  });

  it('setTeam 调整队伍会累计 teamEdits；相同队伍不累计', () => {
    const base = createInitialState(NOW);
    useGame.setState({ ...base, team: base.monsters.slice(0, 4).map((m) => m.id) }, false);
    const before = useGame.getState().stats.teamEdits ?? 0;
    const [a, b, c, d] = useGame.getState().team;
    useGame.getState().setTeam([a, b, c, d]);
    expect(useGame.getState().stats.teamEdits ?? 0).toBe(before);
    useGame.getState().setTeam([a, b, c]);
    expect(useGame.getState().stats.teamEdits ?? 0).toBe(before + 1);
  });

  it('skipTutorial 置 tutorialSkipped=true 且不依赖任务进度', () => {
    expect(useGame.getState().tutorialSkipped).toBe(false);
    useGame.getState().skipTutorial();
    const s = useGame.getState();
    expect(s.tutorialSkipped).toBe(true);
    const v = tutorialView(s);
    expect(v.skipped).toBe(true);
    expect(v.allDone).toBe(false);
  });

  it('mergePersisted 兼容旧档：补齐 runeEquips / tutorialSkipped / tutorialDone', () => {
    const base = createInitialState(NOW);

    // 无进度旧档：缺省补 0 与 false
    const oldEmpty = mergePersisted({ onboarded: true }, base);
    expect(oldEmpty.stats.runeEquips).toBe(0);
    expect(oldEmpty.tutorialSkipped).toBe(false);
    expect(oldEmpty.tutorialDone).toBe(false);

    // 有战斗进度旧档：默认跳过引导
    const oldProgress = mergePersisted(
      { onboarded: true, stats: { battlesWon: 2 } },
      base
    );
    expect(oldProgress.tutorialSkipped).toBe(true);
    expect(oldProgress.stats.runeEquips).toBe(0);

    // 有关卡进度旧档：默认跳过引导
    const oldCleared = mergePersisted(
      { onboarded: true, clearedStages: ['1-1'] },
      base
    );
    expect(oldCleared.tutorialSkipped).toBe(true);

    // 显式保存的 false 优先，不被进度推断覆盖
    const explicitFalse = mergePersisted(
      { onboarded: true, tutorialSkipped: false, stats: { battlesWon: 5 } },
      base
    );
    expect(explicitFalse.tutorialSkipped).toBe(false);

    // 新字段原样保留
    const newSave = mergePersisted(
      {
        onboarded: true,
        tutorialSkipped: true,
        tutorialDone: true,
        stats: { runeEquips: 3 },
      },
      base
    );
    expect(newSave.stats.runeEquips).toBe(3);
    expect(newSave.tutorialSkipped).toBe(true);
    expect(newSave.tutorialDone).toBe(true);
  });
});
