# Round 2 · QA / 发布工程师（qa）

## Q-qa ① F5 合并清单与工期
- **3a（W1 D1–D4，串行）**：git init+.gitignore（D1 上午，第 0 步）→ migrate+version+迁移测试 1.5d → ErrorBoundary/全局捕获/vite:preloadError 1d → check-budget.mjs 0.5d → SaveStorage+导出导入 1d。
- **3b（D1 并行，W2 中收尾）**：CI 骨架 0.5d（仅依赖 git init）→ E2E 加固（自带 chromium/新 context/sleep 换 poll/校验 dist）1d → telemetry.ts+诊断导出 1d → SW 预缓存 hashed+缓存名绑版本 0.5d → 字体去 woff 0.5d。
- W1 可完成 3a+CI 绿+E2E 加固；埋点/SW 在 W2 D1–D2 收口。两人并行可行，单人不可。
- 平台：GitHub Actions 唯一权威流水线，本地 `npm run verify` 同脚本；不做 Gitee/自建。

## ② F9 slip 风险与缓冲
1. **W1 底座**：3a 已 4~4.5 人日，加 verify/字体必溢出 → W1 只验收 migrate+迁移测试+ErrorBoundary+CI 绿，3b 后移。
2. **W3 爬塔+重铸并行**：均改存档 version 与数值，风险叠加 → W3 只承诺爬塔，重铸 W4 前 2 天或降级；W4 留 ≥2 天纯回归，不排新功能。

## ③ 埋点清单确认
采纳 growth 10 事件，统一字段 `ts/saveVersion/contentVersion/buildHash/sessionId`，不记昵称；**补 3 项**：`battle_control_toggle(manual/auto)`、`starup_first.elapsedMs`（onboarding→首次升星，含首抽/秘境分段）、`onboarding_step(step, exit)` 抓引导流失。验收：e2e 末尾读 `starbond-telemetry-v1` 断言漏斗顺序完整、无 pageerror、重置清空。

## 立场修正/坚持
- 修正：CI 全量进 W1 改为 CI 骨架+E2E 加固进 W1、埋点 W2 收口。
- 坚持：**git init 必须是 W1 第 1 天上午第 0 步**；e2e 禁走 chrome/msedge 通道；回归奖励仍延后（W4「回归」仅指回归测试）。

## F9 排期投票
**有保留同意**：3a/3b 拆验收、W4 留 ≥2 天回归窗口且不排新功能即同意。
