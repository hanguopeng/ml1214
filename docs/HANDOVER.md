# 星契灵兽 · 项目交接文档（Handover）

> 更新时间：2026-12-17　仓库：<https://github.com/hanguopeng/ml1214>（分支 `main`）
> 读者：任何接手本项目的开发者 / 策划 / 测试。**读完本文 + `README.md` + `docs/ROADMAP_REVIEW.md` 即可继续推进，不需要之前的任何对话上下文。**
> 文档关系：`README.md` = 项目说明书（玩法 / 架构 / 命令 / 部署）；`docs/ROADMAP_REVIEW.md` = 4 周计划的评审纪要与最终方案（决策依据）；**本文 = 交接手册（当前进度、关键机制、下一步怎么做、怎么排错）**。

---

## 0. 一页速览

- **项目**：星契灵兽（Starbond Familiars）——Q 版像素风回合制灵兽养成 RPG，纯前端（React 19 + TS + Vite 8 + Zustand 5），H5 / PWA，数据全本地。
- **现在能玩到什么**：完整单机核心循环已可玩——召唤（单抽/十连/保底）→ 带狗粮升级 → 升星突破 → 符文（强化/套装/方案/一键配装）→ 故事 5 章 20 关 + 符文秘境 15 层（可扫荡）→ 任务/每日/成就/图鉴里程碑/商店/编队。玩法细节见 `README.md` 第二节。
- **工程现状**：**W1 工程包已完成并推送**（存档迁移链与导出导入、ErrorBoundary 与全局错误捕获、本地埋点 13 事件与诊断导出、体积预算、字体去 woff、SW 预缓存清单与离线验收、E2E 加固、GitHub Actions CI）。CI 在 GitHub 上全绿（`npm ci → typecheck → 93 单测 → build → budget → e2e 22 步 → 离线验收 7 步`）。
- **下一步**：**W2「首小时」**（见第 5 节）——先把数值平衡测试改成阈值断言 → 只调 2 处数值 → 做 6 步新手引导链 + 首十连必出 5★ + 战斗可读性；W2 D5 把体积预算从 warn 转 fail。
- **三条命令上手**：
  ```bash
  npm install
  npm run verify       # typecheck + 93 单测 + build + budget（约 10 秒，日常提交前跑）
  npm run verify:all   # 再加 e2e 22 步 + 离线验收 7 步（约 1.5 分钟，推送前跑）
  ```
- **进度看板**：W1 ✅ 已完成 → **W2 ⬜ 待开工** → W3 ⬜ → W4 ⬜。每周排期、决策门、停止线见 `docs/ROADMAP_REVIEW.md` 第五、六节。

---

## 1. 当前进度（截至 2026-12-17）

### 1.1 W1 工程包逐项对照（计划 D3 / 3a）

| 计划事项 | 状态 | 落点（文件） | 验证方式 |
| --- | --- | --- | --- |
| N1 建仓 + `.gitignore` + 基线提交 | ✅ | `.gitignore`；基线提交 `e50b68b`；远程 `origin = https://github.com/hanguopeng/ml1214.git` | `git log`、GitHub 仓库 |
| N4 存档迁移链 + 备份 + 测试 | ✅ | `src/game/save/migrations.ts`（`CURRENT_SAVE_VERSION = 1`、`MIGRATIONS` 链、`migrate()`）、`storage.ts`（`createSaveStorage`、备份键、高版本写锁）、`tests/migration.test.ts`（19 项）、`tests/fakeStorage.ts` | `npm test` |
| N2 存档导出 / 导入 | ✅ | `src/game/save/io.ts`（`starbond-save` 格式）、`store.ts` 的 `exportSaveData / importSaveData`、`SettingsModal.tsx`「存档与诊断」区、e2e 第 17 步 | 单测 + e2e（导出→改档→导入还原→拒绝高版本） |
| 数据层边界 `SaveStorage` | ✅ | `src/game/save/index.ts`（`SaveEnvelope / SaveMeta / SaveStorage`，`sync?` 仅签名） | 类型检查 |
| 错误捕获 | ✅ | `src/components/ErrorBoundary.tsx`（`crash-screen`）、`src/main.tsx`（`error` / `unhandledrejection` / `vite:preloadError` 重载一次、`createRoot` 三钩子、SW 注册失败上报）、`telemetry.ts` 的 `starbond-errlog`（环形 30 条、单条 ≤2 KB） | 单测（telemetry）+ e2e「运行期无 JS 报错 / 错误日志为空」 |
| 体积门禁 | ✅（warn 模式） | `budget.json`（9 项阈值，`enforce: false`）、`scripts/check-budget.mjs`（`--strict` 或 `enforce: true` 时超限失败） | `npm run budget` 9 项 PASS |
| 埋点 13 事件 + 导出诊断 | ✅ | `src/game/telemetry.ts`、调用点见 §4.3、`SettingsModal.tsx` 的 `diag-export`、`exportDiagnostics()` | 单测 8 项 + e2e 第 20 步（漏斗顺序 / 统一字段 / 无昵称 / 错误日志为空） |
| 字体去 woff（N3 前半） | ✅ | `src/styles/fonts.css`（仅 `@font-face` woff2，2 个文件 600.4 KB；不再 import `@fontsource` CSS） | `npm run build` 产物 + budget（无 `.woff`，多出会 WARN） |
| SW 预缓存清单（N3 后半） | ✅ | `vite.config.ts` 的 `swManifestPlugin` → `dist/sw-manifest.json`（24 条：壳 + 全部 `assets/*` hashed 文件，`version = buildHash`）；`public/sw.js` 按清单预缓存、缓存名 `starbond-<version>`、激活清旧缓存 | `npm run e2e:offline` 7/7 |
| CI + E2E 加固 + `verify` 脚本 | ✅ | `.github/workflows/ci.yml`、`scripts/e2e-common.mjs`、`scripts/e2e.mjs`（22 步）、`scripts/e2e-offline.mjs`（7 步）、`package.json` scripts | GitHub Actions run 全绿（本地 `verify:all` 同样全绿） |
| 可注入时钟 | ✅（提前完成 3b 的一部分） | `src/game/clock.ts`（`clockNow / setClock / resetClock`）；`store.ts` 与 `telemetry.ts` 全部改用 `clockNow()` | `tests/systems.test.ts` 用 `setClock` 固定时间 |

