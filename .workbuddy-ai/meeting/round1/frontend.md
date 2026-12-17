# Round 1 · 前端架构师（frontend）

## 一句话立场
P0-3 拆开先做：存档迁移、错误捕获、体积门禁立刻上；P2-8 在 P0 只抽本地存档边界与纯函数，云适配留 P2。

## 逐项评审

### P0-1 美术升级试点 —— 结论：修改后保留
48×48 字符矩阵像素量约 20×20 的 5.8 倍（估算），全换放大资源与缓存；先试点量化并上线体积门禁，超预算改压缩位图或按需加载。

### P0-2 新手流程与数值卡点复测 —— 结论：保留原样
非前端主责；`balance.test.ts` 只 log 无断言，卡点胜率应落成可断言观测。

### P0-3 工程上线基础 —— 结论：修改后保留
拆 3a（存档迁移+体积门禁+错误捕获）与 3b（完整 CI/埋点/上报端）；无 `.github/`，e2e 放独立 job；3a 首次内测前完成（约 3~4 人日，估算）。

**存档**：`store.ts:1049-1084` 仅声明 `version:1`。zustand persist 只在版本不匹配时调 migrate，缺失时仅 `console.error` 后照常交给 `merge`：version 只是元数据，无兼容/拒绝作用，兼容全靠 `merge` 逐字段展开（1053-1078）。隐患：旧 version 覆盖当前值；不校验类型与引用（team 悬空、类型错误致 `tickStamina` 白屏）；键名含 v1，改键名即丢档，写回还覆盖原 key。

**迁移**：`save/migrations.ts` 的 `migrate(persisted, fromVersion)` 纯函数，版本链 `while (v < CURRENT) s = MIGRATIONS[v](s)`，只做结构/语义转换；缺 version 按 0；`version > CURRENT` 不迁移不降级，备份原串、保留原 key、提示升级；抛错则备份并回退初始档。`merge` 只做默认值补齐与不变量修复（缺字段、越界、悬空引用）；`onRehydrateStorage` 只做 `tickStamina`。自定义 storage 在 `getItem` 迁移/解析前写 `starbond-save-v1-backup`，损坏 JSON 返回 null 进初始档并提示；`resetSave` 不清备份。

**迁移测试**（Vitest+假 storage）：v0→当前、v0→v2 链式与直达等价；缺字段/嵌套 null/类型错误；损坏/截断 JSON、null/[]/字符串→备份+初始档不抛；高版本 99→保留原 key+备份+标记；不变量修复；字段清单一致性（`createInitialState/cloneData/pickData/merge`，store.ts:290-350）；往返幂等。

**错误监控**：现状无 ErrorBoundary/全局钩子，SW 注册失败被吞（main.tsx:23-29）。`main.tsx` 渲染前装 `error`/`unhandledrejection`、`createRoot` 三个错误回调、`vite:preloadError`（旧 chunk 404 重载一次防循环）；ErrorBoundary 包 App，兜底刷新/导出存档/重置并接住懒加载失败。`telemetry.ts` 环形写 `localStorage['starbond-errlog']`（≤30 条、单条≤2KB），`online`/定时/`visibilitychange` 批量 keepalive/sendBeacon；端点由 Vite define 注入，未配置仅本地可导出；不含玩家名与存档并披露。P0 自建（离线队列、无 SDK 体积），接口可替换；无收集端只算本地采集，内测需 QA 导出或 backend 给端点。

**体积预算**（dist 实测 raw/gzip）：首屏 JS=entry 157.9KB/46.2 + vendor 220.9/68.5 + runtime 0.6 ≈ 379.4KB/115KB；全部 JS（9 个 lazy chunk，最大 ModalHost 54.2KB）509.7KB/156KB；CSS 102.3KB/28KB；4 张背景 webp 615KB；图标 90.5KB；sprites.json 43.8KB/5.6KB（打入 JS）；字体 woff2 602KB + woff 1.47MB + press-start 约 50KB 为最大资产（dist 约 3.4MB）。阈值（gzip 硬门槛）：首屏 JS ≤125KB、首屏 JS+CSS ≤155KB、全部 JS ≤180KB、CSS ≤32KB、单图 ≤250KB 且图片总量 ≤800KB、sprites.json ≤60KB raw、字体 woff2 ≤700KB。CI：`scripts/check-budget.mjs` 用 Node zlib 读 dist/assets 对照 `budget.json`，逐 chunk 限额防拆 chunk 绕过，超 fail 退出 1，`npm run budget` 本地可跑；build 后执行，关 sourcemap，SW 缓存计入，先 warn 一周再转 fail。

