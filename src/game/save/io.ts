import { CURRENT_SAVE_VERSION, isPlainObject, migrate } from './migrations';

/** 存档导出文件格式（与 localStorage 中的 persist 结构解耦，可跨版本导入） */
export interface SaveFile {
  format: 'starbond-save';
  appVersion: string;
  savedAt: number;
  version: number;
  state: Record<string, unknown>;
}

export function exportSave(state: Record<string, unknown>, appVersion: string, now: number): string {
  const file: SaveFile = {
    format: 'starbond-save',
    appVersion,
    savedAt: now,
    version: CURRENT_SAVE_VERSION,
    state,
  };
  return JSON.stringify(file, null, 2);
}

export type ImportError = 'parse' | 'version' | 'invalid';
export type ImportResult =
  | { ok: true; state: Record<string, unknown>; migrated: boolean; from: number }
  | { ok: false; error: ImportError };

/**
 * 解析导出的存档文本：
 * - 非 JSON → parse；非本格式 → invalid；
 * - 版本高于当前 → version（拒绝导入，不覆盖现有存档）；
 * - 低版本 → 走同一迁移链升级后返回。
 */
export function importSave(text: string): ImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'parse' };
  }
  if (!isPlainObject(parsed) || parsed.format !== 'starbond-save' || !isPlainObject(parsed.state)) {
    return { ok: false, error: 'invalid' };
  }
  const version = typeof parsed.version === 'number' ? parsed.version : 0;
  const res = migrate(parsed.state, version);
  if (res.status === 'newer') return { ok: false, error: 'version' };
  if (res.status !== 'ok') return { ok: false, error: 'invalid' };
  return { ok: true, state: res.state, migrated: res.migrated, from: res.from };
}
