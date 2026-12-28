# 星契契约 × 觉醒 联动设计文档（实装版）

> 状态：**已实装（2026-12-28 评审拍板，`CONTENT_VERSION = '11'`）**。本文已按拍板结论与最终实现同步；原评审稿中「待拍板 / 提案」内容已替换为实装口径。
> 范围：① 星契契约（每只灵兽固定 3 选 1 的养成分支，tier 1 契约本体 + tier 2 觉醒形态）；② 觉醒（6★ Lv.30 后的长期出口，不可逆）；③ 契约石（新道具）的产出与消耗；④ 两者的联动边界与数值闸门。

---

## 0. 拍板结论（2026-12-28 负责人）

| # | 问题 | 结论 | 实装落点 |
| --- | --- | --- | --- |
| 1 | 觉醒是否立项、与契约的排期 | **立项，与契约 tier 同步做**（统一平衡属性 / 经济） | `src/data/contracts.ts` 同时导出 `CONTRACTS` 与 `AWAKENS`；`tests/contract.test.ts` 同文件双闸门 |
| 2 | 契约费用是否引入新道具 | **引入「契约石」**：剧情副本概率掉落 + 固定副本（契约本）刷取 | `STONE_NAME = '契约石'`；`STONE_STAGE`（`src/data/resource.ts`）；`storyStoneChance`（`src/game/progression.ts`）；第 2~6 章 BOSS 首通 +1 |
| 3 | 分支数量 | **每只固定 3 个**（不再给高星第 4 个） | `ROLE_TAGS` 按定位固定 3 个 tag；`BRANCH_NAMES` 29 只 × 3 全覆盖，共 87 条 |
| 4 | 觉醒是否可逆 | **不可逆**（不退材料；重置契约不撤销觉醒） | `store.awaken` 仅写入 `awakened: true`，无重置入口；`tests/contract.test.ts` 断言重置契约后 `awakened` 仍为 `true` |
| 5 | 觉醒演出与立绘投入 | **本轮先做光环演出**（详情头像金色光环脉冲 + 觉醒成功弹窗），专属立绘等契约 / 觉醒其余部分完成后集中投入美术资源 | `.detail-art.awaken-aura::after`、`.awaken-stage / .awaken-ring`、`awaken-modal` |

---

## 1. 目标与原则

1. **放大现有内容复用率**：不新增灵兽 / 关卡 / 美术，用 29 只灵兽 × 3 分支 = 87 种构筑提升重玩与养成深度。
2. **契约不改战斗引擎结构**：复用 `SkillEffect` 与技能升级的「只放大参数」思路，分支只是在 `buildAllyUnits` 时对我方技能做一层定向修饰（modifier），敌方恒为原始模板（`buildEnemyWaves` 不读 `contract` / `awakened`）。
3. **觉醒是契约的上层，不是替代**：契约 tier 1 在养成中段（4★）开放，觉醒在 6★ Lv.30 且已签契约后开放并解锁契约 tier 2（觉醒形态）；觉醒另带全属性 +8% 与「末位技能质变」。
4. **数值可控、可回归**：每个分支的等效增益设上限，`tests/contract.test.ts` 用与 `acceptance` 同口径的闸门约束「选分支 / 觉醒后的胜率上限」，不允许「选对分支 = 必胜 6-4」「觉醒 = 必胜 15 层」。
5. **旧档零迁移成本**：`Monster.contract?`、`Monster.awakened?` 均为可选字段，缺省视为未契约 / 未觉醒；`resources.contractStones`、`daily.counters.stoneRuns` 由 `mergePersisted` 兜底补 0；**不升 `CURRENT_SAVE_VERSION`（仍为 2）**。

---

## 2. 数据模型（实装）

### 2.1 契约分支（`src/data/contracts.ts`）

