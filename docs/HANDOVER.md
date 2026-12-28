# 星契灵兽 · 项目交接文档（Handover）

> 更新时间：2026-12-25　仓库：<https://github.com/hanguopeng/ml1214>（分支 `main`，W4 冻结功能提交 `ea3e82a`，后续体验/平衡迭代 `57e2892`，P1 第一批 `a83b5b5`，P1 内容扩容第一批 `88f0cbe`，P1 技能升级 `09e52fc`，P1 HD 原型 `018fdb7`，2026-12-25 试玩修复 `bfec2f5`，闭环验收 `e77ef4d`，体验与系统优化 `d77c7b2`，2026-12-28 优化第二批 + 轻后端 MVP 见 `git log` 最新提交；CI 以最近一次 Actions 为准）
> 读者：任何接手本项目的开发者 / 策划 / 测试 / 智能体。**读完本文 + `README.md` + `docs/ROADMAP_REVIEW.md` 即可继续推进，不需要之前的任何对话上下文。**
> 文档关系：`README.md` = 项目说明书（玩法 / 架构 / 命令 / 部署）；`docs/ROADMAP_REVIEW.md` = 4 周计划的评审纪要与最终方案（决策依据）；**本文 = 交接手册（当前进度、关键机制、下一步怎么做、怎么排错）**。

---

## 0. 一页速览

- **项目**：星契灵兽（Starbond Familiars）——Q 版像素风回合制灵兽养成 RPG，纯前端（React 19 + TS + Vite 8 + Zustand 5），H5 / PWA，数据全本地。
- **现在能玩到什么**：完整单机核心循环已可玩——召唤（单抽/十连/保底/首十连必出 5★）→ 带狗粮升级 → 升星突破 → 符文（强化/套装/方案/一键配装/定向重铸/分解/锁定）→ 故事 6 章 24 关 + 符文秘境 15 层（可扫荡）→ 任务/每日/成就/图鉴里程碑/商店/编队；**W2 起新档有 7 步新手引导链（召唤 → 1-1 → 1-4 → 秘境 1 层 → 初次编队 → 首次升星 → 首次配装）与首场战斗教学**；**W3 起有 7 日累计签到、星塔 30 层（不耗体力）、塔顶周常计分关（8 回合限时冲分）、符文粉尘循环（分解低星 → 定向重铸副属性）、行动条冷却数字**；**W4 起设置页有只读生涯统计折叠面板、BGM 合成器按场景切换变体，PWA 新版本激活后会提示刷新**。**2026-12-18 后续迭代（提交 `57e2892`）**：任务/每日/成就可领取条目置顶、自动战斗开关跨战斗保留、关卡仅展示去重后的「出场怪物」、普通关/BOSS 关灵兽掉率当时降为 5%/10%（2026-12-25 调整为 20%/35%）、护盾总量上限目标生命 50% 并同步校准 8 个护盾技能；同时统一放大界面可读性字号、灵兽详情属性面板改为「基础 + 附加」。**P1 第一批（2026-12-21）**：冒险页新增第 4 页签「资源本」（每日 3 次 × 5 体力、复用扫荡、只产金币 / 灵露 / 经验，不产符文灵兽）、设置页新增「省电模式」开关（压缩装饰动画并停止精灵帧循环，不升存档版本）。**P1 内容扩容第一批（2026-12-21，`CONTENT_VERSION = '5'`）**：故事模式新增第 6 章「星海彼岸」4 关（6-1 潮声浅湾 ~ 6-4 星海王座，BOSS 5★ 星海鲲鹏，敌人 5★ Lv.28~30）、4 只新灵兽（5★ 星海鲲鹏 / 4★ 炎甲兽 / 4★ 圣辉天马 / 3★ 浪尾水獭，共 29 只，均有专属立绘与攻击关键帧）、2 套新符文「破军 / 圣佑」（只复用 `SetBonus` 现有字段，只在第 6 章掉落、不进秘境 1~15 层）、图鉴里程碑与成就补 29 / 24 档（旧档已领取不受影响）。**P1 技能升级（2026-12-23，`CONTENT_VERSION = '6'`）**：灵兽详情页每个技能可消耗金币升级（上限随星级解锁 `clamp(star-1,1,5)`，每级 +8%，只放大伤害倍率 / 治疗与护盾系数 / 状态概率，不动冷却与结构性参数；描述按模板重新生成；敌方始终 Lv.1；`Monster.skillLv` 可选字段，旧档免迁移）；并同步完成首屏瘦身（音频合成器经 `sfxBridge` 懒加载、`Onboarding` 懒加载、灵兽档案 `lore` 拆到 `src/data/lore.ts`），首屏 JS 121.0 KB（余 19.0 KB）。**P1 HD 原型（2026-12-23，评估用）**：九尾天狐 48×48（40×40 安全区）HD 原型（待机 4 / 攻击 3 / 受击 2 帧，`src/art/sprites-hd.json` 4.6 KB 懒加载）+ `FrameOp.over` 覆盖补丁 + 灵兽详情「HD 原型预览（评估用）」并排面板；**正式美术 gate 仍待人工盲测，战斗与其余界面维持 16~20px 占位立绘**。**星契契约 × 觉醒（2026-12-28，`CONTENT_VERSION = '11'`）**：29 只灵兽 × 3 分支 = 87 条契约分支（4★ 起可签订；tier 1 契约本体，觉醒后叠加 tier 2 觉醒形态）+ 29 条觉醒（6★ Lv.30 且已签契约，全属性 +8% + 末位技能质变，不可逆）；新道具「契约石」（新档送 2、剧情第 2 章起 8%~16% 概率掉落、2~6 章 BOSS 首通 +1、契约本每日 3 次 × 8 体力每次 1~2 枚）；灵兽详情新增星契契约 / 觉醒面板与觉醒光环演出。玩法细节见 `README.md` 第二节。
- **工程现状**：**W1 工程包 + W2「首小时」+ W3「留存」+ W4「冻结」自动化项 + 2026-12-18 后续体验/平衡迭代（`57e2892`）均已完成并推送**。W1：存档迁移链与导出导入、ErrorBoundary 与全局错误捕获、本地埋点 13 事件与诊断导出、字体去 woff、SW 预缓存清单与离线验收、E2E 加固、CI。W2：平衡测试改为阈值断言闸门、3 处数值微调校准、6 步引导链 + 引导细节、首十连必出 5★、战斗可读性前两项 + 策略面板、战斗 seed 记录、**体积预算转 fail**。W3：**存档升到 version 2**、符文定向重铸 / 分解 / 锁定、星塔 30 层、塔顶周常计分关、7 日累计签到、行动条冷却数字、战斗定义注册表 `getBattleDef`。W4：**修 E2E flaky**、**SW 构建哈希注入 + 新版本刷新提示**（离线验收 8 步）、**生涯统计折叠面板**（只读）、**合成器 5 场景变体**、美术 D3 gate 记录（原型未就绪 → 不过，维持 16~20px）、N6 内测口径文档。后续迭代：任务排序、自动战斗持久化、出场怪物去重、灵兽掉率 5%/10%、护盾 50% 上限与 8 技能校准、可读性字号与属性面板改造。**P1 第一批（2026-12-21）**：**资源本独立轻入口**（`src/data/resource.ts`、`sweepResource`、`DailyCounters.resourceRuns`、冒险页第 4 页签）、**省电模式开关**（`settings.powerSave`、`src/game/powerSave.ts`、`html.power-save` CSS、`Sprite` 停帧、设置页开关）、`CONTENT_VERSION` 升到 `'4'`。**P1 内容扩容第一批（2026-12-21）**：`RuneSetId` 增 `breaker / aegis`（`data/runes.ts` 定义 2/4 件复合词条，仅第 6 章 `STORY_RUNE_SETS[6]` 掉落）、`data/species.ts` 增 4 只新灵兽（`kunpeng / yanjia / tianma / shuita`）、`data/stages.ts` 增第 6 章 4 关、`scripts/build_sprites.py` 增 4 套立绘 + 攻击关键帧并重生成 `src/art/sprites.json`（47.6 KB）、`data/collection.ts` 增 `c_29`、`data/achievements.ts` 增 `a_stage_24 / a_codex_29`、`CONTENT_VERSION` 升到 `'5'`。**P1 技能升级（2026-12-23）**：`src/game/skills.ts`（`maxSkillLevelForStar / skillLevelOf / skillUpgradeCost / skillLevelFactor / scaleSkillEffects / describeEffects / skillDescAt / scaleSkill`）、`Monster.skillLv?`、store `upgradeSkill`、`buildAllyUnits` 按等级缩放（敌方保持 Lv.1）、`MonsterDetailModal` 技能区升级 UI、`tests/skills.test.ts` 8 项、e2e 第 11 步技能升级断言；**首屏瘦身**：`src/audio/sfxBridge.ts`（合成器懒加载）、`Onboarding` 改 `lazy`、`src/data/lore.ts`（29 条灵兽档案，`Species.lore` 改为可选、`species.ts` 不再写 `lore`），首屏 JS 123.7→121.0 KB；`CONTENT_VERSION` 升到 `'6'`（2026-12-25 试玩修复升到 `'7'`）。**P1 HD 原型（2026-12-23）**：`scripts/build_hd_sprites.py` → `src/art/sprites-hd.json`（九尾天狐 48×48，40×40 安全区，idle 4 / attack 3 / hit 2 帧，4.6 KB raw）、`src/art/frames.ts` 新增 `FrameOp.over` + `ms`、`src/art/hd.ts`（动态 import 懒加载 chunk 4.53 KB）+ `src/components/HdSprite.tsx`、`MonsterDetailModal` 的 `hd-prototype` 面板（仅 jiuwei）、`scripts/hd-gate.mjs`（`npm run hd:gate` 截图与耗时）、`tests/hd.test.ts` 10 项。**星契契约 × 觉醒（2026-12-28，`CONTENT_VERSION = '11'`）**：`src/data/contracts.ts`（`CONTRACTS` 87 条、`CONTRACT_MAP`、`AWAKENS` 29 条、`BRANCH_NAMES`、`ROLE_TAGS`、`CONTRACT_TAG_LABEL`）、`src/game/contracts.ts`（`contractSignCost / contractResetRefund / AWAKEN_COST / AWAKEN_REQ / awakenRequirements / activeBranch / activeMods / applyContractAndAwaken / contractCounterBonus / contractSkillDesc / describeMod / branchText / awakenText / branchesOf / canSignStar`）、`constants.ts`（`CONTRACT_MIN_STAR = 4`、`AWAKEN_STAT_PCT = 0.08`）、`stats.ts` 觉醒属性 +8%、`battle/units.ts` 我方技能接契约 / 觉醒层与反击加成（敌方不读）、`progression.ts` `storyStoneChance` 与 `contractStones` 奖励字段、`data/stages.ts` BOSS 首通 +1 石、`data/resource.ts` `STONE_STAGE`（契约本）、`store.ts`（`resources.contractStones` 初始 2、`daily.counters.stoneRuns`、`signContract / resetContract / awaken / sweepContract`、`runResourceSweep`）、`MonsterDetailModal.tsx` 契约面板 + 觉醒面板 + `awaken-modal` 光环演出、`AdventureScreen.tsx` / `SweepModal.tsx` / `RewardList.tsx` 契约本与奖励展示、`global.css` 契约 / 觉醒样式；测试 `tests/contract.test.ts` 28 项 + e2e 新增 2 步（共 32 步）；`CONTENT_VERSION` 升到 `'11'`。CI 流程：`npm ci → typecheck → 单测 → build → budget:strict → playwright install --with-deps chromium → e2e → e2e:offline`。
- **下一步**：**星契契约 × 觉醒已实装（2026-12-28，§1.16，`CONTENT_VERSION = '11'`）**；后续按 `docs/ROADMAP_REVIEW.md` 推进——**契约 / 觉醒专属立绘**（负责人已拍板等其余部分完成后集中投入美术资源，本轮只做光环演出）、**HD 美术 gate 重启**（原型与前端已交付，待负责人组织 ≥5 人盲测（含 ≥3 新玩家）与真机掉帧测量，见 `docs/W4_ART_GATE.md`）、**Android Capacitor 壳**（有留存 / 资质门槛，见 §4 末尾与路线图 D6 / D11 / D12）、后端部署到负责人 4 核 4G 服务器（`docs/DEPLOY_BACKEND.md`）与后端 P1。**预算上限已按负责人 2026-12-28 决定再次放宽（部署到服务器后统一从服务器拉取、会走读取中加载条：首屏 JS 140→200、首屏 JS+CSS 170→250、全部 JS 200→280），当前首屏 JS 126.1/200 KB（余 73.9）、全部 JS 195.4/280 KB（余 84.6）**；新数据 / 新页面仍优先放懒加载 chunk（参考 `towerFloors.ts` / `data/lore.ts` / `art/hd.ts`），但不再是推进内容的前置阻塞。**门禁状态**：W2 真人试玩已关闭（2026-12-19，2 名玩家、无明显卡点，低于 ≥3 名口径缺口 1 名，见 `docs/W2_PLAYTEST.md`）；跨自然日 ≥2 天回归窗口已满足（12-18 + 12-21 两次 `verify:all` 全绿）；**真机 PWA 验收按负责人 2026-12-21 决定延后**（发正式对外内测包前补做）。内测口径见 `docs/INTERNAL_TEST_CRITERIA.md`。
- **三条命令上手**：
  ```bash
  npm install
  npm run verify       # typecheck + 249 单测 + build + budget（约 10 秒，日常提交前跑）
  npm run verify:all   # 再加 e2e 30 步 + 离线验收 8 步（约 2 分钟，推送前跑）
  ```
- **进度看板**：W1 ✅（`1577b9f`）→ W2 ✅（`3b996e8`）→ W3 ✅（`e6df333`）→ W4 ✅（`ea3e82a`）→ 后续迭代 ✅（`57e2892`）→ P1 第一批 ✅（省电模式 + 资源本，`a83b5b5`）→ P1 内容扩容第一批 ✅（2 套新符文 + 4 只新灵兽 + 第 6 章，`88f0cbe`）→ **P1 技能升级 ✅（技能升级 + 首屏瘦身，`09e52fc`）**→ **P1 HD 原型 ✅（九尾天狐 48×48 原型 + 前端支持，评估用；正式 gate 待人工盲测）**。每周排期、决策门、停止线见 `docs/ROADMAP_REVIEW.md` 第五、六节与「执行进度快照」。
- **当前基线**：`main` 含试玩修复（`bfec2f5`）、闭环验收（`e77ef4d`）、体验与系统优化第一批（`d77c7b2`）、第二批 + 轻后端 MVP（`aae0ff6`，`CONTENT_VERSION = '10'`）与 **星契契约 × 觉醒（2026-12-28，`CONTENT_VERSION = '11'`，§1.16）**；本地 `npm run verify:all` 全绿（**249 单测 / 24 文件** / e2e 32 步 / 离线 8/8 / 预算 9 项 PASS；**2026-12-28 预算再放宽后**：首屏 JS 126.1/200 KB，余 73.9 KB；全部 JS 195.4/280 KB，余 84.6 KB；首屏 JS+CSS 146.0/250 KB；最大懒加载 chunk 27.3/60 KB（ModalHost）；`sprites.json` 47.6/60 KB；`sprites-hd.json` 4.6/80 KB；SW 预缓存 29 条）。**接手无需重做任何前置；门禁仅剩「真机 PWA 验收（已延后）」与「HD 美术正式 gate（盲测待人工）」两项人工项；可直接基于本基线继续 P1 后续（先读 §1.6 / §1.10 / §1.11 / §1.16 与体积余量）。**

---

## 1. 当前进度（截至 2026-12-23）

### 1.1 W1 工程包逐项对照（计划 D3 / 3a）

| 计划事项 | 状态 | 落点（文件） | 验证方式 |
| --- | --- | --- | --- |
| N1 建仓 + `.gitignore` + 基线提交 | ✅ | `.gitignore`；基线提交 `e50b68b`；远程 `origin = https://github.com/hanguopeng/ml1214.git` | `git log`、GitHub 仓库 |
| N4 存档迁移链 + 备份 + 测试 | ✅ | `src/game/save/migrations.ts`（`CURRENT_SAVE_VERSION = 2`，W3 起；`MIGRATIONS` 链含 `1: v1→v2`、`migrate()`）、`storage.ts`（`createSaveStorage`、备份键、高版本写锁）、`tests/migration.test.ts`（24 项）、`tests/fakeStorage.ts` | `npm test` |
| N2 存档导出 / 导入 | ✅ | `src/game/save/io.ts`（`starbond-save` 格式）、`store.ts` 的 `exportSaveData / importSaveData`、`SettingsModal.tsx`「存档与诊断」区、e2e 第 24 步 | 单测 + e2e（导出→改档→导入还原→拒绝高版本） |
| 数据层边界 `SaveStorage` | ✅ | `src/game/save/index.ts`（`SaveEnvelope / SaveMeta / SaveStorage`，`sync?` 仅签名） | 类型检查 |
| 错误捕获 | ✅ | `src/components/ErrorBoundary.tsx`（`crash-screen`）、`src/main.tsx`（`error` / `unhandledrejection` / `vite:preloadError` 重载一次、`createRoot` 三钩子、SW 注册失败上报）、`telemetry.ts` 的 `starbond-errlog`（环形 30 条、单条 ≤2 KB） | 单测（telemetry）+ e2e「运行期无 JS 报错 / 错误日志为空」 |
| 体积门禁 | ✅（W2 D5 已转 fail） | `budget.json`（9 项阈值，W1 为 `enforce: false`，W2 D5 起 `enforce: true`）、`scripts/check-budget.mjs`（`--strict` 或 `enforce: true` 时超限失败） | `npm run budget:strict` 9 项 PASS；CI 超限即阻断 |
| 埋点 13 事件 + 导出诊断 | ✅ | `src/game/telemetry.ts`、调用点见 §3.3、`SettingsModal.tsx` 的 `diag-export`、`exportDiagnostics()` | 单测 8 项 + e2e 第 27 步（漏斗顺序 / 统一字段 / 无昵称 / 错误日志为空） |
| 字体去 woff（N3 前半） | ✅ | `src/styles/fonts.css`（仅 `@font-face` woff2，2 个文件 600.4 KB；不再 import `@fontsource` CSS） | `npm run build` 产物 + budget（无 `.woff`，多出会 WARN） |
| SW 预缓存清单（N3 后半） | ✅ | `vite.config.ts` 的 `swManifestPlugin` → `dist/sw-manifest.json`（当前 28 条：壳 + 5 个基础文件 + 全部 `assets/*` hashed 文件，`version = buildHash`）；W4 起把 `BUILD_HASH` 注入 `dist/sw.js`（`SW_BUILD` 占位符替换）；`public/sw.js` 按清单预缓存、缓存名 `starbond-<version>`、激活清旧缓存 | `npm run e2e:offline` 8/8（含新版本更新提示） |
| CI + E2E 加固 + `verify` 脚本 | ✅ | `.github/workflows/ci.yml`、`scripts/e2e-common.mjs`、`scripts/e2e.mjs`（W1 22 步 → W2 25 步 → W3/W4 29 步）、`scripts/e2e-offline.mjs`（W1 7 步 → W4 8 步）、`package.json` scripts | GitHub Actions run 全绿（本地 `verify:all` 同样全绿） |
| 可注入时钟 | ✅（提前完成 3b 的一部分） | `src/game/clock.ts`（`clockNow / setClock / resetClock`）；`store.ts` 与 `telemetry.ts` 全部改用 `clockNow()` | `tests/systems.test.ts` 用 `setClock` 固定时间 |

**计划里 W1 明确延后、目前未做的**（不是遗漏，是评审会裁定）：
- 埋点上报端 / 数据看板（只做了本地环形缓冲 + 手动导出诊断 JSON）；
- Gitee / 自建 CI（只用 GitHub Actions）；
- 云适配器与 `SaveStorage.sync` 实现（只留接口签名）；
- `d1_return` 真实次日留存口径（现在只能靠改时钟 / e2e 注入日期模拟）。

### 1.2 W2「首小时」逐项对照（计划 W2-1 ~ W2-8）

| 计划事项 | 状态 | 落点（文件） | 验证方式 |
| --- | --- | --- | --- |
| W2-1 断言闸门 | ✅ | `tests/balance.test.ts` 重写：n=100 固定种子（`seed = 1000 + i*7919`），四组 `it`（新手队 / 进阶队 / 中后期队 / 毕业队）全部阈值断言，失败信息带实测值与样本量 | `npm test`（4 项） |
| W2-2 数值微调（实际校准 3 处） | ✅ | `src/data/stages.ts`：① 2-4 BOSS 赤焰狐 4★ Lv.15 → **4★ Lv.14**（Lv.15 仅 29% 低于 30% 下限，Lv.14 在 W2 当时得 53%，护盾调整后当前为 48%）；② 秘境 13 层 BOSS 残影夜枭 6★ → **5★ Lv.29**，同时随从玄甲鲸卫 5★ Lv.28 → **5★ Lv.26**、青鸾 5★ Lv.29 → **5★ Lv.28**（仅降 BOSS 仍 31%；玄甲降到 4★ 会跳到 84~95%）；③ 1-4 波次改为 `[风绒球2★4 + 光莹2★4] / [风铃3★8 BOSS + 风绒球2★6]`（平均回合 32.7 → 20.2，存活 3.00） | 断言全绿（见下表实测值） |
| W2-3 6 步新手引导链 | ✅ | `src/data/missions.ts` 前 6 条重排为 `m_summon → m_stage11 → m_stage14 → m_dungeon1 → m_star3 → m_equip`（新增 `m_equip` 初次配装，共 15 条）；`src/game/store.ts`：`GameData.tutorialSkipped / tutorialDone?`、`skipTutorial / completeTutorial`、`TUTORIAL_MISSION_IDS`、`tutorialView()`、`mergePersisted` 旧档兼容；`HomeScreen.tsx` 引导卡（`tutorial-card`、`tutorial-progress`、`tutorial-go`、`tutorial-skip`）+ 点击去完成时 `track('onboarding_step', { step: 'tutorial_N' })`；`src/styles/tutorial.css`（`.tut-*`） | `tests/tutorial.test.ts` 7 项 + e2e 3 个新步骤（0/6 → 4/6 → 消失） |
| W2-4 首十连必出 5★ | ✅ | `src/game/gacha.ts`：`GachaOptions { firstTenPull?: boolean }`，十连 4★ 保底之后若仍无 5★ 则把最后一张替换为 5★（`SUMMON_POOL[5]` 随机），**不修改 pity**；`store.ts` `summon` 传 `{ firstTenPull: s.stats.tenPulls === 0 }` | `tests/gacha.test.ts` 新增 3 项（必出 5★ 且 `pityAfter === 40`、300 种子必出、第二次十连不强制）+ e2e 召唤步骤断言 `[data-rarity="5"]` ≥1 |
| W2-5 引导细节与 1-4 压回合 | ✅ | `StarUpModal.tsx` 首次升星指引（`starup-guide`，2★ 完整说明 / ≥3★ 简版）；`MonsterDetailModal.tsx` 空槽点击 → 符文槽上方引导条（`rune-empty-guide` + `rune-empty-guide-bag`「前往符文背包」）+ 一键配装 `.tut-pulse`；`BattleScreen.tsx` 首场手动教学（`battle-tutorial`、技能 `.tut-hint`、目标 `.tut-target`）+ 第 2 场自动托管提示（`battle-auto-tip`，只显示一次）；1-4 压回合见 W2-2 ③ | `tests/readability.test.ts` + e2e 战斗/灵兽/升星步骤 |
| W2-6 战斗可读性前两项 | ✅ | ① `global.css`：`.unit-name` / `.battle-desc` / `.skill-cd-tip` / `.battle-actor .ba-hint` 字号 ≥12px、长描述 `overflow-wrap: anywhere`；② 策略按钮改为展开面板（`strategy-menu`、`strategy-opt-{default|burst|heal|hold}`，带 `AUTO_STRATEGY_META.desc` 人话说明，`aria-checked`，点外部 / `Esc` 关闭，选择后写回 `settings.autoStrategy`）；③ 行动条冷却数字按裁定挪到 W3（W3-6 已完成） | `tests/readability.test.ts` 2 项 + e2e 策略菜单断言 |
| W2-7 记录战斗 seed | ✅ | `BattleScreen.tsx` 初始化时 `ui.setLastBattleSeed(seed)`；`uiStore.ts` 新增非持久化 `lastBattleSeed` + `setLastBattleSeed` | `tests/readability.test.ts` + e2e 断言 `lastBattleSeed > 0` |
| W2-8 收口 | ✅（真人试玩待安排） | `budget.json` `enforce: true` + `.github/workflows/ci.yml` 改 `npm run budget:strict` + 注释更新；README / HANDOVER / 记忆日志更新；e2e 扩到 25 步、离线仍 7/7 | `npm run verify:all` 全绿；**W2 D5am 真人试玩（≥3 名新玩家）未执行** |

**当前数值实测（n=100 固定种子；已含 2026-12-18 护盾上限与系数校准）**

| 场景 | W2 校准当时 | 当前实测（护盾调整后） | 断言阈值 |
| --- | --- | --- | --- |
| 新手队 1-1 / 1-2 / 1-3 | — | 100% / 100% / 100%（4.3 / 12.4 / 17.7 回合） | 胜率 ≥95% |
| 新手队 1-4 | 100% / 32.7 回合 / 存活 1.89 | **100% / 20.2 回合 / 存活 3.00** | 胜率 ≥95%，回合 ≤22，存活 ≥2.5 |
| 进阶队 2-1~2-3 | — | 100% | ≥90% |
| 进阶队 2-4 | 约 80%（断崖）→ 53% | **48%**（平均 54.5 回合 / 存活 1.48） | ∈[30%, 60%] |
| 进阶队 2-4（+2 级 / +4 级） | 66% / 86% | **65% / 84%**（平均 50.2 / 49.8 回合） | ≥60% |
| 中后期队 12 层 / 13 层 / 14 层 / 15 层 | 100% / 28%→51% / 54% / 0% | **100% / 52% / 52% / 0%** | 13 层 ∈[40%,65%]；14≥13；12≥13；15 ≤10% |
| 毕业队 15 层 / 14 层 | 96% / 100% | **95% / 100%** | 15 层 ≥85%；14≥15 |

> 注：计划中「相邻层降幅 ≤30pp」与「12 层 100% vs 13 层上限 65%」数学上冲突（100%→65% 必然降 35pp），已在 `tests/balance.test.ts` 头部注释说明：降幅约束作用于 13→14 可挑战区间（断言 14≥13 且 15≤10%），12→13 保留单调断言（12≥13）。当前 14 层平均回合 166.6（超时 10 次），只要求 14≥13；若后续调整 14 层、护盾或相关技能需重新校准并重跑 `tests/balance.test.ts`。

