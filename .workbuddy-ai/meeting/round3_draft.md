# Round 3 · 最终决策草案（表决稿）

> 表决规则：逐项投 `同意 / 有保留同意 / 反对`，反对或有保留必须写一句理由与替代建议。写入 `round3/<你的ID>.md`（≤350 字），回复 ≤120 字（只列反对/有保留的条目 + 总体结论）。
> 草案已吸收 Round 2 全部收敛结果；标 ★ 的是 Lead 裁定、仍有少数派意见的条目。

## 0. 总定位
默认单机。本期 = 4 周内交付「可内测 PWA 包 + 首小时体验达标 + 一个留存钩子」。P2 不进本期；P1 只保留 3 项 MVP（重铸、爬塔、累计签到）；内容扩容移出本期。

## 1. 十二项最终裁定

**D1 · P0-1 美术升级试点 → 修改后保留**
- 试点九尾天狐（jiuwei）；规格：48×48 画布 + 40×40 安全区 + 2× 显示 80px（96px 装不进 88px 槽位 / 92.8px 列宽）。
- 并行折中：D1 先强化 5 只低星（火苗猪/水滴史莱姆/泡泡蟹/光团子/暗夜蝠）攻击关键帧（7×7→9~11 格 2 帧，零程序改动，约 0.5 人日）；D1–D2 九尾 48×48 攻击 3 帧 + idle 4 帧原型（扩展 `FrameOp.over` 覆盖补丁或独立 `frame` 字段 + `ms` 帧时长；HD 拆独立 JSON 懒加载）；D3 实机对比 + 盲测。
- 决策 gate（producer 主持，art/player/frontend/qa 到场，W4 D3）：a) 盲测 ≥4/5 首选 HD；b) 整数缩放、与同排 18px 高比 ≤1.25、不压血条名字；c) 基础 `sprites.json` ≤60KB raw（单只试点仅 +2.5KB，留基础包）；d) 无掉帧、首帧 ≤16ms/只。
  - 全过 → P1 前半扩 6 只 5★（8–12 人日；`sprites-hd.json` 懒加载 ≤80KB raw / ≤20KB gzip）
  - 仅盲测过 → HD 只用于图鉴/召唤特写，战场留 20px + 强化关键帧
  - 不过 → 维持 16–20px
- 本期只交付 1 只 HD 九尾 + 5 只低星关键帧；"替换其余 25 只"不进本期承诺。素材制作与 W1 并行、不占 W1 工程工时。

**D2 · P0-2 新手流程与数值卡点复测 → 拆成「测试闸门 → 2 处最小数值微调 → 引导链」**
- 顺序（W2）：D1 断言化（qa）→ D2am 数值 2 处（economy）→ D2pm–D4am 引导链（growth/player/frontend）→ D4pm 压回合 + 战斗可读性 3 项 → D5am 试玩 → D5pm 缓冲。
- 断言化：`tests/balance.test.ts` 改阈值表断言，n≥100、多种子：新手 1-4 ≥95%；进阶 2-4 ∈[35%,55%]；中后期 13 层 ∈[45%,60%]；14 层 ≥ 13 层；15 层 ≤10%；毕业 15 层 ≥85%；加"可突破"断言（进阶 +2~4 级 vs 2-4 ≥60%）与相邻层降幅 ≤30pp 单调性断言。
- 数值微调只 2 处：2-4 BOSS 4★17→15（或 atkMul 2.05→1.85）；秘境 13 层残影夜枭 6★29→5★29（或眩晕 65%→50%）。
- 引导链：6 步任务重排（召唤→1-1→1-4→秘境1→升星→配装）+ Home "去完成"；首十连必出 5★（`tenPulls===0` 独立新手标记，不计入也不重置 `summonPity`）；首次升星默认引导 2★→3★；配装引导；1-4 压到平均 ≤22 回合；首回合教学 + 第 2 场提示开自动。
- 战斗可读性最小 3 项（W2 体验包，不阻塞冻结）：单位名/技能描述字号提升、策略按钮由盲点轮换改为可展开选择、行动条冷却显示数字。

