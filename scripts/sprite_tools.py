"""Validate sprite JSON and render preview sheets as PNG (stdlib only)."""
import json, sys, zlib, struct, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def write_png(path, width, height, pixels):
    """pixels: list of (r,g,b,a) rows flattened"""
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        for x in range(width):
            raw.extend(pixels[y * width + x])
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def hex_rgba(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shift_rows(rows, dx=0, dy=0):
    """平移像素矩阵（与 src/art/frames.ts 的 shiftMatrix 语义一致）。"""
    h = len(rows)
    if h == 0:
        return []
    w = max(len(r) for r in rows)
    if dx == 0 and dy == 0:
        return [r.ljust(w, ".") for r in rows]
    out = []
    for y in range(h):
        sy = y - dy
        if sy < 0 or sy >= h:
            out.append("." * w)
            continue
        row = rows[sy].ljust(w, ".")
        if dx > 0:
            out.append("." * min(dx, w) + row[: max(0, w - dx)])
        elif dx < 0:
            out.append(row[min(-dx, w):] + "." * min(-dx, w))
        else:
            out.append(row)
    return out


def expand_frame(base, op):
    """把单帧指令（dx / dy / patch）展开为像素矩阵（与 src/art/frames.ts 一致）。"""
    rows = shift_rows(base, op.get("dx", 0), op.get("dy", 0))
    patch = op.get("patch")
    if not patch or not rows:
        return rows
    grid = [list(r) for r in rows]
    h, w = len(grid), len(grid[0])
    for py, prow in enumerate(patch.get("rows") or []):
        y = patch.get("y", 0) + py
        if y < 0 or y >= h:
            continue
        for px, ch in enumerate(prow):
            if ch == ".":
                continue
            x = patch.get("x", 0) + px
            if 0 <= x < w and grid[y][x] == ".":
                grid[y][x] = ch
    return ["".join(r) for r in grid]


def anim_frame_rows(data, name):
    """按 idle → attack → hit 顺序返回该灵兽的全部展开帧。"""
    base = data["sprites"].get(name) or []
    defn = (data.get("anims") or {}).get(name) or {}
    frames = []
    for kind in ("idle", "attack", "hit"):
        for op in defn.get(kind, []):
            frames.append(expand_frame(base, op))
    return frames


def render_anim_sheet(data, names, out_path, scale=4, cell=84, bg=(24, 22, 46, 255)):
    """渲染帧动画总览：每行一只灵兽，列序为 待机×2 → 攻击×3 → 受击×2。"""
    pal = data["palette"]
    frames_by_name = [anim_frame_rows(data, name) for name in names]
    cols = max((len(f) for f in frames_by_name), default=0)
    rows_count = len(names)
    W, H = cols * cell, rows_count * cell
    alt = (28, 25, 54, 255)
    line = (46, 40, 84, 255)
    px = [bg] * (W * H)
    for ry in range(rows_count):
        for ry2 in range(cell):
            y = ry * cell + ry2
            for cx in range(cols):
                for cx2 in range(cell):
                    px[y * W + cx * cell + cx2] = alt if (ry + cx) % 2 else bg
    for x in range(0, W, cell):
        for y in range(H):
            px[y * W + x] = line
    for y in range(0, H, cell):
        for x in range(W):
            px[y * W + x] = line
    for idx, name in enumerate(names):
        for ci, rows in enumerate(frames_by_name[idx]):
            if not rows or ci >= cols:
                continue
            gw, gh = len(rows[0]), len(rows)
            ox = ci * cell + (cell - gw * scale) // 2
            oy = idx * cell + (cell - gh * scale) // 2
            for y, row in enumerate(rows):
                for x, ch in enumerate(row):
                    if ch == ".":
                        continue
                    c = hex_rgba(pal[ch])
                    for dy in range(scale):
                        for dx in range(scale):
                            xx, yy = ox + x * scale + dx, oy + y * scale + dy
                            if 1 <= xx < W and 1 <= yy < H:
                                px[yy * W + xx] = c
    write_png(out_path, W, H, px)


def validate(data):
    pal = data["palette"]
    errors = []
    for name, rows in data["sprites"].items():
        w = len(rows[0]) if rows else 0
        for i, row in enumerate(rows):
            if len(row) != w:
                errors.append(f"{name} row {i}: len {len(row)} != {w} :: {row}")
            for ch in row:
                if ch != "." and ch not in pal:
                    errors.append(f"{name} row {i}: unknown char '{ch}'")
    for name, anims in data.get("anims", {}).items():
        if name not in data["sprites"]:
            errors.append(f"anims[{name}]: 未找到对应基础精灵")
            continue
        rows = data["sprites"][name]
        w, h = len(rows[0]), len(rows)
        for kind in ("idle", "attack", "hit"):
            frames = anims.get(kind)
            if not isinstance(frames, list) or len(frames) < 2:
                errors.append(f"anims[{name}].{kind}: 至少需要 2 帧")
                continue
            for fi, op in enumerate(frames):
                if not isinstance(op, dict):
                    errors.append(f"anims[{name}].{kind}[{fi}]: 帧描述必须是对象")
                    continue
                patch = op.get("patch")
                if not patch:
                    continue
                pr = patch.get("rows") or []
                px, py = patch.get("x", -1), patch.get("y", -1)
                pw = max((len(r) for r in pr), default=0)
                if px < 0 or py < 0 or px + pw > w or py + len(pr) > h:
                    errors.append(f"anims[{name}].{kind}[{fi}]: patch 越界 ({px},{py}) {pw}x{len(pr)} in {w}x{h}")
                for ri, row in enumerate(pr):
                    for ch in row:
                        if ch != "." and ch not in pal:
                            errors.append(f"anims[{name}].{kind}[{fi}] patch row {ri}: unknown char '{ch}'")
    for name, rows in data.get("icons", {}).items():
        w = len(rows[0]) if rows else 0
        for i, row in enumerate(rows):
            if len(row) != w:
                errors.append(f"{name} icon row {i}: len {len(row)} != {w} :: {row}")
            for ch in row:
                if ch != "." and ch not in pal:
                    errors.append(f"{name} icon row {i}: unknown char '{ch}'")
    return errors


def render_sheet(data, names, out_path, scale=8, cols=5, bg=(24, 22, 46, 255), cell=200):
    pal = data["palette"]
    rows_count = (len(names) + cols - 1) // cols
    W, H = cols * cell, rows_count * cell
    px = [bg] * (W * H)
    for idx, name in enumerate(names):
        rows = data["sprites"].get(name) or data.get("icons", {}).get(name)
        if not rows:
            continue
        gw, gh = len(rows[0]), len(rows)
        cx = (idx % cols) * cell + (cell - gw * scale) // 2
        cy = (idx // cols) * cell + (cell - gh * scale) // 2
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch == ".":
                    continue
                c = hex_rgba(pal[ch])
                for dy in range(scale):
                    for dx in range(scale):
                        xx, yy = cx + x * scale + dx, cy + y * scale + dy
                        if 0 <= xx < W and 0 <= yy < H:
                            px[yy * W + xx] = c
    write_png(out_path, W, H, px)


if __name__ == "__main__":
    path = os.path.join(ROOT, "src", "art", "sprites.json")
    data = json.load(open(path, encoding="utf-8"))
    errs = validate(data)
    if errs:
        print("\n".join(errs))
    else:
        print("OK: all sprite rows valid")
    if len(sys.argv) > 1 and sys.argv[1] == "preview":
        os.makedirs(os.path.join(ROOT, "preview"), exist_ok=True)
        names = list(data["sprites"].keys())
        render_sheet(data, names, os.path.join(ROOT, "preview", "sprites.png"), scale=8, cols=5, cell=200)
        render_anim_sheet(data, names, os.path.join(ROOT, "preview", "anims.png"))
        inames = list(data.get("icons", {}).keys())
        if inames:
            render_sheet(data, inames, os.path.join(ROOT, "preview", "icons.png"), scale=5, cols=8, cell=90)
        print("preview written")
    sys.exit(1 if errs else 0)
