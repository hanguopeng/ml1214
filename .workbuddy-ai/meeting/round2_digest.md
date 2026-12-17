# Round 2 · 质询与收敛手册（Digest）

> 来源：Round 1 十二份发言（`round1/*.md`）+ Lead 核实。
> 用法：每位参会者读本手册，只针对 **与你相关的焦点（F）与定向质询（Q）** 表态：① 是否修正 Round 1 立场；② 回答点名问题；③ 给该焦点的最终建议（一句话 + 必要数字）。写入 `round2/<你的ID>.md`（≤500 字），回复 ≤150 字。

---

## A. 已达成的共识（不再讨论）

1. **默认单机**：P2（后端/竞技场）不进本期内测排期，P2-10 升级为默认决策；P2-8 只保留数据层接口/Clock/版本号等"本地预留"。
2. **P0-3 必须拆 MVP**：存档 `migrate` + 备份/损坏兜底 + 迁移测试、ErrorBoundary/全局错误捕获、体积门禁、埋点先本地；完整 CI/上报端可后置。现状 `persist` 只有 `version: 1` 没有 `migrate`，`merge` 只做字段补齐。
3. **P0-2 先修测试再谈调数值**：`tests/balance.test.ts` 只 `console.log` 无断言，必须改造成阈值断言（n≥100、多种子、区间 + 单调性 + 可突破）。
4. **P1-5 只做「符文定向重铸」MVP**：不做全词条洗练，不做羁绊/天赋；技能升级降级或延后。
5. **P1-4 只开一个新玩法模式**：无尽爬塔优先，其余合并/降级；新玩法不靠体力驱动（挑战券/周结计分）。
6. **P3-11**：原生渲染层复用（重写 ≈1.1 万行 UI/CSS）砍掉；第一阶段发布形态是 PWA，Android Capacitor 壳作为 P1 后的小迭代。
7. **P3-12**：礼包 / 通行证 / A/B / 音频文件化本期不做（门槛：账号 + 服务端存档 + 支付校验 + 平台合规）。
8. **新增前置项**（Lead 已核实）：根目录**不是 git 仓库**且无 `.gitignore`（`dist/` 3.4MB、`preview/` 51MB、`generated-images/` 18MB 与源码混放）；存档导出/导入；字体治理（`dist/assets` 里 woff2 602KB + 冗余 woff 1.47MB，是最大单项资产）；`sw.js` 只预缓存 5 条壳资源、不含 hashed JS/CSS，离线完整性不成立。

---

## B. 分歧焦点（Round 2 必须收敛）

### F1　P0-2：先改引导/体验，还是先调数值？
- **growth / player**：新手期不是数值问题。新手队 1-1~1-4 胜率 100%，但 1-4 平均 **32.9 回合**、存活 1.93/4，太长；首抽无新手保底（30 卷无 5★ ≈21.5%）；"首次配装"被开局预装抵消；首次升星只有 2★→3★ 可行，直觉会去升赤焰狐（需 4 只 4★）而撞墙；无 tutorial 状态机。主张引导链 MVP：6 步任务重排（召唤→1-1→1-4→秘境1→升星→配装）+ 首十连必出 5★ + 1-4 压到 ≤22 回合。
- **economy / qa**：2-4 是等级/星级校验墙（进阶队 +2~4 级 → 胜率 68%），但 2-3→2-4 断崖 80pp 过陡；秘境非单调：12 层 100% → **13 层 28%** → 14 层 54%，根因在 `units.ts` 敌方倍率；15 层毕业队 100 次实测 **96%**（80% 是 n=15 抽样偏差）。主张先修测试再微调：2-4 boss 4★17→15 或 atkMul 2.05→1.85（目标 35~55%）；13 层残影夜枭 6★29→5★29 或眩晕 65%→50%（目标 45~60%，且 14 层 ≥ 13 层）。
- **Q-economy**：给"首十连必出 5★"的数值/经济判断——是否与 60 抽保底口径冲突、对 5★ 供给和后续卡池的影响有多大？是否接受用"1-4 回合数"作为体验指标？
- **Q-growth**：是否接受对 2-4 与秘境 13 层的数值微调（仅当断言测试先落地）？
- **Q-player**：你是否接受"引导链优先、数值只做 2 处最小微调"的合并方案？
- **Q-producer**：引导与数值两件事如何排进同一周、验收口径各是什么？

