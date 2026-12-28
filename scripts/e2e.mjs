// 端到端冒烟 / 核心流程测试：node scripts/e2e.mjs
// 前置：已执行 npm run build（脚本会自动启动 vite preview 并校验服务与 dist 一致）
// 环境变量：CI=1 仅用 Playwright 自带 chromium；E2E_URL 指向外部地址；E2E_CHANNEL 指定浏览器通道
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { BASE_URL, SHOT_DIR, ensureServer, assertServedDistFresh, launchBrowser, stopServer, expect } from './e2e-common.mjs';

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
      await page.screenshot({ path: path.join(SHOT_DIR, `FAIL-${results.length}.png`) });
    } catch {
      /* ignore */
    }
  }
}

await ensureServer();
await assertServedDistFresh();
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
page = await context.newPage();
const runtimeErrors = [];
page.on('pageerror', (e) => runtimeErrors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') runtimeErrors.push(`console: ${m.text()}`);
});

const shot = (name) => page.screenshot({ path: path.join(SHOT_DIR, name) });
const state = (fn, arg) => page.evaluate(fn, arg);
const waitState = (fn, arg, timeout = 8000) => page.waitForFunction(fn, arg, { timeout });
/** 等两帧渲染完成（替代固定 sleep，用于截图/布局稳定） */
const settleFrames = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      })
  );

const lastToast = async () => {
  const loc = page.locator('[data-testid="toast"]').last();
  return (await loc.count()) > 0 ? loc.innerText() : '';
};

/** 轮询等待最近一条提示包含指定文本（替代固定 sleep） */
async function waitToast(includes, timeout = 6000) {
  const t0 = Date.now();
  let last = '';
  while (Date.now() - t0 < timeout) {
    last = await lastToast();
    if (last.includes(includes)) return last;
    await delay(50);
  }
  throw new Error(`等待提示「${includes}」超时，当前提示：${last || '(空)'}`);
}

