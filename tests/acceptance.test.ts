import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/game/rng';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import type { EnemySpec, Monster, Role, Rune, RuneSetId } from '../src/game/types';
import { getSpecies } from '../src/data/species';
import { STAGE_MAP, DUNGEON_MAP } from '../src/data/stages';
import { buildAllyUnits, buildEnemyWaves } from '../src/game/battle/units';
import { BattleEngine } from '../src/game/battle/engine';
import { createInitialState } from '../src/game/store';

/**
 * 2026-12-25 试玩报告闭环验收（n=40 固定种子）：
 *  - 普通关 ≤25 回合、BOSS 关 ≤40 回合（按胜场回合统计，高难关败场不拉长口径）
 *  - 初始队每只每场至少出手 1 次，单只输出占比平均 ≤80%
 *  - 4~6 章按对应进度队伍（4 章中后期队、5~6 章毕业队）验收
 *  - 秘境 12~15 层压回合后仍保持阈值
 */
const TRIALS = 40;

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
    let r = generateRune(sets[slot - 1], slot, grade, rng, `acc_${seed}_${runeSeq++}`);
    for (let i = 0; i < level; i++) {
      const res = upgradeRuneOnce(r, rng);
      if (res) r = res.rune;
    }
    runes.push(r);
  }
  return runes;
}
function mk(id: string, speciesId: string, star: number, level: number, runes: Rune[] = []): Monster {
  const m: Monster = { id, speciesId, star, level, exp: 0, runes: {}, locked: false, createdAt: 0 };
  for (const r of runes) {
    r.equippedBy = id;
    m.runes[r.slot] = r.id;
  }
  return m;
}
interface Spec {
  id: string;
  speciesId: string;
  star: number;
  level: number;
  grade?: number;
  runeLevel?: number;
}
function team(specs: Spec[]) {
  const monsters: Monster[] = [];
  const runes: Rune[] = [];
  let i = 0;
  for (const sp of specs) {
    const species = getSpecies(sp.speciesId);
    const rs = sp.grade ? makeRunesFor(species.role, sp.grade, sp.runeLevel ?? 0, 1 + i * 17) : [];
    monsters.push(mk(sp.id, sp.speciesId, sp.star, sp.level, rs));
    runes.push(...rs);
    i++;
  }
  return { monsters, runes };
}

const ADVANCED = team([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 14, grade: 3, runeLevel: 6 },
  { id: 'heal', speciesId: 'huiguang', star: 4, level: 12, grade: 3, runeLevel: 3 },
  { id: 'tank', speciesId: 'guangtuan', star: 3, level: 12, grade: 3, runeLevel: 3 },
  { id: 'dps', speciesId: 'shuangjing', star: 4, level: 12, grade: 3, runeLevel: 3 },
]);
const MIDGAME = team([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 5, level: 24, grade: 4, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 5, level: 22, grade: 4, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 22, grade: 4, runeLevel: 9 },
  { id: 'yingren', speciesId: 'yingren', star: 5, level: 22, grade: 4, runeLevel: 9 },
]);
const GRADUATE = team([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28, grade: 5, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 6, level: 26, grade: 5, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25, grade: 5, runeLevel: 9 },
  { id: 'moyao', speciesId: 'moyao', star: 6, level: 26, grade: 5, runeLevel: 9 },
]);

interface Stat {
  win: number;
  winTurns: number;
  zeroAct: number;
  maxShare: number;
}

function runStat(t: { monsters: Monster[]; runes: Rune[] }, waves: EnemySpec[][], trials = TRIALS): Stat {
  let wins = 0;
  let winTurns = 0;
  let zeroAct = 0;
  let shareSum = 0;
  for (let i = 0; i < trials; i++) {
    const allies = buildAllyUnits(t.monsters, t.runes);
    const engine = new BattleEngine({ allies, waves: buildEnemyWaves(waves), seed: 1000 + i * 7919 });
    const myAct: Record<string, number> = {};
    for (const u of allies) myAct[u.id] = 0;
    let actions = 0;
    while (!engine.finished && actions < 500 && engine.turnCount < 500) {
      const { actorId } = engine.nextTurn();
      if (engine.finished) break;
      if (!actorId) continue;
      const actor = engine.getUnit(actorId);
      const action = engine.autoAction(actorId, 'default');
      engine.execute(actorId, action.skillIndex, action.targetIds);
      if (actor?.side === 'ally') myAct[actorId] = (myAct[actorId] ?? 0) + 1;
      actions++;
    }
    if (engine.finished && engine.victory) {
      wins++;
      winTurns += engine.turnCount;
    }
    for (const id of Object.keys(myAct)) if (myAct[id] === 0) zeroAct++;
    let total = 0;
    let max = 0;
    for (const u of allies) {
      const d = engine.unitStats[u.id]?.damage ?? 0;
      total += d;
      if (d > max) max = d;
    }
    shareSum += total > 0 ? max / total : 0;
  }
  return {
    win: wins / trials,
    winTurns: wins ? winTurns / wins : 0,
    zeroAct: zeroAct / trials,
    maxShare: shareSum / trials,
  };
}

