import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState, mergePersisted, useGame } from '../src/game/store';
import { SPECIES_LIST, SPECIES_MAP, getSpecies } from '../src/data/species';
import {
  AWAKEN_COST,
  AWAKEN_REQ,
  AWAKENS,
  CONTRACTS,
  CONTRACT_MAP,
  activeMods,
  applyContractAndAwaken,
  awakenRequirements,
  awakenText,
  branchText,
  branchesOf,
  contractCounterBonus,
  contractResetRefund,
  contractSignCost,
  contractSkillDesc,
  describeMod,
  STONE_NAME,
} from '../src/game/contracts';
import { buildAllyUnits, buildEnemyWaves } from '../src/game/battle/units';
import { simulateBattle } from '../src/game/battle/simulate';
import { computeMonsterStats } from '../src/game/stats';
import { rollResourceRewards, rollStageRewards, storyStoneChance } from '../src/game/progression';
import { scaleSkill } from '../src/game/skills';
import { DUNGEON_MAP, STAGE_MAP } from '../src/data/stages';
import { RESOURCE_STAGE, STONE_STAGE } from '../src/data/resource';
import { mulberry32 } from '../src/game/rng';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import { resetClock, setClock } from '../src/game/clock';
import { todayStr } from '../src/game/constants';
import type { DamageEffect, EnemySpec, Monster, Role, Rune, RuneSetId, SkillEffect, StatusEffect } from '../src/game/types';

const NOW = new Date('2026-12-29T10:00:00').getTime();
const DAY = 24 * 60 * 60 * 1000;
const SCOPES = ['targets', 'allEnemies', 'allAllies', 'otherAllies', 'self', 'randomEnemy', 'lowestAlly'];
const STATUSES = ['ATK_UP', 'DEF_UP', 'SPD_UP', 'CRIT_UP', 'SHIELD', 'ATK_DOWN', 'DEF_DOWN', 'SPD_DOWN', 'STUN', 'FREEZE', 'BURN', 'POISON'];

function reset(now = NOW) {
  useGame.setState(createInitialState(now), false);
}

describe('星契契约：数据合法性（29 只 × 3 分支）', () => {
  it('每只灵兽固定 3 个分支，id 全局唯一、名称不重复，tier1 / tier2 均非空', () => {
    expect(CONTRACTS).toHaveLength(SPECIES_LIST.length * 3);
    expect(CONTRACTS).toHaveLength(87);
    expect(new Set(CONTRACTS.map((b) => b.id)).size).toBe(87);
    for (const sp of SPECIES_LIST) {
      const list = branchesOf(sp.id);
      expect(list, `${sp.id} 分支数`).toHaveLength(3);
      expect(new Set(list.map((b) => b.name)).size, `${sp.id} 分支名重复`).toBe(3);
      for (const br of list) {
        expect(CONTRACT_MAP[br.id]).toBe(br);
        expect(br.tier1.length, `${br.id} tier1`).toBeGreaterThan(0);
        expect(br.tier2.length, `${br.id} tier2`).toBeGreaterThan(0);
      }
    }
  });

  it('分支修饰只引用本物种技能、字段合法且幅度受上限约束', () => {
    for (const br of CONTRACTS) {
      const sp = getSpecies(br.speciesId);
      const skillIds = new Set(sp.skills.map((s) => s.id));
      for (const mod of [...br.tier1, ...br.tier2]) {
        if (mod.k === 'stat') {
          expect(mod.f).toBe('counterChance');
          expect(mod.v).toBeGreaterThan(0);
          expect(mod.v).toBeLessThanOrEqual(0.15);
          continue;
        }
        expect(skillIds.has(mod.s), `${br.id} 引用了不存在的技能 ${mod.s}`).toBe(true);
        if (mod.k === 'scale') {
          expect(mod.pct).toBeGreaterThan(0);
          expect(mod.pct).toBeLessThanOrEqual(15);
        } else if (mod.k === 'flag') {
          expect(mod.v).toBeGreaterThan(0);
          const cap = mod.f === 'ignoreDef' ? 15 : 0.15;
          expect(mod.v, `${br.id} ${mod.f} 超上限`).toBeLessThanOrEqual(cap);
        } else {
          const e: SkillEffect = mod.e;
          expect(SCOPES).toContain(e.scope);
          if (e.type === 'status') {
            expect(STATUSES).toContain(e.status);
            expect(e.chance).toBeGreaterThan(0);
            expect(e.chance).toBeLessThanOrEqual(1);
            expect(e.turns).toBeGreaterThanOrEqual(1);
            expect(e.turns).toBeLessThanOrEqual(3);
          }
        }
      }
      const txt = branchText(br, sp);
      expect(txt.tier1.length, `${br.id} tier1 文案`).toBeGreaterThan(4);
      expect(txt.tier2.length, `${br.id} tier2 文案`).toBeGreaterThan(4);
    }
  });

  it('觉醒定义：29 只全覆盖、质变挂在末位技能、属性 +8%', () => {
    expect(Object.keys(AWAKENS)).toHaveLength(SPECIES_LIST.length);
    for (const sp of SPECIES_LIST) {
      const def = AWAKENS[sp.id];
      expect(def, sp.id).toBeTruthy();
      expect(def.statPct).toBe(0.08);
      expect(def.mods.length).toBeGreaterThan(0);
      const ult = sp.skills[sp.skills.length - 1];
      for (const mod of def.mods) {
        if (mod.k === 'stat') continue;
        expect(mod.s, `${sp.id} 觉醒质变应挂在末位技能`).toBe(ult.id);
      }
      expect(awakenText(sp).length, `${sp.id} 觉醒文案`).toBeGreaterThan(4);
    }
  });
});

