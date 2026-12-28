import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/game/rng';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import type { EnemySpec, Monster, Role, Rune, RuneSetId } from '../src/game/types';
import { getSpecies } from '../src/data/species';
import { CHAPTERS, DUNGEON_MAP, STAGE_MAP } from '../src/data/stages';
import { buildAllyUnits, buildEnemyWaves } from '../src/game/battle/units';
import { simulateBattle } from '../src/game/battle/simulate';

/**
 * W2-1 断言闸门（数值平衡回归）
 *
 * 规则：n = 100 场、固定种子（seed = 1000 + i * 7919），结果完全可复现。
 * 阈值来源：docs/ROADMAP_REVIEW.md D2 裁定表（W2 D1 落地，W2 D2 两处微调后校准冻结）：
 *  - 新手队 1-4：胜率 ≥ 95%、平均回合 ≤ 22（W2 已把 1-4 压到 20.2 回合）、平均存活 ≥ 2.5
 *  - 进阶队 2-4：胜率 ∈ [70%, 95%]（2026-12-25 试玩修复后重校准）；2-1~2-3 平均回合 ≤ 25
 *  - 第三章：入门队（4★ Lv.14~15 + 3★ 符文 +6）可突破 3-1~3-3、3-4 仍需提升；
 *    同等养成队（4★ Lv.18/16 + 4★ 符文 +6）普通关平均回合 ≤ 30、BOSS 关 ≤ 45
 *  - 中后期队 秘境 13 层 ∈ [40%, 65%]；14 层 ≥ 13 层；15 层 ≤ 10%
 *  - 毕业队 15 层 ≥ 85%（实测 92%）
 *
 * 校准记录（W2-2）：
 *  - 2-4 BOSS 赤焰狐 4★ Lv.17 → 4★ Lv.14（原 12%，4★15 仅 29%，4★14 实测 53%）
 *  - 秘境 13 层 BOSS 残影夜枭 6★ Lv.29 → 5★ Lv.29，随从玄甲鲸卫 5★ Lv.28 → 5★ Lv.26（原 28%，实测 51%）
 *  - 1-4 第一波 3×3★ → 2×2★，第二波 BOSS 3★10 → 3★8 + 单随从 2★6（原 32.7 回合 → 20.2 回合）
 *
 * 关于「相邻层降幅 ≤ 30pp」：12 层是中后期队的满胜过渡层（100%），而 13 层目标上限为 65%，
 * 两者在数学上无法同时满足 ≤30pp；因此降幅约束作用于 13→14 可挑战区间（14 ≥ 13 即无降幅），
 * 12→13 只断言单调（12 层胜率 ≥ 13 层）。若未来调整 12/13/14 层数值，需重新校准本文件。
 *
 * 2026-12-25 试玩修复重校准（P0-1 / P0-2 / P0-7）：
 *  - 敌方治疗衰减（每次 ×0.55，最低 15%，另 ×0.7）与敌方护盾 ×0.6：长战斗从 80~100 回合压回 25~45 回合
 *  - 2-1~2-4 敌方等级下调（2-4 BOSS 4★12→4★11）；3-1~3-4 改为 2+2 / 3+2 波次并下调至 4★10~14 / 5★13~15
 *  - 秘境 13 层（青鸾 5★29、玄甲 5★28）与 14/15 层（15 层 BOSS hpScale 1.6、魔童 hpScale 1.2）同步重校准
 */
const TRIALS = 100;

const ROLE_SETS: Record<Role, RuneSetId[]> = {
  attack: ['fatal', 'fatal', 'fatal', 'fatal', 'blade', 'blade'],
  defense: ['guard', 'guard', 'guard', 'guard', 'endure', 'endure'],
  support: ['swift', 'swift', 'swift', 'swift', 'guard', 'guard'],
  speed: ['swift', 'swift', 'swift', 'swift', 'blade', 'blade'],
};

let runeSeq = 0;

function makeRunesFor(role: Role, grade: number, level: number, seed: number): Rune[] {
  const rng = mulberry32(seed);
  const sets = ROLE_SETS[role];
  const runes: Rune[] = [];
  for (let slot = 1; slot <= 6; slot++) {
    let r = generateRune(sets[slot - 1], slot, grade, rng, `bal_${seed}_${runeSeq++}`);
    for (let i = 0; i < level; i++) {
      const res = upgradeRuneOnce(r, rng);
      if (res) r = res.rune;
    }
    runes.push(r);
  }
  return runes;
}

function mkMonster(
  id: string,
  speciesId: string,
  star: number,
  level: number,
  runes: Rune[] = []
): Monster {
  const m: Monster = { id, speciesId, star, level, exp: 0, runes: {}, locked: false, createdAt: 0 };
  for (const r of runes) {
    r.equippedBy = id;
    m.runes[r.slot] = r.id;
  }
  return m;
}

