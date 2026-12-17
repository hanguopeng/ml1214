# Round 1 · QA / 发布工程师（qa）

## 一句话立场
P0-3 方向对但颗粒度太粗：项目连 git 仓库都没有，CI 无从谈起；先把「可追溯仓库 + 可判定测试 + 错误兜底」补齐，再谈埋点与监控。

## 逐项评审

### P0-1 美术升级试点 —— 结论：保留原样
- 理由：只改 sprites/frames，e2e 已断言 idle/attack/hit 帧切换（e2e.mjs:130-171），可当回归基线。
- 落地要点：补 390/360 不溢出与启动耗时对比。
- 风险：帧数增长拉长 dataURL 生成并推高包体，纳入预算。

### P0-2 新手流程与数值卡点复测 —— 结论：修改后保留
- 理由：tests/balance.test.ts:81-140 只 console.log 无断言，数值漂移不报警；content.test.ts:257-260 的固定种子区间才是样板。
- 落地要点：关键档位改区间断言（如进阶队 2-4 ∈[15%,35%]）；阈值集中一文件。
- 风险：种子固定后胜率阶跃，区间过窄易误报。

### P0-3 工程上线基础 —— 结论：修改后保留
- 理由：缺三个事实——根目录非 git 仓库且无 .gitignore，dist/(3.45MB)、generated-images(18MB)、preview 混在源码旁；store.ts:1050 只有 version:1+merge，无 migrate 与迁移测试；src 无 ErrorBoundary、无全局错误捕获。
- 落地要点（CI）：git init+忽略规则后单 job 顺序 `npm ci → tsc --noEmit → test → build → e2e`；首选 GitHub Actions（无远端可先本地同脚本），缓存 npm 与 ms-playwright；CI 装 `npx playwright install chromium`，禁走 chrome/msedge 通道（e2e.mjs:70 回退在无系统浏览器环境必败）；归档 `preview/e2e/*.png` 与 junit；估 3–5 分钟/次；加一步 node 脚本做体积门禁。
- 落地要点（E2E 加固）：现有风险——4173 复用已有服务可能测旧构建；依赖系统浏览器；约 40 处 waitForTimeout（最长 1400ms）慢机抖动；localStorage 键 `starbond-save-v1` 跨用例污染，并行必炸。改为仅用自带 chromium、校验 dist 新鲜度、sleep 换 expect.poll、每用例新 context、串行。
- 风险：监控先自研 track() 写 localStorage 环形缓冲+导出，不引第三方 SDK。

### P1-4 新玩法模式 —— 结论：修改后保留
- 落地要点：每玩法三件套——simulate 固定种子胜率区间、store action 单测、一条 e2e 主路径；数据进 content.test。
- 风险：e2e 已 20 步，每玩法加 e2e 会线性膨胀，主路径压到 1 条。

### P1-5 养成横向扩展 —— 结论：修改后保留
- 落地要点：改 Monster/Rune 结构即 version+1 并写 migrate；新增 tests/migration.test.ts，用留存的 v1 fixture 断言旧档升级后核心字段不丢。
- 风险：现在不留 fixture，以后无旧档可测。

### P1-6 内容扩容 —— 结论：修改后保留
- 落地要点：content.test.ts 写死 25 只/20 关/章节数组，扩容须同 PR 更新并补入池、入关断言；sprites.test 校验帧完整。

### P1-7 留存向外围 —— 结论：降级或延后
- 理由：无埋点与内测留存数据前做签到/回归是拍脑袋，先埋点后运营。

### P2-8 后端最小模块 —— 结论：修改后保留
- 落地要点：先抽数据层接口（load/save/migrate）+本地实现+契约测试，可无后端先跑；云存档上报 saveVersion。
- 风险：store.ts 1234 行抽层回归面大，靠 systems.test 兜底。

### P2-9 异步竞技场 —— 结论：降级或延后
- 理由：结果校验依赖后端可信，单机只能本地模拟，等 P2-8 落地再启。

### P2-10 只做单机跳过 P2 —— 结论：保留原样
- 理由：单机上线门槛最可控；数据层抽象建议提前到 P1 前。

### P3-11 多端打包 —— 结论：降级或延后
- 理由：Web CI 与真机回归未建立，WebView 的 SW/字体/存储差异大。

### P3-12 运营能力 —— 结论：降级或延后
- 理由：活动/礼包依赖埋点与合规文案；BGM 可单独排期。

## 我认为计划遗漏的
1. Git 仓库与 .gitignore：无版本历史即无回滚发布，应作 P0-3 第 0 步。
2. ErrorBoundary + window.onerror/unhandledrejection，降级页提供重置/导出存档。
3. 测试缺口：存档迁移（0 项）、balance 断言化、ErrorBoundary 测试、新玩法模板；现有 66 项全在逻辑层。
4. 上线清单：PWA 缓存名随发布递增（sw.js:4 为 starbond-v2，activate 靠它清旧缓存）；离线 503 回退已实现；静态托管 404 需 fallback 到 index.html；360×640 已由 e2e 覆盖；字体是最大单项——woff2 602KB(gzip 580KB) 且同时产出 woff 1.47MB，预算建议首屏 ≤900KB、dist ≤4MB、单 chunk gzip ≤150KB 并进 CI；首启隐私/本地数据提示，设置页 reset-save 可复用。
5. 埋点最小集：app_open、onboarding_complete、battle_start/end(关卡/胜败/回合)、summon(次数/最高稀有度)、levelup、starup、rune_equip/upgrade、dungeon_clear、daily_claim、session_end，带 saveVersion+buildHash；e2e 末尾读本地事件缓冲，断言漏斗顺序且无 pageerror。

## 对「推荐执行顺序」的立场
赞同先出内测包，但调整为：git+CI 骨架 → 迁移测试+ErrorBoundary → 平衡断言化 → 埋点 → 美术试点。缺前两步，内测出问题无法定位与回滚。

## 我最想挑战的一个假设
挑战 producer「1–2 周完成 P0 出内测包」：当前不是 git 仓库（git 报 fatal: not a git repository），无 .gitignore，18MB 中间产物混在源码旁；仅建仓库、补迁移测试、让 e2e 在 CI 无系统浏览器环境跑通就需 2–3 天。建议拆两步验收：第 1 周交「CI 绿+迁移测试+错误兜底」工程包，第 2 周叠加体验改动。
