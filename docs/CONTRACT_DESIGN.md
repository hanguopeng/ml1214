# 星契契约 × 觉醒 联动设计文档（评审稿）

> 状态：**设计评审稿（2026-12-28）**，尚未实装。负责人已确认方向：「星契契约」分支想法可行，但需要和觉醒做好适配；觉醒系统本身先出设计文档再定。
> 范围：本文同时定义 ① 星契契约（每只灵兽 3 选 1 的养成分支）与 ② 觉醒（6★ 之后的长期出口）以及两者的联动边界。评审通过后再拆实现任务。

---

## 1. 目标与原则

1. **放大现有内容复用率**：不新增灵兽 / 关卡 / 美术，用 29 只灵兽 × 3 分支 = 87 种构筑提升重玩与养成深度。
2. **契约不改战斗引擎结构**：复用 `SkillEffect` 与技能升级的「只放大参数」思路，分支只是在 `buildAllyUnits` 时对我方技能做一层定向修饰（modifier），敌方恒为原始模板。
3. **觉醒是契约的上层，不是替代**：契约 tier 1 在养成中段（4★）开放，觉醒在 6★ 之后开放并解锁契约 tier 2（质变），两者数据字段独立、可分别开关。
4. **数值可控、可回归**：每个分支的等效增益设上限，并用 `balance` / `acceptance` 同类闸门约束「选分支后的胜率上限」，不允许出现「选对分支 = 必胜 6-4」。
5. **旧档零迁移成本**：`Monster.contract?`、`Monster.awakened?` 均为可选字段，缺省视为未契约 / 未觉醒，不升存档版本（若同期有其他结构改动再一并升 v3）。

---

## 2. 现状锚点（实现前必须知道）

| 现状 | 位置 | 对契约 / 觉醒的影响 |
| --- | --- | --- |
| 没有觉醒系统；P0-6 当时选方案 B（不做觉醒，5★→6★ 素材 5→3 + 里程碑演出 + 高星光环） | `docs/HANDOVER.md` §1.12 | 觉醒若立项，是新增系统；契约数据要预留 `tier 2` 但**默认不开放** |
| 技能升级：`Monster.skillLv?`，上限 `clamp(star-1,1,5)`，每级 +8%，只放大 `damage.mult` / `heal`·`shield` 系数 / `status.chance`，敌方 Lv.1 | `src/game/skills.ts` | 契约修饰层应放在 `skillLv` 缩放**之后**，且同样不改冷却 / 回合数 / 段数 |
| 我方单位构建：`buildAllyUnits` 按 `skillLv` 缩放技能；敌方 `buildEnemyWaves` 恒 Lv.1 | `src/game/battle/units.ts` | 契约 / 觉醒只在 `buildAllyUnits` 生效 |
| 技能描述按模板生成：`skillDescAt(skill, level)` / `describeEffects` | `src/game/skills.ts` | 契约后的描述需要一层 `describeContract`，Lv.1 原味文案也要能体现分支改动 |
| 星级上限：`LEVEL_CAP`，6★ Lv.30；`STAR_UP_COST = {2:2,3:3,4:4,5:3}` | `src/game/constants.ts` | 觉醒门槛挂在 6★ Lv.30 之后 |
| 数值闸门：`tests/balance.test.ts`（n=100）、`tests/acceptance.test.ts`（n=40）、`tests/content.test.ts`（10 种子冒烟） | `tests/` | 契约 / 觉醒必须新增同类闸门，并在开启前后各跑一遍 |
| 存档版本 `CURRENT_SAVE_VERSION = 2`，可选字段用 `mergePersisted` 兜底 | `src/game/store.ts`、`src/game/save/` | 新增字段照 `powerSave` / `skillLv` 的可选字段模式处理 |

---

## 3. 星契契约（Contract）

### 3.1 数据模型