### F2　P1-4：四个模式收敛成什么？
- **combat**：`engine.ts` 无 mode，BOSS 只是 `units.ts:76-107` 的数值倍率，11~15 层"机制"全来自物种技能组合。→ 无尽爬塔（引擎零改动、30 层、不产符文、无扫荡、不耗体力、按最高层发奖）；周常 BOSS 合并为"塔顶周常计分关"（8 回合限时，得分取 `engine.unitStats`）；属性限定降级为修饰符（入场校验）；资源本砍独立入口，合并为 `RESOURCE_STAGES` 表复用 `sweep`。
- **player**：玩家最想要 ① 属性限定本 ② 资源本 ③ 爬塔，周常延后；Home 只留一个主推荐。
- **producer**：只做爬塔，资源本是扫荡换皮。**monetization**：爬塔 + 资源本各做一个。**economy**：资源本错峰 5~6 体力或日 3 次免费券；爬塔/周常用挑战券不耗体力、奖励周上限；验收：符文本日均次数降幅 ≤30%。
- **Q-combat**：回应 player 的"玩家最想要限定本/资源本"——把限定本做成爬塔/资源本的标签后，玩家感知是否等于"没有这个玩法"？是否值得给资源本留一个独立轻入口（复用 sweep）？
- **Q-player**：回应"限定本只是修饰符、资源本是扫荡换皮"——你能接受的最小替代是什么（例如资源本 1 个独立入口 + 限定标签）？
- **Q-economy**：若爬塔/周常不耗体力，中期体力还剩什么消耗出口？是否需要保留一个耗体力的日常？
- **Q-combat**：`maxActions=500` / `timedOut` 未透出结算的问题，周常计分关的最小改法是什么？

### F3　P1-5：重铸消耗什么？技能升级要不要留 MVP？
- **progression**：单条副属性定向重铸（锁定其余词条、单价递增封顶、不做全洗练），吃**金币 + 低星符文分解粉尘**，新增字段 `reforgeCount?: number` 默认 0；技能升级降级（若做：只加 `mult/chance` 不动冷却，`Monster.skills` 缺省 1；风险是手写中文 `desc` 脱节、`engine.ts:408` 冷却刚修）；羁绊砍掉（与升星吃同星材料冲突、叠加队长技/套装乘区）。
- **economy**：金币中期并不过剩（首通约 43.7 万，24 枚 5★ 符文 +15 需 115.2 万），真正缺出口的是**低星符文与重复 5★**；狗粮"数量多、经验受限"（2★→10 需 2461 经验）；重复灵兽不富余（约 430 抽期望 5★ 21~24 只、4★ 108 只，而升 6★ 需 5 只同星）。优先重铸 → 狗粮分解/转化 → 重复灵兽出口延后。
- **player**：先做重铸 + 只加数值的技能升级，洗练带保底。**monetization**：重铸先于技能升级。
- **Q-progression**：与 economy 就"重铸吃金币 vs 吃符文粉尘/重复 5★"收敛为一个方案（建议：主耗粉尘 + 少量金币，粉尘来自低星符文分解；重复 5★ 可作定向重铸的加速材料，是否采纳？）；确认 `Rune` 字段与存档 version 升级的联动。
- **Q-economy**：重铸的定价曲线给一组建议数字（单次消耗、递增上限、粉尘产出率）。
- **Q-player**：技能升级延后到 P0-2 基线锁定后，你能否接受？
- **Q-progression**：低星符文分解粉尘是否需要新增 `cleanupRunes` 之外的高星批量分解/锁定保护？