### 1.3 W3「留存」逐项对照（计划 W3-1 ~ W3-6）

| 计划事项 | 状态 | 落点（文件） | 验证方式 |
| --- | --- | --- | --- |
| W3-1 冻结存档 version 2（D1am） | ✅ | `src/game/save/migrations.ts`：`CURRENT_SAVE_VERSION = 2`，`MIGRATIONS[1]` 补齐 W2 字段（`stats.runeEquips`、`tutorialSkipped`、`tutorialDone`）与 W3 新字段（`resources.runeDust`、`runes[].reforgeCount / locked`、`stats.towerClears`、`tower { bestFloor, weekKey, weekCleared }`、`checkin { lastDate, totalDays, claimed }`、`weekly { weekKey, bestScore, claimedTiers }`）；`types.ts` / `store.ts`（`createInitialState / cloneData / pickData / mergePersisted`）同步；`tests/migration.test.ts` 新增 describe「v1 → v2 迁移（W3 冻结 version 2）」5 项（v1 存档补齐字段不丢数据、无进度旧档 `tutorialSkipped=false` 且已有 W3 值不被覆盖、v0 与 v1 链式等价、往返幂等、`mergePersisted` 旧档粉尘补 0 且跨周状态重置） | `npm test`（migration 19 → 24 项，全库 105 → 141） |
| W3-2 符文定向重铸（D4am，**唯一必达**） | ✅ | `src/game/runes.ts`：`MAX_REFORGE_COUNT = 5`、`REFORGE_MULTIPLIERS = [1.0, 1.25, 1.5, 1.75, 2.0]`、`RUNE_DUST_BY_GRADE = {1:1, 2:2, 3:5, 4:12, 5:30, 6:70}`、`reforgeCost / reforgeRuneSub / runeDismantleDust / runeReforgeCount / runeIsLocked`；`store.ts`：`reforgeRune / dismantleRune / dismantleLowRunes`（已装备或锁定不可出售 / 分解，锁定不被批量清理；批量仅未装备未锁定的 1~3★；4★+ 单件需二次确认）；`RuneDetailModal.tsx`（副属性行 `rune-reforge-sub-{i}` 选中、重铸区 `rune-reforge-count / rune-reforge-dust / rune-reforge-btn`、`rune-lock-toggle`、`rune-dismantle`、`rune-sell` 锁定禁用）；`RunesScreen.tsx`（`rune-dust`、`rune-dismantle-low` 一键分解 ≤3★ + 二次确认）；`RuneCard.tsx`（`.is-locked` 与「锁」/「铸N」标记）；`RewardList.tsx` 支持 `runeDust` | `tests/w3.test.ts` 10 项（纯函数 4 + store 6）+ e2e 第 19 步 |
| W3-3 无尽爬塔 30 层 | ✅ | `src/data/tower.ts`（`towerFloorReward` 公式、`WEEKLY_SCORE_TIERS`、`WEEKLY_BOSS`、`weeklyWaves`）、`src/data/towerFloors.ts`（30 层波次，独立懒加载 chunk）、`src/game/battle/defs.ts`（`getBattleDef(mode, id)` 注册表：story / dungeon / tower / weekly）、`store.ts`：`resolveBattleRewards` 支持 `mode: 'tower'`（不耗体力、不产符文 / 狗粮、发金币 / 粉尘 / 灵露 / 经验、每层首通 + 每周首次通关发奖、`bestFloor / weekCleared / stats.towerClears`、跨周 `freshTower` 重置、非法层抛错、`sweep` 不支持）、`isTowerFloorUnlocked`；`AdventureScreen.tsx` 第三页签「星塔」（`adv-tab-tower`、30 格 `tower-floor-{n}`、单层详情与 `tower-start`、`weekly-panel`）；`HomeScreen.tsx` 快捷入口 `quick-tower` | `tests/w3.test.ts` 12 项（store 6 + 注册表 / 数据完整性 3 + 难度曲线 3）+ e2e 第 17 步 |
| W3-4 塔顶周常计分关 | ✅ | `store.ts`：`resolveWeeklyScore(score)`（按最高分自动补发新档位奖励、不重发、非法分数按 0、跨周 `freshWeekly` 重置）、`weeklyView`、`resolveBattleRewards` 对 `weekly` 返回 null；`BattleScreen.tsx`：`scoreMode` 结算（`weeklyDamageScore(engine)` 统计敌方承伤合计、`WEEKLY_MAX_TURNS = 40` 次行动 ≈ 8 回合限时、超时 `timedOut` 显示「8 回合限时结束」、结果面板 `result-score-box` / `result-weekly` / `result-best-score`）；`AdventureScreen.tsx` 周常面板（未解锁显示 `weekly-locate`，解锁显示 `weekly-best` / `weekly-tiers` / `weekly-start`） | `tests/w3.test.ts` 5 项（store 3 + 周常模拟 2：中位分 ADVANCED 5823 / MIDGAME 31271 / GRADUATE 55501）+ e2e 第 18 步 |
| W3-5 7 日累计签到 | ✅ | `src/data/checkin.ts`（`CHECKIN_REWARDS` 7 天：金币 / 体力 / 灵露，第 5~7 天含符文粉尘 20 / 30 / 50，**无卷轴与钻石**）；`store.ts`：`GameData.checkin { lastDate, totalDays, claimed[] }`、`claimCheckin()`（本地日期同日不可重复、断签不清零、连领 7 天后不可再领）、`checkinView`；`src/modals/CheckinModal.tsx`（`checkin-modal / checkin-progress / checkin-day-{n} / checkin-claim`）；`HomeScreen.tsx` 快捷入口 `quick-checkin` + 红点 `quick-badge` | `tests/w3.test.ts` 4 项 + e2e 第 16 步 |
| W3-6 行动条冷却数字 | ✅ | `BattleScreen.tsx` 行动条单位角标改为剩余冷却回合数字（`to-cd` / `to-cd-num`，`battle-to-cd-{id}`，红色角标）；`src/styles/w3.css` `.to-chip .to-cd` | e2e 第 18 步断言数字匹配 `/^[1-9]\d*$/` |

### 1.4 W4「冻结」逐项对照（计划 W4-1 ~ W4-5，只修不增）

> 详细记录见 `docs/W4_FREEZE_REPORT.md`；美术 gate 见 `docs/W4_ART_GATE.md`；内测口径见 `docs/INTERNAL_TEST_CRITERIA.md`。

| 计划事项 | 状态 | 落点（文件） | 验证方式 |
| --- | --- | --- | --- |
| W4-1 修 flaky（D1） | ✅ | `scripts/e2e.mjs` 第 25 步「刷新页面：本地存档保留进度」：根因是 `monsters >= 15` 把随机狗粮收益写成硬下界（保底仅初始 4 + 首十连 10 = 14）；改为刷新前后快照对比（monsters / gold / cleared / name / onboarded），并用 `load` + `waitState` 等待，无新增固定 sleep | `npm run e2e` 29/29（连续两次 `verify:all` 全绿） |
| W4-2 全量回归（D1–D2） | ✅（自动化）/ ⏳ 跨日窗口 | typecheck、147 单测（W4 当时；后续迭代后当前 154，新增 `tests/w4.test.ts` 6 项）、build、budget:strict 9 项 PASS、e2e 29/29、离线 8/8；本日连续两次 `npm run verify:all` 全绿；**跨自然日 ≥2 天回归窗口待负责人安排确认** | 见 §1.5 质量现状与 `docs/W4_FREEZE_REPORT.md` §3 |
| W4-3 美术正式 gate（D3） | ⛔ 不通过（原型未就绪） | 仓库无 `sprites-hd.json` / 48×48 原型；`FrameOp` 仅 `dx/dy/patch`；四项标准无法全部验证。按停止线记「不过、不延期」，维持 16~20px 占位像素画，不扩量 | `docs/W4_ART_GATE.md` |
| W4-4 PWA 离线 + SW 版本提示（D4am） | ✅（自动化）/ ⏳ 真机人工 | `public/sw.js`（`SW_BUILD` 占位符）、`vite.config.ts`（构建时注入 `BUILD_HASH` 到 `dist/sw.js`）、`src/game/swUpdate.ts`、`src/components/SwUpdatePrompt.tsx`（`sw-update-prompt` / `sw-update-reload`）、`src/main.tsx`（`hadController` 判定 + `controllerchange` + 回前台 `reg.update()`）、`scripts/e2e-offline.mjs` 第 7 步模拟发版更新；**真机 PWA 安装 / 离线 / 更新提示人工验收待负责人安排** | `npm run e2e:offline` 8/8 |
| N6 内测口径（D4pm） | ✅ | `docs/INTERNAL_TEST_CRITERIA.md`：对象 / 人数（8~12，含 ≥3 新玩家）/ 渠道（HTTPS 静态托管 + 邀请制内测群 + 导出诊断自愿）/ 回收内容（定量 + 定性）/ 6 条停测条件、P0/P1/P2 时限、回滚上一版 `dist/` 与 SW 刷新流程 | 文档评审 |
| W4-5 缓冲余量项（D5） | ✅ | 生涯统计：`src/game/career.ts`（只读 `careerStatsView`，不新增存档字段）+ `SettingsModal.tsx` 折叠面板（`career-toggle` / `career-panel` / `career-*`）+ e2e 设置步骤数据比对与截图 `20b-career.png`；合成器场景：`src/audio/sfx.ts` `MUSIC_SCENES` 5 场景（零音频文件）+ `App.tsx` 按屏幕 / 页签切换 + `startMusic` 按场景小节调度 | `tests/w4.test.ts` 6 项 + `npm run verify:all` 全绿 |
| 待人工 / 日历门禁 | ✅ 基本关闭（真机 PWA 延后） | 2026-12-21 更新：W2 真人试玩 ✅ 已关闭（2026-12-19，2 名玩家、无明显卡点；低于 ≥3 名口径缺口 1 名，负责人确认按现有结果关闭，见 `docs/W2_PLAYTEST.md`）；跨日 ≥2 天回归窗口 ✅ 已满足（12-18 两次 + 12-21 一次 `verify:all` 全绿）；真机 PWA 安装验收 ⏸ 延后（负责人决定，发正式对外内测包前补）；美术 gate 维持不过 | 见 `docs/W4_FREEZE_REPORT.md` §8 |

### 1.5 质量现状（实测数字）

| 项目 | 结果 |
| --- | --- |
| 类型检查 | `tsc --noEmit` 通过 |
| 单元测试 | **249 / 249**（24 个文件：battle 16、sprites 10、systems 17、content 11、progression 7、migration 24、telemetry 8、runes 6、gacha 7、balance 4、tutorial 7、readability 2、w3 31、w4 6、p1 13、skills 8、hd 10、acceptance 4、rewards 5、teams 6、bonds 5、server 5、cloud 4、**contract 28**） |
| E2E | **32 / 32**（`scripts/e2e.mjs`，Playwright + vite preview 4173；第 8 步「新内容：第 4/6 章解锁与秘境 11~15 层」含第 6 章入口与 6-1~6-4 断言；第 11 步灵兽详情含**技能升级断言（扣 6000 金币、`skillLv.chiyan_s1 = 2`、`Lv.2/3` 标签、截图 `12b-skill-upgrade.png`）**；**第 12 步「星契契约 × 觉醒」签订 / 切换 / 重置 + 技能描述同步 + 觉醒光环演出（截图 `12c-awaken.png`）**；**第 22 步「P1 契约本」每日 3 次 / 每次 8 体力 / 产出契约石（截图 `16n-stone-stage.png`）**；设置步骤含省电模式断言与动态 `/29`、生涯 `/24 关`；埋点步骤为第 30 步） |
| 离线验收 | **8 / 8**（`scripts/e2e-offline.mjs`，`context.setOffline(true)`；W4 新增「新版本发布：SW 更新激活并显示刷新提示」） |
| 体积预算（gzip / raw，fail 模式） | **上限 2026-12-28 再放宽：首屏 JS 200 KB / 首屏 JS+CSS 250 KB / 全部 JS 280 KB**；当前：首屏 JS **126.1/200 KB（余 73.9 KB）** · 首屏 JS+CSS 146.0/250 KB · 全部 JS **195.4/280 KB（余 84.6 KB）** · CSS 19.9/32 KB · 最大懒加载 chunk 27.3/60 KB（ModalHost） · 单图 194.4/250 KB · 图片总量 600.7/800 KB · `sprites.json` 47.6/60 KB · woff2 600.4/700 KB —— 9 项全部 PASS；另 `sprites-hd.json` 4.6/80 KB（raw，不在 budget.json 的 9 项内，由 `tests/hd.test.ts` 断言 ≤80 KB） |
| 构建产物 | `dist/` 含 `index.html`、`assets/*`（2 woff2、4 webp、各屏幕与弹窗懒加载 JS、`vendor`、入口 JS/CSS、音频合成器 / 灵兽档案 / `sprites-hd` 等懒加载 chunk）、`sw.js`（已注入构建哈希）、`sw-manifest.json`（29 条） |
| CI | GitHub Actions：`npm ci → typecheck → test → build → budget:strict → playwright install --with-deps chromium → e2e → e2e:offline`，push / PR 到 `main` 自动触发，归档 `preview/e2e` 与 `dist/sw-manifest.json`；最近已知 run（`09e52fc`，P1 技能升级 + 首屏瘦身 + 预算放宽）为 success，HD 原型推送后以 Actions 最近一次为准 |

### 1.6 与计划的偏差 / 额外补充（接手时请知悉）

1. **E2E 仍是一个 context 顺序跑完（W1 22 步 → W2 25 步 → W3/W4 29 步 → P1 30 步）**（计划写「每用例新 context」）：因为步骤间共享同一份存档进度（引导→战斗→升星→刷新保留…），拆 context 会失去连贯性；离线脚本用独立 context。失败时截图 `preview/e2e/FAIL-<n>.png`（离线为 `OFFLINE-FAIL-<n>.png`）。
2. **固定 sleep 已改为轮询**：`waitForSelector / waitForFunction / waitToast / waitState`，只保留 `settleFrames()`（等两帧渲染）用于截图前稳定。
3. **E2E 新增了计划外但很有价值的两步**：第 24 步「导出诊断 / 导出存档 / 导入存档（还原 + 拒绝高版本）」、第 28 步「埋点漏斗顺序 + 统一字段 + 无昵称 + 错误日志为空」（P1 在第 20 步插入「资源本」后，埋点步骤由第 27 步顺延为第 28 步）。
4. **发现并修复了一个真实离线 bug**：vite preview 的静态资源带 `Vary: Origin`，SW 预缓存请求无 `Origin` 头而页面 `crossorigin` 模块脚本有 → `caches.match(req)` 全部 miss、断网 504。修复：`public/sw.js` 所有 `caches.match` 加 `{ ignoreVary: true }`（资源 URL 已含构建哈希，忽略 Vary 安全）。**以后改 SW 务必保留 `ignoreVary`。**
5. **CI 里的预算步骤已转 fail**（W2 D5）：`budget.json` `enforce: true`，CI 用 `npm run budget:strict`，超限退出码 1 阻断流水线。
6. **W2 数值微调实际改了 3 处**（计划写「只 2 处」）：除 2-4 与 13 层外，还压了 1-4 的波次（W2-5 要求 1-4 平均回合 ≤22，原 32.7 回合，仅靠断言无法达标）。三处均以断言闸门校准后冻结，实测值见 §1.2。
7. **W2-2 的 13 层调参比计划更深**：仅把 BOSS 6★→5★ 仍只有 31%，最终同时微调了两名随从（玄甲鲸卫 5★ Lv.26、青鸾 5★ Lv.28），W2 当时实测 51%。14 层当时未改（54%），当前平均 166.6 回合 / 超时 10 次，仅满足「14≥13」，若动 14 层需重新校准。
8. **W2-5 空槽引导条放在符文槽上方**（而不是下方）：截图核对时发现放在 6 个槽位下方会在 390×844 视口落到折叠线以下，「前往符文背包」按钮看不到；已上移到「符文（x/6）」标题与槽位网格之间，并去掉重复的 toast。
9. **W2 引导链不阻塞操作**：引导卡只是首页顶部的提示卡，不强制模态、不锁导航（e2e 第 1 步与老流程不受影响）；「跳过」写入 `tutorialSkipped` 后不再显示。
10. **W2 D5am 真人试玩已关闭（人数缺口 1 名）**：2026-12-19 试玩 **2 名**玩家，负责人反馈「没有明显卡点」（卡点 ≤1 达标）；口径要求 ≥3 名新玩家，**缺口 1 名**，负责人 2026-12-21 确认按现有结果关闭，记录见 `docs/W2_PLAYTEST.md`（未提供逐人机型 / 耗时明细，已如实注明）。
11. **仓库是公开的**，`.workbuddy-ai/`（会议过程、记忆日志）与 `docs/ROADMAP_REVIEW.md` 已随仓库公开。如不希望公开内部讨论记录，需另行处理（见 §6）。
12. **`resolveBattleRewards` 对 `weekly` 返回 null**：周常计分关走独立 `resolveWeeklyScore`，不经过普通关卡结算（后者只处理 story / dungeon / tower），避免把周常当普通关卡发首通 / 星级奖励。
13. **周常限时在 `BattleScreen.runLoop` 判定**（`engine.turnCount >= maxActions` 时 `finishBattle(false, …, true)`，`timedOut=true`），引擎本身不感知限时；`maxActions` 由 `BattleDef` 下发（周常 `WEEKLY_MAX_TURNS = 40` 次行动 ≈ 8 回合）。
14. **`tower.ts` / `towerFloors.ts` 拆分**：30 层波次数据较重，单独放 `towerFloors.ts` 只由懒加载页面与战斗定义引用，避免首屏包膨胀（W3 时首屏 JS 119.3/125 KB，余 5.7 KB；后续迭代后 120.1/125 KB，余 4.9 KB）。
15. **`CONTENT_VERSION` 由 `'1'` 升到 `'2'`**（`vite.config.ts`；W3 新增星塔 / 签到 / 周常 / 重铸）；**2026-12-18 后续迭代（`57e2892`）因内容/数值改动再次升到 `'3'`**（任务排序、掉率、护盾上限与系数、可读性/属性面板）；**2026-12-21 P1 第一批（资源本 + 省电模式）升到 `'4'`**，**2026-12-21 P1 内容扩容第一批（2 套新符文 + 4 只新灵兽 + 第 6 章）升到 `'5'`**，**2026-12-23 P1 技能升级升到 `'6'`**，构建常量与诊断中当前内容版本为 `'7'`（2026-12-25 试玩修复）；此后 `'8'`（闭环验收）→ `'9'`（体验优化第一批）→ `'10'`（第二批 + 轻后端）→ **`'11'`（2026-12-28 星契契约 × 觉醒）**。
16. **星塔与周常数值（`tests/w3.test.ts`，n=20 固定种子）**：星塔 STARTER 1/3/5F 100%；MIDGAME 11F 100% / 30F 0%；GRADUATE 26F 100% / 30F 65%；周常中位分 ADVANCED 5823 / MIDGAME 31271 / GRADUATE 55501（毕业队中位达四档 50000、中后期队达三档 30000）。
17. **W4-1 flaky 的真正根因在测试而非产品**：刷新步骤之前没有任何必得狗粮的保证，初始 4 只 + 首十连 10 只 = 14 只是硬下界，1-1 战斗 / 扫荡掉落的狗粮是随机 `fodderDrops`，原 `monsters >= 15` 必然偶发失败；改为刷新前后快照比对后不再依赖随机收益，也没有加固定 sleep。
18. **SW 更新检测靠构建哈希注入**：`public/sw.js` 是静态文件，只改资源或清单时浏览器无法发现 `sw.js` 变化；W4 在 `public/sw.js` 放 `const SW_BUILD = '__STARBOND_BUILD_HASH__';`，由 `vite.config.ts` 的 `swManifestPlugin.closeBundle` 把 `dist/sw.js` 的占位符替换成 `BUILD_HASH`（找不到占位符直接构建失败）；`public/sw.js` 源码里的占位符必须保留，不能手动改成固定值。
19. **新版本刷新提示不误弹首次安装**：`main.tsx` 在页面加载时记录 `hadController`，只有原本已有 controller 的页面收到 `controllerchange`（或注册时已有 `reg.waiting`）才显示 `SwUpdatePrompt`；首次安装由 `clients.claim()` 触发的 `controllerchange` 不提示。切回前台时 `reg.update()` 主动检查；提示条 `data-testid="sw-update-prompt"`，刷新按钮 `data-testid="sw-update-reload"`。
20. **W4-3 美术正式 gate 结论是「不通过（原型未就绪）」**：无 HD 原型 / `sprites-hd.json` / `FrameOp.over`，按停止线记不过、不延期，维持 16~20px 占位像素画；记录见 `docs/W4_ART_GATE.md`。
21. **W4-5 余量项不碰存档 schema**：生涯统计 `careerStatsView` 只读现有字段（不新增持久化字段，`CURRENT_SAVE_VERSION` 仍为 2）；合成器场景变体只改 WebAudio 参数（速度 / 移调 / 波形 / 音量），仍零音频文件。后续迭代新增样式与脚本后，首屏 JS 余量为 **4.9 KB（120.1/125）**。
22. **W4 未关闭的只有人工 / 日历门禁**：真机 PWA 安装 + 离线 + 更新提示、W2 D5am 真人试玩、跨日 ≥2 天回归窗口；自动化 `verify:all` 本日已连续两次全绿，记录见 `docs/W4_FREEZE_REPORT.md` §8。
23. **任务排序只处理当前页签**：`sortMissionViews` 只把 `complete && !claimed` 的条目稳定提到最前，其余保持原顺序；`MissionsModal` 对任务 / 每日 / 成就三个页签分别调用，不改页签顺序、不改数据定义顺序。单测 3 项（`tests/systems.test.ts`）与 E2E 三页签断言均已覆盖。
24. **自动战斗状态复用已有存档字段**：`BattleScreen.toggleAuto` 调用 `useGame.getState().updateSettings({ autoBattle: next })`，挂载时继续从 `settings.autoBattle` 初始化；没有新增存档字段，也不升 `CURRENT_SAVE_VERSION`。E2E 覆盖：开启后再次挑战保留、关闭后新战斗保持关闭、跨战斗（星塔→周常）保留、战斗中开关双向写回 settings。
25. **出场怪物聚合逻辑抽为纯函数**：`previewEnemies(waves)` 在 `src/data/stages.ts`；遍历全部波次按 `speciesId` 去重，同种按星级优先、星级相同再比等级保留最高规格，`boss` 取逻辑或；`AdventureScreen.tsx` 的 `EnemyPreview` 仅渲染聚合结果（`data-testid="enemy-preview"` / `.enemy-chip`），不再按波次分组。`tests/content.test.ts` 校验 1-1 与 1-4 聚合结果和合成用例，E2E 校验 1-1 为 3 个 chip 且不含「第1波」。
26. **灵兽掉率按关卡类型统一**：故事模式普通关（x-1/x-2/x-3）`fodderChance = 0.05`，BOSS 关（x-4，含 `boss: true` 波次，内容扩容后共 6 关）`fodderChance = 0.10`；符文秘境层没有 `fodderDrops / fodderChance` 字段，未改动。内容测试遍历全部 24 关并断言 BOSS 关数量为 6；E2E 校验 1-1 详情面板显示「灵兽 5%」。
27. **护盾上限与 8 技能校准**：
   - `src/game/constants.ts` 新增 `SHIELD_MAX_HP_RATIO = 0.5`（目标最大生命 50%）；`engine.ts` 的 `applyShield` 计算 `cap = round(maxHp × 0.5)`，已有护盾 + 新护盾超过上限时只补到上限（不会叠超）。
   - 最终护盾系数（`src/data/species.ts`，描述已同步标注「上限为目标生命50%」）：`longji_s2` 9%生命+28%攻击、`yaoguang_s2` 9%+25%、`shuangjing_s2` 15%+50%、`xuanjia_s3` 10%+35%、`linghua_s2` 5%+25%、`rongyan_s2` 12%+25%、`guangtuan_s2` 10%+30%、`paopao_s2` 9%生命（无攻击项）。
   - `tests/content.test.ts` 建立 8 技能期望表，逐项校验 `hpPct / atkPct`、描述中的系数文本与 50% 上限文案；以后调系数必须三处同步（数据、描述、测试期望表）。
   - 校准记录：只加 50% 上限时进阶队 2-4 胜率降到约 20%、秘境 13 层升到约 70%；逐步下调/校准上述系数后，`tests/balance.test.ts` 4 项全部通过（当前实测见 §1.2）。`tests/battle.test.ts` 新增「两名友方各 400 护盾在 1000 生命下均被截断到 500」用例。
28. **可读性与属性面板（同一提交 `57e2892`）**：
   - 字号：`global.css` 的 `.fs10` 提到 11px、`.fs11` 提到 12px，`.t-muted/.t-dim` 提亮；顶栏资源数值改用中文像素字体 12px，体力倒计时 `.res-timer` 11px 且体力槽 `flex: 1.55`；各系统徽标 / 计数 / 引导进度 / 符文等级 / 队长标记等 7~10px 小字统一提升到 11~12px（`convenience.css`、`systems.css`、`tutorial.css`、`w3.css`、`global.css`、`TopBar.tsx`、`RuneDetailModal.tsx`、`TeamModal.tsx`）。
   - 属性面板：`stats.ts` 新增 `computeBaseStats(species, star, level)`（不含符文与套装的基础面板）；`MonsterDetailModal.tsx` 展示「基础（白）+ 附加（绿）」，有正向差值才显示 `+...`，四舍五入为 0 不显示；吸血 / 暴走 / 反击按 `0% + X%` 展示；关键 `data-testid`：`stat-legend`、`monster-stats`、`stat-add-{属性名}`；`.stat-cell .v` 统一中文像素字体 12px。
