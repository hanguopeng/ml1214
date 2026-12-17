import type { Element, EnemySpec, SkillDef, SkillIcon, SkillSide, StatusId } from '../types';

export interface BattleStatus {
  id: StatusId;
  turns: number;
  value: number;
  /** 在本回合内新获得，回合结束时不扣回合数 */
  fresh: boolean;
  sourceId: string;
}

export interface BattleUnit {
  id: string;
  side: 'ally' | 'enemy';
  slot: number;
  speciesId: string;
  name: string;
  element: Element;
  star: number;
  level: number;
  isBoss?: boolean;
  sourceMonsterId?: string;
  maxHp: number;
  hp: number;
  atk: number;
  def: number;
  spd: number;
  critRate: number;
  critDmg: number;
  acc: number;
  res: number;
  lifesteal: number;
  violentChance: number;
  counterChance: number;
  atb: number;
  alive: boolean;
  statuses: Partial<Record<StatusId, BattleStatus>>;
  /** 各技能剩余冷却回合数（0 表示可用；跨波次保留） */
  cooldowns: number[];
  skills: SkillDef[];
}

export type BattleUnitInput = Omit<
  BattleUnit,
  'hp' | 'atb' | 'alive' | 'statuses' | 'cooldowns'
>;

export interface BattleConfig {
  allies: BattleUnitInput[];
  waves: BattleUnitInput[][];
  seed?: number;
}

export interface WaveStartEnemy {
  id: string;
  speciesId: string;
  name: string;
  element: Element;
  star: number;
  level: number;
  isBoss?: boolean;
}

export type Advantage = 'up' | 'down' | 'none';

export type BattleEvent =
  | { type: 'waveStart'; wave: number; totalWaves: number; boss: boolean; enemies: WaveStartEnemy[] }
  | { type: 'waveClear'; wave: number }
  | { type: 'battleEnd'; victory: boolean; turns: number }
  | { type: 'turnStart'; unitId: string }
  | { type: 'skipTurn'; unitId: string; reason: 'STUN' | 'FREEZE' }
  | { type: 'dot'; unitId: string; status: StatusId; amount: number; hpAfter: number; killed: boolean }
  | {
      type: 'skill';
      actorId: string;
      skillIndex: number;
      skillName: string;
      icon: SkillIcon;
      side: SkillSide;
      aoe: boolean;
      targetIds: string[];
      element: Element;
      counter?: boolean;
    }
  | {
      type: 'damage';
      targetId: string;
      sourceId: string;
      amount: number;
      hpAfter: number;
      shieldAfter: number;
      crit: boolean;
      advantage: Advantage;
      absorbed: number;
      killed: boolean;
      element: Element;
    }
  | { type: 'heal'; targetId: string; sourceId: string; amount: number; hpAfter: number }
  | { type: 'shield'; targetId: string; amount: number; turns: number }
  | { type: 'status'; targetId: string; status: StatusId; turns: number; applied: boolean; sourceId: string }
  | { type: 'statusExpire'; targetId: string; status: StatusId }
  | { type: 'cleanse'; targetId: string; removed: StatusId[] }
  | { type: 'strip'; targetId: string; removed: StatusId[] }
  | { type: 'atb'; targetId: string; delta: number; atbAfter: number; applied: boolean }
  | { type: 'death'; unitId: string }
  | { type: 'extraTurn'; unitId: string };

export interface TurnResult {
  actorId: string | null;
  events: BattleEvent[];
}

export interface AutoAction {
  skillIndex: number;
  targetIds: string[];
}

/** 结算面板使用的我方单位战斗统计 */
export interface BattleStatLine {
  unitId: string;
  speciesId: string;
  name: string;
  damage: number;
  healing: number;
  taken: number;
}

export interface EnemyWaveInput {
  specs: EnemySpec[];
}
