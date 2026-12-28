import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState, useGame } from '../src/game/store';
import {
  cloudConnect,
  cloudDeviceId,
  cloudDisconnect,
  cloudDownload,
  cloudLeaderboard,
  cloudRevision,
  cloudSubmitScore,
  cloudToken,
  cloudUpload,
} from '../src/game/cloud';

const NOW = new Date('2026-12-28T10:00:00').getTime();

class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? (this.m.get(k) as string) : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
  key(i: number) {
    return Array.from(this.m.keys())[i] ?? null;
  }
  get length() {
    return this.m.size;
  }
}

type Route = (url: string, init: RequestInit) => { status: number; body: unknown } | Promise<{ status: number; body: unknown }>;

function mockFetch(route: Route) {
  const calls: { url: string; method: string; body: Record<string, unknown> | null; auth: string | null }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const method = (init.method || 'GET').toUpperCase();
    const headers = (init.headers ?? {}) as Record<string, string>;
    calls.push({ url, method, body: init.body ? JSON.parse(String(init.body)) : null, auth: headers.Authorization ?? null });
    const r = await route(url, init);
    return {
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: async () => r.body,
    } as Response;
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}

describe('云存档 / 排行榜客户端（轻后端 MVP）', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemStorage());
    useGame.setState(createInitialState(NOW), false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cloudDisconnect();
  });

  it('设备码稳定持久化；连接云端保存令牌，网络失败给出明确错误', async () => {
    const id1 = cloudDeviceId();
    expect(id1.startsWith('web-')).toBe(true);
    expect(cloudDeviceId()).toBe(id1);

    const calls = mockFetch((url, init) => {
      if (url === '/api/health') return { status: 200, body: { ok: true } };
      if (url === '/api/auth/device' && init.method === 'POST') {
        return { status: 200, body: { token: 'tok-1', userId: 9, name: '星契师' } };
      }
      return { status: 404, body: { error: 'not_found' } };
    });
    const r = await cloudConnect('测试员');
    expect(r).toEqual({ ok: true, userId: 9, name: '星契师' });
    expect(cloudToken()).toBe('tok-1');
    expect(calls[1].body?.deviceId).toBe(id1);
    expect(calls[1].body?.name).toBe('测试员');

    cloudDisconnect();
    expect(cloudToken()).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    const bad = await cloudConnect();
    expect(bad).toEqual({ ok: false, error: 'network' });
  });

  it('上传存档：携带 baseRevision 与 Bearer 令牌，成功后记录云端 revision；409 返回 conflict；401 清空令牌', async () => {
    let nextStatus = 200;
    const calls = mockFetch((url) => {
      if (url === '/api/save') {
        if (nextStatus === 409) return { status: 409, body: { error: 'conflict', revision: 5, updatedAt: 123 } };
        if (nextStatus === 401) return { status: 401, body: { error: 'unauthorized' } };
        return { status: 200, body: { revision: 1, updatedAt: 111 } };
      }
      return { status: 404, body: {} };
    });

    expect((await cloudUpload(false)).ok).toBe(false); // 无令牌
    localStorage.setItem('starbond-cloud-token', 'tok-9');
    const ok = await cloudUpload(false);
    expect(ok).toEqual({ ok: true, revision: 1 });
    expect(cloudRevision()).toBe(1);
    const put1 = calls.find((c) => c.method === 'PUT')!;
    expect(put1.auth).toBe('Bearer tok-9');
    expect(put1.body?.baseRevision).toBe(0);
    expect((put1.body?.data as { format?: string }).format).toBe('starbond-save');

    // 第二次上传带 baseRevision 1，服务端冲突
    nextStatus = 409;
    const conflict = await cloudUpload(false);
    expect(conflict).toEqual({ ok: false, error: 'conflict', revision: 5, updatedAt: 123 });
    const put2 = calls.filter((c) => c.method === 'PUT')[1];
    expect(put2.body?.baseRevision).toBe(1);

    // force 覆盖：baseRevision 相同但 force=true
    nextStatus = 200;
    mockFetch(() => ({ status: 200, body: { revision: 2, updatedAt: 222 } }));
    const forced = await cloudUpload(true);
    expect(forced).toEqual({ ok: true, revision: 2 });
    expect(cloudRevision()).toBe(2);

    nextStatus = 401;
    mockFetch(() => ({ status: 401, body: { error: 'unauthorized' } }));
    const unauth = await cloudUpload(false);
    expect(unauth).toEqual({ ok: false, error: 'unauthorized' });
    expect(cloudToken()).toBeNull();
  });

  it('从云端恢复：复用 importSaveData 覆盖本机进度并记录 revision；云端无存档返回 not_found', async () => {
    localStorage.setItem('starbond-cloud-token', 'tok-9');
    const s = useGame.getState();
    s.resources.gold = 123456;
    const cloudSave = JSON.parse(useGame.getState().exportSaveData());
    useGame.setState(createInitialState(NOW), false);
    expect(useGame.getState().resources.gold).not.toBe(123456);

    mockFetch((url) => {
      if (url === '/api/save') return { status: 200, body: { revision: 4, updatedAt: 999, data: cloudSave } };
      return { status: 404, body: {} };
    });
    const r = await cloudDownload();
    expect(r).toEqual({ ok: true, revision: 4, updatedAt: 999 });
    expect(useGame.getState().resources.gold).toBe(123456);
    expect(cloudRevision()).toBe(4);

    mockFetch(() => ({ status: 404, body: { error: 'not_found' } }));
    expect(await cloudDownload()).toEqual({ ok: false, error: 'not_found' });
  });

  it('排行榜：公开读取条目；提交成绩带令牌与 meta；网络失败降级为 ok=false', async () => {
    mockFetch((url) => {
      if (url.startsWith('/api/leaderboard?')) {
        return {
          status: 200,
          body: { board: 'tower', season: '2026-W53', entries: [{ rank: 1, userId: 2, name: '乙', score: 20, meta: {}, updatedAt: 1 }] },
        };
      }
      if (url === '/api/leaderboard' && true) return { status: 200, body: { board: 'tower', season: '2026-W53', best: 20, rank: 1 } };
      return { status: 404, body: {} };
    });
    const lb = await cloudLeaderboard('tower');
    expect(lb.ok).toBe(true);
    expect(lb.season).toBe('2026-W53');
    expect(lb.entries[0].score).toBe(20);

    expect((await cloudSubmitScore('tower', 20)).ok).toBe(false); // 无令牌
    localStorage.setItem('starbond-cloud-token', 'tok-9');
    const calls = mockFetch((url) => {
      if (url === '/api/leaderboard') return { status: 200, body: { best: 20, rank: 1 } };
      return { status: 404, body: {} };
    });
    const sub = await cloudSubmitScore('tower', 19.6, { floor: 20 });
    expect(sub).toEqual({ ok: true, best: 20, rank: 1 });
    expect(calls[0].body).toEqual({ board: 'tower', score: 20, meta: { floor: 20 } });
    expect(calls[0].auth).toBe('Bearer tok-9');

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))));
    const offline = await cloudLeaderboard('tower');
    expect(offline.ok).toBe(false);
    expect(offline.entries).toEqual([]);
  });
});
