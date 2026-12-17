import type { BattleUnitInput } from '../src/game/battle/types';
import type { SkillDef } from '../src/game/types';

export const BASIC: SkillDef = {
  id: 'basic',
  name: '攻击',
  desc: '造成100%攻击伤害',
  icon: 'sword',
  cooldown: 0,
  side: 'enemy',
  aoe: false,
  effects: [{ type: 'damage', scope: 'targets', mult: 1 }],
};

export function mkUnit(id: string, side: 'ally' | 'enemy', over: Partial<BattleUnitInput> = {}): BattleUnitInput {
  return {
    id,
    side,
    slot: 0,
    speciesId: 'chiyan',
    name: id,
    element: 'fire',
    star: 4,
    level: 10,
    maxHp: 2000,
    atk: 300,
    def: 100,
    spd: 100,
    critRate: 0,
    critDmg: 50,
    acc: 0,
    res: 0,
    lifesteal: 0,
    violentChance: 0,
    counterChance: 0,
    skills: [BASIC],
    ...over,
  };
}
