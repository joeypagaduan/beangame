#!/usr/bin/env python3
"""Draws the home-screen icons (a plain bean on a teal background) with no
dependencies. Run from the project folder: python3 tools/make-icons.py"""
import math, struct, zlib, os

BG = (0x1F, 0x6F, 0x5C)
BG2 = (0x2A, 0x85, 0x6E)
BEAN_LIGHT = (0xE8, 0x7A, 0x5A)
BEAN_DARK = (0xB8, 0x43, 0x2A)
OUTLINE = (0x6E, 0x22, 0x14)
ANGLE = math.radians(-20)

def write_png(path, w, h, rgba):
    raw = b"".join(b"\x00" + bytes(rgba[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))

def bean_edges(x, a, b):
    """Top and bottom edge of a kidney bean at local x (y grows downward)."""
    if abs(x) >= a:
        return None
    s = math.sqrt(1 - (x / a) ** 2)
    top = -b * s + 0.075 * math.exp(-(x / 0.11) ** 2) * s   # shallow dip on top
    bottom = b * 1.05 * s
    return top, bottom

def sample(u, v, k, rounded):
    """Colour (r,g,b,a) at point u,v in [0,1]. k scales the bean."""
    if rounded:  # rounded-square mask for the 'any' icons
        rr = 0.2
        cx = min(max(u, rr), 1 - rr); cy = min(max(v, rr), 1 - rr)
        if (u - cx) ** 2 + (v - cy) ** 2 > rr * rr:
            return (0, 0, 0, 0)
    d = math.hypot(u - 0.5, v - 0.45)
    t = min(1, d / 0.75)
    col = tuple(BG2[i] * (1 - t) + BG[i] * t for i in range(3))
    dx, dy = (u - 0.5) / k, (v - 0.52) / k
    x = dx * math.cos(ANGLE) + dy * math.sin(ANGLE)
    y = -dx * math.sin(ANGLE) + dy * math.cos(ANGLE)
    a, b, o = 0.31, 0.2, 0.02
    outer = bean_edges(x, a, b)
    if outer and outer[0] <= y <= outer[1]:
        inner = bean_edges(x, a - o, b - o)
        if inner and inner[0] + 0.004 <= y <= inner[1] - 0.004:
            g = (y - inner[0]) / max(1e-6, inner[1] - inner[0])
            col = tuple(BEAN_LIGHT[i] * (1 - g) + BEAN_DARK[i] * g for i in range(3))
            hx, hy = (x - 0.1) / 0.085, (y + 0.085) / 0.03
            if hx * hx + hy * hy <= 1:
                col = tuple(c * 0.45 + 255 * 0.55 for c in col)
        else:
            col = OUTLINE
    return (*col, 255)

def draw(size, k, rounded, ss=4):
    px = bytearray(size * size * 4)
    for py in range(size):
        for pxl in range(size):
            acc = [0, 0, 0, 0]
            for sy in range(ss):
                for sx in range(ss):
                    r, g, b, a = sample((pxl + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, k, rounded)
                    acc[0] += r * a; acc[1] += g * a; acc[2] += b * a; acc[3] += a
            i = (py * size + pxl) * 4
            if acc[3]:
                px[i:i + 3] = bytes(round(acc[c] / acc[3]) for c in range(3))
            px[i + 3] = round(acc[3] / (ss * ss))
    return px

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
for name, size, k, rounded in [("icon-192.png", 192, 1.0, True), ("icon-512.png", 512, 1.0, True),
                               ("icon-maskable-512.png", 512, 0.8, False), ("apple-touch-icon.png", 180, 1.0, False)]:
    write_png(os.path.join(out, name), size, size, draw(size, k, rounded))
    print("wrote", name)
