# W4「冻结」执行与验收记录

> 日期：2026-12-18　阶段：W4「冻结」（只修不增）
> 功能提交：`ea3e82a`（本文件与 HANDOVER / README / ROADMAP / 记忆日志随文档提交更新）
> 依据：`docs/HANDOVER.md` 第 4 节、`docs/ROADMAP_REVIEW.md` D1 / D4 / D5 / D7 / D11 / D12 / N6 与第六节停止线。

## 1. 结论速览

| 事项 | 状态 | 结果 |
| --- | --- | --- |
| W4-1 修 flaky（D1） | ✅ | 修复 E2E「刷新页面：本地存档保留进度」的脆弱断言（`monsters >= 15` 实得 14），改为刷新前后快照对比；未新增固定 sleep |
| W4-2 全量回归（D1–D2） | ✅ | typecheck、147 单测、build、预算 9 项 PASS、e2e 29/29、离线 8/8；本日连续两次 `verify:all` 全绿；**跨自然日 ≥2 天回归窗口已于 2026-12-21 满足**（12-18 两次 + 12-21 一次 `verify:all` 全绿，见 §8） |
| W4-3 美术正式 gate（D3） | ⛔ 不通过（原型未就绪） | 按停止线记「不过、不延期」，维持 16~20px 占位像素画；详见 `docs/W4_ART_GATE.md` |
| W4-4 PWA 离线 + SW 版本提示（D4am） | ✅（自动化）/ ⏸（真机人工延后） | 构建哈希注入 `dist/sw.js`、新版本激活后非阻塞刷新提示、离线第 8 步模拟发版验证通过；**真机安装 + 离线 + 更新提示人工验收按负责人 2026-12-21 决定延后**（发正式对外内测包前仍需补） |
| N6 内测口径（D4pm） | ✅ | 见 `docs/INTERNAL_TEST_CRITERIA.md`（对象 / 人数 / 渠道 / 回收内容 / 停止线与回滚条件） |
| W4-5 余量项（D5） | ✅（仅余量项） | 生涯统计（只读 `GameStats`，设置页展开面板）+ 合成器 5 场景变体（零音频文件）；不新增存档字段 |
| W2 D5am 真人试玩（历史遗留） | ✅ 已关闭（人数缺口 1 名） | 2026-12-19 试玩 2 名玩家，负责人反馈「无明显卡点」（卡点 ≤1 达标）；**低于 ≥3 名口径，缺口 1 名，负责人 2026-12-21 确认按现有结果关闭**，见 `docs/W2_PLAYTEST.md` |

**停止线自检**：W4 未加新玩法功能（仅修 flaky、SW 更新提示、N6 文档、D12 允许的余量项）；`CONTENT_VERSION` 保持 `'2'`；存档键 `starbond-save-v1` 与 `CURRENT_SAVE_VERSION = 2` 未动；`public/sw.js` 保留 `{ ignoreVary: true }`；字体仍只有 woff2；数值闸门 `tests/balance.test.ts`（n=100）与 `tests/w3.test.ts`（n=20）未改动且全部通过。

## 2. W4-1 修 flaky

- **现象**：基线 `npm run verify:all` 中 e2e 停在第 25 步「刷新页面：本地存档保留进度」，断言 `monsters >= 15` 实际为 `14`。
- **根因**：该步骤之前仅保证「初始 4 只 + 首十连 10 只 = 14 只」；1-1 战斗与扫荡掉落的狗粮来自随机 `fodderDrops`，数量不保证 ≥1，且后续升星会消耗 1 只素材。原断言把随机收益写死成下界 15，属于测试脆弱而非产品回归（同批其它断言全部通过）。
- **修复**（`scripts/e2e.mjs`）：
  - 改为**刷新前后快照对比**：刷新前记录 `{ monsters, gold, cleared11 }`，断言初始下界 `>= 14`；`page.reload({ waitUntil: 'load' })` 后用 `waitState` 等 `onboarded === true`，再断言 name / onboarded / 通关记录 / `monsters` 数量 / `gold` 与刷新前完全一致；
  - 不使用固定 `waitForTimeout`；刷新后仍等待 `app` 选择器与状态轮询，保持确定性。

## 3. W4-2 全量回归实测

执行命令：`npm run verify:all`（本日连续两次全绿，第二次用于 flaky 复跑观察）。

| 项目 | 结果 |
| --- | --- |
| 类型检查 | `tsc --noEmit` 通过 |
| 单元测试 | **147 / 147**（14 个文件；新增 `tests/w4.test.ts` 6 项：生涯统计 2、SW 更新通知 / 构建注入 2、合成器场景 2） |
| 构建 | `vite build` 成功；`dist/sw.js` 已注入本次构建哈希（`const SW_BUILD = '<buildHash>'`），`dist/sw-manifest.json` 25 条（壳 + 5 个基础文件 + 2 woff2 + 4 webp + 1 CSS + 13 JS） |
| 体积预算（`budget:strict`，fail 模式） | 首屏 JS **119.8/125 KB（余 5.2 KB）** · 首屏 JS+CSS **138.4/155 KB** · 全部 JS **168.6/180 KB** · CSS **18.5/32 KB** · 最大懒加载 chunk **17.4/60 KB** · 单图 194.4/250 KB · 图片总量 600.7/800 KB · `sprites.json` 42.8/60 KB · woff2 600.4/700 KB —— **9 项全部 PASS** |
| E2E | **29 / 29**（`scripts/e2e.mjs`；设置步骤内新增生涯统计面板的数据一致性断言） |
| 离线验收 | **8 / 8**（`scripts/e2e-offline.mjs`；新增第 7 步「新版本发布：SW 更新激活并显示刷新提示」） |

