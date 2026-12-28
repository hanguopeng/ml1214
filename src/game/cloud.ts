/**
 * 云存档 / 排行榜客户端（轻后端 MVP，2026-12-28）。
 * - 同源 `/api`（由 Caddy 反代到 server/），不配置时所有调用返回 network 错误、不影响单机与离线；
 * - 令牌与设备码存 localStorage（失败静默），云端不可用时不阻断任何本地功能；
 * - 上传 / 恢复复用现有 `exportSaveData()` / `importSaveData()`，存档格式与手动导入导出完全一致。
 */
import { useGame } from './store';

const LS_DEVICE = 'starbond-device-id';
const LS_TOKEN = 'starbond-cloud-token';
const LS_REV = 'starbond-cloud-revision';
const API_BASE = '/api';
const TIMEOUT_MS = 8000;

export type CloudBoard = 'tower' | 'weekly' | 'power';

export interface CloudEntry {
  rank: number;
  userId: number;
  name: string;
  score: number;
  meta: Record<string, unknown>;
  updatedAt: number;
}

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function read(key: string): string | null {
  const s = storage();
  if (!s) return null;
  try {
    return s.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  const s = storage();
  if (!s) return;
  try {
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    /* 隐私模式 / 配额：静默忽略 */
  }
}

/** 本机匿名设备码（首次调用生成并持久化；不含个人信息） */
export function cloudDeviceId(): string {
  let id = read(LS_DEVICE);
  if (id && id.length >= 8) return id;
  const rnd =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  id = `web-${rnd}`;
  write(LS_DEVICE, id);
  return id;
}

export function cloudToken(): string | null {
  return read(LS_TOKEN);
}

function setToken(token: string | null) {
  write(LS_TOKEN, token);
}

export function cloudRevision(): number {
  const v = Number(read(LS_REV) ?? '0');
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function setRevision(rev: number) {
  write(LS_REV, String(Math.max(0, Math.floor(rev))));
}

interface ApiResult {
  ok: boolean;
  status: number;
  body: Record<string, unknown> | null;
}

async function request(path: string, init: RequestInit = {}, token?: string | null): Promise<ApiResult> {
  if (typeof fetch !== 'function') return { ok: false, status: 0, body: { error: 'unsupported' } };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : null;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      signal: ctrl ? ctrl.signal : undefined,
    });
    let body: Record<string, unknown> | null = null;
    try {
      body = (await res.json()) as Record<string, unknown>;
    } catch {
      body = null;
    }
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: { error: 'network' } };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface CloudLoginResult {
  ok: boolean;
  userId?: number;
  name?: string;
  error?: string;
}

/** 连接云端：健康检查 + 设备匿名登录（已有令牌则直接校验） */
export async function cloudConnect(name?: string): Promise<CloudLoginResult> {
  const health = await request('/health');
  if (!health.ok) return { ok: false, error: health.status === 0 ? 'network' : 'unavailable' };
  const res = await request('/auth/device', {
    method: 'POST',
    body: JSON.stringify({ deviceId: cloudDeviceId(), name: name ?? useGame.getState().player.name }),
  });
  if (!res.ok || !res.body || typeof res.body.token !== 'string') {
    return { ok: false, error: typeof res.body?.error === 'string' ? res.body.error : 'auth_failed' };
  }
  setToken(res.body.token);
  return {
    ok: true,
    userId: typeof res.body.userId === 'number' ? res.body.userId : undefined,
    name: typeof res.body.name === 'string' ? res.body.name : undefined,
  };
}

export type CloudUploadResult =
  | { ok: true; revision: number }
  | { ok: false; error: 'conflict'; revision: number; updatedAt: number | null }
  | { ok: false; error: string };

