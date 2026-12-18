import { useEffect, useRef, useState } from 'react';
import { Btn, Icon, Sprite } from '../components/ui';
import { useGame } from '../game/store';
import { playSfx } from '../audio/sfx';
import { clockNow } from '../game/clock';
import { track } from '../game/telemetry';
import { SPECIES_LIST } from '../data/species';

const FEATS: { icon: 'paw' | 'up' | 'rune' | 'sword'; text: string }[] = [
  { icon: 'paw', text: `${SPECIES_LIST.length} 只 Q 版像素灵兽，5 大属性互相克制` },
  { icon: 'up', text: '升星进化 + 狗粮养成，2★ 素材也能派上大用场' },
  { icon: 'rune', text: '6 槽位符文、9 大套装、+15 强化，自由配装' },
  { icon: 'sword', text: 'ATB 行动条回合制战斗，自动托管与扫荡减负' },
];

export function Onboarding() {
  const [name, setName] = useState('星契师');
  const [busy, setBusy] = useState(false);
  const mountedAt = useRef(clockNow());

  useEffect(() => {
    track('onboarding_step', { step: 'view' });
  }, []);

  const start = () => {
    if (busy) return;
    setBusy(true);
    track('onboarding_step', { step: 'submit', ms: Math.max(0, clockNow() - mountedAt.current) });
    playSfx('starup');
    useGame.getState().completeOnboarding(name);
    playSfx('confirm');
  };

  return (
    <div className="onboard" data-testid="onboarding">
      <div className="onboard-logo">星契灵兽</div>
      <div className="onboard-sub">星 界 契 约 · 像 素 养 成 RPG</div>

      <div className="onboard-art">
        <Sprite speciesId="lushui" scale={4} size={78} />
        <Sprite speciesId="chiyan" scale={5} size={110} />
        <Sprite speciesId="huomiao" scale={4} size={70} />
      </div>

      <div className="onboard-feats">
        {FEATS.map((f) => (
          <div key={f.text}>
            <Icon name={f.icon} size={16} />
            <span>{f.text}</span>
          </div>
        ))}
      </div>

      <div className="fs12 t-muted mt4">为你的灵兽师取一个名字</div>
      <input
        className="onboard-input"
        value={name}
        maxLength={12}
        placeholder="星契师"
        data-testid="onboard-name"
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') start();
        }}
      />
      <Btn size="lg" sfx={null} testId="onboard-start" onClick={start} style={{ minWidth: 200 }}>
        <Icon name="star" size={18} /> 开 始 冒 险
      </Btn>
      <div className="fs10 t-dim tc" style={{ lineHeight: 1.6 }}>
        开局赠送 4★ 赤焰狐（带 4 猛攻 + 2 守护新手符文）、3★ 露水灵鲤
        <br />
        以及 30 张召唤卷、1500 钻石。存档自动保存在本机浏览器。
      </div>
    </div>
  );
}
