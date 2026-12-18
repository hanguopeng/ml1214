import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENT_SAVE_VERSION,
  MIGRATIONS,
  SAVE_BACKUP_KEY,
  SAVE_KEY,
  allowSaveWrites,
  backupCurrentSave,
  createSaveStorage,
  exportSave,
  importSave,
  isSaveWriteBlocked,
  migrate,
  migrateForPersist,
  resetSaveRuntimeState,
} from '../src/game/save';
import { installStorage, type MemoryStorage } from './fakeStorage';

let env: { local: MemoryStorage; session: MemoryStorage; restore: () => void };

beforeEach(() => {
  env = installStorage();
  resetSaveRuntimeState();
});

afterEach(() => {
  resetSaveRuntimeState();
  env.restore();
  delete MIGRATIONS[0];
});

function rawPersist(state: unknown, version?: number): string {
  const obj: Record<string, unknown> = { state };
  if (version !== undefined) obj.version = version;
  return JSON.stringify(obj);
}

describe('存档迁移链 migrate()', () => {
  it('缺版本号的旧档按 v0 处理并迁移到当前版本', () => {
    const res = migrate({ onboarded: true, player: { name: 'A' } }, 0);
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.from).toBe(0);
    expect(res.to).toBe(CURRENT_SAVE_VERSION);
    expect(res.migrated).toBe(true);
    expect(res.state).toMatchObject({
      onboarded: true,
      player: { name: 'A' },
      version: CURRENT_SAVE_VERSION,
      resources: { runeDust: 0 },
      stats: { runeEquips: 0 },
      tutorialDone: false,
      tower: { bestFloor: 0, weekKey: '', weekCleared: 0 },
      checkin: { lastDate: '', totalDays: 0, claimed: [] },
      weekly: { weekKey: '', bestScore: 0, claimedTiers: [] },
    });
  });

  it('当前版本直接通过且不标记迁移', () => {
    const res = migrate({ a: 1 }, CURRENT_SAVE_VERSION);
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.migrated).toBe(false);
  });

  it('版本链按顺序执行：MIGRATIONS[n] 只在 fromVersion <= n 时运行', () => {
    const calls: string[] = [];
    MIGRATIONS[0] = (s) => {
      calls.push('m0');
      return { ...s, upgraded: true };
    };
    const fromZero = migrate({ a: 1 }, 0);
    expect(fromZero.status).toBe('ok');
    if (fromZero.status === 'ok') {
      expect(fromZero.migrated).toBe(true);
      expect(fromZero.state.upgraded).toBe(true);
      expect(fromZero.state.version).toBe(CURRENT_SAVE_VERSION);
    }
    expect(calls).toEqual(['m0']);
    const fromOne = migrate({ a: 1 }, 1);
    expect(fromOne.status).toBe('ok');
    if (fromOne.status === 'ok') {
      expect(fromOne.state.upgraded).toBeUndefined();
      expect(fromOne.state.version).toBe(CURRENT_SAVE_VERSION);
    }
    expect(calls).toEqual(['m0']);
    const fromCurrent = migrate({ a: 1 }, CURRENT_SAVE_VERSION);
    expect(fromCurrent.status).toBe('ok');
    if (fromCurrent.status === 'ok') expect(fromCurrent.state.upgraded).toBeUndefined();
    expect(calls).toEqual(['m0']);
  });

  it('版本高于当前：返回 newer，不迁移不降级', () => {
    const res = migrate({ a: 1 }, CURRENT_SAVE_VERSION + 5);
    expect(res.status).toBe('newer');
    if (res.status === 'newer') expect(res.state).toBeNull();
  });

  it('非对象存档视为 invalid', () => {
    for (const bad of [null, undefined, 123, 'abc', [], true]) {
      expect(migrate(bad, 1).status).toBe('invalid');
    }
  });

  it('迁移函数抛错或产出非对象时视为 invalid', () => {
    MIGRATIONS[0] = () => {
      throw new Error('boom');
    };
    expect(migrate({ a: 1 }, 0).status).toBe('invalid');
    MIGRATIONS[0] = () => 'not-an-object' as unknown as Record<string, unknown>;
    expect(migrate({ a: 1 }, 0).status).toBe('invalid');
  });

  it('migrateForPersist 失败返回 undefined（交给 merge 回退初始档）', () => {
    expect(migrateForPersist({ a: 1 }, CURRENT_SAVE_VERSION)).toEqual({ a: 1 });
    expect(migrateForPersist({ a: 1 }, 1)).toMatchObject({
      a: 1,
      version: CURRENT_SAVE_VERSION,
      resources: { runeDust: 0 },
    });
    expect(migrateForPersist(null, 1)).toBeUndefined();
    expect(migrateForPersist({ a: 1 }, CURRENT_SAVE_VERSION + 1)).toBeUndefined();
  });

  it('往返幂等：迁移不改变已是当前版本的存档内容', () => {
    const state = { onboarded: true, resources: { gold: 10 }, nested: { list: [1, 2, 3] } };
    const res = migrate(JSON.parse(JSON.stringify(state)), CURRENT_SAVE_VERSION);
    expect(res.status).toBe('ok');
    if (res.status === 'ok') expect(JSON.parse(JSON.stringify(res.state))).toEqual(state);
  });
});