### P1-4 新玩法模式 —— 结论：保留原样
新屏独立 `lazy()` 并设 chunk 预算，不塞进 BattleScreen。

### P1-5 养成横向扩展 —— 结论：保留原样
新字段须同步 `createInitialState/cloneData/pickData/merge` 并升 version 写迁移，前置 P0-3。

### P1-6 内容扩容 —— 结论：修改后保留
新灵兽线性增 sprites.json；stages.ts 经 store.ts 进首屏 entry，新章节评估拆出；预算门禁先于扩容。

### P1-7 留存向外围 —— 结论：降级或延后
签到含日期与补发幂等，走每日重置同类逻辑；先做 7 日签到最小集。

### P2-8 后端最小模块 —— 结论：修改后保留
接口放 `save/storage.ts`，首日即 async：`SaveStorage { load(): Promise<SaveEnvelope|null>; save(data, meta); clear(); sync?(): Promise<SyncResult> }`，`SaveMeta={schemaVersion, updatedAt, revision?, deviceId}`。本地适配器=StateStorage+备份；云适配器先落本地、标 dirty 入队，后台 sync，离线不阻塞。冲突用快照级 LWW、不字段合并（互引实体合并会出重复灵兽/刷资源）：以服务端 revision 为准；仅一端变更直接同步；两端都变则本地为主上传新 revision、远端存冲突备份；首次登录空档采纳云端。时机：P0 只做最小预留（接口+本地适配器+迁移纯函数，约 0.5~1 人日估算，actions 不改），云适配/账号/同步队列留 P2。

### P2-9 异步竞技场 —— 结论：保留原样
校验须服务端同版本引擎+固定 seed 重算；`__starbond` 可改状态，联网后不可信。

### P2-10 只做单机可跳过 P2 —— 结论：保留原样
可行；仍保留 `SaveStorage` 接口与导出/导入存档。

### P3-11 多端打包 —— 结论：保留原样
`base:'./'` 与纯静态友好；WebView 清数据即丢档，云存档或导出导入是前置；`sw.js` 需实测。

### P3-12 运营能力 —— 结论：降级或延后
A/B 依赖埋点与后端；每场景 BGM 产生音频文件（当前 0 音频），先进预算再排期。

## 我认为计划遗漏的
1. 存档导出/导入与损坏提示：清缓存、WebView 升级、迁移失败的最后退路。
2. SW 缓存随构建更新（注入 hash），旧 chunk 404 靠 preloadError 自愈。
3. 字体约 2.1MB 为最大单项，子集化/去 woff 比抠 JS 更值。
4. 隐私：日志最小化与保留期；`window.__starbond` 生产可写，联网后不可信。

## 对“推荐执行顺序”的立场
同意先出内测包，但 P0-3 拆 3a（存档迁移/测试、体积门禁、错误捕获本地队列）与 3b；3a 与 P0-1/P0-2 并行、首次对外内测前完成——真实存档一产生，每次结构变更都要迁移，越早越省；P2-8 最小接口并入 3a；P1-6 扩容前先上预算门禁。

## 我最想挑战的一个假设
挑战 backend 与计划的共同假设：“数据层抽象可整体放到 P2。”迁移与存储边界是一件事：P0 写 migrate 必然碰 persist 的 storage/序列化，不此时抽 `SaveStorage` 与纯函数，P2 接云存档要同时改持久化、迁移、业务层并二次迁移线上存档。另：“已加版本号”不成立，无 migrate 时 `version:1` 无保护，保护靠备份+校验+测试。
