// 离线可用性验收：node scripts/e2e-offline.mjs
// 前置：已执行 npm run build（脚本会自动启动 vite preview 并校验服务与 dist 一致）
// 验证：SW 按 sw-manifest.json 预缓存全部 hashed 资源 → 断网后刷新仍可进入游戏，
//       5 个页签、战斗、主要弹窗均可正常使用，且无应用级 JS 报错。
import fs from 'node:fs';
import path from 'node:path';
import { BASE_URL, SHOT_DIR, ROOT, ensureServer, assertServedDistFresh, launchBrowser, stopServer, expect } from './e2e-common.mjs';

fs.mkdirSync(SHOT_DIR, { recursive: true });

const results = [];
let page = null;

function log(msg) {
  console.log(msg);
}

async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true });
    log(`  [PASS] ${name} (${Date.now() - t0}ms)`);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    log(`  [FAIL] ${name} -> ${e.message}`);
    try {
      await page.screenshot({ path: path.join(SHOT_DIR, `OFFLINE-FAIL-${results.length}.png`) });
    } catch {
      /* ignore */
    }
  }
}

await ensureServer();
await assertServedDistFresh();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist', 'sw-manifest.json'), 'utf8'));
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on('pageerror', (e) => pageErrors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(`console: ${m.text()}`);
});

const shot = (name) => page.screenshot({ path: path.join(SHOT_DIR, name) });
const state = (fn, arg) => page.evaluate(fn, arg);
const waitState = (fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout });
const settleFrames = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );

