# Round 3 · 前端架构师（frontend）

**表决**：D1 同意｜D2 同意｜D3 有保留同意｜D4 同意｜D5 有保留同意｜D6 同意｜D7 同意｜D8 同意｜D9 同意｜D10 同意｜D11 同意｜D12 同意｜4 周排期 有保留同意。

- **D3 有保留**：①阈值补“图片总量 ≤800KB”，并写明 HD `sprites-hd.json` 懒加载 chunk 单列（≤80KB raw/≤20KB gzip，D1 已提但 D3 未列）；②`d1_return` 在 W1 只能由 e2e 注入日期模拟，不是真实次日留存，验收口径需注明；③E2E 40 处改 `expect.poll` 半天偏乐观，建议 D3pm–D4am，预算门禁并行。存档版本链/备份/高版本不迁移/接口签名与 `round2/frontend.md` 一致，同意。
- **D5 有保留**：W1 无 schema 变更，应冻结 `CURRENT=1`；W3 重铸与 D7 `checkin` 合并**只升 v2 一次**（若 W2 引导新增字段，则 W2 升 v2、重铸升 v3），不要出现“若 W1 冻结 v2 则 v3”的含糊表述。`runeDust` 为必填，须同步 `createInitialState/cloneData/pickData/merge` 并过字段一致性测试；同意“不得绕过 migrate 靠 merge”。
- **排期 有保留**：W1 frontend 存档（迁移+单测+导出/导入+适配器）约 1.5 人日，D1pm–D2am 偏紧，建议顺延至 D2pm、错误捕获 D2pm–D3am、预算门禁与 E2E 并行；W3 重铸+迁移若紧，砍 UI 打磨不砍迁移测试与单测。其余同意。

总体：同意草案，按上述 3 点微调即可执行。
