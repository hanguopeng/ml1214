import { create } from 'zustand';
import type { BattleMode, GachaResult } from './types';
import type { SweepOutcome } from './store';
import { track } from './telemetry';

export type Tab = 'home' | 'adventure' | 'monsters' | 'summon' | 'runes';

export interface ToastItem {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'error' | 'reward';
}

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface BattleConfig {
  mode: BattleMode;
  id: string;
}

export type AdventureTab = 'story' | 'dungeon' | 'tower' | 'resource';

/** 可扫荡的模式：战斗模式 + 资源本 / 契约本（资源本与契约本只有扫荡，不进入战斗界面） */
export type SweepMode = BattleMode | 'resource' | 'stone';

export interface SweepModalState {
  outcome: SweepOutcome;
  mode: SweepMode;
  id: string;
}

export type MissionsTab = 'tasks' | 'daily' | 'achievements';

interface UiState {
  tab: Tab;
  adventureTab: AdventureTab;
  selectedChapter: number;
  selectedStageId: string;
  selectedFloor: number;
  selectedTowerFloor: number;
  screen: 'main' | 'battle';
  battleConfig: BattleConfig | null;
  battleKey: number;
  lastBattleSeed: number | null;
  monsterDetailId: string | null;
  teamModalOpen: boolean;
  runeDetailId: string | null;
  starUpId: string | null;
  collectionOpen: boolean;
  speciesInfoId: string | null;
  missionsOpen: boolean;
  missionsTab: MissionsTab;
  shopOpen: boolean;
  settingsOpen: boolean;
  checkinOpen: boolean;
  gachaResults: GachaResult[] | null;
  sweepModal: SweepModalState | null;
  toasts: ToastItem[];
  confirm: ConfirmState | null;

  setTab: (tab: Tab) => void;
  setAdventureTab: (tab: AdventureTab) => void;
  selectChapter: (chapter: number) => void;
  selectStage: (id: string) => void;
  selectFloor: (floor: number) => void;
  selectTowerFloor: (floor: number) => void;
  startBattle: (config: BattleConfig) => void;
  retryBattle: () => void;
  leaveBattle: () => void;
  setLastBattleSeed: (seed: number) => void;
  openMonster: (id: string) => void;
  closeMonster: () => void;
  openTeamModal: () => void;
  closeTeamModal: () => void;
  openRune: (id: string) => void;
  closeRune: () => void;
  openStarUp: (id: string) => void;
  closeStarUp: () => void;
  openCollection: () => void;
  closeCollection: () => void;
  openSpeciesInfo: (id: string) => void;
  closeSpeciesInfo: () => void;
  setMissionsOpen: (open: boolean) => void;
  setMissionsTab: (tab: MissionsTab) => void;
  setShopOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setCheckinOpen: (open: boolean) => void;
  setGachaResults: (results: GachaResult[] | null) => void;
  setSweepModal: (state: SweepModalState | null) => void;
  toast: (text: string, kind?: ToastItem['kind']) => void;
  dismissToast: (id: number) => void;
  openConfirm: (state: ConfirmState) => void;
  closeConfirm: () => void;
}

let toastSeq = 1;

export const useUi = create<UiState>((set, get) => ({
  tab: 'home',
  adventureTab: 'story',
  selectedChapter: 1,
  selectedStageId: '1-1',
  selectedFloor: 1,
  selectedTowerFloor: 1,
  screen: 'main',
  battleConfig: null,
  battleKey: 0,
  lastBattleSeed: null,
  monsterDetailId: null,
  teamModalOpen: false,
  runeDetailId: null,
  starUpId: null,
  collectionOpen: false,
  speciesInfoId: null,
  missionsOpen: false,
  missionsTab: 'tasks',
  shopOpen: false,
  settingsOpen: false,
  checkinOpen: false,
  gachaResults: null,
  sweepModal: null,
  toasts: [],
  confirm: null,

  setTab: (tab) => set({ tab }),
  setAdventureTab: (adventureTab) => set({ adventureTab }),
  selectChapter: (selectedChapter) => set({ selectedChapter }),
  selectStage: (selectedStageId) => set({ selectedStageId }),
  selectFloor: (selectedFloor) => set({ selectedFloor }),
  selectTowerFloor: (selectedTowerFloor) => set({ selectedTowerFloor }),
  startBattle: (battleConfig) => {
    track('battle_start', { mode: battleConfig.mode, id: battleConfig.id });
    set((s) => ({
      screen: 'battle',
      battleConfig,
      battleKey: s.battleKey + 1,
      teamModalOpen: false,
      monsterDetailId: null,
      starUpId: null,
      runeDetailId: null,
      sweepModal: null,
    }));
  },
  retryBattle: () => set((s) => ({ battleKey: s.battleKey + 1 })),
  leaveBattle: () => set({ screen: 'main', battleConfig: null }),
  setLastBattleSeed: (lastBattleSeed) => set({ lastBattleSeed }),
  openMonster: (id) => set({ monsterDetailId: id }),
  closeMonster: () => set({ monsterDetailId: null }),
  openTeamModal: () => set({ teamModalOpen: true }),
  closeTeamModal: () => set({ teamModalOpen: false }),
  openRune: (id) => set({ runeDetailId: id }),
  closeRune: () => set({ runeDetailId: null }),
  openStarUp: (id) => set({ starUpId: id }),
  closeStarUp: () => set({ starUpId: null }),
  openCollection: () => set({ collectionOpen: true }),
  closeCollection: () => set({ collectionOpen: false }),
  openSpeciesInfo: (id) => set({ speciesInfoId: id }),
  closeSpeciesInfo: () => set({ speciesInfoId: null }),
  setMissionsOpen: (missionsOpen) => set({ missionsOpen }),
  setMissionsTab: (missionsTab) => set({ missionsTab }),
  setShopOpen: (shopOpen) => set({ shopOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setCheckinOpen: (checkinOpen) => set({ checkinOpen }),
  setGachaResults: (gachaResults) => set({ gachaResults }),
  setSweepModal: (sweepModal) => set({ sweepModal }),
  toast: (text, kind = 'info') => {
    const id = toastSeq++;
    // 同一时刻只保留最新一条 toast，避免连续操作时多条提示叠在一起遮挡弹窗内容
    set({ toasts: [{ id, text, kind }] });
    setTimeout(() => {
      get().dismissToast(id);
    }, 2600);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openConfirm: (confirm) => set({ confirm }),
  closeConfirm: () => set({ confirm: null }),
}));
