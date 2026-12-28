import type { EnemySpec, ResourceStageDef } from '../game/types';

const e = (speciesId: string, star: number, level: number, boss = false): EnemySpec => ({
  speciesId,
  star,
  level,
  boss,
});

/**
 * 资源本（P1 第一批，路线图 D4）：独立轻入口，复用扫荡逻辑；每日 5 次、每次 5 体力；
 * 只产金币 / 灵露 / 经验，不产符文与灵兽（不做成新的符文或狗粮出口）。
 * 每体力产出约束（tests/p1.test.ts 断言）：金币、灵兽经验、星契师经验均不超过秘境最高层（15 层）的每体力产出。
 */
export const RESOURCE_STAGE: ResourceStageDef = {
  id: 'gold',
  name: '资源本 · 星尘矿场',
  desc: '开采星尘矿脉换取金币与灵露。不产出符文与灵兽，每日限 5 次，适合缺金币或灵露时快速补给。',
  cost: 5,
  dailyLimit: 5,
  unlockStage: '1-4',
  waves: [[e('shuidi', 3, 5, true), e('huomiao', 3, 5), e('fengrong', 2, 5)]],
  gold: [1100, 1400],
  unitExp: 320,
  playerExp: 48,
  potionDrops: { small: [1, 2], mediumChance: 0.2, largeChance: 0.04 },
};

/**
 * 契约本（2026-12-28 星契契约 × 觉醒）：契约石的固定刷取入口，复用资源本扫荡逻辑；
 * 每日 3 次、每次 8 体力，每次固定掉落 1~2 枚契约石（不产符文与灵兽）。
 * 另：剧情副本第 2 章起按章节概率掉落契约石，第 2~6 章 BOSS 关首通各 +1（见 progression.storyStoneChance）。
 */
export const STONE_STAGE: ResourceStageDef = {
  id: 'stone',
  name: '契约本 · 星契祭坛',
  desc: '在星契祭坛凝聚星辉，获取签订星契契约与觉醒所需的契约石。不产出符文与灵兽，每日限 3 次，每次固定掉落 1~2 枚契约石。',
  cost: 8,
  dailyLimit: 3,
  unlockStage: '2-1',
  waves: [[e('rongyan', 3, 12, true), e('fengling', 3, 11), e('shuangjing', 3, 11)]],
  gold: [900, 1200],
  unitExp: 420,
  playerExp: 60,
  potionDrops: { small: [1, 2], mediumChance: 0.15, largeChance: 0.03 },
  contractStones: [1, 2],
};
