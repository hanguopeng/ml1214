import { describe, it, expect } from 'vitest';
import { SPECIES_LIST, SPECIES_MAP, SUMMON_POOL } from '../src/data/species';
import { CHAPTERS, STAGES, STORY_RUNE_SETS, DUNGEON_FLOORS, previewEnemies } from '../src/data/stages';
import { RUNE_SETS, RUNE_SET_ORDER } from '../src/data/runes';
import { SHIELD_MAX_HP_RATIO } from '../src/game/constants';
import { mulberry32 } from '../src/game/rng';
import { generateRune, upgradeRuneOnce } from '../src/game/runes';
import type { Monster, Role, Rune, RuneSetId, SetBonus } from '../src/game/types';
import { buildAllyUnits, buildEnemyWaves } from '../src/game/battle/units';
import { simulateBattle } from '../src/game/battle/simulate';

const NEW_SPECIES_IDS = ['yaoguang', 'canying', 'xuanjia', 'linghua', 'qingya', 'paopao', 'kunpeng', 'yanjia', 'tianma', 'shuita'];
const NEW_RUNE_SETS: RuneSetId[] = ['breaker', 'aegis'];

const EFFECT_TYPES = ['damage', 'heal', 'shield', 'status', 'strip', 'atb', 'cleanse'];
const SCOPES = ['targets', 'allEnemies', 'allAllies', 'otherAllies', 'self', 'randomEnemy', 'lowestAlly'];
const STATUSES = [
  'ATK_UP',
  'DEF_UP',
  'SPD_UP',
  'CRIT_UP',
  'SHIELD',
  'ATK_DOWN',
  'DEF_DOWN',
  'SPD_DOWN',
  'STUN',
  'FREEZE',
  'BURN',
  'POISON',
];
const ICONS = [
  'sword',
  'claw',
  'flame',
  'frost',
  'wind',
  'light',
  'dark',
  'heal',
  'shield',
  'buff',
  'debuff',
  'star',
  'bolt',
  'poison',
  'moon',
  'drop',
  'song',
  'boom',
  'eye',
];

