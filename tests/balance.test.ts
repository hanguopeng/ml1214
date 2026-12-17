import { describe, it } from 'vitest';
import { mulberry32 } from '../src/game/rng';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import type { Monster, Role, Rune, RuneSetId, Species } from '../src/game/types';
import { getSpecies } from '../src/data/species';
import { CHAPTERS, DUNGEON_FLOORS, STAGES } from '../src/data/stages';
import { buildAllyUnits, buildEnemyWaves } from '../src/game/battle/units';
import { simulateBattle } from '../src/game/battle/simulate';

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

function makeTeam(specs: { id: string; speciesId: string; star: number; level: number; grade?: number; runeLevel?: number }[], seed = 1): { monsters: Monster[]; runes: Rune[] } {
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

function winRate(team: { monsters: Monster[]; runes: Rune[] }, waves: ReturnType<typeof buildEnemyWaves>, trials = 30): { wins: number; avgTurns: number; avgSurvivors: number } {
  let wins = 0;
  let turns = 0;
  let surv = 0;
  for (let i = 0; i < trials; i++) {
    const allies = buildAllyUnits(team.monsters, team.runes);
    const res = simulateBattle({ allies, waves, seed: 1000 + i * 7919 });
    if (res.victory) wins++;
    turns += res.turns;
    surv += res.survivors;
  }
  return { wins: wins / trials, avgTurns: turns / trials, avgSurvivors: surv / trials };
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

describe('数值平衡观测', () => {
  it('新手队（赤焰狐+露水灵鲤+2 狗粮）通关第一章的情况', () => {
    const starter = makeTeam([
      { id: 'carry', speciesId: 'chiyan', star: 4, level: 10, grade: 3, runeLevel: 3 },
      { id: 'heal', speciesId: 'lushui', star: 3, level: 8 },
      { id: 'f1', speciesId: 'huomiao', star: 2, level: 1 },
      { id: 'f2', speciesId: 'shuidi', star: 2, level: 1 },
    ]);
    const ch1 = CHAPTERS[0];
    for (const st of ch1.stages) {
      const r = winRate(starter, buildEnemyWaves(st.waves));
      console.log(`新手队 vs ${st.id} ${st.name}: 胜率 ${pct(r.wins)}, 平均回合 ${r.avgTurns.toFixed(1)}, 平均存活 ${r.avgSurvivors.toFixed(2)}`);
    }
  });

  it('新手队+1 个十连 4★ 伙伴通关 1-4 与第二章的情况', () => {
    const team = makeTeam([
      { id: 'carry', speciesId: 'chiyan', star: 4, level: 14, grade: 3, runeLevel: 6 },
      { id: 'heal', speciesId: 'huiguang', star: 4, level: 12, grade: 3, runeLevel: 3 },
      { id: 'tank', speciesId: 'guangtuan', star: 3, level: 12, grade: 3, runeLevel: 3 },
      { id: 'dps', speciesId: 'shuangjing', star: 4, level: 12, grade: 3, runeLevel: 3 },
    ]);
    for (const st of [...CHAPTERS[0].stages, ...CHAPTERS[1].stages]) {
      const r = winRate(team, buildEnemyWaves(st.waves));
      console.log(`进阶队 vs ${st.id} ${st.name}: 胜率 ${pct(r.wins)}, 平均回合 ${r.avgTurns.toFixed(1)}, 平均存活 ${r.avgSurvivors.toFixed(2)}`);
    }
  });

  it('中后期队伍（5★+4★，4★+6 符文）通关第三章与秘境的情况', () => {
    const team = makeTeam([
      { id: 'jiuwei', speciesId: 'jiuwei', star: 5, level: 24, grade: 4, runeLevel: 9 },
      { id: 'longji', speciesId: 'longji', star: 5, level: 22, grade: 4, runeLevel: 9 },
      { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 22, grade: 4, runeLevel: 9 },
      { id: 'yingren', speciesId: 'yingren', star: 5, level: 22, grade: 4, runeLevel: 9 },
    ]);
    for (const st of [...CHAPTERS[1].stages, ...CHAPTERS[2].stages]) {
      const r = winRate(team, buildEnemyWaves(st.waves), 20);
      console.log(`中后期队 vs ${st.id} ${st.name}: 胜率 ${pct(r.wins)}, 平均回合 ${r.avgTurns.toFixed(1)}, 平均存活 ${r.avgSurvivors.toFixed(2)}`);
    }
    for (const f of DUNGEON_FLOORS) {
      const r = winRate(team, buildEnemyWaves(f.waves), 20);
      console.log(`中后期队 vs 秘境${f.floor}层: 胜率 ${pct(r.wins)}, 平均回合 ${r.avgTurns.toFixed(1)}, 平均存活 ${r.avgSurvivors.toFixed(2)}`);
    }
  });

  it('毕业队伍（6★/5★，5★+9 符文）挑战高层秘境', () => {
    const team = makeTeam([
      { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28, grade: 5, runeLevel: 9 },
      { id: 'longji', speciesId: 'longji', star: 6, level: 26, grade: 5, runeLevel: 9 },
      { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25, grade: 5, runeLevel: 9 },
      { id: 'moyao', speciesId: 'moyao', star: 6, level: 26, grade: 5, runeLevel: 9 },
    ]);
    for (const f of DUNGEON_FLOORS.slice(4)) {
      const r = winRate(team, buildEnemyWaves(f.waves), 15);
      console.log(`毕业队 vs 秘境${f.floor}层: 胜率 ${pct(r.wins)}, 平均回合 ${r.avgTurns.toFixed(1)}, 平均存活 ${r.avgSurvivors.toFixed(2)}`);
    }
    const last = CHAPTERS[2].stages[3];
    const r = winRate(team, buildEnemyWaves(last.waves), 15);
    console.log(`毕业队 vs ${last.id}: 胜率 ${pct(r.wins)}, 平均回合 ${r.avgTurns.toFixed(1)}, 平均存活 ${r.avgSurvivors.toFixed(2)}`);
  });
});
