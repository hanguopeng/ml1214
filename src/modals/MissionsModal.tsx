import { useMemo } from 'react';
import { Bar, Btn, Icon, Modal, Tag } from '../components/ui';
import {
  useGame,
  missionViews,
  dailyMissionViews,
  achievementViews,
  sortMissionViews,
} from '../game/store';
import { useUi } from '../game/uiStore';
import type { MissionsTab } from '../game/uiStore';
import { formatNum } from '../game/constants';
import { playSfx } from '../audio/sfx';
import type { AchievementDef, RewardSummary } from '../game/types';

type RewardLike = Partial<
  Pick<RewardSummary, 'gold' | 'gems' | 'scrolls' | 'potionSmall' | 'potionMedium' | 'potionLarge'>
>;

function rewardText(r: RewardLike): string {
  const parts: string[] = [];
  if (r.gold) parts.push(`金币 ${formatNum(r.gold)}`);
  if (r.gems) parts.push(`钻石 ${r.gems}`);
  if (r.scrolls) parts.push(`召唤卷 ${r.scrolls}`);
  if (r.potionSmall) parts.push(`小灵露 ${r.potionSmall}`);
  if (r.potionMedium) parts.push(`中灵露 ${r.potionMedium}`);
  if (r.potionLarge) parts.push(`大灵露 ${r.potionLarge}`);
  return parts.join(' · ') || '奖励';
}

function summaryText(r: RewardLike): string {
  const parts: string[] = [];
  if (r.gold) parts.push(`金币 +${formatNum(r.gold)}`);
  if (r.gems) parts.push(`钻石 +${r.gems}`);
  if (r.scrolls) parts.push(`召唤卷 +${r.scrolls}`);
  if (r.potionSmall) parts.push(`小灵露 +${r.potionSmall}`);
  if (r.potionMedium) parts.push(`中灵露 +${r.potionMedium}`);
  if (r.potionLarge) parts.push(`大灵露 +${r.potionLarge}`);
  return parts.join(' · ');
}

const TIER_LABEL: Record<NonNullable<AchievementDef['tier']>, string> = {
  bronze: '铜',
  silver: '银',
  gold: '金',
};

const TAB_TITLE: Record<MissionsTab, string> = {
  tasks: '成就任务',
  daily: '每日任务',
  achievements: '成就殿堂',
};

