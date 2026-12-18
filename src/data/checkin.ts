import type { PixelIconName } from '../game/types';

/** 7 日累计签到单日奖励（只发体力 / 灵露 / 金币；第 5~7 天含符文粉尘；不发卷轴 / 钻石） */
export interface CheckinReward {
  day: number;
  icon: PixelIconName;
  reward: {
    stamina?: number;
    gold?: number;
    potionSmall?: number;
    potionMedium?: number;
    potionLarge?: number;
    runeDust?: number;
  };
}

export const CHECKIN_REWARDS: CheckinReward[] = [
  { day: 1, icon: 'gold', reward: { gold: 3000, potionSmall: 3 } },
  { day: 2, icon: 'stamina', reward: { stamina: 30, potionSmall: 3 } },
  { day: 3, icon: 'potion', reward: { gold: 5000, potionMedium: 2 } },
  { day: 4, icon: 'stamina', reward: { stamina: 40, potionSmall: 5 } },
  { day: 5, icon: 'rune', reward: { runeDust: 20, potionMedium: 2 } },
  { day: 6, icon: 'gold', reward: { gold: 8000, runeDust: 30 } },
  { day: 7, icon: 'crown', reward: { stamina: 60, potionLarge: 1, runeDust: 50 } },
];