29. **新增代码后的体积实测**：首屏 JS 120.1/125 KB（余 4.9 KB）、首屏 JS+CSS 138.6/155 KB、全部 JS 169.1/180 KB、最大懒加载 chunk 17.7/60 KB；首屏余量比 W4 又少 0.3 KB，后续新增首屏逻辑务必先看 `npm run budget`。
30. **2026-12-18 全量回归**：`npm run verify` 全绿（typecheck / 154 单测 / build / budget 9 项 PASS）；`npm run e2e` 29/29；`npm run e2e:offline` 8/8。
31. **资源本用独立 `sweepResource(runs)` action，不扩 `BattleMode`**：`BattleMode` 仍为 `story | dungeon | tower | weekly`，资源本不进入 `BattleScreen` / `getBattleDef` / `resolveBattleRewards`（避免改动战斗注册表、埋点 mode 与周常结算分支）；`SweepMode = BattleMode | 'resource'` 仅用于扫荡弹窗与 `uiStore.sweepModal`。数据在 `src/data/resource.ts`（单个 `RESOURCE_STAGE`：5 体力 / 每日 3 次 / 1-4 解锁 / 金币 600~760 / 灵兽经验 320 / 星契师经验 48 / 小灵露 1~2 / 中灵露 25% / 大灵露 5%，无符文与狗粮字段）；奖励滚动在 `progression.ts` 的 `rollResourceRewards`，结算在 `store.ts` 的 `applyResourceWinToDraft`。
32. **资源本每日次数用 `DailyCounters.resourceRuns`**：带默认值的可选字段，`emptyDaily` 初始 0，旧档由 `mergePersisted` 的 `{ ...current.daily.counters, ...p.daily?.counters }` 自动补 0，**不升存档版本**；跨日随 `freshDaily` 重置。`SweepOutcome.reason` 新增 `'limit'`（今日次数用完）；扫荡弹窗对资源本只提供 ×1 / ×2 / ×3（受今日剩余次数限制），用满后按钮禁用。资源本不写 `battle_win` / `battle_start` 埋点（不新增事件，13 事件口径不变）。
33. **省电模式走 `settings.powerSave` 可选字段，不升存档版本**：`Settings` 新增必填字段 `powerSave: boolean`，`createInitialState` 默认 `false`，`mergePersisted` 对旧档缺失 / 非布尔值回退 `false`（`{...current.settings, ...persisted}` 不会把旧档字段丢掉）。`src/game/powerSave.ts` 维护状态、切换 `<html class="power-save">` 并通知订阅者；`a11y.css` 用 `html.power-save *` 规则压缩动画 / 过渡（与 `prefers-reduced-motion` 同效，保留动画事件完成时机）；`ui.tsx` 的 `Sprite` 用 `useSyncExternalStore` 订阅，开启后不启动帧循环定时器（只显示首帧）；`App.tsx` 在 `powerSave` 变化时调用 `setPowerSave`。设置页「显示 → 省电模式」开关 `toggle-power-save`。
34. **资源本数值与「每体力产出不超秘境」约束**：`tests/p1.test.ts` 断言资源本每体力金币 / 灵兽经验 / 星契师经验 ≤ 秘境 15 层的每体力产出（按 `DUNGEON_FLOORS` 全层取最大）；资源本每体力金币约 136（秘境 1 层约 80、15 层约 300），定位是「缺金币 / 灵露时用体力换资源」而非替代符文秘境（不产符文、不产灵兽）。每日 3 次 × 5 体力 = 每日最多 15 体力，不新增体力出口。
35. **P1 第一批后体积与回归（历史基线，已被 §1.9 覆盖）**：当时首屏 JS 120.8/125 KB（余 4.2 KB）、首屏 JS+CSS 139.4/155 KB、全部 JS 170.7/180 KB、CSS 18.6/32 KB、最大懒加载 chunk 17.9/60 KB —— 9 项 PASS；`npm run verify:all` 全绿（167 单测 / 15 文件、e2e 30/30、离线 8/8）。首屏余量仅 4.2 KB，新页面 / 重数据放懒加载 chunk。
36. **内容扩容第一批后的体积与回归**：首屏 JS **123.7/125 KB（余 1.3 KB）**、首屏 JS+CSS 142.3/155 KB、全部 JS 173.6/180 KB、CSS 18.6/32 KB、最大懒加载 chunk 17.9/60 KB、单图 194.4/250 KB、图片总量 600.7/800 KB、`sprites.json` 47.6/60 KB、woff2 600.4/700 KB —— 9 项 PASS；`npm run verify:all` 全绿（**169 单测 / 15 文件**、e2e 30/30、离线 8/8）。首屏增量约 2.9 KB 来自 `species.ts` 4 只新灵兽（含 3 技能与队长技）、`stages.ts` 第 6 章 4 关与 `STORY_RUNE_SETS[6]`、`runes.ts` 2 套新符文、`collection.ts` / `achievements.ts` 新档位；`sprites.json` 44.6→47.6 KB 为 4 套立绘 + 攻击关键帧。**首屏余量只剩 1.3 KB，下批内容/功能必须先拆懒加载或压缩首屏数据。**（该问题已在 §1.10 通过首屏瘦身解决：首屏 121.0 KB，余 19.0 KB。）
37. **内容扩容联动清单（下次再加灵兽 / 章节 / 符文照此办理）**：① `src/data/species.ts` 加物种（`spriteSize`、`leader`、3 技能；**不再写 `lore` 字段，档案文本追加到 `src/data/lore.ts`**；护盾技能要在 `tests/content.test.ts` 期望表登记 hpPct/atkPct 且描述含「自身X%生命」「+Y%攻击」「上限为目标生命50%」）；② `scripts/build_sprites.py` 加立绘（`sprites["id"]`，可用 `sym()` 镜像与 `overlay()` 叠加）、`SPECIES_ELEMENT`、`ATTACK_KEYFRAMES` 7×7 手绘补丁（29 只互不重复、≥12 像素、轮廓外新增 ≥6 像素、首尾归位）、`WIDTHS`，跑 `python scripts/build_sprites.py` 重新生成 `src/art/sprites.json` 与 `preview/*.png`；③ `src/data/stages.ts` 加章节 / 关卡并更新 `STORY_RUNE_SETS`；④ `src/data/collection.ts` 与 `achievements.ts` 补里程碑 / 成就（**旧 id 与阈值保留**，只改描述口径，避免旧档已领取记录失效）；⑤ `tests/content.test.ts`（`NEW_SPECIES_IDS`、长度 29/24/6、`NEW_RUNE_SETS`、入关断言、平衡冒烟阈值）、`tests/sprites.test.ts`、`tests/w4.test.ts`（`stagesTotal / speciesTotal`）、`tests/systems.test.ts`（新成就/图鉴 `complete === false`）、`scripts/e2e.mjs`（第 8 步第 6 章入口与 `/29`、`/24 关`）；⑥ `vite.config.ts` `CONTENT_VERSION` +1；⑦ `npm run verify:all` + 目检 `preview/sprites.png` 与 `preview/e2e/08d2-chapter6.png`。
38. **新符文套装只进第 6 章、不进秘境**：`STORY_RUNE_SETS[6] = ['breaker','breaker','aegis','aegis','fatal','blade','violent','vampire']`（列表重复即权重，新套装占本章掉落 50%）；`DUNGEON_FLOORS` 的 `ALL_SETS` 仍为旧 9 套，因此秘境 1~15 层全部不掉新套装——**不要顺手把新套装加进 `ALL_SETS`**，否则会打破 `tests/content.test.ts` 固定种子冒烟与「避开秘境 1~11 层」约束。新套装只使用 `SetBonus` 现有 11 字段（`breaker`：atkPct/critRate/critDmg；`aegis`：hpPct/res/defPct），未扩引擎。
39. **5★ 卡池由 6 只变 7 只（稀释）**：`SUMMON_POOL` 由 `speciesByRarity` 动态生成，新增 5★ 鲲鹏后 5★ 池 6→7、4★ 7→9、3★ 6→7，属于 `docs/ROADMAP_REVIEW.md` D6 已认可的稀释；`tests/gacha.test.ts` 与 `tests/content.test.ts` 的召唤池断言按 `SPECIES_LIST` 动态计算，未硬编码数量。第 6 章 4 关全部为 3 波 5★ Lv.28~30（6-4 BOSS 鲲鹏 Lv.30），毕业队实测胜率 6-1 100% / 6-2 80% / 6-3 30% / 6-4 10%，已写入 `tests/content.test.ts` 平衡冒烟断言（`r61 ≥ 0.6`、`r62 ≥ 0.4`、`r63 ≤ 0.6`、`r64 ≤ 0.5`、`r64 ≤ r63`）。
40. **技能升级只放大「数值类」效果，不动结构类参数**：`src/game/skills.ts` 的 `scaleSkillEffects(effects, level)` 仅放大 `damage.mult`（保留 2 位小数）、`heal.atkPct / hpPct`（4 位小数）/ `flat`（取整）、`shield.atkPct / hpPct`（4 位小数）、`status.chance`（`min(1, r4(chance * factor))`）；**不修改** `cooldown / turns / hits / ignoreDef / bonusMissingHp / lifesteal / reduceAtb / atb delta / cleanse / strip / buff` 等。每级增益 `SKILL_LEVEL_GAIN = 0.08`（`skillLevelFactor(level) = 1 + 0.08 * (level - 1)`，Lv.5 = 1.32×）；星级上限 `maxSkillLevelForStar(star) = clamp(star - 1, 1, 5)`（2★=1、3★=2、4★=3、5★=4、6★=5）；升级消耗 `skillUpgradeCost(star, cur) = 1500 * cur * max(2, star)`（4★ Lv.1→2 6000、Lv.2→3 12000；5★ Lv.3→4 22500；6★ Lv.4→5 36000），达上限返回 `null`。描述模板 `describeEffects`：Lv.1 原样返回 `skill.desc`（`scaleSkill(skill, 1) === skill` 引用相等）；Lv.2+ 按模板重建（`pctText(ratio)` 返回不含 `%` 的数字串，模板自行加 `%`，测试断言描述不含 `%%`）；`tests/skills.test.ts` 遍历全部 81 个技能（23 只 ×3 + 6 只 ×2）校验 Lv.2 / Lv.5 描述合法。
41. **技能等级存档与战斗接入**：`Monster.skillLv?: Record<string, number>`（技能 id → 等级），缺省 1，`skillLevelOf` 读取时夹紧 1~5（非法值 / 非数字回退 1），**不升 `CURRENT_SAVE_VERSION`**（仍为 2），旧档走 `mergePersisted` 后 `skillLv === undefined` 仍可正常升级；store 新增 `upgradeSkill(monsterId, skillId)`（校验灵兽 / 技能存在、星级上限、金币足够，扣金币并写入等级，返回 `{ level, cost } | null`）。`buildAllyUnits` 用 `scaleSkill(sk, skillLevelOf(m, sk.id))` 生成我方技能，`buildEnemyUnit` 仍用 `sp.skills`（敌方恒为 Lv.1）。**平衡影响**：Lv.1 基线完全不变（`balance.test.ts`、`content.test.ts` 平衡冒烟数字不动）；毕业队满技能（各技能升至星级上限）后 6-4 由 10%→100%、5-4 由 0%→90%、6-3 由 30%→90%（n=20；0.06 增益时 6-4 90% / 5-4 55%，最终选 0.08），端到端断言见 `tests/skills.test.ts`（n=10：`r61Max ≥ 0.8`、`r64Max ≥ 0.6`、`r64Max > r64Base`）。
42. **首屏瘦身三项（为技能升级腾预算，净效果 123.7 → 121.0 KB）**：① 音频合成器懒加载——首屏组件（`ui.tsx / TopBar / BottomNav / Overlays / App`）改从 `src/audio/sfxBridge.ts` 导入 `playSfx / setMusicScene / startMusic / unlockAudio`（轻转发层，首次调用时 `import('./sfx')` 动态加载并缓存 `mod` / `loading`，加载前的调用排队转发；`SfxName / MusicScene` 只用 `import type`）；懒加载模块（screens / modals）仍直接用 `../audio/sfx`，`tests/w4.test.ts` 仍直接 import `MUSIC_SCENES / setMusicScene`；② `Onboarding` 改 `React.lazy` + `<Suspense fallback={null}>`；③ 29 条灵兽档案 `lore` 从 `src/data/species.ts` 拆到 `src/data/lore.ts`（`SPECIES_LORE` + `loreOf(speciesId)`，只被懒加载模块引用；`Species.lore` 改为可选），`CollectionModal / GachaModal / MonsterDetailModal / SummonScreen` 改用 `loreOf(sp.id)`。首屏拆包中间态：仅拆音频 122.2 → 加技能升级 123.4 → 再拆 lore 121.0 KB（gzip）。**新增灵兽时不要再往 `species.ts` 写 `lore`。**
43. **技能升级后的体积与回归**：首屏 JS **121.0/140 KB（余 19.0 KB）**、首屏 JS+CSS 139.5/170 KB、全部 JS **177.0/200 KB（余 23.0 KB）**、CSS 18.6/32 KB、最大懒加载 chunk 18.3/60 KB、单图 194.4/250 KB、图片总量 600.7/800 KB、`sprites.json` 47.6/60 KB、woff2 600.4/700 KB —— 9 项 PASS；`npm run verify:all` 全绿（**177 单测 / 16 文件**、e2e 30/30、离线 8/8）。`skills.ts` 被 `units.ts`（store 首屏链）与 `MonsterDetailModal` 引用，进入首屏 chunk（约 +1.2 KB gzip）；`data/lore.ts` 进入懒加载 chunk；SW 预缓存条数 25 → 28。**全部 JS 余量只剩 3.0 KB，首屏余量 4.0 KB，下一批新增前先评估。**（同日负责人决定放宽预算上限：首屏 JS 125→140、首屏 JS+CSS 155→170、全部 JS 180→200，放宽后首屏余 19.0 KB、全部 JS 余 23.0 KB；后续优化时再收紧。）
44. **技能升级 UI 与 e2e**：`MonsterDetailModal.tsx` 技能区标题行带提示「升级消耗金币，技能上限随星级解锁」；每个技能 `data-testid="skill-item-${i}"`、等级标签 `skill-lv-${i}`（`<Tag color={lv > 1 ? 'gold' : 'dark'}>Lv.{lv}/{cap}</Tag>`）、描述用 `skillDescAt(sk, lv)`、可升级时按钮 `skill-up-${i}`（`Btn size="xs" variant="gold" sfx={null}`，金币不足禁用，成功 toast `${sk.name} 升至 Lv.${res.level}（-${formatNum(res.cost)} 金币）` + `playSfx('upgrade')`，失败 toast「金币不足，无法升级技能」/「已达当前星级的技能上限」）、达上限显示 `skill-cap-${i}`（5 级「已满级」/ 否则「已达 {star}★ 技能上限 Lv.{cap}，升星后上限提升」）。e2e 第 11 步（步骤名不变，仍 30 步）在「一键配装」后校验：金币不足先补到 20000、初始 `chiyan_s1` 为 Lv.1、点击 `skill-up-0` 后 toast 含「升至 Lv.2」、`skillLv.chiyan_s1 === 2`、金币恰减 6000、`skill-lv-0` 文案含 `Lv.2/3`，截图 `preview/e2e/12b-skill-upgrade.png`。
45. **预算放宽（2026-12-23 负责人决定）**：负责人指示「首屏可以增加余量，后续优化时再考虑收紧」→ `budget.json` 三项上限放宽：`firstScreenJsGzipKb` 125→**140**、`firstScreenTotalGzipKb` 155→**170**、`allJsGzipKb` 180→**200**（其余 6 项不变，`enforce: true` 仍为 fail 模式）；放宽后余量：首屏 JS 121.0/140（余 19.0 KB）、首屏 JS+CSS 139.5/170（余 30.5 KB）、全部 JS 177.0/200（余 23.0 KB）。新功能仍优先放懒加载 chunk，收紧预算时以本机 `npm run budget` 实测为准（历史收紧目标：首屏 125 / 155、全部 JS 180）。
46. **HD 原型（2026-12-23，评估用，不改生产默认）**：`src/art/sprites-hd.json`（48×48 画布、40×40 安全区，仅 `jiuwei`，idle 4 / attack 3 / hit 2 帧，4.6 KB raw ≤80 KB）；`FrameOp` 新增 `over?: FramePatch`（覆盖补丁，非 `.` 像素覆盖已有像素；`expandFrame` 顺序 位移 → `patch`（只补透明格）→ `over`（覆盖））与 `ms?: number`（帧时长）；`src/art/hd.ts` 动态 `import('./sprites-hd.json')`（独立懒加载 chunk 4.53 KB / gzip 1.25 KB，不进首屏），`HD_DISPLAY_SCALE = 2`（96px 画布，40×40 安全区 → 80px 实际画面），`HD_PROTOTYPE_IDS = ['jiuwei']`；`src/components/HdSprite.tsx` 按 `ms` 播放（idle 循环、attack / hit 播完停末帧、省电 / 减少动态停首帧）；灵兽详情 `hd-prototype` 面板仅对 `HD_PROTOTYPE_IDS` 显示（并排对比现行 20px 占位 + 待机 / 攻击 / 受击按钮 `hd-anim-idle/attack/hit`）；**战斗、列表、图鉴等其余界面仍使用 16~20px 占位立绘**；生成脚本 `scripts/build_hd_sprites.py`（可重跑），评估脚本 `npm run hd:gate`（截图 `preview/e2e/hd-gate-{idle,attack,hit}.png` + 尺寸 / 首帧解码耗时），单测 `tests/hd.test.ts` 10 项。**正式美术 gate 仍未通过（a 盲测未执行、d 掉帧未在真机测），见 `docs/W4_ART_GATE.md`。**

47. **契约 / 觉醒只放大既有字段或追加次级效果，不改结构**：`src/data/contracts.ts` 的 `ContractMod` 仅 4 种——`scale`（`mult / heal / shield / chance`）、`flag`（`ignoreDef / lifesteal / bonusMissingHp / reduceAtb`，只作用于 `damage` 效果）、`add`（追加一条 `SkillEffect` 到 `effects` 末尾）、`stat`（仅 `counterChance`）；**不改冷却、不改段数、不改既有回合数、既有 `chance` 只增不减且封顶 1**；`scale pct ≤ 15`、`ignoreDef ≤ 15`、其余 flag / stat ≤ 0.15。`applyContractAndAwaken` 顺序为觉醒 mods 先、契约 mods 后；未契约且未觉醒返回原数组**同一引用**；每次修改后用 `describeEffects` 重新生成 `desc`。数据在 `data/contracts.ts`（87 条分支由 `ROLE_TAGS` + `BRANCH_NAMES` + 定位模板生成），存档只存分支 id（`Monster.contract`），改数值无需迁移。
48. **契约 / 觉醒经济集中在 `src/game/contracts.ts`**：签订门槛 `CONTRACT_MIN_STAR = 4`（`canSignStar`）；`contractSignCost(baseStar, switching)` 按**物种初始星级** `species.baseStar` 取 `SIGN_COST = {2:{1500,1},3:{3000,1},4:{6000,2},5:{12000,3}}`（金币 / 契约石），同一灵兽已有契约时切换按 50% 向上取整（4★ 3000+1 石）；`contractResetRefund(baseStar) = floor(gold * 0.3)`（4★ 退 1800 金币，契约石不退）；`AWAKEN_COST = { gold: 30000, runeDust: 60, stones: 6 }`、`AWAKEN_REQ = { star: 6, level: LEVEL_CAP[6] = 30 }`；`awakenRequirements` 返回 `star / level / contract` 三项逐项 ✓/✗。**觉醒不可逆**：`store.awaken` 只写入 `awakened: true`，无重置入口，`resetContract` 不清 `awakened`（单测断言）。
49. **契约石（`Resources.contractStones`）来源与不变量**：新档初始 2 枚（`createInitialState`，正好够 4★ 赤焰狐首签）；剧情副本概率掉落 `storyStoneChance(chapter) = chapter >= 2 ? 0.08 + 0.02*(chapter-2) : 0`（第 1 章 0%、第 2 章 8% → 第 6 章 16%，`rollStageRewards` 中命中 +1）；第 2~6 章 BOSS 关（2-4 / 3-4 / 4-4 / 5-4 / 6-4）`firstClear.contractStones: 1`（仅首通，`addFirstClear` 累加）；契约本 `STONE_STAGE`（`data/resource.ts`：id `'stone'`，名称「契约本 · 星契祭坛」，8 体力 / 每日 3 次 / 通关 2-1 解锁 / `contractStones: [1,2]` / 金币 900~1200 / 灵兽经验 420 / 星契师经验 60 / 小灵露 1~2 中 15% 大 3% / 3 只 3★ 敌人），**不产符文与灵兽**；资源本 `RESOURCE_STAGE` **不产契约石**。契约本扫荡走 `store.sweepContract(runs)` → 共用 `runResourceSweep(get, set, def, counter, runs)`，计数写 `DailyCounters.stoneRuns`（`emptyDaily` 初始 0、跨日随 `freshDaily` 重置、与 `resourceRuns` 互不影响）；`SweepMode = BattleMode | 'resource' | 'stone'`。旧档兼容：`mergePersisted` 对 `resources.contractStones` / `daily.counters.stoneRuns` 缺失或非法值兜底 0，**不升 `CURRENT_SAVE_VERSION`（仍为 2）**；`RewardBundle / RewardSummary` 的 `contractStones` 经 `summarizeRewards / mergeRewardSummaries` 汇总，`RewardList` 显示 `契约石 +N`。
50. **觉醒属性 +8% 与反击分支**：`computeStats(species, star, level, runes, awakened = false)` 在 `awakened` 时对 hp / atk / def 乘 `1 + AWAKEN_STAT_PCT`（0.08），**速度不变**；`computeMonsterStats` 传 `!!monster.awakened`；`buildAllyUnits` 中 `counterChance = min(0.6, st.counterChance + contractCounterBonus(m))`（防御「反击」分支 `stat counterChance`，tier1 +0.12、tier2 +0.10，单测以 `longji` 验证 0 → 0.12 → 觉醒 0.22）。敌方 `buildEnemyWaves` 不读 `contract / awakened`。
51. **契约 / 觉醒的体积与回归（2026-12-28，`CONTENT_VERSION = '11'`）**：首屏 JS **126.1/140 KB（余 13.9 KB）**、首屏 JS+CSS 146.0/170 KB、全部 JS **195.4/200 KB（余 4.6 KB）**、CSS 19.9/32 KB、最大懒加载 chunk 27.3/60 KB（ModalHost）、单图 194.4/250、图片 600.7/800、`sprites.json` 47.6/60、woff2 600.4/700 —— 9 项 PASS；`npm run verify:all` 全绿（**249 单测 / 24 文件**、e2e 32/32、离线 8/8）。全部 JS 增量 +5.0 KB：`data/contracts.ts`（87 分支 + 29 觉醒，生成式定义）经 `store.ts`（`signContract / resetContract / awaken` 引 `game/contracts.ts`）进入首屏，`game/contracts.ts` 进入首屏与 ModalHost，`MonsterDetailModal` 契约 / 觉醒面板使 ModalHost 25.7 → 27.3 KB。**全部 JS 余量仅 4.6 KB（195.4/200）：下一批新增数据前必须先把 `data/contracts.ts` 或其它首屏数据改为懒加载 / 压缩，或先收紧 / 拆分 `store.ts` 的引用链。**（同日负责人决定再次放宽首屏容量：首屏 JS 140→200、首屏 JS+CSS 170→250、全部 JS 200→280，放宽后首屏余 73.9 KB、全部 JS 余 84.6 KB，不再阻塞内容推进；见红线 53。）
52. **契约 / 觉醒数值闸门（`tests/contract.test.ts`，n=40，种子 `1000 + i*7919`）**：进度队（2-4 队）契约本 100% / 22.1 回合；3-4 基线 100% / 25.9 回合，契约方向 0/1/2 为 100%/25.6、98%/25.6、100%/27.2；毕业队 6-4 基线 40% / 38.2 回合 → 契约方向 0/1/2 为 53%/36.1、40%/36.4、40%/38.0（断言 ≤70% 且 ≥基线−5%）；毕业队 + 契约 + 觉醒（仅 6★ 成员写 `awakened`）6-4 为 65%/32.4、65%/32.5、55%/35.4（≤85%），15 层均 100%；满级觉醒队（全员 6★ Lv.30）6-4 基线 65% → 方向 0/1/2 为 85%/90%/95%（断言 ≤95%），15 层均 100%。**满级觉醒队 6-4 已到 95% 上限：后续若加强契约 / 觉醒必须同步重跑该闸门**；`balance / acceptance` 基线不受影响（它们用无契约单位构建队伍）。
53. **预算再次放宽（2026-12-28 负责人决定）**：负责人指示「首屏可增加容量，因为部署到服务器会统一从服务器拉取信息，总归要走读取中加载条」→ `budget.json` 三项上限再放宽：`firstScreenJsGzipKb` 140→**200**、`firstScreenTotalGzipKb` 170→**250**、`allJsGzipKb` 200→**280**（其余 6 项不变，`enforce: true` 仍为 fail 模式）。放宽后余量：首屏 JS 126.1/200 KB（余 73.9 KB）、首屏 JS+CSS 146.0/250 KB（余 104.0 KB）、全部 JS 195.4/280 KB（余 84.6 KB）。新页面 / 重数据仍建议放懒加载 chunk（按屏幕 / 弹窗 `React.lazy`），但不作为内容推进的阻塞；后续优化时再收紧（历史收紧目标：首屏 125 / 155、全部 JS 180，或由负责人重新给定）。

### 1.7 2026-12-18 后续体验 / 平衡迭代（提交 `57e2892`）

| 需求 | 落点 | 验证 |
| --- | --- | --- |
| 可领取的任务 / 成就排前 | `src/game/store.ts` 导出 `sortMissionViews`；`src/modals/MissionsModal.tsx` 当前页签统一调用 | `tests/systems.test.ts` 每日 / 成就排序断言；e2e 三页签「可领取」置顶断言 |
| 自动战斗开关跨战斗保留 | `src/screens/BattleScreen.tsx` `toggleAuto` → `updateSettings({ autoBattle })`；挂载读 `settings.autoBattle` | `tests/systems.test.ts` settings 持久化；e2e 再次挑战 / 星塔 / 周常跨战斗与战斗中开关断言 |
| 关卡仅展示出场怪物 | `src/data/stages.ts` `previewEnemies`（跨波次按物种去重、取最高星级/等级、合并 BOSS 标记）；`AdventureScreen.tsx` `EnemyPreview` | `tests/content.test.ts` 1-1 / 1-4 / 合成用例；e2e 1-1 3 个 chip 且无「第1波」 |
| 灵兽掉率：普通 5% / BOSS 10% | `src/data/stages.ts` 20 个故事关 `fodderChance`（5 个 BOSS 关 0.10，其余 0.05）；秘境不改 | `tests/content.test.ts` 全量 20 关 + BOSS 数 5；e2e 1-1「灵兽 5%」预览 |
| 护盾过强：上限 + 系数校准 | `src/game/constants.ts` `SHIELD_MAX_HP_RATIO = 0.5`；`engine.ts` `applyShield` 截断；`species.ts` 8 技能系数与描述 | `tests/battle.test.ts` 叠盾截断；`tests/content.test.ts` 系数/描述/上限一致性；`tests/balance.test.ts` 4/4 |
| 可读性 + 属性面板 | `global.css` 等字号与配色；`stats.ts` `computeBaseStats`；`MonsterDetailModal.tsx` 基础/附加拆分 | 字号单测 `tests/readability.test.ts`；e2e 360×640 无横向溢出；构建预算 PASS |