try {
  log(`\n== 星契灵兽 离线验收（${BASE_URL}）==`);

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  await step('在线完成引导：进入主页', async () => {
    await page.waitForSelector('[data-testid="onboarding"]', { timeout: 10000 });
    await page.fill('[data-testid="onboard-name"]', '离线员');
    await page.click('[data-testid="onboard-start"]');
    await page.waitForSelector('[data-testid="onboarding"]', { state: 'detached', timeout: 5000 });
    await page.waitForSelector('.topbar');
  });

  await step('Service Worker 激活并预缓存全部构建资源', async () => {
    await waitState(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return Boolean(reg);
    }, undefined, 15000);
    const info = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          const done = () => resolve();
          navigator.serviceWorker.addEventListener('controllerchange', done, { once: true });
          setTimeout(done, 4000);
        });
      }
      const keys = await caches.keys();
      const mine = keys.filter((k) => k.startsWith('starbond-'));
      const name = mine.sort().pop() || '';
      let entries = 0;
      let hasIndex = false;
      let hasScript = false;
      if (name) {
        const cache = await caches.open(name);
        const reqs = await cache.keys();
        entries = reqs.length;
        hasIndex = reqs.some((r) => r.url.endsWith('/index.html') || r.url.endsWith('/'));
        hasScript = reqs.some((r) => /\/assets\/index-[^/]+\.js$/.test(r.url));
      }
      return {
        controlled: Boolean(navigator.serviceWorker.controller),
        scope: reg.scope,
        cacheNames: keys,
        cache: name,
        entries,
        hasIndex,
        hasScript,
      };
    });
    log(`    SW 缓存: ${info.cache}（${info.entries} 条，清单 ${manifest.precache.length} 条）`);
    expect(info.controlled, '页面未被 Service Worker 接管');
    expect(info.cache === `starbond-${manifest.version}`, `缓存名应为 starbond-${manifest.version}，实际 ${info.cache}（全部缓存：${info.cacheNames.join(',')}）`);
    expect(info.hasIndex && info.hasScript, `预缓存不完整: hasIndex=${info.hasIndex} hasScript=${info.hasScript}`);
    expect(info.entries >= manifest.precache.length, `预缓存条目不足: ${info.entries} < ${manifest.precache.length}`);
  });

  await step('断网后刷新：从缓存进入游戏且存档保留', async () => {
    await context.setOffline(true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('[data-testid="app"]', { timeout: 10000 });
    await page.waitForSelector('.topbar', { timeout: 10000 });
    expect((await page.locator('[data-testid="onboarding"]').count()) === 0, '离线刷新后不应出现引导页');
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return { name: s.player.name, onboarded: s.onboarded };
    });
    expect(info.onboarded && info.name === '离线员', `离线后存档异常: ${JSON.stringify(info)}`);
    await settleFrames();
    await shot('offline-01-home.png');
  });

  await step('离线遍历 5 个页签', async () => {
    await page.click('[data-testid="nav-adventure"]');
    await page.waitForSelector('[data-testid="adv-tab-story"]');
    await page.waitForSelector('[data-testid="stage-1-1"]');
    await page.click('[data-testid="nav-summon"]');
    await page.waitForSelector('[data-testid="summon-ten"]');
    await page.click('[data-testid="nav-monsters"]');
    await page.waitForSelector('[data-testid^="monster-card-"]');
    await page.click('[data-testid="nav-runes"]');
    await page.waitForSelector('[data-testid^="rune-card-"]');
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('.quick-btn');
    await shot('offline-02-tabs.png');
  });

  await step('离线战斗：进入 1-1 并自动托管通关', async () => {
    await page.click('[data-testid="nav-adventure"]');
    await page.waitForSelector('[data-testid="adv-tab-story"]');
    await page.click('[data-testid="stage-1-1"]');
    await page.click('[data-testid="stage-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="battle-auto"]', { timeout: 10000 });
    const autoOn = await page.locator('[data-testid="battle-auto"]').evaluate((el) => el.classList.contains('on'));
    if (!autoOn) await page.click('[data-testid="battle-auto"]');
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await waitState(
      () => (document.querySelector('[data-testid="result-title"]')?.textContent ?? '').includes('战斗胜利'),
      undefined,
      10000
    );
    const cleared = await state(() => window.__starbond.game.getState().clearedStages.includes('1-1'));
    expect(cleared, '离线战斗通关未记录');
    await shot('offline-03-battle-result.png');
    await page.click('[data-testid="result-leave"]');
    await page.waitForSelector('[data-testid="nav-adventure"]', { timeout: 5000 });
  });

  await step('离线打开主要弹窗（任务 / 商店 / 设置）', async () => {
    await page.click('button[title="任务"]');
    await page.waitForSelector('[data-testid="missions-modal"]');
    await settleFrames();
    await page.locator('[data-testid="missions-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="missions-modal"]', { state: 'detached' });

    await page.click('button[title="商店"]');
    await page.waitForSelector('[data-testid="shop-modal"]');
    await settleFrames();
    await page.locator('[data-testid="shop-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="shop-modal"]', { state: 'detached' });

    await page.click('button[title="设置"]');
    await page.waitForSelector('[data-testid="settings-modal"]');
    const text = await page.locator('[data-testid="settings-modal"]').innerText();
    expect(text.includes('导出诊断数据') && text.includes('导出存档'), '设置页缺少存档与诊断入口');
    await page.locator('[data-testid="settings-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="settings-modal"]', { state: 'detached' });
    await shot('offline-04-modals.png');
  });

  await step('离线运行期无应用级 JS 报错', async () => {
    expect(pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));
    // 离线时网络层噪声（ERR_INTERNET_DISCONNECTED / 504）不算应用错误，其余 console error 一律失败
    const real = consoleErrors.filter((m) => !/net::ERR_|ERR_INTERNET_DISCONNECTED|status of 504|Failed to fetch/i.test(m));
    expect(real.length === 0, real.slice(0, 5).join(' | '));
    if (consoleErrors.length > 0) log(`    （已忽略 ${consoleErrors.length - real.length} 条离线网络噪声）`);
  });
} catch (e) {
  results.push({ name: 'FATAL', ok: false, error: e.message });
  log(`\n[FATAL] ${e.message}`);
} finally {
  await context.setOffline(false).catch(() => {});
  await browser.close().catch(() => {});
  stopServer();
}

const failed = results.filter((r) => !r.ok);
log(`\n== 结果：${results.length - failed.length}/${results.length} 通过 ==`);
if (failed.length > 0) {
  for (const f of failed) log(`  - ${f.name}: ${f.error}`);
  process.exit(1);
}
log('离线验收通过 ✅');
process.exit(0);
