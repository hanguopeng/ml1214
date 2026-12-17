# Round 3 · 后端 / 云架构师（backend）

**同意**：D1、D2、D4、D5、D6、D7、D8、D10、D11、D12
**有保留同意**：D3、D9、排期
**反对**：无

## 有保留说明
- **D3**：`buildHash` 走构建常量注入可接受；但 `contentVersion` 须保留“内容改版手动 +1”语义，不能等同构建哈希（同内容两次构建即误判版本），且 `define` 在 dev/test 要有兜底值。Clock 注入推 3b 可接受，但迁移测试要固定时钟：建议 W1 只把 store/progression 的 `now` 改为入参（≤0.5 人日）。
- **D9**：前置的“确定性测试 + 版本化录像”本期无落点；建议 W2 改 `BattleScreen.tsx:878` 时顺手把 seed 写入对局记录（约 0.2 人日）。
- **排期**：W1 D5am 半天做 13 个事件 + 导出偏紧，且 `contentVersion/buildHash` 注入须先于埋点，建议放到 D3 前完成。