```ts
/** 契约分支定义（数据驱动，按物种登记；首屏不进，放懒加载数据文件 data/contracts.ts） */
export interface ContractBranchDef {
  id: string;            // 形如 'chiyan_burn'，全局唯一
  speciesId: string;
  tier: 1 | 2;           // tier 1：契约本体；tier 2：觉醒后解锁的质变
  name: string;          // 如「灼心」
  tag: 'burn' | 'crit' | 'lifesteal' | 'shield' | 'counter' | 'guard' | 'heal' | 'haste' | 'cleanse' | ...
  desc: string;          // 玩家可读的一句话定位
  requires: { star: number; level?: number; awakened?: boolean }; // tier1: { star: 4 }；tier2: { star: 6, awakened: true }
  cost: { gold: number; dust: number };   // 首次签订 / 重置费用（见 3.4）
  /** 对技能的定向修饰：按技能下标或技能 id 修改已有效果字段 / 追加一条次级效果（不允许新增段数、改冷却） */
  mods: ContractMod[];
}

export type ContractMod =
  | { kind: 'scale'; skillId: string; effect: 'damage.mult' | 'heal' | 'shield' | 'status.chance'; pct: number } // 例：+15%
  | { kind: 'addEffect'; skillId: string; effect: SkillEffect; chance?: number } // 例：为 1 技能追加灼烧 1 回合
  | { kind: 'replace'; skillId: string; effectIndex: number; effect: SkillEffect } // 少用，需评审
  | { kind: 'flag'; skillId: string; flag: 'ignoreDef' | 'lifesteal' | 'bonusMissingHp'; value: number };
```

存档字段：

```ts
export interface Monster {
  // ...现有字段
  /** 已签订的契约分支 id（可选；缺省未签订；切换 / 重置后替换） */
  contract?: string;
  /** 是否已觉醒（可选；缺省 false；觉醒系统立项后才写入） */
  awakened?: boolean;
}
```

- 只存分支 id，不存具体效果：所有效果由 `data/contracts.ts` 推导，改数值不用迁移存档。
- 未契约的灵兽行为与现在完全一致（`contract` 缺省时 `applyContract` 直接返回原技能）。
- 重置契约：清空 `contract`，按 `cost.reset` 扣费（见 3.4）。

### 3.2 分支设计模板（按定位，每只 3 个方向）

| 定位 | 方向 A | 方向 B | 方向 C |
| --- | --- | --- | --- |
| 攻击（attack） | 灼烧 / 持续伤害（burn） | 暴击 / 斩杀（crit） | 吸血 / 续航（lifesteal） |
| 防御（defense） | 护盾强化（shield） | 反击 / 反伤（counter） | 减伤 / 守护（guard） |
| 辅助（support） | 治疗强化（heal） | 加速 / 拉条（haste） | 净化 / 驱散强化（cleanse） |
| 速度（speed） | 先手 / 暴发（crit） | 连击 / 多段（multi，需评审段数上限） | 行动条压制（reduceAtb） |

示例（评审用，最终以 `data/contracts.ts` 为准）：

- **赤焰狐**（4★ 攻击）：`灼心`（1 技能 60%→80% 灼烧概率，灼烧 2→3 回合）/ `烈爪`（1 技能伤害 +15%，对灼烧目标再 +10%）/ `饮焰`（3 技能吸血 20%→30%，击杀后行动条 +15%）
- **沧溟龙姬**（5★ 防御）：`玄甲`（2 技能护盾系数 +12%）/ `龙威`（受击时 25% 概率反击 60% 伤害，每回合 1 次）/ `镇海`（3 技能冰冻概率 60%→70%，减速 2→3 回合）
- **露水灵鲤**（3★ 辅助）：`甘霖`（治疗系数 +12%）/ `涌泉`（2 技能拉条 +10%）/ `清流`（净化时额外驱散 1 个减益）

### 3.3 生效链路

```
buildAllyUnits(monster, ...)
  ├─ baseSkills = scaleSkill(species.skills, skillLvOf(monster))     // 现有：技能升级
  ├─ contract   = monster.contract ? CONTRACT_MAP[monster.contract] : undefined
  ├─ tier       = contract && (contract.tier === 1 || monster.awakened) ? contract : undefined
  └─ skills     = tier ? applyContract(baseSkills, tier) : baseSkills // 新增：契约修饰层
```