describe('星契契约 × 觉醒：生效链路与不变量', () => {
  it('未契约未觉醒原样返回；每个分支与觉醒都实际改变了技能或反击概率', () => {
    for (const sp of SPECIES_LIST) {
      const base = sp.skills.map((sk) => scaleSkill(sk, 1));
      const plain = { speciesId: sp.id, contract: undefined, awakened: false };
      expect(applyContractAndAwaken(base, plain)).toBe(base);
      expect(activeMods(plain)).toHaveLength(0);
      expect(contractCounterBonus(plain)).toBe(0);
      for (const br of branchesOf(sp.id)) {
        const m = { speciesId: sp.id, contract: br.id, awakened: false };
        const out = applyContractAndAwaken(base, m);
        const changed = JSON.stringify(out) !== JSON.stringify(base) || contractCounterBonus(m) > 0;
        expect(changed, `${br.id} 未产生任何效果`).toBe(true);
        const aw = { speciesId: sp.id, contract: br.id, awakened: true };
        const changedT2 =
          JSON.stringify(applyContractAndAwaken(base, aw)) !== JSON.stringify(out) || contractCounterBonus(aw) > contractCounterBonus(m);
        expect(changedT2, `${br.id} 觉醒形态未产生效果`).toBe(true);
      }
    }
  });

  it('契约 / 觉醒不改冷却、段数与既有回合数（追加效果只排在末尾）', () => {
    for (const sp of SPECIES_LIST) {
      const base = sp.skills.map((sk) => scaleSkill(sk, 1));
      for (const br of branchesOf(sp.id)) {
        const out = applyContractAndAwaken(base, { speciesId: sp.id, contract: br.id, awakened: true });
        out.forEach((sk, i) => {
          const orig = base[i];
          expect(sk.id).toBe(orig.id);
          expect(sk.cooldown).toBe(orig.cooldown);
          expect(sk.aoe).toBe(orig.aoe);
          expect(sk.side).toBe(orig.side);
          expect(sk.icon).toBe(orig.icon);
          expect(sk.effects.length).toBeGreaterThanOrEqual(orig.effects.length);
          const prefix = sk.effects.slice(0, orig.effects.length);
          orig.effects.forEach((e, k) => {
            const o = prefix[k];
            expect(o.type).toBe(e.type);
            if (e.type === 'damage') {
              expect((o as DamageEffect).hits).toBe(e.hits);
              expect((o as DamageEffect).mult).toBeGreaterThanOrEqual(e.mult);
            }
            if (e.type === 'status') {
              expect((o as StatusEffect).turns).toBe(e.turns);
              expect((o as StatusEffect).chance).toBeGreaterThanOrEqual(e.chance);
            }
          });
          expect(sk.desc.length).toBeGreaterThan(4);
          expect(sk.desc.includes('%%')).toBe(false);
        });
      }
    }
  });

  it('技能描述随契约 / 觉醒同步：Lv.1 原味文案也会追加分支效果', () => {
    const sp = SPECIES_MAP.chiyan;
    const m = { speciesId: 'chiyan', contract: 'chiyan_burn', awakened: false };
    const baseDesc = contractSkillDesc({ speciesId: 'chiyan', contract: undefined, awakened: false }, sp.skills[0], 1);
    const desc = contractSkillDesc(m, sp.skills[0], 1);
    expect(baseDesc).toBe(sp.skills[0].desc);
    expect(desc).not.toBe(baseDesc);
    expect(desc).toContain('灼烧');
    expect(desc).toContain('35%');
    // 觉醒后追加 3 技能破甲
    const awDesc = contractSkillDesc({ ...m, awakened: true }, sp.skills[2], 1);
    expect(awDesc).toContain('破甲');
    // 描述函数与战斗单位实际技能一致
    const units = buildAllyUnits([mk('c1', 'chiyan', 4, 10, [], { contract: 'chiyan_burn' })], []);
    expect(units[0].skills[0].desc).toBe(desc);
    const unitsAw = buildAllyUnits([mk('c2', 'chiyan', 6, 30, [], { contract: 'chiyan_burn', awakened: true })], []);
    expect(unitsAw[0].skills[2].desc).toBe(awDesc);
  });

  it('防御系「反击」分支提升反击概率；觉醒全属性 +8%（速度不变）', () => {
    const tank = mk('t', 'longji', 6, 30, [], { contract: 'longji_counter' });
    const [u0] = buildAllyUnits([{ ...tank, contract: undefined }], []);
    const [u1] = buildAllyUnits([tank], []);
    const [u2] = buildAllyUnits([{ ...tank, awakened: true }], []);
    expect(u0.counterChance).toBe(0);
    expect(u1.counterChance).toBeCloseTo(0.12, 5);
    expect(u2.counterChance).toBeCloseTo(0.22, 5);

    const sp = getSpecies('jiuwei');
    const base = mk('j', 'jiuwei', 6, 30);
    const a = computeMonsterStats(base, sp, []);
    const b = computeMonsterStats({ ...base, awakened: true }, sp, []);
    expect(b.hp).toBe(Math.round(a.hp * 1.08));
    expect(b.atk).toBe(Math.round(a.atk * 1.08));
    expect(b.def).toBe(Math.round(a.def * 1.08));
    expect(b.spd).toBe(a.spd);
    expect(b.power).toBeGreaterThan(a.power);
  });

  it('敌方不读契约 / 觉醒：buildEnemyWaves 始终使用原始技能模板', () => {
    const waves = buildEnemyWaves([[{ speciesId: 'chiyan', star: 4, level: 10 }]]);
    const base = SPECIES_MAP.chiyan.skills;
    expect(waves[0][0].skills).toBe(base);
  });

  it('契约修饰说明可读（覆盖全部修饰类型）', () => {
    const sp = SPECIES_MAP.longji;
    const counter = CONTRACT_MAP.longji_counter;
    expect(describeMod(counter.tier1[0], sp.skills)).toContain('反击概率 +12%');
    const shield = CONTRACT_MAP.longji_shield;
    expect(describeMod(shield.tier1[0], sp.skills)).toContain('护盾系数 +12%');
    expect(describeMod(shield.tier2[0], sp.skills)).toContain('追加');
    const attack = CONTRACT_MAP.chiyan_burst;
    expect(describeMod(attack.tier2[0], SPECIES_MAP.chiyan.skills)).toContain('无视防御 +12%');
  });
});

