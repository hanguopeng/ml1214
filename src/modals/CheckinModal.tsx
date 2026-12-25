import { Btn, Icon, Modal } from '../components/ui';
import { useGame, checkinView } from '../game/store';
import { useUi } from '../game/uiStore';
import type { CheckinReward } from '../data/checkin';
import { formatNum, POTION_META } from '../game/constants';
import { playSfx } from '../audio/sfx';

export function checkinRewardText(r: CheckinReward['reward']): string {
  const parts: string[] = [];
  if (r.stamina) parts.push(`体力 ${r.stamina}`);
  if (r.gold) parts.push(`金币 ${formatNum(r.gold)}`);
  if (r.potionSmall) parts.push(`${POTION_META.small.name}×${r.potionSmall}`);
  if (r.potionMedium) parts.push(`${POTION_META.medium.name}×${r.potionMedium}`);
  if (r.potionLarge) parts.push(`${POTION_META.large.name}×${r.potionLarge}`);
  if (r.runeDust) parts.push(`符文粉尘 ${r.runeDust}`);
  return parts.join(' · ');
}

/** 7 日累计签到弹窗（非连续：断签不清零，同日不可重复领取） */
export function CheckinModal() {
  const open = useUi((s) => s.checkinOpen);
  const setOpen = useUi((s) => s.setCheckinOpen);
  const toast = useUi((s) => s.toast);
  const checkin = useGame((s) => s.checkin);

  if (!open) return null;
  const view = checkinView({ checkin });
  /** 今日已签到：还能继续签（未领完）但今日不可再领 */
  const signedToday = !view.canClaim && view.nextDay > 0;

  const claim = () => {
    const out = useGame.getState().claimCheckin();
    if (!out) {
      playSfx('error');
      toast('今日已签到，明天再来', 'info');
      return;
    }
    playSfx('coin');
    toast(`签到成功：第 ${out.day} 天 · ${checkinRewardText(out.reward.reward)}`, 'reward');
  };

  return (
    <Modal
      title="7 日累计签到"
      onClose={() => setOpen(false)}
      testId="checkin-modal"
      footer={
        <Btn grow onClick={() => setOpen(false)}>
          关闭
        </Btn>
      }
    >
      <div className="row between mb8">
        <div className="fs12 t-muted">
          累计签到 <span className="t-gold bold" data-testid="checkin-progress">{view.totalDays}/7</span> 天
        </div>
        <div className="fs11 t-dim">断签不清零 · 每日可签 1 次</div>
      </div>

      <div className="checkin-grid mb8">
        {view.days.map(({ def, claimed, current }) => (
          <div
            key={def.day}
            className={`checkin-day ${claimed ? 'claimed' : ''} ${current ? 'current' : ''}`}
            data-testid={`checkin-day-${def.day}`}
          >
            <div className="cd-head">第 {def.day} 天</div>
            <div className="cd-icon">
              <Icon name={def.icon} size={20} />
            </div>
            <div className="cd-reward">{checkinRewardText(def.reward)}</div>
            <div className="cd-state">
              {claimed ? '已领取' : current ? (signedToday ? '明日可领' : '今日可领') : '待解锁'}
            </div>
          </div>
        ))}
      </div>

      <div className="panel tight dark fs11 t-muted mb8" style={{ lineHeight: 1.5 }}>
        奖励只含体力 / 灵露 / 金币与符文粉尘（第 5~7 天），不含召唤卷与钻石；累计 7 天可领取全部奖励。
      </div>

      <Btn grow sfx="confirm" disabled={!view.canClaim} testId="checkin-claim" onClick={claim}>
        <Icon name="gift" size={16} />{' '}
        {view.nextDay
          ? signedToday
            ? `今日已签到 · 明日可领第 ${view.nextDay} 天`
            : `签到领取 · 第 ${view.nextDay} 天`
          : '7 天奖励已全部领取'}
      </Btn>
    </Modal>
  );
}
