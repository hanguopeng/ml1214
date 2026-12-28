import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultSeason, issueToken, startServer, verifyToken } from '../server/app.mjs';

const SECRET = 'test-secret-0123456789abcdef';
let srv: Awaited<ReturnType<typeof startServer>>;
let base = '';

async function api(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, { ...init, headers });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function login(deviceId: string, name?: string) {
  const r = await api('/api/auth/device', { method: 'POST', body: JSON.stringify({ deviceId, name }) });
  return r.body as { token: string; userId: number; name: string; expiresAt: number };
}

describe('轻后端 MVP（零依赖 node:http + node:sqlite）', () => {
  beforeAll(async () => {
    srv = startServer({ dbPath: ':memory:', secret: SECRET });
    const addr = await srv.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${addr.port}`;
  });
  afterAll(async () => {
    await srv.close();
  });

  it('健康检查与令牌签发 / 校验（过期与篡改均拒绝）', async () => {
    const h = await api('/api/health');
    expect(h.status).toBe(200);
    expect(h.body.ok).toBe(true);
    expect(typeof h.body.version).toBe('string');

    const t = 1_800_000_000_000;
    const tok = issueToken(SECRET, 7, t, 1000);
    expect(verifyToken(SECRET, tok, t)).toBe(7);
    expect(verifyToken(SECRET, tok, t + 2000)).toBeNull();
    expect(verifyToken('other-secret', tok, t)).toBeNull();
    expect(verifyToken(SECRET, `${tok}x`, t)).toBeNull();
    expect(verifyToken(SECRET, 'garbage', t)).toBeNull();

    const bad = await api('/api/auth/device', { method: 'POST', body: JSON.stringify({ deviceId: 'short' }) });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('invalid_device_id');
  });

  it('设备匿名登录：同一设备重复登录返回同一用户，可更新昵称（截断到 12 字）', async () => {
    const a1 = await login('device-aaaaaaaa-1111', '测试员');
    expect(a1.token && a1.userId > 0).toBeTruthy();
    expect(a1.name).toBe('测试员');
    const a2 = await login('device-aaaaaaaa-1111', '一个非常非常非常非常长的名字超过十二个字');
    expect(a2.userId).toBe(a1.userId);
    expect(Array.from(a2.name).length).toBe(12);
    const b = await login('device-bbbbbbbb-2222');
    expect(b.userId).not.toBe(a1.userId);
    expect(b.name).toBe('星契师');
  });

  it('云存档：未上传 404 → 首次上传 revision 1 → 递增 2 → 旧 baseRevision 冲突 409 并返回服务端数据 → force 覆盖 3', async () => {
    const { token } = await login('device-save-0001');
    expect((await api('/api/save', {}, token)).status).toBe(404);

    const s1 = { version: 2, onboarded: true, gold: 100 };
    const r1 = await api('/api/save', { method: 'PUT', body: JSON.stringify({ data: s1, baseRevision: 0 }) }, token);
    expect(r1.status).toBe(200);
    expect(r1.body).toMatchObject({ revision: 1 });
    expect(typeof r1.body.updatedAt).toBe('number');

    const s2 = { version: 2, onboarded: true, gold: 200 };
    const r2 = await api('/api/save', { method: 'PUT', body: JSON.stringify({ data: s2, baseRevision: 1 }) }, token);
    expect(r2.body.revision).toBe(2);

    const got = await api('/api/save', {}, token);
    expect(got.status).toBe(200);
    expect(got.body.revision).toBe(2);
    expect(got.body.data).toEqual(s2);

    const s3 = { version: 2, onboarded: true, gold: 300 };
    const c = await api('/api/save', { method: 'PUT', body: JSON.stringify({ data: s3, baseRevision: 1 }) }, token);
    expect(c.status).toBe(409);
    expect(c.body.error).toBe('conflict');
    expect(c.body.revision).toBe(2);
    expect(c.body.data).toEqual(s2);

    const f = await api('/api/save', { method: 'PUT', body: JSON.stringify({ data: s3, baseRevision: 1, force: true }) }, token);
    expect(f.body.revision).toBe(3);
    expect((await api('/api/save', {}, token)).body.data).toEqual(s3);

    // 校验：缺 version 拒绝；未登录 401；超大体拒绝
    const bad = await api('/api/save', { method: 'PUT', body: JSON.stringify({ data: { foo: 1 }, baseRevision: 3 }) }, token);
    expect(bad.status).toBe(400);
    expect((await api('/api/save')).status).toBe(401);
    expect((await api('/api/save', { method: 'PUT', body: JSON.stringify({ data: s3 }) }, 'bad.token.here')).status).toBe(401);
  });

  it('排行榜：提交取最高分、同分先到先得、按赛季隔离、me 查询名次、非法参数 400', async () => {
    const u1 = await login('device-board-0001', '甲');
    const u2 = await login('device-board-0002', '乙');

    const p1 = await api('/api/leaderboard', { method: 'POST', body: JSON.stringify({ board: 'tower', score: 12, season: '2026-W53' }) }, u1.token);
    expect(p1.status).toBe(200);
    expect(p1.body).toMatchObject({ board: 'tower', season: '2026-W53', best: 12, rank: 1 });

    // 更低分不覆盖
    const p1low = await api('/api/leaderboard', { method: 'POST', body: JSON.stringify({ board: 'tower', score: 5, season: '2026-W53' }) }, u1.token);
    expect(p1low.body.best).toBe(12);

    const p2 = await api(
      '/api/leaderboard',
      { method: 'POST', body: JSON.stringify({ board: 'tower', score: 20, season: '2026-W53', meta: { name: 'x', extra: 'y'.repeat(50), bad: {} } }) },
      u2.token
    );
    expect(p2.body).toMatchObject({ best: 20, rank: 1 });

    const top = await api('/api/leaderboard?board=tower&season=2026-W53');
    expect(top.status).toBe(200);
    expect(top.body.entries.map((e: { score: number }) => e.score)).toEqual([20, 12]);
    expect(top.body.entries[0].name).toBe('乙');
    expect(top.body.entries[1].rank).toBe(2);

    const me = await api('/api/leaderboard/me?board=tower&season=2026-W53', {}, u1.token);
    expect(me.body.entry).toMatchObject({ rank: 2, score: 12, name: '甲' });

    // 其他赛季互不影响
    const other = await api('/api/leaderboard?board=tower&season=2026-W52');
    expect(other.body.entries).toEqual([]);
    const meOther = await api('/api/leaderboard/me?board=tower&season=2026-W52', {}, u1.token);
    expect(meOther.body.entry).toBeNull();

    // 默认赛季（不传 season）
    const def = await api('/api/leaderboard?board=weekly', {}, u1.token);
    expect(def.status).toBe(200);
    expect(def.body.season).toMatch(/^\d{4}-W\d{2}$/);

    expect((await api('/api/leaderboard?board=bad')).status).toBe(400);
    expect((await api('/api/leaderboard', { method: 'POST', body: JSON.stringify({ board: 'tower', score: -1 }) }, u1.token)).status).toBe(400);
    expect((await api('/api/leaderboard', { method: 'POST', body: JSON.stringify({ board: 'tower', score: 10 }) })).status).toBe(401);
  });

  it('defaultSeason：周常 / 星塔按 ISO 周，战力为 all；同一周内相同、跨周不同', () => {
    expect(defaultSeason('power', Date.UTC(2026, 11, 28))).toBe('all');
    const mon = defaultSeason('tower', Date.UTC(2026, 11, 28, 4));
    const sun = defaultSeason('tower', Date.UTC(2027, 0, 3, 23));
    const nextMon = defaultSeason('tower', Date.UTC(2027, 0, 4, 1));
    expect(mon).toMatch(/^\d{4}-W\d{2}$/);
    expect(sun).toBe(mon);
    expect(nextMon).not.toBe(mon);
  });
});