> 接手提示：如继续调护盾或相关数值，先跑 `npx vitest run tests/balance.test.ts tests/content.test.ts tests/battle.test.ts`；仅靠 50% 上限会让 2-4 胜率跌到约 20%、秘境 13 层升到约 70%，必须连同 8 技能系数与描述一起校准。相关文件目前无未提交改动。

### 1.8 P1 第一批（2026-12-21，省电模式 + 资源本）

> 依据：`docs/ROADMAP_REVIEW.md` D4（资源本独立轻入口，列为 P1 第一批首位）、D11（省电模式开关，复用 reduced-motion，0.5~1 人日）。本轮为负责人 2026-12-21 确认「按建议推进」后的第一批。

| 项 | 落点 | 验证 |
| --- | --- | --- |
| 省电模式开关 | `src/game/types.ts` `Settings.powerSave`；`store.ts` 初始值 + `mergePersisted` 旧档回退；`src/game/powerSave.ts`；`src/App.tsx` 同步；`src/components/ui.tsx` `Sprite` 停帧；`src/styles/a11y.css` `html.power-save` 规则；`SettingsModal.tsx`「显示 → 省电模式」`toggle-power-save` | `tests/p1.test.ts` 4 项（默认 / 旧档补 false / 非法值回退 / 开启保留、`updateSettings`、`setPowerSave` 订阅去重、CSS 与开关存在）；e2e 设置步骤断言 `settings.powerSave` 与 `html.power-save` 双向切换 |
| 资源本独立入口 | `src/data/resource.ts` `RESOURCE_STAGE`；`src/game/types.ts` `ResourceStageDef` + `DailyCounters.resourceRuns`；`progression.ts` `rollResourceRewards`；`store.ts` `sweepResource` + `applyResourceWinToDraft` + `SweepOutcome.reason 'limit'`；`uiStore.ts` `AdventureTab` / `SweepMode`；`AdventureScreen.tsx` 第 4 页签 `adv-tab-resource` + `resource-sweep` + 扫荡弹窗 ×1~×3；`SweepModal.tsx` 标题与 `limit` 提示 | `tests/p1.test.ts` 9 项（数据与产出约束 3 项 + store 6 项：解锁 / 扣 5 体力只产金币灵露经验 / 每日上限 3 次与 `limit` / 跨日重置 / 体力不足与空队伍 / 旧档 `resourceRuns` 补 0）；e2e 第 20 步「P1 资源本」 |
| 门禁收口 | 新增 `docs/W2_PLAYTEST.md`（2 名、2026-12-19、无明显卡点、人数缺口 1 名）；`docs/W4_FREEZE_REPORT.md` §1 / §8；`docs/INTERNAL_TEST_CRITERIA.md` §3；`ROADMAP_REVIEW` 快照；`README.md` | 跨日窗口：12-18 两次 + 12-21 一次 `verify:all` 全绿 |
| 版本与回归 | `vite.config.ts` `CONTENT_VERSION = '4'`；`tests/systems.test.ts` 每日计数期望补 `resourceRuns: 0` | `npm run verify:all` 全绿：167 单测 / 15 文件、e2e 30/30、离线 8/8、预算 9 项 PASS（首屏 JS 120.8/125，余 4.2 KB） |

> 接手提示（历史）：当时首屏 JS 余量只剩 4.2 KB，后续内容扩容（新符文 / 新灵兽 / 第 6 章）会动 `species.ts` / `stages.ts`（首屏数据）。该扩容已在 §1.9 落地，首屏余量进一步降到 **1.3 KB**，后续按 §1.9 的接手提示处理。

### 1.9 P1 内容扩容第一批（2026-12-21，2 套新符文 + 4 只新灵兽 + 第 6 章）

> 依据：`docs/ROADMAP_REVIEW.md` D6「内容扩容第一批：4 只新灵兽（1 只 5★ 第 6 章 BOSS + 2 只 4★ + 1 只 3★）+ 第 6 章 4 关 + 2 套新符文（复用 `SetBonus` 现有 11 字段，不扩引擎）；新套装只进第 6 章 / 爬塔 / 16 层以上专属掉落，避开秘境 1~11 层」。

| 项 | 落点 | 验证 |
| --- | --- | --- |
| 2 套新符文 | `src/game/types.ts` `RuneSetId` 增 `'breaker' \| 'aegis'`；`src/data/runes.ts` `RUNE_SETS` 新增 + `RUNE_SET_ORDER` 末尾追加：**破军**（2 件 攻击 +10% / 暴击率 +8%；4 件 攻击 +12% / 暴击伤害 +30%；`atkPct / critRate / critDmg`）、**圣佑**（2 件 生命 +10% / 效果抵抗 +15%；4 件 防御 +20% / 效果抵抗 +15%；`hpPct / res / defPct`）；只在 `STORY_RUNE_SETS[6]` 掉落（权重 2/2/1/1/1/1/1/1，占本章 50%），`DUNGEON_FLOORS` 的 `ALL_SETS` 未扩（秘境 1~15 层不掉） | `tests/runes.test.ts` 新增「新套装按 2 件 / 4 件叠加复合词条」：`own(runes, stat)` 统计符文自身主/副词条后断言 `atkPct = own+22 / critRate = own+8 / critDmg = own+30`（4 件破军）与 `hpPct = own+10 / res = own+15 / defPct = own`（2 件圣佑，2 件不触发防御），`activeSets` 文案一致；`tests/content.test.ts` 新增「新符文套装：仅在第 6 章掉落、不进秘境，且只使用 `SetBonus` 现有字段」（允许字段白名单 11 个、两档 bonus 均 >0、全部秘境楼层不含新套装、`STORY_RUNE_SETS[6]` 含两者、旧套装仍 9 套） |
| 4 只新灵兽 | `src/data/species.ts` 末尾新增（共 29 只：5★ 7 / 4★ 9 / 3★ 7 / 2★ 6）：**星海鲲鹏**（5★ 水 攻击，hp 980 / atk 128 / def 64 / spd 104，spriteSize 20，队长技 全队暴击伤害 +25%；溟海之翼 单体吸血 20% / 鲲鹏振翅 群体 0.9 + 减行动条 15% + 降速 / 星海吞天 群体 1.35 + 斩杀残血加成 30% + 吸血 25%）、**炎甲兽**（4★ 火 防御，hp 1180 / atk 88 / def 88 / spd 96，spriteSize 18，火系防御 +18%；熔壳冲撞 单体 + 破防 / 炽甲护体 护盾 12%生命+20%攻击 + 自身防御提升 / 熔岩壁垒 群体 + 全体破防 + 自身防御提升）、**圣辉天马**（4★ 光 攻击，hp 860 / atk 118 / def 54 / spd 106，spriteSize 18，光系暴击率 +18%；圣翼斩 单体 + 自身暴击提升 / 天马流星 群体 0.6×2 段 + 群体降攻 / 辉耀裁决 单体 2.3 无视 20% 防御 + 治疗最低生命友方）、**浪尾水獭**（3★ 水 攻击，hp 850 / atk 104 / def 54 / spd 104，spriteSize 18，水系攻击 +10%；浪尾拍击 单体 + 降速 / 水刃连斩 0.65×2 段 + 减行动条 / 漩涡狂潮 群体 0.95 + 降速）；全部进入 `SUMMON_POOL`（5★ 6→7、4★ 7→9、3★ 6→7）并编入第 6 章敌人阵容 | `tests/content.test.ts`：`NEW_SPECIES_IDS` 扩为 10 只、`SPECIES_LIST.length === 29`、新灵兽都已编入关卡或秘境敌人阵容、护盾技能期望表加 `yanjia_s2: [0.12, 0.2]`；`tests/sprites.test.ts` 29 只攻击关键帧互不重复 |
| 第 6 章「星海彼岸」 | `src/data/stages.ts` `CHAPTERS` 新增第 6 章（theme `temple`，副标题「第六章 · 彼岸星潮」）与 4 关（共 6 章 24 关，BOSS 关 6 个）：6-1 潮声浅湾（10 体力，金币 5600~6600，经验 235 / 2450，敌人 5★ Lv.28~29，首通 400 钻 + 4 大灵露 + 5 万金币）、6-2 星潮回廊（10 体力，金币 6000~7200，经验 250 / 2600，5★ Lv.29~30，首通 450 钻 + 15 星契 + 4 大灵露）、6-3 彼岸星门（11 体力，金币 6500~7800，经验 265 / 2750，5★ Lv.29~30，首通 500 钻 + 18 星契 + 5 大灵露）、6-4 星海王座 BOSS（12 体力，金币 7200~8600，经验 280 / 2900，5★ Lv.30 含 BOSS 星海鲲鹏，首通 1000 钻 + 25 星契 + 6 大灵露 + 12 万金币）；普通关灵兽掉率 0.05 / 6-4 为 0.10；符文掉率 1.0、星级 5~6；`STORY_RUNE_SETS[6]` 见上。解锁沿用通用 `isChapterUnlocked`（通关 5-4 解锁），store 未改 | `tests/content.test.ts`：`CHAPTERS` ids 含 6、`STAGES.length === 24`、`bossCount === 6`；平衡冒烟（毕业队固定种子）新增 6-1~6-4 并断言 `r61 ≥ 0.6`、`r62 ≥ 0.4`、`r63 ≤ 0.6`、`r64 ≤ 0.5`、`r64 ≤ r63`，实测 6-1 100% / 6-2 80% / 6-3 30% / 6-4 10%（4-1 100%、5-4 0%、11 层 100%、15 层 90% 不变）；`scripts/e2e.mjs` 第 8 步补通关 4-1..5-4 后点「第6章」页签，断言 `stage-6-1` / `stage-6-4` 可见并截图 `08d2-chapter6.png` |
| 立绘与帧动画 | `scripts/build_sprites.py`：4 只立绘（`kunpeng` 20×20、`yanjia` 18×18、`tianma` 18×18、`shuita` 18×18 由 `overlay(shuita_base, shuita_tail)` 合成）、`SPECIES_ELEMENT` 4 项、`ATTACK_KEYFRAMES` 4 个 7×7 手绘补丁、`WIDTHS` 4 项；重生成 `src/art/sprites.json`（29 只 / 29 套动画，47.6 KB）与 `preview/sprites.png` | `python scripts/build_sprites.py` 输出 `OK: sprites valid; icons: 48`；`tests/sprites.test.ts` 10 项全过；目检 `preview/sprites.png` 末行 4 只新灵兽与 `preview/e2e/08d2-chapter6.png`（第 6 章页签 / 横幅 / 6-1~6-4 / 详情面板出场怪物）正常 |
| 图鉴 / 成就 | `src/data/collection.ts`：`c_25` 描述改「发现 25 种灵兽」（奖励与 id 不变），新增 `c_29`「星契全图鉴」（发现全部 29 种，奖励 1200 钻 + 15 星契 + 5 大灵露，icon `crown`）；`src/data/achievements.ts`：`a_stage_20` / `a_codex_25` 描述改「20 个冒险关卡 / 25 种灵兽」，新增 `a_stage_24`「星海彼岸」（通关全部 24 个冒险关卡，1500 钻 + 20 星契）与 `a_codex_29`「星海收藏家」（发现全部 29 种灵兽，1200 钻 + 15 星契），共 18 条成就 | `tests/systems.test.ts`：成就用例加 `a_codex_29.complete === false` / `a_stage_24.complete === false`，图鉴用例加 `c_29.complete === false`；`tests/w4.test.ts` `stagesTotal` 24 / `speciesTotal` 29；`scripts/e2e.mjs` 设置 / 生涯步骤改动态 `/29` 与 `/24 关` |
| 版本与回归 | `vite.config.ts` `CONTENT_VERSION = '5'`；`tests/content.test.ts` / `runes.test.ts` / `sprites.test.ts` / `w4.test.ts` / `systems.test.ts` 同步 | `npm run verify:all` 全绿：**169 单测 / 15 文件**（content 11、runes 6、sprites 10、systems 17、w4 6、p1 13…）、e2e 30/30、离线 8/8、预算 9 项 PASS（首屏 JS 123.7/125，余 1.3 KB；`sprites.json` 47.6/60） |

> 接手提示（**必读**）：
> - 首屏 JS 余量只剩 **1.3 KB（123.7/125，fail 模式）**。下一批内容 / 功能（技能升级、新章节、新灵兽、新弹窗文案等）动手前，先把新数据或页面拆到懒加载 chunk（参考 `towerFloors.ts` 与 `App.tsx` 的 `React.lazy`），否则会直接撞 125 KB 上限；`npm run budget` 可本地预演。
> - 5★ 召唤池由 6 只变 7 只（4★ 7→9、3★ 6→7），属于 D6 已认可的稀释；`tests/gacha.test.ts` 与 `tests/content.test.ts` 的池子断言是动态的，不要改成硬编码数量。
> - 新符文套装只在第 6 章掉落、不进秘境（`ALL_SETS` 保持旧 9 套）；不要把新套装加进 `DUNGEON_FLOORS`。
> - 旧档兼容：`c_25` / `a_codex_25` / `a_stage_20` 保留原 id 与阈值（只改描述），新增 `c_29` / `a_codex_29` / `a_stage_24`，`CURRENT_SAVE_VERSION` 仍为 2，未升版本。
> - 第 6 章是当前最高难度内容（毕业队 6-3 仅 30%、6-4 仅 10%），调 `species.ts` / `stages.ts` / 护盾 / 战斗公式后必须重跑 `npm test` 重新校准 `tests/content.test.ts` 的 6-1~6-4 与 `tests/balance.test.ts`、`tests/w3.test.ts`。

### 1.10 P1 技能升级 + 首屏瘦身（2026-12-23）

> 依据：`docs/ROADMAP_REVIEW.md` D5 延后项「技能升级」（裁定：若做，只加 `mult / chance` 不动冷却，`Monster.skills` 缺省 1，`desc` 需模板化）；动手前先处理 §1.9 遗留的首屏 JS 余量仅 1.3 KB 问题（先拆懒加载 / 压缩首屏数据）。

| 项 | 落点 | 验证 |
| --- | --- | --- |
| 技能升级规则与缩放 | `src/game/skills.ts`（`SKILL_MAX_LEVEL = 5`、`SKILL_LEVEL_GAIN = 0.08`、`maxSkillLevelForStar`、`skillLevelOf`、`skillUpgradeCost`、`skillLevelFactor`、`scaleSkillEffects`、`describeEffects`、`skillDescAt`、`scaleSkill`）；`src/game/types.ts` `Monster.skillLv?: Record<string, number>` | `tests/skills.test.ts` 4 项：上限与消耗表 / 赤焰狐 `chiyan_s1` Lv.3（`mult ≈ 1.22`、`chance ≈ 0.464`、冷却与 turns 不变、原数据未改、desc 含 122% 与 46.4%、Lv.1 引用相等）/ `longji_s2` Lv.2 与 `qingluan_s2` Lv.5 / 全部 81 个技能 Lv.2 与 Lv.5 模板描述合法 |
| 存档与战斗接入 | `src/game/store.ts` `upgradeSkill(monsterId, skillId)`；`src/game/battle/units.ts` `buildAllyUnits` 按 `skillLevelOf` 缩放、`buildEnemyUnit` 保持 Lv.1 | `tests/skills.test.ts` 3 项：`upgradeSkill` 扣费 / 星级上限 / 未知与金币不足返回 null / 升 5★ 后 3→4 扣 22500；`buildAllyUnits` 按等级放大且敌方 Lv.1；旧档无 `skillLv` 经 `mergePersisted` 后仍为 `undefined` 且可升级、非法等级夹紧 |
| 战斗端到端影响 | `tests/skills.test.ts` `graduateTeam(maxSkill)` + `winRate(stageId, 10)` | 断言 `r61Max ≥ 0.8`、`r64Max ≥ 0.6`、`r64Max > r64Base`；实测 Lv.1 基线 6-4 10%，满技能 6-1 100% / 6-4 100% |
| 灵兽详情升级 UI | `src/modals/MonsterDetailModal.tsx` 技能区（`skill-item-${i}`、`skill-lv-${i}`、`skill-up-${i}`、`skill-cap-${i}`、提示行「升级消耗金币，技能上限随星级解锁」）；档案文本改 `loreOf(sp.id)` | e2e 第 11 步断言扣 6000 金币、`skillLv.chiyan_s1 = 2`、`Lv.2/3`、截图 `preview/e2e/12b-skill-upgrade.png`（已目检） |
| 首屏瘦身 | ① `src/audio/sfxBridge.ts` + 首屏组件改导入（`ui.tsx / TopBar / BottomNav / Overlays / App`）；② `App.tsx` `Onboarding` 改 `lazy`；③ `src/data/lore.ts`（`SPECIES_LORE` + `loreOf`）+ `Species.lore` 可选 + `species.ts` 删 29 条 `lore` + `CollectionModal / GachaModal / MonsterDetailModal / SummonScreen` 改 `loreOf` | 首屏 JS 123.7 → **121.0 KB（余 19.0 KB）**；全部 JS 177.0/200 KB；`tests/w4.test.ts`、e2e 全部通过 |
| 版本与回归 | `vite.config.ts` `CONTENT_VERSION = '6'` | `npm run verify:all` EXIT=0：**177 单测 / 16 文件**（skills 8）、e2e 30/30、离线 8/8、预算 9 项 PASS；日志 `preview/verify-all-1223-skills.log` |

> 接手提示：
> - **技能升级不是数值闸门，但会影响高阶关卡胜率**：Lv.1 基线（`balance.test.ts`、`content.test.ts` 6-1~6-4 冒烟）未变；满技能后 6-4 接近必胜（毕业队满技能 100%）。调 `SKILL_LEVEL_GAIN`、消耗公式、星级上限或 `scaleSkillEffects` 的放大范围后，必须重跑 `tests/skills.test.ts`（含端到端断言）与 `tests/balance.test.ts`、`tests/content.test.ts`。
> - 首屏 JS 余量 **19.0 KB（121.0/140）**、全部 JS 余量 **20.3 KB（179.7/200）**；下一批新增前先看 `npm run budget`，新数据 / 新弹窗尽量放懒加载 chunk（参考 `towerFloors.ts`、`data/lore.ts`、`art/hd.ts`、`Onboarding` 的 lazy 写法）。
> - 新增灵兽时 `species.ts` 不写 `lore`，改追加到 `src/data/lore.ts`；`describeEffects` 模板依赖 `STATUS_META` / `BUFF_IDS` / `SHIELD_MAX_HP_RATIO`，新增状态或效果类型时记得同步模板分支。
> - 首屏组件（`ui.tsx / TopBar / BottomNav / Overlays / App`）不要直接 `import ... from '../audio/sfx'`（会把合成器拉回首屏），只用 `sfxBridge` + `import type`。

### 1.11 P1 HD 原型（2026-12-23，评估用；正式 gate 待人工）

> 依据：`docs/ROADMAP_REVIEW.md` D1「48×48 画布 + 40×40 安全区 + 2× 整数放大 = 80px，攻击 3 帧 + 待机 4 帧原型」；`docs/W4_ART_GATE.md`「后续若重启 HD 试点」。负责人 2026-12-23 指示开始推进（预算已先放宽）。

| 项 | 落点 | 验证 |
| --- | --- | --- |
| 48×48 九尾天狐原型 | `scripts/build_hd_sprites.py` → `src/art/sprites-hd.json`（`size: 48`、`safe: 40`、`palette` 复用主调色板、`sprites.jiuwei`、`anims.jiuwei`：idle 4 帧 380/360/340/360 ms、attack 3 帧 110/120/130 ms、hit 2 帧 100/110 ms）；4.6 KB raw（≤80 KB） | `tests/hd.test.ts`：48×48 与 40×40 安全区（基础立绘可见像素全部落在 `[4,43]`）、4/3/2 帧与颜色合法、首尾归位（idle 首帧 / attack 收招 / hit 末帧回到基础立绘）、各动画存在可见差异、帧时长、体积 ≤80 KB |
| 帧模型扩展 | `src/art/frames.ts`：`FrameOp.over?: FramePatch`、`FrameOp.ms?: number`、`applyOver`；`expandFrame` 顺序 位移 → `patch` → `over` | `tests/hd.test.ts` 3 项：`applyOver` 覆盖已有像素且 `.` 不擦除、`expandFrame` 顺序与 `ms`、不修改输入矩阵 |
| HD 加载 / 渲染 | `src/art/hd.ts`（`loadHdAtlas` 动态 `import('./sprites-hd.json')` 缓存、`hdAnimDataUrls(speciesId, scale=2)` 逐帧 dataURL + 每帧 ms、`HD_DISPLAY_SCALE = 2`、`HD_PROTOTYPE_IDS = ['jiuwei']`、`HD_DEFAULT_FRAME_MS`）；`src/components/HdSprite.tsx`（idle 循环、attack / hit 播完停末帧、`playToken` 重播、省电 / 减少动态停首帧、`data-testid="hd-sprite"`） | 构建产物 `dist/assets/sprites-hd-*.js` 4.53 KB / gzip 1.25 KB（独立懒加载 chunk，首屏 JS 仍 121.0 KB）；`tests/hd.test.ts` `hdAnimDataUrls` 返回 4/3/2 帧与时长、未知灵兽返回 null |
| 评估入口 | `src/modals/MonsterDetailModal.tsx` 在头部下方新增 `data-testid="hd-prototype"` 面板（仅 `jiuwei`）：现行 20px 占位（`Sprite scale={4} size={80}`）与 HD 原型（`HdSprite size={96}`，安全区实际画面 80px）并排 + `hd-anim-idle/attack/hit` 按钮 + 文案「仅原型评估，战斗仍用现行立绘」；样式在 `src/styles/global.css`（`.hd-proto-grid / .hd-proto-cell / .hd-sprite`） | `npm run hd:gate`（`scripts/hd-gate.mjs`）实测：现行占位 80×80px、HD 画布 96×96px、安全区实际画面 80px；首帧 `img.decode()` 中位 0.10 ms（n=5，桌面 Chromium 480×800）；480×800 截图 `preview/e2e/hd-gate-{idle,attack,hit}.png`（已目检：并排布局正常、攻击火焰扇与受击星芒可见、无溢出）；页面零 JS 报错 |
| 正式 gate 状态 | `docs/W4_ART_GATE.md` 新增「P1 HD 试点重启（2026-12-23）」章节 | 四项标准：a) 盲测 **未执行 / 待人工**（≥5 人含 ≥3 新玩家）；b) 整数缩放 / 尺寸 **PASS**（80px 与现行 4× 等大，80/88 = 0.91 ≤1.25）；c) **PASS**（基础 47.6/60 KB、HD 4.6/80 KB）；d) 首帧 **PASS（0.10 ms）**、掉帧待真机。**结论：正式 gate 仍未通过，生产继续维持 16~20px，HD 仅在详情评估面板展示** |

> 接手提示：
> - 不要在没有盲测结论前把 `HdSprite` 用到战斗 / 列表 / 图鉴；如要回滚 HD 原型，删除 `src/art/sprites-hd.json`、`src/art/hd.ts`、`src/components/HdSprite.tsx`、`scripts/build_hd_sprites.py`、`scripts/hd-gate.mjs`、`tests/hd.test.ts` 与 `MonsterDetailModal` 的 `hd-prototype` 面板即可（`frames.ts` 的 `over` / `ms` 为向后兼容扩展，可保留）。
> - 修改原型：改 `scripts/build_hd_sprites.py` 后重跑 `python scripts/build_hd_sprites.py`（会校验安全区 / 调色板 / 补丁越界并输出 `preview/hd-jiuwei.png`），再 `npx vitest run tests/hd.test.ts`；`sprites-hd.json` 必须保持 ≤80 KB raw。
> - `over` 是覆盖语义（与 `patch` 的只补透明格不同）：HD 关键帧重画 / 火焰扇 / 受击星芒用 `over`；现有 29 只 20px 占位动画未使用 `over`，行为不变。

---

## 2. 代码地图（30 分钟上手）

完整目录树见 `README.md` 第三节；这里只列**接手必须先认识的入口**：