### F4　P0-1：美术试点怎么做、选谁、验收 gate？
- **art**：48 画布 + **40×40 安全区** + 2× = 80px（48×2=96px 装不进 88px 槽位与 5 人同排 92.8px 列宽，且触发非整数缩放抖动）；"不必重写渲染层"只对一半：`FrameOp` 只有 `dx/dy/patch`（`applyPatch` 只写透明格），重画型多帧需 `over` 覆盖补丁或独立 `frame` 字段 + `ms` 帧时长；试点**九尾天狐**：先 2–3 张攻击关键帧，再 1 个 idle 4 帧原型；全量 25 只关键帧 25–35 人日、多帧 60–90 人日；分阶段 5★→4★→低星；`sprites.json` 静态进入口，25 只 48×48 约 +58KB raw / gzip +12~18KB，HD 应拆 JSON 动态加载。
- **player**：先给现有 25 只强化攻击关键帧（同屏先感知轮廓与动作，不是像素数），48×48 只做 1 只盲测，≥4/5 首选且增量 <50KB 再扩量。
- **producer**：3 天时间盒出对比图与决策；**monetization**：选 5★（付费卖相）；**frontend**：全换放大约 5.8 倍像素量，先量化再定压缩位图或按需加载。
- **Q-art**：与 player 的"先强化 25 只关键帧 vs 先做 1 只 48×48"给一个折中顺序与统一验收 gate（谁在何时按什么标准拍板）；最终选九尾天狐还是曜光麒麟？
- **Q-player**：若 art 先做九尾天狐 48×48（3 帧）+ 同批顺手强化现有 25 只关键帧的 3~5 只低星，是否接受？
- **Q-frontend**：确认 `sprites.json` 动态加载方案与 gzip 增量是否在预算内（阈值：sprites.json ≤60KB raw）。
- **Q-art**：7 处依赖自然尺寸的调用点（SummonScreen/HomeScreen/MonsterCard/MonstersScreen/TeamModal/GachaModal/AdventureScreen）改造量估算？

### F5　P0-3 的 MVP 边界、顺序与工期（含字体、SW、CI 平台）
- **qa**：第 0 步 `git init` + `.gitignore`；CI 单 job 顺序 `npm ci → tsc --noEmit → test → build → e2e`，首选 GitHub Actions，CI 必须 `npx playwright install chromium`、禁走 `chrome/msedge` 通道；E2E 加固：约 40 处 `waitForTimeout` 换 `expect.poll`、4173 端口复用校验 dist 新鲜度、每用例新 context；监控自研 `track()` 环形缓冲；估 3–5 分钟/次。
- **frontend**：拆 **3a**（存档迁移+迁移测试、体积门禁 `scripts/check-budget.mjs`、错误捕获本地队列、`SaveStorage` 最小接口，约 3~4 人日）+ **3b**（完整 CI/埋点/上报端）；首屏 JS 379.4KB/115KB gzip，阈值：首屏 JS ≤125KB gzip、首屏 JS+CSS ≤155KB、全部 JS ≤180KB、CSS ≤32KB、单图 ≤250KB、sprites.json ≤60KB raw、字体 woff2 ≤700KB；错误监控自建（`telemetry.ts` 环形 `starbond-errlog` ≤30 条、`vite:preloadError` 重载一次防循环）。
- **platform**：`sw.js` 预缓存清单不含 hashed 资源 → 离线缺 chunk 504；cache 名绑构建版本；字体去 woff + 子集化（估算 ~200KB）；原生环境跳过 SW 注册；预算：首屏 ≤400KB gzip / 字体 ≤250KB / 全包 ≤2MB。
- **growth**：埋点先于 CI/后端——`src/game/telemetry.ts` 写独立键 `starbond-telemetry-v1`（环形 500 条，不记昵称），事件 10 个：`onboard / tutorial_done / battle_start / battle_win / summon_first / stage_1_4 / dungeon_1 / starup_first / rune_equip_first / d1_return`；Settings 加"导出诊断数据"。
- **backend**：`Clock{now}`、`contentVersion/engineVersion` 贯穿存档/战斗/埋点，前置 P0-3。
- **Q-qa + Q-frontend**：把 3a/3b 合并成**一份**清单 + 工期（谁先谁后、能否并行、W1 能否完成），并给出 CI 平台结论（GitHub Actions vs 本地同脚本）。
- **Q-platform**：字体治理（去 woff + 子集化）与 SW 预缓存清单是否进 P0-3 MVP？给出最小做法与验收（断网后 5 页签 + 战斗 + 弹窗可开）。
- **Q-growth + Q-qa**：合并埋点事件集为一份最终清单（事件名、触发点、字段、验收），确认是否加 `manual/auto 切换`、`首次升星耗时`、`引导流失`。
- **Q-backend**：`Clock` 与 `contentVersion` 的最小实现方式（是否值得在 P0 做，还是只留字段）？
- **Q-frontend**：存档导出/导入与 `SaveStorage` 的接口签名给最终版。

