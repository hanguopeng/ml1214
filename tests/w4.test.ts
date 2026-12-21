import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/store';
import { careerStatsView, sumRecordValues } from '../src/game/career';
import {
  isSwUpdateReady,
  markSwUpdateReady,
  resetSwUpdateState,
  subscribeSwUpdate,
} from '../src/game/swUpdate';
import { MUSIC_SCENES, getMusicScene, setMusicScene, type MusicScene } from '../src/audio/sfx';

const NOW = new Date('2026-12-18T10:00:00').getTime();

describe('生涯统计（只读视图）', () => {
  it('初始档统计值正确且不修改存档', () => {
    const s = createInitialState(NOW);
    const snapshot = JSON.stringify(s);
    const v = careerStatsView(s);
    expect(v.playerLevel).toBe(1);
    expect(v.totalSummons).toBe(0);
    expect(v.battlesWon).toBe(0);
    expect(v.stagesCleared).toBe(0);
    expect(v.stagesTotal).toBe(24);
    expect(v.dungeonsCleared).toBe(0);
    expect(v.dungeonsTotal).toBe(15);
    expect(v.bestTowerFloor).toBe(0);
    expect(v.weeklyBestScore).toBe(0);
    expect(v.checkinDays).toBe(0);
    expect(v.discoveredCount).toBe(4);
    expect(v.speciesTotal).toBe(29);
    expect(v.monsterCount).toBe(4);
    expect(v.runeCount).toBe(12);
    expect(v.maxStar).toBe(4);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('汇总通关次数 / 星塔 / 周常 / 签到等生涯数据', () => {
    const s = createInitialState(NOW);
    s.stats = {
      ...s.stats,
      totalSummons: 13,
      tenPulls: 1,
      battlesWon: 9,
      stageClears: { '1-1': 4, '1-4': 2 },
      dungeonClears: { '1': 3, '2': 1 },
      towerClears: { '1': 2, '2': 5 },
      runeUpgrades: 6,
      runeEquips: 2,
      starUps: 1,
      maxStar: 5,
    };
    s.clearedStages = ['1-1', '1-2', '1-3', '1-4'];
    s.clearedDungeonFloors = [1, 2];
    s.tower = { ...s.tower, bestFloor: 30 };
    s.weekly = { ...s.weekly, bestScore: 31271 };
    s.checkin = { ...s.checkin, totalDays: 3 };
    s.discovered = [...s.discovered, 'a', 'b', 'c'];
    const v = careerStatsView(s);
    expect(v).toMatchObject({
      totalSummons: 13,
      tenPulls: 1,
      battlesWon: 9,
      stageClearsTotal: 6,
      stagesCleared: 4,
      dungeonClearsTotal: 4,
      dungeonsCleared: 2,
      towerClearsTotal: 7,
      bestTowerFloor: 30,
      weeklyBestScore: 31271,
      runeUpgrades: 6,
      runeEquips: 2,
      starUps: 1,
      maxStar: 5,
      discoveredCount: 7,
      checkinDays: 3,
    });
    expect(sumRecordValues(undefined)).toBe(0);
    expect(sumRecordValues({ a: 2, b: 3 })).toBe(5);
  });
});

describe('SW 版本更新通知与构建注入（W4-4）', () => {
  afterEach(() => resetSwUpdateState());

  it('markSwUpdateReady 只通知一次，重复调用幂等，订阅可取消', () => {
    let calls = 0;
    const unsub = subscribeSwUpdate(() => {
      calls += 1;
    });
    expect(isSwUpdateReady()).toBe(false);
    markSwUpdateReady();
    markSwUpdateReady();
    expect(isSwUpdateReady()).toBe(true);
    expect(calls).toBe(1);
    unsub();
    resetSwUpdateState();
    expect(isSwUpdateReady()).toBe(false);
    markSwUpdateReady();
    expect(calls).toBe(1);
  });

  it('public/sw.js 保留构建哈希占位符，vite 构建插件负责替换注入', () => {
    const sw = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).toContain('__STARBOND_BUILD_HASH__');
    expect(sw).toContain('const SW_BUILD =');
    const vite = readFileSync(resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(vite).toContain('__STARBOND_BUILD_HASH__');
    expect(vite).toContain("join(dist, 'sw.js')");
  });
});

describe('合成器场景变体（W4 D5 余量项）', () => {
  afterEach(() => setMusicScene('home'));

  it('5 个场景配置齐全且互不相同', () => {
    const scenes = Object.keys(MUSIC_SCENES) as MusicScene[];
    expect(scenes.sort()).toEqual(['adventure', 'battle', 'home', 'runes', 'summon']);
    const signatures = new Set(scenes.map((k) => JSON.stringify(MUSIC_SCENES[k])));
    expect(signatures.size).toBe(5);
    for (const k of scenes) {
      expect(MUSIC_SCENES[k].step).toBeGreaterThan(0);
      expect(typeof MUSIC_SCENES[k].transpose).toBe('number');
      expect(MUSIC_SCENES[k].melodyType.length).toBeGreaterThan(0);
      expect(MUSIC_SCENES[k].bassType.length).toBeGreaterThan(0);
    }
  });

  it('setMusicScene 切换当前场景，默认 home', () => {
    expect(getMusicScene()).toBe('home');
    setMusicScene('battle');
    expect(getMusicScene()).toBe('battle');
    setMusicScene('battle');
    expect(getMusicScene()).toBe('battle');
    setMusicScene('runes');
    expect(getMusicScene()).toBe('runes');
  });
});