```ts
export type ContractTag =
  | 'burn' | 'burst' | 'sustain'        // attack 定位
  | 'shield' | 'counter' | 'control'    // defense 定位
  | 'heal' | 'haste' | 'cleanse'        // support 定位
  | 'pierce' | 'break' | 'suppress';    // speed 定位

export type ContractField = 'mult' | 'heal' | 'shield' | 'chance';
export type ContractFlag = 'ignoreDef' | 'lifesteal' | 'bonusMissingHp' | 'reduceAtb';

/** 契约修饰：scale 放大既有字段 / flag 追加伤害标记 / add 追加次级效果 / stat 单位级属性（反击概率） */
export type ContractMod =
  | { k: 'scale'; s: string; f: ContractField; pct: number }   // s = 技能 id
  | { k: 'add';   s: string; e: SkillEffect }                  // 追加一条次级效果（排在 effects 末尾）
  | { k: 'flag';  s: string; f: ContractFlag; v: number }      // 只作用于该技能的 damage 效果
  | { k: 'stat';  f: 'counterChance'; v: number };             // 单位级：反击概率 +v

export interface ContractBranchDef {
  id: string;            // `${speciesId}_${tag}`，如 'chiyan_burn'，全局唯一
  speciesId: string;
  name: string;          // 每只灵兽 3 个中文分支名（BRANCH_NAMES），如赤焰狐「灼心 / 烈爪 / 饮焰」
  tag: ContractTag;
  tier1: ContractMod[];  // 契约本体（未觉醒即生效）
  tier2: ContractMod[];  // 觉醒形态（已觉醒 + 已签该分支时与 tier1 叠加）
}

export interface AwakenDef {
  speciesId: string;
  statPct: number;       // 觉醒全属性加成（生命 / 攻击 / 防御），= AWAKEN_STAT_PCT = 0.08；速度不变
  mods: ContractMod[];   // 觉醒质变：末位技能追加一条次级效果（未签契约也生效）
}
```

导出：`CONTRACTS`（87 条，`SPECIES_LIST.flatMap` 生成）、`CONTRACT_MAP`（id → 分支）、`AWAKENS`（29 条，`Record<speciesId, AwakenDef>`）、`CONTRACT_TAG_LABEL`（中文标签）。

> 说明：与原评审稿的差异——`tier: 1 | 2` 字段取消（改为同一分支对象的 `tier1 / tier2` 两个数组，仍为 3 条分支而非 6 条）；`cost / requires / desc` 不进数据（费用与门槛由 `src/game/contracts.ts` 统一计算，文案由 `describeMods` 从修饰推导）；`replace` 修饰类型未采用；`crit / guard / multi` 等未采用（固定 12 个 tag）。

### 2.2 分支模板（按 `Species.role` 固定 3 方向）

`s1 = skills[0]`、`s2 = skills[1]`、`ult = 末位技能`、`lastDmg = 末位带伤害的技能`、`shieldSk / healSk = 首个带护盾 / 治疗效果的技能（否则 s2）`、`debuffSk = 首个敌方侧且含概率 <1 的 status 的技能`；`scopeOf(sk)`：ally→`allAllies`、self→`self`、aoe→`allEnemies`、否则 `targets`。

| 定位 | 方向 A | 方向 B | 方向 C |
| --- | --- | --- | --- |
| 攻击 attack | **持续伤害 burn**：tier1 s1 追加 BURN 2 回合 35%；tier2 ult 追加 BURN 2 回合 40% | **爆发 burst**：tier1 ult 伤害倍率 +10%；tier2 ult 无视防御 +12 | **吸血 sustain**：tier1 s1 吸血 +0.10；tier2 s1 吸血 +0.05 且 ult 伤害倍率 +10% |
| 防御 defense | **护盾 shield**：tier1 护盾技能护盾系数 +12%；tier2 追加治疗（atkPct 0.25） | **反击 counter**：tier1 反击概率 +12%；tier2 再 +10%（单位级 `stat`） | **控制 control**：tier1 有减益技能则异常命中 +10%，否则 s1 追加 SPD_DOWN 2 回合 40%；tier2 s1 追加 DEF_DOWN 2 回合 45% |
| 辅助 support | **治疗 heal**：tier1 治疗技能治疗系数 +12%；tier2 追加护盾（hpPct 0.04 + atkPct 0.25，2 回合） | **拉条 haste**：tier1 s2 追加 atb +0.08；tier2 ult 追加 atb +0.07 | **净化 cleanse**：tier1 s2 追加 cleanse count 1；tier2 s2 追加治疗（atkPct 0.25） |
| 速度 speed | **穿透 pierce**：tier1 s1 无视防御 +10；tier2 末位伤害技能倍率 +10% | **破甲 break**：tier1 s1 追加 DEF_DOWN 2 回合 40%；tier2 末位伤害技能追加 reduceAtb 0.1 | **压制 suppress**：tier1 同 control 规则；tier2 s1 追加 atb -0.1 |

