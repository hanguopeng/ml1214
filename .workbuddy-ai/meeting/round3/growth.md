# Round 3 · 增长 / 留存运营（growth）

## 逐项表决
D1 同意｜D2 同意｜D3 **有保留同意**｜D4 同意｜D5 同意｜D6 同意｜D7 **有保留同意**｜D8 同意｜D9 同意｜D10 同意｜D11 同意｜D12 同意｜N1~N6 同意（N6 内测口径 W4 D4pm 由我出）｜4 周排期 **有保留同意**。

## 有保留项
- **D3 埋点**：标注"10+3"却只列 12 个事件，缺 `session_start`（dayOffset/sinceLastMs），而 `d1_return` 与 D1/D3/D7 口径都依赖它。替代：补 `session_start` 为第 13 个；`onboarding_step` 明确带 step(1~6)+msSinceOnboard，才能算引导流失。其余与 R2 一致（`onboard / tutorial_done / battle_start / battle_win / battle_control_toggle / summon_first / stage_1_4 / dungeon_1 / starup_first(elapsedMs) / rune_equip_first / d1_return`）。
- **D7 签到**：只给 W3 D5pm 半天、且在 slip 砍单第三位，与总定位"本期=一个留存钩子"矛盾。替代：签到提前到 W3 D5am 与周常并行（纯数据+单测约 0.5 人日）；若仍被砍，6 步链的 3/6/10 阶段奖励必须保留。其余（累计签到不断签、只发体力/灵露/金币/粉尘、成长并入 MISSIONS、回归移出）与 R2 一致，同意。
- **排期**：有保留同意，理由同上（签到缓冲过薄）；W1 D5am 埋点、W2 引导链在美术 gate 前、W4 无回归，均符合 R2。

## 核对
- D2 与 R2 一致：6 步重排 + 首十连必出 5★（独立新手标记、不占 60 抽保底，优于原案）+ 首升星引导 2★→3★ + 1-4 ≤22 回合 + 首回合教学与自动提示，同意。