interface TeamSpec {
  id: string;
  speciesId: string;
  star: number;
  level: number;
  grade?: number;
  runeLevel?: number;
}

interface Team {
  monsters: Monster[];
  runes: Rune[];
}

function makeTeam(specs: TeamSpec[], seed = 1): Team {
  const monsters: Monster[] = [];
  const runes: Rune[] = [];
  let i = 0;
  for (const sp of specs) {
    const species = getSpecies(sp.speciesId);
    const rs = sp.grade ? makeRunesFor(species.role, sp.grade, sp.runeLevel ?? 0, seed + i * 17) : [];
    monsters.push(mkMonster(sp.id, sp.speciesId, sp.star, sp.level, rs));
    runes.push(...rs);
    i++;
  }
  return { monsters, runes };
}

/** 给全队等级 +d（用于「可突破性」断言：多练 2~4 级后应能过关） */
function withLevels(team: Team, d: number): Team {
  return { monsters: team.monsters.map((m) => ({ ...m, level: m.level + d })), runes: team.runes };
}

interface RateResult {
  winRate: number;
  avgTurns: number;
  avgSurvivors: number;
  timeouts: number;
}

function run(team: Team, waves: EnemySpec[][], trials = TRIALS): RateResult {
  let wins = 0;
  let turns = 0;
  let surv = 0;
  let timeouts = 0;
  for (let i = 0; i < trials; i++) {
    const allies = buildAllyUnits(team.monsters, team.runes);
    const res = simulateBattle({ allies, waves: buildEnemyWaves(waves), seed: 1000 + i * 7919 });
    if (res.victory) wins++;
    if (res.timedOut) timeouts++;
    turns += res.turns;
    surv += res.survivors;
  }
  return { winRate: wins / trials, avgTurns: turns / trials, avgSurvivors: surv / trials, timeouts };
}

function fmt(r: RateResult): string {
  const pct = `${Math.round(r.winRate * 100)}%`;
  return `胜率 ${pct}、平均回合 ${r.avgTurns.toFixed(1)}、平均存活 ${r.avgSurvivors.toFixed(2)}${r.timeouts ? `、超时 ${r.timeouts}` : ''}`;
}

function log(label: string, r: RateResult) {
  console.log(`${label}: ${fmt(r)}`);
}

const STARTER = makeTeam([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 10, grade: 3, runeLevel: 3 },
  { id: 'heal', speciesId: 'lushui', star: 3, level: 8 },
  { id: 'f1', speciesId: 'huomiao', star: 2, level: 5 },
  { id: 'f2', speciesId: 'shuidi', star: 2, level: 5 },
]);
// P0-7：与 createInitialState 一致——两只 2★ 伙伴各穿 6 件致命 4★+2 符文
for (const id of ['f1', 'f2']) {
  const m = STARTER.monsters.find((x) => x.id === id)!;
  for (let slot = 1; slot <= 6; slot++) {
    const rng = mulberry32(20261216 + (id === 'f1' ? 0 : 100) + slot);
    let r = generateRune('blade', slot, 4, rng, `bal_${id}_${slot}`);
    for (let k = 0; k < 2; k++) {
      const res = upgradeRuneOnce(r, rng);
      if (res) r = res.rune;
    }
    r.equippedBy = id;
    m.runes[slot] = r.id;
    STARTER.runes.push(r);
  }
}

const ADVANCED = makeTeam([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 14, grade: 3, runeLevel: 6 },
  { id: 'heal', speciesId: 'huiguang', star: 4, level: 12, grade: 3, runeLevel: 3 },
  { id: 'tank', speciesId: 'guangtuan', star: 3, level: 12, grade: 3, runeLevel: 3 },
  { id: 'dps', speciesId: 'shuangjing', star: 4, level: 12, grade: 3, runeLevel: 3 },
]);

/** 第三章入门队：不抽卡的 4★ 队（4★ Lv.14~15 + 3★ 符文 +6） */
const CH3_ENTRY = makeTeam([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 15, grade: 3, runeLevel: 6 },
  { id: 'heal', speciesId: 'lushui', star: 4, level: 14, grade: 3, runeLevel: 6 },
  { id: 'tank', speciesId: 'guangtuan', star: 4, level: 14, grade: 3, runeLevel: 6 },
  { id: 'dps', speciesId: 'shuangjing', star: 4, level: 14, grade: 3, runeLevel: 6 },
]);

