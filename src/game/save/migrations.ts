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
export const CURRENT_SAVE_VERSION = 2;

export type SaveMigration = (state: Record<string, unknown>) => Record<string, unknown>;

function isPlainObjectLocal(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * 版本链：MIGRATIONS[n] 把 version n 的存档升级到 n+1。
 * - v0 → v1：结构一致（无字段差异，缺省直接跳过该步）。
 * - v1 → v2（W3 冻结）：补齐 W2 引导标记与 W3 新字段 —— 符文粉尘 `resources.runeDust`、
 *   符文 `reforgeCount / locked`、`tower`（无尽爬塔）、`checkin`（7 日累计签到）、`weekly`（塔顶周常计分）。
 */
export const MIGRATIONS: Record<number, SaveMigration> = {
  1: (state) => {
    const resources = isPlainObjectLocal(state.resources) ? { ...state.resources } : {};
    if (typeof resources.runeDust !== 'number' || !Number.isFinite(resources.runeDust)) resources.runeDust = 0;

    const stats = isPlainObjectLocal(state.stats) ? { ...state.stats } : {};
    if (typeof stats.runeEquips !== 'number') stats.runeEquips = 0;

    const runes = Array.isArray(state.runes)
      ? state.runes.map((r) => {
          if (!isPlainObjectLocal(r)) return r;
          return {
            ...r,
            reforgeCount: typeof r.reforgeCount === 'number' ? r.reforgeCount : 0,
            locked: typeof r.locked === 'boolean' ? r.locked : false,
          };
        })
      : state.runes;

    const clearedStages = Array.isArray(state.clearedStages) ? state.clearedStages : [];
    const tutorialSkipped =
      typeof state.tutorialSkipped === 'boolean'
        ? state.tutorialSkipped
        : clearedStages.length > 0 || (typeof stats.battlesWon === 'number' && stats.battlesWon > 0);
    const tutorialDone = typeof state.tutorialDone === 'boolean' ? state.tutorialDone : false;

    const tower = isPlainObjectLocal(state.tower)
      ? { bestFloor: 0, weekKey: '', weekCleared: 0, ...state.tower }
      : { bestFloor: 0, weekKey: '', weekCleared: 0 };
    const checkinSrc = isPlainObjectLocal(state.checkin) ? state.checkin : {};
    const checkin = {
      lastDate: typeof checkinSrc.lastDate === 'string' ? checkinSrc.lastDate : '',
      totalDays: typeof checkinSrc.totalDays === 'number' ? checkinSrc.totalDays : 0,
      claimed: Array.isArray(checkinSrc.claimed) ? checkinSrc.claimed : [],
    };
    const weeklySrc = isPlainObjectLocal(state.weekly) ? state.weekly : {};
    const weekly = {
      weekKey: typeof weeklySrc.weekKey === 'string' ? weeklySrc.weekKey : '',
      bestScore: typeof weeklySrc.bestScore === 'number' ? weeklySrc.bestScore : 0,
      claimedTiers: Array.isArray(weeklySrc.claimedTiers) ? weeklySrc.claimedTiers : [],
    };

    return {
      ...state,
      version: 2,
      resources,
      stats,
      runes,
      tutorialSkipped,
      tutorialDone,
      tower,
      checkin,
      weekly,
    };
  },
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
