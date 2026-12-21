"""Build src/art/sprites.json: hand-crafted pixel sprites + UI icons, with validation & PNG preview."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sprite_tools import validate, render_sheet, render_anim_sheet

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PALETTE = {
    "k": "#1a1329", "K": "#3b2a55",
    "w": "#fff8ec", "W": "#e3d6c4", "f": "#f3ecff",
    "e": "#1a1329", "h": "#fff0b8",
    "s": "#ffe0c4", "S": "#e9a98a",
    "r": "#ff6b6b", "R": "#c23b4b",
    "o": "#ff9f4a", "O": "#d96a2a",
    "y": "#ffd75e", "Y": "#e0a12d",
    "g": "#6fe08a", "G": "#2f9e63",
    "b": "#5bb8ff", "B": "#2b6fd6",
    "c": "#9ff3ff", "C": "#3fb9d6",
    "p": "#b98cff", "P": "#6d46c9",
    "m": "#ff9fd0", "M": "#d65f9e",
    "n": "#9a6a4a", "N": "#6b4530",
    "x": "#4a466e", "X": "#2c2948",
    "l": "#c8d6ff", "L": "#8a9bd6",
    "t": "#3fbfa0", "T": "#237a6e",
    "v": "#7a4a2a",
}


def sym(half):
    return half + half[::-1]


def overlay(base, *patches):
    rows = [list(r) for r in base]
    w = len(rows[0])
    for patch in patches:
        for y, prow in enumerate(patch):
            for x, ch in enumerate(prow):
                if ch != "." and 0 <= y < len(rows) and 0 <= x < w:
                    rows[y][x] = ch
    return ["".join(r) for r in rows]


def blank(w, h):
    return ["." * w for _ in range(h)]


sprites = {}

# ================= 2★ 狗粮 (16x16) =================
sprites["huomiao"] = [
    "................",
    ".......y........",
    "......yoy.......",
    ".....yyoyy......",
    "......yky.......",
    "...kkkkmkkkk....",
    "..kmmmmmmmmmk...",
    ".kmmkmmmmmkmmk..",
    ".kmweemmmmeewk..",
    ".kmmmkmmmmkmmk..",
    ".kmmsmmmmmssmk..",
    "..kmmmmmmmmmk...",
    "..kmmmmmmmmmk...",
    "...kmmmmmmmk....",
    "...kmk....kmk...",
    "...kk......kk...",
]

sprites["shuidi"] = [
    "................",
    ".......b........",
    "......bbb.......",
    ".....bbbbb......",
    "....bbbbbbb.....",
    "...bbbbbbbbb....",
    "..bbccbbbbbbb...",
    ".bbbccbbbbbbbb..",
    ".bbbbbbwkbbwkb..",
    ".bbbbbbkkbbkkb..",
    ".bbbbbbbbbbbbb..",
    ".bbbbbbmmbbbbb..",
    ".bbbbbbbbbbbbb..",
    "..bbbbbbbbbbb...",
    "...kkkkkkkkk....",
    "................",
]

sprites["fengrong"] = [
    "................",
    ".......g........",
    "......gg........",
    "...kkkGgkkk.....",
    "..kggggggggk....",
    ".kggGgggggggk...",
    ".kggggggggggk...",
    "kgggwkgggwkggk..",
    "kgggkkgggkkggk..",
    "kggggggggggggk..",
    "kgggGgggggGggk..",
    ".kggggmmmmgggk..",
    ".kggggggggggk...",
    "..kggggggggk....",
    "...kkkkkkkk.....",
    "................",
]

sprites["guangying"] = [
    "................",
    "..k..........k..",
    "...k........k...",
    "....kkkkkkkk....",
    "...kyyyyyyyyk...",
    "..kyykyyyykyyk..",
    "..kyykyyyykyyk..",
    "..kyyyyyyyyyyk..",
    "...kyyysssyyk...",
    "....kkyyyykk....",
    ".ccc.kyyyyk.ccc.",
    "cccc.kyyyyk.cccc",
    "cccc.kyyyyk.cccc",
    ".ccc.kyyyyk.ccc.",
    "......kyyk......",
    ".......kk.......",
]

sprites["anmeiqiu"] = [
    "................",
    ".......p........",
    "......pPp.......",
    ".....pPpPp......",
    "....kkkkkkkk....",
    "...kxxxxxxxxk...",
    "..kxxXxxxxXxxk..",
    "..kxwwkxxkwwxk..",
    "..kxkkkxxkkkxk..",
    "..kxxxxxxxxxxk..",
    "..kxxXxxxxXxxk..",
    "..kxxxxppxxxxk..",
    "...kxxxxxxxxk...",
    "....kxxxxxxk....",
    "...kxk....kxk...",
    "...kk......kk...",
]

# ================= 4★ (18x18) =================
# 赤焰狐
chiyan_base = [
    sym("........."),
    sym("..kk....."),
    sym(".kOOk...."),
    sym(".kOoOk..."),
    sym(".kOoOkkkk"),
    sym("..kOooooo"),
    sym("..kOowkoo"),
    sym("..kOookko"),
    sym("..kOoooss"),
    sym("...kOoosk"),
    sym("...kOooss"),
    sym("..kOooOOO"),
    sym("..kOoOyyy"),
    sym("..kOoOyyy"),
    sym("...kOoOyy"),
    sym("...kOOk.."),
    sym("...kkk..."),
    sym("........."),
]
chiyan_tail = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    ".............yy...",
    "............yOOy..",
    "............yOoOy.",
    "............yOoOy.",
    ".............yOOy.",
    "..............yy..",
    "..................",
    "..................",
]
sprites["chiyan"] = overlay(chiyan_base, chiyan_tail)

# 霜晶灵
shuangjing_base = [
    sym("....c...."),
    sym("...ccc..."),
    sym("..kccCcc."),
    sym(".kccccccc"),
    sym(".kcCccccc"),
    sym(".kcbbbbbb"),
    sym("..kcbbbbb"),
    sym("..kcbbsss"),
    sym("..kcbwkss"),
    sym("..kcbkkss"),
    sym("..kcbssss"),
    sym("...kcbssm"),
    sym("....kcbss"),
    sym("...kccCcc"),
    sym("..kccCccC"),
    sym("..kcccccc"),
    sym("...kcccc."),
    sym("....kk..."),
]
shuangjing_shards = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "c................c",
    "cc..............cc",
    ".c................c.",
    "..................",
    "c................c",
    "cc..............cc",
    ".c................c.",
    "..................",
    "..................",
    "..................",
]
# fix shards rows width in overlay-safe way
shuangjing_shards[10] = ".c..............c."
shuangjing_shards[14] = ".c..............c."
sprites["shuangjing"] = overlay(shuangjing_base, shuangjing_shards)

# 疾风螳
jifeng_base = [
    sym("..g......"),
    sym("...g....."),
    sym("...kggggg"),
    sym(".kggggggg"),
    sym(".kggggggg"),
    sym(".kggwkggg"),
    sym(".kggkkggg"),
    sym(".kggggggg"),
    sym("..kggssss"),
    sym("...kggggg"),
    sym("..kggGggg"),
    sym("..kggGggg"),
    sym("..kggGggg"),
    sym("...kggggg"),
    sym("...kggggg"),
    sym("....kgg.."),
    sym("....kgg.."),
    sym("....kk..."),
]
jifeng_scythe = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..gg..........gg..",
    ".gGGg........gGGg.",
    ".gGGg........gGGg.",
    "gGGg..........gGGg",
    "gGg............gGg",
    ".gg............gg.",
    "..g............g..",
    "..................",
    "..................",
    "..................",
    "..................",
]
sprites["jifeng"] = overlay(jifeng_base, jifeng_scythe)

# 辉光天使
huiguang_base = [
    "....yyyyyyyyyy....",
    "...y..........y...",
    "....yyyyyyyyyy....",
    sym("....kkkkk"),
    sym("...khhhhh"),
    sym("..khhssss"),
    sym("..khwksss"),
    sym("..khkksss"),
    sym("..khsssss"),
    sym("...khsssm"),
    sym("....khsss"),
    sym("..kllwwww"),
    sym("..klwwwww"),
    sym("..klwwwww"),
    sym("..klwyyyw"),
    sym("...kwwwww"),
    sym("...kwwww."),
    sym("....kww.."),
]
huiguang_wings = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    ".ll............ll.",
    "llll..........llll",
    "lllll........lllll",
    "llllll......llllll",
    ".lllll......lllll.",
    "..llll......llll..",
    "...ll........ll...",
    "..................",
    "..................",
]
sprites["huiguang"] = overlay(huiguang_wings, huiguang_base)

# 影刃猫
yingren_base = [
    sym("..k......"),
    sym(".kXk....."),
    sym(".kXXk...."),
    sym("..kXXkkkk"),
    sym("..kXXXXXX"),
    sym(".kXXppppp"),
    sym("..kXXpwXX"),
    sym("..kXXkkXX"),
    sym("..kXXXXXX"),
    sym("..kXXssss"),
    sym("..kXXssss"),
    sym(".kXXRRRRR"),
    sym("..kXXXXXX"),
    sym("..kXXpppX"),
    sym("...kXXXXX"),
    sym("...kXXXXX"),
    sym("....kXX.."),
    sym("....kk..."),
]
yingren_patch = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..............w...",
    "..............ww..",
    "RRR...........lw..",
    "..............lw..",
    "..............lw..",
    ".............yyy..",
    "..............n...",
    "..............n...",
    "..................",
]
sprites["yingren"] = overlay(yingren_base, yingren_patch)

# ================= 3★ (18x18) =================
# 熔岩蜥
rongyan_base = [
    sym("...kk...."),
    sym("..kOOk..."),
    sym(".kOoooOk."),
    sym("..kOoOkkk"),
    sym(".kOoooooo"),
    sym(".kOowkooo"),
    sym(".kOookooo"),
    sym(".kOooosss"),
    sym("..kOoosss"),
    sym("..kOOoooo"),
    sym(".kOoOyyyy"),
    sym(".kOoOyyyy"),
    sym(".kOoOOOOO"),
    sym("..kOooooo"),
    sym("..kOOkkkk"),
    sym("..kOOk..."),
    sym("..kkkk..."),
    sym("........."),
]
rongyan_tail = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    ".............yy...",
    "............yOOy..",
    "............yOoOy.",
    ".............yOOy.",
    "..............yOy.",
    "..............yy..",
    "..................",
    "..................",
]
sprites["rongyan"] = overlay(rongyan_base, rongyan_tail)

# 露水灵鲤
sprites["lushui"] = [
    "..................",
    "......kkkk........",
    "....kkmmmmkk......",
    "...kmmwwmmmmk.....",
    "..kmmwwmmmmmmk....",
    ".kmmwwmmkkmmmmk...",
    ".kmmwmmkkwmmmmmk..",
    ".kmmmmmmmkmmmmmmk.",
    ".kmmmmmmmmmmmmmmk.",
    "..kmmMmmmmmmmmmk..",
    "...kmmmMmmmmmmk...",
    "....kkmmmmmmkk....",
    "..b...kmmmmk...b..",
    ".bbb...kkkk...bbb.",
    "bbbbb........bbbbb",
    ".bbb..........bbb.",
    "..b............b..",
    "..................",
]

# 风铃精灵
fengling_base = [
    "........kk........",
    ".......kyyk.......",
    "......kgyygk......",
    sym("....kgyyy"),
    sym("...kgyyyy"),
    sym("..kgyyyyy"),
    sym("..kgyyyyy"),
    sym("..kgggggg"),
    sym("..kggssss"),
    sym("..kgwksss"),
    sym("..kgkksss"),
    sym("..kgsssss"),
    sym("...kgsssm"),
    sym("...kttttt"),
    sym("..kttgttt"),
    sym("..kttgttt"),
    sym("...kttttt"),
    sym("....kkk.."),
]
fengling_bell = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..............yy..",
    ".............yYYy.",
    ".............yYYy.",
    "..............yy..",
    "..............Y...",
    "..................",
    "..................",
    "..................",
]
sprites["fengling"] = overlay(fengling_base, fengling_bell)

# 光团子
guangtuan_base = [
    sym("...kk...."),
    sym("..kyyk..."),
    sym(".kyyyyk.."),
    sym("..kkyyyyk"),
    sym(".kyyyyyyy"),
    sym(".kyyyyyyy"),
    sym(".kyywkyyy"),
    sym(".kyykkyyy"),
    sym(".kyyyyyyy"),
    sym(".kyyymmyy"),
    sym(".kyyyyyyy"),
    sym(".kyyyyyyy"),
    sym("..kyyyyyy"),
    sym("...kyyyyy"),
    sym("....kkyyy"),
    sym("......kkk"),
    sym("........."),
    sym("........."),
]
guangtuan_patch = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "........mm........",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
]
sprites["guangtuan"] = overlay(guangtuan_base, guangtuan_patch)

# 暗夜蝠
anye_base = [
    sym("..kk....."),
    sym(".kppk...."),
    sym(".kpppk..."),
    sym("..kpppkkk"),
    sym(".kppppppp"),
    sym(".kppwkppp"),
    sym(".kppkkppp"),
    sym(".kppppppp"),
    sym("..kppssss"),
    sym("..kppskss"),
    sym("...kppsss"),
    sym("..kpppppp"),
    sym("..kpPpppp"),
    sym("...kppppp"),
    sym("...kppppp"),
    sym("....kpp.."),
    sym("....kk..."),
    sym("........."),
]
anye_wings = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "pp..............pp",
    "pPpp..........ppPp",
    "pPppp........pppPp",
    ".pPpp........ppPp.",
    "..pPpp......ppPp..",
    "...pp........pp...",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
]
sprites["anye"] = overlay(anye_wings, anye_base)

# ================= 5★ (20x20) =================
# 九尾天狐·璃焰
jiuwei_tails = [
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "..y..............y..",
    ".yOy............yOy.",
    ".yOoy..........yoOy.",
    "yOooy..........yooOy",
    "yOoooy........yoooOy",
    "yOooooy......yooooOy",
    ".yOoooy......yoooOy.",
    "..yOoooy....yoooOy..",
    "...yOoooy..yoooOy...",
    "....yOooyyyyoooOy...",
    ".....yOoooooooOy....",
    "......yyyyyyyyy.....",
    "....................",
]
jiuwei_base = [
    sym("...kk....."),
    sym("..kOOk...."),
    sym("..kOoOk..."),
    sym(".kOoOokkkk"),
    sym(".kOooooooo"),
    sym(".kOooyyyyy"),
    sym(".kOoyyyyyy"),
    sym("..kOooosss"),
    sym("..kOowksss"),
    sym("..kOooksss"),
    sym("..kOooosss"),
    sym("...kOoossm"),
    sym("....kOooss"),
    sym("..kOoRRRRR"),
    sym("..kOoRRwRR"),
    sym("..kOoRyyyy"),
    sym("...kOoRRRR"),
    sym("....kOoRRR"),
    sym("......kwwk"),
    sym(".........."),
]
# 尾巴层在下，人物在上
sprites["jiuwei"] = overlay(jiuwei_tails, jiuwei_base)

# 沧溟龙姬·泠
longji_tail = [
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "................c...",
    "...............cCc..",
    "..............cBCc..",
    ".............cBBCc..",
    "............cBBc....",
    "...........ccC......",
    "....................",
    "....................",
]
longji_base = [
    sym("...cc....."),
    sym("..cCCc...."),
    sym("..cCCc...."),
    sym(".cCCCCkkkk"),
    sym(".cCCbbbbbb"),
    sym(".cCbbbbbbb"),
    sym(".cCbbbbbbb"),
    sym("..kCbbssss"),
    sym("..kCbwksss"),
    sym("..kCbkksss"),
    sym("..kCbbssss"),
    sym("...kCbsssm"),
    sym("....kCbsss"),
    sym("..kCwwwwww"),
    sym("..kCwbbbbb"),
    sym("..kCwbbbbb"),
    sym("...kCwbbbb"),
    sym("....kCwbbb"),
    sym("......kwwk"),
    sym(".........."),
]
sprites["longji"] = overlay(longji_base, longji_tail)

# 青鸾仙子·岚
qingluan_wings = [
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    ".yy..............yy.",
    "yggyy..........yyggy",
    "ygggyy........yygggy",
    "yygggyy......yygggyy",
    ".yygggyy....yygggyy.",
    "..yygggyy..yygggyy..",
    "...yygggyyyygggyy...",
    "....yyggggggggyy....",
    ".....yyyyyyyyyy.....",
    "....................",
    "....................",
]
qingluan_base = [
    sym(".........g"),
    sym("........gy"),
    sym(".......gygg"),
    sym("......kggg"),
    sym("....kggggg"),
    sym("...kgyyyyg"),
    sym("..kgyyyygg"),
    sym("..kggsssss"),
    sym("..kggwksss"),
    sym("..kggkksss"),
    sym("..kggsssss"),
    sym("...kgssssm"),
    sym("....kgssss"),
    sym("..kggwwwww"),
    sym("..kgwwggww"),
    sym("..kgwwggww"),
    sym("...kgwwwww"),
    sym("....kgwwww"),
    sym("......kwwk"),
    sym(".........."),
]
sprites["qingluan"] = overlay(qingluan_wings, qingluan_base)

# 星渊魔童·夜
moyao_aura = [
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "....................",
    "..p..............p..",
    ".pPp............pPp.",
    ".pPp............pPp.",
    "..pPp..........pPp..",
    "..pPp..........pPp..",
    "...pPp........pPp...",
    "...pPp........pPp...",
    "....pP........Pp....",
    ".....p........p.....",
    "....................",
    "....................",
]
moyao_base = [
    sym("..pp......"),
    sym(".pPPp....."),
    sym(".pPPpp...."),
    sym("..kppppppp"),
    sym(".kpppppppp"),
    sym(".kpPPPpppp"),
    sym(".kpPPppppp"),
    sym("..kpPPssss"),
    sym("..kpPpyyss"),
    sym("..kpPpksss"),
    sym("..kpPpssss"),
    sym("...kpPpssm"),
    sym("....kpPsss"),
    sym("..kXXppppp"),
    sym("..kXppyypp"),
    sym("..kXXppppp"),
    sym("...kXXpppp"),
    sym("....kXXppp"),
    sym("......kXXk"),
    sym(".........."),
]
sprites["moyao"] = overlay(moyao_aura, moyao_base)

# ================= P2 新增灵兽 (6 只) =================
# 曜光麒麟（5★ 光·防御）
sprites["yaoguang"] = [
    "...yy..........yy...",
    "..yYYy........yYYy..",
    "..yYYYy......yYYYy..",
    "..kYYYkkkkkkkkYYYk..",
    ".kYYYYYYYYYYYYYYYYk.",
    ".kYYyyyyyyyyyyyyYYk.",
    ".kYyyyyyyyyyyyyyyYk.",
    "..kYywwsssssswwyYk..",
    "..kYywksssssskwyYk..",
    "..kYyyksssssskyyYk..",
    ".ykYyyyssmmssyyyYky.",
    ".ykYyyyssssssyyyYky.",
    "..kYYppppppppppYYk..",
    "..kYppPPppppPPppYk..",
    "..kYpPpYYYYYYpPpYk..",
    "...kYpYYYYYYYYpYk...",
    "...kYYppYYYYppYYk...",
    "....kYYppppppYYk....",
    "......kwwkkwwk......",
    "....................",
]

# 残影夜枭（5★ 暗·敏捷）
sprites["canying"] = [
    "..kX............Xk..",
    ".kXPk..........kPXk.",
    ".kXPPk........kPPXk.",
    "..kXPPkkkkkkkkPPXk..",
    ".kXPPxxxxxxxxxxPPXk.",
    ".kXPxxXXXXXXXXxxPXk.",
    ".kXPxXXccccccXXxPXk.",
    ".kXPxXcccyycccXxPXk.",
    ".kXPxXcccyycccXxPXk.",
    ".kXPxXXccccccXXxPXk.",
    ".kXPPxxXXXXXXxxPPXk.",
    "..kXPxssssssssxPXk..",
    "..kXPxsmmssmmsxPXk..",
    "...kXPxssssssxPXk...",
    "..kXPPxPPPPPPxPPXk..",
    ".kXPxxPPxxxxPPxxPXk.",
    ".kXPxPPxxxxxxPPxPXk.",
    "..kXXPPxxxxxxPPXXk..",
    "...kXXPPkkkkPPXXk...",
    "....kkkk....kkkk....",
]

# 玄甲鲸卫（4★ 水·防御）
sprites["xuanjia"] = [
    "..................",
    "....kkkkkkkkkk....",
    "..kBBBBBBBBBBBBk..",
    ".kBBccccccccccBBk.",
    ".kBccbbbbbbbbccBk.",
    ".kBcbwkbbbbkwbcBk.",
    ".kBcbkkbbbbkkbcBk.",
    ".kBcbbbbmmbbbbcBk.",
    ".kBcbbbbbbbbbbcBk.",
    ".kBBccbbbbbbccBBk.",
    ".kLBBccccccccBBLk.",
    ".kLLBBBBBBBBBBLLk.",
    "..kLLxxxxxxxxLLk..",
    "..kLLxxLLLLxxLLk..",
    "...kLLxxxxxxLLk...",
    "....kLLLkkLLLk....",
    ".....kkkkkkkk.....",
    "..................",
]

# 灵花仙子（4★ 风·辅助）
sprites["linghua"] = [
    ".......kmmk.......",
    ".....kkmmmmkk.....",
    "....kmmMmmMmmk....",
    "...kmMmmmmmmMmk...",
    "...kmmMmyymMmmk...",
    "....kmMmmmmMmk....",
    ".....kmmkkmmk.....",
    "....kggggggggk....",
    "...kgGggggggGgk...",
    "..kgGgssssssgGgk..",
    "..kgGgwkssskwgGk..",
    "..kgGgkssssskgGk..",
    "..kgGsssmmsssGgk..",
    "...kttttttttttk...",
    "..kttgttttttgttk..",
    "..kttgttttttgttk..",
    "...kttttttttttk...",
    "....kkk....kkk....",
]

# 青翎隼（3★ 风·攻击）
sprites["qingya"] = [
    "........kk........",
    ".......kggk.......",
    "......kgyygk......",
    ".....kgyyyygk.....",
    "....kgyyyygygk....",
    "...kgyyykkyyygk...",
    "...kgyyksskyygk...",
    "...kgyyksskyygk...",
    "...kgyyykkyyygk...",
    "....kgyyyyyyyk....",
    ".....kggyyggk.....",
    "....kggGgggGgk....",
    "...kgGgttttgGgk...",
    "..kgGgttttttgGgk..",
    "..kgGgttttttgGgk..",
    "...kgGttttttGgk...",
    "....kttttttttk....",
    ".....kkk..kkk.....",
]

# 泡泡蟹（2★ 水·防御·狗粮）
sprites["paopao"] = [
    "................",
    "...b........b...",
    "..bb...kk...bb..",
    "..kbkkkbbkkkbk..",
    ".kbbbbbbbbbbbbk.",
    ".kbccbbbbbbccbk.",
    ".kbcwkbbbbkwcbk.",
    ".kbbbbmmmmbbbbk.",
    ".kbbbbbbbbbbbbk.",
    "..kbbbbbbbbbbk..",
    "..kbBbbbbbbBbk..",
    "...kbbkbbkbbk...",
    "..kbbk.kk.kbbk..",
    "..kbk......kbk..",
    "...k........k...",
    "................",
]

# ================= 内容扩容第一批（4 只：1×5★ + 2×4★ + 1×3★） =================
# 星海鲲鹏（5★ 水·攻击，第 6 章 BOSS）
sprites["kunpeng"] = [
    "..kk....yyyy....kk..",
    ".kBBk...yYYy...kBBk.",
    ".kBcBk...yy...kBcBk.",
    "..kBcBk......kBcBk..",
    "..kBBcBkkkkkkBcBBk..",
    sym("...kBBcbbb"),
    sym("...kBBbbbb"),
    sym("....kBbbbb"),
    sym("....kBbsss"),
    sym("....kBbwks"),
    sym("....kBbkks"),
    sym("....kBbsss"),
    sym(".....kBbyy"),
    sym(".....kBBbb"),
    sym("....kBBbbb"),
    sym("....kBBccc"),
    sym(".....kBBcc"),
    sym("......kBbb"),
    sym(".......kbb"),
    sym("........kk"),
]

# 炎甲兽（4★ 火·防御）
sprites["yanjia"] = [
    sym("....yy..."),
    sym("...yYYy.."),
    sym("...kYYk.."),
    sym("..kYYyyyy"),
    sym("..kOooooo"),
    sym("..kOossss"),
    sym("..kOowkss"),
    sym("..kOokkss"),
    sym("..kOossmm"),
    sym("...kOoooo"),
    sym("..kOOoooo"),
    sym("..kRRrrrr"),
    sym("..kRRyyyy"),
    sym("..kRRrrrr"),
    sym("...kRRrrr"),
    sym("...kOORRR"),
    sym("....kOORR"),
    sym(".....kkww"),
]

# 圣辉天马（4★ 光·攻击）
sprites["tianma"] = [
    sym(".......yy"),
    sym("......yYy"),
    sym(".....kYYY"),
    sym("....kwwYY"),
    sym("....kwwww"),
    sym("....kwwss"),
    sym("....kwwks"),
    sym("....kwwss"),
    sym("....kwssm"),
    sym("....kwwww"),
    sym("...kwwwww"),
    sym("..kWwwwwy"),
    sym("..kWWwwww"),
    sym("..kWWWwww"),
    sym("...kWWWww"),
    sym("....kWWWw"),
    sym(".....kWWk"),
    sym("......kwk"),
]

# 浪尾水獭（3★ 水·攻击）
shuita_tail = [
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    "..................",
    ".............bb...",
    "............bBBb..",
    "............bBcb..",
    "............bBBb..",
    ".............bb...",
    "..................",
    "..................",
    "..................",
    "..................",
]
shuita_base = [
    sym("..kk....."),
    sym(".knnk...."),
    sym(".knnnk..."),
    sym("..knnnnnn"),
    sym("..knnssss"),
    sym("..knnwkss"),
    sym("..knnkkss"),
    sym("..knnssmm"),
    sym("...knnsss"),
    sym("...knnnnn"),
    sym("..knnnnnn"),
    sym("..knnssss"),
    sym("..knnssss"),
    sym("..knnnsss"),
    sym("...knnnnn"),
    sym("....knnkk"),
    sym("....knnk."),
    sym(".....kk.."),
]
sprites["shuita"] = overlay(shuita_base, shuita_tail)

# ================= 帧动画：待机 / 攻击 / 受击 =================
# 帧以「基础矩阵 + 变换指令」描述（dx/dy 位移 + 手绘像素补丁 patch），
# 运行时由 src/art/frames.ts 展开为完整矩阵，避免把 25×7 份矩阵写进 sprites.json 撑大首屏包体。
SPECIES_ELEMENT = {
    "jiuwei": "fire", "chiyan": "fire", "rongyan": "fire", "huomiao": "fire",
    "longji": "water", "shuangjing": "water", "lushui": "water", "shuidi": "water", "xuanjia": "water", "paopao": "water",
    "qingluan": "wind", "jifeng": "wind", "fengling": "wind", "fengrong": "wind", "linghua": "wind", "qingya": "wind",
    "yaoguang": "light", "huiguang": "light", "guangtuan": "light", "guangying": "light",
    "moyao": "dark", "canying": "dark", "yingren": "dark", "anye": "dark", "anmeiqiu": "dark",
    "kunpeng": "water", "yanjia": "fire", "tianma": "light", "shuita": "water",
}

# 各属性兜底攻击火花（7×7）：新增灵兽尚未手绘专属关键帧时使用
ATTACK_FALLBACK = {
    "fire": [
        "....y..",
        "...yoy.",
        "..yoor.",
        ".yoor..",
        "..orr..",
        "...o...",
        "....o..",
    ],
    "water": [
        "....c..",
        "..c.b..",
        ".cbc...",
        "..b.b..",
        ".bwb...",
        "..cb...",
        "...b...",
    ],
    "wind": [
        "...gg..",
        "..g..g.",
        ".g.....",
        "g...g..",
        ".g...g.",
        "..gg...",
        ".....y.",
    ],
    "light": [
        "...w...",
        "...y...",
        "..yyy..",
        "wyywyyw",
        "..yyy..",
        "...y...",
        "...w...",
    ],
    "dark": [
        "...p...",
        "..pPp..",
        ".p...p.",
        "..p.p..",
        ".p..Pp.",
        "..pPp..",
        "...p...",
    ],
}

# 25 只灵兽各自的攻击关键帧手绘补丁（方案 A）。
# 设计约定：每只灵兽只补一张「出击帧」专属补丁，配色沿用五行属性并加白/亮色高光；
# 非 '.' 像素只填补角色轮廓外的透明格，因此不会破坏基础立绘。形状按物种设定区分：
# 火焰飞踢 / 水花 / 风旋 / 星芒 / 月牙 / 狐火 / 冰晶 / 镰刃 / 圣环 / 影刃 / 熔岩火球 / 水环 /
# 风铃 / 圣光 / 蝠影 / 九尾火扇 / 龙卷 / 青鸾羽刃 / 魔球 / 麒麟圣印 / 夜枭影羽 / 水盾 /
# 花瓣 / 隼翼 / 泡泡。
ATTACK_KEYFRAMES = {
    # ---- 2★ 狗粮 ----
    "huomiao": [  # 火苗猪：火焰飞踢（三道火星）
        "....r.r",
        "...o.o.",
        "..y.y..",
        ".y.y.r.",
        "y.y.o..",
        ".y.o...",
        "..y....",
    ],
    "shuidi": [  # 水滴史莱姆：水花飞溅
        "....c..",
        "..c.b..",
        ".c.bb..",
        "..bwwb.",
        ".bb.bb.",
        "b..b.c.",
        "..c....",
    ],
    "fengrong": [  # 风绒球：回旋风旋
        "...gg..",
        "..g..g.",
        ".g.Gg.g",
        ".gG.Gg.",
        ".g.gG.g",
        "..g..g.",
        "...gg..",
    ],
    "guangying": [  # 光萤：十字星芒
        "...w...",
        "...y...",
        "..yyy..",
        "wyywyyw",
        "..yyy..",
        ".y.y.y.",
        "...w...",
    ],
    "anmeiqiu": [  # 暗煤球：暗影月牙
        "..pPP..",
        ".pP..p.",
        "pP.....",
        "pP.....",
        "pP.....",
        ".pP..p.",
        "..pPP..",
    ],
    "paopao": [  # 泡泡蟹：连串水泡
        ".c...c.",
        "..c.c..",
        ".c.w.c.",
        "c.w.w.c",
        ".c.w.c.",
        "..c.c..",
        ".c...c.",
    ],
    # ---- 3★ / 4★ ----
    "chiyan": [  # 赤焰狐：三尾狐火扇
        ".y...y.",
        ".y..yo.",
        "..y.yo.",
        "..yoyo.",
        "...yoy.",
        "..yoyo.",
        "..y.yo.",
        ".y..yo.",
        ".y...y.",
    ],
    "shuangjing": [  # 霜晶灵：贴右侧的冰晶长刃
        "...cwc.",
        "....cwc",
        ".....bc",
        "....c.c",
        "...c..b",
        "..b...c",
        ".c....c",
        "......b",
    ],
    "jifeng": [  # 疾风螳：镰刃风刃
        "..gg...",
        ".g..g..",
        "g...gg.",
        ".g.g...",
        "..g..g.",
        ".gg...g",
        "g..g.g.",
        ".g..g..",
        "..gg...",
    ],
    "huiguang": [  # 辉光天使：圣环十字
        "...y...",
        "..yyy..",
        ".y.w.y.",
        "yywwwyy",
        ".y.w.y.",
        "..yyy..",
        "...y...",
        "...w...",
        "..yyy..",
    ],
    "yingren": [  # 影刃猫：斜向影刃
        ".....pP",
        "....pP.",
        "...pP..",
        "..pP...",
        ".pP....",
        "pP..p..",
        ".P...p.",
        "..P....",
        "...p...",
    ],
    "rongyan": [  # 熔岩蜥：熔岩火球
        "..yyo..",
        ".yoyyo.",
        "yoyyoyr",
        "yowwoyr",
        "yoyyoyr",
        ".yoyyo.",
        "..yyo..",
    ],
    "lushui": [  # 露水灵鲤：水波双环
        "..bbb..",
        ".b...b.",
        "b..c..b",
        "b.cwc.b",
        "b..c..b",
        ".b...b.",
        "..bbb..",
    ],
    "fengling": [  # 风铃精灵：风铃音浪
        ".g...g.",
        "g.g.g.g",
        ".g...g.",
        "..ggg..",
        "...y...",
        "..yyy..",
        "...y...",
    ],
    "guangtuan": [  # 光团子：圣光射线
        "w..y..w",
        ".w.y.w.",
        "..yyy..",
        "yyywyyy",
        "..yyy..",
        ".w.y.w.",
        "w..y..w",
    ],
    "anye": [  # 暗夜蝠：暗翼蝠影
        "p..p..p",
        ".p.p.p.",
        "..pPp..",
        ".pPpPp.",
        "..pPp..",
        ".p.p.p.",
        "p..p..p",
    ],
    "xuanjia": [  # 玄甲鲸卫：玄甲水盾
        "cbbbbbc",
        "c.bwb.c",
        "c.bwb.c",
        ".c.b.c.",
        ".c.b.c.",
        "..cbc..",
        "...c...",
    ],
    "linghua": [  # 灵花仙子：花瓣旋舞
        ".m.m...",
        "m.m.m..",
        ".mMm...",
        "..mMm..",
        ".mMm.m.",
        "m.m.m..",
        ".m.m...",
    ],
    "qingya": [  # 青翎隼：俯冲隼翼
        "g....g.",
        ".g..g..",
        "..g.g..",
        "...gg..",
        "..g.g..",
        ".g..g..",
        "g....g.",
        "..g.g..",
        "...g...",
    ],
    # ---- 5★ ----
    "jiuwei": [  # 九尾天狐：九尾火扇
        "y...y...y",
        ".y..y..y.",
        ".y..y..y.",
        "..y.y.y..",
        "..yoyoy..",
        "...oyo...",
        "...yoy...",
        "....o....",
        "...y.y...",
    ],
    "longji": [  # 沧溟龙姬：水龙卷
        "...cc..",
        "..c..c.",
        ".c.bb.c",
        "c.b..b.",
        "c.b.b.c",
        ".c.b.b.",
        "..c..c.",
        "...cc..",
        "....b..",
    ],
    "qingluan": [  # 青鸾仙子：青鸾羽刃
        "gg....g..",
        ".gg..g.g.",
        "..gg.g..g",
        "...gg...g",
        "..g.gg.g.",
        ".g...gg..",
        "g.....g..",
        ".g...g...",
        "..g.g....",
    ],
    "moyao": [  # 星渊魔童：暗焰魔球
        "...p...",
        "..pPp..",
        ".pPwPp.",
        "pP.w.Pp",
        ".pPwPp.",
        "..pPp..",
        "...p...",
        "..p.p..",
        ".p...p.",
    ],
    "yaoguang": [  # 曜光麒麟：麒麟圣印
        "w...y...w",
        ".w..y..w.",
        "..y.y.y..",
        "...yyy...",
        "yyywwwyyy",
        "...yyy...",
        "..y.y.y..",
        ".w..y..w.",
        "w...y...w",
    ],
    "canying": [  # 残影夜枭：夜枭影羽
        "..p...p..",
        ".p.p.p.p.",
        "p..pPp..p",
        ".p.pPp.p.",
        "..pPwPp..",
        ".p.pPp.p.",
        "p..pPp..p",
        ".p.p.p.p.",
        "..p...p..",
    ],
    # ---- 内容扩容第一批 ----
    "kunpeng": [  # 星海鲲鹏：星海潮漩
        "..c.b..",
        ".cbcb..",
        "cbwbc..",
        ".cbbc.b",
        "..cbbcb",
        ".b.cbc.",
        "..b.c..",
    ],
    "yanjia": [  # 炎甲兽：熔岩爆裂
        "..y.y..",
        ".yoyoy.",
        "yoorooy",
        ".orrro.",
        "yoorooy",
        ".yoyoy.",
        "..y.y..",
    ],
    "tianma": [  # 圣辉天马：圣辉十字星
        "...y...",
        "..ywy..",
        ".ywWwy.",
        "ywwWwwy",
        ".ywWwy.",
        "..ywy..",
        "...y...",
    ],
    "shuita": [  # 浪尾水獭：交叉水刃
        "c.....c",
        ".c...c.",
        "..cbc..",
        "...b...",
        "..cbc..",
        ".c...c.",
        "c.....c",
    ],
}

# 受击帧的冲击星芒（7×7）
HIT_PATCH = [
    "...y...",
    "..ywy..",
    ".ywrwy.",
    "ywwrwwy",
    ".ywrwy.",
    "..ywy..",
    "...y...",
]


def shift_rows(rows, dx=0, dy=0):
    """平移像素矩阵（dx 向右为正，dy 向下为正），越界像素裁掉，空出的位置补 '.'。"""
    w, h = len(rows[0]), len(rows)
    out = []
    for y in range(h):
        sy = y - dy
        if 0 <= sy < h:
            row = rows[sy]
            if dx > 0:
                out.append("." * dx + row[: w - dx])
            elif dx < 0:
                out.append(row[-dx:] + "." * (-dx))
            else:
                out.append(row)
        else:
            out.append("." * w)
    return out


def best_patch_place(rows, patch):
    """在矩阵内为补丁选一个位置：补丁必须完整落在画布内，且尽量多覆盖透明格。
    同分时优先靠右、靠上（角色攻击/受击火花多出现在右上侧）。"""
    w, h = len(rows[0]), len(rows)
    ph = len(patch)
    pw = max(len(r) for r in patch)
    if ph > h or pw > w:
        return None
    best = None
    for x in range(w - pw, -1, -1):
        for y in range(0, h - ph + 1):
            fits = 0
            for py, prow in enumerate(patch):
                for px, ch in enumerate(prow):
                    if ch == ".":
                        continue
                    if rows[y + py][x + px] == ".":
                        fits += 1
            if best is None or fits > best[0]:
                best = (fits, x, y)
    if best is None or best[0] == 0:
        return None
    return {"x": best[1], "y": best[2], "rows": patch}


def build_anims():
    anims = {}
    for sid, rows in sprites.items():
        bottom_empty = all(ch == "." for ch in rows[-1])
        # 待机：脚底悬空时整体下沉 1px（落脚下沉），否则上抬 1px（轻微弹跳）
        idle_dy = 1 if bottom_empty else -1
        # 攻击：蓄力上抬 → 出击（下沉 1px 或原位 + 属性火花）→ 收招归位
        strike_dy = 1 if bottom_empty else 0
        elem = SPECIES_ELEMENT.get(sid, "fire")
        strike = {"dy": strike_dy}
        # 优先使用该灵兽专属的手绘攻击关键帧；未登记的物种回退到属性通用火花
        kf = ATTACK_KEYFRAMES.get(sid) or ATTACK_FALLBACK.get(elem)
        placed = best_patch_place(shift_rows(rows, 0, strike_dy), kf) if kf else None
        if placed:
            strike["patch"] = placed
        # 受击：上跳 1px + 冲击星芒 → 归位
        hit0 = {"dy": -1}
        hit_patch = best_patch_place(shift_rows(rows, 0, -1), HIT_PATCH)
        if hit_patch:
            hit0["patch"] = hit_patch
        anims[sid] = {
            "idle": [{"dy": 0}, {"dy": idle_dy}],
            "attack": [{"dy": -1}, strike, {"dy": 0}],
            "hit": [hit0, {"dy": 0}],
        }
    return anims


WIDTHS = {
    "huomiao": 16, "shuidi": 16, "fengrong": 16, "guangying": 16, "anmeiqiu": 16,
    "chiyan": 18, "shuangjing": 18, "jifeng": 18, "huiguang": 18, "yingren": 18,
    "rongyan": 18, "lushui": 18, "fengling": 18, "guangtuan": 18, "anye": 18,
    "jiuwei": 20, "longji": 20, "qingluan": 20, "moyao": 20,
    "yaoguang": 20, "canying": 20, "xuanjia": 18, "linghua": 18, "qingya": 18, "paopao": 16,
    "kunpeng": 20, "yanjia": 18, "tianma": 18, "shuita": 18,
}


def check_widths():
    errs = []
    for name, rows in sprites.items():
        w = WIDTHS[name]
        if len(rows) != w:
            errs.append(f"{name}: has {len(rows)} rows, expected {w}")
        for i, row in enumerate(rows):
            if len(row) != w:
                errs.append(f"{name} row {i}: len {len(row)} != {w} :: {row}")
    return errs


if __name__ == "__main__":
    errs = check_widths()
    if errs:
        print("\n".join(errs))
        sys.exit(1)
    # icons are stored in separate module to keep this file readable
    icons = {}
    try:
        from icons_data import ICONS
        icons = ICONS
    except Exception as e:  # pragma: no cover
        print("icons_data not loaded yet:", e)
    data = {"palette": PALETTE, "sprites": sprites, "anims": build_anims(), "icons": icons}
    out = os.path.join(ROOT, "src", "art", "sprites.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump(data, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    all_errs = validate(data)
    if all_errs:
        print("\n".join(all_errs))
        sys.exit(1)
    print("OK: sprites valid; icons:", len(icons))
    os.makedirs(os.path.join(ROOT, "preview"), exist_ok=True)
    render_sheet(data, list(sprites.keys()), os.path.join(ROOT, "preview", "sprites.png"), scale=8, cols=5, cell=200)
    render_anim_sheet(data, list(sprites.keys()), os.path.join(ROOT, "preview", "anims.png"))
    if icons:
        render_sheet(data, list(icons.keys()), os.path.join(ROOT, "preview", "icons.png"), scale=5, cols=8, cell=90)
    print("preview written: sprites.png / anims.png / icons.png")
