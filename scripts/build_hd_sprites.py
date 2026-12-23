"""Build src/art/sprites-hd.json: 48x48 HD prototype (九尾天狐·璃焰) + preview PNG.

Spec (docs/ROADMAP_REVIEW.md D1 / docs/W4_ART_GATE.md):
- 48x48 canvas, 40x40 safe area (visible pixels within [4,43] on both axes)
- idle 4 frames, attack 3 frames, hit 2 frames
- attack strike frame uses FrameOp.over (覆盖补丁) for the flame fan
- raw JSON <= 80 KB
"""
import json, os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sprite_tools import write_png, hex_rgba, shift_rows


def expand_frame(base, op):
    """与 src/art/frames.ts 一致：位移 → patch（只补透明格）→ over（覆盖）。"""
    rows = shift_rows(base, op.get("dx", 0), op.get("dy", 0))
    for key, overwrite in (("patch", False), ("over", True)):
        p = op.get(key)
        if not p or not rows:
            continue
        grid = [list(r) for r in rows]
        for py, prow in enumerate(p["rows"]):
            y = p["y"] + py
            if y < 0 or y >= len(grid):
                continue
            for px, ch in enumerate(prow):
                if ch == ".":
                    continue
                x = p["x"] + px
                if 0 <= x < len(grid[y]) and (overwrite or grid[y][x] == "."):
                    grid[y][x] = ch
        rows = ["".join(r) for r in grid]
    return rows
from build_sprites import PALETTE

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = H = 48
SAFE = 40

# ---------------------------------------------------------------- drawing utils
def blank():
    return [["." for _ in range(W)] for _ in range(H)]

def put(g, x, y, ch):
    if ch != "." and 0 <= x < W and 0 <= y < H:
        g[y][x] = ch

def ellipse(g, cx, cy, rx, ry, ch):
    for y in range(H):
        for x in range(W):
            if ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1.0:
                put(g, x, y, ch)

def poly(g, pts, ch):
    for y in range(H):
        for x in range(W):
            px, py = x + 0.5, y + 0.5
            inside = False
            n = len(pts)
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi) + xi:
                    inside = not inside
                j = i
            if inside:
                put(g, x, y, ch)

def mirror(pts):
    return [(47 - x, y) for (x, y) in pts]

def auto_outline(g, ch="k", box=(4, 4, 44, 44)):
    snap = [row[:] for row in g]
    x0, y0, x1, y1 = box
    for y in range(y0, y1):
        for x in range(x0, x1):
            if snap[y][x] != ".":
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and snap[ny][nx] not in (".", ch):
                    g[y][x] = ch
                    break

def composite(base, layer):
    for y in range(H):
        for x in range(W):
            if layer[y][x] != ".":
                base[y][x] = layer[y][x]

def to_rows(g):
    return ["".join(r) for r in g]

def trim_patch(g):
    rows = to_rows(g)
    ys = [i for i, r in enumerate(rows) if r.strip(".")]
    xs = [i for i in range(W) if any(rows[y][i] != "." for y in range(H))]
    y0, y1, x0, x1 = min(ys), max(ys), min(xs), max(xs)
    return {"x": x0, "y": y0, "rows": [r[x0 : x1 + 1] for r in rows[y0 : y1 + 1]]}

# ---------------------------------------------------------------- tails layer
def bezier_tail(g, p0, p1, p2, w0, w1):
    steps = 320
    for i in range(steps + 1):
        t = i / steps
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
        r = (w0 + (w1 - w0) * t) / 2.0
        for yy in range(int(y - r - 1), int(y + r + 2)):
            for xx in range(int(x - r - 1), int(x + r + 2)):
                if not (0 <= xx < W and 0 <= yy < H):
                    continue
                d = math.hypot(xx + 0.5 - x, yy + 0.5 - y)
                if d > r:
                    continue
                core = d <= max(0.0, r - 1.0)
                if t > 0.95:
                    ch = "h" if d <= max(0.0, r - 1.6) else "O"
                elif t > 0.84:
                    ch = "o" if core else "O"
                else:
                    ch = "y" if core else "Y"
                if g[yy][xx] in (".", "y", "Y", "o", "O", "h"):
                    g[yy][xx] = ch