describe('内容数据完整性', () => {
  it('灵兽数据完整且合法', () => {
    expect(SPECIES_LIST).toHaveLength(29);
    const ids = SPECIES_LIST.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);

    const skillIds: string[] = [];
    for (const sp of SPECIES_LIST) {
      expect(SPECIES_MAP[sp.id]).toBe(sp);
      expect(sp.skills.length).toBeGreaterThanOrEqual(2);
      expect(sp.skills[0].cooldown).toBe(0);
      expect(sp.skills.some((sk) => sk.cooldown > 0)).toBe(true);
      for (const sk of sp.skills) {
        skillIds.push(sk.id);
        expect(sk.cooldown).toBeGreaterThanOrEqual(0);
        expect(ICONS).toContain(sk.icon);
        expect(sk.effects.length).toBeGreaterThan(0);
        for (const eff of sk.effects) {
          expect(EFFECT_TYPES).toContain(eff.type);
          expect(SCOPES).toContain(eff.scope);
          if (eff.type === 'status') {
            expect(STATUSES).toContain(eff.status);
            expect(eff.chance).toBeGreaterThanOrEqual(0);
            expect(eff.chance).toBeLessThanOrEqual(1);
          }
        }
      }
    }
    expect(new Set(skillIds).size).toBe(skillIds.length);
  });

  it('召唤池按稀有度划分且非空', () => {
    for (const rarity of [5, 4, 3, 2]) {
      const pool = SUMMON_POOL[rarity];
      expect(Array.isArray(pool)).toBe(true);
      expect(pool.length).toBeGreaterThan(0);
      for (const id of pool) {
        expect(SPECIES_MAP[id]).toBeDefined();
        expect(SPECIES_MAP[id].baseStar).toBe(rarity);
      }
    }
  });

  it('故事章节与关卡结构合法', () => {
    expect(CHAPTERS.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
    const stageIds: string[] = [];
    for (const ch of CHAPTERS) {
      expect(ch.stages).toHaveLength(4);
      ch.stages.forEach((st, i) => {
        expect(st.chapter).toBe(ch.id);
        expect(st.index).toBe(i + 1);
        expect(st.id).toBe(`${ch.id}-${i + 1}`);
        stageIds.push(st.id);
        expect(st.waves.length).toBeGreaterThanOrEqual(1);
        for (const wave of st.waves) {
          expect(wave.length).toBeGreaterThan(0);
          for (const en of wave) {
            expect(SPECIES_MAP[en.speciesId]).toBeDefined();
          }
        }
      });
      const lastStage = ch.stages[ch.stages.length - 1];
      const lastWave = lastStage.waves[lastStage.waves.length - 1];
      expect(lastWave.some((en) => en.boss)).toBe(true);
    }
    expect(new Set(stageIds).size).toBe(stageIds.length);
    expect(STAGES).toHaveLength(24);
  });

  it('故事章节掉落套装覆盖完整且合法', () => {
    for (const ch of CHAPTERS) {
      const sets = STORY_RUNE_SETS[ch.id];
      expect(Array.isArray(sets)).toBe(true);
      expect(sets.length).toBeGreaterThan(0);
      for (const sid of sets) {
        expect(Object.prototype.hasOwnProperty.call(RUNE_SETS, sid)).toBe(true);
      }
    }
  });

  it('故事关灵兽掉率：普通关 5%，BOSS 关 10%', () => {
    let bossCount = 0;
    for (const st of STAGES) {
      const boss = st.waves.some((w) => w.some((e) => e.boss));
      if (boss) bossCount++;
      expect(st.fodderDrops.length, `${st.id} 应配置灵兽掉落`).toBeGreaterThan(0);
      expect(st.fodderChance, `${st.id} 灵兽掉率`).toBe(boss ? 0.1 : 0.05);
    }
    expect(bossCount).toBe(6);
  });

  it('关卡出场怪物预览跨波次按物种去重并保留最强规格与 BOSS 标记', () => {
    const p11 = previewEnemies(STAGES.find((s) => s.id === '1-1')!.waves);
    expect(p11.map((e) => e.speciesId)).toEqual(['fengrong', 'huomiao', 'guangying']);
    expect(p11[0]).toMatchObject({ star: 2, level: 2, boss: false });

    const p14 = previewEnemies(STAGES.find((s) => s.id === '1-4')!.waves);
    expect(p14.map((e) => e.speciesId)).toEqual(['fengrong', 'guangying', 'fengling']);
    expect(p14.find((e) => e.speciesId === 'fengling')).toMatchObject({ star: 3, level: 8, boss: true });
    expect(p14.find((e) => e.speciesId === 'fengrong')).toMatchObject({ star: 2, level: 6, boss: false });

    const synth = previewEnemies([
      [{ speciesId: 'x', star: 2, level: 1 }, { speciesId: 'y', star: 3, level: 5, boss: true }],
      [{ speciesId: 'x', star: 3, level: 2 }, { speciesId: 'y', star: 4, level: 2 }],
    ]);
    expect(synth.find((e) => e.speciesId === 'x')).toMatchObject({ star: 3, level: 2, boss: false });
    expect(synth.find((e) => e.speciesId === 'y')).toMatchObject({ star: 4, level: 2, boss: true });
  });

  it('护盾技能系数与技能描述一致，并标注 50% 生命上限', () => {
    const expected: Record<string, [number, number | null]> = {
      longji_s2: [0.09, 0.28],
      yaoguang_s2: [0.09, 0.25],
      shuangjing_s2: [0.15, 0.5],
      xuanjia_s3: [0.1, 0.35],
      linghua_s2: [0.05, 0.25],
      rongyan_s2: [0.12, 0.25],
      guangtuan_s2: [0.1, 0.3],
      paopao_s2: [0.09, null],
      yanjia_s2: [0.12, 0.2],
    };
    const seen = new Set<string>();
    for (const sp of SPECIES_LIST) {
      for (const sk of sp.skills) {
        const eff = sk.effects.find((e) => e.type === 'shield');
        if (!eff || eff.type !== 'shield') continue;
        const spec = expected[sk.id];
        expect(spec, `未登记的护盾技能 ${sk.id}`).toBeDefined();
        const hp = eff.hpPct ?? 0;
        const atk = eff.atkPct ?? null;
        expect(hp).toBe(spec[0]);
        expect(atk).toBe(spec[1]);
        expect(sk.desc, `${sk.id} 描述生命系数`).toContain(`自身${Math.round(hp * 100)}%生命`);
        if (atk != null) {
          expect(sk.desc, `${sk.id} 描述攻击系数`).toContain(`+${Math.round(atk * 100)}%攻击`);
        }
        expect(sk.desc, `${sk.id} 描述应标注护盾上限`).toContain(
          `上限为目标生命${Math.round(SHIELD_MAX_HP_RATIO * 100)}%`
        );
        seen.add(sk.id);
      }
    }
    expect(seen.size).toBe(Object.keys(expected).length);
  });

  it('符文秘境层数、套装与星级权重合法', () => {
    expect(DUNGEON_FLOORS.map((f) => f.floor)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    const names = DUNGEON_FLOORS.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
    for (const f of DUNGEON_FLOORS) {
      expect(f.waves.length).toBeGreaterThanOrEqual(1);
      for (const wave of f.waves) {
        for (const en of wave) {
          expect(SPECIES_MAP[en.speciesId]).toBeDefined();
        }
      }
      expect(f.sets.length).toBeGreaterThan(0);
      for (const sid of f.sets) {
        expect(Object.prototype.hasOwnProperty.call(RUNE_SETS, sid)).toBe(true);
      }
      const keys = Object.keys(f.gradeWeights).map(Number);
      expect(keys.length).toBeGreaterThan(0);
      for (const k of keys) {
        expect(k).toBeGreaterThanOrEqual(1);
        expect(k).toBeLessThanOrEqual(6);
        expect(f.gradeWeights[k]).toBeGreaterThan(0);
      }
    }
  });

  it('新灵兽都已编入关卡或秘境敌人阵容', () => {
    const used = new Set<string>();
    for (const st of STAGES) {
      for (const wave of st.waves) for (const en of wave) used.add(en.speciesId);
    }
    for (const f of DUNGEON_FLOORS) {
      for (const wave of f.waves) for (const en of wave) used.add(en.speciesId);
    }
    for (const id of NEW_SPECIES_IDS) {
      expect(SPECIES_MAP[id]).toBeDefined();
      expect(used.has(id)).toBe(true);
    }
  });

  it('新符文套装：仅在第 6 章掉落、不进秘境，且只使用 SetBonus 现有字段', () => {
    const allowed: (keyof SetBonus)[] = [
      'atkPct',
      'hpPct',
      'defPct',
      'spdPct',
      'critRate',
      'critDmg',
      'acc',
      'res',
      'lifesteal',
      'violentChance',
      'counterChance',
    ];
    for (const sid of NEW_RUNE_SETS) {
      const def = RUNE_SETS[sid];
      expect(def, `缺少符文套装 ${sid}`).toBeDefined();
      expect(RUNE_SET_ORDER).toContain(sid);
      const bonuses = [def.two.bonus, def.four?.bonus].filter(Boolean) as SetBonus[];
      expect(bonuses.length).toBe(2);
      for (const b of bonuses) {
        const keys = Object.keys(b);
        expect(keys.length).toBeGreaterThan(0);
        for (const k of keys) {
          expect(allowed, `${sid} 使用了未允许的字段 ${k}`).toContain(k as keyof SetBonus);
          expect(b[k as keyof SetBonus]).toBeGreaterThan(0);
        }
      }
      // 避开秘境 1~11 层（当前秘境全部楼层均不掉落新套装）
      for (const f of DUNGEON_FLOORS) {
        expect(f.sets, `秘境第 ${f.floor} 层不应掉落 ${sid}`).not.toContain(sid);
      }
      // 第 6 章故事关必须掉落
      expect(STORY_RUNE_SETS[6]).toContain(sid);
    }
    // 秘境 1~11 层维持原有 9 套掉落池（固定种子冒烟不受影响）
    const oldSets = RUNE_SET_ORDER.filter((s) => !NEW_RUNE_SETS.includes(s));
    expect(oldSets).toHaveLength(9);
    for (const f of DUNGEON_FLOORS.filter((x) => x.floor <= 11)) {
      for (const sid of f.sets) expect(oldSets).toContain(sid as RuneSetId);
    }
  });
});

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
    let r = generateRune(sets[slot - 1], slot, grade, rng, `content_${seed}_${runeSeq++}`);
    for (let i = 0; i < level; i++) {
      const res = upgradeRuneOnce(r, rng);
      if (res) r = res.rune;
    }
    runes.push(r);
  }
  return runes;
}