### F6　P1-7 留存：现在做不做、做哪个？
- **growth**：7 日签到**现在做**（`GameData.checkin{lastDate,streak,claimed[]}`，断签重置，第 7 天十连卷）；成长任务**并入 `MISSIONS`** 不新建（只重排 + 3/6/10 条阶段奖励）；回归延后（`lastSeen` 有写无读、无账号无推送）。
- **player**：7 日签到廉价套路、与每日任务重叠，改为成长任务链 + 离线回归补体力，签到仅作可选成长基金。
- **economy**：签到/成长/回归净增金币、灵露、卷轴，放大后期过剩与抽卡供给，**延后**到 P1-5 与埋点后。
- **monetization**：7 天**累计**签到而非断签惩罚；成长任务复用 `missions.ts`；回归延后。
- **producer**：只做 7 日签到，成长任务并入成就。
- **Q-growth**：回应 economy"净增资源放大过剩"——给出签到奖励的克制版本（不给卷轴/钻石？给体力/灵露/金币？）；回应 player"廉价套路"——累计签到 + 成长任务链是否足够？
- **Q-player**：如果 7 日签到只发体力/灵露/重铸粉尘、不发抽卡资源，且成长任务并入现有任务页，你能接受"本期只做这个"吗？
- **Q-economy**：若签到奖励只发"重铸粉尘/灵露"这类非抽卡资源，是否还反对？
- **Q-producer**：给出 P1-7 的最终取舍（做/不做/做什么）。

### F7　P1-6 内容扩容：本期做不做、做多少？
- **progression**：缩到 **4 只**（1 只 5★ 第 6 章 BOSS + 2 只 4★ + 1 只 3★，上限 6），**2 套**新符文（复用 `SetBonus` 现有 11 个字段，不扩引擎）；联动：`content.test.ts`（25→29、`CHAPTERS` 加 6、`STAGES` 20→24、`NEW_SPECIES_IDS`、入关断言）、`sprites.test.ts`、`build_sprites.py`（字符矩阵/`WIDTHS`/`ATTACK_KEYFRAMES`）、`collection.ts` 的 `c_25` 里程碑失效；新套装别进秘境 1~11 层掉落池（否则打破 `content.test.ts` 固定种子冒烟）。
- **producer**：第 6 章 4 关 + 4 只灵兽 + 2 套符文。**art**：新灵兽直接按 48 规格画（2–3 帧关键帧），别先做 20px 再返工。**player**：延后，5 章 20 关 + 15 层够首月，新灵兽仍 16~20px 反放大落差。**economy**：先补消耗出口再上新灵兽；新符文稀释定向掉落。
- **Q-progression + Q-player**：本期做还是延后到 P1 后半？若做，4 只还是更少？
- **Q-art**：若本期只做 4 只新灵兽，按 48 规格的成本（人日）与"48 规格冻结"是否必须先于 P1-6？
- **Q-producer**：P1-6 在 4 周排期里的位置（W3/W4 还是移出本期）？
- **Q-economy**：2 套新符文进哪些掉落池才不稀释定向掉落？