def build_tails_layer():
    g = blank()
    # 中心尾（1 条）+ 左右各 4 条 = 9 尾
    bezier_tail(g, (23.5, 36), (23.5, 18), (23.5, 6.2), 6.6, 3.2)
    left_tails = [
        ((21.0, 35), (15.0, 24.0), (10.0, 7.5), 6.6, 3.2),
        ((20.0, 36), (10.0, 28.0), (6.5, 15.5), 6.6, 3.2),
        ((19.0, 37), (8.0, 36.0), (6.0, 26.5), 6.0, 2.8),
        ((18.0, 38), (13.0, 43.0), (8.5, 41.0), 5.2, 2.6),
    ]
    for p0, p1, p2, w0, w1 in left_tails:
        bezier_tail(g, p0, p1, p2, w0, w1)
        bezier_tail(g, (47 - p0[0], p0[1]), (47 - p1[0], p1[1]), (47 - p2[0], p2[1]), w0, w1)
    auto_outline(g)
    return g

# ---------------------------------------------------------------- body layer
def build_body_layer():
    g = blank()
    # 长袍（下摆微张）
    poly(g, [(17, 29), (30, 29), (35, 42), (12, 42)], "r")
    # 袍子右侧暗部
    for y in range(29, 43):
        for x in range(27, 40):
            if g[y][x] == "r":
                g[y][x] = "R"
    # 下摆金边（两行）
    for x in range(11, 37):
        if g[40][x] != ".":
            g[40][x] = "y"
        if g[41][x] != ".":
            g[41][x] = "Y"
    # 腰带
    for x in range(15, 33):
        for y in (34, 35):
            if g[y][x] != ".":
                g[y][x] = "y" if y == 34 else "Y"
    for y in (33, 34, 35, 36):
        for x in (23, 24):
            g[y][x] = "h" if y in (33, 34) else "r"
    # 白领 / 前襟
    poly(g, [(20, 28), (27, 28), (24, 37), (23, 37)], "w")
    for y in range(28, 37):
        for x in range(20, 28):
            if g[y][x] == "w" and x >= 25 and (x + y) % 2 == 0:
                g[y][x] = "W"
    # 袖子与手爪
    ellipse(g, 13.5, 34.5, 3.0, 4.0, "r")
    ellipse(g, 33.5, 34.5, 3.0, 4.0, "R")
    ellipse(g, 13.0, 38.3, 2.4, 2.2, "o")
    ellipse(g, 34.0, 38.3, 2.4, 2.2, "o")
    # 鞋尖（与袍摆相连）
    for x in (17, 18, 19, 20, 27, 28, 29, 30):
        g[42][x] = "k"
        g[43][x] = "k"
    for x in (19, 20, 28, 29):
        g[43][x] = "w"
    auto_outline(g)
    return g

# ---------------------------------------------------------------- head layer
def build_head_layer():
    g = blank()
    # 耳朵（在头后，根部被头部椭圆覆盖）
    ear_l = [(15, 5.5), (11.0, 14.5), (20.0, 13.5)]
    ear_in_l = [(15, 9), (13.0, 13.6), (17.4, 12.8)]
    poly(g, ear_l, "o")
    poly(g, mirror(ear_l), "o")
    poly(g, ear_in_l, "m")
    poly(g, mirror(ear_in_l), "m")
    # 头部（Q 版大脸）
    ellipse(g, 23.5, 20.5, 11.5, 10.0, "o")
    # 刘海暗纹
    for x in range(13, 35):
        for y in range(11, 16):
            if g[y][x] == "o" and (x + y * 2) % 7 == 0:
                g[y][x] = "O"
    # 白色口鼻 / 面颊
    ellipse(g, 23.5, 24.8, 9.0, 5.6, "w")
    for x in range(14, 34):
        for y in range(27, 31):
            if g[y][x] == "w" and (x + y) % 3 == 0:
                g[y][x] = "W"
    auto_outline(g)
    return g

