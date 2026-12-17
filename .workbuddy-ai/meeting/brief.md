# 星契灵兽 · 后续计划评审会 · 会议手册（Brief）

> 会议日期：2026-12-17　主持人 / 最终决策人：Lead（WorkBuddy 主智能体）
> 形式：12 位角色智能体，三轮讨论 —— Round 1 独立发言 → Round 2 交叉质询与收敛 → Round 3 对最终决策草案表决。
> 产出：`.workbuddy-ai/meeting/` 下各轮记录 + 最终交付 `docs/ROADMAP_REVIEW.md`（会议纪要 + 最终确认方案）。

---

## 0. 参会角色（12 人）

| ID | 角色 | 关注点 |
| --- | --- | --- |
| producer | 制作人 / 范围与排期 | 范围控制、优先级、里程碑、目标对齐、取舍 |
| economy | 数值策划 | 难度曲线、卡点是否预期、经济产出/消耗、模拟方法 |
| combat | 战斗与玩法策划 | 无尽爬塔/周常 BOSS/资源本的引擎复用与机制设计 |
| progression | 养成系统策划 | 符文重铸/技能升级/觉醒/羁绊的深度与消耗出口 |
| art | 美术 / 技术美术 | 48×48 多帧试点、像素管线成本、风格一致性 |
| frontend | 前端架构师 | 存档版本迁移、数据层抽象、包体/性能、模块边界 |
| backend | 后端 / 云架构师 | 账号/云存档/配置下发/排行榜/异步竞技场与反作弊 |
| qa | QA / 发布工程师 | CI、E2E 稳定性、错误监控、上线门槛、回归策略 |
| growth | 增长 / 留存运营 | 新手流程、签到/成长任务/回归、埋点漏斗、A/B |
| monetization | 商业化 / 长线运营 | 礼包/通行证、付费点、合规、不伤害体验 |
| platform | 平台 / 多端打包工程师 | Capacitor、小程序 WebView、逻辑层复用、审核合规 |
| player | 玩家代表 / UX 研究员 | 首小时体验、挫败点、移动端与可访问性、竞品体感 |

---

## 1. 用户提交的《后续计划》原文

> 当前版本已经具备可玩的单机核心循环（召唤 → 养成 → 战斗 → 符文 → 扫荡）。后续计划建议分四条线推进，按优先级排列如下。
>
> **P0 体验完善与上线基础（建议先做，1–2 周）**
> 1. 美术升级试点：从高星灵兽中选 1 只（如曜光麒麟或九尾天狐），试点 48×48 多帧立绘或 2–3 张攻击关键帧；对比实机效果后，再决定是否替换其余 25 只 16–20px 精灵。现有 frames.ts / sprites.json 结构可直接扩展，不必重写渲染层。
> 2. 新手流程与数值卡点复测：按“创建角色 → 首抽 → 1-4 → 秘境 1 层 → 首次升星 → 首次配装”做逐分钟体验检查。固定种子批量模拟日志里，进阶队对 2-4 胜率约 20%、中后期队对秘境 13 层约 25%、秘境 15 层 0%（毕业队 80%）；需确认这些是预期卡点，还是难度曲线过陡。
> 3. 工程上线基础：给存档加版本号与迁移测试，接 CI（test + build + e2e），增加运行期错误监控、核心漏斗埋点、资源体积预算。
>
> **P1 内容与养成深度（2–4 周）**
> 4. 新玩法模式：无尽爬塔、周常 BOSS、属性限定本、经验/金币/符文资源本，解决中后期主要靠“扫荡”消耗体力的问题。
> 5. 养成横向扩展：符文重铸/洗练、技能升级或觉醒、灵兽羁绊/天赋，为金币、多余狗粮和重复灵兽提供消耗出口。
> 6. 内容扩容：第 6 章及更多关卡、5–10 只新灵兽、2–3 套新符文。新灵兽按 scripts/build_sprites.py 的现有流程补立绘与 ATTACK_KEYFRAMES 一条专属关键帧。
> 7. 留存向外围：7 日签到、成长任务、回归奖励（按是否需要运营目标取舍）。
>
> **P2 联网与社交（4–8 周以上）**
> 8. 后端最小模块：账号、云存档、配置下发、排行榜；把 useGame 的 localStorage 持久化层抽成可替换的数据层。
> 9. 异步竞技场：先做“AI 防守阵容 + 挑战券”，复用现有 BattleEngine 与 simulate.ts 做匹配和结果校验；后续再加实时 PVP 或公会 BOSS。
> 10. 如果确定只做单机，可跳过 P2，把时间投入 P1 与平台打包。
>
> **P3 平台发布与长线运营**
> 11. 多端打包：Capacitor 打包 Android/iOS、微信小程序 WebView 壳，或把 src/game 逻辑层复用到原生渲染层。
> 12. 运营能力：活动配置化、礼包/通行证、数据看板与 A/B 调优；音频升级为每场景 BGM 与更丰富的技能音效。
>
> **推荐执行顺序**
> - 尽快出可内测包：优先 P0 的新手流程 + 数值复核 + CI/埋点 + 1 只 48×48 美术试点。
> - 提升留存：优先 P1 的符文重铸 + 无尽爬塔/周常 BOSS + 技能升级。
> - 多人竞技：直接启动 P2 的账号/云存档/异步竞技场。
> 选定方向后，可以把它拆成可执行的迭代清单并直接开始实现。