**计划里 W1 明确延后、目前未做的**（不是遗漏，是评审会裁定）：
- 埋点上报端 / 数据看板（只做了本地环形缓冲 + 手动导出诊断 JSON）；
- Gitee / 自建 CI（只用 GitHub Actions）；
- 云适配器与 `SaveStorage.sync` 实现（只留接口签名）；
- `d1_return` 真实次日留存口径（现在只能靠改时钟 / e2e 注入日期模拟）。

### 1.2 质量现状（实测数字）

| 项目 | 结果 |
| --- | --- |
| 类型检查 | `tsc --noEmit` 通过 |
| 单元测试 | **93 / 93**（10 个文件：battle 15、sprites 10、systems 14、content 7、progression 7、migration 19、telemetry 8、runes 5、gacha 4、balance 4） |
| E2E | **22 / 22**（`scripts/e2e.mjs`，Playwright + vite preview 4173） |
| 离线验收 | **7 / 7**（`scripts/e2e-offline.mjs`，`context.setOffline(true)`） |
| 体积预算（gzip / raw） | 首屏 JS 116.3/125 KB · 首屏 JS+CSS 133.2/155 KB · 全部 JS 156.3/180 KB · CSS 16.9/32 KB · 最大懒加载 chunk 14.6/60 KB · 单图 194.4/250 KB · 图片总量 600.7/800 KB · `sprites.json` 42.8/60 KB · woff2 600.4/700 KB —— 全部 PASS |
| 构建产物 | `dist/` 含 `index.html`、`assets/*`（2 woff2、4 webp、9 懒加载 JS、`vendor`、入口 JS/CSS）、`sw.js`、`sw-manifest.json`（24 条预缓存） |
| CI | GitHub Actions：`npm ci → typecheck → test → build → budget → playwright install --with-deps chromium → e2e → e2e:offline`，push / PR 到 `main` 自动触发，归档 `preview/e2e` 与 `dist/sw-manifest.json` |

### 1.3 与计划的偏差 / 额外补充（接手时请知悉）

1. **E2E 仍是一个 context 顺序跑完 22 步**（计划写「每用例新 context」）：因为步骤间共享同一份存档进度（引导→战斗→升星→刷新保留…），拆 context 会失去连贯性；离线脚本用独立 context。失败时截图 `preview/e2e/FAIL-<n>.png`（离线为 `OFFLINE-FAIL-<n>.png`）。
2. **固定 sleep 已改为轮询**：`waitForSelector / waitForFunction / waitToast / waitState`，只保留 `settleFrames()`（等两帧渲染）用于截图前稳定。
3. **E2E 新增了计划外但很有价值的两步**：第 17 步「导出诊断 / 导出存档 / 导入存档（还原 + 拒绝高版本）」、第 20 步「埋点漏斗顺序 + 统一字段 + 无昵称 + 错误日志为空」。
4. **发现并修复了一个真实离线 bug**：vite preview 的静态资源带 `Vary: Origin`，SW 预缓存请求无 `Origin` 头而页面 `crossorigin` 模块脚本有 → `caches.match(req)` 全部 miss、断网 504。修复：`public/sw.js` 所有 `caches.match` 加 `{ ignoreVary: true }`（资源 URL 已含构建哈希，忽略 Vary 安全）。**以后改 SW 务必保留 `ignoreVary`。**
5. **CI 里的预算步骤目前是 warn 模式**（`npm run budget`），按计划 W2 D5 转 fail（见 §5）。
6. **仓库是公开的**，`.workbuddy-ai/`（会议过程、记忆日志）与 `docs/ROADMAP_REVIEW.md` 已随仓库公开。如不希望公开内部讨论记录，需另行处理（见 §8）。