function makeTeam(
  specs: { id: string; speciesId: string; star: number; level: number; grade?: number; runeLevel?: number }[],
  seed = 1
): { monsters: Monster[]; runes: Rune[] } {
  const monsters: Monster[] = [];
  const runes: Rune[] = [];
  let i = 0;
  for (const sp of specs) {
    const species = SPECIES_MAP[sp.speciesId];
    const rs = sp.grade ? makeRunesFor(species.role, sp.grade, sp.runeLevel ?? 0, seed + i * 17) : [];
    const m: Monster = { id: sp.id, speciesId: sp.speciesId, star: sp.star, level: sp.level, exp: 0, runes: {}, locked: false, createdAt: 0 };
    for (const r of rs) {
      r.equippedBy = sp.id;
      m.runes[r.slot] = r.id;
    }
    monsters.push(m);
    runes.push(...rs);
    i++;
  }
  return { monsters, runes };
}

function fixedWinRate(
  team: { monsters: Monster[]; runes: Rune[] },
  waves: ReturnType<typeof buildEnemyWaves>,
  trials = 10
): number {
  let wins = 0;
  for (let i = 0; i < trials; i++) {
    const allies = buildAllyUnits(team.monsters, team.runes);
    const res = simulateBattle({ allies, waves, seed: 1000 + i * 7919 });
    if (res.victory) wins++;
  }
  return wins / trials;
}