---

## 2. 项目事实快照（Lead 会前核查，2026-12-17）

- 项目：`G:/AI/1214`，「星契灵兽 Starbond Familiars」——Q 版 2D 像素风回合制灵兽养成 RPG（玩法对标《魔灵召唤》《阴阳师》），纯前端 H5 / PWA，竖屏 480px，`base: './'`。
- 技术栈：React 19 + TypeScript 7 + Vite 8（Rolldown）+ Zustand 5（persist，键 `starbond-save-v1`）+ Vitest 5 + Playwright；`src/` 约 1.33 万行（不含 `sprites.json`）。
- 逻辑层 `src/game/` 纯 TS 不依赖 DOM：`battle/engine.ts`（798 行，ATB + 事件流）、`ai.ts`（309 行，4 种自动策略）、`calc.ts`、`units.ts`、`simulate.ts`（49 行，无动画批量模拟）、`store.ts`（1234 行，全部业务 actions）、`runes.ts`、`gacha.ts`、`progression.ts`、`missions.ts`、`stats.ts`、`rng.ts`（mulberry32 确定性随机）。
- 数据：`src/data/species.ts`（25 只：5★ 6 / 4★ 7 / 3★ 6 / 2★ 6）、`stages.ts`（5 章 20 关 + 秘境 15 层，11~15 为机制化 BOSS）、`runes.ts`（9 套）、`missions.ts`、`daily.ts`（5 条）、`achievements.ts`（16 条）、`collection.ts`（5 档里程碑）。
- 美术：`src/art/sprites.json` 为字符矩阵 + 调色板，实测 25 只精灵尺寸仅 **16×16（6 只）/ 18×18（13 只）/ 20×20（6 只）**；`anims` 为 25 只 × 待机 2 / 攻击 3 / 受击 2 = 175 帧，由 `frames.ts`（位移 + 手绘补丁）展开、`renderer.ts` 缓存 dataURL；`scripts/build_sprites.py` 维护字符矩阵与 `ATTACK_KEYFRAMES`；另有 `sprite_tools.py` 输出 `preview/anims.png`。4 张战斗背景为 256×448 WebP（`scripts/build_battle_bg.py`）。
- 音频：`src/audio/sfx.ts` WebAudio 实时合成 17 种音效 + 五声音阶循环 BGM，无音频文件。
- 存档：`store.ts` 的 `persist` 已声明 `version: 1`（键名带 `v1`），**但没有 `migrate` 函数**，仅靠 `merge` 逐字段补齐默认值；旧存档兼容目前靠手写 merge 逻辑。
- 工程：`package.json` 脚本 `dev / build(tsc --noEmit && vite build) / preview / test(vitest run) / e2e(node scripts/e2e.mjs)`；**仓库没有 `.github/`，无任何 CI 配置**；`src/` 内**没有 ErrorBoundary、没有 window.onerror / unhandledrejection 处理**，无任何埋点/监控依赖；`vite.config.ts` 用 Rolldown `codeSplitting.groups` 拆 `vendor`；首屏入口约 149 KB（gzip 45 KB），vendor 约 221 KB（gzip 69 KB）；`public/sw.js` 缓存名 `starbond-v2`。
- 测试：Vitest 9 个文件 66 项（`battle / runes / gacha / progression / content / systems / sprites / balance` + helpers），其中 `tests/balance.test.ts` 的“数值平衡观测”**只 `console.log` 胜率、没有断言**（新手队、进阶队、中后期队、毕业队 × 章节与秘境，每档 15~30 次模拟，固定种子）；`tests/content.test.ts` 有“新内容平衡冒烟”固定种子断言（毕业队稳过 4-1 与秘境 11 层，5-4 与 15 层并非必胜）。E2E `scripts/e2e.mjs` 20 步，自动拉起 `vite preview` 4173，按 `chrome → msedge` 回退找本机浏览器。
- 已知遗留：`generated-images/`（约 18 MB 中间产物）因安全删除钩子暂留原处；`preview/` 有历史截图与素材预览图。
- 部署：`dist/` 纯静态可丢任意托管 / 子路径；README 第六节已写明 Capacitor / WebView / 小程序两条路径。

