import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState, mergePersisted, useGame } from '../src/game/store';
import { SPECIES_LIST, SPECIES_MAP } from '../src/data/species';
import { STAGES } from '../src/data/stages';
import { buildAllyUnits, buildEnemyUnit, buildEnemyWaves } from '../src/game/battle/units';
import { simulateBattle } from '../src/game/battle/simulate';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import { mulberry32 } from '../src/game/rng';
import {
  SKILL_MAX_LEVEL,
  maxSkillLevelForStar,
  scaleSkill,
  skillDescAt,
  skillLevelFactor,
  skillLevelOf,
  skillUpgradeCost,
} from '../src/game/skills';
import { resetClock, setClock } from '../src/game/clock';
import type { DamageEffect, HealEffect, Monster, Role, Rune, RuneSetId, ShieldEffect, StatusEffect } from '../src/game/types';

const NOW = new Date('2026-12-23T10:00:00').getTime();

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

describe('技能升级：规则与缩放', () => {
  it('技能等级上限随星级解锁，升级消耗随等级与星级递增', () => {
    expect(maxSkillLevelForStar(2)).toBe(1);
    expect(maxSkillLevelForStar(3)).toBe(2);
    expect(maxSkillLevelForStar(4)).toBe(3);
    expect(maxSkillLevelForStar(5)).toBe(4);
    expect(maxSkillLevelForStar(6)).toBe(5);
    expect(maxSkillLevelForStar(9)).toBe(SKILL_MAX_LEVEL);
    expect(skillLevelFactor(1)).toBe(1);
    expect(skillLevelFactor(5)).toBeCloseTo(1.32, 5);

    expect(skillUpgradeCost(2, 1)).toBeNull();
    expect(skillUpgradeCost(4, 1)).toBe(6000);
    expect(skillUpgradeCost(4, 2)).toBe(12000);
    expect(skillUpgradeCost(4, 3)).toBeNull();
    expect(skillUpgradeCost(5, 1)).toBe(7500);
    expect(skillUpgradeCost(5, 4)).toBeNull();
    expect(skillUpgradeCost(6, 4)).toBe(36000);
    expect(skillUpgradeCost(6, 5)).toBeNull();
  });

  it('升级只放大伤害倍率 / 治疗护盾系数 / 异常概率，不动冷却、回合数与拉条', () => {
    const sp = SPECIES_MAP.chiyan;
    const s1 = sp.skills[0];
    const lv3 = scaleSkill(s1, 3);
    expect(lv3.cooldown).toBe(s1.cooldown);
    expect(lv3.icon).toBe(s1.icon);
    expect(lv3.aoe).toBe(s1.aoe);

    const dmg = lv3.effects[0] as DamageEffect;
    expect(dmg.type).toBe('damage');
    expect(dmg.mult).toBeCloseTo(1.22, 2); // 1.05 × 1.16
    const st = lv3.effects[1] as StatusEffect;
    expect(st.type).toBe('status');
    expect(st.turns).toBe(2);
    expect(st.chance).toBeCloseTo(0.464, 3); // 0.4 × 1.16

    // 原数据（物种技能定义）不被修改
    expect((s1.effects[0] as DamageEffect).mult).toBe(1.05);
    expect((s1.effects[1] as StatusEffect).chance).toBe(0.4);

    // 描述同步为新数值；Lv.1 原样返回
    expect(lv3.desc).toContain('122%');
    expect(lv3.desc).toContain('46.4%');
    expect(lv3.desc).not.toBe(s1.desc);
    expect(scaleSkill(s1, 1)).toBe(s1);
    expect(skillDescAt(s1, 1)).toBe(s1.desc);
  });

  it('护盾与治疗系数同步放大，增益概率封顶 1，描述保留护盾上限', () => {
    const shieldSkill = SPECIES_MAP.longji.skills[1]; // longji_s2：护盾 9%生命+28%攻击 + 防御提升
    const lv2 = scaleSkill(shieldSkill, 2);
    const sh = lv2.effects[0] as ShieldEffect;
    expect(sh.type).toBe('shield');
    expect(sh.hpPct).toBeCloseTo(0.0972, 4);
    expect(sh.atkPct).toBeCloseTo(0.3024, 4);
    expect(sh.turns).toBe(2);
    expect(lv2.desc).toContain('上限为目标生命50%');
    expect(lv2.desc).toContain('自身9.7%生命');
    expect(lv2.desc).toContain('30.2%攻击');
    const buff = lv2.effects[1] as StatusEffect;
    expect(buff.type).toBe('status');
    expect(buff.chance).toBe(1);

    const healSkill = SPECIES_MAP.qingluan.skills[1]; // heal atkPct 0.8
    const heal = scaleSkill(healSkill, 5).effects.find((e) => e.type === 'heal') as HealEffect;
    expect(heal.atkPct).toBeCloseTo(1.056, 4);
  });

  it('全部灵兽的技能都能按模板生成升级描述', () => {
    let count = 0;
    for (const sp of SPECIES_LIST) {
      for (const sk of sp.skills) {
        for (const lv of [2, 5]) {
          const desc = skillDescAt(sk, lv);
          expect(desc.length, `${sk.id} Lv.${lv}`).toBeGreaterThan(4);
          expect(desc.endsWith('。'), `${sk.id} Lv.${lv}`).toBe(true);
          expect(desc, `${sk.id} Lv.${lv}`).not.toBe(sk.desc);
          expect(desc.includes('%%'), `${sk.id} Lv.${lv} 出现重复百分号`).toBe(false);
        }
        count++;
      }
    }
    const expected = SPECIES_LIST.reduce((n, sp) => n + sp.skills.length, 0);
    expect(count).toBe(expected);
    expect(expected).toBe(81);
  });
});