| 位置 | 作用 |
| --- | --- |
| `src/main.tsx` | 入口：字体/全局样式、`window.__starbond` 调试句柄、`initTelemetry()`、全局错误钩子、`vite:preloadError`、SW 注册 + 更新检测（W4：`hadController` / `controllerchange` / 回前台 `reg.update()` → `markSwUpdateReady`）、`ErrorBoundary` 包裹 `<App/>` |
| `src/App.tsx` | 顶栏 / 6 个屏幕（`React.lazy`）/ 底栏 / 弹窗宿主 / 体力轮询 / 音频解锁 + W4 音乐场景切换（`setMusicScene`）/ 存档状态 toast（corrupted / newer）/ `SwUpdatePrompt` / `tutorial_done` 埋点 / **P1：`settings.powerSave` → `setPowerSave` 同步 `html.power-save`** / **2026-12-23：`Onboarding` 改 `React.lazy` + `Suspense`，音频调用改走 `sfxBridge`** |
| `src/game/store.ts` | **核心**：Zustand `useGame`（persist 存档 + 全部业务 actions）、`createInitialState`、`mergePersisted`、`exportSaveData/importSaveData`、`resetSave`、`clockNow()`；W2 新增 `tutorialView / TUTORIAL_MISSION_IDS / skipTutorial / completeTutorial`；W3 新增 `reforgeRune / dismantleRune / dismantleLowRunes / claimCheckin / resolveWeeklyScore / checkinView / weeklyView / freshTower / freshWeekly / isTowerFloorUnlocked / isWeeklyUnlocked`；后续迭代新增 `sortMissionViews`（可领取任务/每日/成就稳定置顶），`settings.autoBattle` 复用既有字段经 `updateSettings` 持久化；**P1 新增 `sweepResource(runs)`（资源本每日限次扫荡，返回 `SweepOutcome`，`reason` 增 `'limit'`）、`applyResourceWinToDraft`、`rollResourceRewards`；`settings.powerSave` 经 `mergePersisted` 回退补齐**；**2026-12-23 新增 `upgradeSkill(monsterId, skillId)`（技能升级扣金币并写 `Monster.skillLv`，返回 `{ level, cost } \| null`）** |
| `src/game/skills.ts` | 2026-12-23：技能升级纯函数——`SKILL_MAX_LEVEL / SKILL_LEVEL_GAIN / maxSkillLevelForStar / skillLevelOf / skillUpgradeCost / skillLevelFactor / scaleSkillEffects / describeEffects / skillDescAt / scaleSkill`（只放大倍率、系数、概率，不动冷却） |
| `src/art/` | `sprites.json`（29 只 20px 占位立绘 + 29 套动画 + 图标，生产默认）、`frames.ts`（帧模型：`shiftMatrix / applyPatch / applyOver / expandFrame / expandAnim`；**2026-12-23 新增 `FrameOp.over`（覆盖补丁）与 `ms`**）、`renderer.ts`（字符矩阵 → canvas dataURL 缓存）、`hd.ts`（**2026-12-23：HD 原型加载 / 渲染**，动态 import `sprites-hd.json`，`HD_DISPLAY_SCALE = 2`、`HD_PROTOTYPE_IDS = ['jiuwei']`、`hdAnimDataUrls`）、`sprites-hd.json`（九尾天狐 48×48 / 40×40 安全区，4.6 KB，评估用） |
| `src/components/HdSprite.tsx` | 2026-12-23：HD 原型立绘组件（按 `ms` 播放 idle 循环 / attack·hit 播完停末帧，省电与减少动态停首帧，`data-testid="hd-sprite"`）；仅用于灵兽详情「HD 原型预览（评估用）」面板 |
| `src/game/uiStore.ts` | 非持久化 UI 状态：页签、战斗配置（`startBattle` 记 `battle_start`）、`lastBattleSeed`（W2）、弹窗、Toast、确认框；P1：`AdventureTab` 增 `'resource'`、`SweepMode = BattleMode \| 'resource'` |
| `src/game/powerSave.ts` | P1：省电模式内存状态（`isPowerSave / setPowerSave / subscribePowerSave`），切换 `<html class="power-save">` 并通知 `Sprite` 停止帧循环 |
| `src/game/swUpdate.ts` / `src/components/SwUpdatePrompt.tsx` | W4：SW 新版本就绪的内存状态（`markSwUpdateReady / isSwUpdateReady / subscribeSwUpdate / resetSwUpdateState`）与顶部非阻塞刷新提示（`sw-update-prompt` / `sw-update-reload`） |
| `src/game/career.ts` | W4：`careerStatsView(s)` 只读生涯统计纯函数（`sumRecordValues` 汇总通关次数；不修改存档、不新增字段） |
| `src/audio/sfx.ts` / `src/audio/sfxBridge.ts` | WebAudio 合成音效 + 五声音阶 BGM；W4 新增 `MUSIC_SCENES`（home / adventure / battle / summon / runes）与 `setMusicScene / getMusicScene`，`startMusic` 按场景小节时长调度；**2026-12-23：`sfxBridge.ts` 是首屏轻转发层（`playSfx / setMusicScene / startMusic / unlockAudio`），动态 `import('./sfx')` 并缓存、加载前调用排队；首屏组件只 import `sfxBridge`，懒加载模块可直接 import `sfx`** |
| `src/game/save/` | `migrations.ts`（版本链）、`storage.ts`（存储/备份/写锁）、`io.ts`（导出导入）、`index.ts`（`SaveStorage` 接口） |
| `src/game/telemetry.ts` | `track / trackOnce / reportError / initTelemetry / exportDiagnostics / clearDiagnostics / getBuildInfo / msSinceFirstSeen` 等 |
| `src/game/clock.ts` | `clockNow / setClock / resetClock`（**不要直接写 `Date.now()`**；战斗随机 seed 生成处保留 `Date.now()`） |
| `src/game/battle/` | 纯逻辑战斗引擎（`engine.ts / calc.ts / ai.ts / units.ts / simulate.ts`）+ W3 的 `defs.ts`（`getBattleDef` 注册表：故事 / 秘境 / 星塔 / 周常）；`tests/balance.test.ts` 与 `tests/w3.test.ts` 用它对各阶段队伍做阈值断言；后续迭代在 `engine.ts` 的 `applyShield` 接入 `SHIELD_MAX_HP_RATIO = 0.5` 目标生命上限（`src/game/constants.ts`）；**2026-12-23：`units.ts` 的 `buildAllyUnits` 用 `scaleSkill(sk, skillLevelOf(m, sk.id))` 按技能等级构建我方技能，`buildEnemyUnit` 保持 Lv.1** |
| `src/game/stats.ts` / `src/modals/MonsterDetailModal.tsx` | 后续迭代：`computeBaseStats(species, star, level)` 计算不含符文/套装的基础面板；灵兽详情按「基础（白）+ 附加（绿）」展示，`data-testid="monster-stats" / "stat-legend" / "stat-add-{k}"` |
| `src/data/` | 全部配置：`species.ts`（**29 只**；5★ 7 / 4★ 9 / 3★ 7 / 2★ 6；内容扩容新增 `kunpeng / yanjia / tianma / shuita`；9 个护盾技能系数与描述同步校准）、`stages.ts`（**6 章 24 关** + 15 层秘境；第 6 章「星海彼岸」6-1~6-4，BOSS 星海鲲鹏；`STORY_RUNE_SETS[6]` 含新套装 `breaker / aegis`；导出 `previewEnemies` 聚合出场怪物；故事关普通 5% / BOSS 10% 灵兽掉率）、`runes.ts`（**11 套符文**，`RuneSetId` 含 `breaker` 破军 / `aegis` 圣佑，`RUNE_SET_ORDER` 同步）、`missions.ts`（W2 起前 6 条为引导任务）、`daily.ts`、`achievements.ts`（18 条，含 `a_stage_24 / a_codex_29`）、`collection.ts`（里程碑 5/10/15/20/25/29）、W3 新增 `checkin.ts`（7 日签到）、`tower.ts`（爬塔奖励公式 / 周常档位 / 周常 BOSS）、`towerFloors.ts`（30 层波次，懒加载）；**P1 新增 `resource.ts`（`RESOURCE_STAGE` 资源本：5 体力 / 每日 3 次 / 1-4 解锁 / 金币 600~760 / 经验 320 + 48 / 灵露 1~2 + 25% + 5%）**；**2026-12-23 新增 `lore.ts`（`SPECIES_LORE` 29 条 + `loreOf(speciesId)`，`species.ts` 不再写 `lore` 字段，档案文本随懒加载模块加载）** |
| `src/styles/tutorial.css` | W2 引导 UI：`.tut-card / .tut-dots / .tut-step / .tut-guide / .tut-pulse` |
| `src/styles/w3.css` | W3 UI：签到网格 `.checkin-*`、符文标记 `.rune-marks / .rune-lock-mark / .rune-reforge-mark`、重铸 `.mini-btn / .reforge-picked`、星塔网格 `.tower-cell / .tc-*`、周常 `.weekly-*`、计分 `.result-score-box`、冷却数字 `.to-cd` |
| `src/components/ErrorBoundary.tsx` | 崩溃兜底页（刷新 / 导出诊断 / 导出存档 / 重置存档） |
| `src/styles/fonts.css` | 仅 woff2 的 `@font-face`（**不要重新 import `@fontsource` 的 CSS**） |
| `vite.config.ts` | `swManifestPlugin`（生成 `dist/sw-manifest.json` + 注入构建哈希到 `dist/sw.js`）、`define` 构建常量、vendor 分包、vitest 配置 |
| `public/sw.js` | Service Worker（清单预缓存、导航网络优先回退、静态 SWR、`ignoreVary`、`SW_BUILD = '__STARBOND_BUILD_HASH__'` 占位符） |
| `scripts/check-budget.mjs` + `budget.json` | 体积预算（`enforce: true`，fail 模式） |
| `scripts/e2e-common.mjs` / `e2e.mjs` / `e2e-offline.mjs` | E2E 公共工具 / 核心流程 30 步 / 离线 8 步（W4 含 SW 更新提示模拟发版；第 8 步「新内容：第 4/6 章解锁与秘境 11~15 层」含第 6 章入口与 6-1~6-4；P1 第 20 步「资源本」，设置步骤含省电模式与动态 `/29`；第 11 步灵兽详情含技能升级断言与 `12b-skill-upgrade.png`） |
| `scripts/build_hd_sprites.py` / `scripts/hd-gate.mjs` | 2026-12-23：HD 原型生成与校验（输出 `src/art/sprites-hd.json` + `preview/hd-jiuwei.png`，校验 48×48 / 40×40 安全区 / 调色板 / 补丁越界 / ≤80 KB）；`npm run hd:gate` 评估脚本（480×800 截图 `preview/e2e/hd-gate-{idle,attack,hit}.png`、尺寸与首帧解码耗时） |
| `.github/workflows/ci.yml` | CI |
| `tests/` | **187 项单测**（`tests/fakeStorage.ts` 提供 `MemoryStorage` / `installStorage()` 给碰 localStorage 的测试用；W2 新增 `tutorial.test.ts`、`readability.test.ts`；W3 新增 `w3.test.ts`；W4 新增 `w4.test.ts` 6 项：生涯统计 2 / SW 更新与构建注入 2 / 合成器场景 2；后续迭代在 `battle.test.ts` / `content.test.ts` / `systems.test.ts` 增加护盾上限、掉率、出场怪物、护盾描述一致性、任务排序与自动战斗持久化 7 项；**P1 新增 `p1.test.ts` 13 项：省电模式 4 + 资源本 9**；**内容扩容第一批：`content.test.ts` 11 项（新增新符文套装约束与 6-1~6-4 平衡冒烟）、`runes.test.ts` 6 项（新增新套装 2/4 件叠加）、`sprites.test.ts` 10 项（29 只）、`systems.test.ts` 17 项、`w4.test.ts` 6 项**；**2026-12-23 新增 `skills.test.ts` 8 项：规则与缩放 4（含 81 技能模板）+ 存档与战斗接入 3 + 端到端胜率 1；新增 `hd.test.ts` 10 项：`applyOver` / `expandFrame` 顺序 / `ms` 3 项 + HD 原型数据（48×48 与安全区 / 4·3·2 帧 / 首尾归位 / over 覆盖 / 帧时长 / ≤80 KB 且仅 jiuwei / `hdAnimDataUrls`）7 项**） |

数据流一句话：**UI → `useGame` actions → `store` → `persist`（`SaveStorage`）→ `localStorage`**；瞬时 UI 在 `useUi`；战斗/数值纯逻辑在 `game/`，不依赖 React 与 DOM。

---

## 3. 关键机制说明书（改代码前必读）

### 3.1 存档系统

**localStorage 键一览**

| 键 | 内容 | 说明 |
| --- | --- | --- |
| `starbond-save-v1` | zustand persist 存档 `{ state, version }` | 键名带 v1 是历史遗留，**不要改键名**（会丢档）；版本控制看 `version` 字段 |
| `starbond-save-v1-backup` | 原样备份串 | 低版本迁移前 / 损坏时 / 高版本降级时 / 导入前自动写入；`resetSave` 不清备份 |
| `starbond-telemetry-v1` | 埋点事件数组（环形 500） | 导出诊断用 |
| `starbond-errlog` | 错误日志数组（环形 30，单条 ≤2 KB） | 导出诊断用 |
| `starbond-session-v1` | `{ firstSeen, lastSeenDate, lastSeenAt }` | 首次进入时间 / 次日回访判定 |
| `starbond-session-id`（sessionStorage） | 会话 UUID | 埋点统一 `sessionId` |
| `starbond-once-<event>` | `trackOnce` 去重标记 | 如 `starbond-once-starup_first` |
| `starbond-auto-tip-shown` | `'1'` | W2：第 2 场战斗的「自动托管」提示只显示一次 |

**读写链路与状态**（`src/game/save/storage.ts`）
- `createSaveStorage().getItem` 负责体检：JSON 解析失败或结构非法 → 备份原串、`loadStatus = 'corrupted'`、返回 `null`（进初始档，`App.tsx` toast「本地存档已损坏…」）；`version > CURRENT_SAVE_VERSION` → 备份、`writeBlocked = true`、`loadStatus = 'newer'`、返回 `null` 且**锁定后续所有写入**（保留原 key 不被覆盖，toast 提示更新）；`version < CURRENT` → 先备份再交给 `migrate`。
- `allowSaveWrites()` 只在 `resetSave` 与 `importSaveData` 成功时调用，用于解除高版本锁。
- `migrate(persisted, fromVersion)`（`migrations.ts`）返回 `{ status: 'ok' | 'newer' | 'invalid' }`；缺 `version` 按 0；`MIGRATIONS[n]` 把 n 升到 n+1，抛错或产出非对象 → `invalid`。
- `mergePersisted(persisted, current)`（`store.ts`）在 `persist.merge` 里调用：逐字段补默认值 + **不变量修复**（`team` 只保留存在的灵兽且最多 4 人、悬空符文主人置 `null` 等）。加新字段时记得在这里补默认值。W2 新增字段（`stats.runeEquips` 默认 0、`tutorialSkipped` 旧档若已有 `clearedStages.length > 0` 或 `stats.battlesWon > 0` 则默认 `true` 否则 `false`、`tutorialDone?` 默认 `false`）与 **W3 新字段**（`resources.runeDust`、`runes[].reforgeCount / locked`、`stats.towerClears`、`tower { bestFloor, weekKey, weekCleared }`、`checkin { lastDate, totalDays, claimed }`、`weekly { weekKey, bestScore, claimedTiers }`）均已在 **version 2 冻结**：`CURRENT_SAVE_VERSION = 2`，`MIGRATIONS[1]` 统一补默认值；`mergePersisted` 仍兜底旧档（粉尘缺失补 0 而不是初始 30，跨周的 `tower / weekly` 走 `freshTower / freshWeekly` 重置）。
- 导出格式（`io.ts`）：`{ format: 'starbond-save', appVersion, savedAt, version: CURRENT_SAVE_VERSION, state }`；导入：解析 → 校验 `format/state` → `migrate` → `version` 过高返回 `version` 错误（不覆盖现有档）→ 成功后先 `backupCurrentSave()` 再 `mergePersisted` + `allowSaveWrites()` + `set`。
- 兜底页 / 设置页「重置存档」：`resetSave()` 写初始档但**保留备份键**；`ErrorBoundary` 的重置只 `removeItem(SAVE_KEY)` 后 reload（备份同样保留）。

**⚠ 测试与运行时的已知坑**：zustand persist 在 rehydrate 完成前，`setState` 不会覆盖尚未读取的存档。写涉及时间/存档的单测时，用 `setClock(() => NOW)` 固定时间、`afterEach(resetClock)`（参考 `tests/systems.test.ts` 的「每日任务」describe）。

**【How-to】升存档版本（W3 已完成 v1→v2，可作范例；下次升 version 3 照此办理）**
1. `src/game/save/migrations.ts`：`CURRENT_SAVE_VERSION = 3`，在 `MIGRATIONS` 登记 `2: (state) => { ...补新字段默认值...; return state; }`（`1: v1→v2` 见现有实现；`0→1` 无结构差异，直接空过）。
2. 新字段同步四处（评审会明确点名的清单）：`types.ts` 的 `GameData`、`store.ts` 的 `createInitialState`、`cloneData`、`pickData`，以及 `mergePersisted` 的默认值补齐；`Resources.runeDust` 这类**必填**字段尤其不能漏（漏了旧档读到 `undefined`）。
3. 新增/更新 `tests/migration.test.ts`：v1→v2 迁移用例、旧档缺字段补齐、链式等价、往返幂等。
4. 导出文件版本自动跟随 `CURRENT_SAVE_VERSION`；导入旧文件会走同一 `migrate` 链，无需额外改。
5. `npm run verify:all` 全绿后提交。

### 3.2 时钟（`src/game/clock.ts`）

- `clockNow()` 默认返回 `Date.now()`；单测 `setClock(() => NOW)` 注入固定时间，`resetClock()` 还原。**新代码不要直接写 `Date.now()` / `new Date()` 取当前时间**（存档、埋点、每日重置、体力恢复都走它）。
- 构建常量在 `src/env.d.ts` 声明：`__APP_VERSION__`（`package.json` 版本）、`__CONTENT_VERSION__`（**内容/数值改版时手动在 `vite.config.ts` 里 +1**，写入埋点与诊断）、`__BUILD_HASH__`（每次构建不同，用于 SW 缓存名与诊断）。非 Vite 环境（vitest node）有 `typeof __XXX__ !== 'undefined'` 兜底。

### 3.3 埋点与诊断（`src/game/telemetry.ts`）

统一字段：`ts / saveVersion / contentVersion / buildHash / sessionId`（+ 可选 `props`，字符串截断 80）；**不记录玩家昵称**。写入失败（隐私模式/配额）静默忽略。

| 事件 | 触发点 | props | 备注 |
| --- | --- | --- | --- |
| `session_start` | `telemetry.ts` `initTelemetry()`（`main.tsx` 渲染前调用） | `firstSession`（1/0） | 每次加载触发一次（含刷新） |
| `onboard` | `store.ts` `completeOnboarding` | — | 填完昵称进入游戏 |
| `onboarding_step` | `Onboarding.tsx`（`view` / `submit`）；`HomeScreen.tsx` `goTutorial`（W2：`tutorial_1 … tutorial_6`） | `{ step }` / `{ step: 'submit', ms }` / `{ step: 'tutorial_N' }` | 引导页曝光 / 提交耗时 / 首页引导链点击「去完成」 |
| `tutorial_done` | `App.tsx`（`onboarded` 后 `trackOnce`） | `{ ms }` | 首启到进入主页耗时 |
| `battle_start` | `uiStore.ts` `startBattle` | `{ mode, id }` | 故事 / 秘境 / 星塔（`tower`）/ 周常（`weekly`） |
| `battle_win` | `store.ts` `resolveBattleRewards` | `{ mode, id, firstClear, stars, survivors }` | 普通关卡结算时（story / dungeon / tower）；周常计分走 `resolveWeeklyScore`，不触发本事件 |
| `battle_control_toggle` | `BattleScreen.tsx` `toggleAuto` | `{ mode: 'auto' \| 'manual' }` | 切换自动托管 |
| `summon_first` | `store.ts` `summon`（首次召唤） | `{ count, bestRarity, pity }` | |
| `stage_1_4` | `store.ts` `resolveBattleRewards` | `{ stars }` | 首次通关 1-4 |
| `dungeon_1` | 同上 | `{ stars }` | 首次通关秘境 1 层 |
| `starup_first` | `store.ts` `starUp`（`trackOnce`） | `{ star, elapsedMs }` | `elapsedMs` 距首次进入游戏 |
| `rune_equip_first` | `store.ts` `equipRune`（`trackOnce`） | `{ slot, grade }` | |
| `d1_return` | `telemetry.ts` `initTelemetry`（跨天首次打开且非首日） | `{ dayDiff }` | **口径限制**：单机改时钟/注入日期可触发，不代表真实次日留存 |

- `track(event, props)` 每次记；`trackOnce(event, props)` 用 `starbond-once-<event>` 只记一次。加新事件：在调用点 `track('xxx', {...})` 即可（`telemetry.ts` 无需注册表），并在 `tests/telemetry.test.ts` / `scripts/e2e.mjs` 第 27 步按需补断言；如果新增的是「首次」漏斗事件，优先用 `trackOnce`。
- `exportDiagnostics()` 产出 `{ format: 'starbond-diagnostics', appVersion, contentVersion, buildHash, exportedAt, save: { version, present, bytes }, events, errors }`；`clearDiagnostics()` 只清埋点与错误日志，不动存档。
- 设置页入口：`data-testid="diag-export"`（导出诊断）、`save-export`（导出存档）、`save-import` + 隐藏 input `save-import-file`（导入存档，确认框确认后执行）、`reset-save`（重置）。e2e 用 `page.waitForEvent('download')` 校验导出文件。

### 3.4 错误处理

- `ErrorBoundary`（`src/components/ErrorBoundary.tsx`）：`getDerivedStateFromError` + `componentDidCatch`（`reportError('render', …)`）；兜底 UI `data-testid="crash-screen"`，四个操作：刷新 / 导出诊断 / 导出存档 / 重置存档（只删主存档键后 reload，保留备份）。
- `main.tsx`：`window.error`、`unhandledrejection`、`vite:preloadError`（发版后旧 chunk 404：记录 + `sessionStorage['starbond-preload-reload']` 去重后 reload 一次防循环）；`createRoot(rootEl, { onUncaughtError, onCaughtError, onRecoverableError })`；SW 注册失败 `reportError('error', err, 'sw.register')`。
- 所有错误进 `starbond-errlog`（`reportError(kind, err, context)`，`kind: 'error' | 'rejection' | 'render' | 'preload'`），单条截断到 ≤2 KB。

### 3.5 离线 / Service Worker

- 构建时 `swManifestPlugin`（`vite.config.ts`）在 `closeBundle` 扫描 `dist/assets` 写 `dist/sw-manifest.json`：`{ version: BUILD_HASH, contentVersion, generatedAt, precache: ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', ...'./assets/...'] }`。
- `public/sw.js`：`install` 读清单 → 缓存名 `starbond-<version>` → 逐个 `cache.add(new Request(url, { cache: 'reload' }))` 并各自容错 → `skipWaiting`；`activate` 删除其它 `starbond-*` 缓存 + `clients.claim()`；`fetch`：导航网络优先、失败回退缓存 `index.html`/`./`；静态资源缓存优先 + 后台回填（stale-while-revalidate），上限 80 条。**所有 `caches.match` 必须带 `{ ignoreVary: true }`**（见 §1.6 第 4 条）。
- **W4 构建哈希注入与更新提示**：`swManifestPlugin.closeBundle` 写出 `dist/sw-manifest.json` 后，把 `dist/sw.js` 中的 `__STARBOND_BUILD_HASH__` 替换为本次 `BUILD_HASH`（找不到占位符直接抛错）；因此 `dist/sw.js` 字节随每次构建变化，浏览器才会触发新 SW 安装。`main.tsx` 只在 `import.meta.env.PROD` 且非原生壳（`window.Capacitor` 不存在）时注册 SW；页面加载时记录 `hadController`，已有控制器的页面在 `controllerchange` 或 `reg.waiting` 时标记 `markSwUpdateReady()`，`App` 顶部显示 `sw-update-prompt`（「立即刷新」`sw-update-reload`）；首次安装不提示；切回前台 `reg.update()`。
- 验证：`npm run build && npm run e2e:offline`（**8 步**：SW 接管与清单全部预缓存（并校验 `dist/sw.js` 已注入哈希、manifest 为 standalone + 192/512 图标）→ 断网刷新进游戏且存档在 → 5 页签 → 离线打 1-1 → 离线开任务/商店/设置弹窗 → **模拟新版本发布：`registration.update()` 触发 SW 更新并显示刷新提示、建立新缓存、点击刷新后存档保留** → 无应用级 JS 报错）。离线脚本会忽略纯网络噪声（`net::ERR_* / 504`），其余 console error 仍算失败。

### 3.6 体积门禁（`budget.json` + `scripts/check-budget.mjs`）

- 测量口径：解析 `dist/index.html` 的入口 `<script src>` 与 `<link rel="modulepreload">` 得「首屏 JS」、`<link rel="stylesheet">` 得「首屏 CSS」；其余 `dist/assets/*.js` 按懒加载 chunk 统计；gzip 用 Node `zlib.gzipSync` 默认等级；图片 / `sprites.json` / woff2 按 raw 大小。额外检查：`dist/assets` 出现 `.woff` 会 WARN。
- 阈值（gzip，除非注明 raw）：首屏 JS ≤**200 KB**、首屏 JS+CSS ≤**250 KB**、全部 JS ≤**280 KB**（以上三项 2026-12-23 负责人决定放宽为 140 / 170 / 200，**2026-12-28 负责人再次决定增加首屏容量**——部署到服务器后统一从服务器拉取、会走读取中加载条：140→200 / 170→250 / 200→280，**后续优化时再收紧**）、CSS ≤32 KB、最大懒加载 chunk ≤60 KB、单图 ≤250 KB（raw）、图片总量 ≤800 KB（raw）、`sprites.json` ≤60 KB（raw）、woff2 总量 ≤700 KB（raw）。
- 模式：`budget.json` 的 `enforce` 为 **`true`（W2 D5 起）**，超限即退出码 1 失败；`node scripts/check-budget.mjs --strict`（`npm run budget:strict`，CI 使用）等价。W1 阶段为 `enforce: false` 只 WARN。
- 当前余量（**2026-12-23 负责人决定放宽预算后**：首屏 JS 125→140 KB、首屏 JS+CSS 155→170 KB、全部 JS 180→200 KB，后续优化时再收紧）：**首屏 JS 121.0/140 KB（余 19.0 KB）**、**全部 JS 179.7/200 KB（余 20.3 KB）**、`sprites.json` 47.6/60 KB、`sprites-hd.json` 4.6/80 KB（raw，懒加载 chunk 4.53 KB / gzip 1.25 KB）、woff2 600.4/700 KB。首屏新增逻辑尽量放进懒加载 chunk（`App.tsx` 已按屏幕/弹窗/`Onboarding` `React.lazy`；W2 引导卡与 tutorial.css 已分别落在 `HomeScreen` 懒加载 chunk 与入口 CSS；W3 的 30 层波次已拆到懒加载的 `towerFloors.ts`；W4 的生涯统计在懒加载的 `SettingsModal` 内、只读 helper 在 `career.ts`；后续迭代的 `sortMissionViews / previewEnemies / computeBaseStats` 均随各自懒加载模块/数据入口进入；P1 的资源本 UI 在懒加载的 `AdventureScreen` chunk，但 `src/data/resource.ts`、`sweepResource`、`powerSave.ts` 进了首屏；内容扩容第一批的 `species.ts` 4 只新灵兽、`stages.ts` 第 6 章、`runes.ts` 2 套新符文、`collection.ts` / `achievements.ts` 新档位共占约 2.9 KB，使首屏余量从 4.2 KB 降到 1.3 KB；**2026-12-23 首屏瘦身三项（音频合成器 `sfxBridge` 懒加载、`Onboarding` 懒加载、灵兽档案拆 `data/lore.ts`）把首屏从 123.7 降到 121.0 KB，同时技能升级 `skills.ts` 进入首屏（约 +1.2 KB），瘦身后净余 4.0 KB；全部 JS 因新 chunk 增至 177.0 KB**；**同日负责人决定放宽预算上限（125→140 / 155→170 / 180→200），放宽后余量 19.0 KB / 23.0 KB，后续优化时再收紧**；**P1 HD 原型（`art/hd.ts` + `sprites-hd.json` + `HdSprite` 懒加载 chunk）使全部 JS 由 177.0 增至 179.7 KB（余 20.3 KB），首屏不变（121.0/140，余 19.0 KB），最大懒加载 chunk 19.7/60 KB**；CSS 18.6/32 KB 仍有余量）。**2026-12-25 试玩修复（`bfec2f5`）与闭环验收后：首屏 JS 122.3/140 KB（余 17.7 KB）、首屏 JS+CSS 141.9/170 KB、全部 JS 185.7/200 KB（余 14.3 KB）、CSS 19.5/32 KB、最大懒加载 chunk 21.9/60 KB。体验与系统优化第一批后：首屏 JS 122.3/140 KB（余 17.7 KB）、全部 JS 185.8/200 KB（余 14.2 KB）。星契契约 × 觉醒后（2026-12-28，上限已再放宽为 200 / 250 / 280）：首屏 JS 126.1/200 KB（余 73.9 KB）、首屏 JS+CSS 146.0/250 KB、全部 JS 195.4/280 KB（余 84.6 KB）、CSS 19.9/32 KB、最大懒加载 chunk 27.3/60 KB（ModalHost）。**

