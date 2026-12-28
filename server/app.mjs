/**
 * 星契灵兽 · 轻后端 MVP（零依赖：node:http + node:sqlite + node:crypto）
 *
 * 提供：设备匿名登录（HMAC 令牌）、云存档（乐观锁 revision）、排行榜（星塔 / 周常 / 战力，按赛季）。
 * 不提供：账号密码 / 手机号 / 支付 / 防作弊强校验（单机刷取定位，MVP 仅做基础校验与限流）。
 *
 * 所有时间戳由注入的 now() 提供，便于测试；数据库默认 ':memory:'，生产由 index.mjs 传 DB_PATH。
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const SERVER_VERSION = '0.1.0';
export const BOARDS = ['tower', 'weekly', 'power'];
const BOARD_SET = new Set(BOARDS);
const TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;
const MAX_NAME_LEN = 12;

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const sign = (secret, payload) => crypto.createHmac('sha256', secret).update(payload).digest('base64url');

export function issueToken(secret, userId, nowMs, ttlMs = TOKEN_TTL_MS) {
  const payload = `${userId}.${nowMs + ttlMs}`;
  return `${payload}.${sign(secret, payload)}`;
}

export function verifyToken(secret, token, nowMs) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [uid, exp, sig] = parts;
  if (!/^\d+$/.test(uid) || !/^\d+$/.test(exp)) return null;
  const expect = sign(secret, `${uid}.${exp}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Number(exp) < nowMs) return null;
  return Number(uid);
}

/** 赛季：星塔 / 周常按 ISO 周（YYYY-Www），战力为全时段 'all' */
export function defaultSeason(board, nowMs) {
  if (board === 'power') return 'all';
  const d = new Date(nowMs);
  const day = (d.getUTCDay() + 6) % 7; // 周一 = 0
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  const year = monday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = (jan4.getUTCDay() + 6) % 7;
  const week1Monday = new Date(Date.UTC(year, 0, 4 - jan4Day));
  const week = 1 + Math.round((monday.getTime() - week1Monday.getTime()) / (7 * 24 * 3600 * 1000));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return '';
  // 去掉控制字符，按 Unicode 码点截断到 12 个字
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return Array.from(clean).slice(0, MAX_NAME_LEN).join('');
}