觉醒质变（`buildAwaken`，挂末位技能，scope 按技能自身）：

| 定位 | 觉醒追加效果 |
| --- | --- |
| attack | ult 追加 DEF_DOWN 2 回合 50%（scope 随 ult） |
| defense | ult 追加 allAllies 护盾（hpPct 0.05 + atkPct 0.2，2 回合） |
| support | ult 追加 allAllies ATK_UP 2 回合（必中） |
| speed | ult 追加 allEnemies atb -0.1 |

### 2.3 存档字段

```ts
export interface Monster {
  contract?: string;    // 已签订的分支 id（缺省未签订；切换 / 重置后替换 / 清空）
  awakened?: boolean;   // 是否已觉醒（缺省 false；不可逆）
}
export interface Resources { contractStones: number; }        // 契约石（旧档补 0；新档初始 2）
export interface DailyCounters { stoneRuns: number; }          // 契约本今日已扫荡次数（跨日重置）
```

- 只存分支 id，不存具体效果：所有效果由 `src/data/contracts.ts` 推导，改数值不用迁移存档。
- 未契约的灵兽行为与现在完全一致（`applyContractAndAwaken` 在未契约且未觉醒时返回**原数组同一引用**）。

---

## 3. 运行时（`src/game/contracts.ts`）

### 3.1 生效链路

```
buildAllyUnits(monster)
  ├─ baseSkills = sp.skills.map(sk => scaleSkill(sk, skillLevelOf(m, sk.id)))   // 现有：技能升级
  ├─ skills     = applyContractAndAwaken(baseSkills, m)                          // 新增：觉醒 mods 先、契约 mods 后
  └─ counterChance = min(0.6, st.counterChance + contractCounterBonus(m))        // 防御「反击」分支
buildEnemyWaves(...)  // 不读 contract / awakened，恒为原始模板
```

- `applyContractAndAwaken(skills, monster)`：若 `awakened` 先套 `AWAKENS[speciesId].mods`，再套 `activeMods(monster)`（= 已签分支的 `tier1`，觉醒后追加 `tier2`）；`activeBranch` 校验分支 `speciesId` 与灵兽一致，不匹配视为未契约。
- `applyMod`：`scale`（`mult` 保留 2 位小数；`heal / shield` 的 `atkPct / hpPct` 保留 4 位、`flat` 取整；`chance` 为 `min(1, r4(chance + pct/100))`）；`flag`（`ignoreDef` 封顶 100、`lifesteal` 封顶 0.5、`reduceAtb` 封顶 0.5、`bonusMissingHp` 直接累加）；`add`（追加到 `effects` 末尾）；每次修改后用 `describeEffects` 重新生成 `desc`。
- 描述：`contractSkillDesc(monster, skill, level)` = `applyContractAndAwaken([scaleSkill(skill, level)], monster)[0].desc`；详情页技能区与升级预览均用它，Lv.1 也能体现分支 / 觉醒改动。`buildAllyUnits` 生成的 `desc` 与详情页一致（单测断言）。
- 面板文案：`branchText(branch, species)` → `{ tier1, tier2 }`；`awakenText(species)`；`describeMod` 把单条修饰转成人话（如「『烈焰爪』伤害倍率 +10%」「反击概率 +12%」「『狐火』追加：…」）。
- 敌方：`buildEnemyWaves` 不读 `contract` / `awakened`（单测断言 `waves[0][0].skills === SPECIES_MAP.chiyan.skills`）。