> 首屏 JS 余量由 W3 的 5.7 KB 收窄到 **5.2 KB**；后续任何新增首屏逻辑必须进懒加载 chunk 或先拆包。

## 4. W4-3 美术正式 gate

- 结论：**不通过（原型未就绪）**，按 `docs/ROADMAP_REVIEW.md` 决策门「原型未就绪即按不过处理，不延期」。
- 依据：仓库无 `sprites-hd.json`、无 48×48 九尾试点与 5 只关键帧强化交付；`src/art/frames.ts` 的 `FrameOp` 仅 `dx / dy / patch`，美术源目录只有背景图；四项标准中 a（盲测）/b（显示规格）/d（性能）无法执行、c 的 HD ≤80KB 缺失。
- 决策：维持 16~20px 程序生成占位像素画，不扩量到 6 只 5★，不阻塞 W4 回归与内测准备；未来重启 HD 试点需重新完整 gate。详见 `docs/W4_ART_GATE.md`。

## 5. W4-4 PWA 离线 + SW 版本提示

### 5.1 实现

1. **构建哈希注入**（`vite.config.ts` / `public/sw.js`）
   - `public/sw.js` 增加占位符 `const SW_BUILD = '__STARBOND_BUILD_HASH__';`，作为清单缺失时的缓存名兜底；
   - `swManifestPlugin.closeBundle` 在写出 `dist/sw-manifest.json` 后，把 `dist/sw.js` 中的占位符替换为本次 `BUILD_HASH`（缺失占位符直接抛错，防止静默失效）；
   - 效果：即便只改资源 / 清单，`sw.js` 字节每次构建都会变化，浏览器才会触发 SW 更新检查（此前 `public/sw.js` 静态不变，新版本不会被发现）。
2. **更新提示**（`src/game/swUpdate.ts`、`src/components/SwUpdatePrompt.tsx`、`src/main.tsx`、`src/App.tsx`）
   - 页面加载时记录 `hadController = Boolean(navigator.serviceWorker.controller)`；只有原本已有控制器的页面在 `controllerchange` 后才标记「新版本就绪」，首次安装（`clients.claim`）不会误弹；
   - `register().then(reg)` 时若已有 `reg.waiting` 也标记；监听 `visibilitychange` 回到前台时主动 `reg.update()` 检查；
   - `App` 顶部渲染非阻塞提示条 `data-testid="sw-update-prompt"`，按钮「立即刷新」`data-testid="sw-update-reload"`（`window.location.reload()`）；纯内存状态，不写存档；样式追加在 `src/styles/global.css`。
3. **离线验收扩展**（`scripts/e2e-offline.mjs`）
   - 第 2 步补充断言：`dist/sw.js` 已注入本次构建哈希且无占位符残留；`manifest.webmanifest` 为 `standalone`、`start_url: './'`、含 192/512 图标；
   - 新增第 7 步「新版本发布：SW 更新激活并显示刷新提示」：联网后临时改写 `dist/sw-manifest.json` 版本与 `dist/sw.js` 字节模拟新版本 → 调 `registration.update()` → 等待 `sw-update-prompt` 出现 → 验证新缓存 `starbond-<next>` 建立 → 点击「立即刷新」重载 → 校验存档仍保留（`离线员`）；`finally` 还原 `dist/sw.js` 与 `dist/sw-manifest.json`。
   - 离线验收现为 **8 步**。

### 5.2 自动化实测

`npm run e2e:offline`：8/8 通过，缓存 `starbond-<buildHash>` 25 条与清单 25 条一致；断网刷新、5 页签、离线 1-1、离线弹窗、更新提示与刷新保留均通过；无应用级 JS 报错。

### 5.3 待人工项（真机 PWA，W4-4 剩余验收）

本机无法替代真实手机，以下需负责人用真机完成并记录机型 / 系统 / 浏览器版本到 §8：
- 真机通过「添加到主屏幕」安装 PWA（Android Chrome/Edge 与 iOS Safari 至少各 1 台）；
- 断网后从桌面图标启动，确认主界面 / 页签 / 战斗 / 弹窗可开且存档保留；
- 发布一个新构建后重新打开 PWA，确认出现「发现新版本，刷新后生效」并可点击刷新成功。

## 6. W4-5 缓冲余量项（D12 允许范围）