---

## 2. 代码地图（30 分钟上手）

完整目录树见 `README.md` 第三节；这里只列**接手必须先认识的入口**：

| 位置 | 作用 |
| --- | --- |
| `src/main.tsx` | 入口：字体/全局样式、`window.__starbond` 调试句柄、`initTelemetry()`、全局错误钩子、`vite:preloadError`、SW 注册、`ErrorBoundary` 包裹 `<App/>` |
| `src/App.tsx` | 顶栏 / 6 个屏幕（`React.lazy`）/ 底栏 / 弹窗宿主 / 体力轮询 / 音频解锁 / 存档状态 toast（corrupted / newer）/ `tutorial_done` 埋点 |
| `src/game/store.ts` | **核心**：Zustand `useGame`（persist 存档 + 全部业务 actions）、`createInitialState`、`mergePersisted`、`exportSaveData/importSaveData`、`resetSave`、`clockNow()` |
| `src/game/uiStore.ts` | 非持久化 UI 状态：页签、战斗配置（`startBattle` 记 `battle_start`）、弹窗、Toast、确认框 |
| `src/game/save/` | `migrations.ts`（版本链）、`storage.ts`（存储/备份/写锁）、`io.ts`（导出导入）、`index.ts`（`SaveStorage` 接口） |
| `src/game/telemetry.ts` | `track / trackOnce / reportError / initTelemetry / exportDiagnostics / clearDiagnostics / getBuildInfo / msSinceFirstSeen` 等 |
| `src/game/clock.ts` | `clockNow / setClock / resetClock`（**不要直接写 `Date.now()`**） |
| `src/game/battle/` | 纯逻辑战斗引擎（`engine.ts / calc.ts / ai.ts / units.ts / simulate.ts`），`tests/balance.test.ts` 靠它做数值观测 |
| `src/data/` | 全部配置：`species.ts`（25 只）、`stages.ts`（5 章 20 关 + 15 层秘境）、`runes.ts`、`missions.ts`、`daily.ts`、`achievements.ts`、`collection.ts` |
| `src/components/ErrorBoundary.tsx` | 崩溃兜底页（刷新 / 导出诊断 / 导出存档 / 重置存档） |
| `src/styles/fonts.css` | 仅 woff2 的 `@font-face`（**不要重新 import `@fontsource` 的 CSS**） |
| `vite.config.ts` | `swManifestPlugin`、`define` 构建常量、vendor 分包、vitest 配置 |
| `public/sw.js` | Service Worker（清单预缓存、导航网络优先回退、静态 SWR、`ignoreVary`） |
| `scripts/check-budget.mjs` + `budget.json` | 体积预算 |
| `scripts/e2e-common.mjs` / `e2e.mjs` / `e2e-offline.mjs` | E2E 公共工具 / 核心流程 22 步 / 离线 7 步 |
| `.github/workflows/ci.yml` | CI |
| `tests/` | 93 项单测（`tests/fakeStorage.ts` 提供 `MemoryStorage` / `installStorage()` 给碰 localStorage 的测试用） |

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

**读写链路与状态**（`src/game/save/storage.ts`）
- `createSaveStorage().getItem` 负责体检：JSON 解析失败或结构非法 → 备份原串、`loadStatus = 'corrupted'`、返回 `null`（进初始档，`App.tsx` toast「本地存档已损坏…」）；`version > CURRENT_SAVE_VERSION` → 备份、`writeBlocked = true`、`loadStatus = 'newer'`、返回 `null` 且**锁定后续所有写入**（保留原 key 不被覆盖，toast 提示更新）；`version < CURRENT` → 先备份再交给 `migrate`。
- `allowSaveWrites()` 只在 `resetSave` 与 `importSaveData` 成功时调用，用于解除高版本锁。
- `migrate(persisted, fromVersion)`（`migrations.ts`）返回 `{ status: 'ok' | 'newer' | 'invalid' }`；缺 `version` 按 0；`MIGRATIONS[n]` 把 n 升到 n+1，抛错或产出非对象 → `invalid`。
- `mergePersisted(persisted, current)`（`store.ts`）在 `persist.merge` 里调用：逐字段补默认值 + **不变量修复**（`team` 只保留存在的灵兽且最多 4 人、悬空符文主人置 `null` 等）。加新字段时记得在这里补默认值。
- 导出格式（`io.ts`）：`{ format: 'starbond-save', appVersion, savedAt, version: CURRENT_SAVE_VERSION, state }`；导入：解析 → 校验 `format/state` → `migrate` → `version` 过高返回 `version` 错误（不覆盖现有档）→ 成功后先 `backupCurrentSave()` 再 `mergePersisted` + `allowSaveWrites()` + `set`。
- 兜底页 / 设置页「重置存档」：`resetSave()` 写初始档但**保留备份键**；`ErrorBoundary` 的重置只 `removeItem(SAVE_KEY)` 后 reload（备份同样保留）。