// ==================== 经济与不可逆（store actions） ====================

describe('星契契约：签订 / 切换 / 重置经济', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  const chiyanId = () => useGame.getState().monsters.find((m) => m.speciesId === 'chiyan')!.id;

  it('首次签订：4★ 赤焰狐扣 6000 金币 + 2 契约石；重复签同一分支返回 same', () => {
    const before = useGame.getState();
    const id = chiyanId();
    const res = useGame.getState().signContract(id, 'chiyan_burn');
    expect(res).toMatchObject({ ok: true, switched: false, cost: { gold: 6000, stones: 2 } });
    const s = useGame.getState();
    expect(s.monsters.find((m) => m.id === id)!.contract).toBe('chiyan_burn');
    expect(s.resources.gold).toBe(before.resources.gold - 6000);
    expect(s.resources.contractStones).toBe(before.resources.contractStones - 2);
    expect(useGame.getState().signContract(id, 'chiyan_burn')).toMatchObject({ ok: false, reason: 'same' });
  });

  it('切换分支 5 折；契约石或金币不足分别返回 stones / gold；未到 4★ 返回 star；跨物种分支返回 invalid', () => {
    const id = chiyanId();
    useGame.setState({ resources: { ...useGame.getState().resources, contractStones: 5, gold: 30000 } }, false);
    expect(useGame.getState().signContract(id, 'chiyan_burn')).toMatchObject({ ok: true, cost: { gold: 6000, stones: 2 } });
    // 切换：4★ 基础 6000/2 → 5 折 3000 金币 + 1 契约石
    const sw = useGame.getState().signContract(id, 'chiyan_burst');
    expect(sw).toMatchObject({ ok: true, switched: true, cost: { gold: 3000, stones: 1 } });
    let s = useGame.getState();
    expect(s.monsters.find((m) => m.id === id)!.contract).toBe('chiyan_burst');
    expect(s.resources.contractStones).toBe(5 - 2 - 1);
    expect(s.resources.gold).toBe(30000 - 6000 - 3000);

    // 契约石不足
    useGame.setState({ resources: { ...s.resources, contractStones: 0 } }, false);
    expect(useGame.getState().signContract(id, 'chiyan_sustain')).toMatchObject({ ok: false, reason: 'stones' });
    // 金币不足（契约石够）
    useGame.setState({ resources: { ...useGame.getState().resources, contractStones: 9, gold: 100 } }, false);
    expect(useGame.getState().signContract(id, 'chiyan_sustain')).toMatchObject({ ok: false, reason: 'gold' });
    // 未到 4★
    const lushui = useGame.getState().monsters.find((m) => m.speciesId === 'lushui')!;
    useGame.setState({ resources: { ...useGame.getState().resources, gold: 50000, contractStones: 9 } }, false);
    expect(useGame.getState().signContract(lushui.id, 'lushui_heal')).toMatchObject({ ok: false, reason: 'star' });
    // 跨物种 / 不存在的分支
    expect(useGame.getState().signContract(id, 'lushui_heal')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(useGame.getState().signContract(id, 'nope')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(useGame.getState().signContract('m_missing', 'chiyan_burn')).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('重置契约：清空分支并退还 30% 金币（契约石不退）；无契约时返回 ok=false', () => {
    const id = chiyanId();
    expect(useGame.getState().resetContract(id)).toEqual({ ok: false });
    useGame.getState().signContract(id, 'chiyan_burn');
    const before = useGame.getState();
    const res = useGame.getState().resetContract(id);
    expect(res).toEqual({ ok: true, refund: contractResetRefund(4) });
    expect(res.refund).toBe(1800);
    const after = useGame.getState();
    expect(after.monsters.find((m) => m.id === id)!.contract).toBeUndefined();
    expect(after.resources.gold).toBe(before.resources.gold + 1800);
    expect(after.resources.contractStones).toBe(before.resources.contractStones);
  });

  it('费用表：2★ 1500+1 / 3★ 3000+1 / 4★ 6000+2 / 5★ 12000+3，切换 5 折向上取整', () => {
    expect(contractSignCost(2, false)).toEqual({ gold: 1500, stones: 1 });
    expect(contractSignCost(3, false)).toEqual({ gold: 3000, stones: 1 });
    expect(contractSignCost(4, false)).toEqual({ gold: 6000, stones: 2 });
    expect(contractSignCost(5, false)).toEqual({ gold: 12000, stones: 3 });
    expect(contractSignCost(4, true)).toEqual({ gold: 3000, stones: 1 });
    expect(contractSignCost(5, true)).toEqual({ gold: 6000, stones: 2 });
    expect(contractSignCost(3, true)).toEqual({ gold: 1500, stones: 1 });
  });
});

describe('觉醒：条件 / 扣费 / 不可逆', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  function setup(mut: Partial<Monster> = {}, res: Partial<ReturnType<typeof useGame.getState>['resources']> = {}) {
    const base = useGame.getState();
    const target: Monster = { ...base.monsters[0], star: 6, level: 30, contract: 'chiyan_burn', ...mut };
    useGame.setState(
      {
        monsters: [target, ...base.monsters.slice(1)],
        resources: { ...base.resources, gold: 60000, runeDust: 200, contractStones: 20, ...res },
      },
      false
    );
    return target.id;
  }

  it('觉醒条件逐项校验：星级 / 等级 / 已签契约', () => {
    expect(awakenRequirements({ star: 5, level: 30, contract: 'x' }).map((r) => r.ok)).toEqual([false, true, true]);
    expect(awakenRequirements({ star: 6, level: 29, contract: 'x' }).map((r) => r.ok)).toEqual([true, false, true]);
    expect(awakenRequirements({ star: 6, level: 30, contract: undefined }).map((r) => r.ok)).toEqual([true, true, false]);
    expect(awakenRequirements({ star: 6, level: 30, contract: 'x' }).every((r) => r.ok)).toBe(true);
    expect(AWAKEN_REQ).toEqual({ star: 6, level: 30 });
  });

  it('未满足条件时分别返回 star / level / contract，且不扣资源', () => {
    let id = setup({ star: 5, level: 30 });
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'star' });
    id = setup({ star: 6, level: 29 });
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'level' });
    id = setup({ star: 6, level: 30, contract: undefined });
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'contract' });
    const s = useGame.getState();
    expect(s.resources).toMatchObject({ gold: 60000, runeDust: 200, contractStones: 20 });
    expect(useGame.getState().awaken('m_missing')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('资源不足分别返回 gold / dust / stones', () => {
    let id = setup({}, { gold: AWAKEN_COST.gold - 1 });
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'gold' });
    id = setup({}, { runeDust: AWAKEN_COST.runeDust - 1 });
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'dust' });
    id = setup({}, { contractStones: AWAKEN_COST.stones - 1 });
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'stones' });
  });

  it('觉醒成功：扣金币 / 粉尘 / 契约石并写入 awakened；再次觉醒返回 awakened（不可逆）', () => {
    const id = setup();
    expect(useGame.getState().awaken(id)).toEqual({ ok: true });
    const s = useGame.getState();
    expect(s.monsters[0].awakened).toBe(true);
    expect(s.resources.gold).toBe(60000 - AWAKEN_COST.gold);
    expect(s.resources.runeDust).toBe(200 - AWAKEN_COST.runeDust);
    expect(s.resources.contractStones).toBe(20 - AWAKEN_COST.stones);
    const snapshot = { ...useGame.getState().resources };
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'awakened' });
    expect(useGame.getState().resources).toEqual(snapshot);
    // 重置契约不会撤销觉醒（觉醒不可逆）；觉醒后契约觉醒形态随分支失效但可重新签订
    useGame.getState().resetContract(id);
    const after = useGame.getState().monsters[0];
    expect(after.awakened).toBe(true);
    expect(after.contract).toBeUndefined();
    expect(useGame.getState().awaken(id)).toEqual({ ok: false, reason: 'awakened' });
  });

  it('旧档兼容：缺少 contract / awakened / contractStones 的存档可正常合并（不升存档版本）', () => {
    const initial = createInitialState(NOW);
    const old = {
      ...initial,
      resources: { stamina: 50, gems: 100, scrolls: 5, gold: 1234, runeDust: 7 },
      monsters: initial.monsters.map((m) => ({ ...m, contract: undefined, awakened: undefined })),
    };
    const merged = mergePersisted(old, initial);
    expect(merged.resources.contractStones).toBe(0);
    expect(merged.resources.gold).toBe(1234);
    expect(merged.monsters[0].contract).toBeUndefined();
    expect(merged.monsters[0].awakened).toBeUndefined();
    expect(merged.daily.counters.stoneRuns).toBe(0);
    // 合并后的灵兽可直接上阵，不产生契约 / 觉醒效果
    const units = buildAllyUnits([merged.monsters[0]], merged.runes);
    expect(units[0].skills).toEqual(SPECIES_MAP.chiyan.skills.map((sk) => scaleSkill(sk, 1)));
  });
});

