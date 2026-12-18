// 8-bit 风格音效与 BGM：全部用 WebAudio 实时合成，无需任何音频文件
import { useGame } from '../game/store';

export type SfxName =
  | 'click'
  | 'confirm'
  | 'cancel'
  | 'hit'
  | 'crit'
  | 'heal'
  | 'shield'
  | 'buff'
  | 'debuff'
  | 'victory'
  | 'defeat'
  | 'gacha'
  | 'summon'
  | 'upgrade'
  | 'starup'
  | 'coin'
  | 'error';

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface ToneOpts {
  freq: number;
  to?: number;
  dur: number;
  delay?: number;
  type?: OscillatorType;
  vol?: number;
}

function tone(ac: AudioContext, opts: ToneOpts) {
  const { freq, to, dur, delay = 0, type = 'square', vol = 0.07 } = opts;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.03);
}

function noise(ac: AudioContext, dur: number, delay = 0, vol = 0.05, filterFreq = 1200) {
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  src.start(t0);
}

const PATTERNS: Record<SfxName, (ac: AudioContext) => void> = {
  click: (ac) => tone(ac, { freq: 660, to: 880, dur: 0.06, type: 'square', vol: 0.045 }),
  confirm: (ac) => {
    tone(ac, { freq: 660, dur: 0.07, vol: 0.055 });
    tone(ac, { freq: 990, dur: 0.09, delay: 0.06, vol: 0.055 });
  },
  cancel: (ac) => {
    tone(ac, { freq: 440, dur: 0.07, vol: 0.05 });
    tone(ac, { freq: 300, dur: 0.1, delay: 0.06, vol: 0.05 });
  },
  hit: (ac) => {
    noise(ac, 0.09, 0, 0.07, 1600);
    tone(ac, { freq: 200, to: 90, dur: 0.1, type: 'square', vol: 0.06 });
  },
  crit: (ac) => {
    noise(ac, 0.14, 0, 0.09, 2400);
    tone(ac, { freq: 320, to: 80, dur: 0.16, type: 'sawtooth', vol: 0.08 });
    tone(ac, { freq: 1200, to: 1800, dur: 0.08, delay: 0.02, type: 'square', vol: 0.04 });
  },
  heal: (ac) => {
    tone(ac, { freq: 523, dur: 0.12, type: 'triangle', vol: 0.07 });
    tone(ac, { freq: 659, dur: 0.12, delay: 0.08, type: 'triangle', vol: 0.07 });
    tone(ac, { freq: 784, dur: 0.16, delay: 0.16, type: 'triangle', vol: 0.07 });
  },
  shield: (ac) => {
    tone(ac, { freq: 392, dur: 0.1, type: 'triangle', vol: 0.07 });
    tone(ac, { freq: 587, dur: 0.16, delay: 0.06, type: 'triangle', vol: 0.06 });
  },
  buff: (ac) => {
    tone(ac, { freq: 440, to: 880, dur: 0.14, type: 'square', vol: 0.045 });
    tone(ac, { freq: 660, to: 1320, dur: 0.14, delay: 0.08, type: 'square', vol: 0.04 });
  },
  debuff: (ac) => {
    tone(ac, { freq: 520, to: 260, dur: 0.16, type: 'square', vol: 0.045 });
    tone(ac, { freq: 390, to: 180, dur: 0.16, delay: 0.08, type: 'square', vol: 0.04 });
  },
  victory: (ac) => {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => tone(ac, { freq: f, dur: 0.18, delay: i * 0.11, type: 'square', vol: 0.06 }));
    tone(ac, { freq: 1319, dur: 0.4, delay: 0.46, type: 'square', vol: 0.06 });
  },
  defeat: (ac) => {
    const notes = [392, 349, 311, 262];
    notes.forEach((f, i) => tone(ac, { freq: f, dur: 0.24, delay: i * 0.16, type: 'triangle', vol: 0.07 }));
  },
  gacha: (ac) => {
    for (let i = 0; i < 6; i++) tone(ac, { freq: 600 + i * 120, dur: 0.05, delay: i * 0.04, type: 'square', vol: 0.035 });
  },
  summon: (ac) => {
    const notes = [784, 988, 1175, 1568];
    notes.forEach((f, i) => tone(ac, { freq: f, dur: 0.16, delay: i * 0.07, type: 'triangle', vol: 0.07 }));
    noise(ac, 0.3, 0.1, 0.03, 4000);
  },
  upgrade: (ac) => {
    tone(ac, { freq: 880, to: 1320, dur: 0.08, type: 'square', vol: 0.05 });
    tone(ac, { freq: 1320, dur: 0.1, delay: 0.08, type: 'square', vol: 0.05 });
  },
  starup: (ac) => {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => tone(ac, { freq: f, dur: 0.2, delay: i * 0.09, type: 'triangle', vol: 0.075 }));
  },
  coin: (ac) => {
    tone(ac, { freq: 988, dur: 0.06, vol: 0.05 });
    tone(ac, { freq: 1319, dur: 0.12, delay: 0.05, vol: 0.05 });
  },
  error: (ac) => {
    tone(ac, { freq: 180, to: 140, dur: 0.12, type: 'sawtooth', vol: 0.05 });
    tone(ac, { freq: 150, to: 110, dur: 0.14, delay: 0.11, type: 'sawtooth', vol: 0.05 });
  },
};

