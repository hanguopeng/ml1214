# Round 2 · 平台 / 多端打包工程师（platform）

## Q-platform

**① F8 范围**：本期只验收「PWA 可安装 + 离线完整性」，Android 壳移出本期。启动门槛：①PWA 内测 ≥2 周有留存/首小时完成数据；②P0-3 的 `migrate` + 导出/导入已上线（防 WebView 清缓存丢档）；③软著/APP 备案到位或只出内部测试包；④真机验收清单（返回键逐级、`appStateChange` 音频恢复、安全区）通过。iOS/小程序维持延后。

**② 字体与 SW 进 P0-3 MVP**：
- SW 最小做法：`vite.config.ts` 加约 30 行插件，`generateBundle` 输出 `sw-manifest.json`（全部 hashed 资源 + 构建 hash）；`sw.js` 安装时按清单预缓存，`CACHE='starbond-'+版本`；`main.tsx:23` 原生环境跳过注册。
- 字体：自写 `@font-face` 只引 woff2（602KB），去掉 1.47MB woff，约 0.5 人日；子集化（~200KB）需字形覆盖校验，放 P1，不阻塞 MVP。
- e2e 验收：新用例正常加载后 `await navigator.serviceWorker.ready`，再 `context.setOffline(true)`，依次切 5 页签、进 1-1 战斗结算、打开 3~4 个弹窗，断言无 504、关键 testid 可见，并校验缓存条目数 = 清单长度；约 0.5 人日。

**③ 低端机降级**：进本期但缩水为「省电模式」开关——复用 `a11y.css` 的 reduced-motion 规则，根元素加 class，`BattleFx.tsx:535` 粒子层条件短路，设置字段搭 3a `migrate` 顺风车；估 0.5~1 人日，不做设备自动检测。

## 立场修正 / 坚持
- 修正：字体门槛从「≤250KB」放宽为「去 woff、woff2 ≤700KB」（与 frontend 对齐），子集化后置；Android 壳移出本期验收。
- 坚持：原生渲染复用砍掉；SW 预缓存与版本绑定必须在 W1 完成，否则「离线可玩」不成立。

## F9 投票：有保留同意
理由：W1 并行做迁移/错误兜底/离线预缓存可行，但 W4「回归」与缩水内容应移出，给离线 e2e 与真机验证留 0.5~1 天缓冲。
