# Round 2 · 增长 / 留存运营（growth）

## 立场修正与坚持
- 修正：签到第 7 天奖励由"十连卷"改为非抽卡资源；断签惩罚改为**累计签到**（采纳 monetization）。
- 坚持：回归延后；成长任务并入 `MISSIONS` 不新建；埋点本地先行；引导链排在美术试点前。

## Q-growth ① F6：克制版签到与"廉价套路"
- 奖励只发体力、灵露、少量金币（重铸上线后改发粉尘），**不发卷轴/钻石**：D1~D6 每天 体力 20 + 小灵露 1 + 金币 1000；D7 体力 40 + 中灵露 1。7 天合计约 1.5 万金、等价 6000 经验、150 体力，对比初始 3 万金与 430 抽期望池影响 <5%（估算），不放大抽卡与后期过剩。
- 回应 player：接受"签到可选、成长任务为主"。本期最小留存 = 6 步成长任务链（重排 `MISSIONS` 前 6 条 + 3/6/10 条阶段奖励，只给体力/灵露）+ 累计签到。签到只是回访理由，不承担养成目标，不与每日任务抢同一奖励池。

## Q-growth ② F1：数值微调
- **接受**对 2-4 与秘境 13 层的微调，前提是断言测试先落地（n≥100、多种子、区间 + 12→13→14 单调且 14≥13）；1-4 以"回合数 ≤22、存活 ≥2.5"为体验断言。首十连保底如 economy 判定供给冲击大，可退为"首 30 抽内必出 5★"。

## Q-growth ③ F5：埋点最终清单（与 qa 合并）
`src/game/telemetry.ts`，独立键 `starbond-telemetry-v1`，环形 500 条，白名单字段、不记昵称；`Settings` 加"导出诊断数据"。

| 事件 | 触发点 | 字段 |
| --- | --- | --- |
| session_start | App 挂载 | dayOffset, sinceLastMs |
| onboard | completeOnboarding | — |
| tutorial_done | 引导链前：onboard 后首落 Home；后：6 步全完成 | — |
| guide_step | 每完成 1 条引导任务 | step 1~6, msSinceOnboard |
| battle_start | startBattle 扣体力成功 | mode, id, auto, teamPower |
| battle_win | resolveBattleRewards | mode, id, firstClear, stars, turns, survivors, durationMs, auto |
| auto_toggle | settings.autoBattle 切换 | to, battleId |
| summon_first | totalSummons 首>0 | count, rarities[], pityAfter |
| stage_1_4 / dungeon_1 | battle_win 且对应 firstClear | stars, durationMs |
| starup_first | starUp 成功 | newStar, materialStar, elapsedMs |
| rune_equip_first | 主动装备首次成功（排除预装） | via(manual/quick/preset), slotCount |
| d1_return | 首启次日首个 session_start | dayOffset |

- 确认新增：`auto_toggle`（配 `battle_*` 的 auto 字段算手动/自动占比）、`starup_first.elapsedMs`（首次升星耗时）、`guide_step`（算 6 步流失率，哪步掉最多）。
- 验收：`telemetry.test.ts` 测环形上限/顺序/脱敏；e2e 新手 10 步断言 onboard→…→d1_return 齐全；导出 JSON 可离线算漏斗与 D1/D3/D7。

## F9 排期投票
**有保留同意**：删掉 W4"回归"（与共识冲突）；埋点随 3a 在 W1 落、引导链须在 W2 美术试点前；签到若挤不下可放 W4 末，不阻塞内测。