**D3 · P0-3 工程上线基础 → 保留，拆 3a / 3b 两步验收**
- W1 工程包（3a 串行 + 3b 并行；2 人并行可行，单人不可）：
  - `git init` + `.gitignore` + 基线提交（W1 D0/D1am 第 0 步，qa）
  - 存档：`src/game/save/` 迁移纯函数 `migrate(persisted, fromVersion)` 版本链；缺 version 按 0；`version > CURRENT` 不迁移不降级、备份原串并提示；抛错备份并回退初始档；自定义 storage 迁移前写 `starbond-save-v1-backup`；`merge` 只做默认值补齐与不变量修复（悬空引用）；`resetSave` 不清备份；迁移测试（Vitest+假 storage）：v0→当前、链式等价、缺字段/类型错误/损坏 JSON/高版本 99、往返幂等。
  - 错误捕获：`main.tsx` 渲染前装 `error`/`unhandledrejection`、`createRoot` 错误回调、`vite:preloadError` 重载一次防循环；ErrorBoundary 包 App（兜底：刷新 / 导出存档 / 重置）；`telemetry.ts` 环形 `starbond-errlog`（≤30 条、单条 ≤2KB）。
  - 体积门禁：`scripts/check-budget.mjs` + `budget.json`（Node zlib 读 dist/assets、逐 chunk 限额）；阈值（gzip）：首屏 JS ≤125KB、首屏 JS+CSS ≤155KB、全部 JS ≤180KB、CSS ≤32KB、单图 ≤250KB、`sprites.json` ≤60KB raw、字体 woff2 ≤700KB；先 warn 一周再转 fail。
  - CI：GitHub Actions 单 job `npm ci → tsc --noEmit → vitest → build → budget → e2e`；`npx playwright install chromium`、禁走 chrome/msedge 通道；E2E 加固：约 40 处 `waitForTimeout` 换 `expect.poll`、每用例新 context、4173 校验 dist 新鲜度；本地 `npm run verify` 同脚本。
  - 埋点：`src/game/telemetry.ts` 统一 `track()/reportError()`，独立键 `starbond-telemetry-v1`（环形 500 条、不记昵称），统一字段 `ts/saveVersion/contentVersion/buildHash/sessionId`（后两者由构建常量注入）；10+3 事件：`onboard / onboarding_step / tutorial_done / battle_start / battle_win / battle_control_toggle / summon_first / stage_1_4 / dungeon_1 / starup_first(elapsedMs) / rune_equip_first / d1_return`；Settings 加"导出诊断数据"；e2e 末尾读缓冲断言漏斗顺序完整。
  - `SaveStorage` 最小接口 + 本地适配器 + 导出/导入（签名见 `round2/frontend.md`）；导入先备份再走同一 migrate 链，高版本拒绝且不覆盖。
  - 字体去 woff（删 1.47MB 冗余 woff）+ SW 预缓存清单（插件生成 `sw-manifest.json` 含 hashed 资源、cache 名绑版本；验收：断网后 5 页签 + 战斗 + 弹窗可开，e2e `setOffline`）——platform 负责，W1 D4 起，最迟 W2 D1 收口。
- 3b 延后：完整上报端、Clock 注入点、Gitee/自建 CI。

**D4 · P1-4 新玩法模式 → 拆出 MVP：只做「无尽爬塔」**
- 无尽爬塔 30 层：一局 = 一场多波次（`towerWaves(floor)` 2~3 波，每 5 层 BOSS 组合）；不产符文、无扫荡、不耗体力（按最高层发奖 + 周上限 + 周重置，本地最高层）；数据只存"层→生成参数"；抽 `getBattleDef` 注册表（types.ts:521、store.ts:406-425/987-999、BattleScreen.tsx:871-874、AdventureScreen.tsx:101）。
- 周常 BOSS 合并为"塔顶周常计分关"：单 BOSS 高血量、8 回合限时，得分取 `engine.unitStats` 中 BOSS 的 taken；`simulate.ts` 增 `maxTurns`/`strategy` 参数，`timedOut` 视为有效结算；`store.ts` 新增 `resolveWeeklyScore` 绕开 sweep 的 `!victory` 判定。**仅在爬塔按时完成后做（W3 D5am），不达标即砍。**
- 属性限定：降级为标签/轮换规则（关卡列表可见角标），不新增模式。
- ★ 资源本：保留 **1 个独立轻入口**（`adventureTab` 加 `resource`，复用 `sweep`；每日 3 次、每次 5 体力；每体力产出不超秘境；验收：秘境日均次数降幅 ≤30%）——**移出本期，放 P1 第一批**（producer 主张不设入口，多数意见保留；若 W4 有余量提前）。
- 排期：W3 D3am–D4pm 爬塔 30 层。

