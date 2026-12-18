# 星契灵兽 · Starbond Familiars

一款 Q 版 2D 像素风回合制灵兽养成 RPG，玩法循环对标《魔灵召唤》与《阴阳师》：
**召唤灵兽 → 带狗粮升级 → 升星突破 → 刷符文配装 → 挑战更高关卡与符文秘境**。

纯前端实现（React 19 + TypeScript + Vite + Zustand），可直接作为 H5 网页 / PWA 安装到手机桌面，也可用 WebView 或 Capacitor 打包成 App / 小程序。

> 交接与继续推进请看 [`docs/HANDOVER.md`](docs/HANDOVER.md)（当前进度、关键机制、W4 计划、排错手册）；4 周计划与决策依据见 [`docs/ROADMAP_REVIEW.md`](docs/ROADMAP_REVIEW.md)。
>
> **当前进度（2026-12-18）**：W1 工程包（`1577b9f`）、W2「首小时」（`3b996e8`）、W3「留存」（`e6df333`）、W4「冻结」自动化项（功能提交 `ea3e82a`）均已完成并推送；W4 记录见 [`docs/W4_FREEZE_REPORT.md`](docs/W4_FREEZE_REPORT.md)、美术 gate 见 [`docs/W4_ART_GATE.md`](docs/W4_ART_GATE.md)、内测口径见 [`docs/INTERNAL_TEST_CRITERIA.md`](docs/INTERNAL_TEST_CRITERIA.md)。**待人工 / 日历门禁**：真机 PWA 安装验收、W2 D5am 真人试玩（≥3 名新玩家）、跨自然日 ≥2 天回归窗口；关闭前不发对外内测包。

---

## 一、快速开始

```bash
npm install          # 安装依赖
npm run dev          # 本地开发：http://127.0.0.1:5173
npm run typecheck    # 仅类型检查（tsc --noEmit）
npm run build        # 类型检查 + 生产构建，产物在 dist/（并生成 dist/sw-manifest.json）
npm run preview      # 预览生产构建：http://127.0.0.1:4173
npm test             # 单元测试（Vitest，147 项 / 14 个文件）
npm run budget       # 体积预算检查（W2 起 fail 模式：超限即失败；budget:strict 等价）
npm run e2e          # 端到端回归（Playwright，29 步）
npm run e2e:offline  # 离线可用性验收（8 步：断网后刷新 / 页签 / 战斗 / 弹窗 / SW 新版本刷新提示）
npm run verify       # typecheck + test + build + budget 一键回归
npm run verify:all   # verify + e2e + e2e:offline 全量回归
```

- 构建产物 `dist/` 为纯静态文件，`base: './'`，可直接丢到任意静态托管（Nginx / OSS / GitHub Pages / Vercel / 子路径均可）。
- 首屏入口已按屏幕拆分懒加载：首屏 JS（gzip）约 119.8 KB（上限 125 KB，余 5.2 KB），全部 JS（gzip）约 168.6 KB，React/Zustand 独立 `vendor` chunk，各页面与弹窗按需加载；体积阈值见 `budget.json`，由 `scripts/check-budget.mjs` 在构建后校验（W2 D5 起 `enforce: true`，超限即失败并阻断 CI）。
- 字体只加载 woff2（`src/styles/fonts.css` 直接声明 `@font-face`，不走 fontsource 默认 CSS 的 woff 回退），省去约 1.47 MB 冗余字体文件。
- 生产环境会注册 `sw.js`：构建时由 Vite 插件生成 `dist/sw-manifest.json`（列出全部 hashed 资源 + 构建版本），并把本次构建哈希注入 `dist/sw.js`（使 `sw.js` 字节随发版变化，触发浏览器更新检测）；安装时据此预缓存并绑定缓存名 `starbond-<构建版本>`，页面导航网络优先、失败回退 `index.html` 缓存，静态资源缓存优先并后台回填（`ignoreVary` 匹配，兼容带 `Vary: Origin` 的静态服务），激活时清理旧 `starbond-*` 缓存，支持离线游玩与「添加到主屏幕」；已有控制器的页面在新版本 SW 接管后显示非阻塞提示「发现新版本，刷新后生效」（`sw-update-prompt`，首次安装不提示，切回前台主动检查更新）。
- 存档保存在浏览器 `localStorage`（键 `starbond-save-v1`，备份键 `starbond-save-v1-backup`），带版本迁移链（`src/game/save/migrations.ts`，当前 `CURRENT_SAVE_VERSION = 2`，v1→v2 补齐 W3 新字段）：低版本存档迁移前先备份；JSON 损坏或结构非法时备份原档并从初始状态重开；遇到高于当前版本的存档（降级运行）会备份并锁定写入、提示更新；设置页支持导出 / 导入存档 JSON 与重置存档。
- 运行期诊断：`ErrorBoundary` 崩溃兜底页 + 全局 `error / unhandledrejection / vite:preloadError` 捕获 + 本地埋点 13 个漏斗事件，均写入独立 localStorage 键，设置页可导出诊断 JSON（不含昵称与完整存档）。
- CI：`.github/workflows/ci.yml` 在 push / PR 时依次执行 typecheck、单测、构建、体积预算、E2E 与离线验收（CI 下只用 Playwright 自带 Chromium）。

---

## 二、玩法系统

### 1. 灵兽与属性

- 25 只可收集灵兽（5★ 6 只 / 4★ 7 只 / 3★ 6 只 / 2★ 狗粮 6 只），Q 版像素精灵，每只拥有 **1 个普攻 + 2 个技能 + 1 个队长技**。新增灵兽带机制化技能组：曜光麒麟（护盾+净化+群体吸血）、残影夜枭（驱散+眩晕+推条）、玄甲鲸卫（群体破甲+拉条）、灵花仙子（治疗+净化+护盾）、青翎隼（连击推条+群体减速）、泡泡蟹（狗粮，自身护盾）。
- 五行属性：**火 / 水 / 风 / 光 / 暗**，克制关系 火→风→水→火，光暗互克（伤害 +30%，被克 -15%）。
- 定位：输出 / 防御 / 辅助 / 控制，决定符文一键配装的评分权重。
- 出战队伍最多 4 只，队长提供全队队长技加成。