**⚠ 测试与运行时的已知坑**：zustand persist 在 rehydrate 完成前，`setState` 不会覆盖尚未读取的存档。写涉及时间/存档的单测时，用 `setClock(() => NOW)` 固定时间、`afterEach(resetClock)`（参考 `tests/systems.test.ts` 的「每日任务」describe）。

**【How-to】升存档版本（W3 会用到：升到 version 2）**
1. `src/game/save/migrations.ts`：`CURRENT_SAVE_VERSION = 2`，在 `MIGRATIONS` 登记 `1: (state) => { ...补新字段默认值...; return state; }`（并考虑 `0` 是否需要链到 1；当前 `0→1` 无结构差异，可直接空过）。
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
| `onboarding_step` | `Onboarding.tsx` | `{ step: 'view' }` / `{ step: 'submit', ms }` | 引导页曝光 / 提交耗时 |
| `tutorial_done` | `App.tsx`（`onboarded` 后 `trackOnce`） | `{ ms }` | 首启到进入主页耗时 |
| `battle_start` | `uiStore.ts` `startBattle` | `{ mode, id }` | 故事 / 秘境 |
| `battle_win` | `store.ts` `resolveBattleRewards` | `{ mode, id, firstClear, stars, survivors }` | 结算时 |
| `battle_control_toggle` | `BattleScreen.tsx` `toggleAuto` | `{ mode: 'auto' \| 'manual' }` | 切换自动托管 |
| `summon_first` | `store.ts` `summon`（首次召唤） | `{ count, bestRarity, pity }` | |
| `stage_1_4` | `store.ts` `resolveBattleRewards` | `{ stars }` | 首次通关 1-4 |
| `dungeon_1` | 同上 | `{ stars }` | 首次通关秘境 1 层 |
| `starup_first` | `store.ts` `starUp`（`trackOnce`） | `{ star, elapsedMs }` | `elapsedMs` 距首次进入游戏 |
| `rune_equip_first` | `store.ts` `equipRune`（`trackOnce`） | `{ slot, grade }` | |
| `d1_return` | `telemetry.ts` `initTelemetry`（跨天首次打开且非首日） | `{ dayDiff }` | **口径限制**：单机改时钟/注入日期可触发，不代表真实次日留存 |

- `track(event, props)` 每次记；`trackOnce(event, props)` 用 `starbond-once-<event>` 只记一次。加新事件：在调用点 `track('xxx', {...})` 即可（`telemetry.ts` 无需注册表），并在 `tests/telemetry.test.ts` / `scripts/e2e.mjs` 第 20 步按需补断言；如果新增的是「首次」漏斗事件，优先用 `trackOnce`。
- `exportDiagnostics()` 产出 `{ format: 'starbond-diagnostics', appVersion, contentVersion, buildHash, exportedAt, save: { version, present, bytes }, events, errors }`；`clearDiagnostics()` 只清埋点与错误日志，不动存档。
- 设置页入口：`data-testid="diag-export"`（导出诊断）、`save-export`（导出存档）、`save-import` + 隐藏 input `save-import-file`（导入存档，确认框确认后执行）、`reset-save`（重置）。e2e 用 `page.waitForEvent('download')` 校验导出文件。

### 3.4 错误处理

- `ErrorBoundary`（`src/components/ErrorBoundary.tsx`）：`getDerivedStateFromError` + `componentDidCatch`（`reportError('render', …)`）；兜底 UI `data-testid="crash-screen"`，四个操作：刷新 / 导出诊断 / 导出存档 / 重置存档（只删主存档键后 reload，保留备份）。
- `main.tsx`：`window.error`、`unhandledrejection`、`vite:preloadError`（发版后旧 chunk 404：记录 + `sessionStorage['starbond-preload-reload']` 去重后 reload 一次防循环）；`createRoot(rootEl, { onUncaughtError, onCaughtError, onRecoverableError })`；SW 注册失败 `reportError('error', err, 'sw.register')`。
- 所有错误进 `starbond-errlog`（`reportError(kind, err, context)`，`kind: 'error' | 'rejection' | 'render' | 'preload'`），单条截断到 ≤2 KB。

### 3.5 离线 / Service Worker

