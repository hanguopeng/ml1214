// 首屏音频桥：把合成器 / 音效实现（src/audio/sfx.ts）拆为懒加载 chunk，首屏只保留极轻的转发层，
// 避免 ~10KB 源码的音效表与 BGM 合成器占用首屏 JS 预算（首屏余量不足 2KB）。
import type { MusicScene, SfxName } from './sfx';

type SfxModule = typeof import('./sfx');

let mod: SfxModule | null = null;
let loading: Promise<SfxModule> | null = null;
let desiredScene: MusicScene = 'home';
let wantMusic = false;

function load(): Promise<SfxModule> {
  if (mod) return Promise.resolve(mod);
  if (!loading) {
    loading = import('./sfx').then((m) => {
      mod = m;
      m.setMusicScene(desiredScene);
      if (wantMusic) m.startMusic();
      return m;
    });
  }
  return loading;
}

/** 播放音效（首次调用时异步加载音频实现；加载完成前的调用会排队执行） */
export function playSfx(name: SfxName): void {
  if (mod) {
    mod.playSfx(name);
    return;
  }
  void load()
    .then((m) => m.playSfx(name))
    .catch(() => undefined);
}

/** 切换 BGM 场景（记录目标场景，音频实现加载后自动应用） */
export function setMusicScene(scene: MusicScene): void {
  desiredScene = scene;
  if (mod) mod.setMusicScene(scene);
}

/** 启动 BGM 循环（同时触发音频实现加载） */
export function startMusic(): void {
  wantMusic = true;
  void load()
    .then((m) => m.startMusic())
    .catch(() => undefined);
}

/** 首次用户交互时恢复 AudioContext */
export function unlockAudio(): void {
  if (mod) {
    mod.unlockAudio();
    return;
  }
  void load()
    .then((m) => m.unlockAudio())
    .catch(() => undefined);
}
