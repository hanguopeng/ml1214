# W4 D3 · 美术正式 gate 记录

> 日期：2026-12-18　阶段：W4「冻结」D3　记录：W4 执行（智能体书面 gate，基于仓库证据）
> 依据：`docs/ROADMAP_REVIEW.md` D1 决策门与第六节第 1 条；`docs/HANDOVER.md` W4-3。
> 说明：本记录是**书面 gate 结论**，不是已完成真人盲测的证明；由于 HD 原型未就绪，按评审会停止线直接判「不过」，不伪造盲测数据、不延期。

## 结论

**不通过（原型未就绪）。**

按决策门「原型未就绪即按『不过』处理，不延期」执行：
- 维持现有 **16~20px 程序生成占位像素画**，不做 HD 替换；
- 不扩量到 6 只 5★（九尾天狐 + 赤焰狐 / 露水灵鲤 + 3 只低星关键帧均未进入 HD 扩展）；
- 「仅盲测过 → HD 仅用于图鉴 / 召唤特写」的分支不触发（盲测未发生）；
- 本项不阻塞 W4 自动回归与内测准备，也不作为发版条件；仅作为**未通过项**记录在案。

## 仓库证据（2026-12-18，基线 `ea3e82a`）

| 检查项 | 实际情况 |
| --- | --- |
| HD 原型 `sprites-hd.json`（raw ≤80KB） | 仓库中不存在（`git ls-files` / 全仓搜索无匹配） |
| 角色美术源文件 | `art-source/` 仅有 4 张背景 PNG（`backgrounds/cave|meadow|temple|volcano.png`）；`generated-images/` 仅有背景图，无 48×48 角色原型或关键帧 |
| HD 帧模型支持 | `src/art/frames.ts` 的 `FrameOp` 只有 `dx / dy / patch`，无叠加帧（`over`）等 HD 所需能力；现有动画数据仍是 16~20px 占位 atlas（`src/art/sprites.json` 42.8KB raw，满足基础 ≤60KB 上限；`tests/sprites.test.ts` 10 项针对现有占位帧） |
| 九尾天狐 48×48 试点（40×40 安全区、攻击 3 帧 + idle 4 帧） | 未见交付物 |
| 同步强化 5 只关键帧（赤焰狐、露水灵鲤 + 3 只低星） | 未见交付物 |

## 四项标准逐条核对（`docs/ROADMAP_REVIEW.md` D1）

| 标准 | 结果 | 说明 |
| --- | --- | --- |
| a) 盲测 ≥4/5 首选 HD（含 ≥3 名新玩家） | **未执行 / 无法判定** | 无 HD 原型，无可对照素材；不能把现有占位图当 HD 送测 |
| b) 整数缩放、与同排 18px 高比 ≤1.25 | **无法评估** | 无 48×48 原型与显示层实现 |
| c) 基础 `sprites.json` ≤60KB raw 且 HD ≤80KB raw | **基础 PASS（42.8/60KB）；HD FAIL** | `sprites-hd.json` 不存在，HD 预算无法满足 |
| d) 无掉帧、首帧 ≤16ms/只 | **未测 / 无法判定** | 无 HD 原型可测 |

四项标准全过才允许扩量；本项证据不满足 a/c/d，判定 **不过**。

## 后续若重启 HD 试点（P1 第一批，不属 W4）

1. 美术先交付：九尾天狐 48×48（40×40 安全区）攻击 3 帧 + idle 4 帧原型，以及 5 只关键帧强化稿；
2. 前端补 `FrameOp.over` / HD atlas 读取与整数缩放显示（保持同排高比 ≤1.25），确认 `sprites-hd.json` ≤80KB raw；
3. 重新组织正式 gate：producer 主持，art / player / frontend / qa 到场，完成 ≥5 人盲测（含 ≥3 名新玩家）与首帧/掉帧测量；
4. 四项标准重新全部通过后才允许扩量；在此之前生产版本一律维持 16~20px 占位像素画。

---

## P1 HD 试点重启（2026-12-23）—— 原型与前端支持已交付，正式 gate 仍待人工盲测

> 依据：`docs/ROADMAP_REVIEW.md` D1 决策门与第六节第 1 条；本次只补「原型 + 前端支持 + 量化证据」，**不改变 W4「不通过 → 维持 16~20px」的结论**，不扩量到其他灵兽。
> 负责人 2026-12-23 指示开始推进 HD 美术原型（预算已先放宽：首屏 JS 140 KB / 首屏 JS+CSS 170 KB / 全部 JS 200 KB）；2026-12-28 负责人决定再次增加首屏容量：首屏 JS 200 KB / 首屏 JS+CSS 250 KB / 全部 JS 280 KB）。

### 已交付