- 构建时 `swManifestPlugin`（`vite.config.ts`）在 `closeBundle` 扫描 `dist/assets` 写 `dist/sw-manifest.json`：`{ version: BUILD_HASH, contentVersion, generatedAt, precache: ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', ...'./assets/...'] }`。
- `public/sw.js`：`install` 读清单 → 缓存名 `starbond-<version>` → 逐个 `cache.add(new Request(url, { cache: 'reload' }))` 并各自容错 → `skipWaiting`；`activate` 删除其它 `starbond-*` 缓存 + `clients.claim()`；`fetch`：导航网络优先、失败回退缓存 `index.html`/`./`；静态资源缓存优先 + 后台回填（stale-while-revalidate），上限 80 条。**所有 `caches.match` 必须带 `{ ignoreVary: true }`**（见 §1.3 第 4 条）。
- `main.tsx` 只在 `import.meta.env.PROD` 且非原生壳（`window.Capacitor` 不存在）时注册 SW。
- 验证：`npm run build && npm run e2e:offline`（7 步：SW 接管与清单全部预缓存 → 断网刷新进游戏且存档在 → 5 页签 → 离线打 1-1 → 离线开任务/商店/设置弹窗 → 无应用级 JS 报错）。离线脚本会忽略纯网络噪声（`net::ERR_* / 504`），其余 console error 仍算失败。

### 3.6 体积门禁（`budget.json` + `scripts/check-budget.mjs`）

- 测量口径：解析 `dist/index.html` 的入口 `<script src>` 与 `<link rel="modulepreload">` 得「首屏 JS」、`<link rel="stylesheet">` 得「首屏 CSS」；其余 `dist/assets/*.js` 按懒加载 chunk 统计；gzip 用 Node `zlib.gzipSync` 默认等级；图片 / `sprites.json` / woff2 按 raw 大小。额外检查：`dist/assets` 出现 `.woff` 会 WARN。
- 阈值（gzip，除非注明 raw）：首屏 JS ≤125 KB、首屏 JS+CSS ≤155 KB、全部 JS ≤180 KB、CSS ≤32 KB、最大懒加载 chunk ≤60 KB、单图 ≤250 KB（raw）、图片总量 ≤800 KB（raw）、`sprites.json` ≤60 KB（raw）、woff2 总量 ≤700 KB（raw）。
- 模式：`budget.json` 的 `enforce` 为 `false` 时超限只 WARN 不失败；`enforce: true` 或 `node scripts/check-budget.mjs --strict`（`npm run budget:strict`）超限退出码 1。
- **W2 D5 要转 fail**：把 `budget.json` 的 `enforce` 改为 `true`（或把 `package.json` 的 `budget` 脚本改成 `node scripts/check-budget.mjs --strict`），并同步 `.github/workflows/ci.yml` 里的注释。
- 当前余量偏紧的三项（加功能时优先关注）：**首屏 JS 116.3/125 KB（余 8.7 KB）**、`sprites.json` 42.8/60 KB、woff2 600.4/700 KB。首屏新增逻辑尽量放进懒加载 chunk（`App.tsx` 已按屏幕/弹窗 `React.lazy`）。

### 3.7 字体

`src/styles/fonts.css` 只声明两个 `@font-face`（`fusion-pixel-12px-proportional-sc` 602.30 KB、`press-start-2p` 12.51 KB，均为 woff2，源文件在 `node_modules/@fontsource/...`，由 Vite 打包进 `dist/assets` 带 hash）。`main.tsx` 只 import `./styles/fonts.css`，**不要恢复 `@fontsource/...` 的 CSS 导入**（会带回 1.47 MB woff 回退）。

---

## 4. 下一步：W2「首小时」执行清单（可直接开工）

> 依据：`docs/ROADMAP_REVIEW.md` 的 D2、第五节排期表、第六节决策门。**硬前置（决策门）：断言不绿不允许改数值；2-4 阈值与微调同 PR 校准后冻结；W2 D5 预算转 fail。**
> 若只有一个人做：按 W2-1 → W2-2 → W2-3/4/5 → W2-6 → W2-8 顺序串行；多人可把 W2-6 可读性、W2-4 首十连、W2-7 与引导链并行。

### W2-1 断言闸门（D1，qa）— **第一步，必须先做**
- 现状：`tests/balance.test.ts` 有 4 个用例，只 `console.log` 各阶段队伍对各关卡/秘境层的胜率与回合数（无断言，n 较小、抽样波动大）。先读它和 `src/game/battle/simulate.ts`，把观测结果改成**阈值表断言**，n ≥ 100、多种子（固定种子列表，保证可复现）。
- 阈值表（来自评审会裁定）：

  | 断言 | 阈值 |
  | --- | --- |
  | 新手队 1-4 胜率 | ≥ 95% |
  | 新手队 1-4 平均回合 | ≤ 22 |
  | 进阶队 2-4 胜率 | ∈ [30%, 60%]（调参目标 35~55%，与 W2-2 微调同 PR 校准后冻结） |
  | 中后期队 秘境 13 层 | ∈ [40%, 65%]（目标 45~60%） |
  | 14 层 vs 13 层 | 14 层胜率 ≥ 13 层（单调性） |
  | 15 层（中后期队） | ≤ 10% |
  | 毕业队 15 层 | ≥ 85% |
  | 可突破性 | 进阶队 +2~4 级 vs 2-4 ≥ 60% |
  | 相邻层单调性 | 相邻层降幅 ≤ 30pp |

