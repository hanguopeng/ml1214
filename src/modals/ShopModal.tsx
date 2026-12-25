import { Btn, Icon, Modal, Tag } from '../components/ui';
import { useGame } from '../game/store';
import { useUi } from '../game/uiStore';
import { SHOP_PRICES, formatNum, maxStamina } from '../game/constants';
import { staminaDisplay } from '../game/progression';
import { playSfx } from '../audio/sfx';

export function ShopModal() {
  const open = useUi((s) => s.shopOpen);
  const setOpen = useUi((s) => s.setShopOpen);
  const toast = useUi((s) => s.toast);

  const resources = useGame((s) => s.resources);
  const daily = useGame((s) => s.daily);
  const player = useGame((s) => s.player);

  if (!open) return null;

  const cap = maxStamina(player.level);
  const staminaBought = daily.staminaBought;
  const staminaSoldOut = staminaBought >= SHOP_PRICES.staminaPack.dailyLimit;
  const staminaFull = resources.stamina >= cap;

  const buyStamina = () => {
    const ok = useGame.getState().buyStamina();
    if (ok) {
      playSfx('coin');
      toast(`体力 +${SHOP_PRICES.staminaPack.stamina}`, 'reward');
    } else {
      playSfx('error');
      toast(staminaSoldOut ? '今日购买次数已用完' : staminaFull ? '体力已满，无需购买' : '钻石不足', 'error');
    }
  };

  const buyScroll = () => {
    const ok = useGame.getState().buyScroll();
    if (ok) {
      playSfx('coin');
      toast(`星界召唤卷 +${SHOP_PRICES.scroll.amount}`, 'reward');
    } else {
      playSfx('error');
      toast('钻石不足', 'error');
    }
  };

  const buyGold = () => {
    const ok = useGame.getState().buyGold();
    if (ok) {
      playSfx('coin');
      toast(`金币 +${formatNum(SHOP_PRICES.goldPack.gold)}`, 'reward');
    } else {
      playSfx('error');
      toast('钻石不足', 'error');
    }
  };

  return (
    <Modal
      title="星界商店"
      onClose={() => setOpen(false)}
      testId="shop-modal"
      footer={
        <Btn variant="ghost" block onClick={() => setOpen(false)}>
          关闭
        </Btn>
      }
    >
      <div className="row between panel tight dark mb8">
        <span className="row gap4 fs12">
          <Icon name="gem" size={16} /> <span className="t-pink bold">{formatNum(resources.gems)}</span>
        </span>
        <span className="row gap4 fs12">
          <Icon name="stamina" size={16} /> <span className="t-cyan bold">{staminaDisplay(resources.stamina, player.level).overflow > 0 ? staminaDisplay(resources.stamina, player.level).text : `${resources.stamina}/${cap}`}</span>
        </span>
        <span className="row gap4 fs12">
          <Icon name="gold" size={16} /> <span className="t-gold bold">{formatNum(resources.gold)}</span>
        </span>
      </div>

      <div className="shop-item">
        <div className="si-icon">
          <Icon name="stamina" size={30} />
        </div>
        <div className="grow">
          <div className="si-name">体力包 ×{SHOP_PRICES.staminaPack.stamina}</div>
          <div className="si-desc">
            立即恢复 {SHOP_PRICES.staminaPack.stamina} 点体力。今日已购 {staminaBought}/{SHOP_PRICES.staminaPack.dailyLimit}。
          </div>
        </div>
        <div className="col gap4" style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          <Tag color="gold">{SHOP_PRICES.staminaPack.gems} 钻</Tag>
          <Btn
            size="sm"
            sfx={null}
            disabled={staminaSoldOut || staminaFull || resources.gems < SHOP_PRICES.staminaPack.gems}
            testId="buy-stamina"
            onClick={buyStamina}
          >
            {staminaSoldOut ? '已售罄' : staminaFull ? '已满' : '购买'}
          </Btn>
        </div>
      </div>

      <div className="shop-item">
        <div className="si-icon">
          <Icon name="scroll" size={30} />
        </div>
        <div className="grow">
          <div className="si-name">星界召唤卷 ×{SHOP_PRICES.scroll.amount}</div>
          <div className="si-desc">用于星界召唤，也可用钻石直接召唤（100 钻 / 次）。</div>
        </div>
        <div className="col gap4" style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          <Tag color="gold">{SHOP_PRICES.scroll.gems} 钻</Tag>
          <Btn size="sm" sfx={null} disabled={resources.gems < SHOP_PRICES.scroll.gems} testId="buy-scroll" onClick={buyScroll}>
            购买
          </Btn>
        </div>
      </div>

      <div className="shop-item">
        <div className="si-icon">
          <Icon name="gold" size={30} />
        </div>
        <div className="grow">
          <div className="si-name">金币袋 ×{formatNum(SHOP_PRICES.goldPack.gold)}</div>
          <div className="si-desc">强化符文、升星养成处处都要用到金币。</div>
        </div>
        <div className="col gap4" style={{ alignItems: 'flex-end', flexShrink: 0 }}>
          <Tag color="gold">{SHOP_PRICES.goldPack.gems} 钻</Tag>
          <Btn size="sm" sfx={null} disabled={resources.gems < SHOP_PRICES.goldPack.gems} testId="buy-gold" onClick={buyGold}>
            购买
          </Btn>
        </div>
      </div>

      <div className="panel tight dark mt8">
        <div className="fs11 t-muted" style={{ lineHeight: 1.6 }}>
          · 体力每 60 秒自动恢复 1 点，上限随灵兽师等级提升（每级 +2，最高 200）。
          <br />
          · 灵兽师升级会立刻恢复 30 点体力。
          <br />
          · 通关关卡与完成成就任务也会赠送钻石与召唤卷。
          <br />
          · 离线期间体力仍按每 60 秒 1 点恢复；本作是单机刷取养成，当前版本暂无竞技场与离线挂机收益，商店为常驻兑换入口。
        </div>
      </div>
    </Modal>
  );
}