| 交付物 | 说明 |
| --- | --- |
| 九尾天狐 48×48 原型 `src/art/sprites-hd.json` | 48×48 画布、40×40 安全区（基础立绘全部可见像素落在 `[4,43]`）；待机 4 帧（`dy 0/-1/-2/-1`，380/360/340/360 ms）、攻击 3 帧（蓄力 → 命中火焰扇 → 收招，110/120/130 ms）、受击 2 帧（白色星芒 → 归位，100/110 ms）；原始体积 **4.6 KB（≤80 KB）** |
| 生成脚本 `scripts/build_hd_sprites.py` | 程序化绘制九尾（贝塞尔尾巴 4 对 + 中心尾 = 9 尾）、红袍 / 大头 / 狐耳 / 眼睛等分层 + 自动描边，校验安全区 / 调色板 / 补丁越界并输出 `preview/hd-jiuwei.png`；可重复生成、可调参 |
| 帧模型扩展 `src/art/frames.ts` | `FrameOp` 新增 `over?: FramePatch`（**覆盖补丁**：非 `.` 像素直接覆盖已有像素，用于重画火焰扇 / 受击星芒）与 `ms?: number`（帧时长）；`expandFrame` 顺序：位移 → `patch`（只补透明格）→ `over`（覆盖）；新增 `applyOver` |
| HD 加载 / 渲染 `src/art/hd.ts` + `src/components/HdSprite.tsx` | `sprites-hd.json` 走动态 `import()`，构建为独立懒加载 chunk（`sprites-hd-*.js` 4.53 KB / gzip 1.25 KB），不进首屏；`HD_DISPLAY_SCALE = 2`（48×2 = 96px 画布，40×40 安全区实际画面 80px）；`HdSprite` 按 `ms` 播放（idle 循环、attack / hit 播完停末帧，省电模式与 `prefers-reduced-motion` 停首帧），带 `data-testid="hd-sprite"` |
| 评估入口 | 灵兽详情（仅 `jiuwei`）新增「**HD 原型预览（评估用）**」面板 `hd-prototype`：现行 20px 占位（4× = 80px）与 HD 原型 48×48（安全区 → 80px）并排 + 待机 / 攻击 / 受击按钮（`hd-anim-idle/attack/hit`）；**战斗与其余界面仍使用 16~20px 占位立绘** |
| 量化脚本 `npm run hd:gate`（`scripts/hd-gate.mjs`） | 480×800 实机截图 `preview/e2e/hd-gate-{idle,attack,hit}.png`（并排对比）、尺寸核对与首帧解码耗时测量；不改存档结构（内存 `setState` 注入一只九尾并打开详情） |
| 单测 `tests/hd.test.ts`（10 项） | `applyOver` / `expandFrame` 顺序 / `ms`；48×48 与 40×40 安全区；4/3/2 帧与合法性；首尾归位与帧差异；over 确实覆盖原有像素；帧时长；`sprites-hd.json` ≤80 KB 且仅含 jiuwei、基础 `sprites.json` 仍 29 只 20px；`hdAnimDataUrls` 返回帧与未知灵兽返回 null |

### 四项标准核对（2026-12-23 实测）

| 标准 | 结果 | 说明 |
| --- | --- | --- |
| a) 盲测 ≥4/5 首选 HD（含 ≥3 名新玩家） | **未执行 / 待人工** | 需负责人组织 ≥5 人（含 ≥3 名新玩家）盲测；智能体不能替代真人样本，不伪造数据 |
| b) 整数缩放、与同排 18px 高比 ≤1.25 | **PASS（尺寸实测）** | 2× 整数放大：48×48 → 96px 画布，40×40 安全区 → **80px 实际画面**，与现行 20px 占位 4× 显示 80px 等大；80/88（战斗槽位高）= 0.91 ≤ 1.25（`hd:gate` 输出：`现行占位 80×80px，HD 画布 96×96px，安全区实际画面 80px`）；实机同关卡同队伍 480×800 并排截图见 `preview/e2e/hd-gate-{idle,attack,hit}.png` |
| c) 基础 `sprites.json` ≤60 KB raw 且 HD ≤80 KB raw | **PASS** | 基础 47.6/60 KB；HD **4.6/80 KB** |
| d) 无掉帧、首帧 ≤16ms/只 | **部分（首帧 PASS，掉帧待测）** | 首帧 `img.decode()` 中位 **0.10 ms**（n=5，桌面 Chromium 480×800；`hd:gate` 实测）；掉帧 / 低端机帧率与 `canvas` 生成耗时尚未在真机测，需随盲测一并记录 |

### 结论

- **正式 gate 仍未通过**：a) 盲测未执行，d) 掉帧未在真机测量；按决策门「四项全过才允许扩量」，**生产版本继续维持 16~20px 占位像素画**，HD 原型只在灵兽详情「HD 原型预览（评估用）」面板展示。
- **下一步（重审前）**：① 负责人组织盲测（≥5 人含 ≥3 名新玩家：并排看 `hd-gate-idle.png` 或实机面板，记录首选 HD 人数）；② 在目标低端机 / 移动端浏览器补测掉帧与首帧耗时（记录机型 / 系统 / 浏览器版本）；③ 四项全过后再讨论扩量到 6 只 5★（8–12 人日）或「仅图鉴 / 召唤特写」分支；若盲测不过，保持现状并保留原型代码（可回滚：删除 `sprites-hd.json` / `hd.ts` / `HdSprite.tsx` 与详情面板即可，不影响任何现有功能）。

---

## P1 试玩修复（2026-12-25）：HD 原型预览改为 `?hd=1` 开关

- 灵兽详情「HD 原型预览（评估用）」面板不再默认展示给玩家：`src/art/hd.ts` 新增 `isHdPreviewEnabled()`，仅当 URL 带 `?hd=1` 或 `localStorage['starbond-hd-proto'] === '1'` 时显示。
- `npm run hd:gate`（`scripts/hd-gate.mjs`）访问 `?hd=1`，评估截图与耗时不变（2026-12-25 复跑通过：现行占位 80×80px、HD 画布 96×96px、安全区 80px、首帧解码 0.10 ms、0 JS 报错）。