- 实现提示：断言失败信息带上实测值与样本量；把「队伍配置 → 关卡/层」的构造抽成小工具，避免每个用例重复拼装；若某个阈值因采样波动偶发失败，先检查种子数量（提高 n）而不是放宽阈值——阈值改动要写进提交说明。
- 验收：`npm test` 全绿；断言失败能明确打印「期望 / 实测」。

### W2-2 数值微调只 2 处（D2am，economy）
- ① 2-4 BOSS：4★ Lv.17 → 4★ Lv.15（或 `units.ts` 的 `atkMul` 2.05 → 1.85）——目标是让进阶队 2-4 胜率落进 35~55%（原断崖约 80pp）。
- ② 秘境 13 层：残影夜枭 6★ Lv.29 → 5★ Lv.29（或眩晕 65% → 50%）——修复「12 层 100% → 13 层 28% → 14 层 54%」的非单调。
- 位置：关卡/秘境数据在 `src/data/stages.ts`；敌方倍率在 `src/game/battle/units.ts`；改完立刻跑 `npm test` 校准，并把 2-4 阈值随本 PR 冻结。
- 验收：断言全绿；14 层 ≥ 13 层成立；毕业 15 层 ≥ 85% 不被打破。

### W2-3 6 步新手引导链（D2pm–D4am，growth / player / frontend）
- 现状：`src/modals/Onboarding.tsx` 只是「填昵称 → 进入」单页；**没有 tutorial 状态机**（评审会实测事实 #5）。任务在 `src/data/missions.ts` + `store.ts` 的 `missionsClaimed`，首页 `HomeScreen.tsx` 已有快捷入口/任务入口。
- 要做：
  1. 6 步任务重排：**召唤 → 1-1 → 1-4 → 秘境 1 层 → 首次升星 → 首次配装**；Home 上给当前步「去完成」高亮（可复用/扩展现有任务角标逻辑）。
  2. 引导状态机（新档 `onboarded` 后进入引导态；已存在的新手标记字段加在 `GameData` 时注意 §3.1 的四处同步与 `mergePersisted` 默认值——**W2 加的是带默认值的可选字段，走 `merge` 补齐即可，不必升 version；W3 D1am 冻结 version 2 时把 W2 字段一并纳入**）。
  3. 埋点：`onboarding_step` 的 `step` 值可扩展为 `tutorial_1 … tutorial_6`（或复用 `tutorial_done` 已有语义，按需调整，但 e2e 第 20 步的漏斗顺序断言要同步更新）。
  4. 验收：新档 6 步无死路；e2e 现有流程不能挂（注意 e2e 第 1 步只做「填昵称→进入主页→点导航」，若新引导会强制阻塞导航，需要同步改 e2e 或提供跳过入口）。

### W2-4 首十连必出 5★（growth / economy）
- 规则：`tenPulls === 0`（`stats.tenPulls`）时触发**独立新手标记**，必出至少 1 只 5★；**不计入也不重置 `summonPity`**；只影响约 60% 本来无 5★ 的玩家，5★ 总供给约 +2~3%。
- 位置：`src/game/gacha.ts`（召唤概率/保底/十连保底）与 `store.ts` `summon`；新手标记字段（带默认值）加在 `GameData` / `stats` 或独立字段，按 §3.1 四处同步 + `mergePersisted` 默认值。
- 验收：`tests/gacha.test.ts` 新增单测——首十连 100% 出 ≥1 只 5★、保底计数不被新手标记重置、第二次十连起不再强制；`npm test` 全绿。

### W2-5 引导细节与 1-4 回合压缩（D2 ③，economy / combat / frontend）
- 首次升星默认引导 **2★ → 3★**（并直说素材去哪拿；现状 `StarUpModal` 已有狗粮筛选/智能填充，可在此基础上加引导文案/默认目标）；首次配装引导（空槽点击不再只弹 toast，改为引导到一键配装/符文背包）。
- 1-4 压到平均 ≤ 22 回合（W2 D4pm）：结合 W2-1 的断言调整（敌方血量/波次/我方初始配置均可，但 1-1~1-4 胜率保持 ≥95%）。
- 首回合高亮技能/目标教学；第 2 场提示开自动（`BattleScreen.tsx`）。

### W2-6 战斗可读性前两项（与引导链并行，N5 的一部分）
- ① 单位名 / 技能描述字号 ≥ 12px（`global.css` 等样式，注意 360×640 窄屏不溢出——e2e 第 19 步会校验横向溢出）。
- ② 策略按钮：由「盲点轮换」改为**可展开选择 + 人话说明**（`BattleScreen.tsx` 顶部策略按钮；`SettingsModal.tsx` 里已有 `strategy-*` chips 与 `AUTO_STRATEGY_META.desc` 可复用）。
- ③ 行动条冷却中单位显示**数字** → 按裁定挪到 **W3**（现状行动条只有时钟小标记、技能栏有「剩 N」角标，W3 补行动条数字）。