### 2. 战斗

- **ATB 行动条**：按速度推进（满 1000 出手），界面顶部可预测未来 8 个行动顺序。
- 多波次战斗（普通关卡 2~3 波，秘境单波 BOSS），支持手动选技能选目标与自动托管、1x/2x/3x 倍速、撤退、再次挑战。
- 完整状态系统：
  - 增益：攻击↑、防御↑、速度↑、暴击↑、护盾；
  - 减益：攻击↓、防御↓、速度↓、眩晕、冰冻、灼烧、中毒（DOT 于回合开始结算）；
  - 支持净化、驱散、拉条 / 推条、反击、暴走（额外回合，最多连 2 次）、护盾吸伤、效果命中与抵抗判定。
- 技能冷却：技能带 `cooldown` 字段，**CD N 表示使用后的接下来 N 个自身回合内不可再次使用，第 N+1 个自身回合恢复**；冷却跨波次保留（不会因为进入下一波而清零），回合开始先结算冷却 -1；AI 自动战斗会跳过冷却中的技能。
- 战斗引擎与 UI 解耦：引擎产出 `BattleEvent[]`，界面逐条异步播放（浮字、震屏、技能横幅、波次横幅），倍速仅缩放动画时长。
- **灵兽帧动画（方案 A：程序化 + 手绘关键帧）**：25 只灵兽各有 7 帧——待机 2 帧（1px 起伏）、攻击 3 帧（蓄力 → 出击 → 收招）、受击 2 帧（星芒冲击 → 归位）。`sprites.json` 只存「基础矩阵 + 位移/补丁指令」，运行时由 `frames.ts` 展开为逐帧矩阵、`renderer.ts` 按帧缓存 dataURL、`Sprite` 定时切换；攻击出击帧使用每只灵兽单独手绘的属性色补丁（火焰飞踢、水龙卷、麒麟圣印等 25 套互不重复），受击叠加 CSS 闪白与抖动，待机叠加脚底锚点的呼吸缩放。攻击/受击播完自动复位到待机；`prefers-reduced-motion` 下停在首帧，不播放帧切换。
- 战场演出：4 套像素风场景背景（草原 / 火山 / 圣所 / 晶洞）+ 主题环境粒子（花粉 / 火星 / 星屑 / 荧光）+ 单位落地阴影；技能横幅带技能图标与元素配色。
- 技能特效：**属性主导**的程序化特效——属性（火 / 水 / 风 / 光 / 暗）决定配色与专属粒子：火=上升火焰+火星、水=涟漪+水珠+气泡、风=旋转风弧+飞叶、光=放射光线+四角星芒、暗=黑烟+飞射暗刺；技能图标只决定形态（近战斩击 / 远程弹道 / 爆炸 / 辅助），再叠加施法光环、命中星闪、暴击全屏闪光与震屏。属性还进一步区分：**远程弹道**（火=火焰尾焰、水=水珠拖尾+水波环、风=旋刃、光=十字星芒+光尾、暗=黑雾球+暗紫光环）、**命中核心**（火=爆燃、水=水珠、风=旋涡、光=十字光、暗=黑洞）、**AOE 全屏闪光**（火=底部热浪上涌、水=水波横扫+涟漪、风=斜向风带、光=天降光柱、暗=四周收拢暗幕），**暴击/克制/被克浮字**带属性色光晕与 ✦ / ▲ / ▼ 标记。全部由 `BattleFx.tsx` + CSS 动画驱动，零图片素材。
- 技能栏冷却提示：冷却中按钮显示扇形遮罩 + 环形进度条（按剩余回合比例，`--cd-deg` 驱动 `conic-gradient`）与醒目的红色「剩 N」角标（剩 1 回合时变金色闪烁）；冷却中的技能仍可点击查看描述，描述栏实时显示「冷却中 · 还剩 N 回合」或绿色「冷却 N 回合 · 就绪」，就绪的带冷却技能另以淡紫 `CDn` 角标提示；行动顺序条上带冷却中技能的单位头像右下角显示剩余冷却回合数字（红色角标）。
- 自动托管策略：顶部「策略」按钮（仅自动开启时显示）**展开策略面板选择**，每项带一句人话说明（默认 / 优先大招 / 优先治疗 / 保留技能），点外部或 `Esc` 关闭；也可在设置弹窗中修改并随存档持久化——**默认**（综合评分，冷却大招略加权）/ **优先大招**（冷却技能可用时优先释放）/ **优先治疗**（队友血量越低越优先治疗、护盾等辅助）/ **保留技能**（平时普攻攒招，仅队友低于 40% 血量时才放治疗大招）；策略只作用于我方自动单位，敌方始终使用默认策略。
- 战斗新手教学：**首次手动战斗**底部显示两步操作提示（① 点选技能（绿色高亮）→ ② 再点选高亮目标），可用技能按钮加高亮描边、可选敌人加目标脉冲；**第 2 场战斗起**（未开自动时）顶部提示「觉得手动操作累？点顶部『自动』可托管战斗（自动时还能切换策略）」，只出现一次（`starbond-auto-tip-shown`）。每场战斗的随机种子记录在 `uiStore.lastBattleSeed`（非持久化），为后续 `{seed, actions[]}` 战斗回放留口。
- 战斗可读性：单位名、技能描述、冷却提示、行动提示字号统一 ≥ 12px，长描述可换行（`overflow-wrap: anywhere`），360×640 窄屏不溢出。
- 战斗结算：除 MVP 与总回合外，新增「战斗统计」面板，按我方单位展示**伤害 / 治疗 / 承伤**三项数值与横向统计条（数值来自引擎 `unitStats`，承伤在直接伤害、DOT、护盾吸收时累计）。
- 确定性随机（`mulberry32` 种子），可回放、可单测。

