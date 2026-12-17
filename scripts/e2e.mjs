// 端到端冒烟 / 核心流程测试：node scripts/e2e.mjs
// 前置：已执行 npm run build（脚本会自动启动 vite preview 并复用已有服务）
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_URL = process.env.E2E_URL || 'http://127.0.0.1:4173/';
const SHOT_DIR = path.join(ROOT, 'preview', 'e2e');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const results = [];
let current = '';

function log(msg) {
  console.log(msg);
}

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function step(name, fn) {
  current = name;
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

async function serverAlive() {
  try {
    const res = await fetch(BASE_URL, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

let serverProc = null;
async function ensureServer() {
  if (await serverAlive()) return;
  log('启动 vite preview ...');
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

async function launchBrowser() {
  const attempts = [{}, { channel: 'chrome' }, { channel: 'msedge' }];
  for (const opts of attempts) {
    try {
      return await chromium.launch(opts);
    } catch {
      /* try next */
    }
  }
  throw new Error('未找到可用的 Chromium 内核浏览器，请执行 npx playwright install chromium');
}

await ensureServer();
const browser = await launchBrowser();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const runtimeErrors = [];
page.on('pageerror', (e) => runtimeErrors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') runtimeErrors.push(`console: ${m.text()}`);
});

const shot = (name) => page.screenshot({ path: path.join(SHOT_DIR, name) });
const lastToast = async () => {
  const loc = page.locator('[data-testid="toast"]').last();
  return (await loc.count()) > 0 ? loc.innerText() : '';
};
const state = (fn, arg) => page.evaluate(fn, arg);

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
    await page.waitForTimeout(1400);
    await shot('06-battle-action.png');
  });

  await step('战斗：切换自动托管并完成结算', async () => {
    await page.click('[data-testid="battle-auto"]');
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await page.waitForTimeout(1300);
    const title = await page.locator('[data-testid="result-title"]').innerText();
    expect(title.includes('战斗胜利'), `结算标题异常: ${title}`);
    const cleared = await state(() => window.__starbond.game.getState().clearedStages.includes('1-1'));
    expect(cleared, '通关后应记录 clearedStages');
    const stars = await state(() => window.__starbond.game.getState().stageStars['1-1'] ?? 0);
    expect(stars >= 1, `星级异常: ${stars}`);
    await shot('07-result.png');
    const staminaBefore = await state(() => window.__starbond.game.getState().resources.stamina);
    await page.click('[data-testid="result-retry"]');
    await page.waitForTimeout(400);
    expect((await page.locator('[data-testid="battle-result"]').count()) === 0, '再次挑战后结算层应关闭');
    const staminaAfter = await state(() => window.__starbond.game.getState().resources.stamina);
    expect(staminaAfter === staminaBefore - 4, `再次挑战应再扣 4 体力：${staminaBefore} -> ${staminaAfter}`);
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await page.waitForTimeout(800);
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
    await page.waitForTimeout(300);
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
    await page.waitForTimeout(200);
    await shot('08b-dungeon.png');
    await page.click('[data-testid="floor-1"]');
    await page.click('[data-testid="floor-start"]');
    await page.waitForSelector('[data-testid="battle-screen"]', { timeout: 8000 });
    await page.waitForSelector('[data-testid="battle-auto"]');
    const autoOn = await page.locator('[data-testid="battle-auto"]').evaluate((el) => el.classList.contains('on'));
    if (!autoOn) await page.click('[data-testid="battle-auto"]');
    await page.waitForSelector('[data-testid="battle-result"]', { timeout: 90000 });
    await page.waitForTimeout(900);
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
    await page.waitForTimeout(250);
    const ch4 = page.locator('.chip-row .chip', { hasText: '第4章' });
    expect((await ch4.count()) === 1, '未找到第 4 章入口');
    await ch4.click();
    await page.waitForTimeout(300);
    const tLock = await lastToast();
    expect(tLock.includes('解锁'), `未解锁章节提示异常: ${tLock}`);
    await state(() => {
      const g = window.__starbond.game;
      const s = g.getState();
      const add = [];
      for (const ch of [1, 2, 3]) for (let i = 1; i <= 4; i++) add.push(`${ch}-${i}`);
      g.setState({
        clearedStages: Array.from(new Set([...s.clearedStages, ...add])),
        stageStars: { ...s.stageStars, ...Object.fromEntries(add.map((id) => [id, 3])) },
      });
    });
    await ch4.click();
    await page.waitForSelector('[data-testid="stage-4-1"]', { timeout: 5000 });
    await shot('08d-chapter4.png');
    await page.click('[data-testid="adv-tab-dungeon"]');
    await page.waitForSelector('[data-testid="floor-1"]');
    expect((await page.locator('[data-testid="floor-15"]').count()) === 1, '缺少秘境第 15 层');
    await page.waitForTimeout(200);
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
    await page.waitForTimeout(1000);
    const cards = await page.locator('[data-testid="gacha-grid"] .gacha-card').count();
    expect(cards === 10, `十连应展示 10 张卡，实际 ${cards}`);
    const high = await page.locator('[data-testid="gacha-grid"] .gacha-card[data-rarity="4"], [data-testid="gacha-grid"] .gacha-card[data-rarity="5"]').count();
    expect(high >= 1, '十连未出现 4★ 以上');
    const monstersAfter = await state(() => window.__starbond.game.getState().monsters.length);
    expect(monstersAfter === monstersBefore + 10, `召唤后灵兽数量异常: ${monstersBefore} -> ${monstersAfter}`);
    await shot('10-gacha.png');
    await page.click('[data-testid="gacha-close"]');
    await page.waitForSelector('[data-testid="gacha-modal"]', { state: 'detached' });
  });

  await step('灵兽详情：使用灵露 + 一键配装', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.waitForSelector('[data-testid^="monster-card-"]');
    await shot('11-monsters.png');
    const card = page.locator('[data-testid^="monster-card-"]').filter({ hasText: '赤焰狐' }).first();
    await card.click();
    await page.waitForSelector('[data-testid="monster-modal"]');
    await page.waitForTimeout(250);
    await shot('12-monster-detail.png');
    try {
      const lvBefore = await state(() => {
        const g = window.__starbond.game.getState();
        return g.monsters.find((m) => m.speciesId === 'chiyan').level;
      });
      // 中灵露 1500 经验足以让 4★ Lv.10 的赤焰狐升至少 2 级
      await page.click('[data-testid="potion-medium"]');
      await page.waitForTimeout(350);
      const t1 = await lastToast();
      expect(t1.includes('中灵露'), `灵露提示异常: ${t1}`);
      const lvAfter = await state(() => {
        const g = window.__starbond.game.getState();
        return g.monsters.find((m) => m.speciesId === 'chiyan').level;
      });
      expect(lvAfter > lvBefore, `使用灵露后等级未提升: ${lvBefore} -> ${lvAfter}`);
      await page.click('[data-testid="monster-quick-equip"]');
      await page.waitForTimeout(300);
      const t2 = await lastToast();
      expect(t2.includes('符文'), `一键配装提示异常: ${t2}`);
    } finally {
      const closeBtn = page.locator('[data-testid="monster-modal"] [data-testid="modal-close"]');
      if ((await closeBtn.count()) > 0) await closeBtn.click().catch(() => {});
      await page.waitForTimeout(300);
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
    await page.waitForTimeout(300);
    expect((await page.locator('[data-testid="starup-fodder-only"]').count()) === 1, '缺少狗粮筛选开关');
    await shot('13-starup.png');
    expect(await page.locator('[data-testid="starup-confirm"]').isDisabled(), '未选素材时确认按钮应禁用');
    await page.click('[data-testid="starup-auto"]');
    await page.waitForTimeout(200);
    expect(!(await page.locator('[data-testid="starup-confirm"]').isDisabled()), '自动选择后确认按钮应可用');
    await page.click('[data-testid="starup-confirm"]');
    await page.waitForTimeout(450);
    const t = await lastToast();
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

  await step('符文方案：保存 / 应用 / 删除', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.waitForSelector('[data-testid^="monster-card-"]');
    const card = page.locator('[data-testid^="monster-card-"]').filter({ hasText: '赤焰狐' }).first();
    await card.click();
    await page.waitForSelector('[data-testid="monster-modal"]');
    await page.waitForSelector('[data-testid="preset-panel"]');
    await page.waitForTimeout(300);
    const carryId = await state(() => window.__starbond.game.getState().monsters.find((m) => m.speciesId === 'chiyan').id);
    const runeCount = await state(
      (id) => Object.keys(window.__starbond.game.getState().monsters.find((m) => m.id === id).runes).length,
      carryId
    );
    expect(runeCount >= 1, '主力灵兽应已装备符文');
    await page.click('[data-testid="preset-save-a"]');
    await page.waitForTimeout(300);
    const saved = await state((id) => window.__starbond.game.getState().runePresets[id]?.a?.runes ?? null, carryId);
    expect(saved && Object.keys(saved).length === runeCount, `方案 A 保存异常: ${JSON.stringify(saved)}`);
    const tSave = await lastToast();
    expect(tSave.includes('方案 A'), `保存方案提示异常: ${tSave}`);
    await page.click('[data-testid="preset-apply-a"]');
    await page.waitForTimeout(300);
    const tApply = await lastToast();
    expect(tApply.includes('方案 A'), `应用方案提示异常: ${tApply}`);
    await page.click('[data-testid="preset-delete-a"]');
    await page.waitForTimeout(300);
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
    await page.waitForTimeout(250);
    const lvBefore = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).level, runeId);
    await page.click('[data-testid="rune-upgrade-one"]');
    await page.waitForTimeout(400);
    const lvAfter = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).level, runeId);
    expect(lvAfter === lvBefore + 1, `强化后等级异常: ${lvBefore} -> ${lvAfter}`);
    const tUp = await lastToast();
    expect(tUp.includes('强化成功'), `强化提示异常: ${tUp}`);

    await page.click('[data-testid="rune-equip-toggle"]');
    await page.waitForSelector('[data-testid^="rune-equip-btn-"]');
    await page.locator('[data-testid^="rune-equip-btn-"]').first().click();
    await page.waitForTimeout(350);
    const ownerAfter = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).equippedBy, runeId);
    expect(!!ownerAfter, '装备后应有主人');
    const tEq = await lastToast();
    expect(tEq.includes('已将'), `装备提示异常: ${tEq}`);
    await page.waitForSelector('[data-testid="rune-unequip"]');
    await page.click('[data-testid="rune-unequip"]');
    await page.waitForTimeout(350);
    const ownerAfter2 = await state((id) => window.__starbond.game.getState().runes.find((r) => r.id === id).equippedBy, runeId);
    expect(ownerAfter2 === null, '卸下后 equippedBy 应为 null');
    await shot('16-rune-detail.png');
    await page.locator('[data-testid="rune-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="rune-modal"]', { state: 'detached' });
  });

  await step('任务：一键领取奖励', async () => {
    await page.click('button[title="任务"]');
    await page.waitForSelector('[data-testid="missions-modal"]');
    await page.waitForTimeout(200);
    const claimAll = page.locator('[data-testid="claim-all-missions"]');
    const goldBefore = await state(() => window.__starbond.game.getState().resources.gold);
    if (!(await claimAll.isDisabled())) {
      await claimAll.click();
      await page.waitForTimeout(400);
      const t = await lastToast();
      expect(t.includes('领取'), `领取提示异常: ${t}`);
      const goldAfter = await state(() => window.__starbond.game.getState().resources.gold);
      expect(goldAfter >= goldBefore, '领取奖励后金币不应减少');
    }
    const claimed = await state(() => window.__starbond.game.getState().missionsClaimed.length);
    expect(claimed >= 1, '至少应领取 1 个任务奖励');
    await shot('17-missions.png');

    // 每日任务页签
    await page.click('[data-testid="missions-tab-daily"]');
    await page.waitForTimeout(250);
    await shot('17b-missions-daily.png');
    const dailyClaimAll = page.locator('[data-testid="claim-all-missions"]');
    if (!(await dailyClaimAll.isDisabled())) {
      await dailyClaimAll.click();
      await page.waitForTimeout(400);
      const td = await lastToast();
      expect(td.includes('领取'), `每日任务领取提示异常: ${td}`);
    }
    const dailyClaimed = await state(() => window.__starbond.game.getState().daily.claimed.length);
    expect(dailyClaimed >= 1, '至少应领取 1 个每日任务奖励');

    // 成就页签
    await page.click('[data-testid="missions-tab-achievements"]');
    await page.waitForTimeout(250);
    const achItems = await page.locator('[data-testid="missions-modal"] .mission-item').count();
    expect(achItems >= 10, `成就列表数量异常: ${achItems}`);
    await shot('17c-missions-achievements.png');
    await page.locator('[data-testid="missions-modal"] [data-testid="modal-close"]').click();
  });

  await step('商店：购买体力包', async () => {
    await page.click('button[title="商店"]');
    await page.waitForSelector('[data-testid="shop-modal"]');
    const gemsBefore = await state(() => window.__starbond.game.getState().resources.gems);
    const staminaBefore = await state(() => window.__starbond.game.getState().resources.stamina);
    await page.click('[data-testid="buy-stamina"]');
    await page.waitForTimeout(300);
    const after = await state(() => {
      const s = window.__starbond.game.getState();
      return { gems: s.resources.gems, stamina: s.resources.stamina, bought: s.daily.staminaBought };
    });
    expect(after.gems === gemsBefore - 50, `钻石扣除异常: ${gemsBefore} -> ${after.gems}`);
    expect(after.stamina >= staminaBefore, '体力不应减少');
    expect(after.bought === 1, `今日购买计数异常: ${after.bought}`);
    await shot('18-shop.png');
    await page.locator('[data-testid="shop-modal"] [data-testid="modal-close"]').click();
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
    await page.waitForTimeout(250);
    const claimBtn = page.locator('[data-testid="collection-claim-c_5"]');
    if ((await claimBtn.count()) > 0) {
      await claimBtn.click();
      await page.waitForTimeout(350);
      const tc = await lastToast();
      expect(tc.includes('领取'), `图鉴里程碑领取提示异常: ${tc}`);
    }
    const milestoneClaimed = await state(() => window.__starbond.game.getState().collectionClaimed.includes('c_5'));
    expect(milestoneClaimed, '图鉴里程碑 c_5 应已领取');
    await shot('19-collection.png');
    await page.locator('[data-testid="collection-modal"] [data-testid="modal-close"]').click();
    await page.waitForSelector('[data-testid="collection-modal"]', { state: 'detached' });

    await page.click('button[title="设置"]');
    await page.waitForSelector('[data-testid="settings-modal"]');
    const settingsText = await page.locator('[data-testid="settings-modal"]').innerText();
    expect(settingsText.includes('/25'), '设置页图鉴总数应为动态 /25');
    await page.click('[data-testid="toggle-sfx"]');
    expect((await state(() => window.__starbond.game.getState().settings.sfx)) === false, '音效开关未生效');
    await page.click('[data-testid="toggle-sfx"]');
    await page.click('[data-testid="speed-3"]');
    expect((await state(() => window.__starbond.game.getState().settings.speed)) === 3, '速度设置未生效');
    await page.click('[data-testid="speed-2"]');
    await shot('20-settings.png');
    await page.locator('[data-testid="settings-modal"] [data-testid="modal-close"]').click();
  });

  await step('编队：打开编队弹窗并切换上阵', async () => {
    await page.click('[data-testid="nav-monsters"]');
    await page.click('[data-testid="open-team-modal"]');
    await page.waitForSelector('[data-testid="team-modal"]');
    await page.waitForTimeout(250);
    await shot('21-team.png');
    const firstRow = page.locator('[data-testid^="team-toggle-"]').first();
    const rowId = (await firstRow.getAttribute('data-testid')).replace('team-toggle-', '');
    const before = await state(() => window.__starbond.game.getState().team.length);
    await firstRow.click();
    await page.waitForTimeout(250);
    const after = await state(() => window.__starbond.game.getState().team.length);
    expect(after === before - 1, `下阵后人数异常: ${before} -> ${after}`);
    await page.locator(`[data-testid="team-toggle-${rowId}"]`).click();
    await page.waitForTimeout(250);
    const after2 = await state(() => window.__starbond.game.getState().team.length);
    expect(after2 === before, `重新上阵后人数异常: ${after2}`);
    await page.locator('[data-testid="team-modal"] [data-testid="modal-close"]').click();
  });

  await step('刷新页面：本地存档保留进度', async () => {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="app"]');
    await page.waitForTimeout(400);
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
    await page.waitForTimeout(400);
    const overflow = await state(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow <= 1, `存在横向溢出 ${overflow}px`);
    const navBox = await page.locator('.bottom-nav').boundingBox();
    expect(!!navBox && navBox.y + navBox.height <= 641, '底栏超出视口');
    await shot('22-narrow-360.png');
    await page.setViewportSize({ width: 390, height: 844 });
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
  if (serverProc) {
    try {
      serverProc.kill();
    } catch {
      /* ignore */
    }
  }
}

const failed = results.filter((r) => !r.ok);
log(`\n== 结果：${results.length - failed.length}/${results.length} 通过 ==`);
if (failed.length > 0) {
  for (const f of failed) log(`  - ${f.name}: ${f.error}`);
  process.exit(1);
}
log('全部 E2E 用例通过 ✅');
process.exit(0);
