# Round 2 · 制作人 / 范围与排期（producer）

## Q-producer：F1 同周排法
先闸门后改动：D1am qa 改断言（n≥100、多种子、区间+单调+可突破）；D1 下午–D2 上午 economy 只调 2 处（2-4 boss 4★17→15；13 层夜枭 6★29→5★29）；D2pm–D4am growth/player 做引导链（6 步重排、首十连必出 5★、配装引导、首升星默认 2★→3★）；D4pm 压 1-4 均回合 ≤22。验收：断言全绿（2-4 35–55%、13 层 45–60%、14≥13）；新档 6 步无死路、首十连单测、1-4 均回合 ≤22（n≥100）、e2e 绿。

## F6 / F7 取舍
- F6：做最小版：W3 末尾「7 日累计签到」，只发体力/灵露/粉尘，不发抽卡资源；成长任务并入任务页；回归奖励移出本期；重铸未完则砍。
- F7：移出 W1–W4，内测后第一批：4 只牵动 content/sprites/collection（c_25 失效）与 48 规格冻结，W4 须留白；非要留则 ≤2 只且仅第 6 章数据。

## 修正排期（半天粒度：负责/验收）
- W1 工程包：D1am 建仓+.gitignore（qa）；D1pm–D2am 迁移+单测（frontend）；D2pm 错误捕获+日志（frontend）；D3am verify+Actions（qa）；D3pm E2E 加固（qa）；D4am 体积门禁（frontend）；D4pm 字体去 woff+SW 预缓存（platform）；D5am 埋点 10 事件+导出（growth）；D5pm 验收。收口：CI 绿、旧档可读、断网 5 页签+战斗+弹窗可开。
- W2 首小时：D1 断言（qa）；D2am 数值 2 处（economy）；D2pm–D4am 引导链（growth/player/frontend）；D4pm 压回合（economy/combat）；D5am 试玩（player）；D5pm 缓冲。
- W3 留存：D1am–D2pm 重铸+version 2→3（progression/frontend）；D3am–D4pm 爬塔 30 层（combat/frontend）；D5am 周常计分关（不达标即砍）；D5pm 签到（growth）+验收。验收：重铸消耗/封顶/迁移单测；爬塔不耗体力、奖励幂等、周重置单测。
- W4 冻结：D1–D2 全量回归+修 flaky（qa）；D3 美术试点：九尾 3 帧+5 只低星关键帧，盲测 ≥4/5 且 ≤60KB raw 才扩量（art/player）；D4am PWA 离线+SW 版本提示（platform）；D4pm 内测口径（growth）；D5 缓冲发布。验收：e2e 全绿、门禁过、决策入 docs。
- 修正：W4「回归」改为全量回归测试；回归奖励移出本期。

## 回应 qa
接受拆两步：W1 只承诺工程包，不夹带体验改动；W2 才动引导与数值。2–3 天成立，W1 D5pm 作缓冲；最易 slip 是引导链（牵动 e2e）与重铸迁移，分别留 W2 D5pm、W4 D1–D2。

## 裁定建议
- F2：只做爬塔 30 层，周常并作塔顶 8 回合限时；资源本不设入口，降为 RESOURCE_STAGES 复用 sweep；属性限定只作标签。
- F3：定向重铸主耗粉尘+少量金币（低星符文分解）；重复 5★ 加速不做；技能升级延后；reforgeCount? 走 migrate。
- F4：九尾 48×48 3 帧+5 只低星关键帧同步强化；gate=盲测 ≥4/5 且增量 <50KB，否则冻结 16–20px。
- F5：MVP=3a+字体去 woff+SW 预缓存+10 事件本地+导出；CI 用 Actions 单 job+本地脚本；3b、Clock 延后。
- F8：只留生涯统计（只读 GameStats）+导出诊断数据，约半天；不铺 events.ts；音频变体、低端机降级、Android 壳延后。

## 表决
有保留同意。底线：W1 不夹带体验改动；数值先断言后调；W4 不加新功能，要加就等量砍工时。
