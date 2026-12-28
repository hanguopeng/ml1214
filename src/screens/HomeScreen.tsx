import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { Btn, Icon, SectionHead, Sprite, Stars, elementVars, ElementBadge } from '../components/ui';
import {
  useGame,
  teamMonsters,
  teamPower,
  getNextStage,
  getNextFloor,
  missionViews,
  dailyMissionViews,
  achievementViews,
  collectionViews,
  monsterStats,
  tutorialView,
  checkinView,
} from '../game/store';
import { useUi } from '../game/uiStore';
import { SPECIES_LIST, getSpecies } from '../data/species';
import { ELEMENTS, MAX_STAR, STAR_UP_COST, formatNum, maxStamina } from '../game/constants';
import { maxLevelOf } from '../game/stats';
import { SKILL_MAX_LEVEL, maxSkillLevelForStar } from '../game/skills';
import { staminaDisplay } from '../game/progression';
import { CHAPTERS, DUNGEON_FLOORS } from '../data/stages';
import { collectionBonus } from '../game/bonds';
import { playSfx } from '../audio/sfx';
import { track } from '../game/telemetry';

export function HomeScreen() {
  const monsters = useGame((s) => s.monsters);
  const team = useGame((s) => s.team);
  const runes = useGame((s) => s.runes);
  const clearedStages = useGame((s) => s.clearedStages);
  const clearedDungeonFloors = useGame((s) => s.clearedDungeonFloors);
  const stats = useGame((s) => s.stats);
  const missionsClaimed = useGame((s) => s.missionsClaimed);
  const daily = useGame((s) => s.daily);
  const discovered = useGame((s) => s.discovered);
  const achievementsClaimed = useGame((s) => s.achievementsClaimed);
  const collectionClaimed = useGame((s) => s.collectionClaimed);
  const player = useGame((s) => s.player);
  const resources = useGame((s) => s.resources);
  const tutorialSkipped = useGame((s) => s.tutorialSkipped ?? false);
  const skipTutorial = useGame((s) => s.skipTutorial);
  const tower = useGame((s) => s.tower);
  const checkinState = useGame((s) => s.checkin);

  const setTab = useUi((s) => s.setTab);
  const setAdventureTab = useUi((s) => s.setAdventureTab);
  const selectChapter = useUi((s) => s.selectChapter);
  const selectStage = useUi((s) => s.selectStage);
  const openTeamModal = useUi((s) => s.openTeamModal);
  const openMonster = useUi((s) => s.openMonster);
  const setMissionsOpen = useUi((s) => s.setMissionsOpen);
  const setMissionsTab = useUi((s) => s.setMissionsTab);
  const setShopOpen = useUi((s) => s.setShopOpen);
  const setSettingsOpen = useUi((s) => s.setSettingsOpen);
  const openCollection = useUi((s) => s.openCollection);
  const openSpeciesInfo = useUi((s) => s.openSpeciesInfo);
  const selectFloor = useUi((s) => s.selectFloor);
  const setCheckinOpen = useUi((s) => s.setCheckinOpen);
  const toast = useUi((s) => s.toast);

  const teamList = useMemo(() => teamMonsters({ monsters, team }), [monsters, team]);
  const power = useMemo(() => teamPower({ monsters, team, runes }), [monsters, team, runes]);
  const nextStage = useMemo(() => getNextStage({ clearedStages }), [clearedStages]);
  const chapter = CHAPTERS.find((c) => c.id === nextStage.chapter) ?? CHAPTERS[0];
  const nextFloor = useMemo(() => getNextFloor({ clearedDungeonFloors }), [clearedDungeonFloors]);
  const allFloorsCleared = clearedDungeonFloors.includes(nextFloor.floor);
  const dungeonUnlocked = clearedStages.includes('1-4');

  const guide = useMemo(
    () =>
      missionViews({ stats, missionsClaimed })
        .filter((m) => !m.claimed)
        .slice(0, 3),
    [stats, missionsClaimed]
  );

  const taskClaimable = useMemo(
    () => missionViews({ stats, missionsClaimed }).filter((v) => v.complete && !v.claimed).length,
    [stats, missionsClaimed]
  );
  const dailyClaimable = useMemo(
    () => dailyMissionViews({ daily }).filter((v) => v.complete && !v.claimed).length,
    [daily]
  );
  const achClaimable = useMemo(
    () =>
      achievementViews({ stats, discovered, clearedStages, clearedDungeonFloors, achievementsClaimed }).filter(
        (v) => v.complete && !v.claimed
      ).length,
    [stats, discovered, clearedStages, clearedDungeonFloors, achievementsClaimed]
  );
  const collectionClaimable = useMemo(
    () => collectionViews({ discovered, collectionClaimed }).filter((v) => v.complete && !v.claimed).length,
    [discovered, collectionClaimed]
  );
  const missionTotalClaimable = taskClaimable + dailyClaimable + achClaimable;
  const checkin = useMemo(() => checkinView({ checkin: checkinState }), [checkinState]);

  // P0-6：成长里程碑（下一目标与材料路径）：取队伍中战力最高、尚未 6★ 的灵兽
  const milestone = useMemo(() => {
    const sorted = [...teamList].sort((a, b) => monsterStats({ runes }, b).power - monsterStats({ runes }, a).power);
    const target = sorted.find((m) => m.star < MAX_STAR) ?? sorted[0];
    if (!target) return null;
    const tsp = getSpecies(target.speciesId);
    if (target.star >= MAX_STAR) {
      return {
        name: tsp.name,
        star: target.star,
        next: null as number | null,
        need: 0,
        have: 0,
        lvCap: maxLevelOf(target.star),
        skillCap: Math.min(SKILL_MAX_LEVEL, maxSkillLevelForStar(target.star)),
      };
    }
    const need = STAR_UP_COST[target.star] ?? 0;
    const have = monsters.filter((m) => m.id !== target.id && m.star === target.star).length;
    return {
      name: tsp.name,
      star: target.star,
      next: target.star + 1,
      need,
      have,
      lvCap: maxLevelOf(target.star),
      skillCap: Math.min(SKILL_MAX_LEVEL, maxSkillLevelForStar(target.star + 1)),
    };
  }, [teamList, monsters, runes]);

  const heroSpecies = nextStage.waves[0]?.[0]?.speciesId ?? 'fengrong';
  const chapterBoss = chapter.stages[chapter.stages.length - 1].waves[1]?.[0]?.speciesId ?? 'fengling';

  const goAdventure = () => {
    setAdventureTab('story');
    selectChapter(nextStage.chapter);
    selectStage(nextStage.id);
    setTab('adventure');
  };

  const tut = useMemo(
    () => tutorialView({ stats, tutorialSkipped }),
    [stats, tutorialSkipped]
  );
  const showTutorial = !tutorialSkipped && !tut.allDone && !!tut.current;

  const goTutorial = () => {
    const cur = tut.current;
    if (!cur) return;
    playSfx('click');
    const stepNo = tut.currentIndex + 1;
    track('onboarding_step', { step: `tutorial_${stepNo}` });
    switch (cur.id) {
      case 'm_summon':
        setTab('summon');
        break;
      case 'm_stage11':
        setAdventureTab('story');
        selectChapter(1);
        selectStage('1-1');
        setTab('adventure');
        break;
      case 'm_stage14':
        setAdventureTab('story');
        selectChapter(1);
        selectStage('1-4');
        setTab('adventure');
        break;
      case 'm_dungeon1':
        setTab('adventure');
        setAdventureTab('dungeon');
        selectFloor(1);
        break;
      case 'm_team':
        openTeamModal();
        toast('点击「上阵 / 下阵」调整队伍；第一只上阵的灵兽是队长，队长技全队生效', 'info');
        break;
      case 'm_star3':
        setTab('monsters');
        toast('选一只满级灵兽，点击升星；素材来自同星级狗粮（2★→3★ 需 2 只）', 'info');
        break;
      case 'm_equip':
        setTab('runes');
        toast('在符文背包中选择符文装备，或在灵兽详情使用「一键配装」', 'info');
        break;
      default:
        break;
    }
  };

  const onSkipTutorial = () => {
    skipTutorial();
    playSfx('cancel');
    toast('已跳过新手引导，可随时在「任务」中查看成长目标', 'info');
  };

  return (
    <div>
      {/* 新手引导 */}
      {showTutorial && tut.current && (
        <div className="tut-card" data-testid="tutorial-card">
          <div className="row between gap6">
            <div className="row gap6">
              <Icon name="star" size={16} />
              <span className="fs13 bold t-gold">新手引导</span>
            </div>
            <span className="tut-count" data-testid="tutorial-progress">
              {tut.doneCount}/{tut.steps.length}
            </span>
          </div>
          <div className="tut-dots">
            {tut.steps.map((st, i) => (
              <span
                key={st.id}
                className={`tut-dot ${st.done ? 'done' : ''} ${i === tut.currentIndex ? 'active' : ''}`}
              />
            ))}
          </div>
          <div className="tut-step">
            <div className="tut-step-icon">
              <Icon name={tut.current.icon} size={16} />
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="fs12 bold">
                {tut.currentIndex + 1}. {tut.current.title}
              </div>
              <div className="fs10 t-muted tut-step-desc">{tut.current.desc}</div>
            </div>
            <span className="fs10 t-gold" style={{ flexShrink: 0 }}>
              {tut.current.progress}/{tut.current.target}
            </span>
          </div>
          <div className="row gap6 mt8">
            <Btn size="sm" grow sfx={null} testId="tutorial-go" onClick={goTutorial}>
              <Icon name="sword" size={14} /> 去完成
            </Btn>
            <Btn size="sm" variant="ghost" sfx={null} testId="tutorial-skip" onClick={onSkipTutorial}>
              跳过
            </Btn>
          </div>
        </div>
      )}

      {/* 下一站 */}
      <div className="home-hero">
        <div className="home-hero-art">
          <Sprite speciesId={heroSpecies} scale={4} anim="idle" />
        </div>
        <div className="grow">
          <div className="fs11 t-gold">下一站 · {chapter.name}</div>
          <div className="fs18 bold shadow-text" style={{ lineHeight: 1.25 }}>
            {nextStage.id} {nextStage.name}
          </div>
          <div className="fs11 t-muted mt4" style={{ lineHeight: 1.4 }}>
            消耗体力 {nextStage.cost} · 推荐战力 {formatNum(Math.round(800 + (chapter.id - 1) * 2600 + nextStage.index * 380))}
          </div>
          <div className="row gap6 mt6">
            <Btn size="sm" sfx="confirm" onClick={goAdventure} testId="home-go-adventure">
              <Icon name="sword" size={14} /> 继续冒险
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => { setTab('adventure'); setAdventureTab('dungeon'); }}>
              <Icon name="rune" size={14} /> 符文秘境
            </Btn>
          </div>
        </div>
      </div>

      {/* 队伍 */}
      <SectionHead title="出战队伍" more="编队" onMore={openTeamModal} />
      <div className="panel tight">
        <div className="row between mb6">
          <div className="row gap6">
            <Icon name="sword" size={16} />
            <span className="fs12 t-muted">队伍战力</span>
            <span className="t-gold bold">{formatNum(power)}</span>
          </div>
          <div className="fs11 t-dim">体力 {staminaDisplay(resources.stamina, player.level).overflow > 0 ? staminaDisplay(resources.stamina, player.level).text : `${resources.stamina}/${maxStamina(player.level)}`}</div>
        </div>
        <div className="team-strip">
          {[0, 1, 2, 3].map((i) => {
            const m = teamList[i];
            if (!m) {
              return (
                <div key={`empty-${i}`} className="team-slot empty" onClick={() => { playSfx('click'); openTeamModal(); }}>
                  <Icon name="plus" size={20} />
                  <span className="fs10">空缺</span>
                </div>
              );
            }
            const sp = getSpecies(m.speciesId);
            const st = monsterStats({ runes }, m);
            const runeCount = Object.keys(m.runes).length;
            return (
              <div
                key={m.id}
                className={`team-slot ${m.star >= 5 ? 'star-aura' : ''}`}
                style={elementVars(sp.element) as CSSProperties}
                onClick={() => { playSfx('click'); openMonster(m.id); }}
                data-testid={`home-team-${i}`}
              >
                <div className="ts-lv">Lv.{m.level}</div>
                {runeCount === 0 && (
                  <span className="ts-warn" data-testid={`home-naked-${i}`} title="未装备任何符文，点击前往一键配装">裸装</span>
                )}
                <Sprite speciesId={m.speciesId} scale={4} />
                <div className="ts-name">{sp.name}</div>
                <Stars count={m.star} max={6} size="sm" />
                <div className="fs10 t-gold" style={{ lineHeight: 1.2 }}>{formatNum(st.power)}</div>
              </div>
            );
          })}
        </div>
        <div className="row gap6 mt8">
          <Btn
            size="sm"
            variant="secondary"
            grow
            testId="home-recommend-team"
            onClick={() => {
              useGame.getState().recommendTeam();
              playSfx('confirm');
              useUi.getState().toast('已按战力自动编队', 'success');
            }}
          >
            <Icon name="star" size={14} /> 推荐编队
          </Btn>
          <Btn
            size="sm"
            variant="ghost"
            grow
            testId="home-fodder-team"
            onClick={() => {
              useGame.getState().autoTeamFodder();
              playSfx('confirm');
              useUi.getState().toast('已安排最强灵兽带 3 只狗粮出战', 'success');
            }}
          >
            <Icon name="paw" size={14} /> 狗粮队
          </Btn>
        </div>
      </div>

      {/* 成长里程碑（P0-6） */}
      {milestone && (
        <div className="panel tight milestone-panel mb8" data-testid="growth-milestone">
          <div className="row between gap6">
            <span className="fs12 t-gold bold">下一成长里程碑</span>
            <span className="fs10 t-dim">材料路径</span>
          </div>
          {milestone.next ? (
            <>
              <div className="fs12 mt4">
                {milestone.name} {milestone.star}★ → {milestone.next}★
              </div>
              <div className="fs10 t-muted mt2" style={{ lineHeight: 1.5 }}>
                需要：满级 Lv.{milestone.lvCap} + {milestone.need} 只 {milestone.star}★ 素材（当前已有 {milestone.have}/{milestone.need}）
                · 解锁等级上限 Lv.{maxLevelOf(milestone.next)}、技能上限 Lv.{milestone.skillCap}
              </div>
              <div className="fs10 t-dim mt2">
                素材获取：扫荡章节关卡掉落灵兽 / 星界召唤；升星入口：灵兽 → 升星
              </div>
            </>
          ) : (
            <div className="fs11 t-muted mt4" style={{ lineHeight: 1.5 }}>
              {milestone.name} 已达 6★ 终极形态（技能上限 Lv.{milestone.skillCap}）；继续提升等级、技能与符文强度，挑战星塔与第六章。
            </div>
          )}
        </div>
      )}

      {/* 成长目标 */}
      <SectionHead title="成长目标" more="全部任务" onMore={() => setMissionsOpen(true)} />
      <div className="panel tight">
        {guide.length === 0 && <div className="fs12 t-green tc" style={{ padding: '8px 0' }}>所有任务已完成，继续挑战更高层秘境吧！</div>}
        {guide.map((g) => (
          <div key={g.def.id} className="row gap8" style={{ padding: '5px 0', borderBottom: '1px dashed #352b68' }}>
            <div className="mi-icon" style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#14102e', border: '2px solid #4b3d8f', flexShrink: 0 }}>
              <Icon name={g.def.icon} size={16} />
            </div>
            <div className="grow">
              <div className="fs12">{g.def.title}</div>
              <div className="fs10 t-muted ellipsis">{g.def.desc}</div>
            </div>
            <div className="fs10 t-gold" style={{ flexShrink: 0 }}>
              {g.progress}/{g.def.target}
            </div>
          </div>
        ))}
      </div>

      {/* 快捷入口 */}
      <SectionHead title="快捷入口" />
      <div className="quick-grid">
        <button
          type="button"
          className="quick-btn"
          data-testid="quick-checkin"
          onClick={() => { playSfx('click'); setCheckinOpen(true); }}
        >
          <Icon name="gift" size={26} />
          <span>签到</span>
          <span className="fs10 t-dim">累计 {checkin.totalDays}/7 天</span>
          {checkin.canClaim && <span className="quick-badge">!</span>}
        </button>
        <button
          type="button"
          className="quick-btn"
          data-testid="quick-tower"
          onClick={() => {
            playSfx('click');
            setTab('adventure');
            setAdventureTab('tower');
          }}
        >
          <Icon name="crown" size={26} />
          <span>星塔</span>
          <span className="fs10 t-dim">
            {tower.bestFloor >= 30 ? '已登顶 · 周常开放' : tower.bestFloor > 0 ? `最高 ${tower.bestFloor} 层` : '30 层试炼'}
          </span>
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setTab('summon'); }}>
          <Icon name="star" size={26} />
          <span>星界召唤</span>
          <span className="fs10 t-dim">十连必得4★+</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setTab('adventure'); setAdventureTab('dungeon'); }}>
          <Icon name="rune" size={26} />
          <span>符文秘境</span>
          <span className="fs10 t-dim">
            {dungeonUnlocked
              ? allFloorsCleared
                ? `已通关全部${DUNGEON_FLOORS.length}层`
                : `下一层 第${nextFloor.floor}层`
              : '通关1-4解锁'}
          </span>
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setTab('runes'); }}>
          <Icon name="rune" size={26} />
          <span>符文背包</span>
          <span className="fs10 t-dim">强化 / 配装</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setTab('monsters'); }}>
          <Icon name="paw" size={26} />
          <span>灵兽图鉴</span>
          <span className="fs10 t-dim">升星 / 狗粮</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); openCollection(); }}>
          <Icon name="eye" size={26} />
          <span>星契图鉴</span>
          <span className="fs10 t-dim" data-testid="quick-collection-bonus">
            收集度 {discovered.length}/{SPECIES_LIST.length} · 金币+{collectionBonus(discovered.length, SPECIES_LIST.length).goldPct}%
          </span>
          {collectionClaimable > 0 && (
            <span className="quick-badge" title="有可领取的收集奖励">{collectionClaimable > 99 ? '99+' : collectionClaimable}</span>
          )}
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setSettingsOpen(true); }}>
          <Icon name="gear" size={26} />
          <span>设置</span>
          <span className="fs10 t-dim">音效 / 倍速</span>
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setMissionsTab('tasks'); setMissionsOpen(true); }}>
          <Icon name="book" size={26} />
          <span>任务</span>
          <span className="fs10 t-dim">每日 / 成就</span>
          {missionTotalClaimable > 0 && (
            <span className="quick-badge">{missionTotalClaimable > 99 ? '99+' : missionTotalClaimable}</span>
          )}
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setMissionsTab('daily'); setMissionsOpen(true); }}>
          <Icon name="star" size={26} />
          <span>每日</span>
          <span className="fs10 t-dim">0 点重置</span>
          {dailyClaimable > 0 && (
            <span className="quick-badge">{dailyClaimable > 99 ? '99+' : dailyClaimable}</span>
          )}
        </button>
        <button type="button" className="quick-btn" onClick={() => { playSfx('click'); setMissionsTab('achievements'); setMissionsOpen(true); }}>
          <Icon name="crown" size={26} />
          <span>成就</span>
          <span className="fs10 t-dim">长期目标</span>
          {achClaimable > 0 && (
            <span className="quick-badge">{achClaimable > 99 ? '99+' : achClaimable}</span>
          )}
        </button>
      </div>

      {/* 属性克制提示 */}
      <SectionHead title="属性克制" />
      <div className="panel tight">
        <div className="row between gap4">
          {(['fire', 'wind', 'water'] as const).map((el, i) => (
            <div key={el} className="row gap4" style={{ flex: 1, justifyContent: 'center' }}>
              <ElementBadge element={el} size="sm" />
              <span className="fs11" style={{ color: ELEMENTS[el].color }}>{ELEMENTS[el].name}</span>
              {i < 2 && <span className="fs10 t-dim">▸</span>}
            </div>
          ))}
        </div>
        <div className="fs10 t-dim tc mt4">火克风 · 风克水 · 水克火 · 光暗互克（克制伤害 ×1.25）</div>
        <div className="row gap6 mt6 center">
          <button type="button" className="fs11 t-cyan" style={{ textDecoration: 'underline', cursor: 'pointer' }} onClick={() => { playSfx('click'); openSpeciesInfo('chiyan'); }}>
            查看灵兽图鉴
          </button>
          <span className="t-dim fs10">|</span>
          <button type="button" className="fs11 t-cyan" style={{ textDecoration: 'underline', cursor: 'pointer' }} onClick={() => { playSfx('click'); setShopOpen(true); }}>
            前往商店补充体力
          </button>
        </div>
      </div>
    </div>
  );
}