### 3.7 字体

`src/styles/fonts.css` 只声明两个 `@font-face`（`fusion-pixel-12px-proportional-sc` 602.30 KB、`press-start-2p` 12.51 KB，均为 woff2，源文件在 `node_modules/@fontsource/...`，由 Vite 打包进 `dist/assets` 带 hash）。`main.tsx` 只 import `./styles/fonts.css`，**不要恢复 `@fontsource/...` 的 CSS 导入**（会带回 1.47 MB woff 回退）。

---

## 4. W4「冻结」执行结果、门禁关闭情况与 P1 进展

> W4 自动化项已于 2026-12-18 完成（功能提交 `ea3e82a`，逐项对照见 §1.4，偏差见 §1.6；详细验收记录见 `docs/W4_FREEZE_REPORT.md`，美术 gate 见 `docs/W4_ART_GATE.md`，内测口径见 `docs/INTERNAL_TEST_CRITERIA.md`）。依据 `docs/ROADMAP_REVIEW.md` 的 D1 / D4 / D5 / D7 / D11 / D12 / N6；**W4 只修不增，不加新玩法。**
>
> 注：W4 之后有四轮迭代——2026-12-18 体验/平衡迭代（`57e2892`，§1.7）、2026-12-21 P1 第一批（省电模式 + 资源本，`a83b5b5`，§1.8）、2026-12-21 P1 内容扩容第一批（2 套新符文 + 4 只新灵兽 + 第 6 章，`88f0cbe`，§1.9）与 2026-12-23 P1 技能升级 + 首屏瘦身（§1.10）；不改变 W4 的冻结结论。当前测试数为 177（W4 当时为 147）。

### 已完成（自动化项）

- **W4-1 修 flaky（D1）**：修复 `scripts/e2e.mjs` 刷新存档步骤把随机狗粮收益写成硬下界 `monsters >= 15` 的脆弱断言（保底仅 14 只），改为刷新前后快照对比；不新增固定 sleep。
- **W4-2 全量回归（D1–D2）**：typecheck、**177 单测 / 16 文件**（W4 当时为 147，后续迭代增至 167、内容扩容第一批后 169、技能升级后 177）、build、budget:strict 9 项 PASS、**e2e 30/30**、**离线 8/8**；2026-12-18 连续两次 + 2026-12-21 两次（P1 第一批、内容扩容第一批）+ 2026-12-23 一次（技能升级）`npm run verify:all` 全绿。
- **W4-3 美术正式 gate（D3）**：**不通过（原型未就绪）**——仓库无 `sprites-hd.json` / 48×48 原型 / `FrameOp.over`，四项标准无法全部验证；按停止线记「不过、不延期」，维持 16~20px 占位像素画，不扩量。详情 `docs/W4_ART_GATE.md`。
- **W4-4 PWA 离线 + SW 版本提示（D4am）**：构建哈希注入 `dist/sw.js`（字节随发版变化）；新 SW 接管后页面显示非阻塞 `sw-update-prompt`（首次安装不误弹）；离线验收新增模拟发版更新步骤并通过（8/8）。真机人工验收见下。
- **N6 内测口径（D4pm）**：`docs/INTERNAL_TEST_CRITERIA.md`（对象 / 人数 / 渠道 / 回收内容 / 停止线与回滚条件）。
- **W4-5 缓冲余量项（D5）**：生涯统计（只读 `careerStatsView` + 设置页折叠面板，e2e 数据比对）与合成器 5 场景变体（`MUSIC_SCENES`，零音频文件）。

### 人工 / 日历门禁关闭情况（2026-12-21 更新）

1. **真机 PWA 安装验收（W4-4 剩余）**：⏸ **延后**——负责人 2026-12-21 决定先延后真机测试、继续推进 P1；发正式对外内测包前补做（Android Chrome/Edge + iOS Safari：添加到主屏幕 → 断网启动 → 离线战斗/弹窗 → 新版本刷新提示，记录机型 / 系统 / 浏览器版本）；
2. **W2 D5am 真人试玩**：✅ **已关闭**——2026-12-19 试玩 2 名玩家，负责人反馈无明显卡点（卡点 ≤1 达标）；低于 ≥3 名口径（缺口 1 名），负责人 2026-12-21 确认按现有结果关闭，见 `docs/W2_PLAYTEST.md`；
3. **W4 全量回归窗口 ≥2 天**（不可砍底线）：✅ **已满足**——2026-12-18 两次 + 2026-12-21 一次 `verify:all` 全绿，跨自然日成立；
4. **美术 gate 后续（可选）**：如 P1 补交 HD 原型再重新完整评审，不影响当前维持 16~20px 的结论。

> 真机 PWA 验收未补做前最多发内部候选包，不对外称为内测；停止线：e2e 全绿 + 门禁未过则延期发布，不降标准。

### 下一步（P1 后续）

**P1 第一批已完成（2026-12-21）**：省电模式开关 + 资源本独立轻入口（见 §1.8）。**P1 内容扩容第一批已完成（2026-12-21）**：2 套新符文「破军 / 圣佑」+ 4 只新灵兽 + 第 6 章「星海彼岸」4 关（见 §1.9）。**P1 技能升级已完成（2026-12-23）**：技能升级 + 首屏瘦身（见 §1.10）。**P1 HD 原型已交付（2026-12-23）**：九尾天狐 48×48（40×40 安全区）待机 4 / 攻击 3 / 受击 2 帧原型 + `FrameOp.over` + 灵兽详情评估面板（见 §1.11），**正式 gate 仍待人工盲测与真机掉帧测量**。后续按 `docs/ROADMAP_REVIEW.md` D6 / D11 / D12 推进：**HD 美术 gate 重启**（组织 ≥5 人盲测含 ≥3 新玩家 + 真机测量后重审）、**Android Capacitor 壳**（有留存 / 资质门槛）。**所有新增必须先看体积预算：首屏 JS 余量 19.0 KB（121.0/140）、全部 JS 余量 20.3 KB（179.7/200），下一批先拆懒加载 chunk 再动首屏数据。**

---

## 5. 常用操作手册（How-to / 排错）

**日常开发与回归**
```bash
npm run dev          # 开发服务器 127.0.0.1:5173
npm run verify       # typecheck + vitest + build + budget（提交前）
npm run verify:all   # 再加 e2e + e2e:offline（推送前）
npx vitest run tests/migration.test.ts   # 跑单个测试文件
npm run e2e          # 前置：npm run build（脚本会自动拉起 vite preview 并校验 dist 新鲜度）
```

**E2E 排错**
- 报「4173 预览服务与当前 dist 不一致（可能复用了旧构建的预览进程）」：说明本机有旧的 `vite preview` 占着 4173（比如上次手动 `npm run preview` 没关）。关掉该进程后重跑；或设 `E2E_URL` 指向外部服务（会跳过新鲜度校验）。
- 失败截图：`preview/e2e/FAIL-<步序号>.png`、`preview/e2e/OFFLINE-FAIL-<步序号>.png`；CI 上在 Actions run 的 Artifacts `e2e-artifacts` 里下载。
- 只在本机跑：`E2E_CHANNEL=chrome` 指定系统浏览器；`CI=1` 则强制只用 Playwright 自带 Chromium（`npx playwright install chromium` 安装）。
- 新增/修改 UI 时优先用 `data-testid` 定位；等待一律用 `waitForSelector / waitForFunction / waitToast / waitState`，**不要新增固定 `waitForTimeout`**。

**单测时间相关失败**
- 用 `setClock(() => NOW)` + `resetClock()`（见 `tests/systems.test.ts`）；不要依赖真实 `Date.now()`。
- 碰 `localStorage` 的测试用 `tests/fakeStorage.ts` 的 `installStorage()` / `MemoryStorage`（记得 `restore()`）；模块级状态用 `resetSaveRuntimeState()` / `resetTelemetryRuntime()` 清理。

**本地存档修复 / 清档**
- 设置页 → 重置存档（会保留备份键）；或 `ErrorBoundary` 兜底页 → 重置存档（只删主键）。
- 想恢复被覆盖的存档：控制台 `localStorage.setItem('starbond-save-v1', localStorage.getItem('starbond-save-v1-backup'))` 后刷新。
- 想从干净状态测新手流程：删除 `starbond-save-v1`、`starbond-save-v1-backup`、`starbond-once-*`、`starbond-session-v1`、`starbond-telemetry-v1`、`starbond-errlog` 与 sessionStorage 的 `starbond-session-id`。

**加一个埋点事件**
1. 在触发点 `import { track, trackOnce } from '../game/telemetry'` 并调用（props 用原始类型，字符串 ≤80 字符）。
2. 如需只记一次用 `trackOnce`。
3. 补 `tests/telemetry.test.ts` 或 `scripts/e2e.mjs` 第 28 步断言（漏斗事件顺序数组 `required`）。

**加存档字段**
- 带默认值的可选字段：改 `types.ts` + `createInitialState` + `cloneData` + `pickData` + `mergePersisted`（四处同步），无需升版本；必填/破坏性变更走 §3.1 的「升存档版本」流程（v2 已在 W3 冻结）。

**推送与 CI**
```bash
git status --short                       # 先确认改动列表（不要提交未跟踪的 dist.zip 等产物）
git add <明确列出的文件> && git commit -m "..." && git push origin main
```
- **不要用 `git add -A`**：工作区可能有未跟踪的本地产物（如 `dist.zip`）；按 `git status --short` 列出的文件逐个 / 按列表 `git add`。
- 本机经代理推送偶发失败时，用直连 HTTP/1.1：`env -u https_proxy -u HTTPS_PROXY -u http_proxy -u HTTP_PROXY -u all_proxy -u ALL_PROXY git -c http.version=HTTP/1.1 push origin main`（失败重试即可）。
- 推送后 GitHub Actions 自动跑 CI（约 1.5~2 分钟），Actions 页面可看结果与 artifact。本机没有 `gh` CLI，仓库 remote 用 HTTPS（`origin = https://github.com/hanguopeng/ml1214.git`），凭据由本机 Git 凭据管理器保存；可用 `curl -s "https://api.github.com/repos/hanguopeng/ml1214/actions/runs?per_page=1&branch=main"` 查看最近一次 run 的 `conclusion`。
- 常见无害警告：Windows 下 `LF will be replaced by CRLF`（仅提示）；开发控制台 `AudioContext was not allowed to start`（未交互前禁止自动播放，正常）。

**新增/调整预算阈值**
- 改 `budget.json`；阈值放宽需在提交说明写明理由（2026-12-23 负责人决定放宽首屏余量：首屏 JS 125→140、首屏 JS+CSS 155→170、全部 JS 180→200；**2026-12-28 负责人决定再次增加首屏容量：首屏 JS 140→200、首屏 JS+CSS 170→250、全部 JS 200→280，理由为部署到服务器后统一从服务器拉取、会走读取中加载条，后续优化时再收紧**；新功能仍建议优先放懒加载 chunk）。`node scripts/check-budget.mjs --strict` 可本地预演严格模式。

---

## 6. 已知限制与风险（接手前请知悉）

1. **仓库公开**：`.workbuddy-ai/`（会议过程 12 角色 × 3 轮记录、memory 日志）与 `docs/ROADMAP_REVIEW.md` 已公开；如不希望公开，需要从版本控制移除并改写历史（会变更 commit hash，需强制推送）。
2. **体积预算已是 fail 模式**（W2 D5 起 `enforce: true`，CI 用 `budget:strict`）；2026-12-23 负责人决定放宽上限（140 / 170 / 200），**2026-12-28 负责人决定再次增加首屏容量（部署到服务器后统一从服务器拉取、会走读取中加载条）：首屏 JS 140→200、首屏 JS+CSS 170→250、全部 JS 200→280，后续优化时再收紧**；当前余量：首屏 JS **73.9 KB**（126.1/200）、全部 JS **84.6 KB**（195.4/280）、`sprites.json` 12.4 KB、`sprites-hd.json` 75.4 KB（raw）、woff2 99.6 KB —— 加功能前仍建议先看预算，新页面 / 重数据优先放进懒加载 chunk。
3. **埋点只落本地**，无上报端/看板；`d1_return` 口径受单机改时钟影响，不代表真实次日留存。
4. **存档键名仍是 `starbond-save-v1`**（历史遗留），版本靠 `version` 字段；不要改键名。W2/W3 新字段已在 version 2 冻结并纳入 `MIGRATIONS[1]`；后续带默认值的可选字段（`settings.powerSave`、`daily.counters.resourceRuns`、`stats.runeEquips`、`tutorialSkipped / tutorialDone` 等）仍走 `mergePersisted` 补齐，**不升版本**。
5. **zustand persist 未 rehydrate 前 `setState` 不覆盖存档**：影响测试写法（固定时钟）与首屏极早期写状态（当前代码无此问题，但新增启动期写入时注意）。
6. **美术仍是 16~20px 程序生成占位像素画**；W4 D3 正式 gate 已按「原型未就绪 → 不通过、不延期」结案（`docs/W4_ART_GATE.md`），未启动 48×48 HD 扩量，不承诺替换全部 29 只（内容扩容新增 4 只同样走 `scripts/build_sprites.py` 手绘字符矩阵 + 7×7 攻击关键帧补丁）。**2026-12-23 已交付九尾天狐 48×48 HD 原型与前端支持**（`src/art/sprites-hd.json` 4.6 KB、`src/art/hd.ts`、`HdSprite`、灵兽详情 `hd-prototype` 评估面板，见 §1.11 与 `docs/W4_ART_GATE.md`「P1 HD 试点重启」）：**正式 gate 仍未通过**（a 盲测未执行、d 掉帧未在真机测；b 尺寸与 c 体积 PASS、首帧解码 0.10 ms），**生产版本继续维持 16~20px，HD 只在评估面板展示、不扩量到其他灵兽**。
7. **无后端**：P2（账号/云存档/竞技场）本期不做，启动门槛见 `docs/ROADMAP_REVIEW.md` D8 四条；`SaveStorage.sync` 仅为签名。
8. **E2E 只验证 Chromium**（CI 自带 Chromium；本地回退 Chrome/Edge），未覆盖 Safari/Firefox/微信内置浏览器；**真机 PWA 安装 / 离线 / 更新提示的人工验收延后**（负责人 2026-12-21 决定，发正式对外内测包前补做，见第 4 节）。
9. **W2 真人试玩已关闭但人数不足口径**：2026-12-19 试玩 2 名玩家（口径 ≥3 名新玩家，缺口 1 名），无明显卡点，负责人 2026-12-21 确认按现有结果关闭；无逐人机型 / 耗时明细，记录见 `docs/W2_PLAYTEST.md`。
10. **数值断言闸门已生效**（`tests/balance.test.ts` n=100 固定种子）：改 `src/data/stages.ts`、`species.ts`、`units.ts`、护盾系数 / `SHIELD_MAX_HP_RATIO` 或战斗公式后必须跑 `npm test` 重新校准；阈值改动需在提交说明写明理由。14 层平均 166.6 回合偏长（超时 10 次），仅满足「14≥13」，若动 14 层需一并校准。当前实测见 §1.2；护盾技能描述还需与 `tests/content.test.ts` 期望表同步。**内容扩容第一批新增的 `tests/content.test.ts` 6-1~6-4 平衡冒烟（`r61 ≥ 0.6`、`r62 ≥ 0.4`、`r63 ≤ 0.6`、`r64 ≤ 0.5`、`r64 ≤ r63`；当前 100% / 80% / 30% / 10%）同样是闸门**，改 `species.ts` / `stages.ts` 后必须一并重跑校准。
11. **`src/App.tsx` 的 `tutorial_done` 与 `Onboarding.tsx` / `HomeScreen.tsx` 的 `onboarding_step` 是现有埋点**：W2 起首页引导卡点击「去完成」会上报 `onboarding_step { step: 'tutorial_1' … 'tutorial_6' }`，e2e 第 28 步的漏斗顺序断言依赖 `onboard → onboarding_step → tutorial_done → battle_start …` 的首次出现顺序，改引导流程时记得同步。
12. **W3 数值断言同样是闸门**（`tests/w3.test.ts`，n=20 固定种子）：改 `src/data/towerFloors.ts`、`src/data/tower.ts`（周常 BOSS `hpScale: 4` 约 5.9 万生命、四档分数 6000 / 15000 / 30000 / 50000）、`species.ts` 或战斗公式后必须重跑 `npm test` 重新校准。
13. **周常限时结算不触发 `battle_win`**：`BattleScreen` 计分结算走 `resolveWeeklyScore`，`resolveBattleRewards` 对 `weekly` 返回 `null`；新增埋点或统计时注意区分。
14. **SW 更新提示的边界行为**：只有页面加载时已有 controller 的会话在 `controllerchange` / `reg.waiting` 时提示，首次安装不提示（设计如此）；`public/sw.js` 的 `__STARBOND_BUILD_HASH__` 占位符与 `SW_BUILD` 必须保留，构建时会被替换，缺失会直接构建失败；`scripts/e2e-offline.mjs` 的更新步骤会临时改 `dist/sw.js` 与 `dist/sw-manifest.json` 并在 `finally` 还原。
15. **人工 / 日历门禁（2026-12-21 更新）**：W2 真人试玩 ✅（2 名、缺口 1 名）、跨日 ≥2 天回归窗口 ✅；仅**真机 PWA 安装 + 离线 + 更新提示延后**（发正式对外内测包前补做）；真机未补前不对外称内测（详见 `docs/W4_FREEZE_REPORT.md` §8 与 `docs/INTERNAL_TEST_CRITERIA.md`）。
16. **资源本不是 `BattleMode`**：只有 `sweepResource(runs)`，没有手动挑战、不进入 `BattleScreen` / `getBattleDef`、不写 `battle_start / battle_win` 埋点；`SweepOutcome.reason` 新增 `'limit'`（每日次数用完）。`tests/systems.test.ts` 的每日计数期望对象已同步加 `resourceRuns: 0`，后续再加 `DailyCounters` 字段时记得同步该断言。
17. **省电模式与系统 `prefers-reduced-motion` 并存**：`html.power-save` 规则与 `@media (prefers-reduced-motion: reduce)` 同效但独立；`Sprite` 停帧由 `useSyncExternalStore(subscribePowerSave, isPowerSave)` 驱动，`powerSave.ts` 在 node 测试环境（无 `document`）下只改内存状态不碰 DOM。e2e 在设置步骤开关后恢复为关闭，避免影响后续步骤的帧动画断言。
18. **体积余量现状（2026-12-28，星契契约 × 觉醒后、预算再放宽）**：首屏 JS 126.1/200 KB（余 73.9 KB）、全部 JS **195.4/280 KB（余 84.6 KB）**、首屏 JS+CSS 146.0/250 KB、CSS 19.9/32 KB、最大懒加载 chunk 27.3/60 KB（ModalHost）、`sprites.json` 47.6/60 KB、`sprites-hd.json` 4.6/80 KB（评估用，由 `tests/hd.test.ts` 断言）、woff2 600.4/700 KB。历史：P1 第一批 +0.7 KB、内容扩容第一批 +2.9 KB 使首屏余量一度只剩 1.3 KB；2026-12-23 用三项拆包（音频合成器 `sfxBridge`、`Onboarding` lazy、`data/lore.ts`）把首屏降到 121.0 KB；星契契约 × 觉醒使首屏 +3.1 KB、全部 JS +5.0 KB（`data/contracts.ts` 经 `store.ts` 进首屏、ModalHost 27.3 KB），放宽前全部 JS 余量仅 4.6 KB。**2026-12-28 负责人决定再次增加首屏容量（首屏 JS 200 / 首屏 JS+CSS 250 / 全部 JS 280，理由：部署到服务器后统一从服务器拉取、会走读取中加载条），后续优化时再收紧；新页面 / 重数据仍建议优先放懒加载 chunk。**
19. **内容扩容的兼容与约束（详见 §1.6 第 37~39 条）**：① 新符文套装只在第 6 章 `STORY_RUNE_SETS[6]` 掉落，`DUNGEON_FLOORS` 的 `ALL_SETS` 未扩（秘境 1~15 层不掉，**不要加进去**），新套装只用 `SetBonus` 现有 11 字段、未扩引擎；② 5★ 召唤池 6→7 只（4★ 7→9、3★ 6→7），`SUMMON_POOL` 由 `speciesByRarity` 动态生成，测试按 `SPECIES_LIST` 动态断言，不要硬编码数量；③ 图鉴 / 成就保留旧 id（`c_25` / `a_codex_25` / `a_stage_20`，仅改描述），新增 `c_29` / `a_codex_29` / `a_stage_24`，`CURRENT_SAVE_VERSION` 仍为 2；④ 第 6 章是当前最高难度内容（Lv.1 基线毕业队 6-3 30%、6-4 10%），第 6 章解锁沿用 `isChapterUnlocked`（通关 5-4 解锁），store 未改。
20. **技能升级的兼容与约束（详见 §1.6 第 40~44 条与 §1.10）**：① `Monster.skillLv` 为可选字段，旧档不迁移、`CURRENT_SAVE_VERSION` 仍为 2，读取一律走 `skillLevelOf`（缺省 1、夹紧 1~5）；② 只放大 `damage.mult`、`heal` / `shield` 系数、`status.chance`，**不动冷却 / 回合数 / 段数 / 无视防御 / 吸血 / 推拉条**；③ 敌方恒为 Lv.1（`buildEnemyUnit` 不缩放），Lv.1 基线胜率与平衡冒烟不变；④ 满技能后高阶关卡显著变易（毕业队满技能 6-4 10%→100%、5-4 0%→90%），改 `SKILL_LEVEL_GAIN` / 消耗 / 上限后必须重跑 `tests/skills.test.ts` 与 `tests/balance.test.ts`、`tests/content.test.ts`；⑤ 技能描述 Lv.2+ 由 `describeEffects` 模板生成，新增状态 / 效果类型时同步模板；`tests/skills.test.ts` 遍历全部技能校验描述合法（不含 `%%`、以「。」结尾、≠ 原 desc）。
21. **首屏音频与档案拆分的约定**：首屏组件（`ui.tsx / TopBar / BottomNav / Overlays / App`）只能从 `src/audio/sfxBridge.ts` 导入音频 API（`import type { SfxName, MusicScene } from '../audio/sfx'` 不产生运行时代码），不要直接 `import` `audio/sfx`；懒加载模块可直接 import `audio/sfx`。`species.ts` 不再写 `lore` 字段（`Species.lore` 改为可选），新增灵兽的档案文本追加到 `src/data/lore.ts` 的 `SPECIES_LORE`，读取用 `loreOf(sp.id)`（该文件只被懒加载模块引用，不进首屏）。
22. **技能升级 UI 的 e2e 依赖**：`MonsterDetailModal` 的技能区 testid（`skill-item-${i}`、`skill-lv-${i}`、`skill-up-${i}`、`skill-cap-${i}`）与「赤焰狐第 1 个技能 `chiyan_s1` 4★ Lv.1→2 扣 6000 金币」是 e2e 第 11 步的断言对象；改技能顺序、消耗公式或 4★ 初始星级时需同步 `scripts/e2e.mjs`。

---

## 7. 交接检查清单（接手第一天 / 给接手的智能体）

**0. 当前状态一句话**：W1 / W2 / W3 / W4 + 2026-12-18 体验/平衡迭代（`57e2892`）+ **P1 第一批（`a83b5b5`）** + **P1 内容扩容第一批（`88f0cbe`）** + **P1 技能升级 + 首屏瘦身（`09e52fc`）** + **P1 HD 原型（`018fdb7`）** + **2026-12-25 试玩修复（`bfec2f5`）** + **闭环验收（`e77ef4d`）** + **体验与系统优化第一批（`d77c7b2`）** + **体验与系统优化第二批（队伍方案 + 星契羁绊 + 契约/觉醒设计文档 + 轻后端 MVP，`CONTENT_VERSION = '10'`）** + **星契契约 × 觉醒（2026-12-28，`CONTENT_VERSION = '11'`，§1.16）**已完成并推送，基线全绿（**249 单测 / 24 文件** / e2e 32/32 / 离线 8/8 / 预算 9 项 PASS；**预算 2026-12-28 再放宽为 首屏 JS 200 / 首屏 JS+CSS 250 / 全部 JS 280**，首屏 JS 126.1/200，余 **73.9 KB**；全部 JS 195.4/280，余 **84.6 KB**）；**门禁剩两项人工项**：① 真机 PWA 验收（已延后）；② HD 美术正式 gate（盲测 ≥5 人含 ≥3 新玩家 + 真机掉帧测量，原型已就绪）；W2 真人试玩已关闭（2 名、缺口 1 名）、跨日 ≥2 天回归窗口已满足（见第 4 节、`docs/W4_FREEZE_REPORT.md` §8、`docs/INTERNAL_TEST_CRITERIA.md`、`docs/W2_PLAYTEST.md`、`docs/W4_ART_GATE.md`）。不需要任何之前的对话上下文，读本文（尤其 §1.6 / §1.7 / §1.8 / §1.9 / §1.10 / §1.11 / §1.15 / §1.16 / §3 / §6 / §7）+ `README.md` + `docs/ROADMAP_REVIEW.md` 即可接手；下一个需求按路线图从当前基线继续（契约 / 觉醒专属立绘、后端部署与后端 P1、HD 美术 gate 重审、Capacitor 壳）。