### 3. 养成：升星与狗粮

| 项目 | 规则 |
| --- | --- |
| 等级上限 | 2★ 5 级 / 3★ 10 级 / 4★ 15 级 / 5★ 20 级 / 6★ 30 级 |
| 升星条件 | 满级 + 消耗同星级素材（2★→3★ 需 2 只，3★→4★ 需 3 只，4★→5★ 需 4 只，5★→6★ 需 5 只） |
| 素材限制 | 未锁定、未上阵；一键选择会优先挑低价值素材 |
| 经验道具 | 小灵露 300 / 中灵露 1500 / 大灵露 6000 经验 |
| 升星收益 | 提升等级上限、基础属性成长系数与技能倍率，并恢复满级 |

升星弹窗会预览升星前后的属性对比，并实时校验素材是否满足条件；素材列表支持**仅显示狗粮**筛选与排序（狗粮优先 / 低星优先 / 低等级优先），「智能填充」优先挑选低价值狗粮。

### 4. 符文

- 6 个槽位（1/3/5 号位固定攻击/防御/生命主属性，2/4/6 号位随机），1~6 星，强化 +0 ~ +15，每 +3 随机新增或强化一条副属性。
- 9 套套装：**猛攻 / 守护 / 坚韧 / 迅捷 / 致命 / 集中 / 吸血 / 暴走 / 反击**，2 件与 4 件效果分别生效。
- 符文背包支持筛选（全部 / 已装备 / 背包）、按套装筛选、一键清理低品质符文、一键按定位最优配装（`chooseBestRunes`）。
- **符文配装方案**：灵兽详情页可为每只灵兽保存 A / B 两套配装（记录 6 个槽位的符文 ID 与保存时间），一键「应用」会把方案符文穿上——自动卸下当前装备并从其他灵兽处取回同符文，失效（已出售）的符文自动跳过；支持单独删除方案。
- **符文锁定与分解**：符文可锁定（锁定后不可出售 / 分解 / 被一键清理）；单件分解获得符文粉尘（1★ 1 / 2★ 2 / 3★ 5 / 4★ 12 / 5★ 30 / 6★ 70；已装备或锁定不可分解，4★ 及以上需二次确认）；符文背包提供「分解 ≤3★（N）」一键批量（仅未装备、未锁定的 1~3★，需二次确认），顶部显示当前粉尘。粉尘用于符文定向重铸。
- **符文定向重铸（W3 唯一必达）**：在符文详情任选一条副属性重掷，新词条不与现有副属性重复；消耗金币 `2000×星级` + 符文粉尘 `10×星级`，同一符文第 1~5 次倍率 1.0 / 1.25 / 1.5 / 1.75 / 2.0，每枚限 5 次；主属性与未选中的副属性保持不变。符文卡片上以「锁」/「铸N」小标记提示状态。

### 5. 关卡与符文秘境

- 故事模式 5 章 × 4 关（1-1 草原入口 … 5-4 星渊尽头），逐关解锁，章节解锁按上一章最后一关通用判定；标注首通奖励、掉落预览与敌方阵容。
- 符文秘境 15 层，通关 1-4 后解锁，层数越高 BOSS 越强、掉落星级越高；11~15 层为机制化 BOSS 层（护盾续航 / 控制链 / 驱散拉条 / 双治疗消耗 / 全能 BOSS），第 15 层 6★ 掉率 100%。
- 所有关卡与秘境均支持**扫荡**（×1 / ×3 / ×5 / ×10），无需重复战斗，直接结算奖励。
- 关卡评价按剩余存活人数给 1~3 星，影响结算奖励。
- **星塔（无尽爬塔 30 层）**：通关 1-4 后解锁第 1 层，逐层推进（已通关的层可重复挑战）；每层 1 波，每 5 层为 BOSS 层（奖励 ×1.5）；**不耗体力、不可扫荡、不产符文**；每层首通 / 每周首次通关只发一次奖励（金币 / 粉尘 / 灵露 / 经验），记录历史最高层 `bestFloor`，每周一 0 点重置本周领取进度（历史最高层保留）。冒险页「星塔」页签展示 30 层网格（已通关 / 本周已领 / 未解锁状态）与单层奖励预览，首页快捷入口可直达。
- **塔顶周常计分关**：登顶 30 层后开放（未登顶时提供「定位到下一层」按钮）；单 BOSS「星渊魔童」高血量，**8 回合限时（`WEEKLY_MAX_TURNS = 40` 次行动）**，按造成的总伤害计分（不要求击杀，队伍被灭同样结算，超时显示「8 回合限时结束」）；按本周最高分自动发放四档奖励（6000 星尘 / 15000 星辉 / 30000 星耀 / 50000 星渊），不重复发放，每周一重置；冒险页星塔页签底部显示本周最高分与各档位达成状态。

### 6. 召唤

- 单抽 / 十连，消耗召唤卷或钻石。
- 概率：5★ 5%、4★ 25%、3★ 40%、2★ 30%。
- 保底：累计 60 抽必出 5★；十连必得至少 1 只 4★ 及以上；**首次十连必出至少 1 只 5★**（`stats.tenPulls === 0` 时触发，不重置也不计入 60 抽保底计数，第二次十连起不再强制）。
- 召唤界面实时展示 5★ 保底进度条、距离保底剩余抽数（满时提示「下一抽必出 5★」），卡池各稀有度数量由 `SUMMON_POOL` 动态统计。
- 召唤动画弹窗逐张翻牌展示结果。

### 7. 资源与外围系统

