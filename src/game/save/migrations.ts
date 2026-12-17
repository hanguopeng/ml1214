/**
 * 存档版本迁移链（纯函数，不依赖 localStorage / React，可单测）
 *
 * 规则：
 * - 存档键沿用 `starbond-save-v1`（键名带 v1 是历史遗留，改键名会丢档，版本控制交给 `version` 字段）。
 * - `CURRENT_SAVE_VERSION` 表示当前代码期望的存档结构版本；每次结构变更 +1，并在 MIGRATIONS 登记 n → n+1 的迁移函数。
 * - 缺 version 的旧档按 0 处理；version 高于当前（降级运行）不迁移、不降级，交由存储层备份并锁定写入。
 * - 迁移函数抛错或产出非对象时视为无效存档，返回 invalid，由上层备份并回退初始档。
 */

export const SAVE_KEY = 'starbond-save-v1';
export const SAVE_BACKUP_KEY = 'starbond-save-v1-backup';
export const CURRENT_SAVE_VERSION = 1;

export type SaveMigration = (state: Record<string, unknown>) => Record<string, unknown>;

/**
 * 版本链：MIGRATIONS[n] 把 version n 的存档升级到 n+1。
 * 目前 CURRENT_SAVE_VERSION = 1，尚无历史版本需要转换；
 * W3 新增字段（重铸 / 签到）时在此登记 1 → 2 并在同 PR 升 CURRENT_SAVE_VERSION。
 */
export const MIGRATIONS: Record<number, SaveMigration> = {
  // 0: (state) => state, // v0（早期无版本号存档）→ v1：结构一致
};

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export type MigrateResult =
  | { status: 'ok'; state: Record<string, unknown>; from: number; to: number; migrated: boolean }
  | { status: 'newer'; state: null; from: number; to: number; migrated: false }
  | { status: 'invalid'; state: null; from: number; to: number; migrated: false };

export function migrate(persisted: unknown, fromVersion: number): MigrateResult {
  const from = Number.isFinite(fromVersion) && fromVersion > 0 ? Math.floor(fromVersion) : 0;
  if (!isPlainObject(persisted)) {
    return { status: 'invalid', state: null, from, to: CURRENT_SAVE_VERSION, migrated: false };
  }
  if (from > CURRENT_SAVE_VERSION) {
    return { status: 'newer', state: null, from, to: CURRENT_SAVE_VERSION, migrated: false };
  }
  let state: Record<string, unknown> = persisted;
  let v = from;
  while (v < CURRENT_SAVE_VERSION) {
    const step = MIGRATIONS[v];
    if (step) {
      try {
        state = step(state);
      } catch {
        return { status: 'invalid', state: null, from, to: CURRENT_SAVE_VERSION, migrated: false };
      }
      if (!isPlainObject(state)) {
        return { status: 'invalid', state: null, from, to: CURRENT_SAVE_VERSION, migrated: false };
      }
    }
    v++;
  }
  return { status: 'ok', state, from, to: CURRENT_SAVE_VERSION, migrated: from !== CURRENT_SAVE_VERSION };
}

/** zustand persist.migrate 适配：失败返回 undefined，由 merge 回退到初始档 */
export function migrateForPersist(persisted: unknown, fromVersion: number): Record<string, unknown> | undefined {
  const res = migrate(persisted, fromVersion);
  return res.status === 'ok' ? res.state : undefined;
}
