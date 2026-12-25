import { lazy, Suspense, useEffect, useRef } from 'react';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { ToastHost, ConfirmHost } from './components/Overlays';
import { SwUpdatePrompt } from './components/SwUpdatePrompt';
import { useGame } from './game/store';
import { useUi } from './game/uiStore';
import { getSaveLoadStatus } from './game/save';
import { msSinceFirstSeen, trackOnce } from './game/telemetry';
import { setMusicScene, startMusic, unlockAudio } from './audio/sfxBridge';
import type { MusicScene } from './audio/sfx';
import { setPowerSave } from './game/powerSave';

// 重型页面与弹窗按需加载，缩小首屏入口体积；首屏依赖组件保持同步加载
const HomeScreen = lazy(() => import('./screens/HomeScreen').then((m) => ({ default: m.HomeScreen })));
const AdventureScreen = lazy(() => import('./screens/AdventureScreen').then((m) => ({ default: m.AdventureScreen })));
const MonstersScreen = lazy(() => import('./screens/MonstersScreen').then((m) => ({ default: m.MonstersScreen })));
const SummonScreen = lazy(() => import('./screens/SummonScreen').then((m) => ({ default: m.SummonScreen })));
const RunesScreen = lazy(() => import('./screens/RunesScreen').then((m) => ({ default: m.RunesScreen })));
const BattleScreen = lazy(() => import('./screens/BattleScreen').then((m) => ({ default: m.BattleScreen })));
const ModalHost = lazy(() => import('./modals/ModalHost').then((m) => ({ default: m.ModalHost })));
const Onboarding = lazy(() => import('./modals/Onboarding').then((m) => ({ default: m.Onboarding })));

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
  const contentRef = useRef<HTMLElement>(null);
  const hasModal = useUi((s) =>
    Boolean(
      s.teamModalOpen ||
        s.collectionOpen ||
        s.speciesInfoId ||
        s.missionsOpen ||
        s.shopOpen ||
        s.settingsOpen ||
        s.checkinOpen ||
        s.monsterDetailId ||
        s.starUpId ||
        s.runeDetailId ||
        s.gachaResults ||
        s.sweepModal
    )
  );

  // 切换页签时回到内容顶部，避免从召唤页返回主页时停在滚动中段看不到引导横幅
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  // 存档异常提示：损坏（已备份重开）/ 高版本（已备份并锁定写入，提示更新）
  useEffect(() => {
    const status = getSaveLoadStatus();
    if (status === 'corrupted') {
      useUi.getState().toast('本地存档已损坏，已备份原档并重新开始', 'error');
    } else if (status === 'newer') {
      useUi.getState().toast('存档来自更新版本，请更新后再玩（原存档已备份）', 'error');
    }
  }, []);

  // 漏斗：完成引导后首次进入主页视为新手引导完成
  useEffect(() => {
    if (onboarded) trackOnce('tutorial_done', { ms: msSinceFirstSeen() });
  }, [onboarded]);

  // 省电模式：把设置同步到 <html class="power-save">（CSS 压缩动画）与精灵帧循环
  const powerSave = useGame((s) => s.settings.powerSave);
  useEffect(() => {
    setPowerSave(powerSave);
  }, [powerSave]);

  // 体力恢复：每 5 秒结算一次（显示层每秒钟自行推算）
  useEffect(() => {
    useGame.getState().tickStamina();
    const t = window.setInterval(() => {
      useGame.getState().tickStamina();
    }, 5000);
    return () => window.clearInterval(t);
  }, []);

  // BGM 合成器场景变体（W4 D5 余量项）：按当前屏幕 / 页签切换旋律移调、音色与速度
  const musicScene: MusicScene =
    screen === 'battle' ? 'battle' : tab === 'summon' ? 'summon' : tab === 'adventure' ? 'adventure' : tab === 'runes' ? 'runes' : 'home';
  useEffect(() => {
    setMusicScene(musicScene);
  }, [musicScene]);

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
    <div className={`app ${screen === 'battle' ? 'in-battle' : ''}`} data-testid="app">
      <aside className="desktop-note" data-testid="desktop-note">
        <div className="dn-title">星契灵兽</div>
        <div className="dn-sub">竖屏像素回合制 · 桌面端居中显示</div>
        <div className="dn-line">建议在手机或窄窗口中体验；桌面端可用鼠标完成召唤、编队、符文与战斗操作。</div>
      </aside>
      {screen === 'battle' ? (
        <Suspense fallback={<ScreenFallback />}>
          <BattleScreen />
        </Suspense>
      ) : (
        <>
          <TopBar />
          <main className="content" data-testid="content" ref={contentRef}>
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
      <SwUpdatePrompt />
      <ToastHost />
      <ConfirmHost />
      {!onboarded && (
        <Suspense fallback={null}>
          <Onboarding />
        </Suspense>
      )}
    </div>
  );
}