- **体力**：每 60 秒恢复 1 点，上限 `min(200, 100 + (等级-1)×2)`，升级 +30；顶栏实时倒计时。
- **7 日累计签到**：首页快捷入口「签到」显示 `累计 N/7 天`，可领时带红点；每天可领 1 次（按本地日期），累计 7 天领完即止，断签不清零；奖励只含体力 / 灵露 / 金币，第 5~7 天含符文粉尘，不发卷轴与钻石。
- **任务**：弹窗分「任务 / 每日 / 成就」三页签，页签与首页快捷入口带可领取红点/数量角标，支持单条领取与当前页签一键领取；任务列表前 6 条为新手引导任务（初次召唤 / 初战告捷 / 草原之主 / 秘境初探 / 初次升星 / 初次配装），与首页引导链一一对应。
- **每日任务**：每日 0 点重置（`DailyState.counters/claimed`），统计当日胜场、召唤、符文强化、秘境通关，共 5 条。
- **成就**：16 条长期成就（铜 / 银 / 金等级），覆盖战斗、召唤、十连、升星、满星、符文强化、秘境层数、关卡进度与图鉴收集。
- **商店**：每日限购体力包、召唤卷、金币。
- **图鉴**：星契图鉴（25 种灵兽）与符文套装图鉴，展示已收集进度；新增**收集里程碑**（发现 5 / 10 / 15 / 20 / 25 种可领取一次性奖励）。
- **编队**：推荐编队 / 狗粮队一键上阵。
- **设置**：音效、音乐开关，默认倍速，自动战斗策略，图鉴总数动态显示；可折叠的**生涯统计**（只读汇总 `GameStats`：战斗胜利 / 故事与秘境通关次数及关卡数 / 星塔最高层 / 周常最高分 / 累计签到 / 灵兽与符文收集 / 最高星级 / 已发现灵兽 / 符文强化与配装，不新增存档字段）；「存档与诊断」区支持导出诊断数据、导出存档、导入存档与重置存档；底部展示版本号 / 内容版本 / 构建哈希。
- **稳定性与诊断**：渲染崩溃时显示 `ErrorBoundary` 兜底页（可刷新、导出诊断、导出存档、重置存档）；未捕获错误与 `vite:preloadError`（发版后旧 chunk 404 自动重载一次）均写入 `starbond-errlog`（环形 30 条，单条 ≤2 KB）。
- **音频**：WebAudio 实时合成的 17 种 8-bit 音效 + 五声音阶循环 BGM，无任何音频文件；W4 起按场景（首页 / 冒险 / 战斗 / 召唤 / 符文）切换合成器变体（速度 / 移调 / 波形 / 音量，仍零音频资源）。
- **可访问性**：`prefers-reduced-motion` 压缩动画与过渡、`:focus-visible` 2px 高对比焦点环、`prefers-contrast: more` 提升弱文本对比度。

### 8. 新手引导（首小时）

- **6 步引导链**（W2）：新档进入主页后，首页顶部显示「新手引导」卡片（`tutorial-card`），进度 `doneCount/6` + 6 段进度点 + 当前步骤说明 + 「去完成」按钮 + 「跳过」按钮。步骤顺序与任务前 6 条一致：
  1. 初次召唤（`m_summon`）→ 跳转召唤页
  2. 初战告捷（`m_stage11`，通关 1-1）→ 跳转冒险并选中 1-1
  3. 草原之主（`m_stage14`，通关 1-4）→ 跳转冒险并选中 1-4
  4. 秘境初探（`m_dungeon1`，通关符文秘境第 1 层）→ 跳转冒险-秘境并选中第 1 层
  5. 初次升星（`m_star3`，任意灵兽升至 3 星）→ 跳转灵兽页
  6. 初次配装（`m_equip`，装备符文，`stats.runeEquips` 计数：手动装备 / 一键配装 / 应用方案均计，空方案不计）→ 跳转符文页
- 引导状态：`GameData.tutorialSkipped`（跳过标记）与 `tutorialDone`（全部完成标记，带默认值的可选字段，走 `mergePersisted` 补齐，不升存档版本）；旧档若已有通关或胜场记录默认视为已跳过。6 步全部达成后引导卡自动消失；点「去完成」时上报 `onboarding_step`（`step: tutorial_1 … tutorial_6`）。
- **首次升星指引**：`starUps === 0` 时升星弹窗顶部显示指引条（2★ 显示完整说明「升星建议从 2★ 灵兽开始：升到 3★ 需要满级 + 2 只 2★ 素材…」，≥3★ 显示「2★→3★ 是最容易完成的第一步升星」）。
- **首次配装引导**：点击空符文槽时在符文槽上方弹出引导条（`rune-empty-guide`），提供「前往符文背包」按钮（`rune-empty-guide-bag`），同时底部「一键配装」按钮脉冲高亮（`tut-pulse`），成功配装后引导消失。
- 新档 `stats.runeEquips` 初始为 0（初始预装的符文不计入），首次配装后递增并完成 `m_equip` 任务。

### 9. 留存系统（W3）

- **每日回流**：7 日累计签到（见 §7），首页快捷入口直达，可领时有红点。
- **中期目标**：星塔 30 层（见 §5）逐层推进，每层首通 / 每周奖励给金币、粉尘、灵露与经验；登顶后开放塔顶周常计分关。
- **周常循环**：周常计分关 8 回合限时冲分 → 按本周最高分自动发放四档奖励；星塔每周层奖励与周常分数在每周一 0 点重置。
- **资源循环**：低星符文 → 分解得符文粉尘 → 定向重铸高星符文副属性（见 §4）；粉尘同时来自签到（第 5~7 天）、星塔与周常档位。

---

## 三、技术架构