### 3.2 经济

| 项 | 规则 | 常量 / 函数 |
| --- | --- | --- |
| 签订门槛 | 灵兽星级 ≥ 4★（`CONTRACT_MIN_STAR = 4`） | `canSignStar(star)` |
| 首次签订费用（按**物种初始星级** `species.baseStar`） | 2★ 1500 金币 + 1 石；3★ 3000 + 1；4★ 6000 + 2；5★ 12000 + 3 | `contractSignCost(baseStar, false)` |
| 切换分支 | 同一灵兽已有契约时切换按 **50% 收费（向上取整）**，如 4★ 3000 + 1 石 | `contractSignCost(baseStar, true)` |
| 重置契约 | 清空 `contract`，**退还 30% 金币（向下取整），契约石不退**；走确认弹窗 | `contractResetRefund(baseStar)`（4★ 退 1800） |
| 觉醒门槛 | 6★ + Lv.30 + 已签订契约（三项逐项展示 ✓/✗） | `AWAKEN_REQ = { star: 6, level: 30 }`、`awakenRequirements(monster)` |
| 觉醒费用 | 金币 30000 + 符文粉尘 60 + 契约石 6；**不可逆，不退材料** | `AWAKEN_COST` |

### 3.3 契约石产出

| 来源 | 规则 | 落点 |
| --- | --- | --- |
| 新档初始 | 赠送 2 枚（正好够 4★ 赤焰狐首签一次） | `store.createInitialState` |
| 剧情副本概率掉落 | 第 1 章 0%；第 2 章 8%，每多一章 +2 个百分点（第 6 章 16%）；每次通关结算独立掷骰，命中 +1 枚 | `progression.storyStoneChance(chapter)`、`rollStageRewards` |
| 剧情 BOSS 关首通 | 2-4 / 3-4 / 4-4 / 5-4 / 6-4 各 +1 枚（`firstClear.contractStones`，仅首通） | `data/stages.ts`、`addFirstClear` |
| 契约本（固定副本） | 「契约本 · 星契祭坛」：`STONE_STAGE`，**每日 3 次 × 8 体力**，每次固定掉落 **1~2 枚**（同时给金币 900~1200、灵兽经验 420、星契师经验 60、小灵露 1~2 / 中 15% / 大 3%）；**不产符文与灵兽**；通关 2-1 解锁；复用扫荡弹窗（`SweepMode = 'stone'`），今日次数记 `DailyCounters.stoneRuns`，与资源本 `resourceRuns` 互不影响 | `data/resource.ts`、`store.sweepContract(runs)` / `runResourceSweep`、`AdventureScreen.tsx` |

> 资源本 `RESOURCE_STAGE` 不产契约石；契约本不产符文 / 灵兽，避免冲击符文秘境与狗粮定位。契约石也可从 `RewardBundle.contractStones` 任意奖励通道发放（`summarizeRewards / mergeRewardSummaries` 已支持）。

### 3.4 store actions

- `signContract(monsterId, branchId): ContractOutcome`：校验灵兽存在且分支属于同物种（`invalid`）、星级 ≥ 4★（`star`）、未签同一分支（`same`）、金币与契约石足够（`gold` / `stones`），扣费并写入 `contract`；已有契约时按切换价收费并返回 `switched: true`。
- `resetContract(monsterId): ContractOutcome`：无契约返回 `{ ok: false }`；清空 `contract` 并退还 `contractResetRefund` 金币（不撤销觉醒）。
- `awaken(monsterId): AwakenOutcome`：已觉醒 → `awakened`；星级 / 等级 / 契约逐项校验（`star` / `level` / `contract`）；扣 `AWAKEN_COST`（`gold` / `dust` / `stones`）；写入 `awakened: true`。
- `sweepContract(runs)`：契约本扫荡（`runResourceSweep(get, set, STONE_STAGE, 'stoneRuns', runs)`），返回 `SweepOutcome`（含 `limit` / `stamina` / `team` 等原因）。

### 3.5 UI（`MonsterDetailModal.tsx`）