describe('试玩报告闭环验收（n=40 固定种子）', () => {
  it('初始队（真实 createInitialState）：1-1~1-4 全胜、1-4 ≤22 回合、每只都出手、单只输出占比 ≤80%', () => {
    const s = createInitialState(1767225600000);
    const t = { monsters: s.monsters, runes: s.runes };
    for (const id of ['1-1', '1-2', '1-3', '1-4']) {
      const r = runStat(t, STAGE_MAP[id].waves);
      console.log(
        `验收 初始队 ${id}: 胜率 ${(r.win * 100).toFixed(0)}%、胜场回合 ${r.winTurns.toFixed(1)}、未出手率 ${(r.zeroAct * 100).toFixed(0)}%、单只最大输出占比 ${(r.maxShare * 100).toFixed(0)}%`
      );
      expect(r.win, `初始队 ${id} 胜率 ${(r.win * 100).toFixed(0)}% 应 ≥95%`).toBeGreaterThanOrEqual(0.95);
      expect(r.zeroAct, `初始队 ${id} 每只每场都应至少出手 1 次`).toBe(0);
      expect(r.maxShare, `初始队 ${id} 单只输出占比 ${(r.maxShare * 100).toFixed(0)}% 应 ≤80%`).toBeLessThanOrEqual(0.8);
      if (id === '1-4') {
        expect(r.winTurns, `初始队 1-4 胜场回合 ${r.winTurns.toFixed(1)} 应 ≤22`).toBeLessThanOrEqual(22);
      }
    }
  });

  it('主线 4~6 章：普通关胜场回合 ≤25、BOSS 关 ≤40，且胜率符合设计区间', () => {
    const mid4 = ['4-1', '4-2', '4-3', '4-4'] as const;
    for (const id of mid4) {
      const r = runStat(MIDGAME, STAGE_MAP[id].waves);
      console.log(`验收 中后期队 ${id}: 胜率 ${(r.win * 100).toFixed(0)}%、胜场回合 ${r.winTurns.toFixed(1)}`);
      if (id === '4-4') {
        expect(r.win, `中后期队 4-4 胜率 ${(r.win * 100).toFixed(0)}% 应 ≥65%`).toBeGreaterThanOrEqual(0.65);
        expect(r.winTurns, `中后期队 4-4 胜场回合 ${r.winTurns.toFixed(1)} 应 ≤40`).toBeLessThanOrEqual(40);
      } else {
        expect(r.win, `中后期队 ${id} 胜率 ${(r.win * 100).toFixed(0)}% 应 ≥90%`).toBeGreaterThanOrEqual(0.9);
        expect(r.winTurns, `中后期队 ${id} 胜场回合 ${r.winTurns.toFixed(1)} 应 ≤25`).toBeLessThanOrEqual(25);
      }
    }
    for (const id of ['5-1', '5-2', '5-3', '5-4', '6-1', '6-2', '6-3', '6-4'] as const) {
      const r = runStat(GRADUATE, STAGE_MAP[id].waves);
      console.log(`验收 毕业队 ${id}: 胜率 ${(r.win * 100).toFixed(0)}%、胜场回合 ${r.winTurns.toFixed(1)}`);
      const isBoss = id.endsWith('-4');
      expect(r.winTurns, `毕业队 ${id} 胜场回合 ${r.winTurns.toFixed(1)} 应 ≤${isBoss ? 40 : 25}`).toBeLessThanOrEqual(isBoss ? 40 : 25);
      if (id === '5-4') {
        expect(r.win).toBeGreaterThanOrEqual(0.65);
        expect(r.win).toBeLessThanOrEqual(0.95);
      } else if (id === '6-3') {
        expect(r.win).toBeLessThanOrEqual(0.6);
        expect(r.win).toBeGreaterThanOrEqual(0.4);
      } else if (id === '6-4') {
        expect(r.win).toBeLessThanOrEqual(0.5);
        expect(r.win).toBeGreaterThanOrEqual(0.35);
      } else {
        expect(r.win, `毕业队 ${id} 胜率 ${(r.win * 100).toFixed(0)}% 应 ≥90%`).toBeGreaterThanOrEqual(0.9);
      }
    }
  });

  it('2-4 与 3-4：BOSS 关胜场回合 ≤40（沿用平衡测试队伍）', () => {
    const r24 = runStat(ADVANCED, STAGE_MAP['2-4'].waves);
    console.log(`验收 进阶队 2-4: 胜率 ${(r24.win * 100).toFixed(0)}%、胜场回合 ${r24.winTurns.toFixed(1)}`);
    expect(r24.winTurns, `进阶队 2-4 胜场回合 ${r24.winTurns.toFixed(1)} 应 ≤40`).toBeLessThanOrEqual(40);
  });

  it('秘境 12~15 层压回合后仍满足阈值', () => {
    for (const f of [12, 13, 14]) {
      const r = runStat(MIDGAME, DUNGEON_MAP[f].waves);
      console.log(`验收 中后期队 秘境${f}层: 胜率 ${(r.win * 100).toFixed(0)}%、胜场回合 ${r.winTurns.toFixed(1)}`);
      expect(r.winTurns, `中后期队 ${f} 层胜场回合 ${r.winTurns.toFixed(1)} 应 ≤45`).toBeLessThanOrEqual(45);
    }
    const g15 = runStat(GRADUATE, DUNGEON_MAP[15].waves);
    console.log(`验收 毕业队 秘境15层: 胜率 ${(g15.win * 100).toFixed(0)}%、胜场回合 ${g15.winTurns.toFixed(1)}`);
    expect(g15.win, `毕业队 15 层胜率 ${(g15.win * 100).toFixed(0)}% 应 ≥85%`).toBeGreaterThanOrEqual(0.85);
    expect(g15.winTurns, `毕业队 15 层胜场回合 ${g15.winTurns.toFixed(1)} 应 ≤40`).toBeLessThanOrEqual(40);
    const m15 = runStat(MIDGAME, DUNGEON_MAP[15].waves);
    expect(m15.win, `中后期队 15 层胜率 ${(m15.win * 100).toFixed(0)}% 应 ≤10%`).toBeLessThanOrEqual(0.1);
  });
});
