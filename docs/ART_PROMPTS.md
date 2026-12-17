# 美术生成提示词手册（背景 / 技能特效 / 精灵图）

本项目的战斗背景已用图像生成模型产出并接入游戏（见 `art-source/backgrounds/` 与 `src/assets/bg/`），
技能特效目前是**代码驱动的程序化特效**（`src/components/BattleFx.tsx` + `global.css` 里的 `.fx-*` 样式，零素材；**属性决定配色与专属粒子，技能图标只决定形态**，见第五节映射表）。

如果你希望进一步用生成图替换或扩充美术，本文给出可直接复制的提示词、尺寸规格与接入方式。

---

## 一、通用规范

| 项目 | 建议 |
| --- | --- |
| 风格关键词（英文） | `16-bit pixel art`, `SNES JRPG style`, `crisp pixels`, `subtle dithering`, `limited palette`, `vibrant colors` |
| 负面提示词（英文） | `no characters, no creatures, no text, no letters, no UI, no HUD, no watermark, no signature, no blurry, no 3D render, no realistic photo, no anti-aliasing, no frame, no border` |
| 比例 | 背景固定 **9:16 竖幅**（1024×1792）；特效精灵图固定 **1:1 正方形** |
| 构图 | 背景：**地平线/地面起始线放在画面高度 55%~60%**，上半是天空/远景，下半是平坦可站人的战场 |
| 后处理 | 生成图 → 整数倍降采样到粗颗粒像素（`BOX` 滤波）→ 无损 WebP，参考 `scripts/build_battle_bg.py` |

> 经验：模型对「horizon line sits near the vertical center, the bottom half is a wide flat arena viewed from a slightly elevated angle」这类明确构图描述执行得最好；避免使用「battle scene」这种容易让模型画出角色的词，改成「battle background」。

---

## 二、战斗背景提示词

尺寸：`1024x1792`，quality `high`。生成后放到 `art-source/backgrounds/{meadow|volcano|temple|cave}.png`，运行 `python scripts/build_battle_bg.py` 即可替换游戏内背景。

### 1. 草原（`meadow`，第 1 章）

```
16-bit pixel art mobile game battle background, tall vertical 9:16 portrait, the horizon line sits exactly at the vertical center of the image: the top half shows a bright blue sky with chunky pixel clouds, distant snow-capped mountains and rolling green hills; the bottom half is a wide flat open dirt clearing with grass and wildflowers along the left and right edges, viewed from a slightly elevated angle, warm sunlight, lush saturated colors, crisp pixels with subtle dithering, SNES JRPG style, no characters, no creatures, no text, no UI, no watermark
```

### 2. 火山（`volcano`，第 2 章）

```
16-bit pixel art mobile game battle background, tall vertical 9:16 portrait, the horizon line sits near the vertical center: the top half shows a dark crimson and orange night sky with smoke clouds, a distant erupting volcano silhouette with glowing lava streams; the bottom half is a wide flat cracked charred black rock arena floor viewed from a slightly elevated angle, glowing lava fissures and burning rock pillars along the left and right edges, floating embers, dramatic red rim lighting, crisp pixels with subtle dithering, SNES JRPG style, no characters, no creatures, no text, no UI, no watermark
```

### 3. 星穹圣所（`temple`，第 3 章）

```
16-bit pixel art mobile game battle background, tall vertical 9:16 portrait, the horizon line sits near the vertical center: the top half shows a deep indigo and purple starry twilight sky with a large pale moon, nebula glow, floating broken stone pillars and ancient arches with glowing cyan runes; the bottom half is a wide flat polished stone temple floor platform viewed from a slightly elevated angle, low stone balustrades and glowing runes along the left and right edges, soft purple mist, magical light particles, crisp pixels with subtle dithering, SNES JRPG style, no characters, no creatures, no text, no UI, no watermark
```

### 4. 星渊晶洞（`cave`，符文秘境）

