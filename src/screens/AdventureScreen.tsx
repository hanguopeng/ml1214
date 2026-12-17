import { useMemo, useState } from 'react';
import { Btn, Icon, Modal, Sprite, Stars, Tag } from '../components/ui';
import { useGame, teamPower, isStageUnlocked, isFloorUnlocked } from '../game/store';
import { useUi } from '../game/uiStore';
import { CHAPTERS, STAGES, DUNGEON_FLOORS, DUNGEON_MAP, STAGE_MAP } from '../data/stages';
import { getSpecies } from '../data/species';
import { RUNE_SETS } from '../data/runes';
import { formatNum, POTION_META } from '../game/constants';
import type { BattleMode, EnemySpec } from '../game/types';
import { playSfx } from '../audio/sfx';

function EnemyPreview({ waves }: { waves: EnemySpec[][] }) {
  return (
    <div className="col gap4">
      {waves.map((wave, wi) => (
        <div key={wi} className="row gap4 wrap">
          <span className="fs10 t-dim" style={{ width: 34, flexShrink: 0 }}>第{wi + 1}波</span>
          {wave.map((e, i) => {
            const sp = getSpecies(e.speciesId);
            return (
              <span key={i} className={`enemy-chip ${e.boss ? 'boss' : ''}`} title={`${sp.name} ${e.star}★ Lv.${e.level}`}>
                <Sprite speciesId={e.speciesId} scale={2} size={22} />
                {sp.name} {e.star}★ Lv.{e.level}
                {e.boss ? ' · BOSS' : ''}
              </span>
            );
          })}
        </div>
      ))}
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

export function AdventureScreen() {
  const adventureTab = useUi((s) => s.adventureTab);
  const setAdventureTab = useUi((s) => s.setAdventureTab);
  const selectedChapter = useUi((s) => s.selectedChapter);
  const selectChapter = useUi((s) => s.selectChapter);
  const selectedStageId = useUi((s) => s.selectedStageId);
  const selectStage = useUi((s) => s.selectStage);
  const selectedFloor = useUi((s) => s.selectedFloor);
  const selectFloor = useUi((s) => s.selectFloor);
  const startBattle = useUi((s) => s.startBattle);
  const setSweepModal = useUi((s) => s.setSweepModal);
  const toast = useUi((s) => s.toast);

  const clearedStages = useGame((s) => s.clearedStages);
  const stageStars = useGame((s) => s.stageStars);
  const clearedFloors = useGame((s) => s.clearedDungeonFloors);
  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);
  const resources = useGame((s) => s.resources);

  const [sweepTarget, setSweepTarget] = useState<{ mode: BattleMode; id: string; cost: number; runs: number } | null>(null);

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

  const openSweep = (mode: BattleMode, id: string, cost: number, cleared: boolean, unlocked: boolean) => {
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
    setSweepTarget({ mode, id, cost, runs: 1 });
  };

  const confirmSweep = () => {
    if (!sweepTarget) return;
    const { mode, id, runs } = sweepTarget;
    const outcome = useGame.getState().sweep(mode, id, runs);
    setSweepTarget(null);
    if (outcome.attempts === 0) {
      const msg =
        outcome.reason === 'stamina'
          ? '体力不足，无法扫荡'
          : outcome.reason === 'defeat'
            ? '队伍战力不足，扫荡失败'
            : outcome.reason === 'team'
              ? '请先编队上阵'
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
              <div className="fs11 t-muted mb4">敌方阵容</div>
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
                  <div className="fs11 t-muted mb4">敌方阵容</div>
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
            扫荡会连续模拟战斗并直接结算奖励（不播放战斗动画）。若中途失败或体力不足会自动停止。
          </div>
          <div className="row gap6 mb8">
            {[1, 3, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                className={`chip ${sweepTarget.runs === n ? 'active' : ''}`}
                style={{ flex: 1, textAlign: 'center' }}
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
          <div className="kv">
            <span className="k">总消耗体力</span>
            <span className="v t-cyan">{sweepTarget.cost * sweepTarget.runs}（当前 {resources.stamina}）</span>
          </div>
        </Modal>
      )}
    </div>
  );
}
