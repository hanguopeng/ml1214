import { Btn, Modal, Tag } from '../components/ui';
import { RewardList } from '../components/RewardList';
import { useUi } from '../game/uiStore';
import { STAGE_MAP, DUNGEON_MAP } from '../data/stages';
import { RESOURCE_STAGE, STONE_STAGE } from '../data/resource';
import { formatNum } from '../game/constants';

export function SweepModal() {
  const state = useUi((s) => s.sweepModal);
  const setState = useUi((s) => s.setSweepModal);

  if (!state) return null;
  const { outcome, mode, id } = state;
  const title =
    mode === 'resource'
      ? `扫荡 · ${RESOURCE_STAGE.name}`
      : mode === 'stone'
        ? `扫荡 · ${STONE_STAGE.name}`
        : mode === 'story'
        ? `扫荡 · ${id} ${STAGE_MAP[id]?.name ?? ''}`
        : `扫荡 · ${DUNGEON_MAP[Number(id)]?.name ?? `第${id}层`}`;

  const failed = outcome.attempts - outcome.wins;
  const reasonText =
    outcome.reason === 'stamina'
      ? '体力不足，已提前停止'
      : outcome.reason === 'defeat'
        ? '战斗中落败，已提前停止'
        : outcome.reason === 'team'
          ? '队伍为空，无法继续'
          : outcome.reason === 'limit'
            ? '今日次数已用完，已提前停止'
            : '';

  return (
    <Modal
      title={title}
      center
      onClose={() => setState(null)}
      testId="sweep-modal"
      footer={
        <Btn block onClick={() => setState(null)} testId="sweep-ok">
          确定
        </Btn>
      }
    >
      <div className="sweep-stat">
        <div>
          <div className="ss-v">{outcome.attempts}</div>
          <div className="ss-k">挑战次数</div>
        </div>
        <div>
          <div className="ss-v t-green">{outcome.wins}</div>
          <div className="ss-k">胜利</div>
        </div>
        <div>
          <div className="ss-v t-red">{failed}</div>
          <div className="ss-k">未完成</div>
        </div>
      </div>

      {outcome.reason && (
        <div className="row gap6 mb8">
          <Tag color="red">提示</Tag>
          <span className="fs12 t-red">{reasonText}</span>
        </div>
      )}

      {outcome.summary ? (
        <>
          <div className="fs12 t-gold mb6">
            共扫荡 {outcome.summary.runs ?? outcome.wins} 次，累计获得：
          </div>
          <RewardList summary={outcome.summary} />
        </>
      ) : (
        <div className="empty">本次没有获得任何奖励</div>
      )}

      {outcome.summary && outcome.summary.runes.length > 0 && (
        <div className="fs11 t-muted mt8">
          获得符文 {outcome.summary.runes.length} 枚，最高 {Math.max(...outcome.summary.runes.map((r) => r.grade))}★，总价值约 {formatNum(outcome.summary.runes.reduce((s, r) => s + r.grade * 100, 0))} 分。
        </div>
      )}
    </Modal>
  );
}