/** 播放音效（受设置里的音效开关控制） */
export function playSfx(name: SfxName) {
  try {
    const s = useGame.getState().settings;
    if (!s.sfx) return;
    const ac = getCtx();
    if (!ac) return;
    PATTERNS[name](ac);
  } catch {
    // 音频失败不影响游戏
  }
}

// ==================== BGM ====================

let bgmTimer: number | null = null;
let bgmBar = 0;

export type MusicScene = 'home' | 'adventure' | 'battle' | 'summon' | 'runes';

export interface MusicSceneConfig {
  step: number;
  transpose: number;
  melodyType: OscillatorType;
  bassType: OscillatorType;
  melodyVol: number;
  bassVol: number;
}

/** 合成器场景变体（W4 D5 余量项）：零音频文件，按场景改变速度 / 移调 / 音色 / 音量 */
export const MUSIC_SCENES: Record<MusicScene, MusicSceneConfig> = {
  home: { step: 0.22, transpose: 0, melodyType: 'triangle', bassType: 'square', melodyVol: 0.032, bassVol: 0.018 },
  adventure: { step: 0.21, transpose: 2, melodyType: 'triangle', bassType: 'triangle', melodyVol: 0.03, bassVol: 0.02 },
  battle: { step: 0.16, transpose: -3, melodyType: 'square', bassType: 'sawtooth', melodyVol: 0.024, bassVol: 0.014 },
  summon: { step: 0.19, transpose: 7, melodyType: 'sine', bassType: 'triangle', melodyVol: 0.036, bassVol: 0.02 },
  runes: { step: 0.25, transpose: 5, melodyType: 'triangle', bassType: 'sine', melodyVol: 0.03, bassVol: 0.016 },
};

let musicScene: MusicScene = 'home';

export function setMusicScene(scene: MusicScene): void {
  if (scene === musicScene) return;
  musicScene = scene;
  bgmBar = 0;
}

export function getMusicScene(): MusicScene {
  return musicScene;
}

// 轻快的五声音阶循环（A 小调五声：A C D E G）
const MELODY: number[][] = [
  [440, 523, 659, 523, 587, 659, 784, 659],
  [440, 523, 659, 784, 880, 784, 659, 587],
  [392, 523, 587, 523, 659, 587, 523, 440],
  [523, 659, 784, 880, 1047, 880, 784, 659],
];
const BASS: number[][] = [
  [110, 110, 165, 165, 147, 147, 165, 165],
  [110, 110, 165, 165, 196, 196, 165, 165],
  [98, 98, 147, 147, 131, 131, 147, 147],
  [131, 131, 196, 196, 165, 165, 196, 196],
];

function shiftFreq(freq: number, semitone: number): number {
  return freq * Math.pow(2, semitone / 12);
}

function scheduleBar(ac: AudioContext) {
  const cfg = MUSIC_SCENES[musicScene];
  const melody = MELODY[bgmBar % MELODY.length];
  const bass = BASS[bgmBar % BASS.length];
  bgmBar++;
  const step = cfg.step;
  const start = ac.currentTime + 0.05;
  melody.forEach((f0, i) => {
    const f = shiftFreq(f0, cfg.transpose);
    const t0 = start + i * step;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = cfg.melodyType;
    osc.frequency.setValueAtTime(f, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(cfg.melodyVol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + step * 0.92);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + step);
  });
  bass.forEach((f0, i) => {
    const f = shiftFreq(f0, cfg.transpose);
    const t0 = start + i * step;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = cfg.bassType;
    osc.frequency.setValueAtTime(f, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(cfg.bassVol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + step * 0.8);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + step);
  });
}

/** 启动 BGM 循环（根据设置里的音乐开关自动静音/恢复；每小节按其场景时长调度下一小节） */
export function startMusic() {
  if (bgmTimer !== null) return;
  if (typeof window === 'undefined') return;
  const tick = () => {
    try {
      const s = useGame.getState().settings;
      if (s.music) {
        const ac = getCtx();
        if (ac && ac.state === 'running') scheduleBar(ac);
      }
    } catch {
      // 忽略
    }
    const barMs = Math.max(600, Math.round(MUSIC_SCENES[musicScene].step * 8 * 1000));
    bgmTimer = window.setTimeout(tick, barMs);
  };
  tick();
}

export function stopMusic() {
  if (bgmTimer !== null) {
    window.clearTimeout(bgmTimer);
    bgmTimer = null;
  }
}

/** 在首次用户交互时尝试恢复 AudioContext（浏览器自动播放策略） */
export function unlockAudio() {
  const ac = getCtx();
  if (ac && ac.state === 'suspended') void ac.resume();
}
