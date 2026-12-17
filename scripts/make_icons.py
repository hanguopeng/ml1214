"""Generate PWA icons (192/512) from the pixel sprite atlas using stdlib only."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sprite_tools import write_png, hex_rgba, ROOT  # noqa: E402

ATLAS = os.path.join(ROOT, "src", "art", "sprites.json")
PUBLIC = os.path.join(ROOT, "public")


def lerp(a, b, t):
    return int(round(a + (b - a) * t))


def make_icon(size, out_path, species="chiyan"):
    with open(ATLAS, encoding="utf-8") as f:
        data = json.load(f)
    pal = data["palette"]
    rows = data["sprites"][species]
    gh, gw = len(rows), len(rows[0])

    top = (42, 28, 98)
    bottom = (18, 14, 48)
    gold = (255, 207, 92)
    ink = (10, 8, 23)
    border = max(6, size // 20)

    # integer scale that fits sprite into ~58% of the icon (safe zone)
    scale = max(1, int(size * 0.58) // max(gw, gh))
    sw, sh = gw * scale, gh * scale
    ox = (size - sw) // 2
    oy = (size - sh) // 2 + max(1, size // 80)

    px = [None] * (size * size)
    cx = cy = size / 2.0
    for y in range(size):
        for x in range(size):
            # border frame
            if x < border or y < border or x >= size - border or y >= size - border:
                edge = min(x, y, size - 1 - x, size - 1 - y)
                px[y * size + x] = ink if edge < border // 4 else gold
                continue
            # gradient background + radial glow
            t = y / (size - 1)
            r, g, b = lerp(top[0], bottom[0], t), lerp(top[1], bottom[1], t), lerp(top[2], bottom[2], t)
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 / (size * 0.55)
            glow = max(0.0, 1.0 - d)
            r = min(255, int(r + glow * 90))
            g = min(255, int(g + glow * 70))
            b = min(255, int(b + glow * 40))
            px[y * size + x] = (r, g, b, 255)

    # sprite
    for gy in range(gh):
        for gx in range(gw):
            ch = rows[gy][gx]
            if ch == "." or ch not in pal:
                continue
            col = hex_rgba(pal[ch])
            for dy in range(scale):
                for dx in range(scale):
                    X, Y = ox + gx * scale + dx, oy + gy * scale + dy
                    if border <= X < size - border and border <= Y < size - border:
                        px[Y * size + X] = col

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    write_png(out_path, size, size, px)
    print("icon written:", out_path, size)


if __name__ == "__main__":
    make_icon(192, os.path.join(PUBLIC, "icon-192.png"))
    make_icon(512, os.path.join(PUBLIC, "icon-512.png"))
    make_icon(180, os.path.join(PUBLIC, "apple-touch-icon.png"))
