import type { EnemySpec } from '../game/types';

/** 爬塔单层奖励（不产符文；每周每层只发一次，周重置） */
export interface TowerFloorReward {
  gold: number;
  runeDust: number;
  potionSmall: number;
  potionMedium: number;
  potionLarge: number;
  playerExp: number;
  unitExp: number;
}

/**
 * 第 floor 层的奖励（1~30）。
 * 说明：本文件保持轻量（只含奖励公式与周常定义），会被 store 打进首屏包；
 * 30 层敌人波次等重数据在 `towerFloors.ts`，只由懒加载页面 / 战斗定义使用。
 */
export function towerFloorReward(floor: number): TowerFloorReward {
  const f = Math.max(1, Math.min(30, Math.floor(floor)));
  const boss = f % 5 === 0;
  const mul = boss ? 1.5 : 1;
  return {
    gold: Math.round((700 + f * 220) * mul),
    runeDust: Math.round((5 + f * 1.5) * mul),
    potionSmall: 1 + Math.floor(f / 6),
    potionMedium: f >= 5 ? 1 + Math.floor((f - 5) / 8) : 0,
    potionLarge: f >= 15 ? 1 + Math.floor((f - 15) / 10) : 0,
    playerExp: 20 + f * 6,
    unitExp: 120 + f * 60,
  };
}

// ============ 塔顶周常计分关 ============

export interface WeeklyTierDef {
  score: number;
  label: string;
  reward: {
    gold?: number;
    runeDust?: number;
    potionSmall?: number;
    potionMedium?: number;
    potionLarge?: number;
  };
}

/** 周常计分档位：按本周最高得分自动发放，周重置 */
export const WEEKLY_SCORE_TIERS: WeeklyTierDef[] = [
  { score: 6000, label: '一档 · 星尘', reward: { gold: 3000, potionSmall: 3 } },
  { score: 15000, label: '二档 · 星辉', reward: { gold: 5000, runeDust: 20 } },
  { score: 30000, label: '三档 · 星耀', reward: { gold: 8000, runeDust: 40, potionMedium: 2 } },
  { score: 50000, label: '四档 · 星渊', reward: { gold: 12000, runeDust: 60, potionLarge: 1 } },
];

/** 周常计分 BOSS：单 BOSS 高血量（hpScale 4 → 约 5.9 万生命），8 回合限时内尽量输出 */
export const WEEKLY_BOSS: EnemySpec = {
  speciesId: 'moyao',
  star: 6,
  level: 28,
  boss: true,
  name: '周常首领·星渊魔童',
  hpScale: 3.8,
};

export function weeklyWaves(): EnemySpec[][] {
  return [[{ ...WEEKLY_BOSS }]];
}
