"""把原始战斗场景图处理成游戏使用的像素风背景。

用法：
    python scripts/build_battle_bg.py            # 使用 art-source/backgrounds 下的原图
    python scripts/build_battle_bg.py --size 384x672

流程：读取 art-source/backgrounds/{theme}.png（建议 1024x1792，9:16 竖幅），
按 BOX 滤波做整数倍降采样得到粗颗粒像素网格，再以无损 WebP 输出到 src/assets/bg/{theme}.webp。
更换背景时只需替换 art-source/backgrounds 下的同名原图后重新运行本脚本。
"""
from __future__ import annotations

import argparse
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "art-source", "backgrounds")
OUT_DIR = os.path.join(ROOT, "src", "assets", "bg")
THEMES = ["meadow", "volcano", "temple", "cave"]


def parse_size(text: str) -> tuple[int, int]:
    w, h = text.lower().split("x")
    return int(w), int(h)


def main() -> None:
    parser = argparse.ArgumentParser(description="生成战斗场景背景（像素化 + 无损 WebP）")
    parser.add_argument("--size", default="256x448", help="输出像素尺寸，默认 256x448（与游戏精灵颗粒度匹配）")
    parser.add_argument("--lossy", action="store_true", help="改用有损 WebP（体积更小）")
    args = parser.parse_args()

    size = parse_size(args.size)
    os.makedirs(OUT_DIR, exist_ok=True)
    for theme in THEMES:
        src = os.path.join(SRC_DIR, f"{theme}.png")
        if not os.path.exists(src):
            print(f"[skip] 缺少原图: {src}")
            continue
        im = Image.open(src).convert("RGB")
        small = im.resize(size, Image.BOX)
        out = os.path.join(OUT_DIR, f"{theme}.webp")
        if args.lossy:
            small.save(out, "WEBP", quality=88, method=6)
        else:
            small.save(out, "WEBP", lossless=True, method=6)
        print(f"[ok] {theme}: {im.size} -> {size}  {os.path.getsize(out) // 1024} KB  -> {os.path.relpath(out, ROOT)}")


if __name__ == "__main__":
    main()
