import { describe, expect, it } from 'vitest';
import { CHAPTERS, DUNGEON_FLOORS, STAGES } from '../src/data/stages';
import { WEEKLY_SCORE_TIERS, towerFloorReward } from '../src/data/tower';

/**
 * 体验与系统优化（2026-12-25）：星塔 / 秘境 / 主线 / 周常奖励对齐守卫。
 * 目标（试玩报告 P0-2 收尾）：越难的层数 / 关卡奖励不倒退；BOSS 层与周常档位有明确溢价；
 * 卡关时刷塔 / 秘境 / 扫荡拿到的资源与下一道墙的缺口保持同一量级。
 */
describe('奖励对齐守卫', () => {
  it('主线 24 关：金币、经验、体力消耗随进度不倒退', () => {
    expect(STAGES.length).toBe(24);
    for (let i = 1; i < STAGES.length; i++) {
      const a = STAGES[i - 1];
      const b = STAGES[i];
      expect(b.gold[0], `${b.id} 金币下限低于 ${a.id}`).toBeGreaterThanOrEqual(a.gold[0]);
      expect(b.gold[1], `${b.id} 金币上限低于 ${a.id}`).toBeGreaterThanOrEqual(a.gold[1]);
      expect(b.unitExp, `${b.id} 灵兽经验低于 ${a.id}`).toBeGreaterThanOrEqual(a.unitExp);
      expect(b.playerExp, `${b.id} 星契师经验低于 ${a.id}`).toBeGreaterThanOrEqual(a.playerExp);
    }
    // 体力：BOSS 关（每章第 4 关）不低于同章前一关；跨章后普通关可低于上一章 BOSS 关
    for (const ch of CHAPTERS) {
      const [s3, s4] = [ch.stages[2], ch.stages[3]];
      expect(s4.cost, `${s4.id}（BOSS）体力应 ≥ ${s3.id}`).toBeGreaterThanOrEqual(s3.cost);
    }
    for (const st of STAGES) {
      expect(st.cost, `${st.id} 体力应在 4~12 之间`).toBeGreaterThanOrEqual(4);
      expect(st.cost).toBeLessThanOrEqual(12);
    }
    // 章节维度：下一章首关的金币上限 ≥ 上一章末关
    for (let c = 1; c < CHAPTERS.length; c++) {
      const prevLast = CHAPTERS[c - 1].stages[CHAPTERS[c - 1].stages.length - 1];
      const nextFirst = CHAPTERS[c].stages[0];
      expect(nextFirst.gold[1], `${nextFirst.id} 金币低于 ${prevLast.id}`).toBeGreaterThanOrEqual(prevLast.gold[1]);
    }
  });

  it('秘境 15 层：金币 / 经验 / 符文数量随层数不倒退，BOSS 层（5 的倍数）有溢价', () => {
    expect(DUNGEON_FLOORS.length).toBe(15);
    for (let i = 1; i < DUNGEON_FLOORS.length; i++) {
      const a = DUNGEON_FLOORS[i - 1];
      const b = DUNGEON_FLOORS[i];
      expect(b.gold[0], `秘境 ${b.floor} 层金币下限低于 ${a.floor} 层`).toBeGreaterThanOrEqual(a.gold[0]);
      expect(b.gold[1], `秘境 ${b.floor} 层金币上限低于 ${a.floor} 层`).toBeGreaterThanOrEqual(a.gold[1]);
      expect(b.unitExp, `秘境 ${b.floor} 层经验低于 ${a.floor} 层`).toBeGreaterThanOrEqual(a.unitExp);
      expect(b.playerExp, `秘境 ${b.floor} 层星契师经验低于 ${a.floor} 层`).toBeGreaterThanOrEqual(a.playerExp);
      expect(b.runeCount[0], `秘境 ${b.floor} 层符文数量低于 ${a.floor} 层`).toBeGreaterThanOrEqual(a.runeCount[0]);
      expect(b.cost, `秘境 ${b.floor} 层体力低于 ${a.floor} 层`).toBeGreaterThanOrEqual(a.cost);
    }
    for (const f of DUNGEON_FLOORS) {
      if (f.floor % 5 !== 0) continue;
      const prev = DUNGEON_FLOORS[f.floor - 2];
      expect(f.gold[1], `秘境 ${f.floor} 层（BOSS）金币应高于 ${prev.floor} 层`).toBeGreaterThan(prev.gold[1]);
    }
  });

  it('星塔 30 层：奖励逐层不倒退，BOSS 层（5 的倍数）按下一层档位发放', () => {
    let prev = towerFloorReward(1);
    for (let f = 2; f <= 30; f++) {
      const cur = towerFloorReward(f);
      expect(cur.gold, `星塔 ${f} 层金币低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.gold);
      expect(cur.runeDust, `星塔 ${f} 层粉尘低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.runeDust);
      expect(cur.potionSmall, `星塔 ${f} 层小灵露低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.potionSmall);
      expect(cur.potionMedium, `星塔 ${f} 层中灵露低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.potionMedium);
      expect(cur.potionLarge, `星塔 ${f} 层大灵露低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.potionLarge);
      expect(cur.unitExp, `星塔 ${f} 层灵兽经验低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.unitExp);
      expect(cur.playerExp, `星塔 ${f} 层星契师经验低于 ${f - 1} 层`).toBeGreaterThanOrEqual(prev.playerExp);
      prev = cur;
    }
    // BOSS 层（5 的倍数）提前拿到下一层档位：比上一层多，且与下一层持平（不会回落）
    for (let f = 5; f < 30; f += 5) {
      const boss = towerFloorReward(f);
      expect(boss.gold, `星塔 ${f} 层（BOSS）应高于 ${f - 1} 层`).toBeGreaterThan(towerFloorReward(f - 1).gold);
      expect(boss, `星塔 ${f} 层（BOSS）应与 ${f + 1} 层同档`).toEqual(towerFloorReward(f + 1));
    }
    // 越界夹紧
    expect(towerFloorReward(0)).toEqual(towerFloorReward(1));
    expect(towerFloorReward(99)).toEqual(towerFloorReward(30));
  });

  it('星塔单层金币不取代主线刷取：≥ 1-1 单场上限，且 ≤ 最难主线单场上限', () => {
    // 星塔不耗体力但每层每周只发一次、且不产符文与灵兽：单层金币不低于前期主线，也不超过 6-4 单场上限
    const first = STAGES[0];
    const last = STAGES[STAGES.length - 1];
    for (let f = 1; f <= 30; f++) {
      const towerGold = towerFloorReward(f).gold;
      expect(towerGold, `星塔 ${f} 层金币 ${towerGold} 应 ≥ 1-1 金币上限 ${first.gold[1]}`).toBeGreaterThanOrEqual(first.gold[1]);
      expect(towerGold, `星塔 ${f} 层金币 ${towerGold} 应 ≤ 6-4 金币上限 ${last.gold[1]}`).toBeLessThanOrEqual(last.gold[1]);
    }
  });

  it('周常计分档位：分数与奖励随档位递增', () => {
    expect(WEEKLY_SCORE_TIERS.length).toBe(4);
    for (let i = 1; i < WEEKLY_SCORE_TIERS.length; i++) {
      const a = WEEKLY_SCORE_TIERS[i - 1];
      const b = WEEKLY_SCORE_TIERS[i];
      expect(b.score).toBeGreaterThan(a.score);
      expect((b.reward.gold ?? 0) + (b.reward.runeDust ?? 0) * 100, `${b.label} 奖励应高于 ${a.label}`).toBeGreaterThan(
        (a.reward.gold ?? 0) + (a.reward.runeDust ?? 0) * 100
      );
    }
  });
});
