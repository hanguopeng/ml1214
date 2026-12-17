export * from './migrations';
export * from './storage';
export * from './io';

/**
 * 数据层接口（P2 云存档预留，本地适配器为当前唯一实现）
 * - load/save/clear：整包快照读写（SaveEnvelope = { version, savedAt, data }）
 * - sync：云同步占位，本期只留签名，不实现
 */
import type { GameData } from '../store';

export interface SaveEnvelope {
  version: number;
  savedAt: number;
  data: GameData;
}

export interface SaveMeta {
  schemaVersion: number;
  updatedAt: number;
  deviceId: string;
  revision?: string;
  contentVersion?: string;
}

export interface SaveStorage {
  load(): Promise<SaveEnvelope | null>;
  save(data: GameData, meta: SaveMeta): Promise<void>;
  clear(): Promise<void>;
  sync?(remoteRevision?: string): Promise<{ status: 'ok' | 'conflict' | 'offline'; revision?: string }>;
}
