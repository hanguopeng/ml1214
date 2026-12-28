import type { EnemySpec } from '../game/types';
import { TOWER_MAX_FLOOR } from '../game/constants';
import { getSpecies } from './species';
import { towerFloorReward, type TowerFloorReward } from './tower';

export interface TowerFloorDef {
  floor: number;
  name: string;
  desc: string;
  boss: boolean;
  waves: EnemySpec[][];
  reward: TowerFloorReward;
}

const e = (speciesId: string, star: number, level: number, boss = false): EnemySpec => ({
  speciesId,
  star,
  level,
  boss,
});

const FLOOR_NAMES = [
  '试炼之门',
  '微风回廊',
  '苔石阶梯',
  '火种祭台',
  '熔岩守卫',
  '寒霜长廊',
  '雷纹石室',
  '暗影岔路',
  '星屑大厅',
  '风铃守卫',
  '赤晶矿道',
  '月影回廊',
  '冰晶溶洞',
  '烈焰熔炉',
  '熔核守卫',
  '星穹圣所',
  '暗夜钟楼',
  '光之试炼',
  '影之试炼',
  '双生守卫',
  '无光浅滩',
  '寂静星廊',
  '终焉星门',
  '龙眠之厅',
  '龙姬守卫',
  '王座前庭',
  '星渊回响',
  '魔童幻境',
  '终焉回廊',
  '塔顶 · 星渊之主',
];

const BOSS_SPECIES: Record<number, string> = {
  5: 'fengling',
  10: 'rongyan',
  15: 'chiyan',
  20: 'longji',
  25: 'canying',
  30: 'moyao',
};

const EARLY_POOL = ['fengrong', 'huomiao', 'shuidi', 'guangying', 'anmeiqiu', 'paopao', 'fengling', 'rongyan', 'lushui', 'guangtuan'];
const MID_POOL = ['rongyan', 'fengling', 'anye', 'guangtuan', 'shuangjing', 'huiguang', 'jifeng', 'yingren', 'linghua', 'qingya'];
const LATE_POOL = ['shuangjing', 'huiguang', 'jifeng', 'yingren', 'xuanjia', 'linghua', 'qingya', 'longji', 'qingluan', 'canying', 'yaoguang', 'moyao'];

const TIER_DESC = [
  '星塔底层的试炼回廊，适合检验队伍的基础配合。',
  '星塔中段的守卫愈发顽强，记得带上治疗与破甲。',
  '星塔高层的敌人攻守兼备，需要成型的套装与强化。',
  '星塔之巅的试炼，只有最完美的队伍才能登顶。',
];

function floorStar(floor: number): number {
  if (floor <= 5) return 3;
  if (floor <= 10) return 4;
  if (floor <= 25) return 5;
  return 6;
}

function floorLevel(floor: number): number {
  if (floor <= 5) return 2 + (floor - 1) * 2; // 3★ Lv.2 ~ Lv.10
  if (floor <= 10) return Math.round(8 + (floor - 6) * 1.5); // 4★ Lv.8 ~ Lv.14
  if (floor <= 15) return 16 + (floor - 11) * 2; // 5★ Lv.16 ~ Lv.24
  if (floor <= 20) return 24; // 5★ Lv.24
  if (floor <= 25) return 25; // 5★ Lv.25
  return 25 + (floor - 25); // 6★ Lv.26 ~ Lv.30
}

/** 塔顶（第 30 层）固定三波阵容：双 BOSS 组合，毕业队约 65% 胜率 */
const TOP_FLOOR_WAVES: EnemySpec[][] = [
  [e('shuangjing', 6, 28), e('huiguang', 6, 28), e('jifeng', 6, 28)],
  [e('moyao', 6, 28, true), e('yingren', 6, 27), e('qingya', 6, 27)],
  [e('canying', 6, 27, true), e('longji', 6, 27)],
];

/** 试玩修复 P0-1：高层星塔压回合（hp 降血、atk 补偿攻击保持难度），低层 1~19 不变 */
function towerScale(waves: EnemySpec[][], hp: number, atk: number): EnemySpec[][] {
  return waves.map((wave) =>
    wave.map((x) => ({ ...x, hpScale: (x.hpScale ?? 1) * hp, atkScale: (x.atkScale ?? 1) * atk }))
  );
}

function buildWaves(floor: number): EnemySpec[][] {
  if (floor === TOWER_MAX_FLOOR) {
    return towerScale(
      TOP_FLOOR_WAVES.map((wave) => wave.map((x) => ({ ...x }))),
      0.6,
      1.25
    );
  }
  const star = floorStar(floor);
  const level = floorLevel(floor);
  const pool = floor <= 8 ? EARLY_POOL : floor <= 18 ? MID_POOL : LATE_POOL;
  // 7 与池长（10 / 12）互质：同一层不同波次、不同站位的物种不重复
  const pick = (k: number) => pool[(floor * 3 + k * 7) % pool.length];
  const isBoss = floor % 5 === 0;
  const waves: EnemySpec[][] = [];
  for (let w = 0; w < 2; w++) {
    const last = w === 1;
    if (isBoss && last) {
      const bossSp = BOSS_SPECIES[floor] ?? 'moyao';
      const row: EnemySpec[] = [e(bossSp, star, level, true)];
      for (let i = 0; i < 2; i++) {
        let sp = pick(w * 3 + i + 1);
        if (sp === bossSp) sp = pool[(pool.indexOf(sp) + 1) % pool.length];
        row.push(e(sp, star, Math.max(1, level - 1)));
      }
      waves.push(row);
    } else {
      const count = floor <= 5 ? 2 : 3;
      const row: EnemySpec[] = [];
      for (let i = 0; i < count; i++) row.push(e(pick(w * 3 + i), star, level));
      waves.push(row);
    }
  }
  if (floor >= 20) {
    const atk = floor >= 25 && floor < TOWER_MAX_FLOOR ? 1.35 : 1.25;
    return towerScale(waves, 0.6, atk);
  }
  return waves;
}

function buildFloor(floor: number): TowerFloorDef {
  const boss = floor % 5 === 0;
  const bossSp = BOSS_SPECIES[floor];
  const desc = boss
    ? `第 ${floor} 层守卫「${getSpecies(bossSp).name}」镇守于此，击败它才能继续向上攀登。`
    : TIER_DESC[Math.min(3, Math.floor((floor - 1) / 8))];
  return {
    floor,
    name: FLOOR_NAMES[floor - 1] ?? `第${floor}层`,
    desc,
    boss,
    waves: buildWaves(floor),
    reward: towerFloorReward(floor),
  };
}

export const TOWER_FLOORS: TowerFloorDef[] = Array.from({ length: TOWER_MAX_FLOOR }, (_, i) => buildFloor(i + 1));

export const TOWER_FLOOR_MAP: Record<number, TowerFloorDef> = Object.fromEntries(
  TOWER_FLOORS.map((f) => [f.floor, f])
);

export function getTowerFloor(floor: number): TowerFloorDef | undefined {
  return TOWER_FLOOR_MAP[floor];
}