```
16-bit pixel art mobile game battle background, tall vertical 9:16 portrait, the horizon line sits near the vertical center: the top half shows a dark underground crystal cavern interior with giant glowing blue and violet crystals, stalactites and a deep dark tunnel; the bottom half is a wide flat rocky cavern floor viewed from a slightly elevated angle, glowing crystals and shallow reflective water along the left and right edges, bioluminescent glow, floating light motes, crisp pixels with subtle dithering, SNES JRPG style, no characters, no creatures, no text, no UI, no watermark
```

### 可选扩展主题提示词

- **海底遗迹**：`... top half: deep teal ocean with light shafts from above, coral-covered sunken pillars, rising bubbles; bottom half: flat sandy seabed arena with shells and swaying seaweed at the edges ...`
- **雪原**：`... top half: pale winter sky with falling snow, distant frozen pines and icy peaks; bottom half: flat snow-covered clearing with footprint-free fresh snow and frozen grass tufts at the edges ...`
- **天空浮岛**：`... top half: bright sunset sky with a sea of clouds and floating rock islands; bottom half: flat stone plaza on a floating island with cloud edges at left and right ...`

新主题接入：`src/data/stages.ts` 的 `theme` 字段 → `src/screens/BattleScreen.tsx` 的 `BATTLE_BG` 映射 → `global.css` 的 `.battle.theme-xxx`（`--bg-zoom`、`--enemy-pad`、环境粒子颜色）。

---

## 三、技能特效精灵图提示词

程序化特效已覆盖 13 类元素 / 流派表现（见第五节映射表）。若要用生成图替换，建议按**属性（火 / 水 / 风 / 光 / 暗）**优先出图，再按形态（近战 / 弹道 / 爆炸 / 辅助）补充，每张图一个类型：

### 规格

- 画布：**4×4 网格、共 16 帧**，单帧 128×128，整图 512×512（或 4×4×64px = 256×256）。
- 视角：正面平视、效果居中、**四周留 8px 透明边**、不要画出画布。
- 背景：优先要求 `isolated on a solid pure magenta (#FF00FF) background`（纯品红便于抠图）；或 `on pure black background`（可直接用 `mix-blend-mode: screen` 叠加）。
- 帧序：从第 1 帧到第 16 帧按「出现 → 扩散 → 消散」排列，同一张图内风格、配色、大小一致。
- 负面词：`no text, no numbers, no grid lines, no borders, no watermark, no characters, no UI, no drop shadow on background`。

### 1. 斩击 / 爪击（`slash`，图标 `claw` / `sword`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a fast diagonal claw slash arc made of white-hot and cyan crescent streaks with a few flying spark pixels, frames show the slash appearing, widening, breaking into sparks and fading out, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 2. 爆炸冲击（`blast`，图标 `boom`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a fiery orange explosion burst with a bright white core, expanding shockwave ring, flying debris sparks and dark smoke puffs, frames show ignition, expansion, dissipation, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 3. 火焰（`flame`，图标 `flame`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a swirling burst of stylized pixel flames, red-orange-yellow gradient tongues rising and curling, small embers floating up, frames show flare-up, peak burn, fading embers, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 4. 冰晶（`frost`，图标 `frost` / `drop`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: an ice shatter burst with light blue and white diamond-shaped crystal shards flying outward, frost mist and a cold ring flash, frames show crystal formation, shatter, shards fading, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 5. 雷电（`bolt`，图标 `bolt`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a jagged vertical lightning bolt striking downward with white core and electric violet-blue edges, branching sparks and a bright impact flash at the bottom, frames show the bolt flickering and fading, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 6. 风刃（`wind`，图标 `wind`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: swirling mint-green wind blades and curved gust arcs spiraling outward, a few leaf-like pixels caught in the vortex, frames show the vortex forming, spinning wide, dispersing, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 7. 圣光（`light`，图标 `light` / `moon` / `star`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a radiant golden light burst with a bright white center, eight symmetrical rays expanding outward, small four-pointed sparkles, frames show rays igniting, expanding, softly fading, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 8. 暗影（`dark`，图标 `dark` / `poison`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a dark violet and black shadow burst with creeping smoke tendrils, glowing purple core and a few sinking purple motes, frames show smoke gathering, swelling, dissolving, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 9. 治疗（`heal`，图标 `heal` / `song`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a gentle green healing aura with soft rising plus signs, sparkles and a pale green glow ring at the bottom, frames show plus signs appearing, floating upward, fading, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 10. 护盾（`shield`，图标 `shield`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a translucent cyan hexagonal energy shield forming, with a bright hex outline, faint inner glow and a pulse ring, frames show the hexagon materializing, pulsing, fading, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

