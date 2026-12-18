import { describe, expect, it } from 'vitest';
import { BattleEngine } from '../src/game/battle/engine';
import { simulateBattle } from '../src/game/battle/simulate';
import type { BattleEvent, BattleUnitInput } from '../src/game/battle/types';
import type { SkillDef } from '../src/game/types';
import { BASIC, mkUnit } from './helpers';

function runEngine(engine: BattleEngine, maxActions = 100): { all: BattleEvent[]; actions: number } {
  const all: BattleEvent[] = [];
  let actions = 0;
  let guard = 0;
  while (!engine.finished && actions < maxActions && guard < maxActions * 20 + 100) {
    guard++;
    const { actorId, events } = engine.nextTurn();
    all.push(...events);
    if (engine.finished) break;
    if (!actorId) continue;
    const action = engine.autoAction(actorId);
    all.push(...engine.execute(actorId, action.skillIndex, action.targetIds));
    actions++;
  }
  return { all, actions };
}

describe('回合制战斗引擎', () => {
  it('按速度推进行动条，速度更快的单位先行动', () => {
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 120 })],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 100 })]],
      seed: 1,
    });
    const order = engine.predictOrder(3);
    expect(order[0]).toBe('a0');
    expect(order[1]).toBe('e0_0');
    const r1 = engine.nextTurn();
    expect(r1.events.some((e) => e.type === 'waveStart')).toBe(true);
    expect(r1.actorId).toBe('a0');
    engine.execute('a0', 0, ['e0_0']);
    const r2 = engine.nextTurn();
    expect(r2.actorId).toBe('e0_0');
  });

  it('普攻造成伤害并正确结算生命值', () => {
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally')],
      waves: [[mkUnit('e0_0', 'enemy', { maxHp: 5000, def: 100 })]],
      seed: 3,
    });
    engine.nextTurn();
    const events = engine.execute('a0', 0, ['e0_0']);
    const dmg = events.find((e) => e.type === 'damage');
    expect(dmg).toBeDefined();
    if (dmg && dmg.type === 'damage') {
      expect(dmg.amount).toBeGreaterThan(100);
      expect(dmg.killed).toBe(false);
      expect(engine.getUnit('e0_0')!.hp).toBe(5000 - dmg.amount);
    }
  });

  it('眩晕会跳过行动并消耗 1 回合', () => {
    const stunSkill: SkillDef = {
      id: 'stun',
      name: '眩晕击',
      desc: '',
      icon: 'star',
      cooldown: 0,
      side: 'enemy',
      aoe: false,
      effects: [
        { type: 'damage', scope: 'targets', mult: 0.5 },
        { type: 'status', scope: 'targets', status: 'STUN', turns: 1, chance: 1 },
      ],
    };
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 110, acc: 100, skills: [stunSkill, BASIC] })],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 100, res: 0, maxHp: 9999 })]],
      seed: 2,
    });
    engine.nextTurn();
    const ev1 = engine.execute('a0', 0, ['e0_0']);
    expect(ev1.some((e) => e.type === 'status' && e.status === 'STUN' && e.applied)).toBe(true);
    const r2 = engine.nextTurn();
    expect(r2.actorId).toBeNull();
    expect(r2.events.some((e) => e.type === 'skipTurn' && e.reason === 'STUN')).toBe(true);
    expect(engine.getUnit('e0_0')!.statuses.STUN).toBeUndefined();
    const r3 = engine.nextTurn();
    expect(r3.actorId).toBe('e0_0');
  });

  it('护盾优先吸收伤害，破盾后才会扣血', () => {
    const shieldSkill: SkillDef = {
      id: 'shield',
      name: '护盾',
      desc: '',
      icon: 'shield',
      cooldown: 0,
      side: 'self',
      aoe: false,
      effects: [{ type: 'shield', scope: 'self', hpPct: 0.1, turns: 2 }],
    };
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { maxHp: 2000, spd: 110, skills: [shieldSkill, BASIC] })],
      waves: [[mkUnit('e0_0', 'enemy', { atk: 400, spd: 100, maxHp: 9999 })]],
      seed: 4,
    });
    engine.nextTurn();
    engine.execute('a0', 0, ['a0']);
    expect(engine.getUnit('a0')!.statuses.SHIELD?.value).toBe(200);
    const r2 = engine.nextTurn();
    expect(r2.actorId).toBe('e0_0');
    const ev = engine.execute('e0_0', 0, ['a0']);
    const dmg = ev.find((e) => e.type === 'damage');
    expect(dmg && dmg.type === 'damage' && dmg.absorbed).toBeGreaterThan(0);
    // 护盾只有 200，而伤害高于 200，所以护盾破碎且本体掉血
    const a0 = engine.getUnit('a0')!;
    expect(a0.hp).toBeLessThan(2000);
    expect(a0.statuses.SHIELD).toBeUndefined();
  });

  it('护盾总量不超过目标生命上限的 50%，重复施放不会叠超上限', () => {
    const shieldAll: SkillDef = {
      id: 'shield_all',
      name: '群体护盾',
      desc: '',
      icon: 'shield',
      cooldown: 0,
      side: 'ally',
      aoe: true,
      effects: [{ type: 'shield', scope: 'allAllies', hpPct: 0.4, turns: 2 }],
    };
    const engine = new BattleEngine({
      allies: [
        mkUnit('a0', 'ally', { maxHp: 1000, spd: 200, skills: [shieldAll, BASIC] }),
        mkUnit('a1', 'ally', { maxHp: 1000, spd: 150, skills: [shieldAll, BASIC] }),
      ],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 10, maxHp: 9999 })]],
      seed: 7,
    });
    const turn1 = engine.nextTurn();
    expect(turn1.actorId).toBe('a0');
    engine.execute('a0', 0, []);
    expect(engine.getUnit('a0')!.statuses.SHIELD?.value).toBe(400);
    const turn2 = engine.nextTurn();
    expect(turn2.actorId).toBe('a1');
    engine.execute('a1', 0, []);
    // 两次 400 合计 800 会被 500 上限截断；两名友方均只保留 500
    expect(engine.getUnit('a0')!.statuses.SHIELD?.value).toBe(500);
    expect(engine.getUnit('a1')!.statuses.SHIELD?.value).toBe(500);
  });

  it('持续伤害在回合开始结算并可致死', () => {
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 110 })],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 100, maxHp: 9999 })]],
      seed: 5,
    });
    engine.nextTurn();
    engine.execute('a0', 0, ['e0_0']);
    const e0 = engine.getUnit('e0_0')!;
    e0.statuses.BURN = { id: 'BURN', turns: 1, value: 99999, fresh: false, sourceId: 'a0' };
    const r = engine.nextTurn();
    expect(r.actorId).toBeNull();
    expect(r.events.some((e) => e.type === 'dot' && e.killed)).toBe(true);
    expect(r.events.some((e) => e.type === 'death' && e.unitId === 'e0_0')).toBe(true);
    expect(engine.getUnit('e0_0')!.alive).toBe(false);
  });

  it('多波次：清空一波后进入下一波，全部清空后胜利', () => {
    const aoeBasic: SkillDef = {
      ...BASIC,
      aoe: true,
      effects: [{ type: 'damage', scope: 'allEnemies', mult: 100 }],
    };
    const strong = mkUnit('a0', 'ally', { atk: 100000, spd: 200, skills: [aoeBasic] });
    const engine = new BattleEngine({
      allies: [strong],
      waves: [
        [mkUnit('e0_0', 'enemy', { maxHp: 100 })],
        [mkUnit('e1_0', 'enemy', { maxHp: 100 }), mkUnit('e1_1', 'enemy', { maxHp: 100 })],
      ],
      seed: 6,
    });
    const r1 = engine.nextTurn();
    expect(r1.events.some((e) => e.type === 'waveStart' && e.wave === 0)).toBe(true);
    expect(r1.actorId).toBe('a0');
    const ev1 = engine.execute('a0', 0, ['e0_0']);
    expect(ev1.some((e) => e.type === 'death' && e.unitId === 'e0_0')).toBe(true);
    const r2 = engine.nextTurn();
    expect(r2.actorId).toBeNull();
    expect(r2.events.some((e) => e.type === 'waveClear' && e.wave === 0)).toBe(true);
    expect(r2.events.some((e) => e.type === 'waveStart' && e.wave === 1)).toBe(true);
    const r3 = engine.nextTurn();
    expect(r3.actorId).toBe('a0');
    engine.execute('a0', 0, []);
    const r4 = engine.nextTurn();
    expect(r4.events.some((e) => e.type === 'battleEnd' && e.victory)).toBe(true);
    expect(engine.finished).toBe(true);
    expect(engine.victory).toBe(true);
  });

  it('我方全灭时战斗失败', () => {
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { maxHp: 50, def: 0, spd: 1 })],
      waves: [[mkUnit('e0_0', 'enemy', { atk: 5000, spd: 200 })]],
      seed: 7,
    });
    const { all } = runEngine(engine);
    expect(engine.finished).toBe(true);
    expect(engine.victory).toBe(false);
    expect(all.some((e) => e.type === 'battleEnd' && !e.victory)).toBe(true);
  });

  it('暴走 4 件套：行动后概率获得额外回合，且最多连续 2 次', () => {
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 100, violentChance: 1, atk: 10 })],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 99, maxHp: 999999, atk: 1 })]],
      seed: 8,
    });
    const r1 = engine.nextTurn();
    expect(r1.actorId).toBe('a0');
    const ev1 = engine.execute('a0', 0, ['e0_0']);
    expect(ev1.some((e) => e.type === 'extraTurn')).toBe(true);
    const r2 = engine.nextTurn();
    expect(r2.actorId).toBe('a0');
    const ev2 = engine.execute('a0', 0, ['e0_0']);
    expect(ev2.some((e) => e.type === 'extraTurn')).toBe(true);
    const r3 = engine.nextTurn();
    expect(r3.actorId).toBe('a0');
    const ev3 = engine.execute('a0', 0, ['e0_0']);
    expect(ev3.some((e) => e.type === 'extraTurn')).toBe(false);
    const r4 = engine.nextTurn();
    expect(r4.actorId).toBe('e0_0');
  });

  it('反击 4 件套：受到直接攻击后概率用普攻反击', () => {
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 200, atk: 100, counterChance: 0, maxHp: 99999 })],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 100, atk: 100, counterChance: 1, maxHp: 99999 })]],
      seed: 9,
    });
    engine.nextTurn();
    const ev = engine.execute('a0', 0, ['e0_0']);
    const counter = ev.find((e) => e.type === 'skill' && e.counter);
    expect(counter).toBeDefined();
    const dmgToAlly = ev.filter((e) => e.type === 'damage' && e.targetId === 'a0');
    expect(dmgToAlly.length).toBeGreaterThan(0);
  });

  it('相同种子下战斗结果可复现', () => {
    const make = (): BattleUnitInput[] => [
      mkUnit('a0', 'ally', { atk: 400, spd: 110 }),
      mkUnit('a1', 'ally', { atk: 350, spd: 95, maxHp: 2500 }),
    ];
    const waves = () => [[mkUnit('e0_0', 'enemy', { atk: 380, spd: 100, maxHp: 3000 }), mkUnit('e1_0', 'enemy', { atk: 320, spd: 105, maxHp: 2600 })]];
    const r1 = simulateBattle({ allies: make(), waves: waves(), seed: 2026 });
    const r2 = simulateBattle({ allies: make(), waves: waves(), seed: 2026 });
    expect(r1.victory).toBe(r2.victory);
    expect(r1.turns).toBe(r2.turns);
    expect(r1.survivors).toBe(r2.survivors);
    expect(r1.actions).toBe(r2.actions);
  });

  it('技能冷却：CD N 表示使用后 N 个自身回合内不可用，第 N+1 个回合恢复', () => {
    const bigSkill: SkillDef = {
      id: 'big',
      name: '大招',
      desc: '',
      icon: 'flame',
      cooldown: 3,
      side: 'enemy',
      aoe: false,
      effects: [{ type: 'damage', scope: 'targets', mult: 2 }],
    };
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 1000, atk: 10, skills: [BASIC, bigSkill] })],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 10, atk: 1, maxHp: 999999, skills: [BASIC] })]],
      seed: 11,
    });
    // 每个「我方回合」检查冷却是否允许使用
    const ownTurns: { turn: number; cd: number; usable: boolean }[] = [];
    let own = 0;
    let guard = 0;
    while (own < 6 && guard < 60) {
      guard++;
      const { actorId } = engine.nextTurn();
      if (!actorId) continue;
      if (actorId === 'a0') {
        own++;
        const cd = engine.getUnit('a0')!.cooldowns[1] ?? 0;
        ownTurns.push({ turn: own, cd, usable: cd === 0 });
        const useBig = own === 1;
        const ev = engine.execute('a0', useBig ? 1 : 0, ['e0_0']);
        if (useBig) expect(ev.some((e) => e.type === 'skill' && e.skillIndex === 1)).toBe(true);
        // 冷却中强行使用应被拒绝
        if (own === 2) {
          expect(engine.execute('a0', 1, ['e0_0'])).toEqual([]);
        }
      } else {
        engine.execute(actorId, 0, ['a0']);
      }
    }
    // 第 1 回合使用 → 第 2/3/4 回合冷却（分别显示 3/2/1）→ 第 5 回合可用
    expect(ownTurns.map((t) => t.usable)).toEqual([true, false, false, false, true, true]);
    expect(ownTurns[1].cd).toBe(3);
    expect(ownTurns[2].cd).toBe(2);
    expect(ownTurns[3].cd).toBe(1);
    expect(ownTurns[4].cd).toBe(0);
  });

  it('技能冷却：进入下一波时不会重置，仍按回合递减', () => {
    const bigSkill: SkillDef = {
      id: 'big',
      name: '大招',
      desc: '',
      icon: 'flame',
      cooldown: 3,
      side: 'enemy',
      aoe: true,
      effects: [{ type: 'damage', scope: 'allEnemies', mult: 99 }],
    };
    const engine = new BattleEngine({
      allies: [mkUnit('a0', 'ally', { spd: 1000, atk: 1000, skills: [BASIC, bigSkill] })],
      waves: [
        [mkUnit('e0_0', 'enemy', { spd: 10, atk: 1, maxHp: 100 })],
        [mkUnit('e1_0', 'enemy', { spd: 10, atk: 1, maxHp: 999999 })],
      ],
      seed: 12,
    });
    // 第 1 回合：大招清掉第一波
    const r1 = engine.nextTurn();
    expect(r1.actorId).toBe('a0');
    engine.execute('a0', 1, []);
    // 推进到第二波
    const r2 = engine.nextTurn();
    expect(r2.events.some((e) => e.type === 'waveStart' && e.wave === 1)).toBe(true);
    expect(engine.getUnit('a0')!.cooldowns[1]).toBeGreaterThan(0);
    // 第二波中我方回合：技能 1 仍处于冷却，无法使用
    let sawAllyTurn = false;
    for (let i = 0; i < 6 && !sawAllyTurn; i++) {
      const r = engine.nextTurn();
      if (r.actorId === 'a0') {
        sawAllyTurn = true;
        expect(engine.getUnit('a0')!.cooldowns[1]).toBeGreaterThan(0);
        expect(engine.execute('a0', 1, [])).toEqual([]);
      } else if (r.actorId) {
        engine.execute(r.actorId, 0, ['a0']);
      }
    }
    expect(sawAllyTurn).toBe(true);
  });

  it('自动战斗策略：优先大招 / 保留技能会改变技能选择', () => {
    const big = (mult: number, cooldown = 2): SkillDef => ({
      id: 'big',
      name: '大招',
      desc: '',
      icon: 'flame',
      cooldown,
      side: 'enemy',
      aoe: false,
      effects: [{ type: 'damage', scope: 'targets', mult }],
    });
    const make = (mult: number) =>
      new BattleEngine({
        allies: [mkUnit('a0', 'ally', { atk: 300, spd: 1000, skills: [BASIC, big(mult)] })],
        waves: [[mkUnit('e0_0', 'enemy', { spd: 10, atk: 1, maxHp: 999999, def: 100 })]],
        seed: 21,
      });

    // 倍率 0.8 的大招：默认评分 0.8*1.06=0.848 < 普攻 1.0 → 普攻；优先大招 0.8*1.4=1.12 → 大招
    const e1 = make(0.8);
    expect(e1.autoAction('a0', 'default').skillIndex).toBe(0);
    expect(e1.autoAction('a0', 'burst').skillIndex).toBe(1);

    // 倍率 1.5 的大招：默认 1.59 > 普攻 → 大招；保留技能 1.5*0.5=0.75 < 普攻 → 普攻
    const e2 = make(1.5);
    expect(e2.autoAction('a0', 'default').skillIndex).toBe(1);
    expect(e2.autoAction('a0', 'hold').skillIndex).toBe(0);
  });

  it('自动战斗策略：优先治疗在队友残血时优先选择治疗技能', () => {
    const healSkill: SkillDef = {
      id: 'heal',
      name: '治疗',
      desc: '',
      icon: 'heal',
      cooldown: 0,
      side: 'ally',
      aoe: false,
      effects: [{ type: 'heal', scope: 'lowestAlly', atkPct: 0.7 }],
    };
    const make = () => {
      const engine = new BattleEngine({
        allies: [
          mkUnit('a0', 'ally', { atk: 100, spd: 1000, maxHp: 2000, skills: [BASIC, healSkill] }),
          mkUnit('a1', 'ally', { atk: 10, spd: 10, maxHp: 1000 }),
        ],
        waves: [[mkUnit('e0_0', 'enemy', { spd: 10, atk: 1, maxHp: 999999, def: 100 })]],
        seed: 22,
      });
      engine.getUnit('a1')!.hp = 200; // 20% 血量
      return engine;
    };
    // 默认：治疗 70 < 普攻约 83 → 普攻；优先治疗：70 * 1.25 * (1 + 0.8*1.2) ≈ 171 → 治疗
    expect(make().autoAction('a0', 'default').skillIndex).toBe(0);
    expect(make().autoAction('a0', 'heal').skillIndex).toBe(1);
  });

  it('战斗统计：记录我方伤害、治疗与承伤', () => {
    const healSkill: SkillDef = {
      id: 'heal',
      name: '治疗',
      desc: '',
      icon: 'heal',
      cooldown: 0,
      side: 'ally',
      aoe: false,
      effects: [{ type: 'heal', scope: 'targets', atkPct: 1 }],
    };
    const engine = new BattleEngine({
      allies: [
        mkUnit('a0', 'ally', { spd: 200, atk: 300, maxHp: 2000, skills: [healSkill, BASIC] }),
        mkUnit('a1', 'ally', { spd: 100, atk: 300, maxHp: 2000 }),
      ],
      waves: [[mkUnit('e0_0', 'enemy', { spd: 500, atk: 100, maxHp: 999999 })]],
      seed: 31,
    });
    engine.getUnit('a1')!.hp = 500;
    let healed = false;
    let hit = false;
    let a0Dealt = false;
    let a1Dealt = false;
    for (let i = 0; i < 30 && !(healed && hit && a0Dealt && a1Dealt); i++) {
      const { actorId } = engine.nextTurn();
      if (!actorId) continue;
      if (actorId === 'e0_0') {
        engine.execute('e0_0', 0, ['a1']);
        hit = true;
      } else if (actorId === 'a0' && !healed) {
        engine.execute('a0', 0, ['a1']);
        healed = true;
      } else if (actorId === 'a0') {
        engine.execute('a0', 1, ['e0_0']);
        a0Dealt = true;
      } else {
        engine.execute(actorId, 0, ['e0_0']);
        a1Dealt = true;
      }
    }
    const stats = engine.getAllyStats();
    expect(stats.length).toBe(2);
    const s0 = stats.find((s) => s.unitId === 'a0')!;
    const s1 = stats.find((s) => s.unitId === 'a1')!;
    expect(s0.healing).toBeGreaterThan(0);
    expect(s0.damage).toBeGreaterThan(0);
    expect(s1.taken).toBeGreaterThan(0);
    expect(s1.damage).toBeGreaterThan(0);
    expect(s1.healing).toBe(0);
  });
});
