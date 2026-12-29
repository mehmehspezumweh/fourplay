#!/usr/bin/env python3
"""
Generates crisp, supersampled PNG assets (320x180 Android TV Leanback banner,
launcher icons, and splash emblem) using the official 9-polygon Channel 4
vector geometry (viewBox 0 0 180 240) and pure Python stdlib (struct + zlib).
"""

import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES_DIR = os.path.join(ROOT, "app", "src", "main", "res")

# Exact 9 polygons from Channel 4's official LogoChannel4 SVG (viewBox="0 0 180 240")
C4_VIEWBOX_W = 180.0
C4_VIEWBOX_H = 240.0

C4_POLYGONS: list[list[tuple[float, float]]] = [
    # 1. Bottom vertical center stem block
    [(76.791, 170.738), (99.4164, 170.738), (99.4164, 240.0), (76.791, 240.0)],
    # 2. Bottom right base bar
    [(109.469, 217.375), (160.438, 217.375), (160.438, 240.0), (109.469, 240.0)],
    # 3. Middle right crossbar extension
    [(142.146, 138.061), (177.593, 138.061), (177.593, 160.686), (142.146, 160.686)],
    # 4. Bottom left base square
    [(44.1143, 217.375), (66.7397, 217.375), (66.7397, 240.0), (44.1143, 240.0)],
    # 5. Diagonal left slash polygon
    [(66.7399, 89.436), (66.7399, 53.4556), (6.39355, 128.009), (35.5189, 128.009)],
    # 6. Upper-mid vertical stem with bevelled top
    [(76.791, 128.01), (99.4164, 128.01), (99.4164, 13.2842), (76.791, 41.0598)],
    # 7. Tall right vertical column with bevelled top
    [(132.094, 31.7539), (109.469, 59.6716), (109.469, 207.394), (132.094, 207.394)],
    # 8. Main horizontal crossbar
    [(0.0, 138.061), (99.4169, 138.061), (99.4169, 160.686), (0.0, 160.686)],
    # 9. Top peak diamond/wedge cap
    [(112.63, 0.0), (109.469, 3.90706), (109.469, 43.7235), (132.094, 15.7703)],
]

# Precompute axis-aligned bounding boxes per polygon for fast culling
C4_POLY_BBOX = [
    (
        min(p[0] for p in poly),
        min(p[1] for p in poly),
        max(p[0] for p in poly),
        max(p[1] for p in poly),
        poly,
    )
    for poly in C4_POLYGONS
]

# Official Channel 4 Big Screen acid-lime brand green & dark charcoal backdrop
C4_GREEN = (152, 244, 112)
BG_DARK = (16, 18, 22)


def write_png(path: str, width: int, height: int, rgba_bytes: bytes) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def point_in_c4_logo(vx: float, vy: float) -> bool:
    if vx < 0.0 or vx > C4_VIEWBOX_W or vy < 0.0 or vy > C4_VIEWBOX_H:
        return False
    for minx, miny, maxx, maxy, poly in C4_POLY_BBOX:
        if vx < minx or vx > maxx or vy < miny or vy > maxy:
            continue
        inside = False
        n = len(poly)
        j = n - 1
        for i in range(n):
            xi, yi = poly[i]
            xj, yj = poly[j]
            if ((yi > vy) != (yj > vy)) and (vx < (xj - xi) * (vy - yi) / (yj - yi + 1e-12) + xi):
                inside = not inside
            j = i
        if inside:
            return True
    return False


def sample_c4_logo_coverage(
    px: int, py: int, origin_x: float, origin_y: float, logo_w: float, logo_h: float, grid: int = 5
) -> float:
    # Fast bounding box check before supersampling
    if (px + 1) < origin_x or px > (origin_x + logo_w) or (py + 1) < origin_y or py > (origin_y + logo_h):
        return 0.0
    hits = 0
    inv_g = 1.0 / grid
    scale_x = C4_VIEWBOX_W / logo_w
    scale_y = C4_VIEWBOX_H / logo_h
    for sy in range(grid):
        wy = py + (sy + 0.5) * inv_g
        vy = (wy - origin_y) * scale_y
        for sx in range(grid):
            wx = px + (sx + 0.5) * inv_g
            vx = (wx - origin_x) * scale_x
            if point_in_c4_logo(vx, vy):
                hits += 1
    return hits / float(grid * grid)