describe('技能升级：存档与战斗接入', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('upgradeSkill 扣金币并记录等级，受星级上限与金币约束', () => {
    const carry = useGame.getState().monsters[0];
    expect(carry.speciesId).toBe('chiyan');
    expect(carry.star).toBe(4);
    const gold0 = useGame.getState().resources.gold;
    expect(gold0).toBe(30000);
    expect(skillLevelOf(carry, 'chiyan_s1')).toBe(1);

    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s1')).toEqual({ level: 2, cost: 6000 });
    expect(useGame.getState().resources.gold).toBe(gold0 - 6000);
    expect(skillLevelOf(useGame.getState().monsters[0], 'chiyan_s1')).toBe(2);

    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s1')).toEqual({ level: 3, cost: 12000 });
    expect(useGame.getState().resources.gold).toBe(gold0 - 18000);
    // 4★ 上限 Lv.3
    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s1')).toBeNull();
    expect(useGame.getState().resources.gold).toBe(gold0 - 18000);
    // 未知技能 / 未知灵兽
    expect(useGame.getState().upgradeSkill(carry.id, 'no_such_skill')).toBeNull();
    expect(useGame.getState().upgradeSkill('no_such_monster', 'chiyan_s1')).toBeNull();

    // 升到 5★ 后上限提升到 Lv.4（3→4 消耗 1500×3×5）
    useGame.setState({
      monsters: useGame.getState().monsters.map((m) => (m.id === carry.id ? { ...m, star: 5 } : m)),
      resources: { ...useGame.getState().resources, gold: 100000 },
    });
    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s1')).toEqual({ level: 4, cost: 22500 });
    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s1')).toBeNull();

    // 金币不足
    useGame.setState({ resources: { ...useGame.getState().resources, gold: 10 } });
    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s2')).toBeNull();
  });

  it('我方战斗单位按技能等级放大，敌方始终使用 Lv.1 基础技能', () => {
    const base = createInitialState(NOW);
    const m: Monster = { ...base.monsters[0], skillLv: { chiyan_s1: 3 } };
    const [ally] = buildAllyUnits([m], []);
    const baseSkill = SPECIES_MAP.chiyan.skills[0];
    expect((ally.skills[0].effects[0] as DamageEffect).mult).toBe(1.22);
    expect(ally.skills[0].desc).toContain('122%');
    // 未升级技能保持原样
    expect(ally.skills[1]).toBe(SPECIES_MAP.chiyan.skills[1]);

    const enemy = buildEnemyUnit({ speciesId: 'chiyan', star: 4, level: 10 }, 0, 0);
    expect((enemy.skills[0].effects[0] as DamageEffect).mult).toBe(
      (baseSkill.effects[0] as DamageEffect).mult
    );
    expect(enemy.skills[0].desc).toBe(baseSkill.desc);
  });

  it('旧档灵兽无 skillLv 字段按 Lv.1 处理，非法等级在读取时被夹紧', () => {
    const initial = createInitialState(NOW);
    const oldSave = {
      ...initial,
      monsters: initial.monsters.map((m) => {
        const { skillLv: _drop, ...rest } = m;
        return rest;
      }),
    };
    const merged = mergePersisted(oldSave, initial);
    expect(merged.monsters[0].skillLv).toBeUndefined();
    expect(skillLevelOf(merged.monsters[0], 'chiyan_s1')).toBe(1);
    // 合并后的旧档仍可正常升级
    useGame.setState(merged, false);
    const carry = useGame.getState().monsters[0];
    expect(useGame.getState().upgradeSkill(carry.id, 'chiyan_s1')).toEqual({ level: 2, cost: 6000 });

    expect(skillLevelOf({ skillLv: { a: 99 } }, 'a')).toBe(SKILL_MAX_LEVEL);
    expect(skillLevelOf({ skillLv: { a: -3 } }, 'a')).toBe(1);
    expect(skillLevelOf({ skillLv: { a: 'x' as unknown as number } }, 'a')).toBe(1);
    expect(skillLevelOf({}, 'a')).toBe(1);
  });
});

