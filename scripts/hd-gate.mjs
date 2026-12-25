// HD 原型评估脚本：node scripts/hd-gate.mjs
// 前置：npm run build（脚本会自动启动 vite preview 并校验服务与 dist 一致）
// 产出：preview/e2e/hd-gate-{idle,attack,hit}.png（480×800 实机截图，现行 20px 占位与 48×48 HD 原型并排）
//       以及 HD 首帧解码耗时（ms）与 40×40 安全区 → 80px 的显示尺寸核对，作为 docs/W4_ART_GATE.md 的量化证据。
import fs from 'node:fs';
import path from 'node:path';
import { BASE_URL, SHOT_DIR, ensureServer, assertServedDistFresh, launchBrowser, stopServer, expect } from './e2e-common.mjs';

fs.mkdirSync(SHOT_DIR, { recursive: true });

async function main() {
  await ensureServer();
  await assertServedDistFresh();
  const browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 480, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  try {
    await page.goto(BASE_URL + (BASE_URL.includes('?') ? '&' : '?') + 'hd=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__starbond), undefined, { timeout: 15000 });

    // 准备一只九尾天狐并打开灵兽详情（不改存档结构，仅内存 setState）
    await page.evaluate(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      if (!s.onboarded) s.completeOnboarding('HD评估');
      const id = 'hd-eval-jiuwei';
      const cur = g.getState();
      if (!cur.monsters.some((m) => m.id === id)) {
        g.setState({
          monsters: [
            { id, speciesId: 'jiuwei', level: 1, exp: 0, star: 5, locked: true, runes: {} },
            ...cur.monsters,
          ],
        });
      }
      window.__starbond.ui.getState().openMonster(id);
    });

    await page.waitForSelector('[data-testid="hd-prototype"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="hd-sprite"]', { timeout: 10000 });
    await page.waitForSelector('[data-testid="hd-sprite"][data-anim="idle"]', { timeout: 10000 });

    // 尺寸核对：HD 画布 96px（48×2），现行占位 80px（20×4）
    const dims = await page.evaluate(() => {
      const hd = document.querySelector('[data-testid="hd-sprite"]');
      const cur = document.querySelector('[data-testid="hd-prototype"] .hd-proto-cell img.px-img:not(.hd-sprite)');
      const r = (el) => (el ? { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) } : null);
      return { hd: r(hd), current: r(cur), safeArtPx: 40 * 2 };
    });
    console.log(`尺寸：现行占位 ${dims.current?.w}×${dims.current?.h}px，HD 画布 ${dims.hd?.w}×${dims.hd?.h}px（安全区实际画面 ${dims.safeArtPx}px）`);

    // 首帧解码耗时（浏览器内 img.decode 实测，n=5 取中位）
    const decodeMs = await page.evaluate(async () => {
      const img = document.querySelector('[data-testid="hd-sprite"]');
      const times = [];
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        await img.decode();
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      return times[Math.floor(times.length / 2)];
    });
    console.log(`首帧解码耗时（img.decode 中位，n=5）：${decodeMs.toFixed(2)} ms`);

    await page.locator('[data-testid="hd-prototype"]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SHOT_DIR, 'hd-gate-idle.png') });

    // 攻击：点按钮 → 等待进入命中帧（data-anim=attack 且 data-frame=1）后截图
    await page.click('[data-testid="hd-anim-attack"]');
    await page.waitForSelector('[data-testid="hd-sprite"][data-anim="attack"][data-frame="1"]', { timeout: 3000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'hd-gate-attack.png') });

    // 受击：点按钮 → 等待星芒帧（data-anim=hit 且 data-frame=0）
    await page.click('[data-testid="hd-anim-hit"]');
    await page.waitForSelector('[data-testid="hd-sprite"][data-anim="hit"][data-frame="0"]', { timeout: 3000 });
    await page.screenshot({ path: path.join(SHOT_DIR, 'hd-gate-hit.png') });

    expect(errors.length === 0, `页面出现 JS 报错: ${errors.join(' | ')}`);
    console.log('HD 原型评估截图已写入 preview/e2e/hd-gate-{idle,attack,hit}.png');
    console.log(JSON.stringify({ dims, decodeMs: Number(decodeMs.toFixed(2)), errors: errors.length }));
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    stopServer();
  }
}

main().catch((e) => {
  console.error('HD 评估失败：', e);
  stopServer();
  process.exit(1);
});