describe('新内容平衡冒烟（固定种子）', () => {
  it('毕业队能稳定通关 4-1、6-1 与秘境第 11 层，但面对 5-4、6-4 与第 15 层并非必胜', () => {
    const team = makeTeam(
      [
        { id: 'jiuwei', speciesId: 'jiuwei', star: 6, level: 28, grade: 5, runeLevel: 9 },
        { id: 'longji', speciesId: 'longji', star: 6, level: 26, grade: 5, runeLevel: 9 },
        { id: 'huiguang', speciesId: 'huiguang', star: 5, level: 25, grade: 5, runeLevel: 9 },
        { id: 'moyao', speciesId: 'moyao', star: 6, level: 26, grade: 5, runeLevel: 9 },
      ],
      1
    );
    const stage41 = STAGES.find((s) => s.id === '4-1');
    const stage54 = STAGES.find((s) => s.id === '5-4');
    const stage61 = STAGES.find((s) => s.id === '6-1');
    const stage62 = STAGES.find((s) => s.id === '6-2');
    const stage63 = STAGES.find((s) => s.id === '6-3');
    const stage64 = STAGES.find((s) => s.id === '6-4');
    const floor11 = DUNGEON_FLOORS.find((f) => f.floor === 11);
    const floor15 = DUNGEON_FLOORS.find((f) => f.floor === 15);
    expect(stage41).toBeDefined();
    expect(stage54).toBeDefined();
    expect(stage61 && stage62 && stage63 && stage64).toBeDefined();
    expect(floor11).toBeDefined();
    expect(floor15).toBeDefined();

    const r41 = fixedWinRate(team, buildEnemyWaves(stage41!.waves), 10);
    const r54 = fixedWinRate(team, buildEnemyWaves(stage54!.waves), 10);
    const r61 = fixedWinRate(team, buildEnemyWaves(stage61!.waves), 10);
    const r62 = fixedWinRate(team, buildEnemyWaves(stage62!.waves), 10);
    const r63 = fixedWinRate(team, buildEnemyWaves(stage63!.waves), 10);
    const r64 = fixedWinRate(team, buildEnemyWaves(stage64!.waves), 10);
    const f11 = fixedWinRate(team, buildEnemyWaves(floor11!.waves), 10);
    const f15 = fixedWinRate(team, buildEnemyWaves(floor15!.waves), 10);
    console.log(
      `平衡冒烟：4-1 ${Math.round(r41 * 100)}%，5-4 ${Math.round(r54 * 100)}%，6-1 ${Math.round(r61 * 100)}%，6-2 ${Math.round(r62 * 100)}%，6-3 ${Math.round(r63 * 100)}%，6-4 ${Math.round(r64 * 100)}%，11层 ${Math.round(f11 * 100)}%，15层 ${Math.round(f15 * 100)}%`
    );

    expect(r41).toBeGreaterThanOrEqual(0.6);
    expect(f11).toBeGreaterThanOrEqual(0.6);
    expect(r54).toBeLessThanOrEqual(0.95);
    expect(f15).toBeLessThanOrEqual(0.95);
    // 第 6 章：6-1 稳定、6-2 大概率、6-3 需练度、6-4 BOSS 并非必胜（难度逐关递增）
    expect(r61).toBeGreaterThanOrEqual(0.6);
    expect(r62).toBeGreaterThanOrEqual(0.4);
    expect(r63).toBeLessThanOrEqual(0.6);
    expect(r64).toBeLessThanOrEqual(0.5);
    expect(r64).toBeLessThanOrEqual(r63);
  });
});