- 描述：`skillDescAt(skill, level, contract?)` 在生成描述后追加分支说明行（如「契约·灼心：灼烧概率提升至 80%」），Lv.1 原味文案也追加该行。
- 战斗内：技能按钮沿用现有说明面板，自动显示契约后的描述；不新增战斗 UI。
- 敌方：`buildEnemyWaves` 不读 `contract` / `awakened`（即使未来敌方数据带字段也忽略）。

### 3.4 获取与重置（经济）

- 首次签订：消耗金币 + 符文粉尘（不引入新货币；若后续要「契约石」再议），例如 4★ 首次 `gold 6000 + dust 30`、5★ `gold 12000 + dust 60`、6★ `gold 20000 + dust 100`；**同一灵兽第 2 次起切换分支打折 50%**（鼓励尝试，不惩罚）。
- 重置：回到未契约，退还 30% 金币（粉尘不退），有确认弹窗。
- 与「确定性成长」原则一致：材料全部来自扫荡 / 星塔 / 秘境，不依赖抽卡。

### 3.5 UI

- `MonsterDetailModal` 新增「星契契约」区块（`data-testid="contract-panel"`）：3 张分支卡（已选高亮 / 可签订显示费用 / 未解锁显示条件）；tier 2 卡片在未觉醒时置灰并标注「觉醒后解锁」。
- 契约成功后 toast + 详情技能描述即时刷新；切换 / 重置走确认弹窗。
- 引导不强制加入 7 步链（避免拉长新手期），4★ 首次打开详情时给一次高亮提示即可。

### 3.6 数值边界（硬约束）

1. 单个分支的等效输出 / 生存增益 **≤ 15%**（用 6-4 / 15 层 / 3-4 的胜率与回合对比测量）。
2. 不改冷却、回合数、段数（与技能升级同一红线）；`flag` 类只允许 `ignoreDef ≤ 15%`、`lifesteal ≤ 15%`、`bonusMissingHp ≤ 15%`。
3. 新增 `tests/contract.test.ts`：
   - 数据合法性：29 只灵兽各 3 个 tier 1 分支（+ tier 2 占位），`skillId` 必须存在、`effect` 字段合法；
   - 不变量：未契约 / tier 2 未觉醒时 `applyContract` 返回原技能；契约后冷却与回合数不变；
   - 闸门（n=40）：任选 1 个分支的最强组合在 6-4 胜率 ≤ 70%（当前基线 45%）、15 层 ≤ 100%、3-4（同等队）≤ 100% 且 ≥ 基线；
   - 经济：签订 / 切换 / 重置的扣费与退还。
4. `acceptance` / `balance` 基线不受影响（它们用无契约单位构建队伍）。

---

## 4. 觉醒（Awakening，待拍板）

> 结论先行：**建议立项，但排在契约 tier 1 之后**。它是 6★ 之后唯一自然的长期出口；当前 6★ 之后只有等级与技能升级，容易在通关后失去目标。

### 4.1 定位

- 触发条件：6★ + Lv.30（满级）+ 觉醒材料；每只灵兽一次觉醒，不可逆（或高价重置）。
- 觉醒不是再加 40% 属性：属性只给 **+8%~10% 总属性**，核心是 **质变**：
  1. **解锁契约 tier 2**（最强的一层联动）：已签订分支的灵兽获得该分支的「觉醒形态」（如灼烧流 → 灼烧可叠 2 层 / 引爆；护盾流 → 护盾破碎时反伤；治疗流 → 溢出治疗转化为护盾）。
  2. **技能质变**：3 技能追加一条新效果（复用 `SkillEffect`，不改段数 / 冷却），描述由模板重新生成。
  3. **形象变化**：高星专属立绘（P1-14）或至少光环 / 配色变体 + 觉醒演出（复用现有特效系统）。
- 觉醒前必须先签订契约（tier 1），否则只获得属性与技能质变，不获得 tier 2。

### 4.2 数据与流程