try {
  log(`\n== 星契灵兽 E2E（${BASE_URL}）==`);

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });

  await step('引导页：创建灵兽师并进入主页', async () => {
    await page.waitForSelector('[data-testid="onboarding"]', { timeout: 10000 });
    await shot('01-onboarding.png');
    await page.fill('[data-testid="onboard-name"]', '测试员');
    await page.click('[data-testid="onboard-start"]');
    await page.waitForSelector('[data-testid="onboarding"]', { state: 'detached', timeout: 5000 });
    await page.waitForSelector('.topbar');
    const name = await page.locator('.player-name').innerText();
    expect(name.includes('测试员'), `玩家名未生效: ${name}`);
    const teamCount = await state(() => window.__starbond.game.getState().team.length);
    expect(teamCount === 4, `初始队伍应为 4 人，实际 ${teamCount}`);
    // 2026-12-25 闭环验收：初始 4 只均可出战（Lv.5+，主力 6 件 + 两只 2★ 伙伴各 6 件符文，共 18 件），不再有 Lv.1 裸装伙伴
    const starterInfo = await state(() => {
      const s = window.__starbond.game.getState();
      return s.team.map((id) => {
        const m = s.monsters.find((x) => x.id === id);
        return { level: m?.level ?? 0, runes: Object.keys(m?.runes ?? {}).length };
      });
    });
    const starterRunes = starterInfo.reduce((n, m) => n + m.runes, 0);
    expect(
      starterInfo.every((m) => m.level >= 5) && starterRunes >= 18,
      `初始队应全员 Lv.5+ 且至少 18 件符文: ${JSON.stringify(starterInfo)}`
    );
    await shot('02-home.png');
  });

  await step('新手引导卡：0/7 进度、去完成跳转与窄屏适配', async () => {
    await page.waitForSelector('[data-testid="tutorial-card"]', { timeout: 5000 });
    const prog = (await page.locator('[data-testid="tutorial-progress"]').innerText()).trim();
    expect(prog === '0/7', `引导初始进度应为 0/7，实际 ${prog}`);
    const cardText = await page.locator('[data-testid="tutorial-card"]').innerText();
    expect(cardText.includes('初次召唤'), `引导首步应为初次召唤，实际：${cardText}`);
    await shot('02b-tutorial.png');
    // 窄屏 360 宽不横向溢出
    await page.setViewportSize({ width: 360, height: 640 });
    await waitState(() => document.documentElement.scrollWidth - window.innerWidth <= 1, undefined, 5000);
    await shot('02c-tutorial-360.png');
    await page.setViewportSize({ width: 390, height: 844 });
    // 点击「去完成」应跳到召唤页
    await page.click('[data-testid="tutorial-go"]');
    await page.waitForSelector('[data-testid="summon-ten"]', { timeout: 5000 });
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="tutorial-card"]');
  });

  await step('冒险：选择 1-1 并进入战斗', async () => {
    await page.click('[data-testid="nav-adventure"]');
    await page.waitForSelector('[data-testid="adv-tab-story"]');
    await page.click('[data-testid="stage-1-1"]');
    await settleFrames();
    const previewText = await page.locator('[data-testid="enemy-preview"]').innerText();
    const previewChips = await page.locator('[data-testid="enemy-preview"] .enemy-chip').count();
    expect(previewChips === 3, `1-1 出场怪物应按物种去重为 3 种，实际 ${previewChips}`);
    expect(!previewText.includes('第1波'), `出场怪物不应按波次展示: ${previewText}`);
    expect(
      previewText.includes('风绒球') && previewText.includes('火苗猪') && previewText.includes('光萤'),
      `出场怪物内容异常: ${previewText}`
    );
    const dropPreview = await page.locator('.detail-panel').first().innerText();
    expect(dropPreview.includes('灵兽 20%'), `普通关灵兽掉率预览应为 20%: ${dropPreview}`);
    await shot('03-adventure.png');
    const staminaBefore = await state(() => window.__starbond.game.getState().resources.stamina);
    await page.click('[data-testid="stage-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 8000 });
    const staminaAfter = await state(() => window.__starbond.game.getState().resources.stamina);
    expect(staminaAfter === staminaBefore - 4, `体力应扣 4：${staminaBefore} -> ${staminaAfter}`);
    await page.waitForSelector('.battle-side.enemy .unit', { timeout: 8000 });
    // 闭环验收：战斗顶部实时显示回合数（初值为 0）
    const turnInit = await page.locator('[data-testid="battle-turn"]').innerText();
    expect(turnInit.includes('回合 0'), `战斗初始回合显示应为「回合 0」: ${turnInit}`);
  });

  await step('战斗：手动选择技能与目标', async () => {
    await page.waitForSelector('[data-testid="skill-0"]:not([disabled])', { timeout: 20000 });
    // W2：首场手动战斗显示教学条与可用技能高亮，并记录战斗 seed
    await page.waitForSelector('[data-testid="battle-tutorial"]', { timeout: 5000 });
    expect((await page.locator('.skill-btn.tut-hint').count()) >= 1, '首场战斗应高亮可用技能');
    const battleSeed = await state(() => window.__starbond.ui.getState().lastBattleSeed);
    expect(typeof battleSeed === 'number' && battleSeed > 0, `战斗 seed 未记录: ${battleSeed}`);
    // 帧动画：待机帧自动循环切换，且呼吸缩放动画生效
    await page.waitForSelector('.battle-side.enemy .unit .unit-sprite img[data-anim="idle"]', { timeout: 5000 });
    const idleAnim = await page.evaluate(() => {
      const img = document.querySelector('.battle-side.enemy .unit .unit-sprite img[data-anim="idle"]');
      return img ? getComputedStyle(img).animationName : '';
    });
    expect(idleAnim.includes('spriteBreath'), `待机呼吸动画未生效: ${idleAnim}`);
    await page.waitForFunction(
      () => {
        const img = document.querySelector('.battle-side.enemy .unit .unit-sprite img[data-anim="idle"]');
        if (!img) return false;
        const prev = window.__e2eIdleSrc;
        if (!prev) {
          window.__e2eIdleSrc = img.getAttribute('src');
          return false;
        }
        return img.getAttribute('src') !== prev;
      },
      undefined,
      { timeout: 3000 }
    );
    // 体验优化：桌面悬停预览技能说明（只切换说明，不选中、不弹确认提示）
    const descBefore = await page.locator('.battle-desc').innerText();
    await page.locator('[data-testid="skill-1"]').hover();
    await page.waitForSelector('[data-testid="skill-1"][data-preview="on"]', { timeout: 2000 });
    const descHover = await page.locator('.battle-desc').innerText();
    expect(descHover !== descBefore, `悬停技能应切换说明: ${descBefore} -> ${descHover}`);
    expect((await page.locator('[data-testid="skill-confirm-tip"]').count()) === 0, '悬停不应弹出确认提示');
    await shot('04-battle-input.png');
    const skillCount = await page.locator('.skill-btn').count();
    expect(skillCount >= 2, `技能按钮数量异常: ${skillCount}`);
    await page.click('[data-testid="skill-0"]');
    // P1-1：第一次点击仅选中并显示确认提示，再点一次才进入选目标
    await page.waitForSelector('[data-testid="skill-confirm-tip"]', { timeout: 3000 });
    await page.click('[data-testid="skill-0"]');
    // 非群体技能进入选目标模式
    await page.waitForSelector('.unit.enemy.tut-target', { timeout: 3000 });
    const tutTarget = await page.locator('[data-testid="battle-tutorial"]').innerText();
    expect(tutTarget.includes('点击高亮敌人'), `目标教学文案异常: ${tutTarget}`);
    const selectable = await page.locator('.unit.enemy.selectable').count();
    expect(selectable >= 1, '点击单体技能后应出现可选敌人');
    await shot('05-battle-target.png');
    await page.locator('.unit.enemy.selectable').first().click();
    // 帧动画：施放技能触发攻击帧、受击触发受击帧
    await page.waitForSelector('.unit-sprite img[data-anim="attack"]', { timeout: 5000 });
    await page.waitForSelector('.unit-sprite img[data-anim="hit"]', { timeout: 6000 });
    // 帧动画：攻击/受击播完后自动复位到待机，data-anim 不应停留在 attack/hit
    await page.waitForFunction(
      () =>
        document.querySelectorAll('.unit-sprite img[data-anim="attack"], .unit-sprite img[data-anim="hit"]').length === 0,
      undefined,
      { timeout: 3000 }
    );
    // 等到回到玩家可操作回合（或战斗提前结束），再截图
    await page.waitForFunction(
      () =>
        Boolean(document.querySelector('[data-testid="skill-0"]:not([disabled])')) ||
        Boolean(document.querySelector('[data-testid="battle-result"]')),
      undefined,
      { timeout: 10000 }
    );
    await settleFrames();
    await shot('06-battle-action.png');
    // 闭环验收：行动后顶部回合数随之递增
    const turnAfter = await page.locator('[data-testid="battle-turn"]').innerText();
    expect(/回合 [1-9]\d*/.test(turnAfter), `行动后回合数应递增: ${turnAfter}`);
  });

  await step('战斗：切换自动托管并完成结算', async () => {
    await page.click('[data-testid="battle-auto"]');
    await waitState(() => window.__starbond.game.getState().settings.autoBattle === true, undefined, 3000);
    // W2：策略按钮展开选择面板并切换策略
    await page.waitForSelector('[data-testid="battle-strategy"]', { timeout: 5000 });
    await page.click('[data-testid="battle-strategy"]');
    await page.waitForSelector('[data-testid="strategy-menu"]', { timeout: 5000 });
    expect((await page.locator('[data-testid^="strategy-opt-"]').count()) === 5, '策略菜单应有 5 项');
    await shot('06b-strategy-menu.png');
    await page.click('[data-testid="strategy-opt-burst"]');
    await page.waitForSelector('[data-testid="strategy-menu"]', { state: 'detached', timeout: 3000 });
    await waitState(() => window.__starbond.game.getState().settings.autoStrategy === 'burst', undefined, 3000);
    const stratTxt = await page.locator('[data-testid="battle-strategy"]').innerText();
    expect(stratTxt.includes('大招'), `策略按钮未更新: ${stratTxt}`);
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await waitState(
      () => (document.querySelector('[data-testid="result-title"]')?.textContent ?? '').includes('战斗胜利'),
      undefined,
      10000
    );
    const title = await page.locator('[data-testid="result-title"]').innerText();
    expect(title.includes('战斗胜利'), `结算标题异常: ${title}`);
    const cleared = await state(() => window.__starbond.game.getState().clearedStages.includes('1-1'));
    expect(cleared, '通关后应记录 clearedStages');
    const stars = await state(() => window.__starbond.game.getState().stageStars['1-1'] ?? 0);
    expect(stars >= 1, `星级异常: ${stars}`);
    await shot('07-result.png');
    const staminaBefore = await state(() => window.__starbond.game.getState().resources.stamina);
    await page.click('[data-testid="result-retry"]');
    await page.waitForSelector('[data-testid="battle-result"]', { state: 'detached', timeout: 5000 });
    await page.waitForSelector('[data-testid="battle-auto"].on', { timeout: 5000 });
    await waitState(() => window.__starbond.game.getState().settings.autoBattle === true, undefined, 3000);
    const staminaAfter = await state(() => window.__starbond.game.getState().resources.stamina);
    expect(staminaAfter === staminaBefore - 4, `再次挑战应再扣 4 体力：${staminaBefore} -> ${staminaAfter}`);
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await waitState(
      () => (document.querySelector('[data-testid="result-title"]')?.textContent ?? '').includes('战斗胜利'),
      undefined,
      10000
    );
    expect((await page.locator('[data-testid="result-title"]').innerText()).includes('战斗胜利'), '再次挑战应再次胜利');
    await page.click('[data-testid="result-leave"]');
    await page.waitForSelector('[data-testid="nav-adventure"]', { timeout: 5000 });
  });

  await step('扫荡：1-1 连续扫荡 3 次', async () => {
    const clearsBefore = await state(() => window.__starbond.game.getState().stats.stageClears['1-1'] ?? 0);
    await page.click('[data-testid="stage-sweep"]');
    await page.waitForSelector('[data-testid="sweep-dialog"]');
    await page.locator('[data-testid="sweep-dialog"] .chip', { hasText: '×3' }).click();
    await page.click('[data-testid="sweep-confirm"]');
    await page.waitForSelector('[data-testid="sweep-modal"]', { timeout: 30000 });
    await waitState(
      () => (document.querySelector('[data-testid="sweep-modal"]')?.textContent ?? '').includes('挑战次数'),
      undefined,
      5000
    );
    const text = await page.locator('[data-testid="sweep-modal"]').innerText();
    expect(text.includes('挑战次数'), '扫荡结果缺少统计');
    const clearsAfter = await state(() => window.__starbond.game.getState().stats.stageClears['1-1'] ?? 0);
    expect(clearsAfter === clearsBefore + 3, `扫荡次数异常: ${clearsBefore} -> ${clearsAfter}`);
    await shot('08-sweep.png');
    await page.click('[data-testid="sweep-ok"]');
  });

  await step('符文秘境：解锁第 1 层并通关', async () => {
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      g.setState({
        clearedStages: Array.from(new Set([...s.clearedStages, '1-4'])),
        stageStars: { ...s.stageStars, '1-4': 3 },
      });
    });
    await page.click('[data-testid="adv-tab-dungeon"]');
    await page.waitForSelector('[data-testid="floor-1"]');
    await settleFrames();
    await shot('08b-dungeon.png');
    await page.click('[data-testid="floor-1"]');
    await page.click('[data-testid="floor-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 8000 });
    await page.waitForSelector('[data-testid="battle-auto"]');
    // 自动战斗状态跨战斗保留：上一场开启后，新战斗直接处于自动托管中
    const autoOn = await page.locator('[data-testid="battle-auto"]').evaluate((el) => el.classList.contains('on'));
    expect(autoOn, '上一场开启自动托管后，新战斗应保留自动战斗状态');
    await shot('08a-auto-retained.png');
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await waitState(
      () => (document.querySelector('[data-testid="result-title"]')?.textContent ?? '').includes('战斗胜利'),
      undefined,
      10000
    );
    const title = await page.locator('[data-testid="result-title"]').innerText();
    expect(title.includes('战斗胜利'), `秘境结算异常: ${title}`);
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return { clears: s.stats.dungeonClears['1'] ?? 0, runes: s.runes.length, cleared: s.clearedDungeonFloors.includes(1) };
    });
    expect(info.clears >= 1 && info.cleared, `秘境通关记录异常: ${JSON.stringify(info)}`);
    expect(info.runes >= 8, `秘境应掉落符文，当前共 ${info.runes} 枚`);
    await shot('08c-dungeon-result.png');
    await page.click('[data-testid="result-leave"]');
    await page.waitForSelector('[data-testid="nav-adventure"]', { timeout: 5000 });
  });

  await step('新内容：第 4/6 章解锁与秘境 11~15 层', async () => {
    await page.click('[data-testid="nav-adventure"]');
    await page.waitForSelector('[data-testid="adv-tab-story"]');
    await page.click('[data-testid="adv-tab-story"]');
    await page.waitForSelector('[data-testid="stage-1-1"]', { timeout: 5000 });
    const ch4 = page.locator('.chip-row .chip', { hasText: '第4章' });
    expect((await ch4.count()) === 1, '未找到第 4 章入口');
    await ch4.click();
    const tLock = await waitToast('解锁');
    expect(tLock.includes('解锁'), `未解锁章节提示异常: ${tLock}`);
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const add = [];
      for (const ch of [1, 2, 3]) for (let i = 1; i <= 4; i++) add.push(`${ch}-${i}`);
      g.setState({
        clearedStages: Array.from(new Set([...s.clearedStages, ...add])),
        stageStars: { ...s.stageStars, ...Object.fromEntries(add.map((id) => [id, 3])) },
        stats: { ...s.stats, stageClears: { ...s.stats.stageClears, '1-4': (s.stats.stageClears['1-4'] ?? 0) + 1 } },
      });
    });
    await ch4.click();
    await page.waitForSelector('[data-testid="stage-4-1"]', { timeout: 5000 });
    await shot('08d-chapter4.png');
    // 第 6 章「星海彼岸」：通关 5-4 后解锁，4 关入口可见
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const add = [];
      for (const ch of [4, 5]) for (let i = 1; i <= 4; i++) add.push(`${ch}-${i}`);
      g.setState({
        clearedStages: Array.from(new Set([...s.clearedStages, ...add])),
        stageStars: { ...s.stageStars, ...Object.fromEntries(add.map((id) => [id, 3])) },
      });
    });
    const ch6 = page.locator('.chip-row .chip', { hasText: '第6章' });
    expect((await ch6.count()) === 1, '未找到第 6 章入口');
    await ch6.click();
    await page.waitForSelector('[data-testid="stage-6-1"]', { timeout: 5000 });
    expect((await page.locator('[data-testid="stage-6-4"]').count()) === 1, '缺少第 6 章 6-4 关卡');
    await shot('08d2-chapter6.png');
    await page.click('[data-testid="adv-tab-dungeon"]');
    await page.waitForSelector('[data-testid="floor-1"]');
    expect((await page.locator('[data-testid="floor-15"]').count()) === 1, '缺少秘境第 15 层');
    await settleFrames();
    await shot('08e-dungeon-15.png');
  });

  await step('召唤：十连必得 4★ 以上', async () => {
    await page.click('[data-testid="nav-summon"]');
    await page.waitForSelector('[data-testid="summon-ten"]');
    expect((await page.locator('[data-testid="pity-progress"]').count()) === 1, '缺少保底进度条');
    const pityTxt = await page.locator('[data-testid="pity-remain"]').innerText();
    expect(pityTxt.includes('保底'), `保底剩余文案异常: ${pityTxt}`);
    await shot('09-summon.png');
    const monstersBefore = await state(() => window.__starbond.game.getState().monsters.length);
    await page.click('[data-testid="summon-ten"]');
    await page.waitForSelector('[data-testid="gacha-modal"]', { timeout: 8000 });
    await waitState(() => document.querySelectorAll('[data-testid="gacha-grid"] .gacha-card').length === 10, undefined, 8000);
    const cards = await page.locator('[data-testid="gacha-grid"] .gacha-card').count();
    expect(cards === 10, `十连应展示 10 张卡，实际 ${cards}`);
    const high = await page.locator('[data-testid="gacha-grid"] .gacha-card[data-rarity="4"], [data-testid="gacha-grid"] .gacha-card[data-rarity="5"]').count();
    expect(high >= 1, '十连未出现 4★ 以上');
    // W2：首十连新手保底必出至少 1 只 5★
    const five = await page.locator('[data-testid="gacha-grid"] .gacha-card[data-rarity="5"]').count();
    expect(five >= 1, '首十连应必出至少 1 只 5★（新手保底）');
    const monstersAfter = await state(() => window.__starbond.game.getState().monsters.length);
    expect(monstersAfter === monstersBefore + 10, `召唤后灵兽数量异常: ${monstersBefore} -> ${monstersAfter}`);
    await settleFrames();
    await shot('10-gacha.png');
    await page.click('[data-testid="gacha-close"]');
    await page.waitForSelector('[data-testid="gacha-modal"]', { state: 'detached' });
  });

  await step('新手引导：完成 4 步后进度推进到 4/7', async () => {
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="tutorial-card"]', { timeout: 5000 });
    const prog = (await page.locator('[data-testid="tutorial-progress"]').innerText()).trim();
    expect(prog === '4/7', `完成召唤/1-1/1-4/秘境1层后引导进度应为 4/7，实际 ${prog}`);
    const cardText = await page.locator('[data-testid="tutorial-card"]').innerText();
    expect(cardText.includes('初次编队'), `引导当前步应推进到初次编队，实际：${cardText}`);
    await shot('10b-tutorial-progress.png');
  });

  await step('灵兽详情：使用灵露 + 一键配装', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.waitForSelector('[data-testid^="monster-card-"]');
    await shot('11-monsters.png');
    const card = page.locator('[data-testid^="monster-card-"]').filter({ hasText: '赤焰狐' }).first();
    await card.click();
    await page.waitForSelector('[data-testid="monster-modal"]');
    await settleFrames();
    await shot('12-monster-detail.png');
    try {
      const lvBefore = await state(() => {
        const g = window.__starbond.game.getState();
        return g.monsters.find((m) => m.speciesId === 'chiyan').level;
      });
      // 中灵露 1500 经验足以让 4★ Lv.10 的赤焰狐升至少 2 级
      await page.click('[data-testid="potion-medium"]');
      const t1 = await waitToast('中灵露');
      expect(t1.includes('中灵露'), `灵露提示异常: ${t1}`);
      await waitState(
        (lv) => window.__starbond.game.getState().monsters.find((m) => m.speciesId === 'chiyan').level > lv,
        lvBefore,
        5000
      );
      const lvAfter = await state(() => {
        const g = window.__starbond.game.getState();
        return g.monsters.find((m) => m.speciesId === 'chiyan').level;
      });
      expect(lvAfter > lvBefore, `使用灵露后等级未提升: ${lvBefore} -> ${lvAfter}`);
      await page.click('[data-testid="monster-quick-equip"]');
      const t2 = await waitToast('符文');
      expect(t2.includes('符文'), `一键配装提示异常: ${t2}`);
      const runeEquips = await state(() => window.__starbond.game.getState().stats.runeEquips);
      expect(runeEquips >= 1, `一键配装应计入 runeEquips（首次配装任务），实际 ${runeEquips}`);

      // 技能升级：赤焰狐 4★ 技能上限 Lv.3，首次升级消耗 1500×1×4 = 6000 金币
      await state(() => {
        const g = window.__starbond.game.getState();
        if (g.resources.gold < 6000) {
          window.__starbond.game.setState({ resources: { ...g.resources, gold: 20000 } });
        }
      });
      const skillBefore = await state(() => {
        const g = window.__starbond.game.getState();
        const m = g.monsters.find((x) => x.speciesId === 'chiyan');
        return { gold: g.resources.gold, lv: m.skillLv?.chiyan_s1 ?? 1 };
      });
      expect(skillBefore.lv === 1, `初始技能等级应为 1，实际 ${skillBefore.lv}`);
      const skillUp = page.locator('[data-testid="skill-up-0"]');
      await skillUp.scrollIntoViewIfNeeded();
      await skillUp.click();
      const t3 = await waitToast('升至 Lv.2');
      expect(t3.includes('Lv.2'), `技能升级提示异常: ${t3}`);
      const skillAfter = await state(() => {
        const g = window.__starbond.game.getState();
        const m = g.monsters.find((x) => x.speciesId === 'chiyan');
        return { gold: g.resources.gold, lv: m.skillLv?.chiyan_s1 ?? 1 };
      });
      expect(skillAfter.lv === 2, `技能应升到 Lv.2，实际 ${skillAfter.lv}`);
      expect(
        skillAfter.gold === skillBefore.gold - 6000,
        `技能升级应扣 6000 金币：${skillBefore.gold} -> ${skillAfter.gold}`
      );
      const lvText = (await page.locator('[data-testid="skill-lv-0"]').innerText()).trim();
      expect(lvText.includes('Lv.2/3'), `技能等级标签应显示 Lv.2/3，实际 ${lvText}`);
      await settleFrames();
      await shot('12b-skill-upgrade.png');
    } finally {
      const closeBtn = page.locator('[data-testid="monster-modal"] [data-testid="modal-close"]');
      if ((await closeBtn.count()) > 0) await closeBtn.click().catch(() => {});
      await page.waitForSelector('[data-testid="monster-modal"]', { state: 'detached', timeout: 5000 }).catch(() => {});
    }
  });

  await step('星契契约 × 觉醒：签订 / 切换 / 重置 + 技能描述同步 + 觉醒光环演出', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.waitForSelector('[data-testid^="monster-card-"]');
    const card = page.locator('[data-testid^="monster-card-"]').filter({ hasText: '赤焰狐' }).first();
    await card.click();
    await page.waitForSelector('[data-testid="monster-modal"]');
    await settleFrames();
    // 准备资源与临时星级（4★ Lv.10），不影响后续步骤的断言口径
    const prep = await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const m = s.monsters.find((x) => x.speciesId === 'chiyan');
      g.setState({
        resources: { ...s.resources, gold: 30000, runeDust: 200, contractStones: 5 },
        monsters: s.monsters.map((x) => (x.id === m.id ? { ...x, star: 4, level: 10, exp: 0, contract: undefined, awakened: undefined } : x)),
      });
      return { star: m.star, level: m.level };
    });
    expect((await page.locator('[data-testid="contract-panel"]').count()) === 1, '缺少星契契约面板');
    for (const bid of ['chiyan_burn', 'chiyan_burst', 'chiyan_sustain']) {
      expect((await page.locator(`[data-testid="contract-branch-${bid}"]`).count()) === 1, `缺少契约分支 ${bid}`);
    }
    expect((await page.locator('[data-testid="contract-stones"]').innerText()).includes('契约石 5'), '契约石数量显示异常');
    expect(await page.locator('[data-testid="awaken-btn"]').isDisabled(), '未满级时觉醒按钮应禁用');
    expect((await page.locator('[data-testid="awaken-req-star"]').innerText()).includes('✗'), '觉醒星级条件应显示未满足');
    const descBefore = await page.locator('[data-testid="skill-item-0"] .sk-desc').innerText();

    // 签订「灼心」：4★ 首次 6000 金币 + 2 契约石
    await page.click('[data-testid="contract-sign-chiyan_burn"]');
    const t1 = await waitToast('已签订星契契约');
    expect(t1.includes('灼心'), `签订提示异常: ${t1}`);
    const s1 = await state(() => {
      const g = window.__starbond.game.getState();
      const m = g.monsters.find((x) => x.speciesId === 'chiyan');
      return { contract: m.contract, gold: g.resources.gold, stones: g.resources.contractStones };
    });
    expect(s1.contract === 'chiyan_burn', `契约未写入存档: ${s1.contract}`);
    expect(s1.gold === 30000 - 6000 && s1.stones === 5 - 2, `签订扣费异常: ${JSON.stringify(s1)}`);
    const descAfter = await page.locator('[data-testid="skill-item-0"] .sk-desc').innerText();
    expect(descAfter !== descBefore && descAfter.includes('灼烧'), `技能描述未同步契约效果: ${descAfter}`);
    expect((await page.locator('[data-testid="contract-branch-chiyan_burn"]').innerText()).includes('已生效'), '已签分支未标记已生效');

    // 切换「烈爪」：5 折（3000 金币 + 1 契约石）
    await page.click('[data-testid="contract-sign-chiyan_burst"]');
    const t2 = await waitToast('已切换星契契约');
    expect(t2.includes('烈爪'), `切换提示异常: ${t2}`);
    const s2 = await state(() => {
      const g = window.__starbond.game.getState();
      const m = g.monsters.find((x) => x.speciesId === 'chiyan');
      return { contract: m.contract, gold: g.resources.gold, stones: g.resources.contractStones };
    });
    expect(s2.contract === 'chiyan_burst' && s2.gold === 21000 && s2.stones === 2, `切换扣费异常: ${JSON.stringify(s2)}`);

    // 重置契约：退还 30% 金币（1800），契约石不退
    await page.click('[data-testid="contract-reset-chiyan_burst"]');
    await page.waitForSelector('[data-testid="confirm-dialog"]');
    await page.click('[data-testid="confirm-ok"]');
    const t3 = await waitToast('已重置星契契约');
    expect(t3.includes('1800'), `重置退还提示异常: ${t3}`);
    const s3 = await state(() => {
      const g = window.__starbond.game.getState();
      const m = g.monsters.find((x) => x.speciesId === 'chiyan');
      return { contract: m.contract ?? null, gold: g.resources.gold, stones: g.resources.contractStones };
    });
    expect(s3.contract === null && s3.gold === 21000 + 1800 && s3.stones === 2, `重置结果异常: ${JSON.stringify(s3)}`);
    expect((await page.locator('[data-testid="skill-item-0"] .sk-desc').innerText()) === descBefore, '重置后技能描述应恢复');

    // 觉醒：临时设为 6★ Lv.30 + 已签契约，验证条件 / 扣费 / 光环演出
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const m = s.monsters.find((x) => x.speciesId === 'chiyan');
      g.setState({
        resources: { ...s.resources, gold: 60000, runeDust: 200, contractStones: 20 },
        monsters: s.monsters.map((x) => (x.id === m.id ? { ...x, star: 6, level: 30, exp: 0, contract: 'chiyan_burn' } : x)),
      });
    });
    await settleFrames();
    expect(!(await page.locator('[data-testid="awaken-btn"]').isDisabled()), '满级 + 已签契约后觉醒按钮应可用');
    await page.click('[data-testid="awaken-btn"]');
    await page.waitForSelector('[data-testid="confirm-dialog"]');
    await page.click('[data-testid="confirm-ok"]');
    await page.waitForSelector('[data-testid="awaken-success"]', { timeout: 5000 });
    const awText = await page.locator('[data-testid="awaken-modal"]').innerText();
    expect(awText.includes('觉醒成功') && awText.includes('+8%'), `觉醒成功态文案异常: ${awText.slice(0, 60)}`);
    expect((await page.locator('[data-testid="awaken-aura"]').count()) === 1, '缺少觉醒光环演出');
    await settleFrames();
    await shot('12c-awaken.png');
    const s4 = await state(() => {
      const g = window.__starbond.game.getState();
      const m = g.monsters.find((x) => x.speciesId === 'chiyan');
      return { awakened: !!m.awakened, gold: g.resources.gold, dust: g.resources.runeDust, stones: g.resources.contractStones };
    });
    expect(s4.awakened, '觉醒未写入存档');
    expect(s4.gold === 30000 && s4.dust === 140 && s4.stones === 14, `觉醒扣费异常: ${JSON.stringify(s4)}`);
    await page.click('[data-testid="awaken-ok"]');
    await page.waitForSelector('[data-testid="monster-modal"]', { state: 'detached', timeout: 5000 });

    // 再次打开：显示已觉醒标签与契约觉醒形态；随后还原星级 / 等级（保留觉醒，避免影响后续战斗步骤）
    await card.click();
    await page.waitForSelector('[data-testid="monster-modal"]');
    await settleFrames();
    expect((await page.locator('[data-testid="awaken-done"]').count()) === 1, '已觉醒灵兽应显示觉醒完成面板');
    expect((await page.locator('[data-testid="contract-t2-chiyan_burn"]').innerText()).includes('签订后生效') === false, '已觉醒且已签分支的觉醒形态应生效');
    await state((p) => {
      const g = window.__starbond.game;
      const s = g.getState();
      g.setState({ monsters: s.monsters.map((x) => (x.speciesId === 'chiyan' ? { ...x, star: p.star, level: p.level } : x)) });
    }, prep);
    await page.click('[data-testid="monster-modal"] [data-testid="modal-close"]');
    await page.waitForSelector('[data-testid="monster-modal"]', { state: 'detached', timeout: 5000 });
  });

  await step('升星：满级 + 同星级素材 → 3★', async () => {
    const countBefore = await state(() => window.__starbond.game.getState().monsters.length);
    const targetId = await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const target = s.monsters.find((m) => m.speciesId === 'huomiao');
      const monsters = s.monsters.map((m) => (m.id === target.id ? { ...m, level: 10, exp: 0 } : m));
      const now = Date.now();
      monsters.push({ id: 'm_e2e_1', speciesId: 'huomiao', star: 2, level: 1, exp: 0, runes: {}, locked: false, createdAt: now });
      monsters.push({ id: 'm_e2e_2', speciesId: 'shuidi', star: 2, level: 1, exp: 0, runes: {}, locked: false, createdAt: now + 1 });
      g.setState({ monsters });
      window.__starbond.ui.getState().openStarUp(target.id);
      return target.id;
    });
    await page.waitForSelector('[data-testid="starup-modal"]');
    await page.waitForSelector('[data-testid="starup-auto"]');
    await settleFrames();
    expect((await page.locator('[data-testid="starup-fodder-only"]').count()) === 1, '缺少狗粮筛选开关');
    await shot('13-starup.png');
    expect(await page.locator('[data-testid="starup-confirm"]').isDisabled(), '未选素材时确认按钮应禁用');
    await page.click('[data-testid="starup-auto"]');
    await waitState(() => {
      const btn = document.querySelector('[data-testid="starup-confirm"]');
      return btn instanceof HTMLButtonElement && !btn.disabled;
    }, undefined, 5000);
    expect(!(await page.locator('[data-testid="starup-confirm"]').isDisabled()), '自动选择后确认按钮应可用');
    expect((await page.locator('[data-testid="starup-selected-list"]').count()) === 1, '智能填充后应展示已选素材名单');
    await page.click('[data-testid="starup-confirm"]');
    const t = await waitToast('升星成功');
    expect(t.includes('升星成功'), `升星提示异常: ${t}`);
    const after = await state((id) => {
      const s = window.__starbond.game.getState();
      return { star: s.monsters.find((m) => m.id === id)?.star, count: s.monsters.length };
    }, targetId);
    expect(after.star === 3, `升星后星级异常: ${after.star}`);
    expect(after.count === countBefore, `素材应被消耗：${countBefore}+2-2 -> ${after.count}`);
    await shot('14-starup-done.png');
    // P0-4：升星成功态弹窗，点「完成」关闭
    await page.waitForSelector('[data-testid="starup-success"]', { timeout: 5000 });
    await page.click('[data-testid="starup-success-ok"]');
    await page.waitForSelector('[data-testid="starup-modal"]', { state: 'detached' });
  });

  await step('新手引导：7 步全部完成后引导卡消失（含编队与队长技展示）', async () => {
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="tutorial-card"]', { timeout: 5000 });
    const prog = (await page.locator('[data-testid="tutorial-progress"]').innerText()).trim();
    expect(prog === '6/7', `完成升星/配装后引导进度应为 6/7，实际 ${prog}`);
    const cardText = await page.locator('[data-testid="tutorial-card"]').innerText();
    expect(cardText.includes('初次编队'), `引导当前步应为初次编队，实际：${cardText}`);
    // 点「去完成」打开编队弹窗，展示队长技；下阵再上阵完成一次编队
    await page.click('[data-testid="tutorial-go"]');
    await page.waitForSelector('[data-testid="team-modal"]');
    const leaderTxt = await page.locator('[data-testid="team-leader-skill"]').innerText();
    expect(leaderTxt.includes('队长技'), `编队界面应显示队长技: ${leaderTxt}`);
    await page.waitForTimeout(400);
    await shot('14b-team-leader.png');
    const benchId = await state(() => window.__starbond.game.getState().team[1]);
    await page.click('[data-testid="team-slot-1"]');
    await page.click(`[data-testid="team-toggle-${benchId}"]`);
    await page.locator('[data-testid="team-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="team-modal"]', { state: 'detached' });
    await page.waitForSelector('[data-testid="tutorial-card"]', { state: 'detached', timeout: 5000 });
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        skipped: s.tutorialSkipped,
        teamEdits: s.stats.teamEdits ?? 0,
        starUps: s.stats.starUps,
        runeEquips: s.stats.runeEquips,
        totalSummons: s.stats.totalSummons,
        cleared11: (s.stats.stageClears['1-1'] ?? 0) > 0,
        cleared14: (s.stats.stageClears['1-4'] ?? 0) > 0,
        dungeon1: (s.stats.dungeonClears['1'] ?? 0) > 0,
      };
    });
    expect(
      !info.skipped && info.teamEdits >= 1 && info.starUps >= 1 && info.runeEquips >= 1 && info.totalSummons >= 1 && info.cleared11 && info.cleared14 && info.dungeon1,
      `7 步引导应全部完成: ${JSON.stringify(info)}`
    );
    await shot('14c-tutorial-done.png');
  });

  await step('符文方案：保存 / 应用 / 删除', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.waitForSelector('[data-testid^="monster-card-"]');
    const card = page.locator('[data-testid^="monster-card-"]').filter({ hasText: '赤焰狐' }).first();
    await card.click();
    await page.waitForSelector('[data-testid="monster-modal"]');
    await page.waitForSelector('[data-testid="preset-panel"]');
    await settleFrames();
    const carryId = await state(() => window.__starbond.game.getState().monsters.find((m) => m.speciesId === 'chiyan').id);
    const runeCount = await state(
      (id) => Object.keys(window.__starbond.game.getState().monsters.find((m) => m.id === id).runes).length,
      carryId
    );
    expect(runeCount >= 1, '主力灵兽应已装备符文');
    await page.click('[data-testid="preset-save-a"]');
    const tSave = await waitToast('已保存方案 A');
    expect(tSave.includes('方案 A'), `保存方案提示异常: ${tSave}`);
    const saved = await state((id) => window.__starbond.game.getState().runePresets[id]?.a?.runes ?? null, carryId);
    expect(saved && Object.keys(saved).length === runeCount, `方案 A 保存异常: ${JSON.stringify(saved)}`);
    await page.click('[data-testid="preset-apply-a"]');
    const tApply = await waitToast('已应用方案 A');
    expect(tApply.includes('方案 A'), `应用方案提示异常: ${tApply}`);
    await page.click('[data-testid="preset-delete-a"]');
    await waitToast('已删除方案 A');
    await waitState((id) => !window.__starbond.game.getState().runePresets[id]?.a, carryId, 5000);
    const left = await state((id) => window.__starbond.game.getState().runePresets[id], carryId);
    expect(!left || !left.a, '删除方案 A 后仍存在');
    await shot('14b-presets.png');
    await page.locator('[data-testid="monster-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="monster-modal"]', { state: 'detached' });
  });

  await step('符文：强化 +1、装备与卸下', async () => {
    await page.click('[data-testid="nav-runes"]');
    await page.waitForSelector('[data-testid^="rune-card-"]');
    await shot('15-runes.png');
    const card = page.locator('[data-testid^="rune-card-"]').first();
    const testId = await card.getAttribute('data-testid');
    const runeId = testId.replace('rune-card-', '');
    await card.click();
    await page.waitForSelector('[data-testid="rune-modal"]');
    await settleFrames();
    const lvBefore = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).level, runeId);
    await page.click('[data-testid="rune-upgrade-one"]');
    const tUp = await waitToast('强化成功');
    expect(tUp.includes('强化成功'), `强化提示异常: ${tUp}`);
    await waitState(
      (arg) => window.__starbond.game.getState().runes.find((r) => r.id === arg.id).level === arg.lv + 1,
      { id: runeId, lv: lvBefore },
      5000
    );
    const lvAfter = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).level, runeId);
    expect(lvAfter === lvBefore + 1, `强化后等级异常: ${lvBefore} -> ${lvAfter}`);

    await page.click('[data-testid="rune-equip-toggle"]');
    await page.waitForSelector('[data-testid^="rune-equip-btn-"]');
    await page.locator('[data-testid^="rune-equip-btn-"]').first().click();
    const tEq = await waitToast('已将');
    expect(tEq.includes('已将'), `装备提示异常: ${tEq}`);
    await page.waitForSelector('[data-testid="rune-unequip"]');
    await waitState((id) => !!window.__starbond.game.getState().runes.find((r) => r.id === id).equippedBy, runeId, 5000);
    const ownerAfter = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).equippedBy, runeId);
    expect(!!ownerAfter, '装备后应有主人');
    await page.click('[data-testid="rune-unequip"]');
    await waitToast('已卸下');
    await waitState((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).equippedBy === null, runeId, 5000);
    const ownerAfter2 = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).equippedBy, runeId);
    expect(ownerAfter2 === null, '卸下后 equippedBy 应为 null');
    await shot('16-rune-detail.png');
    await page.locator('[data-testid="rune-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="rune-modal"]', { state: 'detached' });
  });

  // ==================== W3：留存（签到 / 星塔 / 周常计分 / 重铸 / 分解 / 行动条冷却数字） ====================

  await step('W3 签到：首页快捷入口领取第 1 天，同日不可重复', async () => {
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="quick-checkin"]');
    expect((await page.locator('[data-testid="quick-checkin"] .quick-badge').count()) === 1, '未签到时应显示红点角标');
    await page.click('[data-testid="quick-checkin"]');
    await page.waitForSelector('[data-testid="checkin-modal"]');
    await settleFrames();
    expect((await page.locator('[data-testid="checkin-progress"]').innerText()).trim() === '0/7', '签到初始进度应为 0/7');
    expect(((await page.locator('[data-testid="checkin-day-1"]').getAttribute('class')) ?? '').includes('current'), '第 1 天应为当前可领');
    await shot('16b-checkin.png');
    const goldBefore = await state(() => window.__starbond.game.getState().resources.gold);
    await page.click('[data-testid="checkin-claim"]');
    const t = await waitToast('签到成功');
    expect(t.includes('第 1 天'), `签到提示异常: ${t}`);
    await waitState(() => window.__starbond.game.getState().checkin.totalDays === 1, undefined, 5000);
    await settleFrames();
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        totalDays: s.checkin.totalDays,
        claimed: s.checkin.claimed,
        lastDate: s.checkin.lastDate,
        gold: s.resources.gold,
        claimDisabled: document.querySelector('[data-testid="checkin-claim"]')?.disabled,
        day1Class: document.querySelector('[data-testid="checkin-day-1"]')?.className ?? '',
      };
    });
    expect(info.totalDays === 1 && info.claimed.length === 1 && info.claimed[0] === 1, `签到状态异常: ${JSON.stringify(info)}`);
    expect(info.gold === goldBefore + 3000, `签到金币奖励异常: ${goldBefore} -> ${info.gold}`);
    expect(info.claimDisabled === true, '领取后签到按钮应禁用');
    expect(info.day1Class.includes('claimed'), '第 1 天应显示已领取');
    await shot('16c-checkin-claimed.png');
    const dup = await state(() => window.__starbond.game.getState().claimCheckin());
    expect(dup === null, '同日重复签到应返回 null');
    await page.locator('[data-testid="checkin-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="checkin-modal"]', { state: 'detached' });
    expect((await page.locator('[data-testid="quick-checkin"] .quick-badge').count()) === 0, '签到后红点角标应消失');
  });

  await step('W3 星塔：第 1 层不耗体力通关并发奖，同周重复通关不再发奖', async () => {
    await page.click('[data-testid="quick-tower"]');
    await page.waitForSelector('[data-testid="tower-floor-1"]');
    await settleFrames();
    await shot('16d-tower.png');
    // 未解锁层点击提示
    await page.click('[data-testid="tower-floor-3"]');
    const lockToast = await waitToast('解锁');
    expect(lockToast.includes('解锁'), `未解锁层提示异常: ${lockToast}`);
    await page.click('[data-testid="tower-floor-1"]');
    await page.waitForSelector('[data-testid="tower-start"]');
    // 关闭自动托管后再进战斗：验证第 2 场起的自动托管提示与开关持久化
    await state(() => window.__starbond.game.getState().updateSettings({ autoBattle: false }));
    // 把体力设为 50，验证爬塔不扣体力
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      g.setState({ resources: { ...s.resources, stamina: 50 } });
    });
    const before = await state(() => {
      const s = window.__starbond.game.getState();
      return { gold: s.resources.gold, dust: s.resources.runeDust, stamina: s.resources.stamina };
    });
    await page.click('[data-testid="tower-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 8000 });
    await page.waitForSelector('[data-testid="battle-auto"]');
    await page.waitForSelector('[data-testid="battle-auto-tip"]', { timeout: 5000 });
    await shot('08a-auto-tip.png');
    const autoOn = await page.locator('[data-testid="battle-auto"]').evaluate((el) => el.classList.contains('on'));
    expect(!autoOn, '设置关闭自动托管后，新战斗应保持关闭');
    await page.click('[data-testid="battle-auto"]');
    await waitState(() => window.__starbond.game.getState().settings.autoBattle === true, undefined, 3000);
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await waitState(
      () => (document.querySelector('[data-testid="result-title"]')?.textContent ?? '').includes('战斗胜利'),
      undefined,
      10000
    );
    await shot('16e-tower-result.png');
    const after = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        gold: s.resources.gold,
        dust: s.resources.runeDust,
        stamina: s.resources.stamina,
        bestFloor: s.tower.bestFloor,
        weekCleared: s.tower.weekCleared,
        clears: s.stats.towerClears['1'] ?? 0,
      };
    });
    expect(after.stamina >= before.stamina, `爬塔不应消耗体力: ${before.stamina} -> ${after.stamina}`);
    expect(after.bestFloor >= 1 && after.weekCleared >= 1 && after.clears >= 1, `爬塔进度异常: ${JSON.stringify(after)}`);
    expect(after.gold >= before.gold + 660, `爬塔金币奖励不足: ${before.gold} -> ${after.gold}`);
    expect(after.dust >= before.dust + 7, `爬塔粉尘奖励不足: ${before.dust} -> ${after.dust}`);
    await page.click('[data-testid="result-leave"]');
    await page.waitForSelector('[data-testid="tower-floor-1"]', { timeout: 5000 });
    expect(
      !((await page.locator('[data-testid="tower-floor-2"]').getAttribute('class')) ?? '').includes('locked'),
      '通关第 1 层后第 2 层应解锁'
    );
    // 同周重复通关第 1 层不再发奖（直接调用战斗结算动作，与战斗结束同一入口）
    const replay = await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const gold0 = s.resources.gold;
      const sum = g.getState().resolveBattleRewards({ mode: 'tower', id: '1', survivors: 4, teamIds: [s.monsters[0].id] });
      const s2 = g.getState();
      return { firstClear: sum.firstClear, gold: sum.gold, delta: s2.resources.gold - gold0, clears: s2.stats.towerClears['1'] ?? 0 };
    });
    expect(
      replay.firstClear === false && replay.gold === 0 && replay.delta === 0 && replay.clears >= 2,
      `同周重复通关不应再发奖: ${JSON.stringify(replay)}`
    );
  });

  await step('W3 周常计分关：限时 40 次行动按伤害计分、行动条显示冷却数字', async () => {
    // 注入：解锁塔顶（bestFloor=30）并强化队伍，保证撑满限时行动并触发冷却标记
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const team = s.team;
      g.setState({
        tower: { ...s.tower, bestFloor: 30, weekCleared: Math.max(s.tower.weekCleared, 30) },
        monsters: s.monsters.map((m) => (team.includes(m.id) ? { ...m, star: Math.max(m.star, 6), level: 30, exp: 0 } : m)),
      });
    });
    await page.waitForSelector('[data-testid="weekly-entry"]');
    await page.waitForSelector('[data-testid="weekly-start"]');
    await settleFrames();
    await shot('16f-weekly.png');
    await page.click('[data-testid="weekly-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 8000 });
    await page.waitForSelector('[data-testid="battle-auto"]');
    const autoOn = await page.locator('[data-testid="battle-auto"]').evaluate((el) => el.classList.contains('on'));
    expect(autoOn, '上一场开启自动托管后，新战斗应保留自动战斗状态');
    // 战斗中关闭再开启自动托管：两种切换都写回 settings
    await page.click('[data-testid="battle-auto"]');
    await waitState(() => window.__starbond.game.getState().settings.autoBattle === false, undefined, 3000);
    await page.click('[data-testid="battle-auto"]');
    await waitState(() => window.__starbond.game.getState().settings.autoBattle === true, undefined, 3000);
    // 行动条冷却数字：冷却中的单位显示剩余冷却回合数
    await page.waitForSelector('[data-testid^="battle-to-cd-"]', { timeout: 30000 });
    const cdInfo = await state(() => {
      const el = document.querySelector('[data-testid^="battle-to-cd-"]');
      return { text: el?.textContent?.trim() ?? '', id: el?.getAttribute('data-testid') ?? '' };
    });
    expect(/^[1-9]\d*$/.test(cdInfo.text), `行动条冷却数字异常: ${JSON.stringify(cdInfo)}`);
    await shot('16g-weekly-battle.png');
    // 调 3 倍速打完限时行动
    for (let i = 0; i < 2; i++) {
      if ((await page.locator('[data-testid="battle-speed"]').innerText()).includes('×3')) break;
      await page.click('[data-testid="battle-speed"]');
    }
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 150000 });
    await waitState(
      () => (document.querySelector('[data-testid="result-title"]')?.textContent ?? '').includes('计分结算'),
      undefined,
      10000
    );
    const res = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        title: document.querySelector('[data-testid="result-title"]')?.textContent ?? '',
        scoreText: document.querySelector('[data-testid="result-score"]')?.textContent ?? '',
        bestText: document.querySelector('[data-testid="result-best-score"]')?.textContent ?? '',
        hasWeekly: !!document.querySelector('[data-testid="result-weekly"]'),
        bestScore: s.weekly.bestScore,
        claimedTiers: s.weekly.claimedTiers,
      };
    });
    expect(res.hasWeekly, '周常结算应显示计分面板');
    expect(res.bestScore > 0, `周常最高分应大于 0: ${JSON.stringify(res)}`);
    // 首次挑战：本次得分即本周最高分（两处展示文本一致）
    expect(res.scoreText.trim().length > 0 && res.scoreText.trim() === res.bestText.trim(), `本次得分与最高分展示不一致: ${JSON.stringify(res)}`);
    await shot('16h-weekly-result.png');
    await page.click('[data-testid="result-leave"]');
    await page.waitForSelector('[data-testid="weekly-entry"]', { timeout: 5000 });
    await settleFrames();
    // 周常页面最高分同步更新（与结算面板展示文本一致）
    expect((await page.locator('[data-testid="weekly-best"]').innerText()).trim() === res.bestText.trim(), '周常页面最高分未同步');
  });

  await step('W3 符文：定向重铸扣费与次数、锁定保护、分解与批量分解', async () => {
    await page.click('[data-testid="nav-runes"]');
    await page.waitForSelector('[data-testid^="rune-card-"]');
    // 注入一枚带 2 条副属性的 4★ 符文，并补足金币与粉尘
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const rune = {
        id: 'r_e2e_reforge',
        setId: 'fatal',
        slot: 1,
        grade: 4,
        level: 6,
        main: { stat: 'atkPct', base: 0.1, value: 0.16 },
        subs: [
          { stat: 'hpPct', value: 5.1 },
          { stat: 'critRate', value: 4.2 },
        ],
        equippedBy: null,
        reforgeCount: 0,
        locked: false,
      };
      g.setState({
        runes: [...s.runes, rune],
        resources: { ...s.resources, gold: s.resources.gold + 100000, runeDust: s.resources.runeDust + 100 },
      });
    });
    await page.waitForSelector('[data-testid="rune-card-r_e2e_reforge"]');
    expect((await page.locator('[data-testid="rune-dust"]').count()) === 1, '符文页应显示粉尘数量');
    await shot('16i-runes-dust.png');
    await page.click('[data-testid="rune-card-r_e2e_reforge"]');
    await page.waitForSelector('[data-testid="rune-modal"]');
    await settleFrames();
    expect((await page.locator('[data-testid="rune-reforge-count"]').innerText()).trim() === '0', '初始重铸次数应为 0');
    expect(await page.locator('[data-testid="rune-reforge-btn"]').isDisabled(), '未选择副属性时重铸按钮应禁用');
    await page.click('[data-testid="rune-reforge-sub-0"]');
    await settleFrames();
    await shot('16j-reforge.png');
    const before = await state(() => {
      const s = window.__starbond.game.getState();
      const r = s.runes.find((x) => x.id === 'r_e2e_reforge');
      return { gold: s.resources.gold, dust: s.resources.runeDust, main: r.main, sub1: r.subs[1] };
    });
    await page.click('[data-testid="rune-reforge-btn"]');
    const tRef = await waitToast('重铸成功');
    expect(tRef.includes('重铸成功'), `重铸提示异常: ${tRef}`);
    await waitState(
      () => window.__starbond.game.getState().runes.find((x) => x.id === 'r_e2e_reforge')?.reforgeCount === 1,
      undefined,
      5000
    );
    const afterRef = await state(() => {
      const s = window.__starbond.game.getState();
      const r = s.runes.find((x) => x.id === 'r_e2e_reforge');
      return { gold: s.resources.gold, dust: s.resources.runeDust, count: r.reforgeCount, main: r.main, sub1: r.subs[1] };
    });
    expect(afterRef.gold === before.gold - 8000, `重铸金币扣费异常: ${before.gold} -> ${afterRef.gold}`);
    expect(afterRef.dust === before.dust - 40, `重铸粉尘扣费异常: ${before.dust} -> ${afterRef.dust}`);
    expect(JSON.stringify(afterRef.main) === JSON.stringify(before.main), '重铸不应改变主属性');
    expect(JSON.stringify(afterRef.sub1) === JSON.stringify(before.sub1), '重铸不应改变未选中的副属性');
    expect((await page.locator('[data-testid="rune-reforge-count"]').innerText()).trim() === '1', '重铸次数应显示 1');
    // 锁定后不可出售 / 分解
    await page.click('[data-testid="rune-lock-toggle"]');
    await waitState(
      () => window.__starbond.game.getState().runes.find((x) => x.id === 'r_e2e_reforge')?.locked === true,
      undefined,
      5000
    );
    expect(await page.locator('[data-testid="rune-sell"]').isDisabled(), '锁定后出售按钮应禁用');
    expect(await page.locator('[data-testid="rune-dismantle"]').isDisabled(), '锁定后分解按钮应禁用');
    await shot('16k-rune-locked.png');
    // 解锁后分解
    await page.click('[data-testid="rune-lock-toggle"]');
    await waitState(
      () => window.__starbond.game.getState().runes.find((x) => x.id === 'r_e2e_reforge')?.locked === false,
      undefined,
      5000
    );
    await page.click('[data-testid="rune-dismantle"]');
    await page.waitForSelector('[data-testid="confirm-dialog"]');
    await page.click('[data-testid="confirm-ok"]');
    const tDis = await waitToast('分解成功');
    expect(tDis.includes('符文粉尘 +12'), `分解提示异常: ${tDis}`);
    await waitState(() => !window.__starbond.game.getState().runes.some((x) => x.id === 'r_e2e_reforge'), undefined, 5000);
    await page.waitForSelector('[data-testid="rune-modal"]', { state: 'detached' });

    // 批量分解 1~3★：注入 2 枚低星 + 1 枚锁定低星，验证跳过锁定
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const mk = (id, grade, locked) => ({
        id,
        setId: 'fatal',
        slot: 2,
        grade,
        level: 0,
        main: { stat: 'atkFlat', base: 20, value: 20 },
        subs: [],
        equippedBy: null,
        reforgeCount: 0,
        locked,
      });
      g.setState({ runes: [...s.runes, mk('r_e2e_low1', 1, false), mk('r_e2e_low2', 2, false), mk('r_e2e_low3', 2, true)] });
    });
    await waitState(
      () => {
        const btn = document.querySelector('[data-testid="rune-dismantle-low"]');
        return btn instanceof HTMLButtonElement && !btn.disabled;
      },
      undefined,
      5000
    );
    const lowBefore = await state(() => {
      const s = window.__starbond.game.getState();
      const junk = s.runes.filter((r) => !r.equippedBy && !r.locked && r.grade <= 3);
      const dustMap = { 1: 1, 2: 2, 3: 5, 4: 12, 5: 30, 6: 70 };
      return {
        count: junk.length,
        dust: junk.reduce((a, r) => a + dustMap[r.grade], 0),
        total: s.runes.length,
        dust0: s.resources.runeDust,
      };
    });
    expect(lowBefore.count >= 2, '应有可批量分解的低星符文');
    await page.click('[data-testid="rune-dismantle-low"]');
    await page.waitForSelector('[data-testid="confirm-dialog"]');
    await page.click('[data-testid="confirm-ok"]');
    const tLow = await waitToast('已分解');
    expect(tLow.includes(`已分解 ${lowBefore.count} 枚`), `批量分解提示异常: ${tLow}（期望 ${lowBefore.count} 枚）`);
    const lowAfter = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        dust: s.resources.runeDust,
        total: s.runes.length,
        lockedLow: s.runes.some((r) => r.id === 'r_e2e_low3'),
        leftover: s.runes.filter((r) => !r.equippedBy && !r.locked && r.grade <= 3).length,
      };
    });
    expect(lowAfter.dust === lowBefore.dust0 + lowBefore.dust, `批量分解粉尘异常: ${lowBefore.dust0}+${lowBefore.dust} -> ${lowAfter.dust}`);
    expect(lowAfter.total === lowBefore.total - lowBefore.count, '批量分解后符文数量异常');
    expect(lowAfter.lockedLow, '锁定的低星符文不应被批量分解');
    expect(lowAfter.leftover === 0, '不应残留可批量分解的低星符文');
    await shot('16l-runes-after-dismantle.png');
  });

  await step('P1 资源本：每日 5 次、每次 5 体力、只产金币灵露，用满后自动禁用', async () => {
    await page.click('[data-testid="nav-adventure"]');
    await page.waitForSelector('[data-testid="adv-tab-resource"]');
    await page.click('[data-testid="adv-tab-resource"]');
    await page.waitForSelector('[data-testid="resource-sweep"]');
    await settleFrames();
    // 体力设为 50 便于断言扣费；记录扫荡前状态
    const before = await state(() => {
      const g = window.__starbond.game;
      g.setState({ resources: { ...g.getState().resources, stamina: 50 } });
      const s = g.getState();
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        gold: s.resources.gold,
        dust: s.resources.runeDust,
        runes: s.runes.length,
        monsters: s.monsters.length,
        wins: s.stats.battlesWon,
        runsToday: s.daily.date === today ? s.daily.counters.resourceRuns : 0,
      };
    });
    expect(before.runsToday === 0, `资源本初始今日次数应为 0，实际 ${before.runsToday}`);
    const sweepText = await page.locator('[data-testid="resource-sweep"]').innerText();
    expect(sweepText.includes('剩余 5 次'), `资源本按钮应显示剩余 5 次: ${sweepText}`);
    await shot('16m-resource.png');
    await page.click('[data-testid="resource-sweep"]');
    await page.waitForSelector('[data-testid="sweep-dialog"]');
    // 资源本每日 5 次：提供 ×1 / ×2 / ×3 / ×5，不提供 ×10
    expect((await page.locator('[data-testid="sweep-runs-5"]').count()) === 1, '资源本应提供 ×5');
    expect((await page.locator('[data-testid="sweep-runs-10"]').count()) === 0, '资源本不应提供 ×10');
    await page.click('[data-testid="sweep-runs-5"]');
    await page.click('[data-testid="sweep-confirm"]');
    await page.waitForSelector('[data-testid="sweep-modal"]', { timeout: 30000 });
    const modalText = await page.locator('[data-testid="sweep-modal"]').innerText();
    expect(modalText.includes('资源本'), `扫荡结算标题应含资源本: ${modalText.slice(0, 40)}`);
    expect(modalText.includes('挑战次数'), '扫荡结算应显示挑战次数');
    const after = await state(() => {
      const s = window.__starbond.game.getState();
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        stamina: s.resources.stamina,
        gold: s.resources.gold,
        dust: s.resources.runeDust,
        runes: s.runes.length,
        monsters: s.monsters.length,
        wins: s.stats.battlesWon,
        runsToday: s.daily.date === today ? s.daily.counters.resourceRuns : 0,
      };
    });
    expect(after.runsToday === 5, `资源本扫荡 5 次后今日次数应为 5，实际 ${after.runsToday}`);
    // 扫荡期间升级不发升级体力：体力严格等于 50 - 5×5 = 25
    expect(after.stamina === 25, `资源本扫荡后体力应严格为 25，实际 ${after.stamina}`);
    const goldGain = after.gold - before.gold;
    expect(goldGain >= 5 * 1100 && goldGain <= 5 * 1400, `资源本金币收益异常: ${goldGain}`);
    expect(after.dust === before.dust, '资源本不应产出符文粉尘');
    expect(after.runes === before.runes, '资源本不应产出符文');
    expect(after.monsters === before.monsters, '资源本不应产出灵兽');
    expect(after.wins === before.wins + 5, `资源本应计入 5 次胜利: ${before.wins} -> ${after.wins}`);
    await page.click('[data-testid="sweep-ok"]');
    await page.waitForSelector('[data-testid="sweep-modal"]', { state: 'detached' });
    // 用满 3 次后按钮禁用，直接调用也返回 limit 且不扣体力
    expect(await page.locator('[data-testid="resource-sweep"]').isDisabled(), '资源本次数用完后按钮应禁用');
    const limitRes = await state(() => {
      const g = window.__starbond.game.getState();
      const r = g.sweepResource(1);
      return { wins: r.wins, attempts: r.attempts, reason: r.reason, gold: window.__starbond.game.getState().resources.gold };
    });
    expect(limitRes.wins === 0 && limitRes.attempts === 0 && limitRes.reason === 'limit', `超上限应返回 limit: ${JSON.stringify(limitRes)}`);
    expect(limitRes.gold === after.gold, '超上限不应再发奖');
  });

  await step('P1 契约本：每日 3 次、每次 8 体力、产出契约石', async () => {
    await page.click('[data-testid="nav-adventure"]');
    await page.waitForSelector('[data-testid="adv-tab-resource"]');
    await page.click('[data-testid="adv-tab-resource"]');
    await page.waitForSelector('[data-testid="stone-sweep"]');
    await settleFrames();
    await shot('16n-stone-stage.png');
    const before = await state(() => {
      const g = window.__starbond.game;
      g.setState({ resources: { ...g.getState().resources, stamina: 40 } });
      const s = g.getState();
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        stones: s.resources.contractStones,
        runes: s.runes.length,
        monsters: s.monsters.length,
        stoneRuns: s.daily.date === today ? s.daily.counters.stoneRuns : 0,
        resourceRuns: s.daily.date === today ? s.daily.counters.resourceRuns : 0,
      };
    });
    expect(before.stoneRuns === 0, `契约本初始今日次数应为 0，实际 ${before.stoneRuns}`);
    const btnText = await page.locator('[data-testid="stone-sweep"]').innerText();
    expect(btnText.includes('剩余 3 次'), `契约本按钮应显示剩余 3 次: ${btnText}`);
    await page.click('[data-testid="stone-sweep"]');
    await page.waitForSelector('[data-testid="sweep-dialog"]');
    expect((await page.locator('[data-testid="sweep-runs-3"]').count()) === 1, '契约本应提供 ×3');
    expect((await page.locator('[data-testid="sweep-runs-5"]').count()) === 0, '契约本不应提供 ×5');
    await page.click('[data-testid="sweep-runs-3"]');
    await page.click('[data-testid="sweep-confirm"]');
    await page.waitForSelector('[data-testid="sweep-modal"]', { timeout: 30000 });
    const modalText = await page.locator('[data-testid="sweep-modal"]').innerText();
    expect(modalText.includes('契约本'), `扫荡结算标题应含契约本: ${modalText.slice(0, 40)}`);
    expect(modalText.includes('契约石'), '扫荡结算应显示契约石奖励');
    const after = await state(() => {
      const s = window.__starbond.game.getState();
      const d = new Date();
      const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return {
        stamina: s.resources.stamina,
        stones: s.resources.contractStones,
        runes: s.runes.length,
        monsters: s.monsters.length,
        stoneRuns: s.daily.date === today ? s.daily.counters.stoneRuns : 0,
        resourceRuns: s.daily.date === today ? s.daily.counters.resourceRuns : 0,
      };
    });
    expect(after.stoneRuns === 3, `契约本扫荡 3 次后今日次数应为 3，实际 ${after.stoneRuns}`);
    expect(after.stamina === 40 - 3 * 8, `契约本扫荡后体力应为 16，实际 ${after.stamina}`);
    const gain = after.stones - before.stones;
    expect(gain >= 3 && gain <= 6, `契约本契约石收益异常: ${gain}`);
    expect(after.runes === before.runes && after.monsters === before.monsters, '契约本不应产出符文或灵兽');
    expect(after.resourceRuns === before.resourceRuns, '契约本次数不应计入资源本计数');
    await page.click('[data-testid="sweep-ok"]');
    await page.waitForSelector('[data-testid="sweep-modal"]', { state: 'detached' });
    expect(await page.locator('[data-testid="stone-sweep"]').isDisabled(), '契约本次数用完后按钮应禁用');
  });

  await step('任务：一键领取奖励', async () => {
    await page.click('button[title="任务"]');
    await page.waitForSelector('[data-testid="missions-modal"]');
    await settleFrames();
    const claimAll = page.locator('[data-testid="claim-all-missions"]');
    const taskHasClaimable = (await page.locator('[data-testid="missions-tab-tasks"] .missions-tab-badge').count()) > 0;
    if (taskHasClaimable) {
      const firstTask = await page.locator('[data-testid="missions-modal"] .mission-item').first().innerText();
      expect(firstTask.includes('可领取'), `可领取任务应排最前: ${firstTask}`);
    }
    const goldBefore = await state(() => window.__starbond.game.getState().resources.gold);
    if (!(await claimAll.isDisabled())) {
      await claimAll.click();
      const t = await waitToast('领取');
      expect(t.includes('领取'), `领取提示异常: ${t}`);
      const goldAfter = await state(() => window.__starbond.game.getState().resources.gold);
      expect(goldAfter >= goldBefore, '领取奖励后金币不应减少');
    }
    await waitState(() => window.__starbond.game.getState().missionsClaimed.length >= 1, undefined, 5000);
    const claimed = await state(() => window.__starbond.game.getState().missionsClaimed.length);
    expect(claimed >= 1, '至少应领取 1 个任务奖励');
    await shot('17-missions.png');

    // 每日任务页签
    await page.click('[data-testid="missions-tab-daily"]');
    await settleFrames();
    await shot('17b-missions-daily.png');
    const dailyClaimAll = page.locator('[data-testid="claim-all-missions"]');
    const dailyHasClaimable = (await page.locator('[data-testid="missions-tab-daily"] .missions-tab-badge').count()) > 0;
    if (dailyHasClaimable) {
      const firstDaily = await page.locator('[data-testid="missions-modal"] .mission-item').first().innerText();
      expect(firstDaily.includes('可领取'), `可领取每日任务应排最前: ${firstDaily}`);
    }
    if (!(await dailyClaimAll.isDisabled())) {
      await dailyClaimAll.click();
      const td = await waitToast('领取');
      expect(td.includes('领取'), `每日任务领取提示异常: ${td}`);
    }
    await waitState(() => window.__starbond.game.getState().daily.claimed.length >= 1, undefined, 5000);
    const dailyClaimed = await state(() => window.__starbond.game.getState().daily.claimed.length);
    expect(dailyClaimed >= 1, '至少应领取 1 个每日任务奖励');

    // 成就页签
    await page.click('[data-testid="missions-tab-achievements"]');
    await settleFrames();
    const achItems = await page.locator('[data-testid="missions-modal"] .mission-item').count();
    expect(achItems >= 10, `成就列表数量异常: ${achItems}`);
    const achHasClaimable = (await page.locator('[data-testid="missions-tab-achievements"] .missions-tab-badge').count()) > 0;
    if (achHasClaimable) {
      const firstAch = await page.locator('[data-testid="missions-modal"] .mission-item').first().innerText();
      expect(firstAch.includes('可领取'), `可领取成就应排最前: ${firstAch}`);
    }
    await shot('17c-missions-achievements.png');
    await page.locator('[data-testid="missions-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="missions-modal"]', { state: 'detached' });
  });

  await step('商店：购买体力包', async () => {
    await page.click('button[title="商店"]');
    await page.waitForSelector('[data-testid="shop-modal"]');
    const gemsBefore = await state(() => window.__starbond.game.getState().resources.gems);
    const staminaBefore = await state(() => window.__starbond.game.getState().resources.stamina);
    await page.click('[data-testid="buy-stamina"]');
    await waitState(() => window.__starbond.game.getState().daily.staminaBought === 1, undefined, 5000);
    const after = await state(() => {
      const s = window.__starbond.game.getState();
      return { gems: s.resources.gems, stamina: s.resources.stamina, bought: s.daily.staminaBought };
    });
    expect(after.gems === gemsBefore - 50, `钻石扣除异常: ${gemsBefore} -> ${after.gems}`);
    expect(after.stamina >= staminaBefore, '体力不应减少');
    expect(after.bought === 1, `今日购买计数异常: ${after.bought}`);
    await shot('18-shop.png');
    await page.locator('[data-testid="shop-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="shop-modal"]', { state: 'detached' });
  });

  await step('图鉴与设置：里程碑领取、开关与速度切换', async () => {
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="nav-home"]');
    // 保证至少发现 5 种灵兽以验证收集里程碑
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const extra = ['huomiao', 'shuidi', 'fengrong', 'guangying', 'anmeiqiu', 'rongyan'];
      g.setState({ discovered: Array.from(new Set([...s.discovered, ...extra])) });
    });
    // 2026-12-28 星契羁绊：已发现 ≥10 种 → 图鉴加成 金币/灵兽经验 +2%、符文粉尘 +1%
    const discoveredNow = await state(() => window.__starbond.game.getState().discovered.length);
    const quickBondTxt = await page.locator('[data-testid="quick-collection-bonus"]').innerText();
    const expectPct = Math.min(5, Math.floor(discoveredNow / 5)) + (discoveredNow >= 29 ? 1 : 0);
    expect(quickBondTxt.includes(`金币+${expectPct}%`), `主页图鉴快捷入口应显示羁绊加成: ${quickBondTxt}`);
    await page.locator('.quick-btn', { hasText: '星契图鉴' }).click();
    await page.waitForSelector('[data-testid="collection-modal"]');
    await settleFrames();
    const bondTxt = await page.locator('[data-testid="collection-bond"]').innerText();
    expect(bondTxt.includes(`金币 +${expectPct}%`) && bondTxt.includes(`灵兽经验 +${expectPct}%`), `图鉴弹窗羁绊加成异常: ${bondTxt}`);
    expect(bondTxt.includes('不影响战斗数值'), `图鉴弹窗应说明羁绊不影响战斗数值: ${bondTxt}`);
    const claimBtn = page.locator('[data-testid="collection-claim-c_5"]');
    if ((await claimBtn.count()) > 0) {
      await claimBtn.click();
      const tc = await waitToast('领取');
      expect(tc.includes('领取'), `图鉴里程碑领取提示异常: ${tc}`);
    }
    await waitState(() => window.__starbond.game.getState().collectionClaimed.includes('c_5'), undefined, 5000);
    const milestoneClaimed = await state(() => window.__starbond.game.getState().collectionClaimed.includes('c_5'));
    expect(milestoneClaimed, '图鉴里程碑 c_5 应已领取');
    await shot('19-collection.png');
    await page.locator('[data-testid="collection-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="collection-modal"]', { state: 'detached' });

    await page.click('button[title="设置"]');
    await page.waitForSelector('[data-testid="settings-modal"]');
    const settingsText = await page.locator('[data-testid="settings-modal"]').innerText();
    expect(settingsText.includes('/29'), '设置页图鉴总数应为动态 /29');
    expect(settingsText.includes('内容 v'), '设置页应显示版本与内容版本号');
    // 2026-12-28 轻后端 MVP：设置页出现云存档与排行榜区块（e2e 不点连接，避免无后端时产生网络错误）
    await page.waitForSelector('[data-testid="cloud-section"]', { timeout: 3000 });
    expect((await page.locator('[data-testid="cloud-upload"]').count()) === 1, '设置页应有云存档上传按钮');
    expect((await page.locator('[data-testid="lb-tab-tower"]').count()) === 1, '设置页应有星塔榜入口');
    // W4 余量项：生涯统计（只读汇总现有 GameStats）
    await page.click('[data-testid="career-toggle"]');
    await page.waitForSelector('[data-testid="career-panel"]');
    const careerExp = await state(() => {
      const s = window.__starbond.game.getState();
      const sumRec = (r) => Object.values(r ?? {}).reduce((a, b) => a + b, 0);
      return {
        battles: s.stats.battlesWon,
        stages: sumRec(s.stats.stageClears),
        stagesCleared: s.clearedStages.length,
        dungeons: sumRec(s.stats.dungeonClears),
        bestFloor: s.tower.bestFloor,
        weekly: s.weekly.bestScore,
        checkin: s.checkin.totalDays,
        maxStar: s.stats.maxStar,
      };
    });
    const careerText = async (id) => (await page.locator(`[data-testid="${id}"]`).innerText()).trim();
    expect((await careerText('career-battles')) === String(careerExp.battles), '生涯统计战斗胜利不一致');
    const careerStages = await careerText('career-stages');
    expect(careerStages.includes(`${careerExp.stages} 次`) && careerStages.includes(`${careerExp.stagesCleared}/24 关`), `生涯统计故事通关不一致: ${careerStages}`);
    const careerDungeons = await careerText('career-dungeons');
    expect(careerDungeons.includes(`${careerExp.dungeons} 次`), `生涯统计秘境通关不一致: ${careerDungeons}`);
    const careerTower = await careerText('career-tower');
    expect(careerTower.includes(`最高 ${careerExp.bestFloor} 层`), `生涯统计星塔不一致: ${careerTower}`);
    expect((await careerText('career-weekly')) === String(careerExp.weekly), '生涯统计周常最高分不一致');
    expect((await careerText('career-checkin')) === `${careerExp.checkin}/7 天`, '生涯统计签到天数不一致');
    expect((await careerText('career-maxstar')) === `${careerExp.maxStar}★`, '生涯统计最高星级不一致');
    await settleFrames();
    await shot('20b-career.png');
    await page.click('[data-testid="career-toggle"]');
    await page.waitForSelector('[data-testid="career-panel"]', { state: 'detached' });
    await page.click('[data-testid="toggle-sfx"]');
    expect((await state(() => window.__starbond.game.getState().settings.sfx)) === false, '音效开关未生效');
    await page.click('[data-testid="toggle-sfx"]');
    await page.click('[data-testid="speed-3"]');
    expect((await state(() => window.__starbond.game.getState().settings.speed)) === 3, '速度设置未生效');
    await page.click('[data-testid="speed-2"]');
    // 省电模式：写入设置并同步 html.power-save 类（关闭后移除）
    await page.click('[data-testid="toggle-power-save"]');
    expect((await state(() => window.__starbond.game.getState().settings.powerSave)) === true, '省电模式开关未生效');
    expect((await state(() => document.documentElement.classList.contains('power-save'))) === true, '省电模式应挂到 html.power-save');
    await settleFrames();
    await shot('20c-powersave.png');
    await page.click('[data-testid="toggle-power-save"]');
    expect((await state(() => window.__starbond.game.getState().settings.powerSave)) === false, '省电模式关闭未生效');
    expect((await state(() => document.documentElement.classList.contains('power-save'))) === false, '关闭省电模式后应移除 html.power-save');
    await shot('20-settings.png');
    await page.locator('[data-testid="settings-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="settings-modal"]', { state: 'detached' });
  });

  await step('编队：打开编队弹窗并切换上阵', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.click('[data-testid="open-team-modal"]');
    await page.waitForSelector('[data-testid="team-modal"]');
    await settleFrames();
    await shot('21-team.png');
    const firstRow = page.locator('[data-testid^="team-toggle-"]').first();
    const rowId = (await firstRow.getAttribute('data-testid')).replace('team-toggle-', '');
    const before = await state(() => window.__starbond.game.getState().team.length);
    await firstRow.click();
    await waitState((n) => window.__starbond.game.getState().team.length === n - 1, before, 5000);
    const after = await state(() => window.__starbond.game.getState().team.length);
    expect(after === before - 1, `下阵后人数异常: ${before} -> ${after}`);
    await page.locator(`[data-testid="team-toggle-${rowId}"]`).click();
    await waitState((n) => window.__starbond.game.getState().team.length === n, before, 5000);
    const after2 = await state(() => window.__starbond.game.getState().team.length);
    expect(after2 === before, `重新上阵后人数异常: ${after2}`);
    // 2026-12-28 队伍方案（预设编队）：保存当前 → 下阵一只 → 应用恢复顺序 → 改名 → 删除
    const teamBeforePreset = await state(() => [...window.__starbond.game.getState().team]);
    await page.fill('[data-testid="team-preset-name"]', '推图队');
    await page.click('[data-testid="team-preset-save"]');
    await waitState(() => window.__starbond.game.getState().teamPresets.length === 1, undefined, 3000);
    const presetId = await state(() => window.__starbond.game.getState().teamPresets[0].id);
    expect((await state(() => window.__starbond.game.getState().teamPresets[0].name)) === '推图队', '方案名称未保存');
    await page.locator(`[data-testid="team-toggle-${rowId}"]`).click();
    await waitState((n) => window.__starbond.game.getState().team.length === n - 1, before, 5000);
    await page.click(`[data-testid="team-preset-apply-${presetId}"]`);
    await waitState(
      (ids) => JSON.stringify(window.__starbond.game.getState().team) === JSON.stringify(ids),
      teamBeforePreset,
      3000
    );
    await page.click(`[data-testid="team-preset-rename-${presetId}"]`);
    await page.fill('[data-testid="team-preset-rename-input"]', '星塔队');
    await page.click('[data-testid="team-preset-rename-ok"]');
    await waitState(() => window.__starbond.game.getState().teamPresets[0].name === '星塔队', undefined, 3000);
    await settleFrames();
    await shot('21b-team-presets.png');
    await page.click(`[data-testid="team-preset-delete-${presetId}"]`);
    await waitState(() => window.__starbond.game.getState().teamPresets.length === 0, undefined, 3000);
    await page.locator('[data-testid="team-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="team-modal"]', { state: 'detached' });
  });

  await step('设置：导出诊断 / 导出存档 / 导入存档', async () => {
    await page.click('button[title="设置"]');
    await page.waitForSelector('[data-testid="settings-modal"]');

    // 导出诊断：格式正确、含埋点事件、不含昵称
    const [diagDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.click('[data-testid="diag-export"]'),
    ]);
    expect(diagDl.suggestedFilename().startsWith('starbond-diagnostics-'), `诊断文件名异常: ${diagDl.suggestedFilename()}`);
    const diag = JSON.parse(fs.readFileSync(await diagDl.path(), 'utf8'));
    expect(diag.format === 'starbond-diagnostics', `诊断导出格式异常: ${diag.format}`);
    expect(Array.isArray(diag.events) && diag.events.length > 0, '诊断应包含埋点事件');
    expect(JSON.stringify(diag).includes('测试员') === false, '诊断数据不应包含玩家昵称');
    await waitToast('诊断数据已导出');

    // 导出存档
    const [saveDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.click('[data-testid="save-export"]'),
    ]);
    expect(saveDl.suggestedFilename().startsWith('starbond-save-'), `存档文件名异常: ${saveDl.suggestedFilename()}`);
    const saveText = fs.readFileSync(await saveDl.path(), 'utf8');
    const saveObj = JSON.parse(saveText);
    expect(saveObj.format === 'starbond-save' && saveObj.version >= 1, `存档导出格式异常: ${saveObj.format} v${saveObj.version}`);
    expect(saveObj.state.player.name === '测试员', '导出存档应包含玩家名');
    const savedGold = saveObj.state.resources.gold;
    await waitToast('存档已导出');

    // 改动当前进度后导入刚才的存档，验证覆盖还原
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      g.setState({ resources: { ...s.resources, gold: s.resources.gold + 999999 }, player: { ...s.player, name: '被覆盖' } });
    });
    await page.setInputFiles('[data-testid="save-import-file"]', {
      name: 'save.json',
      mimeType: 'application/json',
      buffer: Buffer.from(saveText, 'utf8'),
    });
    await page.waitForSelector('[data-testid="confirm-dialog"]', { timeout: 5000 });
    await page.click('[data-testid="confirm-ok"]');
    await waitToast('存档已导入');
    const restored = await state(() => {
      const s = window.__starbond.game.getState();
      return { name: s.player.name, gold: s.resources.gold };
    });
    expect(restored.name === '测试员' && restored.gold === savedGold, `导入未还原存档: ${JSON.stringify(restored)}（期望金币 ${savedGold}）`);

    // 更高版本存档应被拒绝且不破坏现有进度
    await page.setInputFiles('[data-testid="save-import-file"]', {
      name: 'future.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ format: 'starbond-save', version: 999, state: { onboarded: true } }), 'utf8'),
    });
    await page.waitForSelector('[data-testid="confirm-dialog"]', { timeout: 5000 });
    await page.click('[data-testid="confirm-ok"]');
    await waitToast('无法导入');
    const still = await state(() => window.__starbond.game.getState().player.name);
    expect(still === '测试员', `导入失败不应破坏存档: ${still}`);

    await page.locator('[data-testid="settings-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="settings-modal"]', { state: 'detached' });
  });

  await step('刷新页面：本地存档保留进度', async () => {
    // W4-1 去 flaky：1-1 战斗与扫荡的狗粮掉落带随机性，不能写死 ≥15；改为比较刷新前后存档快照
    const before = await state(() => {
      const s = window.__starbond.game.getState();
      return { monsters: s.monsters.length, gold: s.resources.gold, cleared11: s.clearedStages.includes('1-1') };
    });
    expect(before.monsters >= 14, `初始 4 只 + 首十连 10 只，刷新前灵兽数量至少应为 14，实际 ${before.monsters}`);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('[data-testid="app"]');
    await waitState(() => window.__starbond?.game.getState().onboarded === true, undefined, 5000);
    expect((await page.locator('[data-testid="onboarding"]').count()) === 0, '刷新后不应再次出现引导页');
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        name: s.player.name,
        cleared: s.clearedStages.includes('1-1'),
        onboarded: s.onboarded,
        monsters: s.monsters.length,
        gold: s.resources.gold,
      };
    });
    expect(info.onboarded && info.name === '测试员', `存档未保留: ${JSON.stringify(info)}`);
    expect(info.cleared === before.cleared11 && info.cleared, '通关记录未保留');
    expect(info.monsters === before.monsters, `刷新后灵兽数量异常: ${before.monsters} -> ${info.monsters}`);
    expect(info.gold === before.gold, `刷新后金币异常: ${before.gold} -> ${info.gold}`);
  });

  await step('窄屏 360×640：无横向溢出且底栏可见', async () => {
    await page.setViewportSize({ width: 360, height: 640 });
    await waitState(() => document.documentElement.scrollWidth - window.innerWidth <= 1, undefined, 5000);
    const overflow = await state(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `存在横向溢出 ${overflow}px`);
    const navBox = await page.locator('.bottom-nav').boundingBox();
    expect(!!navBox && navBox.y + navBox.height <= 641, '底栏超出视口');
    await shot('22-narrow-360.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await settleFrames();
  });

  await step('埋点：漏斗事件顺序、统一字段与无错误日志', async () => {
    const diag = await state(() => ({
      events: JSON.parse(localStorage.getItem('starbond-telemetry-v1') || '[]'),
      errs: JSON.parse(localStorage.getItem('starbond-errlog') || '[]'),
    }));
    const names = diag.events.map((e) => e.e);
    const required = [
      'session_start',
      'onboarding_step',
      'onboard',
      'tutorial_done',
      'battle_start',
      'battle_control_toggle',
      'battle_win',
      'summon_first',
      'starup_first',
      'rune_equip_first',
    ];
    for (const r of required) expect(names.includes(r), `缺少埋点事件 ${r}（现有：${names.join(',')}）`);
    let prev = -1;
    for (const r of required) {
      const idx = names.indexOf(r);
      expect(idx > prev, `埋点顺序异常：${r} 出现在 #${idx}，应晚于 #${prev}（${names.join(',')}）`);
      prev = idx;
    }
    const sid = diag.events[0].sessionId;
    expect(!!sid, '事件缺少 sessionId');
    for (const e of diag.events) {
      const ok =
        typeof e.ts === 'number' &&
        typeof e.saveVersion === 'number' &&
        typeof e.contentVersion === 'string' &&
        typeof e.buildHash === 'string';
      expect(ok, `事件缺少统一字段: ${JSON.stringify(e)}`);
      expect(e.sessionId === sid, '同一会话的 sessionId 应一致');
      expect(!JSON.stringify(e).includes('测试员'), '埋点不应记录玩家昵称');
    }
    const starup = diag.events.find((e) => e.e === 'starup_first');
    expect(typeof starup.props?.elapsedMs === 'number', `starup_first 缺少 elapsedMs: ${JSON.stringify(starup)}`);
    const win = diag.events.find((e) => e.e === 'battle_win');
    expect(win.props && win.props.mode === 'story', `battle_win 缺少 props: ${JSON.stringify(win)}`);
    const summon = diag.events.find((e) => e.e === 'summon_first');
    expect(summon.props?.count === 10 && typeof summon.props?.bestRarity === 'number', `summon_first 缺少 props: ${JSON.stringify(summon)}`);
    const equip = diag.events.find((e) => e.e === 'rune_equip_first');
    expect(typeof equip.props?.slot === 'number' && typeof equip.props?.grade === 'number', `rune_equip_first 缺少 props: ${JSON.stringify(equip)}`);
    expect(names.includes('dungeon_1'), '缺少秘境首通埋点 dungeon_1');
    expect(diag.errs.length === 0, `错误日志应为空，实际 ${diag.errs.length} 条: ${JSON.stringify(diag.errs[0])}`);
  });

  await step('重置存档：回到引导页', async () => {
    await page.click('button[title="设置"]');
    await page.waitForSelector('[data-testid="settings-modal"]');
    await page.click('[data-testid="reset-save"]');
    await page.waitForSelector('[data-testid="confirm-dialog"]');
    await page.click('[data-testid="confirm-ok"]');
    await page.waitForSelector('[data-testid="onboarding"]', { timeout: 6000 });
    const fresh = await state(() => {
      const s = window.__starbond.game.getState();
      return { onboarded: s.onboarded, monsters: s.monsters.length, cleared: s.clearedStages.length, name: s.player.name };
    });
    expect(!fresh.onboarded && fresh.monsters === 4 && fresh.cleared === 0, `重置不彻底: ${JSON.stringify(fresh)}`);
  });

  await step('运行期无 JS 报错', async () => {
    expect(runtimeErrors.length === 0, runtimeErrors.slice(0, 5).join(' | '));
  });
} catch (e) {
  results.push({ name: 'FATAL', ok: false, error: e.message });
  log(`\n[FATAL] ${e.message}`);
} finally {
  await browser.close().catch(() => {});
  stopServer();
}

const failed = results.filter((r) => !r.ok);
log(`\n== 结果：${results.length - failed.length}/${results.length} 通过 ==`);
if (failed.length > 0) {
  for (const f of failed) log(`  - ${f.name}: ${f.error}`);
  process.exit(1);
}
log('全部 E2E 用例通过 ✅');
process.exit(0);