/** 上传当前存档；未强制时携带本机记录的云端 revision，服务端不一致返回 conflict */
export async function cloudUpload(force = false): Promise<CloudUploadResult> {
  const token = cloudToken();
  if (!token) return { ok: false, error: 'unauthorized' };
  let data: unknown;
  try {
    data = JSON.parse(useGame.getState().exportSaveData());
  } catch {
    return { ok: false, error: 'invalid_save' };
  }
  const res = await request(
    '/save',
    { method: 'PUT', body: JSON.stringify({ data, baseRevision: cloudRevision(), force }) },
    token
  );
  if (res.ok && res.body && typeof res.body.revision === 'number') {
    setRevision(res.body.revision);
    return { ok: true, revision: res.body.revision };
  }
  if (res.status === 409 && res.body) {
    return {
      ok: false,
      error: 'conflict',
      revision: typeof res.body.revision === 'number' ? res.body.revision : 0,
      updatedAt: typeof res.body.updatedAt === 'number' ? res.body.updatedAt : null,
    };
  }
  if (res.status === 401) {
    setToken(null);
    return { ok: false, error: 'unauthorized' };
  }
  return { ok: false, error: typeof res.body?.error === 'string' ? res.body.error : 'network' };
}

export type CloudDownloadResult =
  | { ok: true; revision: number; updatedAt: number }
  | { ok: false; error: string };

/** 从云端恢复存档（会覆盖本机当前进度；调用方需先确认） */
export async function cloudDownload(): Promise<CloudDownloadResult> {
  const token = cloudToken();
  if (!token) return { ok: false, error: 'unauthorized' };
  const res = await request('/save', {}, token);
  if (res.status === 404) return { ok: false, error: 'not_found' };
  if (!res.ok || !res.body || typeof res.body.data !== 'object' || res.body.data === null) {
    if (res.status === 401) setToken(null);
    return { ok: false, error: typeof res.body?.error === 'string' ? res.body.error : 'network' };
  }
  const imported = useGame.getState().importSaveData(JSON.stringify(res.body.data));
  if (!imported.ok) return { ok: false, error: imported.error };
  const rev = typeof res.body.revision === 'number' ? res.body.revision : 0;
  setRevision(rev);
  return { ok: true, revision: rev, updatedAt: typeof res.body.updatedAt === 'number' ? res.body.updatedAt : 0 };
}

/** 读取排行榜（公开接口，无需令牌） */
export async function cloudLeaderboard(
  board: CloudBoard,
  season?: string
): Promise<{ ok: boolean; season?: string; entries: CloudEntry[]; error?: string }> {
  const qs = new URLSearchParams({ board, limit: '20' });
  if (season) qs.set('season', season);
  const res = await request(`/leaderboard?${qs.toString()}`);
  if (!res.ok || !res.body || !Array.isArray(res.body.entries)) {
    return { ok: false, entries: [], error: typeof res.body?.error === 'string' ? res.body.error : 'network' };
  }
  return {
    ok: true,
    season: typeof res.body.season === 'string' ? res.body.season : undefined,
    entries: res.body.entries as CloudEntry[],
  };
}

/** 提交成绩（服务端只保留最高分），返回当前最佳与名次 */
export async function cloudSubmitScore(
  board: CloudBoard,
  score: number,
  meta?: Record<string, unknown>
): Promise<{ ok: boolean; best?: number; rank?: number; error?: string }> {
  const token = cloudToken();
  if (!token) return { ok: false, error: 'unauthorized' };
  const res = await request(
    '/leaderboard',
    { method: 'POST', body: JSON.stringify({ board, score: Math.max(0, Math.round(score)), meta: meta ?? {} }) },
    token
  );
  if (!res.ok || !res.body) {
    if (res.status === 401) setToken(null);
    return { ok: false, error: typeof res.body?.error === 'string' ? res.body.error : 'network' };
  }
  return {
    ok: true,
    best: typeof res.body.best === 'number' ? res.body.best : undefined,
    rank: typeof res.body.rank === 'number' ? res.body.rank : undefined,
  };
}

/** 当前账号在某榜单的条目（未上榜返回 null） */
export async function cloudMyEntry(board: CloudBoard): Promise<CloudEntry | null> {
  const token = cloudToken();
  if (!token) return null;
  const res = await request(`/leaderboard/me?board=${board}`, {}, token);
  if (!res.ok || !res.body || !res.body.entry) return null;
  return res.body.entry as CloudEntry;
}

/** 清空本机云端登录态（不影响云端数据） */
export function cloudDisconnect() {
  setToken(null);
  setRevision(0);
}