/** 第三章同等养成队：4★ Lv.18/16 + 4★ 符文 +6 */
const CH3 = makeTeam([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 18, grade: 4, runeLevel: 6 },
  { id: 'heal', speciesId: 'huiguang', star: 4, level: 16, grade: 4, runeLevel: 6 },
  { id: 'tank', speciesId: 'guangtuan', star: 4, level: 16, grade: 4, runeLevel: 6 },
  { id: 'dps', speciesId: 'shuangjing', star: 4, level: 16, grade: 4, runeLevel: 6 },
]);

const MIDGAME = makeTeam([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 5, level: 24, grade: 4, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 5, level: 22, grade: 4, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 22, grade: 4, runeLevel: 9 },
  { id: 'yingren', speciesId: 'yingren', star: 5, level: 22, grade: 4, runeLevel: 9 },
]);

const GRADUATE = makeTeam([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28, grade: 5, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 6, level: 26, grade: 5, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25, grade: 5, runeLevel: 9 },
  { id: 'moyao', speciesId: 'moyao', star: 6, level: 26, grade: 5, runeLevel: 9 },
]);

describe('数值平衡阈值断言（n=100，固定种子）', () => {
  it('新手队：1-1~1-4 胜率 ≥95%，1-4 平均回合 ≤22、平均存活 ≥2.5', () => {
    const ch1 = CHAPTERS[0].stages;
    for (const st of ch1) {
      const r = run(STARTER, st.waves);
      log(`新手队 vs ${st.id} ${st.name}`, r);
      expect(r.winRate, `新手队 ${st.id} 胜率 ${fmt(r)} 应 ≥95%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.95);
    }
    const r14 = run(STARTER, STAGE_MAP['1-4'].waves);
    expect(r14.avgTurns, `新手队 1-4 平均回合 ${r14.avgTurns.toFixed(1)} 应 ≤22（n=${TRIALS}）`).toBeLessThanOrEqual(22);
    expect(r14.avgSurvivors, `新手队 1-4 平均存活 ${r14.avgSurvivors.toFixed(2)} 应 ≥2.5（n=${TRIALS}）`).toBeGreaterThanOrEqual(2.5);
  });

  it('进阶队：2-1~2-3 平均回合 ≤ 25，2-4 胜率 ∈ [70%, 95%] 且 +2 级 / +4 级可突破（≥90%）', () => {
    for (const id of ['2-1', '2-2', '2-3']) {
      const r = run(ADVANCED, STAGE_MAP[id].waves);
      log(`进阶队 vs ${id}`, r);
      expect(r.winRate, `进阶队 ${id} 胜率 ${fmt(r)} 应 ≥95%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.95);
      expect(r.avgTurns, `进阶队 ${id} 平均回合 ${r.avgTurns.toFixed(1)} 应 ≤25（普通关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(25);
    }
    const r24 = run(ADVANCED, STAGE_MAP['2-4'].waves);
    log('进阶队 vs 2-4', r24);
    expect(r24.winRate, `进阶队 2-4 胜率 ${fmt(r24)} 应 ≥70%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.7);
    expect(r24.winRate, `进阶队 2-4 胜率 ${fmt(r24)} 应 ≤95%（n=${TRIALS}）`).toBeLessThanOrEqual(0.95);
    expect(r24.avgTurns, `进阶队 2-4 平均回合 ${r24.avgTurns.toFixed(1)} 应 ≤40（BOSS 关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(40);

    for (const d of [2, 4]) {
      const r = run(withLevels(ADVANCED, d), STAGE_MAP['2-4'].waves);
      log(`进阶队 +${d} 级 vs 2-4`, r);
      expect(r.winRate, `进阶队 +${d} 级 2-4 胜率 ${fmt(r)} 应 ≥90%（可突破性，n=${TRIALS}）`).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('第三章：入门队可突破 3-1~3-3、3-4 仍需提升；同等养成队普通关 ≤30 回合、BOSS 关 ≤45 回合', () => {
    const e31 = run(CH3_ENTRY, STAGE_MAP['3-1'].waves);
    const e32 = run(CH3_ENTRY, STAGE_MAP['3-2'].waves);
    const e33 = run(CH3_ENTRY, STAGE_MAP['3-3'].waves);
    const e34 = run(CH3_ENTRY, STAGE_MAP['3-4'].waves);
    log('第三章入门队 vs 3-1', e31);
    log('第三章入门队 vs 3-2', e32);
    log('第三章入门队 vs 3-3', e33);
    log('第三章入门队 vs 3-4', e34);
    expect(e31.avgTurns, `入门队 3-1 平均回合 ${e31.avgTurns.toFixed(1)} 应 ≤25（普通关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(25);
    expect(e32.avgTurns, `入门队 3-2 平均回合 ${e32.avgTurns.toFixed(1)} 应 ≤25（普通关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(25);
    expect(e33.avgTurns, `入门队 3-3 平均回合 ${e33.avgTurns.toFixed(1)} 应 ≤25（普通关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(25);
    expect(e31.winRate, `入门队 3-1 胜率 ${fmt(e31)} 应 ≥90%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.9);
    expect(e32.winRate, `入门队 3-2 胜率 ${fmt(e32)} 应 ≥80%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.8);
    expect(e33.winRate, `入门队 3-3 胜率 ${fmt(e33)} 应 ≥60%（不抽卡可突破，n=${TRIALS}）`).toBeGreaterThanOrEqual(0.6);
    expect(e34.winRate, `入门队 3-4 胜率 ${fmt(e34)} 应 ≤50%（BOSS 关仍需提升，n=${TRIALS}）`).toBeLessThanOrEqual(0.5);

    const n31 = run(CH3, STAGE_MAP['3-1'].waves);
    const n32 = run(CH3, STAGE_MAP['3-2'].waves);
    const n33 = run(CH3, STAGE_MAP['3-3'].waves);
    const n34 = run(CH3, STAGE_MAP['3-4'].waves);
    log('同等养成队 vs 3-1', n31);
    log('同等养成队 vs 3-2', n32);
    log('同等养成队 vs 3-3', n33);
    log('同等养成队 vs 3-4', n34);
    for (const [id, r] of [['3-1', n31], ['3-2', n32], ['3-3', n33]] as const) {
      expect(r.winRate, `同等养成队 ${id} 胜率 ${fmt(r)} 应 ≥90%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.9);
      expect(r.avgTurns, `同等养成队 ${id} 平均回合 ${r.avgTurns.toFixed(1)} 应 ≤25（普通关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(25);
    }
    expect(n34.winRate, `同等养成队 3-4 胜率 ${fmt(n34)} 应 ≥60%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.6);
    expect(n34.avgTurns, `同等养成队 3-4 平均回合 ${n34.avgTurns.toFixed(1)} 应 ≤40（BOSS 关回合上限，n=${TRIALS}）`).toBeLessThanOrEqual(40);
  });

  it('中后期队：秘境 13 层 ∈ [40%, 65%]，14 层 ≥ 13 层，15 层 ≤ 10%，12→13 单调', () => {
    const r12 = run(MIDGAME, DUNGEON_MAP[12].waves);
    const r13 = run(MIDGAME, DUNGEON_MAP[13].waves);
    const r14 = run(MIDGAME, DUNGEON_MAP[14].waves);
    const r15 = run(MIDGAME, DUNGEON_MAP[15].waves);
    log('中后期队 vs 秘境12层', r12);
    log('中后期队 vs 秘境13层', r13);
    log('中后期队 vs 秘境14层', r14);
    log('中后期队 vs 秘境15层', r15);

    expect(r13.winRate, `中后期队 13 层胜率 ${fmt(r13)} 应 ≥40%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.4);
    expect(r13.winRate, `中后期队 13 层胜率 ${fmt(r13)} 应 ≤65%（n=${TRIALS}）`).toBeLessThanOrEqual(0.65);
    expect(r14.winRate, `14 层胜率 ${fmt(r14)} 应 ≥ 13 层胜率 ${fmt(r13)}（单调性，n=${TRIALS}）`).toBeGreaterThanOrEqual(r13.winRate);
    expect(r13.winRate - r14.winRate, `13→14 相邻层降幅 ${((r13.winRate - r14.winRate) * 100).toFixed(0)}pp 应 ≤30pp（n=${TRIALS}）`).toBeLessThanOrEqual(0.3);
    expect(r12.winRate, `12 层胜率 ${fmt(r12)} 应 ≥ 13 层胜率 ${fmt(r13)}（n=${TRIALS}）`).toBeGreaterThanOrEqual(r13.winRate);
    expect(r15.winRate, `中后期队 15 层胜率 ${fmt(r15)} 应 ≤10%（毕业闸门，n=${TRIALS}）`).toBeLessThanOrEqual(0.1);
  });

  it('毕业队：15 层胜率 ≥85%，14 层 ≥ 15 层', () => {
    const r15 = run(GRADUATE, DUNGEON_MAP[15].waves);
    const r14 = run(GRADUATE, DUNGEON_MAP[14].waves);
    log('毕业队 vs 秘境15层', r15);
    log('毕业队 vs 秘境14层', r14);
    expect(r15.winRate, `毕业队 15 层胜率 ${fmt(r15)} 应 ≥85%（n=${TRIALS}）`).toBeGreaterThanOrEqual(0.85);
    expect(r14.winRate, `毕业队 14 层胜率 ${fmt(r14)} 应 ≥ 15 层胜率 ${fmt(r15)}（n=${TRIALS}）`).toBeGreaterThanOrEqual(r15.winRate);
  });
});