def rounded_rect_alpha(px: float, py: float, cx: float, cy: float, hw: float, hh: float, r: float) -> float:
    qx = abs(px - cx) - hw + r
    qy = abs(py - cy) - hh + r
    dx = max(qx, 0.0)
    dy = max(qy, 0.0)
    sdf = (dx * dx + dy * dy) ** 0.5 + min(max(qx, qy), 0.0) - r
    return clamp(0.5 - sdf)


def render_icon(size: int) -> bytes:
    buf = bytearray(size * size * 4)
    cx = cy = size * 0.5
    half = size * 0.45
    radius = size * 0.21

    logo_h = size * 0.66
    logo_w = logo_h * (C4_VIEWBOX_W / C4_VIEWBOX_H)
    ox = (size - logo_w) * 0.5
    oy = (size - logo_h) * 0.5

    for y in range(size):
        for x in range(size):
            bg_a = rounded_rect_alpha(x + 0.5, y + 0.5, cx, cy, half, half, radius)
            if bg_a <= 0.0:
                continue
            cov = sample_c4_logo_coverage(x, y, ox, oy, logo_w, logo_h, grid=5)
            r = BG_DARK[0] * (1.0 - cov) + C4_GREEN[0] * cov
            g = BG_DARK[1] * (1.0 - cov) + C4_GREEN[1] * cov
            b = BG_DARK[2] * (1.0 - cov) + C4_GREEN[2] * cov

            idx = (y * size + x) * 4
            buf[idx] = int(r + 0.5)
            buf[idx + 1] = int(g + 0.5)
            buf[idx + 2] = int(b + 0.5)
            buf[idx + 3] = int(bg_a * 255 + 0.5)
    return bytes(buf)


def render_tv_banner(width: int = 320, height: int = 180) -> bytes:
    buf = bytearray(width * height * 4)
    logo_h = height * 0.72
    logo_w = logo_h * (C4_VIEWBOX_W / C4_VIEWBOX_H)
    ox = (width - logo_w) * 0.5
    oy = (height - logo_h) * 0.5

    for y in range(height):
        # Subtle vertical vignette on charcoal background
        v = 1.0 - abs((y / float(height)) - 0.5) * 0.35
        bg_r = BG_DARK[0] * v + 4
        bg_g = BG_DARK[1] * v + 5
        bg_b = BG_DARK[2] * v + 7
        for x in range(width):
            cov = sample_c4_logo_coverage(x, y, ox, oy, logo_w, logo_h, grid=6)
            r = bg_r * (1.0 - cov) + C4_GREEN[0] * cov
            g = bg_g * (1.0 - cov) + C4_GREEN[1] * cov
            b = bg_b * (1.0 - cov) + C4_GREEN[2] * cov

            idx = (y * width + x) * 4
            buf[idx] = int(clamp(r / 255.0) * 255 + 0.5)
            buf[idx + 1] = int(clamp(g / 255.0) * 255 + 0.5)
            buf[idx + 2] = int(clamp(b / 255.0) * 255 + 0.5)
            buf[idx + 3] = 255
    return bytes(buf)


def render_transparent_logo(width: int = 150, height: int = 200) -> bytes:
    buf = bytearray(width * height * 4)
    pad = 6.0
    logo_h = height - 2 * pad
    logo_w = logo_h * (C4_VIEWBOX_W / C4_VIEWBOX_H)
    ox = (width - logo_w) * 0.5
    oy = pad

    for y in range(height):
        for x in range(width):
            cov = sample_c4_logo_coverage(x, y, ox, oy, logo_w, logo_h, grid=5)
            if cov <= 0.0:
                continue
            idx = (y * width + x) * 4
            buf[idx] = C4_GREEN[0]
            buf[idx + 1] = C4_GREEN[1]
            buf[idx + 2] = C4_GREEN[2]
            buf[idx + 3] = int(cov * 255 + 0.5)
    return bytes(buf)


def main() -> None:
    write_png(os.path.join(RES_DIR, "drawable-xhdpi", "tv_banner.png"), 320, 180, render_tv_banner(320, 180))
    write_png(os.path.join(RES_DIR, "drawable-xhdpi", "c4_splash_logo.png"), 150, 200, render_transparent_logo(150, 200))
    write_png(os.path.join(RES_DIR, "mipmap-xhdpi", "ic_launcher.png"), 96, 96, render_icon(96))
    write_png(os.path.join(RES_DIR, "mipmap-xxhdpi", "ic_launcher.png"), 144, 144, render_icon(144))
    write_png(os.path.join(RES_DIR, "mipmap-xxxhdpi", "ic_launcher.png"), 192, 192, render_icon(192))
    print("Generated official Channel 4 logo assets successfully.")


if __name__ == "__main__":
    main()