- **契约面板**（属性面板之后、符文之前）：标题「星契契约」+ `contract-stones`（「契约石 N」）；未到 4★ 显示 `contract-locked` 提示；3 张分支卡 `contract-branch-{branchId}`（分支名、定位标签、已生效 Tag；已签显示 `contract-reset-{id}`「重置」，未签显示 `contract-sign-{id}`「签订 / 切换（X 金币 + N 契约石）」，金币或契约石不足禁用）；卡内展示 `契约：{tier1 文案}` 与 `contract-t2-{id}`「觉醒形态：{tier2 文案}（觉醒后解锁 / 签订后生效）」。
- **觉醒面板**：已觉醒显示 `awaken-done`；未觉醒显示 3 条条件行 `awaken-req-star / level / contract`（✓ / ✗）、觉醒效果（全属性 +8%、末位技能质变文案、已签分支的觉醒形态）、消耗（30000 金币 + 60 粉尘 + 6 契约石）、按钮 `awaken-btn`（条件或资源不足禁用）。
- **反馈**：签订 / 切换 / 重置 / 觉醒均走 toast；重置与觉醒走 `openConfirm` 二次确认；失败原因由 `failText` 映射中文提示。
- **光环演出**：主界面头像 `detail-art` 在已觉醒时加 `.awaken-aura`（金色光环脉冲 `awakenPulse`），名字行显示金色 `已觉醒` Tag；觉醒成功后弹出 `awaken-modal`（`awaken-aura` 光环舞台 `.awaken-stage` + `.awaken-ring` 旋转 + Sprite、「觉醒成功！」、全属性 +8%、技能质变文案、`awaken-branch-t2` 觉醒形态生效文案、`awaken-ok` 关闭）。
- **技能区**：描述改用 `contractSkillDesc`，签订 / 切换 / 重置 / 觉醒后即时刷新（含升级预览）。
- **冒险页**：资源本面板下方新增 `stone-stage` 面板（未解锁显示 `stone-locked`；已解锁显示怪物预览、产出 Tag、战力与 `stone-sweep` 按钮「扫荡（8 体力 · 剩余 N 次）」）；扫荡确认弹窗与 `SweepModal` 标题兼容 `'stone'`（「扫荡 · 契约本 · 星契祭坛」）；奖励列表 / 结算行显示 `契约石 +N`。

---

## 4. 数值边界（硬约束）与闸门实测

硬约束（`tests/contract.test.ts` 数据合法性断言）：

1. 单个 `scale pct ≤ 15`；`flag` 的 `ignoreDef ≤ 15`、其余（`lifesteal` 为小数）`≤ 0.15`；`stat ≤ 0.15`；`chance` 类只增不减且封顶 1。
2. **不改冷却、不改段数、不改既有回合数**；`add` 追加效果只排在 `effects` 末尾；描述不含 `%%`。
3. 修饰只引用本物种技能；87 条分支 id 唯一、每只 3 个不重名；29 只觉醒全覆盖且 `statPct = 0.08`。

数值闸门（n=40，种子 `1000 + i*7919`，与 `acceptance.test.ts` 同口径）：

| 队伍 | 场景 | 基线 | 契约方向 0 / 1 / 2 | 契约 + 觉醒（6★ 成员） | 满级觉醒队（全员 6★ Lv.30） |
| --- | --- | --- | --- | --- | --- |
| 进度队（2-4 队） | 契约本 | — | 100% / 22.1 回合 | — | — |
| 3-4 基线队 | 3-4 | 100% / 25.9 回合 | 100% / 25.6 / 98% / 25.6 / 100% / 27.2 | — | — |
| 毕业队 | 6-4 | 40% / 38.2 回合 | 53% / 36.1、40% / 36.4、40% / 38.0 | 65% / 32.4、65% / 32.5、55% / 35.4 | 65% / 38.2 → 85% / 90% / 95% |
| 毕业队 / 满级队 | 秘境 15 层 | 90% / 100% | 95% / 98% / 93%（毕业队+契约） | 均 100% | 均 100% |

