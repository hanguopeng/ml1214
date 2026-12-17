import type { StateStorage } from 'zustand/middleware';
import { CURRENT_SAVE_VERSION, SAVE_BACKUP_KEY, SAVE_KEY, isPlainObject } from './migrations';

/**
 * 存档存储层：把 zustand persist 的读写包一层，负责
 * - 解析失败（损坏 JSON / 结构不合法）：备份原串到 `starbond-save-v1-backup`，返回 null 进入初始档并提示；
 * - 版本低于当前：迁移前先留底备份；
 * - 版本高于当前（降级运行）：备份并锁定写入，保留原 key 不被覆盖，提示用户升级。
 */
export type SaveLoadStatus = 'ok' | 'corrupted' | 'newer';

let loadStatus: SaveLoadStatus = 'ok';
let writeBlocked = false;

export function getSaveLoadStatus(): SaveLoadStatus {
  return loadStatus;
}

export function isSaveWriteBlocked(): boolean {
  return writeBlocked;
}

/** 重置存档 / 导入存档后解除"高版本锁定"，恢复正常写入 */
export function allowSaveWrites(): void {
  writeBlocked = false;
  loadStatus = 'ok';
}

/** 仅供测试：还原模块内状态 */
export function resetSaveRuntimeState(): void {
  writeBlocked = false;
  loadStatus = 'ok';
}

function safeGet(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    /* 隐私模式 / 配额不足：静默降级，不阻塞游戏 */
  }
}

function safeRemove(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function backupRaw(raw: string): void {
  safeSet(SAVE_BACKUP_KEY, raw);
}

/** 把当前主存档原样写入备份键（导入存档前调用） */
export function backupCurrentSave(): void {
  const raw = safeGet(SAVE_KEY);
  if (raw != null) backupRaw(raw);
}

export function createSaveStorage(): StateStorage {
  return {
    getItem: (name: string) => {
      const raw = safeGet(name);
      if (raw == null) {
        loadStatus = 'ok';
        return null;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        backupRaw(raw);
        loadStatus = 'corrupted';
        return null;
      }
      if (!isPlainObject(parsed) || !isPlainObject(parsed.state)) {
        backupRaw(raw);
        loadStatus = 'corrupted';
        return null;
      }
      const version = typeof parsed.version === 'number' ? parsed.version : 0;
      if (version > CURRENT_SAVE_VERSION) {
        backupRaw(raw);
        writeBlocked = true;
        loadStatus = 'newer';
        return null;
      }
      if (version < CURRENT_SAVE_VERSION) backupRaw(raw);
      return raw;
    },
    setItem: (name: string, value: string) => {
      if (writeBlocked) return;
      safeSet(name, value);
    },
    removeItem: (name: string) => {
      if (writeBlocked) return;
      safeRemove(name);
    },
  };
}

/** 供测试/兜底使用：直接清空主存档键（不动备份） */
export function clearMainSave(): void {
  safeRemove(SAVE_KEY);
}
