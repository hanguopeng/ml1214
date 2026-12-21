import type { Element, LeaderSkill, Role, SkillDef, SkillEffect, SkillIcon, SkillSide, Species } from '../game/types';

const S = (
  id: string,
  name: string,
  icon: SkillIcon,
  cooldown: number,
  side: SkillSide,
  aoe: boolean,
  desc: string,
  effects: SkillEffect[]
): SkillDef => ({ id, name, icon, cooldown, side, aoe, desc, effects });

const L = (
  stat: LeaderSkill['stat'],
  value: number,
  scope: LeaderSkill['scope'],
  desc: string,
  element?: Element
): LeaderSkill => ({ stat, value, scope, element, desc });

export const SPECIES_LIST: Species[] = [
  // ================= 5★ =================
  {
    id: 'jiuwei',
    name: '九尾天狐',
    title: '璃焰',
    element: 'fire',
    role: 'attack',
    baseStar: 5,
    base: { hp: 900, atk: 132, def: 58, spd: 106 },
    spriteSize: 20,
    lore: '生于星火之中的九尾灵狐，每一尾都寄宿着一簇不灭的狐火。她只对真心相待的灵兽师展露笑颜。',
    leader: L('atk', 28, 'element', '火属性灵兽攻击力 +28%', 'fire'),
    skills: [
      S('jiuwei_s1', '狐火', 'flame', 0, 'enemy', false, '吐出狐火攻击敌人，造成110%攻击伤害，60%概率附加灼烧2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.1 },
        { type: 'status', scope: 'targets', status: 'BURN', turns: 2, chance: 0.6 },
      ]),
      S('jiuwei_s2', '绯焰狐影', 'flame', 3, 'enemy', true, '绯色狐火席卷敌方全体，造成95%攻击伤害，50%概率附加灼烧2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.95 },
        { type: 'status', scope: 'allEnemies', status: 'BURN', turns: 2, chance: 0.5 },
      ]),
      S('jiuwei_s3', '天狐焚世', 'boom', 4, 'enemy', true, '九尾齐舞降下天火，对敌方全体造成130%攻击伤害；目标每损失1%生命伤害提高0.35%，并吸取20%伤害治疗自身。', [
        { type: 'damage', scope: 'allEnemies', mult: 1.3, bonusMissingHp: 0.35, lifesteal: 0.2 },
      ]),
    ],
  },
  {
    id: 'longji',
    name: '沧溟龙姬',
    title: '泠',
    element: 'water',
    role: 'defense',
    baseStar: 5,
    base: { hp: 1260, atk: 88, def: 92, spd: 98 },
    spriteSize: 20,
    lore: '镇守沧溟海眼的龙族少女，性格清冷寡言，却会为受伤的同伴撑起一整片冰晶海域。',
    leader: L('def', 22, 'all', '全队防御力 +22%'),
    skills: [
      S('longji_s1', '龙息凝霜', 'frost', 0, 'enemy', false, '凝聚寒霜龙息，造成100%攻击伤害，35%概率冰冻目标1回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'FREEZE', turns: 1, chance: 0.35 },
      ]),
      S('longji_s2', '沧溟龙鳞', 'shield', 3, 'ally', true, '为全体友方施加等同于自身9%生命+28%攻击的护盾（2回合，上限为目标生命50%），并提升防御2回合。', [
        { type: 'shield', scope: 'allAllies', hpPct: 0.09, atkPct: 0.28, turns: 2 },
        { type: 'status', scope: 'allAllies', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
      S('longji_s3', '冰封龙域', 'frost', 4, 'enemy', true, '展开寒冰龙域，对敌方全体造成90%攻击伤害，60%概率冰冻1回合，60%概率减速2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.9 },
        { type: 'status', scope: 'allEnemies', status: 'FREEZE', turns: 1, chance: 0.6 },
        { type: 'status', scope: 'allEnemies', status: 'SPD_DOWN', turns: 2, chance: 0.6 },
      ]),
    ],
  },
  {
    id: 'qingluan',
    name: '青鸾仙子',
    title: '岚',
    element: 'wind',
    role: 'support',
    baseStar: 5,
    base: { hp: 1020, atk: 100, def: 66, spd: 114 },
    spriteSize: 20,
    lore: '青鸾一族的幺女，歌声能让枯木逢春、清风驻足。她总说，最快的胜利是让同伴先一步抵达战场。',
    leader: L('spd', 14, 'all', '全队速度 +14%'),
    skills: [
      S('qingluan_s1', '青羽拂风', 'wind', 0, 'enemy', false, '挥出青羽风刃，造成100%攻击伤害，40%概率减速目标2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'SPD_DOWN', turns: 2, chance: 0.4 },
      ]),
      S('qingluan_s2', '风语祝福', 'song', 3, 'ally', true, '为全体友方提升攻击与速度2回合，并恢复自身攻击80%的生命。', [
        { type: 'status', scope: 'allAllies', status: 'ATK_UP', turns: 2, chance: 1 },
        { type: 'status', scope: 'allAllies', status: 'SPD_UP', turns: 2, chance: 1 },
        { type: 'heal', scope: 'allAllies', atkPct: 0.8 },
      ]),
      S('qingluan_s3', '鸾鸣九霄', 'song', 4, 'ally', true, '鸾鸣响彻九霄，为我方全体恢复自身8%生命+100%攻击的生命，净化所有减益，并拉条25%。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.08, atkPct: 1.0 },
        { type: 'cleanse', scope: 'allAllies' },
        { type: 'atb', scope: 'allAllies', delta: 0.25 },
      ]),
    ],
  },
  {
    id: 'moyao',
    name: '星渊魔童',
    title: '夜',
    element: 'dark',
    role: 'attack',
    baseStar: 5,
    base: { hp: 860, atk: 136, def: 56, spd: 108 },
    spriteSize: 20,
    lore: '从星渊裂缝里钻出来的小魔童，看起来只是个爱恶作剧的孩子，认真起来却能一口吞掉整颗星辰。',
    leader: L('critRate', 22, 'element', '暗属性灵兽暴击率 +22%', 'dark'),
    skills: [
      S('moyao_s1', '暗影爪', 'claw', 0, 'enemy', false, '挥出暗影之爪，造成105%攻击伤害，并吸取30%伤害治疗自身。', [
        { type: 'damage', scope: 'targets', mult: 1.05, lifesteal: 0.3 },
      ]),
      S('moyao_s2', '深渊凝视', 'eye', 3, 'enemy', false, '凝视深渊，造成80%攻击伤害，75%概率破甲2回合，45%概率眩晕1回合。', [
        { type: 'damage', scope: 'targets', mult: 0.8 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.75 },
        { type: 'status', scope: 'targets', status: 'STUN', turns: 1, chance: 0.45 },
      ]),
      S('moyao_s3', '星渊噬灭', 'dark', 4, 'enemy', false, '释放星渊之力吞噬单体敌人，造成260%攻击伤害，无视30%防御，目标每损失1%生命伤害提高0.5%，并吸取50%伤害治疗自身。', [
        { type: 'damage', scope: 'targets', mult: 2.6, ignoreDef: 30, bonusMissingHp: 0.5, lifesteal: 0.5 },
      ]),
    ],
  },
  {
    id: 'yaoguang',
    name: '曜光麒麟',
    title: '昭',
    element: 'light',
    role: 'defense',
    baseStar: 5,
    base: { hp: 1220, atk: 90, def: 90, spd: 98 },
    spriteSize: 20,
    lore: '踏着晨曦而来的圣兽麒麟，鬃毛间流转着不灭的曜光。它相信只要守护还在，同伴就永远不会倒下。',
    leader: L('res', 25, 'all', '全队效果抵抗 +25%'),
    skills: [
      S('yaoguang_s1', '圣角', 'light', 0, 'enemy', false, '以圣角顶撞敌人，造成105%攻击伤害，并为生命最低的友方恢复自身攻击35%的生命。', [
        { type: 'damage', scope: 'targets', mult: 1.05 },
        { type: 'heal', scope: 'lowestAlly', atkPct: 0.35 },
      ]),
      S('yaoguang_s2', '曜光壁垒', 'shield', 3, 'ally', true, '展开曜光壁垒，为全体友方施加等同于自身9%生命+25%攻击的护盾（2回合，上限为目标生命50%），净化1个减益并提升防御2回合。', [
        { type: 'shield', scope: 'allAllies', hpPct: 0.09, atkPct: 0.25, turns: 2 },
        { type: 'cleanse', scope: 'allAllies', count: 1 },
        { type: 'status', scope: 'allAllies', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
      S('yaoguang_s3', '麒麟圣裁', 'boom', 4, 'enemy', true, '麒麟踏光而降，对敌方全体造成100%攻击伤害，吸取35%伤害治疗自身，60%概率降低攻击2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 1.0, lifesteal: 0.35 },
        { type: 'status', scope: 'allEnemies', status: 'ATK_DOWN', turns: 2, chance: 0.6 },
      ]),
    ],
  },
  {
    id: 'canying',
    name: '残影夜枭',
    title: '瞬',
    element: 'dark',
    role: 'speed',
    baseStar: 5,
    base: { hp: 880, atk: 120, def: 60, spd: 110 },
    spriteSize: 20,
    lore: '只在月蚀之夜现身的夜枭刺客，振翅时只留下一道残影。等敌人回过神来，身上的护体灵光早已被撕得粉碎。',
    leader: L('acc', 25, 'all', '全队效果命中 +25%'),
    skills: [
      S('canying_s1', '影羽连刺', 'claw', 0, 'enemy', false, '振翅射出两枚影羽，连续攻击2次，每次造成55%攻击伤害，30%概率破甲2回合。', [
        { type: 'damage', scope: 'targets', mult: 0.55, hits: 2 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.3 },
      ]),
      S('canying_s2', '夜枭凝视', 'eye', 3, 'enemy', false, '驱散目标至多2个增益，造成90%攻击伤害，65%概率眩晕1回合，并击退敌方全体15%行动条。', [
        { type: 'strip', scope: 'targets', count: 2 },
        { type: 'damage', scope: 'targets', mult: 0.9 },
        { type: 'status', scope: 'targets', status: 'STUN', turns: 1, chance: 0.65 },
        { type: 'atb', scope: 'allEnemies', delta: -0.15 },
      ]),
      S('canying_s3', '千影夜袭', 'moon', 4, 'enemy', true, '化作千道残影掠过战场，对敌方全体造成85%攻击伤害，40%概率眩晕1回合，并击退全体20%行动条。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.85 },
        { type: 'status', scope: 'allEnemies', status: 'STUN', turns: 1, chance: 0.4 },
        { type: 'atb', scope: 'allEnemies', delta: -0.2 },
      ]),
    ],
  },
  {
    id: 'kunpeng',
    name: '星海鲲鹏',
    title: '溟',
    element: 'water',
    role: 'attack',
    baseStar: 5,
    base: { hp: 980, atk: 128, def: 64, spd: 104 },
    spriteSize: 20,
    lore: '游弋于星海尽头的巨鲲，振翅便化作垂天之鹏。它见过无数星辰沉入彼岸，也见证了每一位敢于渡海而来的灵兽师。',
    leader: L('critDmg', 25, 'all', '全队暴击伤害 +25%'),
    skills: [
      S('kunpeng_s1', '溟海之翼', 'drop', 0, 'enemy', false, '拍击溟海之翼，造成105%攻击伤害，并吸取20%伤害治疗自身。', [
        { type: 'damage', scope: 'targets', mult: 1.05, lifesteal: 0.2 },
      ]),
      S('kunpeng_s2', '鲲鹏振翅', 'wind', 3, 'enemy', true, '振翅掀起星海狂澜，对敌方全体造成90%攻击伤害，50%概率减速2回合，并击退15%行动条。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.9, reduceAtb: 0.15 },
        { type: 'status', scope: 'allEnemies', status: 'SPD_DOWN', turns: 2, chance: 0.5 },
      ]),
      S('kunpeng_s3', '星海吞天', 'boom', 4, 'enemy', true, '引动星海倒灌，对敌方全体造成135%攻击伤害；目标每损失1%生命伤害提高0.3%，并吸取25%伤害治疗自身。', [
        { type: 'damage', scope: 'allEnemies', mult: 1.35, bonusMissingHp: 0.3, lifesteal: 0.25 },
      ]),
    ],
  },

  // ================= 4★ =================
  {
    id: 'chiyan',
    name: '赤焰狐',
    title: '阿绯',
    element: 'fire',
    role: 'attack',
    baseStar: 4,
    base: { hp: 840, atk: 120, def: 52, spd: 102 },
    spriteSize: 18,
    lore: '新手灵兽师最好的伙伴，尾尖跳动着永不熄灭的小火苗。虽然偶尔会烧到自己的尾巴，但战斗时绝不含糊。',
    leader: L('atk', 18, 'element', '火属性灵兽攻击力 +18%', 'fire'),
    skills: [
      S('chiyan_s1', '烈焰爪', 'claw', 0, 'enemy', false, '带着火苗的利爪，造成105%攻击伤害，40%概率附加灼烧2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.05 },
        { type: 'status', scope: 'targets', status: 'BURN', turns: 2, chance: 0.4 },
      ]),
      S('chiyan_s2', '炎尾横扫', 'flame', 3, 'enemy', true, '甩动燃烧的尾巴横扫敌方全体，造成100%攻击伤害，40%概率附加灼烧2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 1.0 },
        { type: 'status', scope: 'allEnemies', status: 'BURN', turns: 2, chance: 0.4 },
      ]),
      S('chiyan_s3', '赤焰狐火阵', 'boom', 4, 'enemy', true, '点燃赤焰狐火阵，对敌方全体造成130%攻击伤害，50%概率附加灼烧2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 1.3 },
        { type: 'status', scope: 'allEnemies', status: 'BURN', turns: 2, chance: 0.5 },
      ]),
    ],
  },
  {
    id: 'shuangjing',
    name: '霜晶灵',
    title: '冰冰',
    element: 'water',
    role: 'speed',
    baseStar: 4,
    base: { hp: 860, atk: 102, def: 58, spd: 114 },
    spriteSize: 18,
    lore: '由极北冰晶孕育的小精灵，走到哪里哪里就结霜。她本人对此很抱歉，但冻住敌人时从不手软。',
    leader: L('def', 14, 'all', '全队防御力 +14%'),
    skills: [
      S('shuangjing_s1', '冰晶箭', 'frost', 0, 'enemy', false, '射出锋利的冰晶，造成100%攻击伤害，35%概率冰冻目标1回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'FREEZE', turns: 1, chance: 0.35 },
      ]),
      S('shuangjing_s2', '霜华护佑', 'shield', 3, 'ally', false, '为一名友方施加等同于自身15%生命+50%攻击的护盾（2回合，上限为目标生命50%），并提升防御2回合。', [
        { type: 'shield', scope: 'targets', hpPct: 0.15, atkPct: 0.5, turns: 2 },
        { type: 'status', scope: 'targets', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
      S('shuangjing_s3', '极寒风暴', 'frost', 4, 'enemy', true, '召来极寒风暴，对敌方全体造成100%攻击伤害，55%概率冰冻1回合，并击退15%行动条。', [
        { type: 'damage', scope: 'allEnemies', mult: 1.0, reduceAtb: 0.15 },
        { type: 'status', scope: 'allEnemies', status: 'FREEZE', turns: 1, chance: 0.55 },
      ]),
    ],
  },
  {
    id: 'jifeng',
    name: '疾风螳',
    title: '刃',
    element: 'wind',
    role: 'speed',
    baseStar: 4,
    base: { hp: 830, atk: 110, def: 52, spd: 118 },
    spriteSize: 18,
    lore: '草原上速度最快的猎手，双镰快得只能看见残影。它最大的爱好是比赛谁先出手——目前从未输过。',
    leader: L('spd', 14, 'element', '风属性灵兽速度 +14%', 'wind'),
    skills: [
      S('jifeng_s1', '镰刃连斩', 'claw', 0, 'enemy', false, '挥舞双镰连续斩击2次，每次造成55%攻击伤害，40%概率破甲2回合。', [
        { type: 'damage', scope: 'targets', mult: 0.55, hits: 2 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.4 },
      ]),
      S('jifeng_s2', '疾风突袭', 'wind', 3, 'enemy', false, '化作疾风连续斩击2次，每次造成80%攻击伤害，并击退目标25%行动条。', [
        { type: 'damage', scope: 'targets', mult: 0.8, hits: 2, reduceAtb: 0.25 },
      ]),
      S('jifeng_s3', '风刃乱舞', 'wind', 4, 'enemy', true, '掀起风刃乱舞，对敌方全体造成2段75%攻击伤害，50%概率破甲2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.75, hits: 2 },
        { type: 'status', scope: 'allEnemies', status: 'DEF_DOWN', turns: 2, chance: 0.5 },
      ]),
    ],
  },
  {
    id: 'huiguang',
    name: '辉光天使',
    title: '璐璐',
    element: 'light',
    role: 'support',
    baseStar: 4,
    base: { hp: 960, atk: 94, def: 64, spd: 104 },
    spriteSize: 18,
    lore: '头顶光环的小小天使，坚信每一只受伤的灵兽都值得被温柔对待。她的圣光总能及时落在最需要的人身上。',
    leader: L('hp', 16, 'all', '全队生命 +16%'),
    skills: [
      S('huiguang_s1', '圣光弹', 'light', 0, 'enemy', false, '射出圣光弹造成100%攻击伤害，并为生命最低的友方恢复35%攻击的生命。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'heal', scope: 'lowestAlly', atkPct: 0.35 },
      ]),
      S('huiguang_s2', '天使祝福', 'heal', 3, 'ally', true, '为全体友方恢复自身6%生命+90%攻击的生命，并净化1个减益。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.06, atkPct: 0.9 },
        { type: 'cleanse', scope: 'allAllies', count: 1 },
      ]),
      S('huiguang_s3', '圣光洗礼', 'light', 4, 'ally', true, '圣光洒落，为全体友方恢复自身10%生命+100%攻击的生命，并提升防御与暴击2回合。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.1, atkPct: 1.0 },
        { type: 'status', scope: 'allAllies', status: 'DEF_UP', turns: 2, chance: 1 },
        { type: 'status', scope: 'allAllies', status: 'CRIT_UP', turns: 2, chance: 1 },
      ]),
    ],
  },
  {
    id: 'yingren',
    name: '影刃猫',
    title: '墨丸',
    element: 'dark',
    role: 'attack',
    baseStar: 4,
    base: { hp: 830, atk: 122, def: 50, spd: 112 },
    spriteSize: 18,
    lore: '游荡在夜色里的猫忍者，爪子上淬着能放倒一头蛮牛的毒素。喜欢小鱼干，讨厌别人碰它的围巾。',
    leader: L('critDmg', 25, 'element', '暗属性灵兽暴击伤害 +25%', 'dark'),
    skills: [
      S('yingren_s1', '毒牙', 'poison', 0, 'enemy', false, '用淬毒的利爪攻击，造成100%攻击伤害，70%概率使目标中毒2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'POISON', turns: 2, chance: 0.7 },
      ]),
      S('yingren_s2', '暗影步', 'dark', 3, 'enemy', false, '潜行至敌人身后发动致命一击，造成150%攻击伤害，无视25%防御，目标每损失1%生命伤害提高0.25%。', [
        { type: 'damage', scope: 'targets', mult: 1.5, ignoreDef: 25, bonusMissingHp: 0.25 },
      ]),
      S('yingren_s3', '千影绝杀', 'claw', 4, 'enemy', false, '化作千道残影连续攻击3次，每次造成110%攻击伤害，无视15%防御，目标每损失1%生命伤害提高0.3%。', [
        { type: 'damage', scope: 'targets', mult: 1.1, hits: 3, ignoreDef: 15, bonusMissingHp: 0.3 },
      ]),
    ],
  },
  {
    id: 'xuanjia',
    name: '玄甲鲸卫',
    title: '墩墩',
    element: 'water',
    role: 'defense',
    baseStar: 4,
    base: { hp: 900, atk: 100, def: 62, spd: 100 },
    spriteSize: 18,
    lore: '披着玄铁甲壳的小鲸卫，平时慢悠悠地浮在海面上晒太阳，打起架来却能用一嗓子把整片浪潮掀翻。',
    leader: L('def', 14, 'element', '水属性灵兽防御力 +14%', 'water'),
    skills: [
      S('xuanjia_s1', '潮盾猛击', 'drop', 0, 'enemy', false, '举盾撞向敌人，造成105%攻击伤害，45%概率破甲2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.05 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.45 },
      ]),
      S('xuanjia_s2', '鲸涛震击', 'boom', 3, 'enemy', true, '掀起巨浪震击敌方全体，造成85%攻击伤害，70%概率破甲2回合，并为全体友方拉条20%。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.85 },
        { type: 'status', scope: 'allEnemies', status: 'DEF_DOWN', turns: 2, chance: 0.7 },
        { type: 'atb', scope: 'allAllies', delta: 0.2 },
      ]),
      S('xuanjia_s3', '玄甲护潮', 'shield', 4, 'ally', true, '为全体友方施加等同于自身10%生命+35%攻击的护盾（2回合，上限为目标生命50%），净化1个减益并恢复自身攻击50%的生命。', [
        { type: 'shield', scope: 'allAllies', hpPct: 0.1, atkPct: 0.35, turns: 2 },
        { type: 'cleanse', scope: 'allAllies', count: 1 },
        { type: 'heal', scope: 'allAllies', atkPct: 0.5 },
      ]),
    ],
  },
  {
    id: 'linghua',
    name: '灵花仙子',
    title: '蕊蕊',
    element: 'wind',
    role: 'support',
    baseStar: 4,
    base: { hp: 900, atk: 102, def: 58, spd: 108 },
    spriteSize: 18,
    lore: '住在风铃花田里的花之精灵，裙摆上沾着的花粉能让伤口瞬间愈合。她最讨厌有人踩到花田，生气时会用藤蔓把对方捆成粽子。',
    leader: L('res', 20, 'all', '全队效果抵抗 +20%'),
    skills: [
      S('linghua_s1', '花语飞叶', 'wind', 0, 'enemy', false, '甩出锋利的花叶造成100%攻击伤害，并为生命最低的友方恢复自身攻击35%的生命。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'heal', scope: 'lowestAlly', atkPct: 0.35 },
      ]),
      S('linghua_s2', '繁花庇护', 'heal', 3, 'ally', true, '撒下治愈花粉，为全体友方恢复自身6%生命+70%攻击的生命，净化1个减益并施加等同于自身5%生命+25%攻击的护盾（2回合，上限为目标生命50%）。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.06, atkPct: 0.7 },
        { type: 'cleanse', scope: 'allAllies', count: 1 },
        { type: 'shield', scope: 'allAllies', hpPct: 0.05, atkPct: 0.25, turns: 2 },
      ]),
      S('linghua_s3', '生命绽放', 'song', 4, 'ally', true, '唤醒花田的生命之力，为全体友方恢复自身10%生命+90%攻击的生命，提升防御2回合并拉条15%。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.1, atkPct: 0.9 },
        { type: 'status', scope: 'allAllies', status: 'DEF_UP', turns: 2, chance: 1 },
        { type: 'atb', scope: 'allAllies', delta: 0.15 },
      ]),
    ],
  },
  {
    id: 'yanjia',
    name: '炎甲兽',
    title: '铠铠',
    element: 'fire',
    role: 'defense',
    baseStar: 4,
    base: { hp: 1180, atk: 88, def: 88, spd: 96 },
    spriteSize: 18,
    lore: '身披赤红熔甲的独角小兽，背甲上的纹路会随着心跳明灭。它话不多，但总会第一个挡在同伴面前。',
    leader: L('def', 18, 'element', '火属性灵兽防御力 +18%', 'fire'),
    skills: [
      S('yanjia_s1', '熔壳冲撞', 'flame', 0, 'enemy', false, '顶着滚烫的甲壳撞向敌人，造成100%攻击伤害，45%概率破甲2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.45 },
      ]),
      S('yanjia_s2', '炽甲护体', 'shield', 3, 'self', false, '将熔甲覆满全身，获得等同于自身12%生命+20%攻击的护盾（2回合，上限为目标生命50%），并提升防御2回合。', [
        { type: 'shield', scope: 'self', hpPct: 0.12, atkPct: 0.2, turns: 2 },
        { type: 'status', scope: 'self', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
      S('yanjia_s3', '熔岩壁垒', 'boom', 4, 'enemy', true, '掀起熔岩壁垒砸向敌方全体，造成85%攻击伤害，60%概率破甲2回合，并提升自身防御2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.85 },
        { type: 'status', scope: 'allEnemies', status: 'DEF_DOWN', turns: 2, chance: 0.6 },
        { type: 'status', scope: 'self', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
    ],
  },
  {
    id: 'tianma',
    name: '圣辉天马',
    title: '小飞',
    element: 'light',
    role: 'attack',
    baseStar: 4,
    base: { hp: 860, atk: 118, def: 54, spd: 106 },
    spriteSize: 18,
    lore: '鬃毛如流金般闪耀的小天马，奔跑时会拖出一道圣光。它坚信只要跑得够快，就能把黑暗甩在身后。',
    leader: L('critRate', 18, 'element', '光属性灵兽暴击率 +18%', 'light'),
    skills: [
      S('tianma_s1', '圣翼斩', 'light', 0, 'enemy', false, '挥动圣光之翼斩击敌人，造成105%攻击伤害，并为自身提升暴击2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.05 },
        { type: 'status', scope: 'self', status: 'CRIT_UP', turns: 2, chance: 1 },
      ]),
      S('tianma_s2', '天马流星', 'star', 3, 'enemy', true, '化作流星掠过战场，对敌方全体造成2段60%攻击伤害，40%概率降低攻击2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.6, hits: 2 },
        { type: 'status', scope: 'allEnemies', status: 'ATK_DOWN', turns: 2, chance: 0.4 },
      ]),
      S('tianma_s3', '辉耀裁决', 'boom', 4, 'enemy', false, '凝聚圣辉发动裁决一击，对单体敌人造成230%攻击伤害，无视20%防御，并为生命最低的友方恢复自身攻击50%的生命。', [
        { type: 'damage', scope: 'targets', mult: 2.3, ignoreDef: 20 },
        { type: 'heal', scope: 'lowestAlly', atkPct: 0.5 },
      ]),
    ],
  },

  // ================= 3★ =================
  {
    id: 'rongyan',
    name: '熔岩蜥',
    title: '岩岩',
    element: 'fire',
    role: 'defense',
    baseStar: 3,
    base: { hp: 1100, atk: 82, def: 86, spd: 94 },
    spriteSize: 18,
    lore: '住在火山口的小蜥蜴，背甲上流淌着温热的岩浆。性格慢吞吞的，但壳特别硬。',
    leader: L('def', 12, 'element', '火属性灵兽防御力 +12%', 'fire'),
    skills: [
      S('rongyan_s1', '熔岩撞击', 'flame', 0, 'enemy', false, '用滚烫的脑袋撞击敌人，造成100%攻击伤害，50%概率破甲2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.5 },
      ]),
      S('rongyan_s2', '炽热甲壳', 'shield', 3, 'self', false, '缩入炽热甲壳，获得自身12%生命+25%攻击的护盾（2回合，上限为目标生命50%），并提升防御2回合。', [
        { type: 'shield', scope: 'self', hpPct: 0.12, atkPct: 0.25, turns: 2 },
        { type: 'status', scope: 'self', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
      S('rongyan_s3', '火山喷发', 'flame', 4, 'enemy', true, '引动火山喷发，对敌方全体造成90%攻击伤害，60%概率附加灼烧2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.9 },
        { type: 'status', scope: 'allEnemies', status: 'BURN', turns: 2, chance: 0.6 },
      ]),
    ],
  },
  {
    id: 'lushui',
    name: '露水灵鲤',
    title: '露露',
    element: 'water',
    role: 'support',
    baseStar: 3,
    base: { hp: 940, atk: 92, def: 62, spd: 102 },
    spriteSize: 18,
    lore: '清晨荷叶上凝结的露珠所化的小锦鲤，传说它跃过的龙门会洒下治愈的甘霖。是新手队伍最可靠的小奶妈。',
    leader: L('hp', 10, 'all', '全队生命 +10%'),
    skills: [
      S('lushui_s1', '水泡', 'drop', 0, 'enemy', false, '吐出一个水泡攻击敌人，造成100%攻击伤害，30%概率减速目标2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'SPD_DOWN', turns: 2, chance: 0.3 },
      ]),
      S('lushui_s2', '甘露', 'heal', 3, 'ally', true, '洒下甘露，为全体友方恢复自身5%生命+70%攻击的生命，并净化1个减益。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.05, atkPct: 0.7 },
        { type: 'cleanse', scope: 'allAllies', count: 1 },
      ]),
      S('lushui_s3', '灵鲤跃龙门', 'heal', 4, 'ally', true, '灵鲤跃起洒下甘霖，为全体友方恢复自身8%生命+90%攻击的生命，并拉条15%。', [
        { type: 'heal', scope: 'allAllies', hpPct: 0.08, atkPct: 0.9 },
        { type: 'atb', scope: 'allAllies', delta: 0.15 },
      ]),
    ],
  },
  {
    id: 'fengling',
    name: '风铃精灵',
    title: '铃铛',
    element: 'wind',
    role: 'support',
    baseStar: 3,
    base: { hp: 880, atk: 90, def: 56, spd: 112 },
    spriteSize: 18,
    lore: '屋檐下风铃吸收月光化成的精灵，铃音响起时，同伴们的脚步都会变得轻快起来。',
    leader: L('spd', 10, 'element', '风属性灵兽速度 +10%', 'wind'),
    skills: [
      S('fengling_s1', '风铃音刃', 'wind', 0, 'enemy', false, '振出音刃攻击敌人，造成100%攻击伤害，30%概率降低攻击2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'ATK_DOWN', turns: 2, chance: 0.3 },
      ]),
      S('fengling_s2', '清风铃语', 'buff', 3, 'ally', true, '摇响清风铃铛，为全体友方提升速度2回合，并拉条20%。', [
        { type: 'status', scope: 'allAllies', status: 'SPD_UP', turns: 2, chance: 1 },
        { type: 'atb', scope: 'allAllies', delta: 0.2 },
      ]),
      S('fengling_s3', '和风护体', 'song', 3, 'ally', true, '奏响和风之歌，为全体友方提升攻击与暴击2回合，并恢复自身攻击60%的生命。', [
        { type: 'status', scope: 'allAllies', status: 'ATK_UP', turns: 2, chance: 1 },
        { type: 'status', scope: 'allAllies', status: 'CRIT_UP', turns: 2, chance: 1 },
        { type: 'heal', scope: 'allAllies', atkPct: 0.6 },
      ]),
    ],
  },
  {
    id: 'guangtuan',
    name: '光团子',
    title: '糯糯',
    element: 'light',
    role: 'defense',
    baseStar: 3,
    base: { hp: 1180, atk: 76, def: 88, spd: 92 },
    spriteSize: 18,
    lore: '一团软乎乎的光属性团子，最喜欢晒太阳。看起来很好捏，实际上防御力惊人。',
    leader: L('def', 12, 'all', '全队防御力 +12%'),
    skills: [
      S('guangtuan_s1', '弹弹撞击', 'light', 0, 'enemy', false, '弹起来撞向敌人，造成100%攻击伤害，30%概率眩晕目标1回合。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
        { type: 'status', scope: 'targets', status: 'STUN', turns: 1, chance: 0.3 },
      ]),
      S('guangtuan_s2', '糯糯护盾', 'shield', 3, 'ally', true, '为全体友方施加等同于自身10%生命+30%攻击的护盾（2回合，上限为目标生命50%）。', [
        { type: 'shield', scope: 'allAllies', hpPct: 0.1, atkPct: 0.3, turns: 2 },
      ]),
      S('guangtuan_s3', '光之壁垒', 'light', 4, 'enemy', true, '展开光之壁垒，对敌方全体造成80%攻击伤害，60%概率降低攻击2回合，并提升我方防御2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.8 },
        { type: 'status', scope: 'allEnemies', status: 'ATK_DOWN', turns: 2, chance: 0.6 },
        { type: 'status', scope: 'allAllies', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
    ],
  },
  {
    id: 'anye',
    name: '暗夜蝠',
    title: '吱吱',
    element: 'dark',
    role: 'speed',
    baseStar: 3,
    base: { hp: 840, atk: 102, def: 52, spd: 114 },
    spriteSize: 18,
    lore: '倒挂在古堡屋檐下的小蝙蝠，看似凶巴巴，其实只要给它一颗浆果就会乖乖听话。',
    leader: L('atk', 10, 'element', '暗属性灵兽攻击力 +10%', 'dark'),
    skills: [
      S('anye_s1', '吸血獠牙', 'claw', 0, 'enemy', false, '用獠牙吸取敌人鲜血，造成100%攻击伤害，并吸取30%伤害治疗自身。', [
        { type: 'damage', scope: 'targets', mult: 1.0, lifesteal: 0.3 },
      ]),
      S('anye_s2', '音波干扰', 'dark', 3, 'enemy', false, '发出刺耳音波，造成90%攻击伤害，55%概率眩晕1回合，60%概率减速2回合。', [
        { type: 'damage', scope: 'targets', mult: 0.9 },
        { type: 'status', scope: 'targets', status: 'STUN', turns: 1, chance: 0.55 },
        { type: 'status', scope: 'targets', status: 'SPD_DOWN', turns: 2, chance: 0.6 },
      ]),
      S('anye_s3', '暗夜群袭', 'dark', 4, 'enemy', true, '召唤蝠群袭击敌方全体，造成90%攻击伤害，60%概率使目标中毒2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.9 },
        { type: 'status', scope: 'allEnemies', status: 'POISON', turns: 2, chance: 0.6 },
      ]),
    ],
  },
  {
    id: 'qingya',
    name: '青翎隼',
    title: '阿翎',
    element: 'wind',
    role: 'attack',
    baseStar: 3,
    base: { hp: 860, atk: 102, def: 54, spd: 110 },
    spriteSize: 18,
    lore: '盘旋在草原上空的青色猎隼，俯冲时快得像一道闪电。它只认准第一个给它喂肉干的人，其他人一概不理。',
    leader: L('atk', 10, 'all', '全队攻击力 +10%'),
    skills: [
      S('qingya_s1', '隼羽斩', 'wind', 0, 'enemy', false, '俯冲挥出羽刃，造成105%攻击伤害，35%概率破甲2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.05 },
        { type: 'status', scope: 'targets', status: 'DEF_DOWN', turns: 2, chance: 0.35 },
      ]),
      S('qingya_s2', '掠空连击', 'claw', 3, 'enemy', false, '振翅掠过敌人连续攻击2次，每次造成65%攻击伤害，并击退目标20%行动条。', [
        { type: 'damage', scope: 'targets', mult: 0.65, hits: 2, reduceAtb: 0.2 },
      ]),
      S('qingya_s3', '苍羽风暴', 'wind', 4, 'enemy', true, '卷起苍羽风暴，对敌方全体造成90%攻击伤害，50%概率减速2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.9 },
        { type: 'status', scope: 'allEnemies', status: 'SPD_DOWN', turns: 2, chance: 0.5 },
      ]),
    ],
  },
  {
    id: 'shuita',
    name: '浪尾水獭',
    title: '浪浪',
    element: 'water',
    role: 'attack',
    baseStar: 3,
    base: { hp: 850, atk: 104, def: 54, spd: 104 },
    spriteSize: 18,
    lore: '在浅滩上追着浪花跑的小水獭，尾巴一甩就能拍起半人高的浪头。它把每一场战斗都当成水边嬉戏。',
    leader: L('atk', 10, 'element', '水属性灵兽攻击力 +10%', 'water'),
    skills: [
      S('shuita_s1', '浪尾拍击', 'drop', 0, 'enemy', false, '甩动尾巴拍向敌人，造成105%攻击伤害，35%概率减速2回合。', [
        { type: 'damage', scope: 'targets', mult: 1.05 },
        { type: 'status', scope: 'targets', status: 'SPD_DOWN', turns: 2, chance: 0.35 },
      ]),
      S('shuita_s2', '水刃连斩', 'claw', 3, 'enemy', false, '卷起两道水刃连续斩击2次，每次造成65%攻击伤害，并击退目标15%行动条。', [
        { type: 'damage', scope: 'targets', mult: 0.65, hits: 2, reduceAtb: 0.15 },
      ]),
      S('shuita_s3', '漩涡狂潮', 'boom', 4, 'enemy', true, '掀起漩涡狂潮席卷敌方全体，造成95%攻击伤害，50%概率减速2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.95 },
        { type: 'status', scope: 'allEnemies', status: 'SPD_DOWN', turns: 2, chance: 0.5 },
      ]),
    ],
  },

  // ================= 2★ 狗粮 =================
  {
    id: 'huomiao',
    name: '火苗猪',
    title: '哼哼',
    element: 'fire',
    role: 'attack',
    baseStar: 2,
    base: { hp: 720, atk: 66, def: 46, spd: 94 },
    spriteSize: 16,
    isFodder: true,
    lore: '鼻尖顶着一簇小火苗的小猪，是星契师最常用的升星素材，但偶尔也能在前期顶上一阵子。',
    skills: [
      S('huomiao_s1', '肉弹冲撞', 'flame', 0, 'enemy', false, '用力撞向敌人，造成100%攻击伤害。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
      ]),
      S('huomiao_s2', '打滚', 'flame', 3, 'enemy', true, '在地上打滚冲撞敌方全体，造成80%攻击伤害。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.8 },
      ]),
    ],
  },
  {
    id: 'shuidi',
    name: '水滴史莱姆',
    title: '嘟嘟',
    element: 'water',
    role: 'support',
    baseStar: 2,
    base: { hp: 760, atk: 58, def: 50, spd: 96 },
    spriteSize: 16,
    isFodder: true,
    lore: '由清晨露水凝成的小史莱姆，软软弹弹。作为狗粮口感…啊不，资质最佳。',
    skills: [
      S('shuidi_s1', '水弹', 'drop', 0, 'enemy', false, '吐出水弹，造成100%攻击伤害。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
      ]),
      S('shuidi_s2', '治愈水珠', 'heal', 3, 'ally', false, '为生命最低的友方恢复自身攻击80%的生命。', [
        { type: 'heal', scope: 'lowestAlly', atkPct: 0.8 },
      ]),
    ],
  },
  {
    id: 'fengrong',
    name: '风绒球',
    title: '绒绒',
    element: 'wind',
    role: 'speed',
    baseStar: 2,
    base: { hp: 700, atk: 62, def: 44, spd: 106 },
    spriteSize: 16,
    isFodder: true,
    lore: '被风一吹就会滚出去好远的蒲公英绒球，是草原上最常见的灵兽，也是升星路上的好帮手。',
    skills: [
      S('fengrong_s1', '绒毛飞弹', 'wind', 0, 'enemy', false, '射出绒毛，造成100%攻击伤害。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
      ]),
      S('fengrong_s2', '乘风', 'wind', 3, 'ally', true, '借助风力，为全体友方拉条15%。', [
        { type: 'atb', scope: 'allAllies', delta: 0.15 },
      ]),
    ],
  },
  {
    id: 'guangying',
    name: '光萤',
    title: '闪闪',
    element: 'light',
    role: 'support',
    baseStar: 2,
    base: { hp: 720, atk: 60, def: 46, spd: 100 },
    spriteSize: 16,
    isFodder: true,
    lore: '夏夜里提着灯笼的小萤火虫，微弱的荧光却能照亮同伴回家的路。',
    skills: [
      S('guangying_s1', '荧光弹', 'light', 0, 'enemy', false, '弹出一团荧光，造成100%攻击伤害。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
      ]),
      S('guangying_s2', '微光', 'heal', 3, 'ally', true, '洒下微光，为全体友方恢复自身攻击50%的生命。', [
        { type: 'heal', scope: 'allAllies', atkPct: 0.5 },
      ]),
    ],
  },
  {
    id: 'anmeiqiu',
    name: '暗煤球',
    title: '煤煤',
    element: 'dark',
    role: 'attack',
    baseStar: 2,
    base: { hp: 700, atk: 70, def: 44, spd: 98 },
    spriteSize: 16,
    isFodder: true,
    lore: '从灶台灰烬里滚出来的小煤球，黑乎乎的一团，生气时会冒出小火星。',
    skills: [
      S('anmeiqiu_s1', '煤球滚', 'dark', 0, 'enemy', false, '滚过去撞敌人，造成100%攻击伤害。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
      ]),
      S('anmeiqiu_s2', '黑烟', 'dark', 3, 'enemy', true, '喷出黑烟，对敌方全体造成80%攻击伤害，30%概率降低攻击2回合。', [
        { type: 'damage', scope: 'allEnemies', mult: 0.8 },
        { type: 'status', scope: 'allEnemies', status: 'ATK_DOWN', turns: 2, chance: 0.3 },
      ]),
    ],
  },
  {
    id: 'paopao',
    name: '泡泡蟹',
    title: '吐吐',
    element: 'water',
    role: 'defense',
    baseStar: 2,
    base: { hp: 780, atk: 58, def: 54, spd: 94 },
    spriteSize: 16,
    isFodder: true,
    lore: '躲在浅滩礁石缝里吐泡泡的小螃蟹，壳比看上去硬得多。虽然只是狗粮，但被它夹一下还是挺疼的。',
    skills: [
      S('paopao_s1', '泡泡钳', 'drop', 0, 'enemy', false, '挥钳夹向敌人，造成100%攻击伤害。', [
        { type: 'damage', scope: 'targets', mult: 1.0 },
      ]),
      S('paopao_s2', '硬壳防御', 'shield', 3, 'self', false, '缩进硬壳，获得等同于自身9%生命的护盾（2回合，上限为目标生命50%），并提升防御2回合。', [
        { type: 'shield', scope: 'self', hpPct: 0.09, turns: 2 },
        { type: 'status', scope: 'self', status: 'DEF_UP', turns: 2, chance: 1 },
      ]),
    ],
  },
];

export const SPECIES_MAP: Record<string, Species> = Object.fromEntries(
  SPECIES_LIST.map((s) => [s.id, s])
);

export function getSpecies(id: string): Species {
  const sp = SPECIES_MAP[id];
  if (!sp) throw new Error(`Unknown species: ${id}`);
  return sp;
}

export function speciesByRarity(rarity: number): Species[] {
  return SPECIES_LIST.filter((s) => s.baseStar === rarity);
}

export const SUMMON_POOL: Record<number, string[]> = {
  5: speciesByRarity(5).map((s) => s.id),
  4: speciesByRarity(4).map((s) => s.id),
  3: speciesByRarity(3).map((s) => s.id),
  2: speciesByRarity(2).map((s) => s.id),
};

export const FODDER_SPECIES = SPECIES_LIST.filter((s) => s.isFodder).map((s) => s.id);

export const STARTER_SPECIES = { carry: 'chiyan', healer: 'lushui' };
