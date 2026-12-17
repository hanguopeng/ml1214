# Round 2 · 战斗与玩法策划（combat）

## 1. Q-combat（F2）

**① 玩家感知与资源本入口：修正 Round 1——资源本留 1 个独立轻入口，属性限定做成可见标签。**
- 若只加 `RESOURCE_STAGES` 数据行、入口藏在扫荡里，玩家感知确实等于「没有这个玩法」；但也不必做 4 个模式。
- 最小替代：`uiStore.ts:37` 的 `adventureTab` 加 `'resource'`，AdventureScreen 加一个页签卡片列表，复用现有 `openSweep`/`sweep` 与 `launchBattle`，只产经验/金币/符文；引擎零改动，估算 UI+数据 ≈1 人日（假设）。
- 属性限定作为「限定」角标与轮换规则挂在资源本条目和爬塔特定层（入场校验：launchBattle + store guard），可见、可感知、不新增模式。

**② 周常计分关最小改法（不碰 engine.ts）：**
- `simulate.ts:19` 增 `maxTurns = options.maxTurns`；`simulate.ts:26` 的 while 条件加 `&& (maxTurns === undefined || engine.turnCount < maxTurns)`；`simulate.ts:31` 允许 `options.strategy ?? 'default'`。
- `simulate.ts:35-37`：timedOut 时 `victory=false`，但 `engine` 与 `unitStats` 已完整返回（engine.ts:39、543-548），得分取我方 `unitStats[allyId].damage` 之和或 BOSS 的 `unitStats['e0_0'].taken`（id 规则见 engine.ts:82、units.ts:45）。
- `store.ts` 新增 `resolveWeeklyScore(id, seed, maxTurns=8)`：直接调 `simulateBattle`，**不要走 `sweep`**（store.ts:1027-1028 把 `!victory` 当 `defeat` 并 break）；timedOut 视为有效结算，写入 `weeklyBest`（persist 的 merge 补默认值）。约 40 行 + 2 个确定性测试（同 seed 两次得分相等）。

## 2. F3 重铸与爬塔的依赖
- 修正：不是硬依赖，撤回「必须先爬塔后重铸」。两者 W3 同周并行即可；若必须串行，重铸先（约 1 人日、不依赖新玩法），爬塔验收用重铸后符文做一组固定种子对照，重铸反而是爬塔的验证变量。

## 3. F9 排期表决：有保留同意
- 同意 W1 底座→W2 首小时→W3 留存→W4 冻结，及「回归移出本期」。
- 保留点：W3 才做爬塔，其确定性测试与埋点必须在 W2 完成，否则 W3 无验收基线；建议爬塔拆 W3 上半（数据表+模式分支+单测）、下半（入口+平衡验收），W4 只留冻结与回归测试。
