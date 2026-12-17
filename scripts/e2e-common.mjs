// E2E 公共工具：静态预览服务拉起 / 新鲜度校验 / 浏览器启动
// 被 scripts/e2e.mjs 与 scripts/e2e-offline.mjs 复用
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASE_URL = process.env.E2E_URL || 'http://127.0.0.1:4173/';
export const SHOT_DIR = path.join(ROOT, 'preview', 'e2e');
export const IS_CI = Boolean(process.env.CI);

export function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function serverAlive() {
  try {
    const res = await fetch(BASE_URL, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

let serverProc = null;

/** 确保 4173 上有可用的 preview 服务（没有则拉起 vite preview） */
export async function ensureServer() {
  if (await serverAlive()) return;
  console.log('启动 vite preview ...');
  serverProc = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
    cwd: ROOT,
    shell: true,
    stdio: 'ignore',
  });
  for (let i = 0; i < 40; i++) {
    await delay(500);
    if (await serverAlive()) return;
  }
  throw new Error('vite preview 启动超时，请先执行 npm run build');
}

/** 结束由本进程拉起的 preview 服务（复用的外部服务不动） */
export function stopServer() {
  if (!serverProc) return;
  try {
    serverProc.kill();
  } catch {
    /* ignore */
  }
  serverProc = null;
}

/**
 * 校验 4173 上实际提供的页面与当前 dist 一致。
 * 复用旧预览进程时（dist 已重新构建）资源指纹会不同，直接失败，避免测到旧产物。
 */
export async function assertServedDistFresh() {
  if (process.env.E2E_URL) return; // 指向外部地址时跳过
  const distIndex = path.join(ROOT, 'dist', 'index.html');
  if (!fs.existsSync(distIndex)) throw new Error('未找到 dist/index.html，请先执行 npm run build');
  const refs = (html) => [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => m[1]).sort().join(',');
  const local = refs(fs.readFileSync(distIndex, 'utf8'));
  const served = refs(await (await fetch(BASE_URL)).text());
  if (!local || local !== served) {
    throw new Error('4173 预览服务与当前 dist 不一致（可能复用了旧构建的预览进程），请关闭旧进程后重试');
  }
}

/**
 * 启动 Chromium：
 * - CI / 指定 E2E_CHANNEL 时只用 Playwright 自带 chromium（由 npx playwright install chromium 安装）
 * - 本地依次尝试 自带 → 系统 Chrome → 系统 Edge
 */
export async function launchBrowser() {
  const channel = process.env.E2E_CHANNEL || '';
  const attempts = IS_CI || channel ? [channel ? { channel } : {}] : [{}, { channel: 'chrome' }, { channel: 'msedge' }];
  let lastErr = '';
  for (const opts of attempts) {
    try {
      return await chromium.launch(opts);
    } catch (e) {
      lastErr = e.message;
    }
  }
  throw new Error(`未找到可用的 Chromium 内核浏览器（${lastErr}），请执行 npx playwright install chromium`);
}