// ==================== 契约石掉落与契约本 ====================

describe('契约石：剧情副本概率掉落 + 契约本固定刷取', () => {
  beforeEach(() => {
    setClock(() => NOW);
    reset();
  });
  afterEach(() => resetClock());

  it('掉落概率随章节递增：第 1 章不产，第 2 章 8% → 第 6 章 16%', () => {
    expect(storyStoneChance(1)).toBe(0);
    expect(storyStoneChance(2)).toBeCloseTo(0.08, 5);
    expect(storyStoneChance(6)).toBeCloseTo(0.16, 5);
    // 第 1 章 400 次不出契约石；第 6 章普通关 400 次应有稳定产出且接近概率
    const rng = mulberry32(12345);
    let c1 = 0;
    let c6 = 0;
    for (let i = 0; i < 400; i++) {
      c1 += rollStageRewards(STAGE_MAP['1-1'], false, rng).contractStones;
      c6 += rollStageRewards(STAGE_MAP['6-1'], false, rng).contractStones;
    }
    expect(c1).toBe(0);
    expect(c6).toBeGreaterThan(30);
    expect(c6).toBeLessThan(110);
  });

  it('第 2~6 章 BOSS 关首通各 +1 契约石（只算首通）', () => {
    const rng = mulberry32(777);
    for (const id of ['2-4', '3-4', '4-4', '5-4', '6-4']) {
      const stage = STAGE_MAP[id];
      const first = rollStageRewards(stage, true, rng);
      const again = rollStageRewards(stage, false, rng);
      expect(first.contractStones, `${id} 首通`).toBeGreaterThanOrEqual(1);
      expect(again.contractStones, `${id} 非首通`).toBeLessThanOrEqual(1);
    }
    expect(STAGE_MAP['1-4'].firstClear.contractStones).toBeUndefined();
  });

  it('资源本不产契约石；契约本每次产 1~2 枚，其余产出只含金币 / 灵露 / 经验', () => {
    const rng = mulberry32(99);
    for (let i = 0; i < 30; i++) {
      const r = rollResourceRewards(RESOURCE_STAGE, rng);
      expect(r.contractStones).toBe(0);
      const c = rollResourceRewards(STONE_STAGE, rng);
      expect(c.contractStones).toBeGreaterThanOrEqual(1);
      expect(c.contractStones).toBeLessThanOrEqual(2);
      expect(c.runes).toHaveLength(0);
      expect(c.fodderSpecies).toHaveLength(0);
      expect(c.gems).toBe(0);
      expect(c.scrolls).toBe(0);
      expect(c.firstClear).toBe(false);
    }
    expect(STONE_STAGE.dailyLimit).toBe(3);
    expect(STONE_STAGE.contractStones).toEqual([1, 2]);
  });

  it('契约本扫荡：未通关 2-1 锁定；每次扣 8 体力 +1 契约石，每日 3 次上限，跨日重置', () => {
    const base = createInitialState(NOW);
    const strong: Monster = { ...base.monsters[0], star: 6, level: 30 };
    const team = [strong, ...base.monsters.slice(1)];
    useGame.setState({ monsters: team, team: team.map((m) => m.id), runes: base.runes }, false);

    expect(useGame.getState().sweepContract(1)).toMatchObject({ wins: 0, attempts: 0, summary: null, reason: 'locked' });

    useGame.setState({ clearedStages: ['1-1', '1-2', '1-3', '1-4', '2-1'] }, false);
    const before = useGame.getState();
    const res = useGame.getState().sweepContract(1);
    expect(res.wins).toBe(1);
    expect(res.reason).toBe('');
    const sum = res.summary!;
    expect(sum.contractStones).toBeGreaterThanOrEqual(1);
    expect(sum.contractStones).toBeLessThanOrEqual(2);
    expect(sum.runes).toHaveLength(0);
    expect(sum.fodders).toHaveLength(0);
    let s = useGame.getState();
    expect(s.resources.stamina).toBe(before.resources.stamina - STONE_STAGE.cost);
    expect(s.resources.contractStones).toBe(before.resources.contractStones + sum.contractStones);
    expect(s.daily.counters.stoneRuns).toBe(1);
    expect(s.daily.counters.resourceRuns).toBe(0);

    // 一次请求 5 次只结算 3 次并返回 limit
    const more = useGame.getState().sweepContract(5);
    expect(more.wins).toBe(STONE_STAGE.dailyLimit - 1);
    expect(more.reason).toBe('limit');
    s = useGame.getState();
    expect(s.daily.counters.stoneRuns).toBe(STONE_STAGE.dailyLimit);
    expect(s.daily.counters.resourceRuns).toBe(0);
    const goldAfter = s.resources.gold;
    const stonesAfter = s.resources.contractStones;
    expect(useGame.getState().sweepContract(1)).toMatchObject({ wins: 0, attempts: 0, summary: null, reason: 'limit' });
    expect(useGame.getState().resources.gold).toBe(goldAfter);
    expect(useGame.getState().resources.contractStones).toBe(stonesAfter);

    // 跨日重置
    setClock(() => NOW + DAY);
    useGame.setState({ resources: { ...useGame.getState().resources, stamina: 60 } }, false);
    const next = useGame.getState().sweepContract(1);
    expect(next.wins).toBe(1);
    expect(useGame.getState().daily.date).toBe(todayStr(NOW + DAY));
    expect(useGame.getState().daily.counters.stoneRuns).toBe(1);
  });

  it('初始赠送 2 枚契约石，正好够 4★ 赤焰狐签订第一个契约', () => {
    const s = useGame.getState();
    expect(s.resources.contractStones).toBe(2);
    const id = s.monsters.find((m) => m.speciesId === 'chiyan')!.id;
    expect(useGame.getState().signContract(id, 'chiyan_burn')).toMatchObject({ ok: true });
    expect(useGame.getState().resources.contractStones).toBe(0);
  });
});

