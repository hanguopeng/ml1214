import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState, mergePersisted, useGame } from '../src/game/store';
import { TEAM_PRESET_MAX } from '../src/game/constants';
import { resetClock, setClock } from '../src/game/clock';

const NOW = new Date('2026-12-28T10:00:00').getTime();

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

describe('队伍方案（预设编队）', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('保存当前队伍：记录顺序（第 1 位为队长）与名称，未填名称自动命名「方案 N」', () => {
    const s0 = useGame.getState();
    expect(s0.teamPresets).toEqual([]);
    const p1 = useGame.getState().saveTeamPreset('推图队');
    expect(p1).not.toBeNull();
    expect(p1!.name).toBe('推图队');
    expect(p1!.team).toEqual(s0.team);
    const p2 = useGame.getState().saveTeamPreset('   ');
    expect(p2!.name).toBe('方案 2');
    expect(useGame.getState().teamPresets.map((p) => p.name)).toEqual(['推图队', '方案 2']);
  });

  it('队伍为空时不能保存；最多保存 5 个方案，超出返回 null 且不覆盖已有方案', () => {
    useGame.getState().setTeam([]);
    expect(useGame.getState().saveTeamPreset('空队')).toBeNull();
    reset();
    for (let i = 0; i < TEAM_PRESET_MAX; i++) {
      expect(useGame.getState().saveTeamPreset(`方案${i + 1}`)).not.toBeNull();
    }
    expect(useGame.getState().saveTeamPreset('第六个')).toBeNull();
    expect(useGame.getState().teamPresets).toHaveLength(TEAM_PRESET_MAX);
    expect(useGame.getState().teamPresets.map((p) => p.name)).toEqual(['方案1', '方案2', '方案3', '方案4', '方案5']);
  });

  it('应用方案：恢复顺序并计入 teamEdits；忽略已不在背包的灵兽并返回 missing', () => {
    const s0 = useGame.getState();
    const original = [...s0.team];
    const preset = useGame.getState().saveTeamPreset('推图队')!;
    const edits0 = useGame.getState().stats.teamEdits ?? 0;

    // 换一支只有 2 只的队伍
    useGame.getState().setTeam([original[2], original[3]]);
    expect(useGame.getState().team).toHaveLength(2);

    const res = useGame.getState().applyTeamPreset(preset.id);
    expect(res).toEqual({ applied: 4, missing: 0 });
    expect(useGame.getState().team).toEqual(original);
    expect(useGame.getState().stats.teamEdits ?? 0).toBeGreaterThan(edits0);

    // 模拟方案中的一只灵兽被消耗（从 monsters 移除）
    const consumed = original[3];
    useGame.setState({ monsters: useGame.getState().monsters.filter((m) => m.id !== consumed) });
    const res2 = useGame.getState().applyTeamPreset(preset.id);
    expect(res2).toEqual({ applied: 3, missing: 1 });
    expect(useGame.getState().team).toEqual(original.slice(0, 3));
  });

  it('方案中的灵兽全部失效时应用返回 applied 0 且不改变当前队伍', () => {
    const preset = useGame.getState().saveTeamPreset('旧队')!;
    const keep = { ...useGame.getState().monsters[0], id: 'm_other' };
    useGame.setState({ monsters: [keep], team: [keep.id] });
    const res = useGame.getState().applyTeamPreset(preset.id);
    expect(res).toEqual({ applied: 0, missing: 4 });
    expect(useGame.getState().team).toEqual([keep.id]);
    expect(useGame.getState().applyTeamPreset('not-exist')).toBeNull();
  });

  it('重命名与删除：空名拒绝、非法 id 返回 false', () => {
    const p = useGame.getState().saveTeamPreset('方案 A')!;
    expect(useGame.getState().renameTeamPreset(p.id, '   ')).toBe(false);
    expect(useGame.getState().renameTeamPreset('not-exist', 'x')).toBe(false);
    expect(useGame.getState().renameTeamPreset(p.id, '星塔队')).toBe(true);
    expect(useGame.getState().teamPresets[0].name).toBe('星塔队');
    expect(useGame.getState().deleteTeamPreset('not-exist')).toBe(false);
    expect(useGame.getState().deleteTeamPreset(p.id)).toBe(true);
    expect(useGame.getState().teamPresets).toEqual([]);
  });

  it('旧档兼容：mergePersisted 缺省补 []，非法条目被清洗（缺 id/名称/队伍为空丢弃、超 4 只截断、最多 5 个）', () => {
    const current = createInitialState(NOW);
    const base = { ...current, onboarded: true } as unknown as Record<string, unknown>;
    delete base.teamPresets;
    const merged = mergePersisted(base, current);
    expect(merged.teamPresets).toEqual([]);

    const m0 = current.monsters[0].id;
    const m1 = current.monsters[1].id;
    const dirty = {
      ...current,
      teamPresets: [
        { id: 'ok', name: '有效', team: [m0, m0, m1, 'ghost', 'extra'], savedAt: 5 },
        { id: '', name: '缺id', team: [m0], savedAt: 1 },
        { id: 'noname', name: '   ', team: [m0], savedAt: 1 },
        { id: 'empty', name: '空队', team: [], savedAt: 1 },
        'bad',
        { id: 'n1', name: 'n1', team: [m0] },
        { id: 'n2', name: 'n2', team: [m0] },
        { id: 'n3', name: 'n3', team: [m0] },
        { id: 'n4', name: 'n4', team: [m0] },
        { id: 'n5', name: 'n5', team: [m0] },
      ],
    };
    const merged2 = mergePersisted(dirty as unknown as Record<string, unknown>, current);
    expect(merged2.teamPresets.map((p) => p.id)).toEqual(['ok', 'n1', 'n2', 'n3', 'n4']);
    expect(merged2.teamPresets[0].team).toEqual([m0, m1, 'ghost', 'extra']);
    expect(merged2.teamPresets[1].savedAt).toBe(0);
  });
});
