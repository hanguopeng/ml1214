import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetClock, setClock } from '../src/game/clock';
import {
  ERRORLOG_KEY,
  ERRORLOG_MAX,
  ERROR_ENTRY_MAX,
  SESSION_META_KEY,
  TELEMETRY_KEY,
  TELEMETRY_MAX,
  clearDiagnostics,
  exportDiagnostics,
  getErrorLog,
  getEvents,
  getSessionId,
  initTelemetry,
  reportError,
  resetTelemetryRuntime,
  track,
  trackOnce,
} from '../src/game/telemetry';
import { installStorage, type MemoryStorage } from './fakeStorage';

let env: { local: MemoryStorage; session: MemoryStorage; restore: () => void };

const DAY1 = new Date(2026, 11, 17, 10, 0, 0).getTime();
const DAY2 = new Date(2026, 11, 18, 9, 0, 0).getTime();

beforeEach(() => {
  env = installStorage();
  resetTelemetryRuntime();
  resetClock();
  setClock(() => DAY1);
});

afterEach(() => {
  resetClock();
  resetTelemetryRuntime();
  env.restore();
});

describe('track()', () => {
  it('写入独立键并带统一字段，不记昵称', () => {
    track('battle_start', { mode: 'story', id: '1-1' });
    const list = getEvents();
    expect(list).toHaveLength(1);
    const evt = list[0];
    expect(evt.e).toBe('battle_start');
    expect(evt.ts).toBe(DAY1);
    expect(typeof evt.saveVersion).toBe('number');
    expect(typeof evt.contentVersion).toBe('string');
    expect(typeof evt.buildHash).toBe('string');
    expect(evt.sessionId).toBe(getSessionId());
    expect(evt.props).toEqual({ mode: 'story', id: '1-1' });
    // 独立键，不混入存档
    expect(env.local.getItem(TELEMETRY_KEY)).toBeTruthy();
    expect(env.local.getItem(TELEMETRY_KEY)).not.toContain('nickname');
  });

  it('props 过滤 null/undefined 并截断超长字符串', () => {
    track('onboarding_step', { step: 'view', extra: undefined, empty: null, long: 'x'.repeat(200) });
    const evt = getEvents()[0];
    expect(evt.props).toBeDefined();
    expect('extra' in (evt.props ?? {})).toBe(false);
    expect('empty' in (evt.props ?? {})).toBe(false);
    expect((evt.props?.long as string).length).toBeLessThanOrEqual(81);
  });

  it('环形缓冲上限 500 条，超出丢弃最旧', () => {
    for (let i = 0; i < TELEMETRY_MAX + 5; i++) track('evt', { i });
    const list = getEvents();
    expect(list).toHaveLength(TELEMETRY_MAX);
    expect(list[0].props?.i).toBe(5);
    expect(list[list.length - 1].props?.i).toBe(TELEMETRY_MAX + 4);
  });

  it('trackOnce 同一事件只记录一次', () => {
    expect(trackOnce('starup_first', { star: 3 })).toBe(true);
    expect(trackOnce('starup_first', { star: 4 })).toBe(false);
    expect(getEvents().filter((e) => e.e === 'starup_first')).toHaveLength(1);
  });
});

describe('reportError()', () => {
  it('记录错误并按上限环形保留，单条序列化 ≤ 2KB', () => {
    reportError('error', new Error('boom'), 'unit-test');
    const list = getErrorLog();
    expect(list).toHaveLength(1);
    expect(list[0].kind).toBe('error');
    expect(list[0].message).toBe('boom');
    expect(list[0].context).toBe('unit-test');

    for (let i = 0; i < ERRORLOG_MAX + 3; i++) {
      reportError('rejection', new Error(`err-${i} ${'长'.repeat(3000)}`), 'ctx'.repeat(200));
    }
    const after = getErrorLog();
    expect(after).toHaveLength(ERRORLOG_MAX);
    for (const e of after) {
      expect(JSON.stringify(e).length).toBeLessThanOrEqual(ERROR_ENTRY_MAX);
    }
    expect(after[after.length - 1].message).toContain(`err-${ERRORLOG_MAX + 2}`);
  });

  it('非 Error 值也能安全记录', () => {
    reportError('error', 'plain string', 'ctx');
    reportError('rejection', { code: 42 }, 'ctx');
    const list = getErrorLog();
    expect(list[0].message).toBe('plain string');
    expect(list[1].message).toContain('42');
  });
});

describe('initTelemetry()：会话与 d1_return', () => {
  it('首次启动记 session_start(firstSession=1)；次日再开记 d1_return', () => {
    initTelemetry();
    let list = getEvents();
    expect(list.map((e) => e.e)).toEqual(['session_start']);
    expect(list[0].props?.firstSession).toBe(1);
    expect(JSON.parse(env.local.getItem(SESSION_META_KEY) as string).lastSeenDate).toBe('2026-12-17');

    // 同一天再开：只有 session_start，不算 d1_return
    initTelemetry();
    expect(getEvents().filter((e) => e.e === 'd1_return')).toHaveLength(0);

    // 次日首次打开
    setClock(() => DAY2);
    initTelemetry();
    list = getEvents();
    const ret = list.filter((e) => e.e === 'd1_return');
    expect(ret).toHaveLength(1);
    expect(ret[0].props?.dayDiff).toBe(1);
    expect(list.filter((e) => e.e === 'session_start').pop()?.props?.firstSession).toBe(0);
  });
});

describe('exportDiagnostics() / clearDiagnostics()', () => {
  it('导出 JSON 含版本、事件与错误，不含昵称；清空只清诊断不动存档', () => {
    env.local.setItem('starbond-save-v1', JSON.stringify({ state: { player: { name: '秘密昵称' } }, version: 1 }));
    track('onboard');
    reportError('error', new Error('x'), 'ctx');
    const text = exportDiagnostics();
    const diag = JSON.parse(text);
    expect(diag.format).toBe('starbond-diagnostics');
    expect(diag.events).toHaveLength(1);
    expect(diag.errors).toHaveLength(1);
    expect(diag.save.present).toBe(true);
    expect(diag.save.version).toBe(1);
    expect(text).not.toContain('秘密昵称');

    clearDiagnostics();
    expect(getEvents()).toHaveLength(0);
    expect(getErrorLog()).toHaveLength(0);
    expect(env.local.getItem('starbond-save-v1')).toContain('秘密昵称');
    expect(env.local.getItem(ERRORLOG_KEY)).toBeNull();
  });
});