```
src/
├── main.tsx                 # 入口：字体、全局样式、调试句柄、全局错误钩子、SW 注册、ErrorBoundary 挂载
├── App.tsx                  # 顶栏 / 屏幕切换（React.lazy + Suspense 按需加载）/ 底栏 / 弹窗宿主 / 体力轮询 / 音频解锁 / 存档状态提示
├── env.d.ts                 # 构建期常量声明：__APP_VERSION__ / __CONTENT_VERSION__ / __BUILD_HASH__
├── styles/
│   ├── fonts.css            # 字体 @font-face（仅 woff2）
│   ├── global.css           # 设计变量、像素 UI 组件样式、战斗动画关键帧
│   ├── systems.css          # 任务/每日/成就页签、收集里程碑、快捷入口角标
│   ├── convenience.css      # 符文方案、狗粮筛选、召唤保底进度
│   ├── tutorial.css         # 新手引导卡、进度点、引导条与脉冲高亮（W2）
│   ├── w3.css               # 签到 / 星塔 / 周常档位 / 重铸与分解 / 行动条冷却数字（W3）
│   └── a11y.css             # 减少动态、焦点环、高对比度
├── game/                    # ── 纯逻辑层（不依赖 React，可单测）
│   ├── types.ts             # 领域模型：Species / Monster / Rune / SkillDef / BattleEvent / DailyState / AchievementDef / RunePreset ...
│   ├── constants.ts         # 元素、定位、状态元数据、等级上限、升星消耗、价格、概率
│   ├── store.ts             # Zustand 持久化存档（useGame）与全部业务 actions（含每日/成就/图鉴领取、符文方案/重铸/分解/锁定、签到、星塔与周常计分、导出/导入存档、引导跳过/完成与 tutorialView）
│   ├── uiStore.ts           # 非持久化 UI 状态（当前页签、弹窗栈、任务页签、Toast、确认框、lastBattleSeed）
│   ├── clock.ts             # 可注入时钟 clockNow / setClock / resetClock（单测与埋点统一时间源）
│   ├── telemetry.ts         # 本地埋点（13 个漏斗事件）、错误日志、会话元信息、诊断导出
│   ├── save/                # ── 存档层
│   │   ├── migrations.ts    # 存档版本号、迁移链 MIGRATIONS（n→n+1）、校验与升级
│   │   ├── storage.ts       # SaveStorage（load/save/clear/sync 预留云存档）、备份、写锁、损坏检测
│   │   ├── io.ts            # 导出 / 导入存档文件（format: starbond-save）
│   │   └── index.ts         # 统一出口 + SaveEnvelope / SaveMeta / SaveStorage 接口
│   ├── stats.ts             # 面板计算：基础 + 等级 + 星级 + 符文 + 套装 + 队长技
│   ├── runes.ts             # 符文强化 / 出售 / 定向重铸 / 分解粉尘 / 套装汇总 / 一键配装评分
│   ├── gacha.ts             # 召唤概率、保底、十连保底与首十连必出 5★（GachaOptions.firstTenPull）
│   ├── progression.ts       # 体力恢复、玩家与灵兽经验曲线
│   ├── missions.ts          # 任务 / 每日 / 成就进度与奖励结算
│   ├── rng.ts               # mulberry32 确定性随机
│   └── battle/              # ── 战斗引擎
│       ├── engine.ts        # BattleEngine：ATB、回合推进、技能结算、事件流
│       ├── calc.ts          # 伤害 / 治疗 / 护盾 / 命中抵抗公式
│       ├── ai.ts            # 自动战斗决策（技能与目标选择 + 4 种策略）
│       ├── units.ts         # 单位构建（我方 / 敌方波次）
│       ├── defs.ts          # 战斗定义注册表 getBattleDef（故事 / 秘境 / 星塔 / 周常）
│       └── simulate.ts      # 批量模拟（数值平衡观测用）
├── data/                    # 配置数据：species(25) / runes(9 套) / stages(5 章 20 关 + 15 层) / missions / achievements / daily / collection / checkin(7 日签到) / tower(爬塔奖励与周常档位) / towerFloors(星塔 30 层波次，懒加载)
├── art/
│   ├── sprites.json         # 像素素材：调色板 + 字符矩阵（25 只精灵、25 套帧动画指令与 48 个图标）
│   ├── frames.ts            # 帧动画纯函数：位移/手绘补丁展开与越界规则
│   └── renderer.ts          # 字符矩阵/帧指令 → 离屏 canvas → PNG dataURL 并缓存
├── assets/bg/               # 战斗场景背景（256×448 无损 WebP，由 scripts/build_battle_bg.py 生成）
├── audio/sfx.ts             # WebAudio 合成音效与 BGM
├── utils/download.ts        # 文本/JSON 下载（诊断与存档导出）
├── components/              # 通用 UI：Sprite/Icon/Btn/Bar/Modal/TopBar/BottomNav/卡片/奖励列表
│   ├── BattleFx.tsx         # 技能特效层：图标→形态（melee/ranged/blast/support）、属性专属粒子与动画节点渲染
│   └── ErrorBoundary.tsx    # 渲染崩溃兜底页（crash-screen：刷新 / 导出诊断 / 导出存档 / 重置存档）
├── screens/                 # 5 个主界面 + BattleScreen（战斗演出）
└── modals/                  # 弹窗：引导、设置（含存档与诊断）、商店、任务（三页签）、图鉴（含里程碑）、编队、召唤、扫荡、升星（狗粮筛选）、灵兽详情（含符文方案）、符文详情（含重铸 / 分解 / 锁定）、签到（7 日累计）、图鉴详情 + ModalHost 宿主
```

工程脚本与配置：`scripts/check-budget.mjs` + `budget.json`（体积预算）、`scripts/e2e-common.mjs` / `e2e.mjs` / `e2e-offline.mjs`（Playwright 回归与离线验收）、`vite.config.ts` 中的 `swManifestPlugin`（生成 SW 预缓存清单并注入构建哈希到 `dist/sw.js`）、`.github/workflows/ci.yml`（CI）。

### 关键设计