- [ ] `git clone https://github.com/hanguopeng/ml1214.git && cd ml1214 && npm ci`
- [ ] `npm run verify`（约 10 秒）→ 全绿（typecheck + 249 单测 + build + 预算 9 项 PASS）；`npm run verify:all`（约 2 分钟）→ 全绿（再加 e2e 32/32 + 离线 8/8）；`npm run hd:gate` → 生成 HD 原型对比截图与尺寸 / 首帧耗时（需先 build）
- [ ] 读 `README.md`（玩法 + 架构）、`docs/ROADMAP_REVIEW.md`（执行进度快照、D4/D5/D6/D7/D11/D12、第五节排期、第六节决策门）、本文第 1.6 ~ 1.16 / 3 / 4 / 6 / 7 节、`docs/CONTRACT_DESIGN.md`（契约 × 觉醒实装版设计）、`docs/DEPLOY_BACKEND.md`（轻后端部署）、`docs/W4_FREEZE_REPORT.md`、`docs/W4_ART_GATE.md`；重点确认护盾上限、掉率、任务排序、自动战斗持久化、出场怪物聚合、资源本与省电模式、新符文掉落约束（只在第 6 章、不进秘境）、第 6 章平衡阈值、技能升级规则（只放大倍率/系数/概率、敌方 Lv.1、上限随星级）与 HD 原型约定（评估用、生产仍 16~20px、`FrameOp.over` 覆盖语义）
- [ ] 打开 <https://github.com/hanguopeng/ml1214/actions> 确认最近一次 main 推送的 CI 为 success
- [ ] 确认本机无残留的 4173 预览进程（`netstat -ano | grep ':4173' | grep LISTEN` → `taskkill //PID <pid> //F`），否则 e2e 会报「预览服务与当前 dist 不一致」
- [ ] 与负责人确认：真机 PWA 安装 + 离线 + 更新提示验收的补做时间（当前延后，发正式对外内测包前必须完成）
- [ ] 按 `docs/ROADMAP_REVIEW.md` 排后续：契约 / 觉醒专属立绘（负责人已拍板等其余部分完成后集中投入美术资源）、后端部署到负责人 4 核 4G 服务器与后端 P1、星塔扫荡专项会议、HD 美术 gate 重审（原型已交付，组织 ≥5 人盲测含 ≥3 新玩家 + 真机掉帧测量，见 `docs/W4_ART_GATE.md`）/ Android Capacitor 壳（有留存与资质门槛）；**预算已再放宽（首屏余 73.9 KB、全部 JS 余 84.6 KB），新页面 / 重数据仍建议放懒加载 chunk**
- [ ] 每个 PR/提交保持 `npm run verify:all` 全绿；推送到 `main` 自动触发 CI

**改代码前必须知道的 16 条红线**（详见第 3、6 节）：

1. 存档键名 `starbond-save-v1` 不要改；结构变更走 `CURRENT_SAVE_VERSION` + `MIGRATIONS[n]`（当前 v2），新字段同步 `types.ts` / `createInitialState` / `cloneData` / `pickData` / `mergePersisted`。
2. `public/sw.js` 的 `caches.match` 必须保留 `{ ignoreVary: true }`（否则离线全挂）；`public/sw.js` 的 `SW_BUILD = '__STARBOND_BUILD_HASH__'` 占位符必须保留（构建时由 `vite.config.ts` 注入，缺失会构建失败）。
3. `src/styles/fonts.css` 只保留 woff2 `@font-face`，不要恢复 `@fontsource` CSS 导入（会带回 1.47 MB woff）。
4. 首屏 JS 预算 126.1/200（余 73.9 KB，fail 模式；2026-12-23 负责人由 125 放宽到 140，**2026-12-28 负责人决定再次增加首屏容量：140→200 / 170→250 / 200→280，理由为部署到服务器后统一从服务器拉取、会走读取中加载条**）、全部 JS 195.4/280（余 84.6 KB）：新页面 / 重数据仍建议优先放懒加载 chunk（参考 `towerFloors.ts`、`data/lore.ts`、`sprites-hd.json`），`App.tsx` 已按屏幕 / 弹窗 / `Onboarding` `React.lazy`；首屏组件音频只走 `sfxBridge`。
5. 时间一律走 `clockNow()` / `setClock()`（不要直接 `Date.now()` / `new Date()`）；战斗随机走注入 seed（`mulberry32`）。
6. 数值闸门：`tests/balance.test.ts`（n=100）与 `tests/w3.test.ts`（n=20）改数据后必须重跑并重新校准；`tests/content.test.ts` 的 6-1~6-4 平衡冒烟（`r61 ≥ 0.6`、`r62 ≥ 0.4`、`r63 ≤ 0.6`、`r64 ≤ 0.5`）同样是闸门；阈值改动在提交说明写理由。护盾系数改动同时同步 `species.ts` 描述与 `tests/content.test.ts` 期望表。**`tests/acceptance.test.ts`（n=40）是 2026-12-25 试玩报告闭环验收闸门（普通关胜场 ≤25 回合、BOSS 关 ≤40 回合、初始队每只每场出手且单只输出占比 ≤80%、初始队 1-1~1-4 胜率 ≥95%），改关卡 / 初始阵容 / 战斗公式后必须重跑并校准；关卡级倍率统一用 `stages.ts` 的 `sc(waves, hp, atk)` 乘法叠加。`tests/rewards.test.ts`（5 项）是奖励对齐守卫：主线 / 秘境 / 星塔 / 周常奖励逐级不倒退，星塔 BOSS 层（5 的倍数）按下一层档位发放，改金币 / 经验 / 奖励公式后必须重跑。**
7. E2E 不要新增固定 `waitForTimeout`，用 `waitForSelector / waitForFunction / waitToast / waitState`；新 UI 加 `data-testid`；埋点漏斗顺序断言在 e2e 第 28 步（`onboard → onboarding_step → tutorial_done → battle_start …`）。
8. 内容 / 数值改版时手动把 `vite.config.ts` 的 `CONTENT_VERSION` +1（当前 `'11'`，2026-12-28 星契契约 × 觉醒从 `'10'` 升级）；`npm run e2e` 前需先 `npm run build`（脚本会校验 dist 新鲜度）。
9. 护盾上限 `SHIELD_MAX_HP_RATIO = 0.5`（目标生命 50%）与 9 个护盾技能系数（含 `yanjia_s2` 12%生命+20%攻击）不可随意放宽；改动后必须跑 `tests/balance.test.ts`、`tests/content.test.ts`、`tests/battle.test.ts`，并保持技能描述与 `tests/content.test.ts` 期望表一致。新符文套装只在第 6 章掉落、不进秘境（`ALL_SETS` 不扩）；图鉴 / 成就旧 id 保留。
10. 技能升级只放大 `damage.mult`、`heal` / `shield` 系数、`status.chance`，**不动冷却 / 回合数 / 段数 / 无视防御 / 吸血 / 推拉条**；敌方恒为 Lv.1；`Monster.skillLv` 为可选字段不升存档版本；新增灵兽的 `lore` 写 `src/data/lore.ts` 不写 `species.ts`；首屏组件不直接 import `audio/sfx`（走 `sfxBridge`）。
11. HD 原型只用于灵兽详情「HD 原型预览（评估用）」面板：**正式美术 gate 未通过前不要把 `HdSprite` / `sprites-hd.json` 用到战斗、列表或图鉴**，生产默认维持 16~20px 占位；`sprites-hd.json` 须 ≤80 KB raw 且基础立绘落在 40×40 安全区（`[4,43]`）；`FrameOp.over` 是覆盖语义（`patch` 仍是只补透明格）；修改原型后重跑 `python scripts/build_hd_sprites.py` 与 `npx vitest run tests/hd.test.ts`。
12. **初始阵容（P0-7）不要回退**：初始 4 只 = 赤焰狐 4★Lv.10（6 件猛攻/守护 3★+3）+ 露水灵鲤 3★Lv.8 + 火苗猪/水滴 2★Lv.5（各 6 件致命 4★+2，独立随机序列 `mulberry32(20261216)`），初始符文共 24 件；`tests/balance.test.ts` 的 STARTER、`tests/acceptance.test.ts`、`tests/w4.test.ts`（`runeCount 24`）、`tests/systems.test.ts`（`monsters[1]` 未配装）与 e2e 初始队断言都依赖它。
13. **关卡级难度倍率统一走 `sc(waves, hp, atk)`（`stages.ts`）/ `towerScale`（`towerFloors.ts`）**，与 `e()` 的 `hpScale / atkScale` 乘法叠加，不要直接改 `hpScale` 覆盖既有值（秘境 15 层内层 1.6 / 1.2 会被冲掉）。
14. **轻后端契约**：`server/app.mjs` 零 npm 依赖（只用 `node:http` / `node:sqlite` / `node:crypto`），新增接口不得引入依赖；云存档复用 `exportSaveData()` / `importSaveData()`（`starbond-save` 格式，`data.version` 必须为数字）；客户端 `src/game/cloud.ts` 只在用户点击设置页「云存档与排行榜」按钮时发请求（**e2e 不点连接云端**，否则无后端时 404 会被计入 console error）；`tests/server.test.ts` 用 `:memory:` SQLite + 注入 `secret`，`tests/cloud.test.ts` mock `fetch` 与 `localStorage`。
15. **星契羁绊（图鉴收集加成）只作用于非战斗收益**（金币 / 灵兽经验 / 符文粉尘），封顶 +6% / +2%（`src/game/bonds.ts`），不得改成战斗属性或调大上限；`tests/bonds.test.ts` 与 `tests/rewards.test.ts` 是守卫。
16. **星契契约 × 觉醒只放大既有字段或追加次级效果**：`ContractMod` 仅 `scale / add / flag / stat`，**不改冷却 / 段数 / 既有回合数 / 既有 chance 只增不减**；`applyContractAndAwaken` 觉醒 mods 先、契约 mods 后，未契约未觉醒返回原引用；敌方 `buildEnemyWaves` 不读 `contract / awakened`；契约石来源与消耗见 §1.16 / 红线 48~49（资源本不产石、契约本不产符文灵兽、剧情第 1 章不掉）；觉醒不可逆（`resetContract` 不清 `awakened`）；`tests/contract.test.ts` 是守卫（含 n=40 闸门：满级觉醒队 6-4 ≤95%），再加强契约 / 觉醒必须重跑。

---

## 8. 关键文件索引

| 文件 | 内容 |
| --- | --- |
| `README.md` | 项目说明书：快速开始、玩法系统、技术架构、测试与质量门禁、美术素材管线、部署、后续方向 |
| `docs/ROADMAP_REVIEW.md` | 4 周计划评审纪要与最终方案（D1~D12、N1~N6、排期、决策门、停止线、表决记录、三条路线） |
| `docs/HANDOVER.md` | 本文：交接手册 |
| `docs/W4_FREEZE_REPORT.md` | W4「冻结」执行与验收记录（flaky 修复、回归实测、SW 更新、余量项、待人工门禁） |
| `docs/W4_ART_GATE.md` | W4 D3 美术正式 gate 记录（不通过：原型未就绪，维持 16~20px） |
| `docs/ART_ASSETS_SPEC.md` | 美术资源需求清单（交给图像生成模型的任务书）：29 只灵兽 HD 立绘 / 9 帧动画 / 觉醒立绘、背景、图标、插画规格与提示词模板 |
| `docs/INTERNAL_TEST_CRITERIA.md` | N6 内测口径（对象 / 人数 / 渠道 / 回收内容 / 停止线与回滚条件） |
| `docs/W2_PLAYTEST.md` | W2 D5am 真人试玩记录（2026-12-19，2 名玩家、无明显卡点、低于 ≥3 名口径缺口 1 名，负责人确认关闭） |
| `.workbuddy-ai/meeting/` | 评审会过程记录（`brief.md`、`round1/`、`round2_digest.md`、`round2/`、`round3_draft.md`、`round3/`） |
| `.workbuddy-ai/memory/2026-12-17.md` | 当日工作日志（评审会结论摘要、W1 实施细节与踩坑） |
| `.workbuddy-ai/memory/2026-12-18.md` | W2 + W3 + W4 实施记录（W2/W3 见原记录；W4：修 flaky、SW 构建哈希注入与更新提示、离线 8 步、生涯统计、合成器场景变体、美术 gate / N6 文档、预算实测） |
| `.workbuddy-ai/memory/2026-12-21.md` | P1 实施记录：门禁收口（W2 试玩 2 名、PWA 延后、跨日窗口）、P1 第一批（省电模式与资源本设计、数值、e2e 与预算实测）、P1 内容扩容第一批（2 套新符文 / 4 只新灵兽 / 第 6 章设计、数值、掉落约束、平衡冒烟、e2e 第 8 步、预算实测与踩坑） |
| `docs/ART_PROMPTS.md` | 美术生成提示词手册（背景与技能特效） |
| `budget.json` / `scripts/check-budget.mjs` | 体积预算阈值与检查脚本（`enforce: true`） |
| `scripts/e2e-common.mjs` / `e2e.mjs` / `e2e-offline.mjs` | E2E 公共工具 / 核心流程 30 步 / 离线验收 8 步 |
| `.github/workflows/ci.yml` | CI 工作流 |
| `src/game/save/*`、`src/game/telemetry.ts`、`src/game/clock.ts`、`src/components/ErrorBoundary.tsx` | W1 新增核心模块 |
| `tests/migration.test.ts`、`tests/telemetry.test.ts`、`tests/fakeStorage.ts` | W1 新增测试与测试替身 |
| `tests/balance.test.ts`、`tests/tutorial.test.ts`、`tests/readability.test.ts`、`src/styles/tutorial.css` | W2 断言闸门 / 引导链测试 / 可读性测试 / 引导样式 |
| `tests/w3.test.ts`、`src/styles/w3.css`、`src/data/checkin.ts`、`src/data/tower.ts`、`src/data/towerFloors.ts`、`src/game/battle/defs.ts`、`src/modals/CheckinModal.tsx` | W3 测试（31 项）/ W3 样式 / 7 日签到数据 / 爬塔奖励与周常档位 / 星塔 30 层波次（懒加载） / 战斗定义注册表 / 签到弹窗 |
| `tests/w4.test.ts`、`src/game/swUpdate.ts`、`src/components/SwUpdatePrompt.tsx`、`src/game/career.ts` | W4 测试（6 项）/ SW 更新状态与刷新提示组件 / 只读生涯统计 |
| 后续迭代关键文件（`57e2892`） | `src/game/store.ts`（`sortMissionViews`）、`src/data/stages.ts`（`previewEnemies` + `fodderChance`）、`src/game/constants.ts`（`SHIELD_MAX_HP_RATIO`）、`src/game/battle/engine.ts`（`applyShield` 上限）、`src/data/species.ts`（8 护盾系数/描述）、`src/game/stats.ts`（`computeBaseStats`）、`src/modals/MonsterDetailModal.tsx`（基础+附加）、`src/screens/AdventureScreen.tsx`（出场怪物预览）、`src/screens/BattleScreen.tsx`（自动开关持久化）、`src/modals/MissionsModal.tsx`（可领取排序） |
| P1 第一批关键文件（2026-12-21） | `src/data/resource.ts`（`RESOURCE_STAGE`）、`src/game/powerSave.ts`、`src/game/progression.ts`（`rollResourceRewards`）、`src/game/store.ts`（`sweepResource` / `applyResourceWinToDraft` / `settings.powerSave` / `resourceRuns`）、`src/screens/AdventureScreen.tsx`（第 4 页签「资源本」）、`src/modals/SweepModal.tsx`、`src/modals/SettingsModal.tsx`（省电模式开关）、`src/components/ui.tsx`（`Sprite` 省电停帧）、`src/styles/a11y.css`（`html.power-save`）、`tests/p1.test.ts`（13 项） |
| P1 内容扩容第一批关键文件（2026-12-21） | `src/data/runes.ts`（`breaker` 破军 / `aegis` 圣佑 + `RUNE_SET_ORDER`）、`src/game/types.ts`（`RuneSetId`）、`src/data/species.ts`（`kunpeng / yanjia / tianma / shuita`）、`src/data/stages.ts`（第 6 章「星海彼岸」6-1~6-4 + `STORY_RUNE_SETS[6]`）、`scripts/build_sprites.py`（4 套立绘 + 4 个攻击关键帧补丁 + `WIDTHS`）→ `src/art/sprites.json`、`src/data/collection.ts`（`c_29`）、`src/data/achievements.ts`（`a_stage_24 / a_codex_29`）、`tests/content.test.ts`（新符文约束 + 6-1~6-4 平衡冒烟）、`tests/runes.test.ts`（新套装 2/4 件叠加）、`tests/sprites.test.ts` / `tests/w4.test.ts` / `tests/systems.test.ts`、`scripts/e2e.mjs`（第 8 步第 6 章）、`vite.config.ts`（`CONTENT_VERSION = '5'`） |
| P1 技能升级 + 首屏瘦身关键文件（2026-12-23） | `src/game/skills.ts`（技能升级规则 / 缩放 / 模板描述）、`src/game/types.ts`（`Monster.skillLv?`、`Species.lore?`）、`src/game/store.ts`（`upgradeSkill`）、`src/game/battle/units.ts`（`buildAllyUnits` 按等级缩放）、`src/modals/MonsterDetailModal.tsx`（技能升级 UI + `loreOf`）、`src/audio/sfxBridge.ts`（合成器懒加载转发层）、`src/App.tsx`（`Onboarding` lazy）、`src/data/lore.ts`（29 条档案 + `loreOf`）、`src/data/species.ts`（删 `lore`）、`src/modals/CollectionModal.tsx` / `GachaModal.tsx` / `src/screens/SummonScreen.tsx`（改 `loreOf`）、`tests/skills.test.ts`（8 项）、`scripts/e2e.mjs`（第 11 步技能升级断言）、`vite.config.ts`（`CONTENT_VERSION = '6'`） |
| P1 HD 原型关键文件（2026-12-23） | `scripts/build_hd_sprites.py`（九尾天狐 48×48 原型生成与校验）→ `src/art/sprites-hd.json`（4.6 KB raw）、`src/art/frames.ts`（`FrameOp.over` 覆盖补丁 + `ms` + `applyOver`）、`src/art/hd.ts`（动态 import 加载 / 逐帧 dataURL / `HD_PROTOTYPE_IDS`）、`src/components/HdSprite.tsx`、`src/modals/MonsterDetailModal.tsx`（`hd-prototype` 评估面板）、`src/styles/global.css`（`.hd-proto-grid / .hd-proto-cell / .hd-sprite`）、`scripts/hd-gate.mjs`（`npm run hd:gate` 截图与耗时）、`tests/hd.test.ts`（10 项）、`docs/W4_ART_GATE.md`（P1 HD 试点重启章节） |
| `.workbuddy-ai/memory/2026-12-23.md` | P1 技能升级 + 首屏瘦身 + HD 原型记录：首屏拆包 sourcemap 分析、技能升级规则 / 数值 / 平衡影响、模板描述 `%%` 踩坑、预算放宽（125/155/180 → 140/170/200）、HD 原型设计与 `over` / `ms` 扩展、`hd:gate` 实测与 gate 状态 |


---

## 1.12 2026-12-25 试玩修复（P0/P1 清单）

来源：`C:/Users/韩国鹏/Downloads/星契灵兽-P0P1修复清单.md`（三轮真实点击试玩）。**注：本节的数值与余量为当时（`bfec2f5`）实测；闭环验收（§1.13）对关卡倍率、初始阵容、秘境/星塔再次校准，最终数字以 §1.13 为准。** 全部改动已本地验证：**192 单测 / 17 文件**、typecheck、build、budget 9 项 PASS（首屏 JS 122.2/140 KB 余 17.8；全部 JS 185.4/200 KB 余 14.6；CSS 19.5/32；最大懒加载 chunk 21.9/60）、e2e 30/30、离线 8/8、`hd:gate` 通过；`CONTENT_VERSION = '7'`。

### 已修复项

| 项 | 改动要点 | 文件 |
| --- | --- | --- |
| P0-1 难度断崖与拖局 | 2-1~3-4 敌方等级/波次重排（2-4 BOSS 赤焰狐 4★12；3-1~3-3 入门 4★ 队 100%/100%/100% 且 29/36/40 回合；3-4 入门队 46%、同等队 100%/43 回合）；敌方治疗每次 ×0.55（最低 15%）另 ×0.7、敌方护盾 ×0.6；新增 `EnemySpec.atkScale` 校准 6-3（1.15，55%）、6-4（1.15/1.25，40%）；战斗新增 `battle-skip` 跳过按钮 | `src/data/stages.ts`、`src/game/types.ts`、`src/game/battle/engine.ts`、`src/game/battle/units.ts`、`src/screens/BattleScreen.tsx`、`tests/balance.test.ts` |
| P0-2 破墙与确定性成长 | 第 3 章起灵宠掉落 3★/4★/5★（`fodderStar`，3-1~3-4 3★、4 章 4★、6 章 5★）；灵宠掉率 20% / BOSS 35%（原 5%/10%）；入门 4★ 队可不抽卡通过 3-1~3-3 | `src/data/stages.ts`、`src/game/progression.ts`、`src/game/store.ts`、`tests/content.test.ts`、`tests/p1.test.ts` |
| P0-3 战斗可读性 | 敌方站位上移/缩小、名牌层级修正；`atbSnapshot()` + `predictOrder` 去重；行动条显示速度数字 + 进度条；敌方治疗/辅助威胁标签 `unit-threat`；克制箭头 `unit-adv`；自动策略第 5 档 `focus`（优先集火敌方治疗/辅助，仅我方生效以保持数值基线） | `src/game/battle/engine.ts`、`src/game/battle/ai.ts`、`src/game/types.ts`、`src/screens/BattleScreen.tsx`、`src/styles/global.css` |
| P0-4 升星文案与智能填充 | 横幅/弹窗统一 `STAR_UP_COST`；智能填充优先 Lv.1 素材 + 显示全部已选素材名单（名字/星级/等级）+ 已升级单位警示；升星成功态弹窗（`starup-success` / `starup-success-ok`） | `src/modals/StarUpModal.tsx`、`src/game/store.ts`、`src/modals/MonsterDetailModal.tsx` |
| P0-5 扫荡成本与经济 | 扫荡/资源本升级不发升级体力（`noLevelStamina`），连续扫荡体力严格净减少；关卡金币整体上调；资源本每日 5 次（金币 1100~1400，×5 选项）；星塔金币 `(700+f×220)×mul`；灵露/召唤卷掉率 ×0.85 / ×0.8 | `src/game/store.ts`、`src/data/stages.ts`、`src/data/resource.ts`、`src/data/tower.ts`、`src/screens/AdventureScreen.tsx` |
| P0-6 6★ 里程碑（方案 B：不做觉醒） | 5★→6★ 素材 5→3（`STAR_UP_COST[5]=3`）；升星成功态展示 5★/6★ 里程碑（光环形象 + 技能上限）；高星光环标识；主页「下一成长里程碑」面板（目标、材料需求与已有数量、解锁上限、获取路径） | `src/game/constants.ts`、`src/modals/StarUpModal.tsx`、`src/screens/HomeScreen.tsx`、`src/modals/TeamModal.tsx` |
| P0-7 慢速单位出手与贡献反馈 | 首轮行动条按速度压缩至 45%~100%，行动条跨波次保留；结算面板标注输出/治疗/承伤标识；结算列出本场生效套装（2/4 件套）；初始阵容等级差保留（Lv.10 主力 + Lv.8 奶妈 + 2 只 Lv.1 狗粮，因首轮保底 + 行动条保留，狗粮也能出手） | `src/game/battle/engine.ts`、`src/screens/BattleScreen.tsx` |
| P0-8 引导与队长技 | 引导扩为 7 步（新增 `m_team` 初次编队，`stats.teamEdits`）；编队弹窗显示队长技面板 `team-leader-skill` + 裸装/未配装标签与一键配装按钮；主页队伍槽「裸装」标记 | `src/data/missions.ts`、`src/game/missions.ts`、`src/game/store.ts`、`src/screens/HomeScreen.tsx`、`src/modals/TeamModal.tsx` |
| P1-1~P1-5 战斗体验 | 技能需二次点击确认（`skill-confirm-tip`）；受击闪白/抖动加强 + 死亡消散；策略菜单打开暂停；结算/关卡详情写明星级标准；倍速按钮显示当前倍速并写入设置 | `src/screens/BattleScreen.tsx`、`src/screens/AdventureScreen.tsx`、`src/styles/global.css` |
| P1-6~P1-13 状态文案 | 签到「明日可领」；保底规则说明 `pity-rule`；体力溢出显示 `cap+溢出`；空星 `☆`；主页收集度 `discovered/29`；2-4 文案改「赤焰狐」+ NEW 判定合并图鉴；HD 原型预览改 `?hd=1` 开关（`isHdPreviewEnabled`） | `src/modals/CheckinModal.tsx`、`src/screens/SummonScreen.tsx`、`src/game/progression.ts`、`src/components/TopBar.tsx`、`src/components/ui.tsx`、`src/screens/HomeScreen.tsx`、`src/game/store.ts`、`src/data/stages.ts`、`src/modals/MonsterDetailModal.tsx`、`src/art/hd.ts`、`scripts/hd-gate.mjs` |
| P1-14 高星形象 | 5★/6★ 灵兽在详情、编队、主页、升星成功态显示金色光环；完整高星专属立绘仍需美术资源（见遗留） | `src/styles/global.css`、`src/modals/MonsterDetailModal.tsx`、`src/modals/StarUpModal.tsx` |
| P1-15~P1-18 养成流程 | 一键用灵露升满（`potion-max`）；技能升级前后预览（`skill-next-i`）；空符文槽点击弹出可选符文列表（`rune-picker` / `rune-pick-{id}`）；结算列出套装贡献（`result-sets`） | `src/modals/MonsterDetailModal.tsx`、`src/screens/BattleScreen.tsx` |
| P1-19 / P1-20 UI | 失败结算新增「一键去强化」「强化符文」按钮；toast 移至底部且仅保留最新一条；切页回顶 | `src/screens/BattleScreen.tsx`、`src/game/uiStore.ts`、`src/App.tsx`、`src/styles/global.css` |
| P1-21 / P1-22 | 桌面端 ≥900px 显示背景与居中说明 `desktop-note`；商店补充说明（单机刷取、离线仅体力恢复、暂无竞技场与离线挂机收益） | `src/App.tsx`、`src/modals/ShopModal.tsx`、`src/styles/global.css` |

### 数值校准实测（n=100 固定种子，`tests/balance.test.ts`）

- 新手队：1-1 100% / 6.1 回合，1-2 100% / 12.6，1-3 100% / 18.5，1-4 100% / 20.7 / 存活 3.01
- 进阶队：2-1 100% / 20.3，2-2 100% / 23.0，2-3 100% / 24.1，2-4 92% / 41.2（+2 级 99%，+4 级 100%）
- 第三章入门队（4★ Lv.14~15 + 3★ 符文 +6）：3-1 100% / 28.9，3-2 100% / 35.8，3-3 100% / 40.4，3-4 46%
- 第三章同等队（4★ Lv.18/16 + 4★ 符文 +6）：3-1 100% / 16.8，3-2 100% / 24.2，3-3 100% / 25.1，3-4 100% / 42.7
- 中后期队：秘境 12 层 100%，13 层 46%，14 层 94%，15 层 0%
- 毕业队：14 层 100%，15 层 90%；星塔 26F 100% / 30F 75%；周常得分中位数 进阶 6411 / 中后期 30921 / 毕业 55613
- 内容冒烟：4-1 100%、5-4 60%、6-1 100%、6-2 100%、6-3 60%、6-4 40%、秘境 11 层 100%、15 层 80%；技能升级 6-4 Lv.1 40% → 满技能 90%

### 遗留 / 说明