def paint_details(g):
    # 额头赤焰印记
    for x, y in ((23, 14), (24, 14), (22, 15), (23, 15), (24, 15), (25, 15), (23, 16), (24, 16)):
        g[y][x] = "r" if y < 16 else "R"
    g[14][23] = "h"
    # 眼睛：深色眼框 + 紫色虹膜 + 高光
    for cx in (17, 30):
        ellipse(g, cx + 0.5, 21.5, 2.3, 3.0, "e")
        ellipse(g, cx + 0.5, 22.4, 1.5, 2.0, "P")
        put(g, cx - 1, 20, "w")
        put(g, cx - 1, 21, "w")
        put(g, cx + 1, 23, "p")
    # 腮红
    for x, y in ((14, 25), (15, 25), (14, 26), (15, 26), (32, 25), (33, 25), (32, 26), (33, 26)):
        g[y][x] = "m"
    # 鼻子与嘴（小鼻 + 两格嘴）
    put(g, 23, 24, "S")
    put(g, 24, 24, "S")
    for x in (23, 24):
        g[26][x] = "R"

def build_base():
    g = build_tails_layer()
    composite(g, build_body_layer())
    composite(g, build_head_layer())
    paint_details(g)
    return to_rows(g)

# ---------------------------------------------------------------- patches
def flame_fan_over():
    """攻击命中帧的火焰扇（覆盖补丁 over：覆盖已有像素）。原点在右前方，向右上扫出。"""
    g = blank()
    ox, oy = 29.0, 31.0
    for y in range(4, 44):
        for x in range(4, 44):
            dx, dy = x + 0.5 - ox, y + 0.5 - oy
            ang = math.degrees(math.atan2(dy, dx))  # -90 向上，0 向右
            if ang < -82 or ang > 22:
                continue
            k = (ang + 82) / 104.0  # 0..1
            dist = math.hypot(dx, dy)
            env = math.sin(math.pi * k)  # 两端收窄
            r0 = 7.0 + 4.0 * (1 - env)
            r1 = r0 + 3.0 + 9.0 * env
            if dist < r0 or dist > r1:
                continue
            u = (dist - r0) / (r1 - r0)
            if u < 0.28:
                ch = "h"
            elif u < 0.55:
                ch = "y"
            elif u < 0.8:
                ch = "o"
            else:
                ch = "r"
            g[y][x] = ch
    # 白色炽热斩痕（从手爪向右上）
    for i in range(40):
        t = i / 39.0
        x = round(32 + (46 - 32) * t)
        y = round(30 - (30 - 14) * t)
        g[y][x] = "w"
        if t > 0.25 and t < 0.85:
            g[y + 1][x] = "h"
    # 火星
    for x, y, ch in ((42, 8, "y"), (44, 11, "h"), (45, 19, "y"), (41, 24, "h"), (46, 26, "y"), (37, 6, "o"), (45, 5, "y"), (39, 14, "h")):
        g[y][x] = ch
    return trim_patch(g)

def hit_flash_over():
    """受击帧的白色冲击星芒（覆盖补丁 over）。"""
    g = blank()
    cx, cy = 23.5, 21.0
    for y in range(4, 44):
        for x in range(4, 44):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            r = math.hypot(dx, dy)
            if r < 0.01:
                g[y][x] = "h"
                continue
            ang = math.atan2(dy, dx)
            R = 4.0 + 9.5 * (abs(math.cos(4 * ang)) ** 4)
            if r <= R:
                g[y][x] = "h" if r <= R * 0.45 else "w"
    return trim_patch(g)