**D5 · P1-5 养成横向扩展 → 拆出 MVP：只做「符文定向重铸」**
- 单条副属性定向重铸（锁定其余词条），不做全词条洗练；消耗：符文粉尘为主 + 金币为辅（低星 1~3★ 符文分解得粉尘）；定价（economy）：单次 2000×grade 金币 + 10×grade 粉尘，递增至 2.0 倍封顶，单符文限 5 次。
- 字段：`Rune.reforgeCount?`、`Rune.locked?`、`Resources.runeDust`；不单独升版本，并入 P0-3 迁移链（version 2；若 W1 已冻结 v2 则升 v3），`migrate` 补默认值，不得绕过 migrate 靠 merge。
- 分解保护：批量分解仅限 1~3★ 未装备符文；4★ 以上只允许单件分解 + 二次确认；符文锁定。
- 技能升级/觉醒：延后（若做只加 `mult/chance` 不动冷却，`Monster.skills` 缺省 1）；羁绊/天赋：砍掉；重复灵兽出口：延后（重复 5★ 不作重铸材料）。
- 排期：W3 D1am–D2pm 重铸 + 迁移；验收：重铸消耗/封顶/迁移单测。

**D6 · P1-6 内容扩容 → 本期移出（内测后第一批）**
- 内测后第一批：4 只新灵兽（1 只 5★ 第 6 章 BOSS + 2 只 4★ + 1 只 3★，上限 6）+ 第 6 章 4 关 + 2 套新符文（复用 `SetBonus` 现有 11 字段；只进第 6 章 / 爬塔 / 16 层以上专属掉落，避开秘境 1~11 层）；若分批先上 2 套新符文，再上 4 只灵兽 + 第 6 章。
- 新灵兽按 gate 结果选规格（48 规格冻结后按新规格，否则现 20px 流程）。
- 联动清单：`content.test.ts`（25→29、`CHAPTERS` 加 6、`STAGES` 20→24、`NEW_SPECIES_IDS`、入关断言）、`sprites.test.ts`、`build_sprites.py`（字符矩阵/`WIDTHS`/`ATTACK_KEYFRAMES`）、`collection.ts` 的 `c_25` 里程碑。

**D7 · P1-7 留存向外围 → 修改后保留：只做「7 日累计签到」**
- 7 日累计签到（非断签惩罚；`GameData.checkin{lastDate, streak, claimed[]}`）；奖励只发体力/灵露/金币，重铸上线后发粉尘；**不发卷轴、钻石、抽卡资源**。
- 成长任务并入现有 `MISSIONS`（6 步新手链 + 阶段奖励），不新建系统；回归奖励移出本期。
- 排期：W3 D5pm（重铸未完则砍）；验收：签到单测覆盖跨 7 天 / 断签 / 重复领取。

**D8 · P2-8 后端最小模块 → 延后（本期不做），保留本地预留**
- 本期只做：`SaveStorage` 接口 + 本地适配器 + 导出/导入 + 迁移链 + 本地埋点环形 + 构建常量 `buildHash/contentVersion`。
- 启动门槛（任一出现即启动）：① 做付费/通行证；② 留存达标且有好友/排行诉求；③ 赛季活动运营；④ 排行/竞技场奖励会被改档破坏。先回答"云备份（1–2 周）还是可信经济（重写核心循环）"。
- 若启动：匿名账号（设备 UUID+token）先行；云存档整包快照 + 单调版本 + LWW；配置下发用静态版本化 JSON + CDN；联网后必须服务端化五项：抽卡与保底、体力/每日重置、战斗结算与奖励、排行入榜、竞技场积分与挑战券。

**D9 · P2-9 异步竞技场 → 延后（不进内测排期）**
- 前置：P2-8 账号/云存档 + 确定性测试（`engine/simulate` 显式 seed、`uid()` 不混随机）+ 版本化录像 `{seed, actions[]}`。
- 若做：V1 服务端发 seed + 防守快照（`buildAllyUnits` 最终属性而非 runeId）+ 双方 AI default 跑 `simulateBattle` 定胜负；V2 开放手动操作上传重放；挑战券服务端发放、与体力解耦、按战力分位分段、简化 Elo。
- player"砍掉竞技场"的意见记录在案：单机阶段不做。