### 11. 增益（`buff`）/ 减益（`debuff`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: three glowing green upward chevron arrows rising with small sparkles and a soft aura ring, frames show arrows appearing, rising, fading, centered in each cell with empty margin, crisp 16-bit pixel art, limited palette, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

减益：把 `green upward chevron arrows rising` 换成 `pink-purple downward chevron arrows falling`，其余不变。

### 12. 飞行弹道（`orb`，通用投射物）

```
8-frame pixel art VFX sprite sheet, 4x2 grid, 512x256, each frame 128x128: a glowing elemental energy orb projectile with a bright white core, colored outer glow and a short comet-like pixel trail behind it, frames show a seamless looping flight cycle, facing right, centered in each cell with empty margin, crisp 16-bit pixel art, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

> 弹道类建议不要带颜色词生成，再在游戏里用 CSS `filter: hue-rotate()` 按元素换色；或按 火/水/风/光/暗 各出一张，把 `elemental` 分别替换为 `fiery orange`、`water blue`、`mint green`、`golden light`、`dark violet`。

### 13. 施法光环（`cast`）

```
16-frame pixel art VFX sprite sheet, 4x4 grid, 512x512, each frame 128x128: a magic casting circle appearing under a character, concentric rune ring and thin light pillar, drawn as a flat ellipse in slight perspective, frames show the circle drawing itself, glowing bright, fading, centered in each cell with empty margin, crisp 16-bit pixel art, isolated on a solid pure magenta #FF00FF background, no text, no numbers, no grid lines, no watermark, no characters
```

---

## 四、后处理与接入

### 1. 背景

```bash
# 替换原图后重新生成（输出 256x448 无损 WebP，颗粒度与游戏精灵一致）
python scripts/build_battle_bg.py
# 想要更细腻的像素颗粒
python scripts/build_battle_bg.py --size 384x672
```

对齐地平线：在 `src/styles/global.css` 中调整该主题的两个变量即可，无需改代码：

| 变量 | 作用 | 调法 |
| --- | --- | --- |
| `--bg-zoom` | 背景放大倍率（越大裁切越多、地平线越往上走） | 地面起始线偏下就调大（每次 +0.1 左右） |
| `--enemy-pad` | 敌方阵营距战场顶部的距离（`vh`） | 让敌方精灵脚底刚好踩在背景地面起始线上（约 `46% + 0.93 × (pad - 13)` % 处） |

`src/screens/BattleScreen.tsx` 的 `makeAmbient()` 可调环境粒子数量；`global.css` 的 `.theme-xxx .battle-ambient .amb` 控制粒子颜色与动画。

### 2. 技能特效精灵图

1. 生成后用任意抠图工具去掉品红背景（Pillow 可按颜色阈值处理，或 `rembg`），保留硬边 alpha，不要羽化。
2. 放入 `src/assets/fx/<family>.png`（例如 `flame.png`），单帧 128px、4×4 网格。
3. 在 `src/components/BattleFx.tsx` 的 `renderFx()` 里，把对应 `family` 的 `extras()` 替换为一个 `<i className="fx-sheet" style={{ backgroundImage: ... }} />`，CSS 用 `steps(16)` 播放：

```css
.fx-sheet {
  width: 128px; height: 128px; left: -64px; top: -64px;
  background-size: 400% 400%;          /* 4x4 帧 */
  image-rendering: pixelated;
  animation: fxSheet var(--dur) steps(16) var(--delay) both;
}
@keyframes fxSheet {
  from { background-position: 0% 0%; }
  to { background-position: 100% 100%; }  /* 需要按行列拆成 16 步时可用多段 keyframes */
}
```

4. 想按元素换色又不想出多套图：给精灵加 `filter: hue-rotate(var(--hue)) saturate(1.2)`，元素色相映射写在 `fxPalette()` 旁边即可。

### 3. 当前程序化特效的映射（属性主导）

当前实现以**属性**为第一视觉语言（`BattleFx.tsx` 的 `elementParts()`），技能图标只决定**形态**（`iconRole()`）：

**属性 → 专属粒子（一眼可辨）**

| 属性 | 配色（`ELEMENTS`） | 专属粒子 | 视觉语言 |
| --- | --- | --- | --- |
| 火 `fire` | `#ff6b4a` | `fx-flame` 上升火焰 + `fx-ember` 火星 | 暖色、向上升腾 |
| 水 `water` | `#4fb6ff` | `fx-ripple` 椭圆涟漪 + `fx-drop` 飞散水珠 + `fx-bubble` 上浮气泡 | 冷色、圆润扩散 |
| 风 `wind` | `#58e08a` | `fx-gust` 旋转风弧 + `fx-leaf` 飞旋叶片 | 绿色、旋涡流动 |
| 光 `light` | `#ffd75e` | `fx-ray` 放射光线 + `fx-twinkle` 四角星芒 | 金色、放射闪耀 |
| 暗 `dark` | `#b07cff` | `fx-smoke.dark` 黑紫烟雾 + `fx-shadow` 飞射暗刺 | 黑紫、下沉侵蚀 |

