import { clockNow } from './clock';
import { todayStr } from './constants';
import { SAVE_KEY } from './save/migrations';

/**
 * 本地埋点与诊断日志（不依赖后端 / 第三方 SDK）
 * - 事件写入独立键 `starbond-telemetry-v1`（环形，最多 500 条）
 * - 错误写入独立键 `starbond-errlog`（环形，最多 30 条，单条 ≤ 2KB）
 * - 统一字段：ts / saveVersion / contentVersion / buildHash / sessionId；不记录玩家昵称
 * - 设置页可导出诊断 JSON；所有写入失败（隐私模式 / 配额）静默忽略，不影响游戏
 */
export const TELEMETRY_KEY = 'starbond-telemetry-v1';
export const ERRORLOG_KEY = 'starbond-errlog';
export const SESSION_META_KEY = 'starbond-session-v1';
export const SESSION_ID_KEY = 'starbond-session-id';
export const TELEMETRY_MAX = 500;
export const ERRORLOG_MAX = 30;
export const ERROR_ENTRY_MAX = 2048;

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';
const CONTENT_VERSION = typeof __CONTENT_VERSION__ !== 'undefined' ? __CONTENT_VERSION__ : 'dev';
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';

export type TelemetryPropValue = string | number | boolean | null | undefined;
export type TelemetryProps = Record<string, TelemetryPropValue>;

export interface TelemetryEvent {
  e: string;
  ts: number;
  saveVersion: number;
  contentVersion: string;
  buildHash: string;
  sessionId: string;
  props?: Record<string, string | number | boolean>;
}

export type ErrorKind = 'error' | 'rejection' | 'render' | 'preload';

export interface ErrorEntry {
  ts: number;
  kind: ErrorKind;
  message: string;
  stack?: string;
  context?: string;
  buildHash: string;
  sessionId: string;
}

export function getBuildInfo(): { appVersion: string; contentVersion: string; buildHash: string } {
  return { appVersion: APP_VERSION, contentVersion: CONTENT_VERSION, buildHash: BUILD_HASH };
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 隐私模式 / 配额不足：静默忽略 */
  }
}

let sessionId = '';

function makeId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `s-${Math.floor(Math.random() * 0xffffffff).toString(36)}-${clockNow().toString(36)}`;
}

