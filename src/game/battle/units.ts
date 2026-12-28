import type { EnemySpec, LeaderSkill, Monster, Rune } from '../types';
import { getSpecies } from '../../data/species';
import { computeMonsterStats, computeStats } from '../stats';
import { scaleSkill, skillLevelOf } from '../skills';
import { applyContractAndAwaken, contractCounterBonus } from '../contracts';
import { clamp } from '../rng';
import type { BattleUnitInput } from './types';

function applyLeaderBonus(units: BattleUnitInput[], leader: LeaderSkill) {
  for (const u of units) {
    if (leader.scope === 'element' && u.element !== leader.element) continue;
    switch (leader.stat) {
      case 'atk':
        u.atk = Math.round(u.atk * (1 + leader.value / 100));
        break;
      case 'hp':
        u.maxHp = Math.round(u.maxHp * (1 + leader.value / 100));
        break;
      case 'def':
        u.def = Math.round(u.def * (1 + leader.value / 100));
        break;
      case 'spd':
        u.spd = Math.round(u.spd * (1 + leader.value / 100));
        break;
      case 'critRate':
        u.critRate = clamp(u.critRate + leader.value, 0, 100);
        break;
      case 'critDmg':
        u.critDmg += leader.value;
        break;
      case 'acc':
        u.acc = clamp(u.acc + leader.value, 0, 100);
        break;
      case 'res':
        u.res = clamp(u.res + leader.value, 0, 100);
        break;
    }
  }
}

/** 把上阵灵兽转换为战斗单位（含符文、队长技） */
export function buildAllyUnits(teamMonsters: Monster[], allRunes: Rune[]): BattleUnitInput[] {
  const units: BattleUnitInput[] = teamMonsters.map((m, i) => {
    const sp = getSpecies(m.speciesId);
    const st = computeMonsterStats(m, sp, allRunes);
    return {
      id: `a${i}`,
      side: 'ally',
      slot: i,
      speciesId: m.speciesId,
      name: sp.name,
      element: sp.element,
      star: m.star,
      level: m.level,
      sourceMonsterId: m.id,
      maxHp: st.hp,
      atk: st.atk,
      def: st.def,
      spd: st.spd,
      critRate: st.critRate,
      critDmg: st.critDmg,
      acc: st.acc,
      res: st.res,
      lifesteal: st.lifesteal,
      violentChance: st.violentChance,
      // 反击概率：套装 + 契约「反击」分支（封顶 60%）
      counterChance: Math.min(0.6, st.counterChance + contractCounterBonus(m)),
      // 我方按灵兽技能等级放大倍率 / 概率，再套星契契约与觉醒修饰层；敌方始终按 Lv.1 原始模板（不读契约/觉醒）
      skills: applyContractAndAwaken(
        sp.skills.map((sk) => scaleSkill(sk, skillLevelOf(m, sk.id))),
        m
      ),
    };
  });
  if (teamMonsters.length > 0) {
    const leader = getSpecies(teamMonsters[0].speciesId).leader;
    if (leader) applyLeaderBonus(units, leader);
  }
  return units;
}

/** 生成一个敌方单位的战斗数据 */
export function buildEnemyUnit(spec: EnemySpec, waveIndex: number, slot: number): BattleUnitInput {
  const sp = getSpecies(spec.speciesId);
  const st = computeStats(sp, spec.star, spec.level, []);
  const boss = !!spec.boss;
  const hpMul = (boss ? 2.1 : 1) * (spec.hpScale && spec.hpScale > 0 ? spec.hpScale : 1);
  const levelScale = 1 + Math.max(0, spec.level - 8) * 0.075;
  const atkMul = (boss ? 2.05 : 1.8) * levelScale * (spec.atkScale && spec.atkScale > 0 ? spec.atkScale : 1);
  const defMul = boss ? 1.1 : 1;
  return {
    id: `e${waveIndex}_${slot}`,
    side: 'enemy',
    slot,
    speciesId: spec.speciesId,
    name: spec.name ?? (boss ? `首领·${sp.name}` : sp.name),
    element: sp.element,
    star: spec.star,
    level: spec.level,
    isBoss: boss,
    maxHp: Math.round(st.hp * hpMul),
    atk: Math.round(st.atk * atkMul),
    def: Math.round(st.def * defMul),
    spd: st.spd,
    critRate: boss ? st.critRate + 5 : st.critRate,
    critDmg: st.critDmg,
    acc: st.acc,
    res: boss ? clamp(st.res + 20, 0, 100) : st.res,
    lifesteal: st.lifesteal,
    violentChance: 0,
    counterChance: 0,
    skills: sp.skills,
  };
}

export function buildEnemyWaves(waves: EnemySpec[][]): BattleUnitInput[][] {
  return waves.map((wave, wi) => wave.map((spec, i) => buildEnemyUnit(spec, wi, i)));
}