- **逻辑与表现分离**：`game/` 下全部是纯 TypeScript，无 DOM、无 React。战斗引擎只产出事件，`BattleScreen` 负责把事件翻译成动画、浮字与横幅，因此引擎可被单元测试和批量模拟直接驱动。
- **确定性**：随机数全部走注入的 `mulberry32` 种子，战斗与召唤均可复现。
- **状态管理**：持久化数据在 `useGame`（`persist` 中间件写入 localStorage），弹窗、Toast、确认框等瞬时状态在 `useUi`。
- **像素渲染管线**：美术素材不是图片文件，而是 `sprites.json` 里的字符矩阵/帧指令 + 调色板；静态立绘直接解码，帧动画先由 `frames.ts` 按 `idle / attack / hit` 展开为逐帧矩阵，再由 canvas 解码成 dataURL 缓存，CSS `image-rendering: pixelated` 整数倍放大，保证任何 DPR 下都锐利。字体使用 `@fontsource/fusion-pixel-12px-proportional-sc`（中文像素字体）与 `@fontsource/press-start-2p`（数字与拉丁字母）。
- **移动端适配**：竖屏布局，容器最大宽 480px、高度 `100dvh`，360×640 窄屏无横向溢出；安全区与底部导航固定。
- **按需加载**：`App.tsx` 对 6 个屏幕与 `ModalHost` 使用 `React.lazy` + `Suspense`（回退 `data-testid="screen-loading"`），`vite.config.ts` 用 Rolldown `codeSplitting.groups` 把 React/Zustand 拆为 `vendor`；首屏只同步加载 Onboarding / TopBar / BottomNav / Toast / Confirm。
- **可访问性**：`a11y.css` 处理 `prefers-reduced-motion`（压缩动画时长、不隐藏 `.fx-layer` 以免影响战斗事件等待）、`:focus-visible` 2px 焦点环、`prefers-contrast: more` 对比度提升；`index.html` 提供 `<noscript>` 提示。
- **存档兼容**：`persist` 走 `src/game/save/` 的 `SaveStorage`（`load/save/clear`，接口已预留 `sync` 供 P2 云存档），版本号为 `CURRENT_SAVE_VERSION`，迁移链 `MIGRATIONS[n]` 负责 n→n+1；`merge` 逐字段合并并为旧存档补齐默认值（设置、统计、每日 `counters/claimed`、成就、图鉴里程碑、符文方案），同时修复不变量（队伍只保留存在的灵兽且最多 4 人、悬空符文主人置空）。低版本迁移前自动备份到 `starbond-save-v1-backup`；损坏存档备份后从初始状态重开并 toast 提示；高版本存档（降级运行）备份并锁定写入、提示更新。设置页可导出 / 导入 `starbond-save` 格式 JSON（导入前自动备份当前存档，版本更高时拒绝导入）。
- **埋点与诊断**：`src/game/telemetry.ts` 记录 13 个漏斗事件（`session_start / onboard / onboarding_step / tutorial_done / battle_start / battle_win / battle_control_toggle / summon_first / stage_1_4 / dungeon_1 / starup_first / rune_equip_first / d1_return`，其中 `onboarding_step` 的 `step` 在引导页为 `view / submit`，在首页 6 步引导链点击「去完成」时为 `tutorial_1 … tutorial_6`），统一字段 `ts / saveVersion / contentVersion / buildHash / sessionId`，不记昵称；事件存 `starbond-telemetry-v1`（环形 500 条），错误存 `starbond-errlog`（环形 30 条、单条 ≤2 KB），会话信息存 `starbond-session-v1`；所有写入失败（隐私模式 / 配额）静默忽略。构建期 `define` 注入 `__APP_VERSION__ / __CONTENT_VERSION__（内容改版手动 +1）/ __BUILD_HASH__`。
- **体积预算**：`budget.json` 定义首屏 JS（gzip ≤125 KB）、首屏 JS+CSS（≤155 KB）、全部 JS（≤180 KB）、CSS（≤32 KB）、最大懒加载 chunk（≤60 KB）与图片 / `sprites.json` / woff2 的 raw 上限；`scripts/check-budget.mjs` 解析 `dist/index.html` 的入口与 `modulepreload` 计算首屏体积，W2 D5 起 `enforce: true`（超限即失败，CI 使用 `npm run budget:strict`），W1 阶段为 warn 模式（仅告警）。
- **离线能力**：`sw.js` 读取 `sw-manifest.json` 预缓存全部 hashed 资源，缓存名绑定构建版本，激活时清理旧缓存；`caches.match` 使用 `ignoreVary: true` 以兼容带 `Vary: Origin` 的静态服务（否则 `crossorigin` 模块脚本会全部 miss）；构建时把 `BUILD_HASH` 注入 `dist/sw.js`（`public/sw.js` 的 `__STARBOND_BUILD_HASH__` 占位符），使每次发版的 `sw.js` 字节变化、触发新版本安装；`main.tsx` 在已有 controller 的页面检测到 `controllerchange` / `reg.waiting` 后显示 `SwUpdatePrompt`（`sw-update-prompt` / `sw-update-reload`），首次安装不提示；原生壳（`window.Capacitor`）内跳过 SW 注册。
- **调试句柄**：`window.__starbond = { game: useGame, ui: useUi }`，供自动化测试读写存档状态。

---

## 四、测试与质量门禁