export function getSessionId(): string {
  if (sessionId) return sessionId;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const existing = sessionStorage.getItem(SESSION_ID_KEY);
      if (existing) {
        sessionId = existing;
        return sessionId;
      }
      sessionId = makeId();
      sessionStorage.setItem(SESSION_ID_KEY, sessionId);
      return sessionId;
    }
  } catch {
    /* ignore */
  }
  sessionId = makeId();
  return sessionId;
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, Math.max(0, max - 1))}…` : s;
}

function cleanProps(props?: TelemetryProps): Record<string, string | number | boolean> | undefined {
  if (!props) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    out[k] = typeof v === 'string' ? truncate(v, 80) : v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function readSaveVersion(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === 'number' ? parsed.version : 0;
  } catch {
    return 0;
  }
}

/** 记录一条埋点事件 */
export function track(event: string, props?: TelemetryProps): void {
  if (!hasLocalStorage()) return;
  const list = readJson<TelemetryEvent[]>(TELEMETRY_KEY, []);
  const evt: TelemetryEvent = {
    e: event,
    ts: clockNow(),
    saveVersion: readSaveVersion(),
    contentVersion: CONTENT_VERSION,
    buildHash: BUILD_HASH,
    sessionId: getSessionId(),
  };
  const clean = cleanProps(props);
  if (clean) evt.props = clean;
  list.push(evt);
  if (list.length > TELEMETRY_MAX) list.splice(0, list.length - TELEMETRY_MAX);
  writeJson(TELEMETRY_KEY, list);
}

/** 同一事件只记一次（按 localStorage 标记去重，用于"首次…"类漏斗事件） */
export function trackOnce(event: string, props?: TelemetryProps): boolean {
  if (!hasLocalStorage()) return false;
  const flag = `starbond-once-${event}`;
  try {
    if (localStorage.getItem(flag)) return false;
    localStorage.setItem(flag, String(clockNow()));
  } catch {
    return false;
  }
  track(event, props);
  return true;
}

/** 记录一条错误（自动截断，单条序列化后不超过 2KB） */
export function reportError(kind: ErrorKind, err: unknown, context = ''): void {
  if (!hasLocalStorage()) return;
  let message = '';
  let stack = '';
  if (typeof err === 'string') {
    message = err;
  } else if (err instanceof Error) {
    message = err.message || err.name || 'Error';
    stack = err.stack ?? '';
  } else {
    try {
      message = JSON.stringify(err) ?? String(err);
    } catch {
      message = String(err);
    }
  }
  let entry: ErrorEntry = {
    ts: clockNow(),
    kind,
    message: truncate(message, 240),
    stack: truncate(stack, 900),
    context: truncate(context, 160),
    buildHash: BUILD_HASH,
    sessionId: getSessionId(),
  };
  if (JSON.stringify(entry).length > ERROR_ENTRY_MAX) {
    entry = { ...entry, message: truncate(entry.message, 160), stack: truncate(entry.stack ?? '', 320), context: truncate(entry.context ?? '', 80) };
  }
  const list = readJson<ErrorEntry[]>(ERRORLOG_KEY, []);
  list.push(entry);
  if (list.length > ERRORLOG_MAX) list.splice(0, list.length - ERRORLOG_MAX);
  writeJson(ERRORLOG_KEY, list);
}

export function getEvents(): TelemetryEvent[] {
  if (!hasLocalStorage()) return [];
  return readJson<TelemetryEvent[]>(TELEMETRY_KEY, []);
}

export function getErrorLog(): ErrorEntry[] {
  if (!hasLocalStorage()) return [];
  return readJson<ErrorEntry[]>(ERRORLOG_KEY, []);
}

/** 距首次进入游戏（首次启动）的毫秒数，用于"首次升星耗时"等漏斗指标 */
export function msSinceFirstSeen(): number {
  if (!hasLocalStorage()) return 0;
  const meta = readJson<{ firstSeen?: number }>(SESSION_META_KEY, {});
  return typeof meta.firstSeen === 'number' ? Math.max(0, clockNow() - meta.firstSeen) : 0;
}

/**
 * 初始化本次会话：写 session_start；若今天是首启日之后的某天且今天首次打开，补记 d1_return。
 * 在 main.tsx 渲染前调用一次。
 */
export function initTelemetry(): void {
  if (!hasLocalStorage()) return;
  const now = clockNow();
  const today = todayStr(now);
  const meta = readJson<{ firstSeen?: number; lastSeenDate?: string; lastSeenAt?: number }>(SESSION_META_KEY, {});
  const firstSeen = typeof meta.firstSeen === 'number' && meta.firstSeen > 0 ? meta.firstSeen : now;
  const isFirstSession = !meta.lastSeenAt;
  const firstDate = todayStr(firstSeen);
  if (meta.lastSeenDate && meta.lastSeenDate < today && firstDate < today) {
    const dayDiff = Math.max(1, Math.round((Date.parse(today) - Date.parse(firstDate)) / 86400000));
    track('d1_return', { dayDiff });
  }
  writeJson(SESSION_META_KEY, { firstSeen, lastSeenDate: today, lastSeenAt: now });
  track('session_start', { firstSession: isFirstSession ? 1 : 0 });
}

function readSaveSummary(): { version: number; present: boolean; bytes: number } {
  try {
    if (typeof localStorage === 'undefined') return { version: 0, present: false, bytes: 0 };
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { version: 0, present: false, bytes: 0 };
    const parsed = JSON.parse(raw) as { version?: unknown };
    return { version: typeof parsed.version === 'number' ? parsed.version : 0, present: true, bytes: raw.length };
  } catch {
    return { version: 0, present: false, bytes: 0 };
  }
}

/** 导出诊断 JSON（不含玩家昵称与完整存档内容） */
export function exportDiagnostics(): string {
  return JSON.stringify(
    {
      format: 'starbond-diagnostics',
      appVersion: APP_VERSION,
      contentVersion: CONTENT_VERSION,
      buildHash: BUILD_HASH,
      exportedAt: clockNow(),
      save: readSaveSummary(),
      events: getEvents(),
      errors: getErrorLog(),
    },
    null,
    2
  );
}

/** 清空埋点与错误日志（不动存档） */
export function clearDiagnostics(): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.removeItem(TELEMETRY_KEY);
    localStorage.removeItem(ERRORLOG_KEY);
  } catch {
    /* ignore */
  }
}

/** 仅供测试：清空模块内会话缓存 */
export function resetTelemetryRuntime(): void {
  sessionId = '';
}
