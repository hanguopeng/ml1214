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
    expect(res.state).toEqual({ onboarded: true, player: { name: 'A' } });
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
    }
    expect(calls).toEqual(['m0']);
    const fromOne = migrate({ a: 1 }, CURRENT_SAVE_VERSION);
    expect(fromOne.status).toBe('ok');
    if (fromOne.status === 'ok') expect(fromOne.state.upgraded).toBeUndefined();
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
    expect(migrateForPersist({ a: 1 }, 1)).toEqual({ a: 1 });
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