// ==================== 数值闸门（n=40 固定种子） ====================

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
    let r = generateRune(sets[slot - 1], slot, grade, rng, `ct_${seed}_${runeSeq++}`);
    for (let i = 0; i < level; i++) {
      const res = upgradeRuneOnce(r, rng);
      if (res) r = res.rune;
    }
    runes.push(r);
  }
  return runes;
}
function mk(
  id: string,
  speciesId: string,
  star: number,
  level: number,
  runes: Rune[] = [],
  extra: Partial<Monster> = {}
): Monster {
  const m: Monster = { id, speciesId, star, level, exp: 0, runes: {}, locked: false, createdAt: 0, ...extra };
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
function run(t: { monsters: Monster[]; runes: Rune[] }, waves: EnemySpec[][]) {
  let wins = 0;
  let turns = 0;
  for (let i = 0; i < TRIALS; i++) {
    const res = simulateBattle({ allies: buildAllyUnits(t.monsters, t.runes), waves: buildEnemyWaves(waves), seed: 1000 + i * 7919 });
    if (res.victory) wins++;
    turns += res.turns;
  }
  return { winRate: wins / TRIALS, avgTurns: turns / TRIALS };
}

/** 毕业队（与 balance.test 的 GRADUATE 同配置：6★ Lv.28/26 + 5★ 符文 +9） */
const GRADUATE = team([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28, grade: 5, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 6, level: 26, grade: 5, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25, grade: 5, runeLevel: 9 },
  { id: 'moyao', speciesId: 'moyao', star: 6, level: 26, grade: 5, runeLevel: 9 },
]);
/** 满级觉醒队：全员 6★ Lv.30 + 5★ 符文 +9（可全部觉醒） */
const MAXED = team([
  { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 30, grade: 5, runeLevel: 9 },
  { id: 'longji', speciesId: 'longji', star: 6, level: 30, grade: 5, runeLevel: 9 },
  { id: 'huiguang', speciesId: 'huiguang', star: 6, level: 30, grade: 5, runeLevel: 9 },
  { id: 'moyao', speciesId: 'moyao', star: 6, level: 30, grade: 5, runeLevel: 9 },
]);
/** 第三章同等养成队（与 balance.test 的 CH3 同配置） */
const CH3 = team([
  { id: 'carry', speciesId: 'chiyan', star: 4, level: 18, grade: 4, runeLevel: 6 },
  { id: 'heal', speciesId: 'huiguang', star: 4, level: 16, grade: 4, runeLevel: 6 },
  { id: 'tank', speciesId: 'guangtuan', star: 4, level: 16, grade: 4, runeLevel: 6 },
  { id: 'dps', speciesId: 'shuangjing', star: 4, level: 16, grade: 4, runeLevel: 6 },
]);