### F8　P3-11 / P3-12 与"默认单机"的边界
- **platform**：PWA 已是第一阶段形态；Android Capacitor 约 3~5 人日（`@capacitor/app` 返回键——现零 `popstate` 监听；状态栏；`appStateChange` 音频恢复；haptics/preferences/share/splash；keystore、隐私政策、国内软著/APP 备案）；iOS 4.2/3.1.1 风险高延后；小程序需企业主体 + 备案业务域名 + 校验文件、web-view 内不能用微信支付、iOS 禁虚拟支付、个人主体不可用，延后。
- **monetization**：P3-12 拆 MVP——`src/data/events.ts` 静态活动表（id/version/startAt/endAt/奖励 + 启动校验与失效回退）、每日免费礼包（复用 `daily.staminaBought` 计数）、生涯统计（只读 `GameStats`）；礼包/通行证不做；音频文件化延后（5 场景 BGM 约 3~5MB）。
- **producer**：P3-12 砍掉。**player**：只拆音频升级（每场景 BGM + 技能音效，可开关）。
- **Q-monetization**：回应 producer"砍掉"与 player"只做音频"——P3-12 本期是否只留"生涯统计（只读 GameStats）"一项？`events.ts` 静态活动表是否值得现在铺路（1 文件 1 测试）？
- **Q-platform**：本期是否只验收"PWA 安装 + 离线完整性"，Android 壳明确放到 P1 之后？低端机降级（关粒子/动画，player 提出）是否进本期？
- **Q-player**：音频升级（合成器场景变体，不引入音频文件）是否可作为本期唯一 P3-12 动作？

### F9　工期与执行顺序：4 周排期能否成立？
- **producer 草案**：W1 底座（迁移、错误缓冲、verify、存档导出）→ W2 首小时（修挫败点、埋点、美术试点）→ W3 留存（爬塔 + 重铸）→ W4 冻结（签到 + 缩水内容 + **回归**）。注意：W4 的"回归"与其他人的"回归延后"冲突，需修正。
- **qa**：仅建仓库 + 补迁移测试 + 让 E2E 在 CI 跑通就需 2–3 天；建议拆两步验收：第 1 周"CI 绿 + 迁移测试 + 错误兜底"工程包，第 2 周叠加体验改动。
- **growth / player**：引导与可读性排在美术试点之前。
- **Q-producer**：给出**修正后的 4 周排期**（W1–W4，精确到半天粒度、每项标注负责角色与验收），并回应 qa 的工期质疑；明确"回归奖励"是否移出本期。
- **Q-qa**：按 producer 修正排期，指出最可能 slip 的 2 项并给缓冲建议。
- **Q-所有人（一句话即可）**：你对该排期投"同意 / 有保留同意 / 反对"并给一句理由。

---

## C. 定向质询汇总（每人 Round 2 必须回答）

| 角色 | 必须回答 |
| --- | --- |
| producer | Q-producer（F1、F9 排期修正）、F6、F7 最终取舍；对 F2/F3/F4/F5/F8 的收敛结果给最终裁定建议 |
| economy | Q-economy（F1 首十连保底判断、F2 体力出口、F3 重铸定价曲线、F6 签到奖励、F7 新符文掉落池）；对 F1 数值微调表态 |
| combat | Q-combat（F2 两问）；对 F3 重铸作为"验证场"的依赖表态 |
| progression | Q-progression（F3 重铸消耗收敛、F3 分解/锁定保护、F7 本期做不做） |
| art | Q-art（F4 折中顺序与验收 gate、选谁、7 处调用点改造量、F7 48 规格成本） |
| frontend | Q-frontend（F4 sprites.json 动态加载、F5 3a/3b 合并清单与工期、F5 SaveStorage 接口签名） |
| backend | Q-backend（F5 Clock/contentVersion 最小实现）；对 F1 首十连保底防作弊视角一句话 |
| qa | Q-qa（F5 合并清单与工期、F9 slip 风险与缓冲）；对 F5 埋点清单确认 |
| growth | Q-growth（F6 两问、F1 是否接受 2-4/13 层微调、F5 埋点清单） |
| monetization | Q-monetization（F8 P3-12 取舍）；对 F6 签到表态 |
| platform | Q-platform（F8 本期范围、字体治理与 SW 进 P0-3、低端机降级） |
| player | Q-player（F1 合并方案、F2 最小替代、F3 技能升级延后、F4 折中、F6 只做体力/粉尘签到、F8 音频合成器变体） |
