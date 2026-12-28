import { useMemo, useState } from 'react';
import { Btn, Icon, Modal, Sprite, Stars, Tag } from '../components/ui';
import {
  useGame,
  teamPower,
  isStageUnlocked,
  isFloorUnlocked,
  isTowerFloorUnlocked,
  isWeeklyUnlocked,
  weeklyView,
} from '../game/store';
import { useUi } from '../game/uiStore';
import { CHAPTERS, STAGES, DUNGEON_FLOORS, DUNGEON_MAP, STAGE_MAP, previewEnemies } from '../data/stages';
import { TOWER_FLOORS } from '../data/towerFloors';
import { RESOURCE_STAGE, STONE_STAGE } from '../data/resource';
import type { WeeklyTierDef } from '../data/tower';
import { getSpecies } from '../data/species';
import { RUNE_SETS } from '../data/runes';
import { TOWER_MAX_FLOOR, WEEKLY_MAX_TURNS, formatNum, POTION_META, todayStr } from '../game/constants';
import type { BattleMode, EnemySpec } from '../game/types';
import type { SweepMode } from '../game/uiStore';
import { playSfx } from '../audio/sfx';

function EnemyPreview({ waves }: { waves: EnemySpec[][] }) {
  return (
    <div className="enemy-preview" data-testid="enemy-preview">
      {previewEnemies(waves).map((e) => {
        const sp = getSpecies(e.speciesId);
        return (
          <span key={e.speciesId} className={`enemy-chip ${e.boss ? 'boss' : ''}`} title={`${sp.name} ${e.star}★ Lv.${e.level}`}>
            <Sprite speciesId={e.speciesId} scale={2} size={22} />
            {sp.name} {e.star}★ Lv.{e.level}
            {e.boss ? ' · BOSS' : ''}
          </span>
        );
      })}
    </div>
  );
}

function FirstClear({ bundle }: { bundle: Partial<import('../game/types').RewardBundle> }) {
  const parts: string[] = [];
  if (bundle.gold) parts.push(`金币 ${formatNum(bundle.gold)}`);
  if (bundle.gems) parts.push(`钻石 ${bundle.gems}`);
  if (bundle.scrolls) parts.push(`召唤卷 ${bundle.scrolls}`);
  if (bundle.potionSmall) parts.push(`${POTION_META.small.name} ${bundle.potionSmall}`);
  if (bundle.potionMedium) parts.push(`${POTION_META.medium.name} ${bundle.potionMedium}`);
  if (bundle.potionLarge) parts.push(`${POTION_META.large.name} ${bundle.potionLarge}`);
  if (bundle.runeDust) parts.push(`符文粉尘 ${bundle.runeDust}`);
  if (bundle.contractStones) parts.push(`契约石 ${bundle.contractStones}`);
  if (parts.length === 0) return null;
  return (
    <div className="row gap4 wrap">
      <Tag color="gold">首通</Tag>
      {parts.map((p) => (
        <span key={p} className="fs11 t-gold">{p}</span>
      ))}
    </div>
  );
}

function weeklyRewardText(r: WeeklyTierDef['reward']): string {
  const parts: string[] = [];
  if (r.gold) parts.push(`金币 ${formatNum(r.gold)}`);
  if (r.runeDust) parts.push(`符文粉尘 ${r.runeDust}`);
  if (r.potionSmall) parts.push(`${POTION_META.small.name}×${r.potionSmall}`);
  if (r.potionMedium) parts.push(`${POTION_META.medium.name}×${r.potionMedium}`);
  if (r.potionLarge) parts.push(`${POTION_META.large.name}×${r.potionLarge}`);
  return parts.join(' · ');
}

