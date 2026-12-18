import type { BattleMode, EnemySpec } from '../types';
import { DUNGEON_MAP, STAGE_MAP } from '../../data/stages';
import { getTowerFloor } from '../../data/towerFloors';
import { weeklyWaves } from '../../data/tower';
import { WEEKLY_MAX_TURNS } from '../constants';

export type BattleThemeName = 'meadow' | 'volcano' | 'temple' | 'cave';

/** 战斗定义注册表：故事 / 秘境 / 爬塔 / 周常计分关统一从这里取波次与消耗 */
export interface BattleDef {
  mode: BattleMode;
  id: string;
  name: string;
  theme: BattleThemeName;
  /** 挑战消耗体力（爬塔与周常为 0） */
  cost: number;
  waves: EnemySpec[][];
  /** 限时行动次数（周常计分关 = WEEKLY_MAX_TURNS） */
  maxActions?: number;
  /** 计分模式：不要求击败 BOSS，按伤害得分结算 */
  scoreMode?: boolean;
}

export function getBattleDef(mode: BattleMode, id: string): BattleDef | null {
  if (mode === 'story') {
    const st = STAGE_MAP[id];
    if (!st) return null;
    return { mode, id, name: `${st.id} ${st.name}`, theme: st.theme, cost: st.cost, waves: st.waves };
  }
  if (mode === 'dungeon') {
    const fl = DUNGEON_MAP[Number(id)];
    if (!fl) return null;
    return { mode, id: String(fl.floor), name: fl.name, theme: fl.theme, cost: fl.cost, waves: fl.waves };
  }
  if (mode === 'tower') {
    const tf = getTowerFloor(Number(id));
    if (!tf) return null;
    return {
      mode,
      id: String(tf.floor),
      name: `星塔 ${tf.floor} 层 · ${tf.name}`,
      theme: 'temple',
      cost: 0,
      waves: tf.waves,
    };
  }
  if (mode === 'weekly') {
    return {
      mode,
      id: 'weekly',
      name: '塔顶周常 · 星渊魔童',
      theme: 'temple',
      cost: 0,
      waves: weeklyWaves(),
      maxActions: WEEKLY_MAX_TURNS,
      scoreMode: true,
    };
  }
  return null;
}
