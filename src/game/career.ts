import type { GameData } from './store';
import { SPECIES_LIST } from '../data/species';
import { DUNGEON_FLOORS, STAGES } from '../data/stages';

/** 生涯统计只读视图（W4 D5 余量项）：不新增存档字段，全部由现有 GameData / GameStats 推导 */
export interface CareerStatsView {
  playerLevel: number;
  totalSummons: number;
  tenPulls: number;
  battlesWon: number;
  stageClearsTotal: number;
  stagesCleared: number;
  stagesTotal: number;
  dungeonClearsTotal: number;
  dungeonsCleared: number;
  dungeonsTotal: number;
  towerClearsTotal: number;
  bestTowerFloor: number;
  weeklyBestScore: number;
  runeUpgrades: number;
  runeEquips: number;
  starUps: number;
  maxStar: number;
  discoveredCount: number;
  speciesTotal: number;
  checkinDays: number;
  monsterCount: number;
  runeCount: number;
}

export function sumRecordValues(record: Record<string, number> | undefined): number {
  if (!record) return 0;
  let total = 0;
  for (const v of Object.values(record)) {
    if (typeof v === 'number' && Number.isFinite(v)) total += v;
  }
  return total;
}

export function careerStatsView(s: GameData): CareerStatsView {
  const stats = s.stats;
  return {
    playerLevel: s.player.level,
    totalSummons: stats.totalSummons ?? 0,
    tenPulls: stats.tenPulls ?? 0,
    battlesWon: stats.battlesWon ?? 0,
    stageClearsTotal: sumRecordValues(stats.stageClears),
    stagesCleared: s.clearedStages.length,
    stagesTotal: STAGES.length,
    dungeonClearsTotal: sumRecordValues(stats.dungeonClears),
    dungeonsCleared: s.clearedDungeonFloors.length,
    dungeonsTotal: DUNGEON_FLOORS.length,
    towerClearsTotal: sumRecordValues(stats.towerClears),
    bestTowerFloor: s.tower?.bestFloor ?? 0,
    weeklyBestScore: s.weekly?.bestScore ?? 0,
    runeUpgrades: stats.runeUpgrades ?? 0,
    runeEquips: stats.runeEquips ?? 0,
    starUps: stats.starUps ?? 0,
    maxStar: stats.maxStar ?? 0,
    discoveredCount: s.discovered.length,
    speciesTotal: SPECIES_LIST.length,
    checkinDays: s.checkin?.totalDays ?? 0,
    monsterCount: s.monsters.length,
    runeCount: s.runes.length,
  };
}