1. **生涯统计（只读 `GameStats`）**
   - 新增 `src/game/career.ts`：`careerStatsView(s)` 纯函数只读汇总现有 `GameStats / clearedStages / clearedDungeonFloors / tower / weekly / checkin / discovered / monsters / runes`，不新增存档字段、不修改 `GameState`；
   - `src/modals/SettingsModal.tsx` 在「存档与诊断」上方新增可折叠「生涯统计」区（`career-toggle` → `career-panel`，数据 `data-testid="career-battles / career-stages / career-dungeons / career-tower / career-weekly / career-checkin / career-collection / career-maxstar / career-discovered / career-runes"`）；
   - e2e 设置步骤展开面板并与当前存档状态逐项比对（通关次数 / 关卡数 / 秘境 / 星塔最高层 / 周常最高分 / 签到天数 / 最高星级），截图 `preview/e2e/20b-career.png`。
2. **合成器场景变体（不引入音频文件）**
   - `src/audio/sfx.ts` 新增 `MUSIC_SCENES`（`home / adventure / battle / summon / runes` 五套速度 / 移调 / 音色 / 音量配置，全部基于原五声音阶循环与 WebAudio 合成，无音频资源）；
   - `setMusicScene / getMusicScene` 切场景时重置小节；`App.tsx` 按当前屏幕（战斗）或页签（召唤 / 冒险 / 符文 / 首页）切换；`startMusic` 由固定 `setInterval(1760)` 改为按当前场景小节时长 `setTimeout` 调度。
   - 单测覆盖 5 套配置互不相同与切换幂等。

## 7. N6 内测口径

已定稿 `docs/INTERNAL_TEST_CRITERIA.md`：首批 8~12 人（≥3 新玩家 + 普通/同类玩家 + ≤3 内部回归），HTTPS 静态托管 + 邀请制内测群 + 导出诊断自愿提供；回收定量（引导/首十连/1-4/秘境 1/配装/安装/离线/错误）与定性（新手卡点 ≤1、可读性、节奏、美术、留存意愿）；明确 6 条立即停测条件、P0/P1/P2 时限、回滚上一版 `dist/` 与 SW 刷新流程、进入下一阶段条件与不达标延期原则。

## 8. 人工 / 日历门禁关闭情况（2026-12-21 更新）

以下 4 项无法由本仓库自动化完成，**正式对外内测发版前需负责人确认**（未满足时最多发内部候选包，不对外）：

1. **真机 PWA 安装验收**（§5.3）：⏸ **延后**——负责人 2026-12-21 决定先延后真机测试、继续推进 P1 第一批；Android + iOS 真机安装、断网启动、新版本更新提示在发正式对外内测包前补做（当前不阻塞开发，也不影响自动化离线验收 8/8）。
2. **W2 D5am 真人试玩**：✅ **已关闭**——2026-12-19 试玩 2 名玩家，负责人反馈无明显卡点（卡点 ≤1 达标）；**人数低于 ≥3 口径（缺口 1 名）**，负责人 2026-12-21 确认按现有结果关闭。记录见 `docs/W2_PLAYTEST.md`。
3. **W4 全量回归窗口 ≥2 天**（不可砍底线）：✅ **已满足**——2026-12-18 连续两次 `verify:all` 全绿；2026-12-21 再次 `verify:all` 全绿（当时基线：154 单测 / 14 文件、e2e 29/29、离线 8/8、预算 9 项 PASS），跨自然日 ≥2 天成立。同日 P1 第一批完成后（167 单测 / 15 文件、e2e 30/30、离线 8/8）与 P1 内容扩容第一批完成后（169 单测 / 15 文件、e2e 30/30、离线 8/8、预算 9 项 PASS、`CONTENT_VERSION = '5'`）再次全绿；P1 技能升级 + 首屏瘦身后（2026-12-23：177 单测 / 16 文件、e2e 30/30、离线 8/8、预算 9 项 PASS、首屏 121.0/140 KB、`CONTENT_VERSION = '6'`）再次全绿。
4. **美术 gate 后续（可选）**：当前已按「原型未就绪 → 不过」结案；如 P1 补交 HD 原型，另行完整重审，不影响本次维持 16~20px 的决策。

> 结论：自动化门禁全部关闭；人工门禁中真人试玩与跨日窗口已关闭，仅真机 PWA 验收延后。按 N6 口径，**真机 PWA 未补做前不对外称「内测」**，可发内部候选包做小范围技术验证。

## 9. 变更文件清单

- 代码 / 脚本：`public/sw.js`、`vite.config.ts`、`src/main.tsx`、`src/App.tsx`、`src/game/swUpdate.ts`、`src/components/SwUpdatePrompt.tsx`、`src/styles/global.css`、`src/audio/sfx.ts`、`src/game/career.ts`、`src/modals/SettingsModal.tsx`、`scripts/e2e.mjs`、`scripts/e2e-offline.mjs`
- 测试：`tests/w4.test.ts`
- 文档：`docs/W4_FREEZE_REPORT.md`（本文件）、`docs/W4_ART_GATE.md`、`docs/INTERNAL_TEST_CRITERIA.md`、`docs/HANDOVER.md`、`docs/ROADMAP_REVIEW.md`、`README.md`、`.workbuddy-ai/memory/2026-12-18.md`