| 命令 | 覆盖内容 |
| --- | --- |
| `npm test` | 147 项单元测试，14 个文件：战斗引擎（ATB、伤害、状态、反击、暴走、多波次、技能冷却与跨波次保留、自动战斗策略加权、伤害/治疗/承伤统计）、符文（强化、套装、配装评分）、召唤（7 项：概率、保底、十连、**首十连必出 5★ 且不重置保底、第二次十连起不强制**）、成长（体力、经验曲线、升星条件）、内容完整性（25 灵兽、5 章 20 关、15 层秘境、技能与掉落合法性、平衡冒烟）、系统（每日计数与跨日重置、每日/成就/图鉴里程碑领取、符文方案保存/应用/删除/升星清理）、帧动画（25 只 × 待机/攻击/受击的尺寸与调色板、专属攻击关键帧唯一性与可见性、补丁叠加规则、首尾归位）、**数值平衡断言闸门**（4 项，n=100 固定种子：新手队 1-1~1-4 胜率 ≥95% 且 1-4 平均回合 ≤22 / 存活 ≥2.5；进阶队 2-1~2-3 ≥90%、2-4 ∈[30%,60%] 且 +2 级与 +4 级 ≥60%；中后期队 13 层 ∈[40%,65%]、14 层 ≥13 层、12 层 ≥13 层、15 层 ≤10%；毕业队 15 层 ≥85%、14 层 ≥15 层）、**新手引导**（7 项：任务前 6 条顺序与 `m_equip`、`runeEquips` 计数与预装不计、一键配装/应用方案计数且空方案不计、`missionProgress`、`tutorialView` 推进到 allDone、`skipTutorial`、`mergePersisted` 旧档兼容）、**战斗可读性**（2 项：CSS 字号 ≥12px、`lastBattleSeed` 初始值与 setter）、**存档迁移**（24 项：版本链顺序、缺版本按 0 处理、幂等、高版本/损坏/结构非法、低版本迁移前备份、高版本写锁、导出导入往返与错误分类、`mergePersisted` 不变量、**v1→v2 迁移链（W2 引导字段 + W3 新字段补齐、不覆盖已有值、链式等价、往返幂等、`mergePersisted` 旧档补默认值）**）、**埋点与诊断**（8 项：统一字段与过滤、环形上限、`trackOnce`、错误日志截断、首启/次日回访、诊断导出不含昵称且不动存档）、**W3 留存**（`tests/w3.test.ts` 31 项：定向重铸纯函数 4 项——费用倍率 ×1.0→×2.0 与满 5 次上限、只重掷指定下标且不与现有副属性重复、非法下标 / 满次返回 null、分解粉尘表；重铸 / 分解 / 锁定 store 6 项；7 日累计签到 4 项——不发卷轴钻石、同日不可重复、连领 7 天、断签不清零且体力封顶；星塔与周常 store 6 项——解锁、不耗体力不产符文、同周重复不发奖、跨周重置保留最高层、非法层抛错、weekly 走独立结算；周常计分结算 3 项——档位自动发奖不重发、`weeklyView` 跨周重置、非法分数归零；战斗定义注册表与星塔数据完整性 3 项——30 层 / BOSS 每 5 层 / 奖励公式 / 物种合法 / BOSS ×1.5、`getBattleDef` 四模式；星塔难度曲线 3 项（n=20 固定种子：新手队 1/3/5F 100%、中后期队 11F 100% 且 30F 0%、毕业队 26F 100% 且 30F 65%）；塔顶周常计分关 2 项——中位分 ADVANCED 5823 / MIDGAME 31271 / GRADUATE 55501 且梯度成立、`weeklyDamageScore` 确定性且等于敌方承伤合计 / 限时 8 回合）、**W4 冻结**（`tests/w4.test.ts` 6 项：只读生涯统计初始档与汇总不修改存档、SW 更新通知幂等与订阅取消、`public/sw.js` 占位符与 Vite 注入约束、5 套合成器场景配置互不相同与切换幂等） |
| `npm run budget` | 体积预算检查（首屏 JS/JS+CSS、全部 JS、CSS、最大懒加载 chunk、单图与图片总量、`sprites.json`、woff2 总量），W2 D5 起 **fail 模式**（超限退出码 1） |
| `npm run e2e` | Playwright 29 步真实浏览器回归：引导创建角色 → **首页新手引导卡（0/6 进度、去完成跳转、360×640 无溢出）** → 冒险进战斗（校验扣体力与待机帧循环/呼吸动画）→ 手动选技能选目标（校验**首场教学提示、技能高亮、目标高亮**、攻击/受击帧触发与自动复位、**记录战斗 seed**）→ 自动托管并结算（校验**策略面板 4 项与选择持久化**、通关记录、星级、再次挑战）→ 扫荡 ×3 → 符文秘境解锁与通关（校验**第 2 场自动托管提示**）→ 第 4 章解锁提示与秘境 11~15 层 → 十连保底与保底进度（校验**首十连必出 5★**）→ **引导进度推进到 4/6** → 灵兽详情用灵露与一键配装（校验**空槽引导条与前往符文背包**、`runeEquips` 计数）→ 满级升星与素材消耗守恒（校验狗粮筛选与**首次升星指引**）→ **6 步引导全部完成后引导卡消失** → 符文方案保存/应用/删除 → 符文强化装备卸下 → **W3 签到（红点 / 领第 1 天 / 同日不可重复 / 角标消失）** → **W3 星塔（解锁校验 / 1 层不耗体力通关发奖 / 同周重复不发奖 / 2 层解锁）** → **W3 周常（30 层解锁 / 8 回合限时 / 行动条冷却数字 / 计分结算与最高分同步）** → **W3 符文（定向重铸扣费与次数 / 锁定保护 / 单件分解 / 一键分解 ≤3★）** → 任务/每日/成就页签与一键领取 → 商店购买 → 图鉴里程碑领取与设置（动态 `/25`、版本号显示、**生涯统计展开并与存档逐项比对**）→ 编队切换 → **导出诊断 / 导出存档 / 导入存档还原与拒绝高版本存档** → 刷新后存档保留（**W4 改为刷新前后快照对比**）→ 360×640 无横向溢出 → **埋点漏斗顺序、统一字段、无昵称与错误日志为空** → 重置存档 → 运行期零 JS 报错 |
| `npm run e2e:offline` | 离线验收 **8 步**：SW 激活并预缓存清单全部资源（缓存名绑定构建版本；校验 `dist/sw.js` 已注入构建哈希、manifest 为 standalone + 192/512 图标）→ 断网后刷新从缓存进入且存档保留 → 离线遍历 5 个页签 → 离线进入 1-1 自动托管通关 → 离线打开任务 / 商店 / 设置弹窗 → **模拟新版本发布：`registration.update()` 触发 SW 更新、新缓存建立、页面出现「发现新版本」提示、点击刷新后存档保留** → 无应用级 JS 报错 |
| `npm run verify` | `typecheck → test → build → budget` |
| `npm run verify:all` | `verify → e2e → e2e:offline` |