function json(res, status, body, cors) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': cors,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  });
  res.end(text);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('payload_too_large'), { code: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (size === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(Object.assign(new Error('bad_json'), { code: 400 }));
        }
        resolve(parsed);
      } catch {
        reject(Object.assign(new Error('bad_json'), { code: 400 }));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

export function createApp({
  dbPath = ':memory:',
  secret = 'dev-secret',
  now = () => Date.now(),
  maxBody = 512 * 1024,
  cors = '*',
  rateLimitPerMin = 240,
} = {}) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_hash TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS saves (
      user_id INTEGER PRIMARY KEY,
      data TEXT NOT NULL,
      revision INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS scores (
      user_id INTEGER NOT NULL,
      board TEXT NOT NULL,
      season TEXT NOT NULL,
      score INTEGER NOT NULL,
      meta TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, board, season)
    );
    CREATE INDEX IF NOT EXISTS idx_scores_rank ON scores (board, season, score DESC, updated_at ASC);
  `);

  const q = {
    userByHash: db.prepare('SELECT * FROM users WHERE device_hash = ?'),
    userById: db.prepare('SELECT * FROM users WHERE id = ?'),
    insertUser: db.prepare('INSERT INTO users (device_hash, name, created_at, last_seen) VALUES (?, ?, ?, ?)'),
    touchUser: db.prepare('UPDATE users SET last_seen = ? WHERE id = ?'),
    renameUser: db.prepare('UPDATE users SET name = ? WHERE id = ?'),
    saveByUser: db.prepare('SELECT revision, updated_at, data FROM saves WHERE user_id = ?'),
    insertSave: db.prepare('INSERT INTO saves (user_id, data, revision, updated_at) VALUES (?, ?, 1, ?)'),
    updateSave: db.prepare('UPDATE saves SET data = ?, revision = ?, updated_at = ? WHERE user_id = ?'),
    scoreUpsert: db.prepare(`
      INSERT INTO scores (user_id, board, season, score, meta, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, board, season) DO UPDATE SET score = excluded.score, meta = excluded.meta, updated_at = excluded.updated_at
      WHERE excluded.score > scores.score
    `),
    scoreMine: db.prepare('SELECT score, meta, updated_at FROM scores WHERE user_id = ? AND board = ? AND season = ?'),
    scoreCountBetter: db.prepare(
      'SELECT COUNT(*) AS c FROM scores WHERE board = ? AND season = ? AND (score > ? OR (score = ? AND updated_at < ?))'
    ),
    scoreTop: db.prepare(`
      SELECT s.user_id AS userId, u.name AS name, s.score AS score, s.meta AS meta, s.updated_at AS updatedAt
      FROM scores s JOIN users u ON u.id = s.user_id
      WHERE s.board = ? AND s.season = ?
      ORDER BY s.score DESC, s.updated_at ASC
      LIMIT ?
    `),
  };

  // 简单内存限流（按 IP，每分钟）
  const hits = new Map();
  const rateOk = (ip) => {
    const t = now();
    const cur = hits.get(ip);
    if (!cur || cur.resetAt <= t) {
      hits.set(ip, { count: 1, resetAt: t + 60000 });
      return true;
    }
    cur.count += 1;
    return cur.count <= rateLimitPerMin;
  };

  const authUser = (req) => {
    const h = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/.exec(h);
    if (!m) return null;
    const uid = verifyToken(secret, m[1].trim(), now());
    if (uid === null) return null;
    return q.userById.get(uid) ?? null;
  };

  const leaderboard = (board, season, limit) => {
    const rows = q.scoreTop.all(board, season, limit);
    return rows.map((r, i) => {
      let meta = {};
      try {
        meta = JSON.parse(r.meta);
      } catch {
        meta = {};
      }
      return { rank: i + 1, userId: r.userId, name: r.name, score: r.score, meta, updatedAt: r.updatedAt };
    });
  };

  async function handler(req, res) {
    const ip = req.socket?.remoteAddress || 'unknown';
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': cors,
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Max-Age': '86400',
      });
      return res.end();
    }
    if (!rateOk(ip)) return json(res, 429, { error: 'rate_limited' }, cors);

    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method || 'GET';
    const t = now();

    try {
      // ---------- 公共 ----------
      if (method === 'GET' && path === '/api/health') {
        return json(res, 200, { ok: true, version: SERVER_VERSION, time: t }, cors);
      }

      if (method === 'POST' && path === '/api/auth/device') {
        const body = await readBody(req, 4096);
        const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
        if (deviceId.length < 8 || deviceId.length > 128) {
          return json(res, 400, { error: 'invalid_device_id' }, cors);
        }
        const hash = sha256(`${deviceId}:${secret}`);
        let user = q.userByHash.get(hash);
        const name = sanitizeName(body.name);
        if (!user) {
          const res1 = q.insertUser.run(hash, name || '星契师', t, t);
          user = q.userById.get(Number(res1.lastInsertRowid));
        } else {
          q.touchUser.run(t, user.id);
          if (name) {
            q.renameUser.run(name, user.id);
            user = { ...user, name };
          }
        }
        const token = issueToken(secret, user.id, t);
        return json(res, 200, { token, userId: user.id, name: user.name, expiresAt: t + TOKEN_TTL_MS }, cors);
      }

      // ---------- 以下需要登录 ----------
      const user = authUser(req);
      const needAuth =
        path.startsWith('/api/save') ||
        path === '/api/profile' ||
        path === '/api/leaderboard/me' ||
        (path === '/api/leaderboard' && method === 'POST');
      if (needAuth && !user) return json(res, 401, { error: 'unauthorized' }, cors);

      if (method === 'GET' && path === '/api/profile') {
        return json(res, 200, { userId: user.id, name: user.name, createdAt: user.created_at }, cors);
      }

      if (method === 'POST' && path === '/api/profile') {
        const body = await readBody(req, 4096);
        const name = sanitizeName(body.name);
        if (!name) return json(res, 400, { error: 'invalid_name' }, cors);
        q.renameUser.run(name, user.id);
        return json(res, 200, { userId: user.id, name }, cors);
      }

      // ---------- 云存档 ----------
      if (method === 'GET' && path === '/api/save') {
        const row = q.saveByUser.get(user.id);
        if (!row) return json(res, 404, { error: 'not_found' }, cors);
        let data = null;
        try {
          data = JSON.parse(row.data);
        } catch {
          data = null;
        }
        return json(res, 200, { revision: row.revision, updatedAt: row.updated_at, data }, cors);
      }

      if (method === 'PUT' && path === '/api/save') {
        const body = await readBody(req, maxBody);
        const data = body.data;
        if (!data || typeof data !== 'object' || Array.isArray(data) || typeof data.version !== 'number') {
          return json(res, 400, { error: 'invalid_save' }, cors);
        }
        const text = JSON.stringify(data);
        if (Buffer.byteLength(text) > maxBody - 1024) {
          return json(res, 413, { error: 'save_too_large' }, cors);
        }
        const base = body.baseRevision;
        const force = body.force === true;
        const existing = q.saveByUser.get(user.id);
        if (!existing) {
          if (typeof base === 'number' && base > 0) {
            return json(res, 409, { error: 'conflict', revision: 0, updatedAt: null, data: null }, cors);
          }
          q.insertSave.run(user.id, text, t);
          return json(res, 200, { revision: 1, updatedAt: t }, cors);
        }
        if (!force && base !== existing.revision) {
          let serverData = null;
          try {
            serverData = JSON.parse(existing.data);
          } catch {
            serverData = null;
          }
          return json(
            res,
            409,
            { error: 'conflict', revision: existing.revision, updatedAt: existing.updated_at, data: serverData },
            cors
          );
        }
        const next = existing.revision + 1;
        q.updateSave.run(text, next, t, user.id);
        return json(res, 200, { revision: next, updatedAt: t }, cors);
      }

      // ---------- 排行榜 ----------
      if (method === 'GET' && path === '/api/leaderboard') {
        const board = url.searchParams.get('board') || 'tower';
        if (!BOARD_SET.has(board)) return json(res, 400, { error: 'invalid_board' }, cors);
        const seasonRaw = url.searchParams.get('season');
        const season = seasonRaw && /^[A-Za-z0-9_-]{1,16}$/.test(seasonRaw) ? seasonRaw : defaultSeason(board, t);
        const limitRaw = Number(url.searchParams.get('limit') || 50);
        const limit = Math.max(1, Math.min(100, Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 50));
        return json(res, 200, { board, season, entries: leaderboard(board, season, limit) }, cors);
      }

      if (method === 'GET' && path === '/api/leaderboard/me') {
        const board = url.searchParams.get('board') || 'tower';
        if (!BOARD_SET.has(board)) return json(res, 400, { error: 'invalid_board' }, cors);
        const seasonRaw = url.searchParams.get('season');
        const season = seasonRaw && /^[A-Za-z0-9_-]{1,16}$/.test(seasonRaw) ? seasonRaw : defaultSeason(board, t);
        const mine = q.scoreMine.get(user.id, board, season);
        if (!mine) return json(res, 200, { board, season, entry: null }, cors);
        const better = q.scoreCountBetter.get(board, season, mine.score, mine.score, mine.updated_at).c;
        let meta = {};
        try {
          meta = JSON.parse(mine.meta);
        } catch {
          meta = {};
        }
        return json(
          res,
          200,
          { board, season, entry: { rank: better + 1, userId: user.id, name: user.name, score: mine.score, meta, updatedAt: mine.updated_at } },
          cors
        );
      }

      if (method === 'POST' && path === '/api/leaderboard') {
        const body = await readBody(req, 8192);
        const board = body.board;
        if (!BOARD_SET.has(board)) return json(res, 400, { error: 'invalid_board' }, cors);
        const score = Number(body.score);
        if (!Number.isFinite(score) || score < 0 || score > 1e12) return json(res, 400, { error: 'invalid_score' }, cors);
        const rounded = Math.round(score);
        const seasonRaw = body.season;
        const season =
          typeof seasonRaw === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(seasonRaw) ? seasonRaw : defaultSeason(board, t);
        let metaText = '{}';
        if (body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta)) {
          const m = {};
          for (const k of Object.keys(body.meta).slice(0, 8)) {
            const v = body.meta[k];
            if (typeof v === 'string') m[k] = Array.from(v).slice(0, 24).join('');
            else if (typeof v === 'number' && Number.isFinite(v)) m[k] = v;
            else if (typeof v === 'boolean') m[k] = v;
          }
          metaText = JSON.stringify(m);
        }
        q.scoreUpsert.run(user.id, board, season, rounded, metaText, t);
        const mine = q.scoreMine.get(user.id, board, season);
        const better = q.scoreCountBetter.get(board, season, mine.score, mine.score, mine.updated_at).c;
        return json(res, 200, { board, season, best: mine.score, rank: better + 1 }, cors);
      }

      return json(res, 404, { error: 'not_found' }, cors);
    } catch (err) {
      const code = err && err.code === 413 ? 413 : err && err.code === 400 ? 400 : 500;
      return json(res, code, { error: code === 413 ? 'payload_too_large' : code === 400 ? 'bad_request' : 'internal_error' }, cors);
    }
  }

  return {
    handler,
    db,
    close: () => {
      try {
        db.close();
      } catch {
        /* ignore */
      }
    },
  };
}

/** 便捷启动（index.mjs 与测试共用） */
export function startServer(options = {}) {
  const app = createApp(options);
  const server = http.createServer((req, res) => {
    app.handler(req, res).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end('{"error":"internal_error"}');
      }
    });
  });
  return {
    server,
    app,
    listen: (port = 0, host = '127.0.0.1') =>
      new Promise((resolve) => {
        server.listen(port, host, () => resolve(server.address()));
      }),
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          app.close();
          resolve();
        });
      }),
  };
}