describe('v1 → v2 迁移（W3 冻结 version 2）', () => {
  const V1_SAVE = {
    version: 1,
    onboarded: true,
    player: { name: '老玩家', level: 5, exp: 12 },
    resources: { stamina: 40, gems: 100, scrolls: 2, gold: 500 },
    items: { potionSmall: 1, potionMedium: 0, potionLarge: 0 },
    monsters: [{ id: 'm1', speciesId: 'chiyan', star: 4, level: 10, exp: 0, runes: {}, locked: false, createdAt: 0 }],
    team: ['m1'],
    runes: [
      {
        id: 'r1',
        setId: 'fatal',
        slot: 1,
        grade: 3,
        level: 2,
        main: { stat: 'atkFlat', base: 28, value: 32 },
        subs: [{ stat: 'critRate', value: 4 }],
        equippedBy: 'm1',
      },
    ],
    clearedStages: ['1-1'],
    stats: {
      totalSummons: 3,
      tenPulls: 0,
      stageClears: { '1-1': 1 },
      dungeonClears: {},
      runeUpgrades: 1,
      starUps: 0,
      maxStar: 4,
      battlesWon: 1,
    },
  };

  it('v1 存档补齐 W2 与 W3 字段，原有数据不丢', () => {
    const res = migrate(JSON.parse(JSON.stringify(V1_SAVE)), 1);
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.migrated).toBe(true);
    expect(res.state.version).toBe(2);
    const s = res.state as Record<string, any>;
    // 原有字段原样保留
    expect(s.player).toEqual(V1_SAVE.player);
    expect(s.resources.gold).toBe(500);
    expect(s.runes[0].id).toBe('r1');
    expect(s.runes[0].main).toEqual({ stat: 'atkFlat', base: 28, value: 32 });
    expect(s.runes[0].subs).toEqual([{ stat: 'critRate', value: 4 }]);
    // W2 字段补齐
    expect(s.stats.runeEquips).toBe(0);
    expect(s.tutorialDone).toBe(false);
    // 有通关记录的老档默认跳过新手引导
    expect(s.tutorialSkipped).toBe(true);
    // W3 字段补齐
    expect(s.resources.runeDust).toBe(0);
    expect(s.runes[0].reforgeCount).toBe(0);
    expect(s.runes[0].locked).toBe(false);
    expect(s.tower).toEqual({ bestFloor: 0, weekKey: '', weekCleared: 0 });
    expect(s.checkin).toEqual({ lastDate: '', totalDays: 0, claimed: [] });
    expect(s.weekly).toEqual({ weekKey: '', bestScore: 0, claimedTiers: [] });
  });

  it('无进度的旧档 tutorialSkipped 为 false；已存在的 W3 字段值不被覆盖', () => {
    const res = migrate(
      {
        version: 1,
        onboarded: false,
        resources: { gold: 10, runeDust: 55 },
        stats: { battlesWon: 0, runeEquips: 7 },
        runes: [{ id: 'r1', grade: 4, reforgeCount: 2, locked: true }],
        tower: { bestFloor: 12, weekKey: '2026-12-14', weekCleared: 3 },
        checkin: { lastDate: '2026-12-15', totalDays: 3, claimed: [1, 2, 3] },
        weekly: { weekKey: '2026-12-14', bestScore: 21000, claimedTiers: [0, 1] },
      },
      1
    );
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    const s = res.state as Record<string, any>;
    expect(s.tutorialSkipped).toBe(false);
    expect(s.tutorialDone).toBe(false);
    expect(s.resources.runeDust).toBe(55);
    expect(s.stats.runeEquips).toBe(7);
    expect(s.runes[0].reforgeCount).toBe(2);
    expect(s.runes[0].locked).toBe(true);
    expect(s.tower).toEqual({ bestFloor: 12, weekKey: '2026-12-14', weekCleared: 3 });
    expect(s.checkin).toEqual({ lastDate: '2026-12-15', totalDays: 3, claimed: [1, 2, 3] });
    expect(s.weekly).toEqual({ weekKey: '2026-12-14', bestScore: 21000, claimedTiers: [0, 1] });
  });

  it('链式等价：v0 与 v1 旧档走完整链后结果一致', () => {
    const fromZero = migrate(JSON.parse(JSON.stringify(V1_SAVE)), 0);
    const fromOne = migrate(JSON.parse(JSON.stringify(V1_SAVE)), 1);
    expect(fromZero.status).toBe('ok');
    expect(fromOne.status).toBe('ok');
    if (fromZero.status === 'ok' && fromOne.status === 'ok') {
      expect(fromZero.state).toEqual(fromOne.state);
    }
  });

  it('迁移结果往返幂等：已是 v2 的存档再过一次 migrate 不变', () => {
    const first = migrate(JSON.parse(JSON.stringify(V1_SAVE)), 1);
    expect(first.status).toBe('ok');
    if (first.status !== 'ok') return;
    const again = migrate(JSON.parse(JSON.stringify(first.state)), 2);
    expect(again.status).toBe('ok');
    if (again.status === 'ok') expect(again.state).toEqual(first.state);
  });

  it('mergePersisted：旧档缺 W3 字段补默认值（粉尘 0 而非初始 30），跨周状态重置', async () => {
    const { mergePersisted, createInitialState } = await import('../src/game/store');
    const { setClock, resetClock } = await import('../src/game/clock');
    const { weekKeyStr } = await import('../src/game/constants');
    const NOW = new Date('2026-12-16T10:00:00').getTime();
    setClock(() => NOW);
    try {
      const base = createInitialState(NOW);
      expect(base.version).toBe(CURRENT_SAVE_VERSION);
      expect(base.resources.runeDust).toBe(30);
      const merged = mergePersisted(
        {
          onboarded: true,
          resources: { stamina: 10, gems: 0, scrolls: 0, gold: 0 },
          runes: [
            {
              id: 'r1',
              setId: 'fatal',
              slot: 1,
              grade: 3,
              level: 0,
              main: { stat: 'atkFlat', base: 28, value: 28 },
              subs: [],
              equippedBy: null,
            },
          ],
          tower: { bestFloor: 8, weekKey: '2020-01-06', weekCleared: 8 },
          weekly: { weekKey: '2020-01-06', bestScore: 12345, claimedTiers: [0, 1] },
        },
        base
      );
      expect(merged.resources.runeDust).toBe(0);
      expect(merged.resources.gold).toBe(0);
      expect(merged.runes[0].reforgeCount).toBe(0);
      expect(merged.runes[0].locked).toBe(false);
      expect(merged.tower).toEqual({ bestFloor: 8, weekKey: weekKeyStr(NOW), weekCleared: 0 });
      expect(merged.weekly).toEqual({ weekKey: weekKeyStr(NOW), bestScore: 0, claimedTiers: [] });
      expect(merged.checkin).toEqual({ lastDate: '', totalDays: 0, claimed: [] });
      expect(merged.stats.towerClears).toEqual({});
    } finally {
      resetClock();
    }
  });
});

