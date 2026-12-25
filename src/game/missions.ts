import type { AchievementDef, DailyCounters, GameStats, MissionDef } from './types';

export function missionProgress(mission: MissionDef, stats: GameStats): number {
  const m = mission.metric;
  if (m.startsWith('stage:')) return stats.stageClears[m.slice(6)] ?? 0;
  if (m.startsWith('dungeon:')) return stats.dungeonClears[m.slice(8)] ?? 0;
  switch (m) {
    case 'totalSummons':
      return stats.totalSummons;
    case 'tenPulls':
      return stats.tenPulls;
    case 'runeUpgrades':
      return stats.runeUpgrades;
    case 'runeEquips':
      return stats.runeEquips ?? 0;
    case 'teamEdits':
      return stats.teamEdits ?? 0;
    case 'starUps':
      return stats.starUps;
    case 'maxStar':
      return stats.maxStar;
    case 'battlesWon':
      return stats.battlesWon;
    default:
      return 0;
  }
}

export function isMissionComplete(mission: MissionDef, stats: GameStats): boolean {
  return missionProgress(mission, stats) >= mission.target;
}

/** 每日任务进度：读取当日计数器 */
export function dailyMissionProgress(metric: string, counters: DailyCounters): number {
  switch (metric) {
    case 'dailyBattles':
      return counters.battlesWon;
    case 'dailySummons':
      return counters.summons;
    case 'dailyRuneUpgrades':
      return counters.runeUpgrades;
    case 'dailyDungeonClears':
      return counters.dungeonClears;
    default:
      return 0;
  }
}

export interface AchievementContext {
  stats: GameStats;
  discovered: string[];
  clearedStages: string[];
  clearedDungeonFloors: number[];
}

/** 成就进度：在任务指标基础上增加图鉴 / 关卡 / 秘境层数等收集类指标 */
export function achievementProgress(def: AchievementDef, ctx: AchievementContext): number {
  switch (def.metric) {
    case 'discovered':
      return ctx.discovered.length;
    case 'stagesCleared':
      return ctx.clearedStages.length;
    case 'floorsCleared':
      return ctx.clearedDungeonFloors.length;
    default:
      return missionProgress(def, ctx.stats);
  }
}
