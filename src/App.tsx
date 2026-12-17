import { lazy, Suspense, useEffect } from 'react';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { ToastHost, ConfirmHost } from './components/Overlays';
import { Onboarding } from './modals/Onboarding';
import { useGame } from './game/store';
import { useUi } from './game/uiStore';
import { startMusic, unlockAudio } from './audio/sfx';

// 重型页面与弹窗按需加载，缩小首屏入口体积；首屏依赖组件保持同步加载
const HomeScreen = lazy(() => import('./screens/HomeScreen').then((m) => ({ default: m.HomeScreen })));
const AdventureScreen = lazy(() => import('./screens/AdventureScreen').then((m) => ({ default: m.AdventureScreen })));
const MonstersScreen = lazy(() => import('./screens/MonstersScreen').then((m) => ({ default: m.MonstersScreen })));
const SummonScreen = lazy(() => import('./screens/SummonScreen').then((m) => ({ default: m.SummonScreen })));
const RunesScreen = lazy(() => import('./screens/RunesScreen').then((m) => ({ default: m.RunesScreen })));
const BattleScreen = lazy(() => import('./screens/BattleScreen').then((m) => ({ default: m.BattleScreen })));
const ModalHost = lazy(() => import('./modals/ModalHost').then((m) => ({ default: m.ModalHost })));

function ScreenFallback() {
  return (
    <div data-testid="screen-loading" style={{ padding: 24, textAlign: 'center' }}>
      载入中…
    </div>
  );
}

export default function App() {
  const onboarded = useGame((s) => s.onboarded);
  const screen = useUi((s) => s.screen);
  const tab = useUi((s) => s.tab);
  const hasModal = useUi((s) =>
    Boolean(
      s.teamModalOpen ||
        s.collectionOpen ||
        s.speciesInfoId ||
        s.missionsOpen ||
        s.shopOpen ||
        s.settingsOpen ||
        s.monsterDetailId ||
        s.starUpId ||
        s.runeDetailId ||
        s.gachaResults ||
        s.sweepModal
    )
  );

  // 体力恢复：每 5 秒结算一次（显示层每秒钟自行推算）
  useEffect(() => {
    useGame.getState().tickStamina();
    const t = window.setInterval(() => {
      useGame.getState().tickStamina();
    }, 5000);
    return () => window.clearInterval(t);
  }, []);

  // BGM 与浏览器音频解锁
  useEffect(() => {
    startMusic();
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <div className="app" data-testid="app">
      {screen === 'battle' ? (
        <Suspense fallback={<ScreenFallback />}>
          <BattleScreen />
        </Suspense>
      ) : (
        <>
          <TopBar />
          <main className="content" data-testid="content">
            <Suspense fallback={<ScreenFallback />}>
              {tab === 'home' && <HomeScreen />}
              {tab === 'adventure' && <AdventureScreen />}
              {tab === 'monsters' && <MonstersScreen />}
              {tab === 'summon' && <SummonScreen />}
              {tab === 'runes' && <RunesScreen />}
            </Suspense>
          </main>
          <BottomNav />
        </>
      )}
      {hasModal && (
        <Suspense fallback={null}>
          <ModalHost />
        </Suspense>
      )}
      <ToastHost />
      <ConfirmHost />
      {!onboarded && <Onboarding />}
    </div>
  );
}