export function AdventureScreen() {
  const adventureTab = useUi((s) => s.adventureTab);
  const setAdventureTab = useUi((s) => s.setAdventureTab);
  const selectedChapter = useUi((s) => s.selectedChapter);
  const selectChapter = useUi((s) => s.selectChapter);
  const selectedStageId = useUi((s) => s.selectedStageId);
  const selectStage = useUi((s) => s.selectStage);
  const selectedFloor = useUi((s) => s.selectedFloor);
  const selectFloor = useUi((s) => s.selectFloor);
  const selectedTowerFloor = useUi((s) => s.selectedTowerFloor);
  const selectTowerFloor = useUi((s) => s.selectTowerFloor);
  const startBattle = useUi((s) => s.startBattle);
  const setSweepModal = useUi((s) => s.setSweepModal);
  const toast = useUi((s) => s.toast);

  const clearedStages = useGame((s) => s.clearedStages);
  const stageStars = useGame((s) => s.stageStars);
  const clearedFloors = useGame((s) => s.clearedDungeonFloors);
  const tower = useGame((s) => s.tower);
  const weeklyState = useGame((s) => s.weekly);
  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);
  const resources = useGame((s) => s.resources);
  const daily = useGame((s) => s.daily);

  const [sweepTarget, setSweepTarget] = useState<{ mode: SweepMode; id: string; cost: number; runs: number; maxRuns?: number } | null>(null);

  // 资源本：每日限次（跨日按今日日期重新计数）
  const resourceRunsToday = daily.date === todayStr() ? daily.counters.resourceRuns : 0;
  const resourceRemaining = Math.max(0, RESOURCE_STAGE.dailyLimit - resourceRunsToday);
  const resourceUnlocked = clearedStages.includes(RESOURCE_STAGE.unlockStage);
  // 契约本（2026-12-28）：契约石固定刷取入口，每日限次独立计数
  const stoneRunsToday = daily.date === todayStr() ? daily.counters.stoneRuns : 0;
  const stoneRemaining = Math.max(0, STONE_STAGE.dailyLimit - stoneRunsToday);
  const stoneUnlocked = clearedStages.includes(STONE_STAGE.unlockStage);

  const power = useMemo(() => teamPower({ monsters, team, runes }), [monsters, team, runes]);

  const prevChapterLastStage = (id: number) => {
    const prev = CHAPTERS.find((c) => c.id === id - 1);
    return prev?.stages[prev.stages.length - 1];
  };
  const isChapterUnlocked = (id: number) => {
    const prevLast = prevChapterLastStage(id);
    return !prevLast || clearedStages.includes(prevLast.id);
  };

  const chapter = CHAPTERS.find((c) => c.id === selectedChapter) ?? CHAPTERS[0];
  const chapterUnlocked = isChapterUnlocked(chapter.id);
  const chapterLastStage = chapter.stages[chapter.stages.length - 1];
  const chapterLastWave = chapterLastStage?.waves[chapterLastStage.waves.length - 1];
  const chapterArtSpecies = chapterLastWave?.[0]?.speciesId ?? 'fengling';
  const stage = STAGE_MAP[selectedStageId] ?? STAGES[0];
  const stageUnlocked = isStageUnlocked({ clearedStages }, stage);
  const stageCleared = (stageStars[stage.id] ?? 0) > 0;

  const floor = DUNGEON_MAP[selectedFloor] ?? DUNGEON_FLOORS[0];
  const floorUnlocked = isFloorUnlocked({ clearedDungeonFloors: clearedFloors }, floor.floor);
  const floorCleared = clearedFloors.includes(floor.floor);
  const dungeonUnlocked = clearedStages.includes('1-4');

  const towerFloorDef = TOWER_FLOORS.find((f) => f.floor === selectedTowerFloor) ?? TOWER_FLOORS[0];
  const towerFloorUnlocked = isTowerFloorUnlocked({ tower }, towerFloorDef.floor);
  const towerFloorCleared = tower.bestFloor >= towerFloorDef.floor;
  const towerFloorClaimed = tower.weekCleared >= towerFloorDef.floor;
  const weeklyUnlocked = isWeeklyUnlocked({ tower });
  const weekly = useMemo(() => weeklyView({ weekly: weeklyState }), [weeklyState]);

  const launchBattle = (mode: BattleMode, id: string, cost: number) => {
    if (team.length === 0) {
      toast('请先在「灵兽」中编队上阵', 'error');
      playSfx('error');
      return;
    }
    const ok = useGame.getState().spendStamina(cost);
    if (!ok) {
      toast('体力不足，可等待恢复或前往商店购买', 'error');
      playSfx('error');
      return;
    }
    playSfx('confirm');
    startBattle({ mode, id });
  };

  /** 星塔 / 周常不消耗体力，直接开战 */
  const launchFreeBattle = (mode: 'tower' | 'weekly', id: string) => {
    if (team.length === 0) {
      toast('请先在「灵兽」中编队上阵', 'error');
      playSfx('error');
      return;
    }
    playSfx('confirm');
    startBattle({ mode, id });
  };

  const openSweep = (mode: SweepMode, id: string, cost: number, cleared: boolean, unlocked: boolean, maxRuns?: number) => {
    if (!unlocked) {
      toast('请先通关前置关卡', 'error');
      playSfx('error');
      return;
    }
    if (!cleared) {
      toast('首次通关后才能扫荡', 'error');
      playSfx('error');
      return;
    }
    playSfx('click');
    setSweepTarget({ mode, id, cost, runs: 1, maxRuns });
  };

  const confirmSweep = () => {
    if (!sweepTarget) return;
    const { mode, id, runs } = sweepTarget;
    const outcome =
      mode === 'resource'
        ? useGame.getState().sweepResource(runs)
        : mode === 'stone'
          ? useGame.getState().sweepContract(runs)
          : useGame.getState().sweep(mode, id, runs);
    setSweepTarget(null);
    if (outcome.attempts === 0) {
      const msg =
        outcome.reason === 'stamina'
          ? '体力不足，无法扫荡'
          : outcome.reason === 'defeat'
            ? '队伍战力不足，扫荡失败'
            : outcome.reason === 'team'
              ? '请先编队上阵'
              : outcome.reason === 'limit'
                ? '今日资源本次数已用完'
                : '尚未满足扫荡条件';
      toast(msg, 'error');
      playSfx('error');
      return;
    }
    playSfx(outcome.wins > 0 ? 'coin' : 'error');
    setSweepModal({ outcome, mode, id });
  };

  return (
    <div>
      <div className="seg mb8">
        <button
          type="button"
          className={adventureTab === 'story' ? 'active' : ''}
          data-testid="adv-tab-story"
          onClick={() => { playSfx('click'); setAdventureTab('story'); }}
        >
          故事篇章
        </button>
        <button
          type="button"
          className={adventureTab === 'dungeon' ? 'active' : ''}
          data-testid="adv-tab-dungeon"
          onClick={() => { playSfx('click'); setAdventureTab('dungeon'); }}
        >
          符文秘境 {dungeonUnlocked ? '' : '🔒'}
        </button>
        <button
          type="button"
          className={adventureTab === 'tower' ? 'active' : ''}
          data-testid="adv-tab-tower"
          onClick={() => { playSfx('click'); setAdventureTab('tower'); }}
        >
          星塔 {tower.bestFloor > 0 ? `${tower.bestFloor}F` : ''}
        </button>
        <button
          type="button"
          className={adventureTab === 'resource' ? 'active' : ''}
          data-testid="adv-tab-resource"
          onClick={() => { playSfx('click'); setAdventureTab('resource'); }}
        >
          资源本 {resourceUnlocked ? '' : '🔒'}
        </button>
      </div>

      {adventureTab === 'story' && (
        <>
          <div className="chip-row mb8">
            {CHAPTERS.map((c) => {
              const locked = !isChapterUnlocked(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`chip ${selectedChapter === c.id ? 'active' : ''}`}
                  onClick={() => {
                    if (locked) {
                      const prevLast = prevChapterLastStage(c.id);
                      toast(prevLast ? `通关 ${prevLast.id} ${prevLast.name} 后解锁` : '尚未解锁', 'error');
                      playSfx('error');
                      return;
                    }
                    playSfx('click');
                    selectChapter(c.id);
                    const first = c.stages[0];
                    if (first) selectStage(first.id);
                  }}
                >
                  {locked ? '🔒 ' : ''}第{c.id}章 · {c.name}
                </button>
              );
            })}
          </div>

          <div className={`chapter-banner ${chapter.theme} mb8`}>
            <div className="cb-name">{chapter.name}</div>
            <div className="cb-sub">{chapter.subtitle}</div>
            <div className="cb-desc">{chapter.desc}</div>
            <div className="cb-art">
              <Sprite speciesId={chapterArtSpecies} scale={4} />
            </div>
          </div>

          {chapterUnlocked &&
            chapter.stages.map((st) => {
              const unlocked = isStageUnlocked({ clearedStages }, st);
              const stars = stageStars[st.id] ?? 0;
              const boss = st.waves.some((w) => w.some((e) => e.boss));
              return (
                <div
                  key={st.id}
                  className={`stage-item ${selectedStageId === st.id ? 'selected' : ''} ${unlocked ? '' : 'locked'}`}
                  data-testid={`stage-${st.id}`}
                  onClick={() => {
                    if (!unlocked) {
                      toast('请先通关上一关', 'error');
                      playSfx('error');
                      return;
                    }
                    playSfx('click');
                    selectStage(st.id);
                  }}
                >
                  <div className="stage-idx">
                    <span>{st.id}</span>
                    <span style={{ color: unlocked ? '#ffcf5c' : '#6b5fa8' }}>{unlocked ? '' : '🔒'}</span>
                  </div>
                  <div className="grow">
                    <div className="row gap6">
                      <span className="st-name">{st.name}</span>
                      {boss && <Tag color="red">BOSS</Tag>}
                    </div>
                    <div className="st-desc">{st.desc}</div>
                    <div className="st-meta">
                      <Stars count={stars} max={3} size="sm" />
                      <span>体力 {st.cost}</span>
                      <span>经验 {st.unitExp}</span>
                    </div>
                  </div>
                  <Icon name="back" size={14} style={{ transform: 'rotate(180deg)', opacity: 0.5 }} />
                </div>
              );
            })}

          <div className="detail-panel">
            <div className="row between mb6">
              <div>
                <div className="fs16 t-gold bold">
                  {stage.id} {stage.name}
                </div>
                <div className="fs11 t-muted" style={{ lineHeight: 1.4 }}>{stage.desc}</div>
              </div>
              <Stars count={stageStars[stage.id] ?? 0} max={3} />
            </div>
            <div className="row wrap gap6 mb6 fs11">
              <Tag color="blue">体力 {stage.cost}</Tag>
              <Tag color="dark">金币 {stage.gold[0]}~{stage.gold[1]}</Tag>
              <Tag color="dark">灵兽经验 +{stage.unitExp}</Tag>
              <Tag color="dark">星契师经验 +{stage.playerExp}</Tag>
            </div>
            <div className="mb6">
              <div className="fs11 t-muted mb4">出场怪物</div>
              <EnemyPreview waves={stage.waves} />
            </div>
            <div className="mb6">
              <div className="fs11 t-muted mb4">掉落预览</div>
              <div className="row wrap gap4">
                {stage.fodderDrops.length > 0 && (
                  <Tag color="green">灵兽 {Math.round(stage.fodderChance * 100)}%</Tag>
                )}
                {stage.runeChance > 0 && <Tag color="purple">符文 {Math.round(stage.runeChance * 100)}%（{stage.runeGrades.join('/')}★）</Tag>}
                <Tag color="dark">灵露 {stage.potionDrops.small[0]}~{stage.potionDrops.small[1]}</Tag>
                {stage.scrollChance > 0 && <Tag color="gold">召唤卷 {Math.round(stage.scrollChance * 100)}%</Tag>}
              </div>
            </div>
            {!stageCleared && (
              <div className="mb8">
                <FirstClear bundle={stage.firstClear} />
              </div>
            )}
            <div className="row between fs11 mb8">
              <span className="t-muted">我方战力 <span className="t-gold bold">{formatNum(power)}</span></span>
              <span className="t-dim">当前体力 {resources.stamina}</span>
            </div>
            <div className="fs10 t-dim mb8" data-testid="stage-star-rule">
              星级标准：全员存活 3★ · 存活不少于半数 2★ · 至少 1 只存活 1★
            </div>
            <div className="row gap6">
              <Btn
                grow
                sfx="confirm"
                disabled={!stageUnlocked || team.length === 0}
                testId="stage-start"
                onClick={() => launchBattle('story', stage.id, stage.cost)}
              >
                <Icon name="sword" size={16} /> 挑战 ({stage.cost} 体力)
              </Btn>
              <Btn
                variant="ghost"
                sfx={null}
                disabled={!stageCleared}
                testId="stage-sweep"
                onClick={() => openSweep('story', stage.id, stage.cost, stageCleared, stageUnlocked)}
              >
                <Icon name="speed" size={16} /> 扫荡
              </Btn>
            </div>
          </div>
        </>
      )}

      {adventureTab === 'dungeon' && (
        <>
          {!dungeonUnlocked ? (
            <div className="panel tc" style={{ padding: '22px 12px' }}>
              <Icon name="lock" size={36} style={{ margin: '0 auto 8px' }} />
              <div className="fs14 t-gold mb6">符文秘境尚未开启</div>
              <div className="fs12 t-muted" style={{ lineHeight: 1.6 }}>
                通关故事篇章 <span className="t-gold">1-4 草原祭坛</span> 后开启符文秘境。
                <br />
                秘境是获取符文与套装的主要途径。
              </div>
              <Btn
                className="mt10"
                size="sm"
                variant="secondary"
                onClick={() => {
                  playSfx('click');
                  selectChapter(1);
                  selectStage('1-4');
                  setAdventureTab('story');
                }}
              >
                前往 1-4 草原祭坛
              </Btn>
            </div>
          ) : (
            <>
              <div className="chapter-banner temple mb8">
                <div className="cb-name">符文秘境</div>
                <div className="cb-sub">星渊深处的试炼场</div>
                <div className="cb-desc">层数越高，掉落的符文星级越高。第 7 层起可掉落「暴走」套装，第 {DUNGEON_FLOORS.length} 层 6 星掉率 100%。</div>
                <div className="cb-art">
                  <Sprite speciesId="moyao" scale={4} />
                </div>
              </div>

              <div className="floor-grid mb8">
                {DUNGEON_FLOORS.map((f) => {
                  const unlocked = isFloorUnlocked({ clearedDungeonFloors: clearedFloors }, f.floor);
                  const cleared = clearedFloors.includes(f.floor);
                  return (
                    <div
                      key={f.floor}
                      className={`floor-cell ${selectedFloor === f.floor ? 'selected' : ''} ${unlocked ? '' : 'locked'} ${cleared ? 'cleared' : ''}`}
                      data-testid={`floor-${f.floor}`}
                      onClick={() => {
                        if (!unlocked) {
                          toast(`通关第 ${f.floor - 1} 层后解锁`, 'error');
                          playSfx('error');
                          return;
                        }
                        playSfx('click');
                        selectFloor(f.floor);
                      }}
                    >
                      {unlocked ? `${f.floor}F` : <Icon name="lock" size={16} />}
                    </div>
                  );
                })}
              </div>

              <div className="detail-panel" style={{ marginTop: 0 }}>
                <div className="row between mb6">
                  <div className="fs16 t-gold bold">{floor.name}</div>
                  {floorCleared && <Tag color="green">已通关</Tag>}
                </div>
                <div className="fs11 t-muted mb6" style={{ lineHeight: 1.45 }}>{floor.desc}</div>

                <div className="fs11 t-muted mb4">掉落套装</div>
                <div className="row wrap gap4 mb8">
                  {floor.sets.map((sid) => {
                    const set = RUNE_SETS[sid];
                    return (
                      <span
                        key={sid}
                        className="tag"
                        style={{ background: 'rgba(0,0,0,.25)', color: set.color, borderColor: set.color, gap: 3 }}
                      >
                        <Icon name={set.icon} size={13} />
                        {set.name}
                      </span>
                    );
                  })}
                </div>

                <div className="fs11 t-muted mb4">星级概率</div>
                <div className="row wrap gap4 mb8">
                  {Object.entries(floor.gradeWeights)
                    .sort((a, b) => Number(a[0]) - Number(b[0]))
                    .map(([grade, w]) => {
                      const total = Object.values(floor.gradeWeights).reduce((s, x) => s + x, 0);
                      return (
                        <Tag key={grade} color={Number(grade) >= 5 ? 'gold' : 'dark'}>
                          {grade}★ {Math.round((w / total) * 100)}%
                        </Tag>
                      );
                    })}
                  <Tag color="purple">每次 {floor.runeCount[0]}~{floor.runeCount[1]} 枚</Tag>
                </div>

                <div className="mb6">
                  <div className="fs11 t-muted mb4">出场怪物</div>
                  <EnemyPreview waves={floor.waves} />
                </div>

                <div className="row wrap gap6 mb6 fs11">
                  <Tag color="blue">体力 {floor.cost}</Tag>
                  <Tag color="dark">金币 {floor.gold[0]}~{floor.gold[1]}</Tag>
                  <Tag color="dark">灵兽经验 +{floor.unitExp}</Tag>
                  <Tag color="dark">星契师经验 +{floor.playerExp}</Tag>
                </div>
                {!floorCleared && (
                  <div className="mb8">
                    <FirstClear bundle={floor.firstClear} />
                  </div>
                )}
                <div className="row between fs11 mb8">
                  <span className="t-muted">我方战力 <span className="t-gold bold">{formatNum(power)}</span></span>
                  <span className="t-dim">当前体力 {resources.stamina}</span>
                </div>
                <div className="row gap6">
                  <Btn
                    grow
                    sfx="confirm"
                    disabled={!floorUnlocked || team.length === 0}
                    testId="floor-start"
                    onClick={() => launchBattle('dungeon', String(floor.floor), floor.cost)}
                  >
                    <Icon name="sword" size={16} /> 挑战 ({floor.cost} 体力)
                  </Btn>
                  <Btn
                    variant="ghost"
                    sfx={null}
                    disabled={!floorCleared}
                    testId="floor-sweep"
                    onClick={() => openSweep('dungeon', String(floor.floor), floor.cost, floorCleared, floorUnlocked)}
                  >
                    <Icon name="speed" size={16} /> 扫荡
                  </Btn>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {adventureTab === 'tower' && (
        <>
          <div className="chapter-banner tower mb8">
            <div className="cb-name">星塔 · 30 层试炼</div>
            <div className="cb-sub">不耗体力 · 每周一重置</div>
            <div className="cb-desc">
              逐层挑战 30 层星塔（无等级门槛，按历史最高层逐层解锁），每层每周首通发放金币、灵露与符文粉尘；BOSS 层（5 的倍数）提前发放下一层档位奖励。通关第 30 层解锁塔顶周常计分关。
            </div>
            <div className="cb-art">
              <Sprite speciesId="moyao" scale={4} />
            </div>
          </div>

          <div className="row between fs11 mb6">
            <span className="t-muted">
              历史最高 <span className="t-gold bold">{tower.bestFloor}</span> / {TOWER_MAX_FLOOR} 层
            </span>
            <span className="t-dim">本周已领 {Math.min(tower.weekCleared, TOWER_MAX_FLOOR)} 层</span>
          </div>

          <div className="floor-grid mb8">
            {TOWER_FLOORS.map((f) => {
              const unlocked = isTowerFloorUnlocked({ tower }, f.floor);
              const cleared = tower.bestFloor >= f.floor;
              const claimed = tower.weekCleared >= f.floor;
              return (
                <div
                  key={f.floor}
                  className={`floor-cell tower-cell ${selectedTowerFloor === f.floor ? 'selected' : ''} ${unlocked ? '' : 'locked'} ${cleared ? 'cleared' : ''} ${claimed ? 'week-claimed' : ''}`}
                  data-testid={`tower-floor-${f.floor}`}
                  onClick={() => {
                    if (!unlocked) {
                      toast(`通关星塔第 ${f.floor - 1} 层后解锁`, 'error');
                      playSfx('error');
                      return;
                    }
                    playSfx('click');
                    selectTowerFloor(f.floor);
                  }}
                >
                  <span className="tc-num">{unlocked ? `${f.floor}F` : <Icon name="lock" size={16} />}</span>
                  {f.boss && <span className="tc-boss">BOSS</span>}
                  {claimed && <span className="tc-claim">已领</span>}
                </div>
              );
            })}
          </div>

          <div className="detail-panel" style={{ marginTop: 0 }}>
            <div className="row between mb6">
              <div className="fs16 t-gold bold">
                {towerFloorDef.floor}F · {towerFloorDef.name}
              </div>
              <div className="row gap4">
                {towerFloorCleared && <Tag color="green">已通关</Tag>}
                {towerFloorClaimed ? (
                  <Tag color="gold">本周已领</Tag>
                ) : towerFloorUnlocked ? (
                  <Tag color="dark">本周可领</Tag>
                ) : (
                  <Tag color="dark">未解锁</Tag>
                )}
              </div>
            </div>
            <div className="fs11 t-muted mb6" style={{ lineHeight: 1.45 }}>{towerFloorDef.desc}</div>

            <div className="mb6">
              <div className="fs11 t-muted mb4">出场怪物</div>
              <EnemyPreview waves={towerFloorDef.waves} />
            </div>

            <div className="fs11 t-muted mb4">通关奖励（每周每层一次）</div>
            <div className="row wrap gap4 mb8">
              <Tag color="gold">金币 {formatNum(towerFloorDef.reward.gold)}</Tag>
              <Tag color="purple">符文粉尘 {towerFloorDef.reward.runeDust}</Tag>
              <Tag color="dark">{POTION_META.small.name}×{towerFloorDef.reward.potionSmall}</Tag>
              {towerFloorDef.reward.potionMedium > 0 && (
                <Tag color="dark">{POTION_META.medium.name}×{towerFloorDef.reward.potionMedium}</Tag>
              )}
              {towerFloorDef.reward.potionLarge > 0 && (
                <Tag color="dark">{POTION_META.large.name}×{towerFloorDef.reward.potionLarge}</Tag>
              )}
              <Tag color="dark">灵兽经验 +{towerFloorDef.reward.unitExp}</Tag>
              <Tag color="dark">星契师经验 +{towerFloorDef.reward.playerExp}</Tag>
            </div>

            <div className="row between fs11 mb8">
              <span className="t-muted">我方战力 <span className="t-gold bold">{formatNum(power)}</span></span>
              <span className="t-dim">不消耗体力 · 无扫荡</span>
            </div>
            <Btn
              grow
              sfx="confirm"
              disabled={!towerFloorUnlocked || team.length === 0}
              testId="tower-start"
              onClick={() => launchFreeBattle('tower', String(towerFloorDef.floor))}
            >
              <Icon name="sword" size={16} /> 挑战 {towerFloorDef.floor}F（不耗体力）
            </Btn>
            {!towerFloorUnlocked && (
              <div className="fs10 t-dim mt6">通关星塔第 {towerFloorDef.floor - 1} 层后解锁本层</div>
            )}
          </div>

          {/* 塔顶周常计分关 */}
          <div className="weekly-panel mt10" data-testid="weekly-entry">
            <div className="row between mb6">
              <div className="row gap6">
                <Icon name="crown" size={18} />
                <span className="fs14 t-gold bold">塔顶周常 · 星渊魔童</span>
              </div>
              {weeklyUnlocked ? <Tag color="green">已解锁</Tag> : <Tag color="dark">未解锁</Tag>}
            </div>
            {!weeklyUnlocked ? (
              <>
                <div className="fs11 t-muted mb6" style={{ lineHeight: 1.55 }}>
                  通关星塔第 {TOWER_MAX_FLOOR} 层后解锁塔顶周常计分关。当前历史最高{' '}
                  <span className="t-gold">{tower.bestFloor}</span> / {TOWER_MAX_FLOOR} 层。
                </div>
                <Btn
                  size="sm"
                  variant="ghost"
                  sfx={null}
                  testId="weekly-locate"
                  onClick={() => {
                    const target = Math.min(TOWER_MAX_FLOOR, tower.bestFloor + 1);
                    playSfx('click');
                    selectTowerFloor(target);
                    toast(`已定位到星塔 ${target} 层`, 'info');
                  }}
                >
                  <Icon name="sword" size={14} /> 定位到第 {Math.min(TOWER_MAX_FLOOR, tower.bestFloor + 1)} 层
                </Btn>
              </>
            ) : (
              <>
                <div className="fs11 t-muted mb6" style={{ lineHeight: 1.55 }}>
                  8 回合（{WEEKLY_MAX_TURNS} 次行动）限时挑战高血量 BOSS「星渊魔童」，不要求击杀，按对 BOSS 造成的总伤害计分；
                  本周最高分达到档位即自动发奖，每周一 0 点重置。
                </div>
                <div className="row between fs11 mb6">
                  <span className="t-muted">本周最高分</span>
                  <span className="t-gold bold" data-testid="weekly-best">{formatNum(weekly.bestScore)}</span>
                </div>
                <div className="col gap4 mb8" data-testid="weekly-tiers">
                  {weekly.tiers.map((t, i) => (
                    <div
                      key={t.def.score}
                      className={`weekly-tier ${t.claimed ? 'claimed' : t.reached ? 'reached' : ''}`}
                      data-testid={`weekly-tier-${i}`}
                    >
                      <div className="wt-head">
                        <span className="wt-label">{t.def.label}</span>
                        <span className="wt-score">{formatNum(t.def.score)} 分</span>
                        <span className="wt-state">{t.claimed ? '已领取' : t.reached ? '已达标' : '未达标'}</span>
                      </div>
                      <div className="wt-reward">{weeklyRewardText(t.def.reward)}</div>
                    </div>
                  ))}
                </div>
                <Btn
                  grow
                  sfx="confirm"
                  testId="weekly-start"
                  disabled={team.length === 0}
                  onClick={() => launchFreeBattle('weekly', 'weekly')}
                >
                  <Icon name="sword" size={16} /> 挑战周常计分关（不耗体力）
                </Btn>
              </>
            )}
          </div>
        </>
      )}

      {adventureTab === 'resource' && (
        <>
          {!resourceUnlocked ? (
            <div className="panel tc" style={{ padding: '22px 12px' }}>
              <Icon name="lock" size={36} style={{ margin: '0 auto 8px' }} />
              <div className="fs14 t-gold mb6">资源本尚未开启</div>
              <div className="fs12 t-muted" style={{ lineHeight: 1.6 }}>
                通关故事篇章 <span className="t-gold">1-4 草原祭坛</span> 后开启资源本。
                <br />
                资源本只产出金币、灵露与经验，不产出符文与灵兽。
              </div>
              <Btn
                className="mt10"
                size="sm"
                variant="secondary"
                onClick={() => {
                  playSfx('click');
                  selectChapter(1);
                  selectStage('1-4');
                  setAdventureTab('story');
                }}
              >
                前往 1-4 草原祭坛
              </Btn>
            </div>
          ) : (
            <>
              <div className="chapter-banner temple mb8">
                <div className="cb-name">{RESOURCE_STAGE.name}</div>
                <div className="cb-sub">每日 {RESOURCE_STAGE.dailyLimit} 次 · 每次 {RESOURCE_STAGE.cost} 体力</div>
                <div className="cb-desc">{RESOURCE_STAGE.desc}</div>
                <div className="cb-art">
                  <Sprite speciesId="shuidi" scale={4} />
                </div>
              </div>

              <div className="detail-panel" style={{ marginTop: 0 }}>
                <div className="row between mb6">
                  <div className="fs16 t-gold bold">{RESOURCE_STAGE.name}</div>
                  <Tag color={resourceRemaining > 0 ? 'green' : 'dark'}>
                    今日剩余 {resourceRemaining}/{RESOURCE_STAGE.dailyLimit} 次
                  </Tag>
                </div>
                <div className="fs11 t-muted mb6" style={{ lineHeight: 1.45 }}>{RESOURCE_STAGE.desc}</div>

                <div className="mb6">
                  <div className="fs11 t-muted mb4">出场怪物</div>
                  <EnemyPreview waves={RESOURCE_STAGE.waves} />
                </div>

                <div className="fs11 t-muted mb4">单次产出（不产符文与灵兽）</div>
                <div className="row wrap gap4 mb8">
                  <Tag color="gold">金币 {RESOURCE_STAGE.gold[0]}~{RESOURCE_STAGE.gold[1]}</Tag>
                  <Tag color="dark">{POTION_META.small.name} {RESOURCE_STAGE.potionDrops.small[0]}~{RESOURCE_STAGE.potionDrops.small[1]}</Tag>
                  <Tag color="dark">{POTION_META.medium.name} {Math.round(RESOURCE_STAGE.potionDrops.mediumChance * 100)}%</Tag>
                  <Tag color="dark">{POTION_META.large.name} {Math.round(RESOURCE_STAGE.potionDrops.largeChance * 100)}%</Tag>
                  <Tag color="dark">灵兽经验 +{RESOURCE_STAGE.unitExp}</Tag>
                  <Tag color="dark">星契师经验 +{RESOURCE_STAGE.playerExp}</Tag>
                </div>

                <div className="row between fs11 mb8">
                  <span className="t-muted">我方战力 <span className="t-gold bold">{formatNum(power)}</span></span>
                  <span className="t-dim">当前体力 {resources.stamina} · 每日 0 点重置</span>
                </div>
                <Btn
                  grow
                  sfx="confirm"
                  disabled={!resourceUnlocked || team.length === 0 || resourceRemaining <= 0}
                  testId="resource-sweep"
                  onClick={() => {
                    if (resourceRemaining <= 0) {
                      toast('今日资源本次数已用完，明日再来', 'error');
                      playSfx('error');
                      return;
                    }
                    openSweep('resource', RESOURCE_STAGE.id, RESOURCE_STAGE.cost, true, resourceUnlocked, resourceRemaining);
                  }}
                >
                  <Icon name="speed" size={16} /> 扫荡（{RESOURCE_STAGE.cost} 体力 · 剩余 {resourceRemaining} 次）
                </Btn>
                {resourceRemaining <= 0 && (
                  <div className="fs10 t-dim mt6">今日次数已用完，明日 0 点重置（每日上限 {RESOURCE_STAGE.dailyLimit} 次）</div>
                )}
              </div>

              <div className="detail-panel" style={{ marginTop: 12 }} data-testid="stone-stage">
                <div className="row between mb6">
                  <div className="fs16 t-gold bold">{STONE_STAGE.name}</div>
                  <Tag color={stoneRemaining > 0 ? 'green' : 'dark'}>
                    今日剩余 {stoneRemaining}/{STONE_STAGE.dailyLimit} 次
                  </Tag>
                </div>
                <div className="fs11 t-muted mb6" style={{ lineHeight: 1.45 }}>{STONE_STAGE.desc}</div>
                {!stoneUnlocked ? (
                  <div className="fs11 t-muted" data-testid="stone-locked">
                    通关故事篇章 <span className="t-gold">2-1</span> 后开启契约本；另外第 2 章起剧情副本也有概率掉落契约石。
                  </div>
                ) : (
                  <>
                    <div className="mb6">
                      <div className="fs11 t-muted mb4">出场怪物</div>
                      <EnemyPreview waves={STONE_STAGE.waves} />
                    </div>
                    <div className="fs11 t-muted mb4">单次产出（不产符文与灵兽）</div>
                    <div className="row wrap gap4 mb8">
                      <Tag color="gold">契约石 {STONE_STAGE.contractStones?.[0] ?? 1}~{STONE_STAGE.contractStones?.[1] ?? 1}</Tag>
                      <Tag color="dark">金币 {STONE_STAGE.gold[0]}~{STONE_STAGE.gold[1]}</Tag>
                      <Tag color="dark">{POTION_META.small.name} {STONE_STAGE.potionDrops.small[0]}~{STONE_STAGE.potionDrops.small[1]}</Tag>
                      <Tag color="dark">灵兽经验 +{STONE_STAGE.unitExp}</Tag>
                      <Tag color="dark">星契师经验 +{STONE_STAGE.playerExp}</Tag>
                    </div>
                    <div className="row between fs11 mb8">
                      <span className="t-muted">我方战力 <span className="t-gold bold">{formatNum(power)}</span></span>
                      <span className="t-dim">当前体力 {resources.stamina} · 每日 0 点重置</span>
                    </div>
                    <Btn
                      grow
                      sfx="confirm"
                      disabled={team.length === 0 || stoneRemaining <= 0}
                      testId="stone-sweep"
                      onClick={() => {
                        if (stoneRemaining <= 0) {
                          toast('今日契约本次数已用完，明日再来', 'error');
                          playSfx('error');
                          return;
                        }
                        openSweep('stone', STONE_STAGE.id, STONE_STAGE.cost, true, stoneUnlocked, stoneRemaining);
                      }}
                    >
                      <Icon name="speed" size={16} /> 扫荡（{STONE_STAGE.cost} 体力 · 剩余 {stoneRemaining} 次）
                    </Btn>
                    {stoneRemaining <= 0 && (
                      <div className="fs10 t-dim mt6">今日次数已用完，明日 0 点重置（每日上限 {STONE_STAGE.dailyLimit} 次）</div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </>
      )}

      {sweepTarget && (
        <Modal
          title="扫荡确认"
          center
          onClose={() => setSweepTarget(null)}
          testId="sweep-dialog"
          footer={
            <>
              <Btn variant="ghost" grow onClick={() => setSweepTarget(null)}>
                取消
              </Btn>
              <Btn grow sfx="confirm" testId="sweep-confirm" onClick={confirmSweep}>
                开始扫荡
              </Btn>
            </>
          }
        >
          <div className="fs12 t-muted mb8" style={{ lineHeight: 1.5 }}>
            {sweepTarget.mode === 'resource'
              ? `扫荡会直接结算奖励（不播放战斗动画）。资源本每日限 ${RESOURCE_STAGE.dailyLimit} 次、每次 ${RESOURCE_STAGE.cost} 体力，只产金币 / 灵露 / 经验。`
              : sweepTarget.mode === 'stone'
                ? `扫荡会直接结算奖励（不播放战斗动画）。契约本每日限 ${STONE_STAGE.dailyLimit} 次、每次 ${STONE_STAGE.cost} 体力，产出契约石与少量金币 / 灵露。`
                : '扫荡会连续模拟战斗并直接结算奖励（不播放战斗动画）。若中途失败或体力不足会自动停止。'}
          </div>
          <div className="row gap6 mb8">
            {(sweepTarget.mode === 'resource' || sweepTarget.mode === 'stone'
              ? [1, 2, 3, 5].filter((n) => n <= (sweepTarget.maxRuns ?? 1))
              : [1, 3, 5, 10]
            ).map((n) => (
              <button
                key={n}
                type="button"
                className={`chip ${sweepTarget.runs === n ? 'active' : ''}`}
                style={{ flex: 1, textAlign: 'center' }}
                data-testid={`sweep-runs-${n}`}
                onClick={() => { playSfx('click'); setSweepTarget({ ...sweepTarget, runs: n }); }}
              >
                ×{n}
              </button>
            ))}
          </div>
          <div className="kv">
            <span className="k">单次体力</span>
            <span className="v">{sweepTarget.cost}</span>
          </div>
          {(sweepTarget.mode === 'resource' || sweepTarget.mode === 'stone') && (
            <div className="kv">
              <span className="k">今日剩余次数</span>
              <span className="v">{sweepTarget.maxRuns ?? 0}</span>
            </div>
          )}
          <div className="kv">
            <span className="k">总消耗体力</span>
            <span className="v t-cyan">{sweepTarget.cost * sweepTarget.runs}（当前 {resources.stamina}）</span>
          </div>
        </Modal>
      )}
    </div>
  );
}