export function MissionsModal() {
  const open = useUi((s) => s.missionsOpen);
  const setOpen = useUi((s) => s.setMissionsOpen);
  const tab = useUi((s) => s.missionsTab);
  const setTab = useUi((s) => s.setMissionsTab);
  const toast = useUi((s) => s.toast);

  const stats = useGame((s) => s.stats);
  const missionsClaimed = useGame((s) => s.missionsClaimed);
  const daily = useGame((s) => s.daily);
  const discovered = useGame((s) => s.discovered);
  const clearedStages = useGame((s) => s.clearedStages);
  const clearedDungeonFloors = useGame((s) => s.clearedDungeonFloors);
  const achievementsClaimed = useGame((s) => s.achievementsClaimed);

  const taskViews = useMemo(() => missionViews({ stats, missionsClaimed }), [stats, missionsClaimed]);
  const dailyViews = useMemo(() => dailyMissionViews({ daily }), [daily]);
  const achViews = useMemo(
    () =>
      achievementViews({
        stats,
        discovered,
        clearedStages,
        clearedDungeonFloors,
        achievementsClaimed,
      }),
    [stats, discovered, clearedStages, clearedDungeonFloors, achievementsClaimed]
  );

  if (!open) return null;

  const viewsByTab: Record<MissionsTab, typeof taskViews> = {
    tasks: taskViews,
    daily: dailyViews,
    achievements: achViews,
  };
  const activeViews = sortMissionViews(viewsByTab[tab]);

  const claimableByTab: Record<MissionsTab, number> = {
    tasks: taskViews.filter((v) => v.complete && !v.claimed).length,
    daily: dailyViews.filter((v) => v.complete && !v.claimed).length,
    achievements: achViews.filter((v) => v.complete && !v.claimed).length,
  };

  const claimable = claimableByTab[tab];
  const claimedCount = activeViews.filter((v) => v.claimed).length;

  const claimOne = (id: string): Partial<RewardSummary> | null => {
    const g = useGame.getState();
    if (tab === 'tasks') return g.claimMission(id);
    if (tab === 'daily') return g.claimDailyMission(id);
    return g.claimAchievement(id);
  };

  const handleClaim = (id: string) => {
    const res = claimOne(id);
    if (!res) {
      playSfx('error');
      toast('尚未达成或已领取', 'error');
      return;
    }
    playSfx('coin');
    const def = activeViews.find((v) => v.def.id === id)?.def;
    toast(`领取成功：${def ? rewardText(def.reward) : '奖励'}`, 'reward');
  };

  const handleClaimAll = () => {
    let n = 0;
    const total: RewardLike = {};
    for (const v of activeViews) {
      if (v.complete && !v.claimed) {
        const res = claimOne(v.def.id);
        if (res) {
          n++;
          total.gold = (total.gold ?? 0) + (res.gold ?? 0);
          total.gems = (total.gems ?? 0) + (res.gems ?? 0);
          total.scrolls = (total.scrolls ?? 0) + (res.scrolls ?? 0);
          total.potionSmall = (total.potionSmall ?? 0) + (res.potionSmall ?? 0);
          total.potionMedium = (total.potionMedium ?? 0) + (res.potionMedium ?? 0);
          total.potionLarge = (total.potionLarge ?? 0) + (res.potionLarge ?? 0);
        }
      }
    }
    if (n > 0) {
      playSfx('coin');
      toast(`已领取 ${n} 项奖励：${summaryText(total)}`, 'reward');
    }
  };

  const tabs: { key: MissionsTab; label: string }[] = [
    { key: 'tasks', label: '任务' },
    { key: 'daily', label: '每日' },
    { key: 'achievements', label: '成就' },
  ];

  return (
    <Modal
      title={`${TAB_TITLE[tab]}（${claimedCount}/${activeViews.length}）`}
      onClose={() => setOpen(false)}
      testId="missions-modal"
      footer={
        <>
          <Btn variant="ghost" grow onClick={() => setOpen(false)}>
            关闭
          </Btn>
          <Btn grow disabled={claimable === 0} testId="claim-all-missions" onClick={handleClaimAll}>
            <Icon name="gift" size={16} /> 一键领取{claimable > 0 ? `（${claimable}）` : ''}
          </Btn>
        </>
      }
    >
      <div className="missions-tabs" role="tablist">
        {tabs.map((t) => {
          const count = claimableByTab[t.key];
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`missions-tab ${tab === t.key ? 'active' : ''}`}
              data-testid={`missions-tab-${t.key}`}
              onClick={() => {
                playSfx('click');
                setTab(t.key);
              }}
            >
              <span>{t.label}</span>
              {count > 0 && <span className="missions-tab-badge">{count > 99 ? '99+' : count}</span>}
            </button>
          );
        })}
      </div>

      {tab === 'daily' && <div className="daily-hint">每日 0 点重置 · 当日有效</div>}

      <div className="fs11 t-muted mb8" style={{ lineHeight: 1.5 }}>
        {tab === 'daily'
          ? `每日任务当天完成并领取，奖励直接发放到背包。已领取 ${claimedCount} 个，可领取 ${claimable} 个。`
          : tab === 'achievements'
            ? `长期成就，达成后记得回来领取奖励。已领取 ${claimedCount} 个，可领取 ${claimable} 个。`
            : `完成任务后记得回来领取奖励，奖励会直接发放到背包。已领取 ${claimedCount} 个，可领取 ${claimable} 个。`}
      </div>

      {activeViews.map((v) => {
        const tier = tab === 'achievements' ? (v.def as AchievementDef).tier : undefined;
        return (
          <div
            key={v.def.id}
            className={`mission-item ${v.complete ? 'complete' : ''} ${v.claimed ? 'claimed' : ''}`}
          >
            <div className="mi-icon">
              <Icon name={v.def.icon} size={20} />
            </div>
            <div className="grow">
              <div className="row gap6 wrap">
                <span className="mi-title">{v.def.title}</span>
                {tier && <span className={`ach-tier ${tier}`}>{TIER_LABEL[tier]}</span>}
                {v.claimed && <Tag color="dark">已领取</Tag>}
                {!v.claimed && v.complete && <Tag color="green">可领取</Tag>}
              </div>
              <div className="mi-desc">{v.def.desc}</div>
              <div className="row gap6 mt4">
                <Bar
                  thin
                  className="grow"
                  value={v.progress}
                  max={v.def.target}
                  label={`${v.progress}/${v.def.target}`}
                />
              </div>
              <div className="mi-reward">{rewardText(v.def.reward)}</div>
            </div>
            <Btn
              size="sm"
              variant={v.complete && !v.claimed ? 'gold' : 'ghost'}
              sfx={null}
              disabled={!v.complete || v.claimed}
              testId={`claim-${v.def.id}`}
              onClick={() => handleClaim(v.def.id)}
            >
              {v.claimed ? '已领' : v.complete ? '领取' : '进行中'}
            </Btn>
          </div>
        );
      })}
    </Modal>
  );
}
