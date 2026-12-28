/**
 * 轻后端入口：环境变量
 *   PORT            监听端口（默认 8787）
 *   DB_PATH         SQLite 文件路径（默认 /data/starbond.sqlite；:memory: 仅测试用）
 *   TOKEN_SECRET    令牌签名密钥（生产必须设置为随机长串，至少 32 字符）
 *   CORS_ORIGIN     允许的跨域来源（默认 *；同源部署可设为具体域名）
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { startServer } from './app.mjs';

const port = Number(process.env.PORT || 8787);
const host = process.env.HOST || '0.0.0.0';
const dbPath = process.env.DB_PATH || '/data/starbond.sqlite';
const secret = process.env.TOKEN_SECRET || '';
const cors = process.env.CORS_ORIGIN || '*';

if (!secret || secret.length < 16) {
  console.error('[starbond-api] TOKEN_SECRET 未设置或过短（至少 16 字符），拒绝启动');
  process.exit(1);
}
if (dbPath !== ':memory:') {
  try {
    mkdirSync(dirname(dbPath), { recursive: true });
  } catch (e) {
    console.error('[starbond-api] 无法创建数据目录', e);
    process.exit(1);
  }
}

const srv = startServer({ dbPath, secret, cors });
const addr = await srv.listen(port, host);
console.log(`[starbond-api] listening on http://${addr.address}:${addr.port} db=${dbPath}`);

const shutdown = async () => {
  console.log('[starbond-api] shutting down...');
  await srv.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
