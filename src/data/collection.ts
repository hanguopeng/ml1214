import type { CollectionMilestoneDef } from '../game/types';

/** 图鉴收集里程碑：按已发现灵兽种数领取一次性奖励 */
export const COLLECTION_MILESTONES: CollectionMilestoneDef[] = [
  {
    id: 'c_5',
    need: 5,
    title: '初识星契',
    desc: '发现 5 种灵兽',
    reward: { gold: 3000, potionSmall: 3 },
    icon: 'eye',
  },
  {
    id: 'c_10',
    need: 10,
    title: '图鉴入门',
    desc: '发现 10 种灵兽',
    reward: { gems: 150, scrolls: 2 },
    icon: 'book',
  },
  {
    id: 'c_15',
    need: 15,
    title: '灵兽收藏家',
    desc: '发现 15 种灵兽',
    reward: { gems: 250, potionMedium: 3 },
    icon: 'star',
  },
  {
    id: 'c_20',
    need: 20,
    title: '灵兽学者',
    desc: '发现 20 种灵兽',
    reward: { gems: 400, scrolls: 5 },
    icon: 'crown',
  },
  {
    id: 'c_25',
    need: 25,
    title: '星契图鉴大师',
    desc: '发现 25 种灵兽',
    reward: { gems: 800, scrolls: 10, potionLarge: 3 },
    icon: 'crown',
  },
  {
    id: 'c_29',
    need: 29,
    title: '星契全图鉴',
    desc: '发现全部 29 种灵兽',
    reward: { gems: 1200, scrolls: 15, potionLarge: 5 },
    icon: 'crown',
  },
];

export const COLLECTION_MILESTONE_MAP: Record<string, CollectionMilestoneDef> = Object.fromEntries(
  COLLECTION_MILESTONES.map((m) => [m.id, m])
);