- **P1-7（星塔 Lv.5 解锁）**：在当前源码与试玩构建中均未找到「星塔 Lv.5 解锁」文案；星塔入口不设等级门槛（主页快捷入口与冒险页签直接可进，层数由历史最高层逐层解锁），疑为试玩记录误记；本次未改星塔解锁逻辑。
- **P1-14 高星专属立绘**：已加高星光环标识，但「曜光麒麟金发人形 / 赤焰狐像小狗」属于占位像素画的形象设计问题，需要重做精灵资产（`scripts/build_sprites.py`）或等待 HD 美术 gate，不在本次代码修复范围内。
- **P0-6 觉醒**：按方案 B 处理（不做觉醒，下调 6★ 门槛 + 里程碑演出 + 技能上限/形象光环），未新增觉醒系统。
- **P0-2 星塔/秘境难度对齐**：秘境 13~15 层与第 6 章已校准；星塔 30 层与周常计分关已随新行动条机制重校准；确定性成长线通过提高灵宠掉率 + 3 章起高星灵宠掉落实现，未新增定向碎片/素材关卡。
- **竞技场 / 离线挂机收益**：未做（单机刷取定位），已在商店说明中明确。

---

## 1.13 2026-12-25 试玩报告闭环验收（`CONTENT_VERSION = '8'`）

目标：按试玩报告的量化验收线对「P0/P1 修复」做闭环——**普通关胜场 ≤25 回合、BOSS 关 ≤40 回合、初始队每只每场至少出手 1 次、单只输出占比不再长期 >80%**，并保持 3 章前可见里程碑、不抽卡可推进、连续扫荡体力净减。新增 `tests/acceptance.test.ts`（n=40 固定种子）作为常驻闸门。

### 改动

| 模块 | 改动 |
| --- | --- |
| 关卡倍率 | `src/data/stages.ts` 新增 `sc(waves, hp, atk)`（乘法叠加，保留 `e()` 原 `hpScale/atkScale`），按验收线压低血量、BOSS 关补攻击：1-2 `(1.25,1)`、1-3 `(1.2,1)`；2-4 `(0.9,1.05)`；3-1 `(0.8,1)`、3-2 `(0.68,1)`、3-3 `(0.6,1)`、3-4 `(0.6,1.6)`；4-1 `(0.68,1)`、4-2 `(0.42,1)`、4-3 `(0.38,1)`、4-4 `(0.45,1.5)`；5-1 `(0.45,1)`、5-2/5-3 `(0.42,1)`、5-4 `(0.4,1.6)`；6-1 `(0.42,1)`、6-2 `(0.37,1)`、6-3 `(0.335,2.18)`、6-4 `(0.46,2)`（6-3/6-4 原 `e()` 第 5 参 `atkScale` 移除，统一由 `sc` 控制）；秘境 12 层 `(0.6,1)`、13 层 `(0.8,1.5)`、14 层 `(0.6,1.5)`、15 层 `(0.64,1.4)`（内层 `hpScale 1.6/1.2` 保留） |
| 星塔 | `src/data/towerFloors.ts` 新增 `towerScale`：20 层起 `(0.6, 1.25)`（25~29 层 `atk 1.35`），塔顶 30 层 `(0.6, 1.25)`；1~19 层不变 |
| 初始阵容（P0-7） | `src/game/store.ts` 初始两只 2★ 伙伴（火苗猪 / 水滴）Lv.1 → **Lv.5**，各穿 6 件致命 4★+2（独立 `mulberry32(20261216)` 序列，初始符文 12 → 24 件；升星消耗时符文自动卸下回背包） |
| 战斗顶部回合数 | `src/screens/BattleScreen.tsx` 新增 `battle-turn`（` · 回合 N`，随 `nextTurn` / 行动 / 跳过实时更新，初值 0），与结算面板「回合 N」同口径（`engine.turnCount` 行动次数） |
| 测试 | 新增 `tests/acceptance.test.ts` 4 项（n=40）；`tests/balance.test.ts` STARTER 同步真实初始队、阈值收紧（2-4 ≤40 回合；第三章入门/同等队 3-1~3-3 ≤25 回合、3-4 ≤40）；`tests/systems.test.ts` 改用 `monsters[1]`；`tests/w4.test.ts` `runeCount 24`；`scripts/e2e.mjs` 新增初始队（全员 Lv.5+、符文 ≥18 件）与 `battle-turn`（初始「回合 0」、行动后递增）断言 |

### 验收实测（`tests/acceptance.test.ts`，n=40 固定种子）

| 队伍 | 关卡 | 胜率 | 胜场回合 | 备注 |
| --- | --- | --- | --- | --- |
| 初始队（真实初始档） | 1-1 / 1-2 / 1-3 / 1-4 | 100% | 5.0 / 11.5 / 15.8 / 16.2 | 未出手 0%；单只最大输出占比 69% / 78% / 76% / 73%（均 ≤80%） |
| 进阶队 | 2-4（BOSS） | 93% | 35.7 | ≤40 |
| 4 章中后期队 | 4-1 / 4-2 / 4-3 | 100% | 23.4 / 22.9 / 22.9 | 普通关 ≤25 |
| 4 章中后期队 | 4-4（BOSS） | 73% | 37.0 | ≤40 |
| 毕业队 | 5-1 / 5-2 / 5-3 / 6-1 / 6-2 | 100% | 23.9 / 23.0 / 24.1 / 24.0 / 24.6 | 普通关 ≤25 |
| 毕业队 | 5-4（BOSS） | 93% | 33.9 | 胜率 ∈[65%,95%] |
| 毕业队 | 6-3 / 6-4（BOSS） | 45% / ~40~50% | 24.3 / ≤40 | 6-3 ∈[40%,60%]、6-4 ∈[35%,50%] |
| 中后期队 | 秘境 12 / 13 / 14 层 | 100% / 55% / 98% | 26.0 / 24.2 / 38.7 | ≤45 |
| 中后期队 | 秘境 15 层 | 0% | — | ≤10% |
| 毕业队 | 秘境 15 层 | 90% | 34.4 | ≥85% 且 ≤40 |

平衡测试（n=100）同步实测：新手 1-1/1-2/1-3/1-4 = 100% / 6.8·9.5·12.2·19.3 回合；进阶 2-1~2-3 = 100% / 20.3·23.0·24.1，2-4 = 93% / 37.8；第三章入门 3-1/3-2/3-3 = 100% / 22.5·22.7·19.6，3-4 = 38%；同等队 3-1/3-2/3-3 = 100% / 12.2·12.9·11.5，3-4 = 100% / 26.7；秘境 12 层 100% / 25.6、13 层 59% / 28.3、14 层 96% / 42.3、中后期 15 层 0%、毕业 15 层 89% / 40.6；星塔中后期 11 层 100% / 25 层 100% / 30 层 10%，毕业 26 层 100% / 30 层 70%；周常未改（BOSS Lv.28 / `hpScale 3.8`）。内容冒烟（10 种子）：4-1 100%、5-4 80%、6-1 100%、6-2 100%、6-3 50%、6-4 40%、秘境 11 层 100%、15 层 80%；技能升级 6-4 Lv.1 40% → 满技能 100%。

### 回归

- `npm run verify:all` EXIT=0：**196 单测 / 18 文件**、e2e 30/30、离线 8/8、预算 9 项 PASS（首屏 JS 122.3/140 KB 余 17.7；首屏 JS+CSS 141.9/170；全部 JS 185.7/200 KB 余 14.3；CSS 19.5/32；最大懒加载 chunk 21.9/60；单图 194.4/250；图片 600.7/800；`sprites.json` 47.6/60；woff2 600.4/700），日志 `preview/verify-all-1225-acceptance.log`；`npm run hd:gate` 通过（尺寸 96×96 安全区 80px、首帧解码 0.10 ms）。SW 预缓存 29 条。
- **未做 / 遗留**：① 真人回归试玩（脚本化验收已闭环，真人试玩未重新组织）；② 真机 PWA 验收（延后）；③ HD 美术正式 gate 盲测；④ P1-7 星塔解锁确认（源码无 Lv.5 门槛，见 §1.12 遗留）；⑤ 下一阶段「体验与系统优化」（星塔/秘境奖励对齐、战斗体验打磨、预算瘦身）在 §1.13 之后进行。

---

## 1.14 2026-12-25 体验与系统优化（第一批，`CONTENT_VERSION = '9'`）

接在闭环验收（§1.13）之后，围绕「奖励对齐 / 战斗操作手感 / 星塔说明」做的一批小步优化，全部带守卫或断言。

| 项 | 问题 / 改动 | 文件 |
| --- | --- | --- |
| 奖励对齐守卫 | 新增 `tests/rewards.test.ts`（5 项）：主线 24 关金币 / 灵兽经验 / 星契师经验随进度不倒退、跨章首关不低于上一章末关；BOSS 关体力 ≥ 同章前一关且全部关卡体力 ∈[4,12]；秘境 15 层金币 / 经验 / 符文数量不倒退且 BOSS 层溢价；星塔 30 层金币 / 粉尘 / 灵露 / 经验逐层不倒退；周常 4 档分数与奖励递增；星塔单层金币 ≥ 1-1 上限且 ≤ 6-4 上限（不取代主线刷取） | `tests/rewards.test.ts` |
| 星塔 BOSS 层奖励回落（守卫发现） | 旧公式 BOSS 层（5 的倍数）金币 / 粉尘 ×1.5 → 第 6 层金币 2020 低于第 5 层 2700，打完 BOSS 下一层反而变少。改为 **BOSS 层按「下一层档位」发放**（提前拿下一档，第 5 层 = 第 6 层 = 2020 金币），逐层单调不降；`tests/w3.test.ts` 对应断言同步 | `src/data/tower.ts`、`tests/w3.test.ts` |
| 第 6 章首关金币倒挂（守卫发现） | 6-1 金币 6160–7260 低于 5-4 的 6240–7440。上调为 6-1 `[6800,8100]`、6-2 `[7150,8500]`、6-3 `[7600,9000]`、6-4 `[8300,9800]`，跨章单调 | `src/data/stages.ts` |
| 战斗技能悬停预览 | 桌面悬停 / 键盘聚焦技能按钮时 `battle-desc` 预览该技能说明（`data-preview="on"`），移开恢复；不改变选中态、不弹确认提示，移动端保持「首点选中看说明、再点确认」；e2e 第 4 步新增断言 | `src/screens/BattleScreen.tsx`、`scripts/e2e.mjs` |
| 星塔说明与 P1-7 结论 | 冒险页星塔说明改为「逐层挑战 30 层星塔（无等级门槛，按历史最高层逐层解锁）……BOSS 层（5 的倍数）提前发放下一层档位奖励」；复核源码 / 构建 / 文档均无「星塔 Lv.5 解锁」，确认 P1-7 为试玩记录误记，不改解锁逻辑 | `src/screens/AdventureScreen.tsx` |
| 文案修正 | 周常 BOSS 注释 `hpScale 4` 改为与实际一致的 `3.8`（约 5.6 万生命） | `src/data/tower.ts` |

### 回归

- `npm run verify:all` EXIT=0：**201 单测 / 19 文件**（新增 rewards 5）、e2e 30/30、离线 8/8、预算 9 项 PASS（首屏 JS 122.3/140 KB 余 17.7；首屏 JS+CSS 141.9/170；全部 JS 185.8/200 KB 余 14.2；CSS 19.5/32；最大懒加载 chunk 21.9/60），日志 `preview/verify-all-1225-optimization.log`。
- 数值影响面：仅奖励发放（星塔 BOSS 层档位、第 6 章金币），战斗 / 胜率 / 回合闸门（`balance` / `acceptance` / `w3` / `content` / `skills`）全部维持通过。
- **仍待做**：预算瘦身（全部 JS 余 14.2 KB，下一批内容前建议把 `stages.ts` 波次拆懒加载或压缩首屏数据）；真人回归试玩；真机 PWA 验收（延后）；HD 美术正式 gate 盲测；P1-14 高星专属立绘。

---

## 1.15 2026-12-28 体验与系统优化（第二批）+ 轻后端 MVP（`CONTENT_VERSION = '10'`）

负责人对「星契契约 / 羁绊 / 队伍方案 / 星塔扫荡 / 轻后端」五个方向拍板后落地的第一批：**队伍方案、星契羁绊（非战斗数值口径）、契约 × 觉醒设计评审稿、轻后端 MVP（Docker 部署包）**；星塔扫荡暂缓（待专项会议）。

| 项 | 改动 | 文件 |
| --- | --- | --- |
| 队伍方案（预设编队） | `TeamPreset` 类型 + `TEAM_PRESET_MAX = 5`；`GameData.teamPresets`（旧档 `mergePersisted` 补 `[]`，不升存档版本）；store `saveTeamPreset / applyTeamPreset / renameTeamPreset / deleteTeamPreset`（应用时自动忽略已被消耗的灵兽并返回 `missing`，计入 `teamEdits`）；编队弹窗「队伍方案」区块（保存当前 / 应用 / 改名 / 删除，空名拒绝、超 5 个提示）；e2e 编队步骤补保存→下阵→应用恢复→改名→删除断言 | `src/game/types.ts`、`src/game/constants.ts`、`src/game/store.ts`、`src/modals/TeamModal.tsx`、`src/styles/global.css`、`tests/teams.test.ts`（6 项）、`scripts/e2e.mjs` |
| 星契羁绊（图鉴收集加成） | 按负责人要求**只做非战斗收益、控制数值**：每收集 5 种 +1% 金币与灵兽经验（25 种 +5%）、集齐 29 种再 +1%（满图鉴 +6%）；符文粉尘每 10 种 +1%、封顶 +2%；作用于 `applyWinToDraft`（主线/秘境/星塔/扫荡）、`applyResourceWinToDraft`（资源本）、`resolveWeeklyScore`（周常档位），按战斗前图鉴数计算；图鉴弹窗新增 `collection-bond` 面板（当前加成 + 下一档提示 + 「不影响战斗数值」说明），主页图鉴快捷入口显示 `金币+N%`；e2e 断言 | `src/game/bonds.ts`、`src/game/store.ts`、`src/modals/CollectionModal.tsx`、`src/screens/HomeScreen.tsx`、`src/styles/global.css`、`tests/bonds.test.ts`（5 项）、`scripts/e2e.mjs` |
| 星契契约 × 觉醒设计评审稿 | 新增 `docs/CONTRACT_DESIGN.md`：数据模型（`Monster.contract? / awakened?`、`ContractBranchDef` tier 1/2、`ContractMod`）、按定位的 3 分支模板与赤焰狐/沧溟龙姬/露水灵鲤示例、生效链路（`buildAllyUnits` 在技能升级之后套契约修饰层、敌方不读）、经济与重置、UI、数值边界（单分支等效增益 ≤15%，不改冷却/回合数/段数，`tests/contract.test.ts` 闸门设计）、觉醒系统提案与联动矩阵、实现拆分（C1/C2/A1/A2/V1）、5 个待拍板问题。**本轮不实装契约 / 觉醒代码** | `docs/CONTRACT_DESIGN.md` |
| 轻后端 MVP（零依赖） | `server/app.mjs`（`node:http` + `node:sqlite` + `node:crypto`）：设备匿名登录（HMAC 令牌 30 天、`sha256(deviceId:secret)` 不存明文）、云存档（`GET/PUT /api/save`，乐观锁 `revision`，冲突 409 返回服务端数据，`force` 覆盖）、排行榜（`GET /api/leaderboard` 公开、`/me`、`POST` 只保留最高分，星塔/周常按 ISO 周赛季、战力 `all`）、改名、内存限流、CORS、请求体上限；`server/index.mjs` 入口；`server/Dockerfile` + `deploy/Dockerfile.web`（Node 构建 dist → Caddy 托管 + 反代 `/api` 自动 HTTPS）+ `deploy/Caddyfile` + `docker-compose.yml` + `.env.example` + `.dockerignore`；`docs/DEPLOY_BACKEND.md` 部署 / 备份 / 升级 / API / 安全边界 | `server/`、`deploy/`、`docker-compose.yml`、`.env.example`、`.dockerignore`、`docs/DEPLOY_BACKEND.md`、`tests/server.test.ts`（5 项） |
| 云存档 / 排行榜客户端 | `src/game/cloud.ts`（设备码 `starbond-device-id`、令牌 `starbond-cloud-token`、revision `starbond-cloud-revision`；`cloudConnect / cloudUpload(force) / cloudDownload / cloudLeaderboard / cloudSubmitScore / cloudMyEntry / cloudDisconnect`；同源 `/api`、8 秒超时、失败静默不阻断单机与离线）；设置页「云存档与排行榜（测试版）」区块（连接云端 / 上传存档 / 从云端恢复（确认 + 自动备份）/ 三榜单前 20 / 提交我的成绩）；**只在点击按钮时发请求**（e2e 仅断言区块存在，不点击） | `src/game/cloud.ts`、`src/modals/SettingsModal.tsx`、`src/styles/global.css`、`tests/cloud.test.ts`（4 项）、`scripts/e2e.mjs` |

### 回归

- `npm run verify:all` EXIT=0：**221 单测 / 23 文件**（新增 teams 6、bonds 5、server 5、cloud 4）、e2e 30/30、离线 8/8、预算 9 项 PASS（首屏 JS 123.0/140 KB 余 17.0；首屏 JS+CSS 142.7/170；全部 JS 190.4/200 KB 余 9.6；CSS 19.7/32；最大懒加载 chunk 25.7/60；单图 194.4/250；图片 600.7/800；`sprites.json` 47.6/60；woff2 600.4/700），日志 `preview/verify-all-1228-opt2.log`。
- 体积变化：全部 JS 185.8 → 190.4 KB（+4.6 KB：`bonds.ts` 进首屏、`cloud.ts` 进 ModalHost 懒加载 chunk、ModalHost 25.7 KB）；**全部 JS 余量只剩 9.6 KB**，下一批内容前必须先把新数据拆懒加载或压缩。
- **未做 / 待办**：① 契约 tier 1 实现（等 `docs/CONTRACT_DESIGN.md` 评审拍板：觉醒是否立项、费用用金币+粉尘还是契约石、每只 3/4 分支、觉醒是否可逆、立绘投入）；② 星塔扫荡专项会议；③ 后端部署到负责人 4 核 4G 服务器（`docker compose up -d --build`，见 `docs/DEPLOY_BACKEND.md`）；④ 后端 P1：自动同步、账号绑定码、排行榜「我的名次」展示；⑤ 真人回归试玩、真机 PWA 验收（延后）、HD 美术 gate 盲测、P1-14 高星立绘。

---

## 1.16 2026-12-28 星契契约 × 觉醒（`CONTENT_VERSION = '11'`）

负责人对 `docs/CONTRACT_DESIGN.md` 评审稿 5 点拍板后的实装：① 觉醒立项、与契约 tier 同步做；② 引入「契约石」（剧情概率掉落 + 固定副本刷取）；③ 每只固定 3 个分支；④ 觉醒不可逆；⑤ 先做光环演出，专属立绘等其余部分完成后集中投入美术资源。设计文档已同步为实装版（`docs/CONTRACT_DESIGN.md`）。

| 项 | 改动 | 文件 |
| --- | --- | --- |
| 契约 / 觉醒数据（87 分支 + 29 觉醒） | 按 `Species.role` 模板生成 3 个分支（attack：`burn / burst / sustain`；defense：`shield / counter / control`；support：`heal / haste / cleanse`；speed：`pierce / break / suppress`），每只 3 个中文分支名 `BRANCH_NAMES`（29 只全覆盖）；`ContractBranchDef { id: `${speciesId}_${tag}`, speciesId, name, tag, tier1, tier2 }`、`ContractMod = scale / add / flag / stat`、`AWAKENS: Record<speciesId, { speciesId, statPct, mods }>`（末位技能质变：attack 追加 DEF_DOWN 50%；defense 追加全队护盾 5% 生命 + 20% 攻击 2 回合；support 追加全队 ATK_UP 2 回合；speed 追加敌方全体 atb -0.1） | `src/data/contracts.ts`（新）、`src/game/constants.ts`（`CONTRACT_MIN_STAR = 4`、`AWAKEN_STAT_PCT = 0.08`） |
| 契约 / 觉醒运行时 | `contractSignCost(baseStar, switching)`、`contractResetRefund(baseStar)`、`AWAKEN_COST = { gold: 30000, runeDust: 60, stones: 6 }`、`AWAKEN_REQ = { star: 6, level: 30 }`、`awakenRequirements`、`activeBranch / activeMods`、`applyContractAndAwaken`（觉醒先、契约后；未契约未觉醒返回原引用）、`contractCounterBonus`、`contractSkillDesc`、`describeMod / describeMods / branchText / awakenText`、`branchesOf / canSignStar` | `src/game/contracts.ts`（新） |
| 战斗与属性接入 | `computeStats(..., awakened)` 觉醒 hp / atk / def ×1.08（速度不变），`computeMonsterStats` 传 `!!monster.awakened`；`buildAllyUnits` 技能 = `applyContractAndAwaken(scaleSkill 后的技能)`、`counterChance = min(0.6, st.counterChance + contractCounterBonus)`；`buildEnemyWaves` 不读契约 / 觉醒 | `src/game/stats.ts`、`src/game/battle/units.ts`、`src/game/types.ts`（`Monster.contract? / awakened?`、`Resources.contractStones`、`DailyCounters.stoneRuns`、`RewardBundle / RewardSummary.contractStones`） |
| 契约石掉落与契约本 | 新档初始 2 枚；`storyStoneChance(chapter)` 第 2 章 8% 起每章 +2%（第 1 章 0%），`rollStageRewards` 命中 +1；第 2~6 章 BOSS 关（2-4 / 3-4 / 4-4 / 5-4 / 6-4）`firstClear.contractStones: 1`；契约本 `STONE_STAGE`（8 体力 / 每日 3 次 / 2-1 解锁 / 每次 1~2 石 + 金币 900~1200 / 经验 420+60 / 小灵露 1~2 中 15% 大 3%，不产符文与灵兽）；`applyWinToDraft / applyResourceWinToDraft` 累加 `contractStones`；`runResourceSweep(get, set, def, counter, runs)` 抽出，`sweepResource` 用 `resourceRuns`、`sweepContract` 用 `stoneRuns`；`mergePersisted` 旧档补 0 | `src/game/progression.ts`、`src/data/resource.ts`、`src/data/stages.ts`、`src/game/store.ts`、`src/game/uiStore.ts`（`SweepMode = BattleMode \| 'resource' \| 'stone'`） |
| store actions | `signContract(monsterId, branchId)`（存在 / 同物种 / 星级 / 同分支 / 金币 / 契约石校验，已有契约按切换 50% 收费并返回 `switched`）、`resetContract(monsterId)`（清 `contract`、退 30% 金币、不撤销觉醒）、`awaken(monsterId)`（已觉醒 / 星级 / 等级 / 契约 / 金币 / 粉尘 / 契约石校验，扣费写 `awakened: true`）、`sweepContract(runs)`；类型 `ContractOutcome / AwakenOutcome` | `src/game/store.ts` |
| 灵兽详情 UI 与光环演出 | 星契契约面板（`contract-panel`、`contract-stones`、`contract-locked`、`contract-branch-{id}`、`contract-sign-{id}`、`contract-reset-{id}`、`contract-t2-{id}`）与觉醒面板（`awaken-panel`、`awaken-done`、`awaken-req-star / level / contract`、`awaken-btn`）；技能描述改用 `contractSkillDesc` 即时刷新；签订 / 切换 / 重置 / 觉醒 toast 与二次确认；已觉醒头像 `.awaken-aura` 金色光环脉冲 + 名字行 `已觉醒` Tag；觉醒成功弹窗 `awaken-modal`（`awaken-aura` 舞台 + `awaken-ring` 旋转光环 + `awaken-success` + `awaken-branch-t2` + `awaken-ok`） | `src/modals/MonsterDetailModal.tsx`、`src/styles/global.css`（`.contract-panel / .contract-card`、`.detail-art.awaken-aura::after`、`.awaken-stage / .awaken-ring`、`@keyframes awakenPulse / awakenSpin`） |
| 冒险页契约本与奖励展示 | 资源本面板下方新增 `stone-stage`（未解锁 `stone-locked`；已解锁怪物预览、产出 Tag、战力、`stone-sweep`「扫荡（8 体力 · 剩余 N 次）」）；扫荡确认弹窗与次数选项兼容 `'stone'`；`SweepModal` 标题「扫荡 · 契约本 · 星契祭坛」；`FirstClear` 与 `RewardList` 显示 `契约石 +N` | `src/screens/AdventureScreen.tsx`、`src/modals/SweepModal.tsx`、`src/components/RewardList.tsx` |
| 测试与 e2e | 新增 `tests/contract.test.ts` 28 项（数据合法性 / 生效链路不变量 / 描述同步 / 反击与觉醒属性 / 敌方不读 / 文案 / 经济 / 觉醒 / 旧档兼容 / 契约石掉落与契约本 / n=40 数值闸门）；`tests/systems.test.ts`、`tests/p1.test.ts` 每日计数补 `stoneRuns: 0`；e2e 新增第 12 步「星契契约 × 觉醒」与第 22 步「P1 契约本」（共 32 步） | `tests/contract.test.ts`（新）、`tests/systems.test.ts`、`tests/p1.test.ts`、`scripts/e2e.mjs` |

### 回归

- `npm run verify:all` EXIT=0：**249 单测 / 24 文件**（新增 contract 28）、e2e 32/32、离线 8/8、预算 9 项 PASS（**同日预算再放宽为 200 / 250 / 280**：首屏 JS 126.1/200 KB 余 73.9；首屏 JS+CSS 146.0/250；全部 JS 195.4/280 KB 余 84.6；CSS 19.9/32；最大懒加载 chunk 27.3/60（ModalHost）；单图 194.4/250；图片 600.7/800；`sprites.json` 47.6/60；woff2 600.4/700）。
- 体积变化：全部 JS 190.4 → 195.4 KB（+5.0 KB），首屏 JS 123.0 → 126.1 KB（+3.1 KB），ModalHost 25.7 → 27.3 KB；**放宽前全部 JS 余量仅 4.6 KB，同日负责人决定再次增加首屏容量（首屏 JS 140→200、首屏 JS+CSS 170→250、全部 JS 200→280），放宽后首屏余 73.9 KB、全部 JS 余 84.6 KB**。
- **未做 / 待办**：① 契约 / 觉醒专属立绘（负责人已拍板：其余部分完成后集中投入美术资源；本轮只做光环演出）；② 星塔扫荡专项会议；③ 后端部署到负责人 4 核 4G 服务器（`docker compose up -d --build`，见 `docs/DEPLOY_BACKEND.md`）；④ 后端 P1：自动同步、账号绑定码、排行榜「我的名次」展示；⑤ 真人回归试玩、真机 PWA 验收（延后）、HD 美术 gate 盲测、P1-14 高星立绘；⑥ 契约 / 觉醒的图鉴 / 生涯统计展示（未新增持久化字段）。