```ts
interface AwakenDef {
  speciesId: string;
  requires: { star: 6; level: 30; contract: true };
  cost: { gold: number; dust: number; material?: string }; // 材料来源：星塔 25F+ / 周常三档 / 秘境 15 层
  statPct: number;            // 总属性 +8%~10%
  /** 3 技能追加效果（未签契约也会生效） */
  extraEffect: SkillEffect;
  /** 契约 tier 2 的分支定义在 contracts.ts 中按 branch id 登记 */
  desc: string;
}
```

- 存档：`Monster.awakened?: boolean`（缺省 false）。
- 流程：详情页「觉醒」按钮 → 条件检查 → 确认弹窗（材料、属性、质变预览）→ 成功态演出（复用 `starup-success` 模式）→ 写入 `awakened: true`。
- 入口前置：觉醒系统上线前，契约 tier 2 卡片显示「觉醒后解锁」占位（本轮契约实现时就按此做，见 §3.5）。

### 4.3 经济与门槛（提案）

- 材料：金币 + 符文粉尘 + 1 个「星魂」（新道具，或直接用星塔 25F+ / 周常四档的既有奖励折算），**不引入抽卡依赖**。
- 首只觉醒目标：不付费、正常刷取 1~2 周可达（对应试玩报告「6★ 或觉醒在不付费合理刷取内可达首只」）。
- 数值闸门：毕业队觉醒 1 只 / 觉醒 4 只 后 6-4 胜率 ≤ 85%、15 层 ≤ 100%、周常得分提升 ≤ 30%。

### 4.4 美术与工作量

- 最小可行：觉醒不加新立绘，用「金色光环 + 粒子 + 名称后缀」演出（复用现有 CSS / `BattleFx`）。
- 完整版：高星 / 觉醒专属立绘（与 P1-14 合并做），需美术资源与 `scripts/build_sprites.py` 更新。

---

## 5. 契约 × 觉醒 联动矩阵

| 状态 | 属性 | 技能 | 契约 tier 1 | 契约 tier 2 |
| --- | --- | --- | --- | --- |
| 未契约、未觉醒 | 基础 | Lv.1~5 技能升级 | — | — |
| 已签契约、未觉醒 | 基础 | 技能升级 + tier 1 修饰 | 生效 | 置灰「觉醒后解锁」 |
| 未契约、已觉醒 | +8~10% | 技能升级 + 3 技能质变 | 可签订（签后立即生效） | — |
| 已觉醒 + 已签契约 | +8~10% | 技能升级 + 3 技能质变 + tier 1 | 生效 | **生效（觉醒形态）** |

---

## 6. 实现拆分（评审通过后）

| 阶段 | 内容 | 规模 | 依赖 |
| --- | --- | --- | --- |
| C1 契约 tier 1 | `data/contracts.ts`（29×3）、`src/game/contracts.ts`（`applyContract` / `describeContract`）、`Monster.contract?`、store `signContract / resetContract`、详情页契约面板、`tests/contract.test.ts`、e2e | 中 | 无 |
| C2 契约 tier 2 占位 | 每只 1 个 tier 2 分支定义 + 置灰 UI（觉醒未实装时不生效） | 小 | C1 |
| A1 觉醒系统 | `data/awaken.ts`、`Monster.awakened?`、store `awaken`、详情页觉醒入口 + 成功态、`tests/awaken.test.ts` | 中 | C1（需要契约字段） |
| A2 觉醒美术 | 光环 / 粒子 / 名称后缀；可选专属立绘（并入 P1-14） | 小~中 | A1 |
| V1 数值校准 | 契约 / 觉醒后的 balance / acceptance 闸门与阈值 | 中 | C1、A1 |

## 7. 待拍板问题

1. 觉醒是否立项？若立项，排期在契约 tier 1 之后还是同步做？（本轮先出本文档，不实装）
2. 契约费用用「金币 + 粉尘」还是引入新道具「契约石」？
3. 分支数量：每只固定 3 个，还是高星（5★/6★）给 4 个？
4. 觉醒是否可逆（重置退材料）？
5. 觉醒演出与立绘的投入档位：只做光环演出，还是并入 P1-14 做专属立绘？