### W2-7 顺手项：记录战斗 seed（约 0.2 人日，backend 意见）
- `BattleScreen.tsx` 生成战斗 seed 处（约 879 行 `seed: (Date.now() ^ (ui.battleKey * 7919)) >>> 0`）一并记录 seed（如存 `stats.lastSeed` 或 `battleConfig`），为 P2 竞技场 `{seed, actions[]}` 录像留口。不做额外 UI。

### W2-8 收口（D5pm，qa / platform / growth）
- **预算转 fail**：`budget.json` `enforce: true`（或 `budget` 脚本加 `--strict`），CI 注释同步更新；确认 `npm run verify` 会因超限失败。
- SW / 埋点收口：确认 `npm run e2e:offline` 仍 7/7（若 W2 新增首屏代码，注意 §3.6 的余量）。
- 试玩（W2 D5am，player）：≥3 名新玩家，无提示 30 分钟内走完「首抽 → 1-4 → 秘境 1 层 → 配装」，卡点 ≤ 1；记录入 `docs/`。
- **W2 验收门**：断言全绿 · 6 步无死路 · 首十连单测 100% 出 5★ · 1-4 平均回合 ≤22 · 试玩卡点 ≤1 · e2e 绿 · 预算 fail 生效。

### W2 之后的 W3 / W4 预告（详细条款见 `docs/ROADMAP_REVIEW.md` 的 D4/D5/D7 与排期表）
- **W3「留存」**（D1am 先冻结 version 2 schema，重铸 + 签到字段合并升 v2 一次）：
  - 符文定向重铸（单条副属性定向重铸；`2000×grade` 金币 + `10×grade` 粉尘；第 1~5 次倍率 1.0/1.25/1.5/1.75/2.0，单符文限 5 次；分解粉尘 1★1 / 2★2 / 3★5 / 4★12 / 5★30 / 6★70；`Resources.runeDust` **必填**并同步 `createInitialState / cloneData / pickData / mergePersisted` 四处；`Rune.reforgeCount? / locked?`；分解保护：批量仅 1~3★ 未装备，4★+ 单件 + 二次确认）。
  - 无尽爬塔 30 层（不耗体力、无扫荡、不产符文；按最高层发奖 + 周上限 + 周重置；`towerWaves(floor)`；抽 `getBattleDef` 注册表——**签名与爬塔单测前置到 W2**；`maxActions/timedOut` 可配置）。
  - 周常 BOSS → 塔顶周常计分关（8 回合限时，`resolveWeeklyScore` + 2 条确定性测试；**W3 D4pm 30 层未可玩则整体转 P1**）。
  - 7 日累计签到（`GameData.checkin { lastDate, totalDays, claimed[] }`，只发体力/灵露/金币，重铸上线后第 5~7 天发粉尘；不发卷轴/钻石；成长任务并入现有 `MISSIONS`；回归奖励移出本期）。
  - 行动条冷却数字（N5 第 3 项）。
  - **W3 超时砍单顺序（从后往前）**：周常计分关 → 签到（整体顺延）→ 爬塔（保重铸）→ 重铸（不可砍，W3 唯一必达）。
- **W4「冻结」**：D1 修 flaky → D1–D2 全量回归（只修不增）→ **D3 美术正式 gate**（D1 试点：九尾天狐 48×48 / 40×40 安全区 / 攻击 3 帧 + idle 4 帧；同步强化赤焰狐、露水灵鲤 + 3 只低星关键帧；四项标准全过才扩量，原型未就绪按「不过」处理不延期）→ D4am PWA 离线 + SW 版本提示验收 → D4pm 内测口径 N6 → D5 缓冲发布 + 余量项（生涯统计 / 合成器场景变体）。
- **不可砍底线**：W1 迁移测试 + CI 绿；W2 断言闸门；W3 重铸；W4 全量回归窗口 ≥2 天。
- **停止线**：W4 不加新功能；W4 D5 未过 e2e 全绿 + 门禁则延期发布，不降标准。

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
3. 补 `tests/telemetry.test.ts` 或 `scripts/e2e.mjs` 第 20 步断言（漏斗事件顺序数组 `required`）。

**加存档字段**
- 带默认值的可选字段：改 `types.ts` + `createInitialState` + `cloneData` + `pickData` + `mergePersisted`（四处同步），无需升版本；必填/破坏性变更走 §3.1 的「升存档版本」流程（W3 升 v2 一次）。

**推送与 CI**
```bash
git add -A && git commit -m "..." && git push origin main
```
- 推送后 GitHub Actions 自动跑 CI（约 1.5~2 分钟），Actions 页面可看结果与 artifact。本机没有 `gh` CLI，仓库 remote 用 HTTPS（`origin = https://github.com/hanguopeng/ml1214.git`），凭据由本机 Git 凭据管理器保存。
- 常见无害警告：Windows 下 `LF will be replaced by CRLF`（仅提示）；开发控制台 `AudioContext was not allowed to start`（未交互前禁止自动播放，正常）。