const ROLE_SETS: Record<Role, RuneSetId[]> = {
  attack: ['fatal', 'fatal', 'fatal', 'fatal', 'blade', 'blade'],
  defense: ['guard', 'guard', 'guard', 'guard', 'endure', 'endure'],
  support: ['swift', 'swift', 'swift', 'swift', 'guard', 'guard'],
  speed: ['swift', 'swift', 'swift', 'swift', 'blade', 'blade'],
};

/** 毕业队（与 content.test.ts 平衡冒烟同配置），可选择技能全部拉满到当前星级上限 */
function graduateTeam(maxSkill: boolean): { monsters: Monster[]; runes: Rune[] } {
  const specs = [
    { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28 },
    { id: 'longji', speciesId: 'longji', star: 6, level: 26 },
    { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25 },
    { id: 'moyao', speciesId: 'moyao', star: 6, level: 26 },
  ];
  const monsters: Monster[] = [];
  const runes: Rune[] = [];
  let seq = 0;
  specs.forEach((sp, i) => {
    const species = SPECIES_MAP[sp.speciesId];
    const rng = mulberry32(1 + i * 17);
    const skillLv = maxSkill
      ? Object.fromEntries(species.skills.map((sk) => [sk.id, maxSkillLevelForStar(sp.star)]))
      : undefined;
    const m: Monster = {
      id: sp.id,
      speciesId: sp.speciesId,
      star: sp.star,
      level: sp.level,
      exp: 0,
      runes: {},
      locked: false,
      createdAt: 0,
      ...(skillLv ? { skillLv } : {}),
    };
    for (let slot = 1; slot <= 6; slot++) {
      let r = generateRune(ROLE_SETS[species.role][slot - 1], slot, 5, rng, `skills_${seq++}`);
      for (let k = 0; k < 9; k++) {
        const res = upgradeRuneOnce(r, rng);
        if (res) r = res.rune;
      }
      r.equippedBy = sp.id;
      m.runes[r.slot] = r.id;
      runes.push(r);
    }
    monsters.push(m);
  });
  return { monsters, runes };
}

function winRate(team: { monsters: Monster[]; runes: Rune[] }, stageId: string, trials = 10): number {
  const st = STAGES.find((s) => s.id === stageId)!;
  const waves = buildEnemyWaves(st.waves);
  let wins = 0;
  for (let i = 0; i < trials; i++) {
    const res = simulateBattle({ allies: buildAllyUnits(team.monsters, team.runes), waves, seed: 1000 + i * 7919 });
    if (res.victory) wins++;
  }
  return wins / trials;
}

describe('技能升级：战斗端到端影响', () => {
  it('满技能明显强于 Lv.1（6-4 胜率提升），但不影响 Lv.1 基线难度', () => {
    const base = graduateTeam(false);
    const maxed = graduateTeam(true);
    const r64Base = winRate(base, '6-4', 10);
    const r64Max = winRate(maxed, '6-4', 10);
    const r61Max = winRate(maxed, '6-1', 10);
    console.log(`技能升级影响：6-4 Lv.1 ${Math.round(r64Base * 100)}% → 满技能 ${Math.round(r64Max * 100)}%；满技能 6-1 ${Math.round(r61Max * 100)}%`);
    expect(r61Max).toBeGreaterThanOrEqual(0.8);
    expect(r64Max).toBeGreaterThanOrEqual(0.6);
    expect(r64Max).toBeGreaterThan(r64Base);
  });
});