**D10 · P2-10 单机可跳过 P2 → 保留并升级为默认决策**
- 默认单机；P2 不进本期 4 周；保留本地预留；若选多人路线另立 6 周+ 项目：P1 全砍、P0 只留 P0-3。

**D11 · P3-11 多端打包 → 修改后保留：本期只做 PWA 安装 + 离线完整性**
- 本期：PWA 安装验收、离线完整性（见 D3）；原生渲染复用砍掉；Android Capacitor 壳（3~5 人日）排 P1 之后，门槛：留存数据达标 + 存档迁移与导出已上线 + 资质/内部包 + 真机清单通过；iOS（4.2/3.1.1）与小程序（企业主体 + 备案业务域名 + web-view 限制）延后。
- 省电模式开关（复用 reduced-motion，0.5~1 人日）：W4 有余量则做，否则 P1 第一批。

**D12 · P3-12 运营能力 → 拆出 MVP：本期只留「生涯统计（只读 GameStats）+ 导出诊断数据」**
- 生涯统计约半天；合成器场景变体（不引入音频文件）为唯一音频动作，W4 余量做；`events.ts` 静态活动表、每日免费礼包、礼包/通行证、A/B、数据看板、每场景 BGM 文件化全部延后；付费门槛：账号 + 服务端存档 + 支付校验 + 合规（概率公示、iOS IAP/3.1.1、小程序虚拟支付、版号/防沉迷/未成年人限额）。

## 2. 新增前置项
N1 git 仓库 + `.gitignore` + 基线提交（W1 D0）；N2 存档导出/导入；N3 字体去 woff + SW 预缓存清单；N4 存档迁移链 + 备份；N5 战斗可读性最小 3 项（W2 体验包）；N6 内测口径（给谁/多少人/渠道/回收什么 + 停止线与回滚条件，W4 D4pm 由 growth 出）。

## 3. 4 周排期（producer 修正版 + Lead 微调）
- **W1 工程包**：D1am 建仓+.gitignore（qa）→ D1pm–D2am 迁移+单测（frontend）→ D2pm 错误捕获+日志 → D3am verify+Actions（qa）→ D3pm E2E 加固 → D4am 体积门禁 → D4pm 字体去 woff + SW 预缓存（platform）→ D5am 埋点 10+3 事件+导出（growth）→ D5pm 验收。收口：CI 绿、旧档可读、断网 5 页签+战斗+弹窗可开。
- **W2 首小时**：D1 断言（qa）→ D2am 数值 2 处（economy）→ D2pm–D4am 引导链（growth/player/frontend）→ D4pm 压回合（economy/combat）+ 可读性 3 项 → D5am 试玩（player）→ D5pm 缓冲。
- **W3 留存**：D1am–D2pm 重铸 + version（progression/frontend）→ D3am–D4pm 爬塔 30 层（combat/frontend）→ D5am 周常计分关（不达标即砍）→ D5pm 签到（growth）+ 验收。
- **W4 冻结**：D1–D2 全量回归 + 修 flaky（qa）→ D3 美术试点决策 gate（art/player/producer）→ D4am PWA 离线 + SW 版本提示（platform）→ D4pm 内测口径（growth）→ D5 缓冲发布。
- **W3 优先级（slip 时从后往前砍）**：重铸 > 爬塔 > 签到 > 周常计分关 > 资源本（已移出本期）。
- W1 门只卡：CI 绿 + 迁移测试 + ErrorBoundary + 预算 warn；W4 不加新功能。

## 4. 三条目标路线的最小集
- 尽快出可内测包（本期默认）：P0-3 工程包 → P0-2 引导链+2 处微调 → P1-5 重铸 + P1-4 爬塔 + P1-7 累计签到 → P0-1 美术 gate。
- 提升留存（内测后）：D6 内容扩容（4 只+第 6 章+2 套）+ 资源本 + 技能升级 + 周常计分关转正 + 省电模式 + Android 壳。
- 多人竞技（另立项 6 周+）：P2-8 账号/云存档 → P2-9 竞技场 V1；P1 全砍、P0 只留 P0-3。
