import { TeamModal } from './TeamModal';
import { CollectionModal, SpeciesInfoModal } from './CollectionModal';
import { MissionsModal } from './MissionsModal';
import { ShopModal } from './ShopModal';
import { SettingsModal } from './SettingsModal';
import { MonsterDetailModal } from './MonsterDetailModal';
import { StarUpModal } from './StarUpModal';
import { RuneDetailModal } from './RuneDetailModal';
import { GachaModal } from './GachaModal';
import { SweepModal } from './SweepModal';
import { CheckinModal } from './CheckinModal';

/**
 * 弹窗渲染顺序即层级顺序（同 z-index 下后渲染的在上层）：
 * 灵兽详情 → 升星 / 符文详情 → 抽卡 / 扫荡结果
 */
export function ModalHost() {
  return (
    <>
      <TeamModal />
      <CollectionModal />
      <SpeciesInfoModal />
      <MissionsModal />
      <ShopModal />
      <SettingsModal />
      <MonsterDetailModal />
      <StarUpModal />
      <RuneDetailModal />
      <GachaModal />
      <SweepModal />
      <CheckinModal />
    </>
  );
}