describe('存储层 createSaveStorage()', () => {
  const storage = createSaveStorage();

  it('正常读取当前版本存档，不产生备份', () => {
    const raw = rawPersist({ onboarded: true }, CURRENT_SAVE_VERSION);
    env.local.setItem(SAVE_KEY, raw);
    expect(storage.getItem(SAVE_KEY)).toBe(raw);
    expect(env.local.getItem(SAVE_BACKUP_KEY)).toBeNull();
  });

  it('损坏 JSON：备份原串、返回 null、状态 corrupted', () => {
    env.local.setItem(SAVE_KEY, '{not-json');
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(env.local.getItem(SAVE_BACKUP_KEY)).toBe('{not-json');
    expect(isSaveWriteBlocked()).toBe(false);
  });

  it('结构不合法（state 不是对象）：按损坏处理', () => {
    const raw = JSON.stringify({ state: 123, version: 1 });
    env.local.setItem(SAVE_KEY, raw);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(env.local.getItem(SAVE_BACKUP_KEY)).toBe(raw);
  });

  it('低版本存档：迁移前先留底备份，仍返回原始串交给 zustand 迁移', () => {
    const raw = rawPersist({ onboarded: true }, 0);
    env.local.setItem(SAVE_KEY, raw);
    expect(storage.getItem(SAVE_KEY)).toBe(raw);
    expect(env.local.getItem(SAVE_BACKUP_KEY)).toBe(raw);
  });

  it('高版本存档：备份、返回 null、锁定写入并保留原 key', () => {
    const raw = rawPersist({ onboarded: true }, CURRENT_SAVE_VERSION + 1);
    env.local.setItem(SAVE_KEY, raw);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(env.local.getItem(SAVE_BACKUP_KEY)).toBe(raw);
    expect(isSaveWriteBlocked()).toBe(true);
    // 锁定期间写入/删除都不生效，原 key 不被覆盖
    storage.setItem(SAVE_KEY, rawPersist({ onboarded: false }, 1));
    expect(env.local.getItem(SAVE_KEY)).toBe(raw);
    storage.removeItem(SAVE_KEY);
    expect(env.local.getItem(SAVE_KEY)).toBe(raw);
    // 重置/导入后解除锁定
    allowSaveWrites();
    expect(isSaveWriteBlocked()).toBe(false);
    storage.setItem(SAVE_KEY, rawPersist({ onboarded: false }, 1));
    expect(env.local.getItem(SAVE_KEY)).toBe(rawPersist({ onboarded: false }, 1));
  });

  it('backupCurrentSave 把主存档原样写入备份键', () => {
    const raw = rawPersist({ onboarded: true }, CURRENT_SAVE_VERSION);
    env.local.setItem(SAVE_KEY, raw);
    backupCurrentSave();
    expect(env.local.getItem(SAVE_BACKUP_KEY)).toBe(raw);
  });
});