E2E 脚本（`scripts/e2e.mjs` / `scripts/e2e-offline.mjs` 复用 `scripts/e2e-common.mjs`）会自动拉起 `vite preview`（端口 4173），并校验 4173 实际提供的页面与当前 `dist` 资源指纹一致（避免复用旧构建的预览进程测到旧产物）；等待一律用轮询（`waitForSelector` / `waitForFunction` / toast 轮询）替代固定 sleep；失败时截图到 `preview/e2e/FAIL-*.png`（离线为 `OFFLINE-FAIL-*.png`）。CI（`CI=1`）下只用 Playwright 自带 Chromium，本地依次尝试 自带 → 系统 Chrome → 系统 Edge（可用 `E2E_CHANNEL` 指定通道，`E2E_URL` 指向外部地址）。GitHub Actions 见 `.github/workflows/ci.yml`。

---

## 五、美术素材管线

```bash
python scripts/build_sprites.py    # 生成/校验灵兽精灵、帧动画与图标，输出 src/art/sprites.json 与 preview/{sprites,anims,icons}.png
python scripts/make_icons.py       # 由精灵生成 PWA 图标 public/icon-192.png、icon-512.png、apple-touch-icon.png
python scripts/build_battle_bg.py  # 把 art-source/backgrounds/*.png 处理为 256×448 无损 WebP 战斗背景
```

- 灵兽与图标是 `sprites.json` 里的字符矩阵 + 调色板（当前 25 只灵兽 + 48 个图标），运行时由 canvas 解码，替换时保持结构不变即可，渲染层无需改动。`scripts/build_sprites.py` 内含全部字符矩阵定义与宽度校验，改动后重新运行即可校验并刷新 `preview/sprites.png`。
- **帧动画管线**：`sprites.json` 的 `anims[speciesId]` 按 `idle / attack / hit` 保存帧指令数组，每帧是 `{dx?, dy?, patch?}`；`patch` 用 `{x, y, rows}` 指定手绘像素补丁，只填补角色轮廓外的透明格，不覆盖基础立绘。当前约定为 待机 2 帧 / 攻击 3 帧 / 受击 2 帧；25 只灵兽的专属攻击关键帧集中在 `scripts/build_sprites.py` 的 `ATTACK_KEYFRAMES`（按物种命名并注释设计母题），新增灵兽时补一条即可，未登记时回退到 `ATTACK_FALLBACK` 的五行通用火花。`best_patch_place` 自动选择补丁在画布内的落点，以可见像素最多为准。重跑脚本会校验调色板、越界与帧数，并刷新 `preview/anims.png`（每行一只灵兽，列序固定为 待机×2 → 攻击×3 → 受击×2），便于新增或调整关键帧后直接目检。
- 战斗背景原图在 `art-source/backgrounds/{meadow,volcano,temple,cave}.png`（9:16 像素画），替换同名文件后重跑 `build_battle_bg.py`；地平线对齐只需调 `global.css` 中该主题的 `--bg-zoom` 与 `--enemy-pad`。
- **生成提示词手册**：`docs/ART_PROMPTS.md` 收录了 4 张背景的完整提示词、13 类技能特效精灵图提示词（4×4 帧、抠图与接入方式）、通用负面词与后处理流程。

---

## 六、部署

- **静态托管 / PWA**：`npm run build` 后上传 `dist/` 全部内容即可（含构建生成的 `sw-manifest.json` 与注入哈希的 `sw.js`）；`manifest.webmanifest`、`sw.js` 与预缓存清单均使用相对路径，支持部署在子目录。每次发版构建哈希会自动变化并注入 `sw.js`，SW 据此更新缓存并在已有控制器的页面提示刷新；内容/数值改版时请手动把 `vite.config.ts` 的 `CONTENT_VERSION` +1（会写入埋点与诊断，便于按内容版本对比漏斗）。
- **打包成 App**：用 Capacitor 或任意 WebView 壳加载 `dist/index.html`，已在竖屏与窄屏下验证布局。
- **小程序**：作为 WebView 页面嵌入小程序（`web-view` 组件指向托管地址），或将 `src/game` 逻辑层直接复用到小程序原生渲染层——逻辑层不依赖任何浏览器 API，仅渲染层需要重写。

---

## 七、后续可扩展方向

- 在现有帧管线之上继续提升美术：可把高星灵兽的专属攻击补丁扩成多张关键帧（`frames.ts` 已支持任意帧数），或改用 48×48 多帧立绘并保持 `sprites.json` 的 `anims` 结构不变；当前 25 只灵兽的静态立绘仍是 16~20px 占位像素画。
- 增加更多灵兽、套装与章节：灵兽在 `src/data/species.ts`（并补 `scripts/build_sprites.py` 立绘）、关卡在 `src/data/stages.ts`，新增无需改引擎；任务/每日/成就/里程碑分别在 `src/data/missions.ts`、`daily.ts`、`achievements.ts`、`collection.ts`。
- 接入后端：当前存档在 localStorage，`src/game/save/` 已抽象出 `SaveStorage`（含预留的 `sync`）与 `SaveEnvelope / SaveMeta`，可在此之上接入云存档；埋点目前仅本地环形缓存 + 手动导出诊断 JSON，后续可加批量上报。
- 增加公会、竞技场 PVP 等长线玩法，可复用现有引擎与 `simulate.ts` 做数值验证；符文定向重铸 / 分解 / 锁定已在 W3 落地，可继续扩展套装重铸或重铸保底。