def build_anims():
    base = build_base()
    idle = [
        {"ms": 380},
        {"dy": -1, "ms": 360},
        {"dy": -2, "ms": 340, "patch": {"x": 39, "y": 8, "rows": ["h.h", ".y."]}},
        {"dy": -1, "ms": 360},
    ]
    attack = [
        {"dx": -2, "dy": -1, "ms": 110},
        {"dx": 2, "dy": -1, "ms": 120, "over": flame_fan_over()},
        {"ms": 130},
    ]
    hit = [
        {"dx": -2, "ms": 100, "over": hit_flash_over()},
        {"ms": 110},
    ]
    return base, {"idle": idle, "attack": attack, "hit": hit}

# ---------------------------------------------------------------- validation
def validate_hd(base, anims):
    errs = []
    if len(base) != H:
        errs.append(f"base 高度 {len(base)} != {H}")
    for i, r in enumerate(base):
        if len(r) != W:
            errs.append(f"base 第 {i} 行宽 {len(r)} != {W}")
        for ch in r:
            if ch != "." and ch not in PALETTE:
                errs.append(f"base 第 {i} 行未知字符 {ch}")
    for y, r in enumerate(base):
        for x, ch in enumerate(r):
            if ch != "." and not (4 <= x <= 43 and 4 <= y <= 43):
                errs.append(f"base 像素越出 40x40 安全区: ({x},{y})")
                break
    for name, ops in anims.items():
        for idx, op in enumerate(ops):
            rows = expand_frame(base, op)
            if len(rows) != H or any(len(r) != W for r in rows):
                errs.append(f"{name}[{idx}] 尺寸错误")
            for r in rows:
                for ch in r:
                    if ch != "." and ch not in PALETTE:
                        errs.append(f"{name}[{idx}] 未知字符 {ch}")
                        break
            for key in ("patch", "over"):
                p = op.get(key)
                if not p:
                    continue
                pw = max(len(r) for r in p["rows"])
                if p["x"] < 0 or p["y"] < 0 or p["x"] + pw > W or p["y"] + len(p["rows"]) > H:
                    errs.append(f"{name}[{idx}] {key} 补丁越界")
    if errs:
        print("VALIDATION ERRORS:")
        for e in errs[:20]:
            print(" -", e)
        sys.exit(1)

def render_preview(base, anims, path):
    frames = []
    labels = []
    for name in ("idle", "attack", "hit"):
        for op in anims[name]:
            frames.append(expand_frame(base, op))
            labels.append(name)
    scale = 4
    gap = 4
    total_w = len(frames) * (W + gap) - gap
    pix = [(26, 22, 44, 255)] * (total_w * scale * H * scale)
    for fi, rows in enumerate(frames):
        ox = fi * (W + gap)
        for y in range(H):
            for x in range(W):
                ch = rows[y][x]
                if ch == ".":
                    continue
                r, g, b, a = hex_rgba(PALETTE[ch])
                for sy in range(scale):
                    for sx in range(scale):
                        pix[(y * scale + sy) * total_w * scale + (ox + x) * scale + sx] = (r, g, b, a)
    write_png(path, total_w * scale, H * scale, pix)

def main():
    base, anims = build_anims()
    validate_hd(base, anims)
    data = {
        "version": 1,
        "size": W,
        "safe": SAFE,
        "palette": PALETTE,
        "sprites": {"jiuwei": base},
        "anims": {"jiuwei": anims},
    }
    out = os.path.join(ROOT, "src", "art", "sprites-hd.json")
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = os.path.getsize(out) / 1024.0
    render_preview(base, anims, os.path.join(ROOT, "preview", "hd-jiuwei.png"))
    print(f"sprites-hd.json written: {size_kb:.1f} KB raw (limit 80 KB)")
    if size_kb > 80:
        print("ERROR: sprites-hd.json exceeds 80 KB")
        sys.exit(1)

if __name__ == "__main__":
    main()