断言口径：契约方向 6-4 胜率 ≤ 70% 且 ≥ 基线 − 5%；契约 + 觉醒（6★ 成员）≤ 85%；满级觉醒队 ≤ 95%；15 层均 ≤ 100%。结论：**单一契约方向最多把 6-4 从 40% 抬到 53%；全队觉醒（满级 6★）最高 95%，未出现「觉醒 = 必胜」**；`balance` / `acceptance` 基线不受影响（它们用无契约单位构建队伍）。

---

## 5. 契约 × 觉醒 联动矩阵（实装）

| 状态 | 属性 | 技能 | 契约 tier 1 | 契约 tier 2（觉醒形态） |
| --- | --- | --- | --- | --- |
| 未契约、未觉醒 | 基础 | 技能升级（Lv.1~5） | — | — |
| 已签契约、未觉醒 | 基础 | 技能升级 + tier 1 修饰 | 生效 | 置灰「觉醒后解锁」 |
| 未契约、已觉醒 | +8%（生命/攻击/防御） | 技能升级 + 末位技能质变 | 可签订（签后立即生效） | —（无分支可叠加） |
| 已觉醒 + 已签契约 | +8% | 技能升级 + 末位技能质变 + tier 1 + tier 2 | 生效 | **生效（觉醒形态）** |

---

## 6. 测试与回归

- `tests/contract.test.ts`（28 项）：数据合法性；生效链路（未契约返回原引用、每个分支 / 觉醒确实改变技能或反击概率、不改冷却 / 段数 / 既有回合数 / 既有 chance 只增不减、追加效果只排末尾、desc 无 `%%`）；描述同步（Lv.1 体现分支、与 `buildAllyUnits` 一致）；反击分支（`longji` 0 → 0.12 → 觉醒 0.22）与觉醒属性 +8%（速度不变）；敌方不读契约；`describeMod` 文案；经济（首签 / same / 切换 5 折 / 各类失败原因 / 重置退 1800 不退石 / 费用表）；觉醒（条件逐项 / 失败原因 / 扣 30000 + 60 + 6 / 再次觉醒 `awakened` / 重置契约不撤销觉醒）；旧档兼容（`mergePersisted` 补 `contractStones 0`、`stoneRuns 0`、无 `contract / awakened`）；契约石掉落（概率随章节、400 次采样、BOSS 首通 +1、资源本不产、契约本 1~2 且无符文灵兽、扫荡解锁 / 扣 8 体力 / 每日 3 次 / 计数隔离 / 跨日重置、初始 2 枚正好签一次）；数值闸门（见 §4）。
- `scripts/e2e.mjs` 新增 2 步（共 32 步）：①「星契契约 × 觉醒：签订 / 切换 / 重置 + 技能描述同步 + 觉醒光环演出」（含截图 `12c-awaken.png`）；②「P1 契约本：每日 3 次、每次 8 体力、产出契约石」（含截图 `16n-stone-stage.png`）。
- 体积：全部 JS 195.4/280 KB（余 84.6 KB）、首屏 JS 126.1/200 KB（余 73.9 KB）、ModalHost 27.3/60 KB；9 项预算 PASS（2026-12-28 负责人决定再次放宽首屏容量，见 `docs/HANDOVER.md` 红线 53）。

---

## 7. 后续（未做 / 待集中投入）

1. **觉醒专属立绘**：等契约 / 觉醒其余部分完成后集中投入美术资源（`scripts/build_sprites.py` / HD 管线），届时把 `awaken-aura` 光环演出与专属立绘衔接；本轮仅光环 + 觉醒成功弹窗。
2. 契约 / 觉醒的平衡复盘：满级觉醒队 6-4 已到 95% 上限，若后续再加强契约或觉醒需同步重跑 `tests/contract.test.ts` 闸门。
3. 契约 / 觉醒的图鉴 / 生涯统计展示（当前未新增持久化字段）。
4. 星塔扫荡（专项会议）、后端 P1（自动同步 / 账号绑定码）等见 `docs/ROADMAP_REVIEW.md` 与 `docs/HANDOVER.md` §1.15 / §1.16。