**技能图标 → 形态 `FxRole`**

| 技能图标 | 形态 | 表现 |
| --- | --- | --- |
| `claw` `sword` | `melee` | 施法光环 + 目标处交叉斩击 + 属性粒子 |
| `boom` | `blast` | 施法光环 + 目标处爆炸核心 / 冲击波 + 烟雾 + 属性粒子 |
| `heal` `song` `shield` `buff` `debuff` | `support` | 走语义色特效（治疗十字 / 护盾六边形 / 升降箭头），不叠加伤害粒子 |
| 其它（`flame` `frost` `wind` `light` `dark` `bolt` `eye` …） | `ranged` | 施法光环 + 属性弹道（含拖尾）+ 目标处属性命中粒子 |

辅助类（治疗 / 护盾 / 增益 / 减益）与死亡、额外回合使用语义色：治疗 `#5fe08e`、护盾 `#7fdcff`、增益 `#86ffb0`、减益 `#ff7aa8`、额外回合 `#ffd75e`；伤害类一律取属性色（`fxPalette(shape, element)`）。

**同一属性在三种镜头下的表现**

| 属性 | 远程弹道（`fx-orb`） | 命中核心（`fx-core`） | AOE 全屏闪光（`fx-flash`） |
| --- | --- | --- | --- |
| 火 | 火焰尾焰 + 暖色拖尾 | 爆燃水滴形火核 | 底部热浪上涌 |
| 水 | 水珠拖尾 + 椭圆水波环 | 高光水珠 | 水波横向扩散 + 涟漪环 |
| 风 | 双旋刃环绕 + 叶片拖尾 | 锥形旋涡 | 斜向风带扫过 |
| 光 | 十字星芒 + 星形拖尾 | 十字光 | 天降光柱 + 竖向光栅 |
| 暗 | 黑雾球 + 暗紫光环 + 烟雾拖尾 | 黑洞（暗心紫边） | 四周收拢的暗幕 |

伤害浮字同样带属性：暴击 `✦暴击 -N`（白字 + 属性色光晕）、克制 `▲克制 -N`（属性色字）、被克 `▼被克 -N`（灰蓝字），元素色通过 `elementVars()` 注入 `--el`。