/** 给全队套上「同一方向第 idx 个分支」的契约（可选觉醒） */
function withContracts(t: { monsters: Monster[]; runes: Rune[] }, idx: number, awakened = false) {
  return {
    runes: t.runes,
    monsters: t.monsters.map((m) => {
      const br = branchesOf(m.speciesId)[idx];
      return { ...m, contract: br?.id, awakened: awakened && m.star >= 6 };
    }),
  };
}

describe('契约 / 觉醒数值闸门（n=40，固定种子）', () => {
  it('契约本难度：2-4 进度队（4★ Lv.14/12 + 3★ 符文）可稳定通关（n=40 胜率 ≥70%）', () => {
    const ADV = team([
      { id: 'carry', speciesId: 'chiyan', star: 4, level: 14, grade: 3, runeLevel: 6 },
      { id: 'heal', speciesId: 'huiguang', star: 4, level: 12, grade: 3, runeLevel: 3 },
      { id: 'tank', speciesId: 'guangtuan', star: 3, level: 12, grade: 3, runeLevel: 3 },
      { id: 'dps', speciesId: 'shuangjing', star: 4, level: 12, grade: 3, runeLevel: 3 },
    ]);
    const r = run(ADV, STONE_STAGE.waves);
    console.log(`契约本 进度队: 胜率 ${Math.round(r.winRate * 100)}%、回合 ${r.avgTurns.toFixed(1)}`);
    expect(r.winRate).toBeGreaterThanOrEqual(0.7);
  });

  it('第三章同等队：契约后 3-4 胜率 ≤100% 且不低于基线（不会因契约反降）', () => {
    const base = run(CH3, STAGE_MAP['3-4'].waves);
    console.log(`契约闸门 3-4 基线: 胜率 ${Math.round(base.winRate * 100)}%、回合 ${base.avgTurns.toFixed(1)}`);
    for (let idx = 0; idx < 3; idx++) {
      const r = run(withContracts(CH3, idx), STAGE_MAP['3-4'].waves);
      console.log(`契约闸门 3-4 全队方向${idx}: 胜率 ${Math.round(r.winRate * 100)}%、回合 ${r.avgTurns.toFixed(1)}`);
      expect(r.winRate).toBeLessThanOrEqual(1);
      expect(r.winRate).toBeGreaterThanOrEqual(base.winRate - 0.05);
    }
  });

  it('毕业队：任选方向契约后 6-4 胜率 ≤70%，15 层 ≤100%', () => {
    const base64 = run(GRADUATE, STAGE_MAP['6-4'].waves);
    const base15 = run(GRADUATE, DUNGEON_MAP[15].waves);
    console.log(`契约闸门 6-4 基线: 胜率 ${Math.round(base64.winRate * 100)}%、回合 ${base64.avgTurns.toFixed(1)}`);
    console.log(`契约闸门 15 层 基线: 胜率 ${Math.round(base15.winRate * 100)}%、回合 ${base15.avgTurns.toFixed(1)}`);
    for (let idx = 0; idx < 3; idx++) {
      const c = withContracts(GRADUATE, idx);
      const r64 = run(c, STAGE_MAP['6-4'].waves);
      const r15 = run(c, DUNGEON_MAP[15].waves);
      console.log(`契约闸门 全队方向${idx}: 6-4 ${Math.round(r64.winRate * 100)}% / ${r64.avgTurns.toFixed(1)} 回合；15 层 ${Math.round(r15.winRate * 100)}% / ${r15.avgTurns.toFixed(1)} 回合`);
      expect(r64.winRate, `全队方向${idx} 6-4 胜率`).toBeLessThanOrEqual(0.7);
      expect(r64.winRate).toBeGreaterThanOrEqual(base64.winRate - 0.05);
      expect(r15.winRate, `全队方向${idx} 15 层胜率`).toBeLessThanOrEqual(1);
    }
  });

  it('毕业队 + 契约 + 觉醒（6★ 成员觉醒）：6-4 胜率 ≤85%，15 层 ≤100%', () => {
    const base64 = run(GRADUATE, STAGE_MAP['6-4'].waves);
    console.log(`觉醒闸门 毕业队 6-4 基线: ${Math.round(base64.winRate * 100)}% / ${base64.avgTurns.toFixed(1)} 回合`);
    for (let idx = 0; idx < 3; idx++) {
      const c = withContracts(GRADUATE, idx, true);
      const r64 = run(c, STAGE_MAP['6-4'].waves);
      const r15 = run(c, DUNGEON_MAP[15].waves);
      console.log(`觉醒闸门 毕业队方向${idx}: 6-4 ${Math.round(r64.winRate * 100)}% / ${r64.avgTurns.toFixed(1)}；15 层 ${Math.round(r15.winRate * 100)}% / ${r15.avgTurns.toFixed(1)}`);
      expect(r64.winRate, `毕业队觉醒方向${idx} 6-4 胜率`).toBeLessThanOrEqual(0.85);
      expect(r15.winRate, `毕业队觉醒方向${idx} 15 层胜率`).toBeLessThanOrEqual(1);
    }
  });

  it('满级觉醒队（全员 6★ Lv.30 + 契约 + 觉醒）：6-4 胜率 ≤95%，15 层 ≤100%（不允许觉醒 = 必胜）', () => {
    const base64 = run(MAXED, STAGE_MAP['6-4'].waves);
    const base15 = run(MAXED, DUNGEON_MAP[15].waves);
    console.log(`觉醒闸门 满级队 6-4 基线: ${Math.round(base64.winRate * 100)}% / ${base64.avgTurns.toFixed(1)}；15 层 ${Math.round(base15.winRate * 100)}% / ${base15.avgTurns.toFixed(1)}`);
    for (let idx = 0; idx < 3; idx++) {
      const c = withContracts(MAXED, idx, true);
      const r64 = run(c, STAGE_MAP['6-4'].waves);
      const r15 = run(c, DUNGEON_MAP[15].waves);
      console.log(`觉醒闸门 满级队方向${idx}: 6-4 ${Math.round(r64.winRate * 100)}% / ${r64.avgTurns.toFixed(1)}；15 层 ${Math.round(r15.winRate * 100)}% / ${r15.avgTurns.toFixed(1)}`);
      expect(r64.winRate, `满级觉醒方向${idx} 6-4 胜率`).toBeLessThanOrEqual(0.95);
      expect(r15.winRate, `满级觉醒方向${idx} 15 层胜率`).toBeLessThanOrEqual(1);
    }
  });
});
