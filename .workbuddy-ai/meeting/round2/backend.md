# Round 2 · 后端 / 云架构师（backend）

## Q-backend（F5）：Clock 与版本号的最小实现
**P0 就做，但只做“注入点 + 常量”，不建流水线。**
- `src/game/clock.ts`（新增）：导出 `now()` 与仅测试用的 `setClock(fn)`。替换 `src/game/` 内约 10 处 `Date.now()`（store.ts:489/516/532/732/867/977/995、progression.ts 默认参数、gacha.ts 默认 `now`、constants.ts:178 `todayStr`），`BattleScreen.tsx:878` 的 seed 也改走 `now()`。不替换 Clock 就是死代码；迁移测试也需固定时钟验体力/跨日。
- `src/game/version.ts`（新增）：`SAVE_VERSION/ENGINE_VERSION/CONTENT_VERSION` 三个常量（改版手动 +1）。只进埋点事件与战斗记录，**不落 GameData schema**，避免为两个字段再开迁移面，P2 云存档时再入库。
- 工作量：Clock 0.5 人日 + version 0.2 人日 + 2 个测试（固定时钟验体力恢复/跨日重置、常量非空）。

## F1 首十连必出 5★（防作弊视角）
必须服务端执行：联网后“是否首次”只能由服务端标记并在同一事务里扣券、发怪，否则改存档即可反复触发；口径上是独立新手标记，**不计入也不重置 `summonPity`**，与十连 4★ 保底互不叠加。单机可先做，但规则应放在 `performGacha` 外层的 store action，便于将来整体上移。

## 立场修正 / 坚持
- 修正：数据层以 frontend 的 `SaveStorage` 为准，我只留 Clock 与版本常量；P0 不碰存档 schema。接受共识 1（默认单机）。
- 坚持：P2-9 服务端重放、只校验合理性不够；云存档≠防作弊；P0 不引入任何后端/账号。

## F9 排期表决
**有保留同意**：底座→首小时→留存→冻结顺序正确，但 W3 同时塞爬塔 + 重铸偏满，W4 若还含签到/内容/回归就不叫冻结；建议 W4 只留回归修复与冻结，其余顺延。