---

## 3. 讨论规则

1. **对事不对人，结论先行**：每条计划项必须给出明确结论标签之一：`保留原样` / `修改后保留` / `合并进其他项` / `降级或延后` / `砍掉` / `拆出 MVP 单独先做`。
2. **必须基于事实**：引用代码文件/行、测试结果、数据规模。不确定的数字要标明“估算/假设”，不要编造。允许并鼓励快速读代码验证（只读，不要改 `src/`、`tests/`、`scripts/`、`public/` 等任何项目源码）。
3. **控制范围**：每人提出“如果只做 3 件事”的最小集，以及“明确不做”的清单。
4. **给出可验收的落地要点**：每条 ≤3 个要点，写清改哪个文件/加什么测试/验收标准。
5. **指出分歧**：点名你最想挑战的一位同事或一条假设，方便 Round 2 质询。
6. **时间盒**：阅读代码不超过必要范围，Round 1 发言正文 600~1100 字；不要运行 `npm run build` / `npm run e2e` 这类耗时命令（如需数据可用 `npx vitest run tests/balance.test.ts` 等单文件只读测试，但非必须）。

## 4. 每轮输出格式

**Round 1（独立发言）**：把完整发言写入 `.workbuddy-ai/meeting/round1/<你的ID>.md`，结构：

```markdown
# Round 1 · <角色名>（<ID>）
## 一句话立场
## 逐项评审
### P0-1 美术升级试点 —— 结论：<标签>
- 理由：
- 落地要点：
- 风险/成本：
（P0-2 … P3-2 全部 12 项都要有结论；可把明显同类的合并成一小节但要逐项给标签）
## 我认为计划遗漏的
## 对“推荐执行顺序”的立场
## 我最想挑战的一个假设
```

同时在回复中返回 ≤250 字的摘要（每条计划项一个词的标签 + 3 条核心观点 + 1 个分歧点）。

**Round 2（交叉质询）**：Lead 会把 `round2_digest.md`（各方分歧与焦点问题）给你，你只需针对与自己相关的争议表态、是否修正立场、并给最终建议（写入 `round2/<ID>.md`，回复 ≤150 字）。

**Round 3（表决）**：Lead 给出最终决策草案，你逐条投 `同意 / 有保留同意 / 反对` 并一句话说明（写入 `round3/<ID>.md`，回复 ≤120 字）。