describe('导出 / 导入 exportSave() / importSave()', () => {
  it('导出后可原样导入（往返一致）', () => {
    const state = { onboarded: true, player: { name: '测试员' }, monsters: [{ id: 'm1' }] };
    const text = exportSave(state, '1.0.0', 1700000000000);
    const file = JSON.parse(text);
    expect(file.format).toBe('starbond-save');
    expect(file.version).toBe(CURRENT_SAVE_VERSION);
    expect(file.appVersion).toBe('1.0.0');
    const res = importSave(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state).toEqual(state);
      expect(res.migrated).toBe(false);
    }
  });

  it('非 JSON → parse；格式不符 → invalid', () => {
    const bad1 = importSave('not json');
    expect(bad1.ok).toBe(false);
    if (!bad1.ok) expect(bad1.error).toBe('parse');
    const bad2 = importSave(JSON.stringify({ hello: 1 }));
    expect(bad2.ok).toBe(false);
    if (!bad2.ok) expect(bad2.error).toBe('invalid');
    const bad3 = importSave(JSON.stringify({ format: 'starbond-save', state: 'x', version: 1 }));
    expect(bad3.ok).toBe(false);
    if (!bad3.ok) expect(bad3.error).toBe('invalid');
  });

  it('高版本存档拒绝导入（version），不覆盖现有存档', () => {
    const text = JSON.stringify({
      format: 'starbond-save',
      appVersion: '9.0.0',
      savedAt: 0,
      version: CURRENT_SAVE_VERSION + 3,
      state: { onboarded: true },
    });
    const res = importSave(text);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('version');
  });

  it('低版本存档导入时走同一迁移链', () => {
    MIGRATIONS[0] = (s) => ({ ...s, migratedFromV0: true });
    const text = JSON.stringify({ format: 'starbond-save', appVersion: '0.9.0', savedAt: 0, version: 0, state: { a: 1 } });
    const res = importSave(text);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.migrated).toBe(true);
      expect(res.state).toMatchObject({ a: 1, migratedFromV0: true });
    }
  });
});

describe('store 集成：导出 / 导入 / 不变量修复', () => {
  it('exportSaveData 输出 starbond-save 文本，importSaveData 能恢复存档；坏文本被拒绝', async () => {
    const { useGame, mergePersisted, createInitialState } = await import('../src/game/store');
    const g = useGame.getState();
    g.completeOnboarding('导出测试');
    const text = g.exportSaveData();
    const parsed = JSON.parse(text);
    expect(parsed.format).toBe('starbond-save');
    expect(parsed.state.player.name).toBe('导出测试');

    // 改坏当前状态后再导入，应恢复
    useGame.setState({ player: { ...useGame.getState().player, name: '被改坏' } });
    const res = useGame.getState().importSaveData(text);
    expect(res.ok).toBe(true);
    expect(useGame.getState().player.name).toBe('导出测试');

    const bad = useGame.getState().importSaveData('{oops');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toBe('parse');
    expect(useGame.getState().player.name).toBe('导出测试');

    // mergePersisted 不变量修复：悬空队伍 / 符文主人被清理
    const base = createInitialState(1700000000000);
    const merged = mergePersisted(
      {
        onboarded: true,
        monsters: [{ id: 'm1', speciesId: 'chiyan', star: 4, level: 10, exp: 0, runes: {}, locked: false, createdAt: 0 }],
        team: ['m1', 'ghost-1', 'ghost-2'],
        runes: [
          { id: 'r1', setId: 'fatal', slot: 1, grade: 3, level: 0, main: { stat: 'atk', base: 1, value: 1 }, subs: [], equippedBy: 'ghost-1' },
        ],
        daily: null,
      },
      base
    );
    expect(merged.team).toEqual(['m1']);
    expect(merged.runes[0].equippedBy).toBeNull();
    expect(merged.daily.counters).toBeDefined();
  });
});
