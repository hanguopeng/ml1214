import type { MissionDef } from '../game/types';

/**
 * 每日任务：进度来自 DailyState.counters（每日零点后自动重置，需当日重新领取）。
 * metric 前缀 daily*，由 dailyMissionProgress 解析。
 */
export const DAILY_MISSIONS: MissionDef[] = [
  {
    id: 'd_battle1',
    title: '每日首胜',
    desc: '今日赢得 1 场战斗（关卡、秘境、扫荡均计入）',
    metric: 'dailyBattles',
    target: 1,
    reward: { gold: 2000, potionSmall: 2 },
    icon: 'sword',
  },
  {
    id: 'd_battle3',
    title: '每日三胜',
    desc: '今日累计赢得 3 场战斗',
    metric: 'dailyBattles',
    target: 3,
    reward: { gold: 5000, potionMedium: 1 },
    icon: 'crown',
  },
  {
    id: 'd_summon1',
    title: '每日召唤',
    desc: '今日进行 1 次灵兽召唤',
    metric: 'dailySummons',
    target: 1,
    reward: { gold: 1500 },
    icon: 'star',
  },
  {
    id: 'd_rune1',
    title: '每日强化',
    desc: '今日强化任意符文 1 次',
    metric: 'dailyRuneUpgrades',
    target: 1,
    reward: { gold: 3000 },
    icon: 'rune',
  },
  {
    id: 'd_dungeon1',
    title: '每日秘境',
    desc: '今日通关 1 次符文秘境',
    metric: 'dailyDungeonClears',
    target: 1,
    reward: { gems: 30, potionSmall: 2 },
    icon: 'rune',
  },
];

export const DAILY_MISSION_MAP: Record<string, MissionDef> = Object.fromEntries(
  DAILY_MISSIONS.map((m) => [m.id, m])
);