**新增/调整预算阈值**
- 改 `budget.json`；阈值放宽需在提交说明写明理由（首屏 JS 余量只有 8.7 KB，优先拆懒加载而不是放宽）。`node scripts/check-budget.mjs --strict` 可本地预演严格模式。

---

## 6. 已知限制与风险（接手前请知悉）

1. **仓库公开**：`.workbuddy-ai/`（会议过程 12 角色 × 3 轮记录、memory 日志）与 `docs/ROADMAP_REVIEW.md` 已公开；如不希望公开，需要从版本控制移除并改写历史（会变更 commit hash，需强制推送）。
2. **体积预算仍是 warn 模式**（W2 D5 前超限不阻断）；首屏 JS 余量仅 8.7 KB、`sprites.json` 余量 17.2 KB、woff2 余量 99.6 KB —— 加功能前先看预算。
3. **埋点只落本地**，无上报端/看板；`d1_return` 口径受单机改时钟影响，不代表真实次日留存。
4. **存档键名仍是 `starbond-save-v1`**（历史遗留），版本靠 `version` 字段；不要改键名。
5. **zustand persist 未 rehydrate 前 `setState` 不覆盖存档**：影响测试写法（固定时钟）与首屏极早期写状态（当前代码无此问题，但新增启动期写入时注意）。
6. **美术仍是 16~20px 程序生成占位像素画**；48×48 HD 仅 W4 前的试点（D1），未承诺替换全部 25 只。
7. **无后端**：P2（账号/云存档/竞技场）本期不做，启动门槛见 `docs/ROADMAP_REVIEW.md` D8 四条；`SaveStorage.sync` 仅为签名。
8. **E2E 只验证 Chromium**（CI 自带 Chromium；本地回退 Chrome/Edge），未覆盖 Safari/Firefox/微信内置浏览器；真机 PWA 安装验收排在 W4 D4am。
9. **`tests/balance.test.ts` 目前仍是观测型（无断言）**——这是 W2-1 要解决的第一件事；在断言落地前，任何数值改动都缺少自动回归保护。
10. **`src/App.tsx` 的 `tutorial_done` 与 `Onboarding.tsx` 的 `onboarding_step` 是现有 W1 埋点**：W2 做 6 步引导链时如果改了引导流程，记得同步更新 e2e 第 20 步的事件顺序与 `tests/telemetry.test.ts`。

---

## 7. 交接检查清单（接手第一天）

- [ ] `git clone https://github.com/hanguopeng/ml1214.git && cd ml1214 && npm ci`
- [ ] `npm run verify`（约 10 秒）→ 全绿；`npm run verify:all`（约 1.5 分钟）→ 全绿
- [ ] 读 `README.md`（玩法 + 架构）、`docs/ROADMAP_REVIEW.md`（重点：D2/D3/D4/D5/D7、第五节排期、第六节决策门）、本文第 3、4 节
- [ ] 打开 <https://github.com/hanguopeng/ml1214/actions> 确认最近一次 CI 为 success
- [ ] 与负责人确认 W2 排期与人力，从 **W2-1 断言闸门** 开工（`tests/balance.test.ts`）
- [ ] 每个 PR/提交保持 `npm run verify:all` 全绿；推送到 `main` 自动触发 CI

---

## 8. 关键文件索引

| 文件 | 内容 |
| --- | --- |
| `README.md` | 项目说明书：快速开始、玩法系统、技术架构、测试与质量门禁、美术素材管线、部署、后续方向 |
| `docs/ROADMAP_REVIEW.md` | 4 周计划评审纪要与最终方案（D1~D12、N1~N6、排期、决策门、停止线、表决记录、三条路线） |
| `docs/HANDOVER.md` | 本文：交接手册 |
| `.workbuddy-ai/meeting/` | 评审会过程记录（`brief.md`、`round1/`、`round2_digest.md`、`round2/`、`round3_draft.md`、`round3/`） |
| `.workbuddy-ai/memory/2026-12-17.md` | 当日工作日志（评审会结论摘要、W1 实施细节与踩坑） |
| `docs/ART_PROMPTS.md` | 美术生成提示词手册（背景与技能特效） |
| `budget.json` / `scripts/check-budget.mjs` | 体积预算阈值与检查脚本 |
| `scripts/e2e-common.mjs` / `e2e.mjs` / `e2e-offline.mjs` | E2E 公共工具 / 核心流程 / 离线验收 |
| `.github/workflows/ci.yml` | CI 工作流 |
| `src/game/save/*`、`src/game/telemetry.ts`、`src/game/clock.ts`、`src/components/ErrorBoundary.tsx` | W1 新增核心模块 |
| `tests/migration.test.ts`、`tests/telemetry.test.ts`、`tests/fakeStorage.ts` | W1 新增测试与测试替身 |
