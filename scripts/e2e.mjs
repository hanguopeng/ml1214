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
    await shot('02-home.png');
  });

  await step('新手引导卡：0/6 进度、去完成跳转与窄屏适配', async () => {
    await page.waitForSelector('[data-testid="tutorial-card"]', { timeout: 5000 });
    const prog = (await page.locator('[data-testid="tutorial-progress"]').innerText()).trim();
    expect(prog === '0/6', `引导初始进度应为 0/6，实际 ${prog}`);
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
    await shot('03-adventure.png');
    const staminaBefore = await state(() => window.__starbond.game.getState().resources.stamina);
    await page.click('[data-testid="stage-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 8000 });
    const staminaAfter = await state(() => window.__starbond.game.getState().resources.stamina);
    expect(staminaAfter === staminaBefore - 4, `体力应扣 4：${staminaBefore} -> ${staminaAfter}`);
    await page.waitForSelector('.battle-side.enemy .unit', { timeout: 8000 });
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
    await shot('04-battle-input.png');
    const skillCount = await page.locator('.skill-btn').count();
    expect(skillCount >= 2, `技能按钮数量异常: ${skillCount}`);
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
  });

  await step('战斗：切换自动托管并完成结算', async () => {
    await page.click('[data-testid="battle-auto"]');
    // W2：策略按钮展开选择面板并切换策略
    await page.waitForSelector('[data-testid="battle-strategy"]', { timeout: 5000 });
    await page.click('[data-testid="battle-strategy"]');
    await page.waitForSelector('[data-testid="strategy-menu"]', { timeout: 5000 });
    expect((await page.locator('[data-testid^="strategy-opt-"]').count()) === 4, '策略菜单应有 4 项');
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
    // W2：第 2 场起提示可开自动托管（仅提示一次）
    await page.waitForSelector('[data-testid="battle-auto-tip"]', { timeout: 5000 });
    await shot('08a-auto-tip.png');
    const autoOn = await page.locator('[data-testid="battle-auto"]').evaluate((el) => el.classList.contains('on'));
    if (!autoOn) await page.click('[data-testid="battle-auto"]');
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

  await step('新内容：第 4 章解锁与秘境 11~15 层', async () => {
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

  await step('新手引导：完成 4 步后进度推进到 4/6', async () => {
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="tutorial-card"]', { timeout: 5000 });
    const prog = (await page.locator('[data-testid="tutorial-progress"]').innerText()).trim();
    expect(prog === '4/6', `完成召唤/1-1/1-4/秘境1层后引导进度应为 4/6，实际 ${prog}`);
    const cardText = await page.locator('[data-testid="tutorial-card"]').innerText();
    expect(cardText.includes('初次升星'), `引导当前步应推进到初次升星，实际：${cardText}`);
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
    } finally {
      const closeBtn = page.locator('[data-testid="monster-modal"] [data-testid="modal-close"]');
      if ((await closeBtn.count()) > 0) await closeBtn.click().catch(() => {});
      await page.waitForSelector('[data-testid="monster-modal"]', { state: 'detached', timeout: 5000 }).catch(() => {});
    }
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
    await page.locator('[data-testid="starup-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="starup-modal"]', { state: 'detached' });
  });

  await step('新手引导：6 步全部完成后引导卡消失', async () => {
    await page.click('[data-testid="nav-home"]');
    await page.waitForSelector('[data-testid="tutorial-card"]', { state: 'detached', timeout: 5000 });
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return {
        skipped: s.tutorialSkipped,
        starUps: s.stats.starUps,
        runeEquips: s.stats.runeEquips,
        totalSummons: s.stats.totalSummons,
        cleared11: (s.stats.stageClears['1-1'] ?? 0) > 0,
        cleared14: (s.stats.stageClears['1-4'] ?? 0) > 0,
        dungeon1: (s.stats.dungeonClears['1'] ?? 0) > 0,
      };
    });
    expect(
      !info.skipped && info.starUps >= 1 && info.runeEquips >= 1 && info.totalSummons >= 1 && info.cleared11 && info.cleared14 && info.dungeon1,
      `6 步引导应全部完成: ${JSON.stringify(info)}`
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

  await step('任务：一键领取奖励', async () => {
    await page.click('button[title="任务"]');
    await page.waitForSelector('[data-testid="missions-modal"]');
    await settleFrames();
    const claimAll = page.locator('[data-testid="claim-all-missions"]');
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
    await page.locator('.quick-btn', { hasText: '星契图鉴' }).click();
    await page.waitForSelector('[data-testid="collection-modal"]');
    await settleFrames();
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
    expect(settingsText.includes('/25'), '设置页图鉴总数应为动态 /25');
    expect(settingsText.includes('内容 v'), '设置页应显示版本与内容版本号');
    await page.click('[data-testid="toggle-sfx"]');
    expect((await state(() => window.__starbond.game.getState().settings.sfx)) === false, '音效开关未生效');
    await page.click('[data-testid="toggle-sfx"]');
    await page.click('[data-testid="speed-3"]');
    expect((await state(() => window.__starbond.game.getState().settings.speed)) === 3, '速度设置未生效');
    await page.click('[data-testid="speed-2"]');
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
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="app"]');
    await waitState(() => window.__starbond?.game.getState().onboarded === true, undefined, 5000);
    expect((await page.locator('[data-testid="onboarding"]').count()) === 0, '刷新后不应再次出现引导页');
    const info = await state(() => {
      const s = window.__starbond.game.getState();
      return { name: s.player.name, cleared: s.clearedStages.includes('1-1'), onboarded: s.onboarded, monsters: s.monsters.length };
    });
    expect(info.onboarded && info.name === '测试员', `存档未保留: ${JSON.stringify(info)}`);
    expect(info.cleared, '通关记录未保留');
    expect(info.monsters >= 15, `灵兽数量异常: ${info.monsters}`);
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
