"""Generate calm bookplate-style PNG icons for DusraZabaan (deep forest + warm ivory/ochre)."""
import math
import os
import struct
import zlib


def write_png(path: str, width: int, height: int, pixels: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", crc)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])
    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", idat))
        f.write(chunk(b"IEND", b""))


def blend(dst, r, g, b, a):
    if a <= 0:
        return dst
    if a >= 1:
        return (r, g, b, 255)
    dr, dg, db, _ = dst
    return (int(r * a + dr * (1 - a)), int(g * a + dg * (1 - a)), int(b * a + db * (1 - a)), 255)


def seg_dist(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    c1 = vx * wx + vy * wy
    if c1 <= 0:
        return math.hypot(px - ax, py - ay)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - bx, py - by)
    t = c1 / c2
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def rounded_rect_sdf(x, y, w, h, r):
    qx = abs(x - 0.5) - (w * 0.5 - r)
    qy = abs(y - 0.5) - (h * 0.5 - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def dz_serif_sdf(px, py):
    y_top, y_bot, y_mid = 0.34, 0.62, 0.48
    half_h = 0.14
    stroke = 0.025
    # D
    d_spine = seg_dist(px, py, 0.285, y_top, 0.285, y_bot)
    d_dtop = seg_dist(px, py, 0.255, y_top, 0.345, y_top)
    d_dbot = seg_dist(px, py, 0.255, y_bot, 0.345, y_bot)
    if px >= 0.345:
        d_arc = abs(math.hypot(px - 0.345, py - y_mid) - half_h)
    else:
        d_arc = min(math.hypot(px - 0.345, py - y_top), math.hypot(px - 0.345, py - y_bot))
    d_D = min(d_spine, d_dtop, d_dbot, d_arc) - stroke
    # Z
    d_ztop = seg_dist(px, py, 0.545, y_top, 0.725, y_top)
    d_zdiag = seg_dist(px, py, 0.725, y_top, 0.545, y_bot)
    d_zbot = seg_dist(px, py, 0.545, y_bot, 0.725, y_bot)
    d_Z = min(d_ztop, d_zdiag, d_zbot) - stroke
    return min(d_D, d_Z)


def render_icon(size: int, maskable: bool = False) -> bytes:
    buf = bytearray(size * size * 4)
    scale = 0.76 if maskable else 1.0
    aa = 1.6 / size

    for y in range(size):
        ny = (y + 0.5) / size
        for x in range(size):
            nx = (x + 0.5) / size
            if not maskable:
                rs = rounded_rect_sdf(nx, ny, 1.0, 1.0, 0.19)
                if rs > aa:
                    continue
            # Solid matte deep forest green (subtle top-to-bottom ink shift)
            col = (int(31 + (1 - ny) * 6), int(74 + (1 - ny) * 8), int(58 + (1 - ny) * 6), 255)
            sx = (nx - 0.5) / scale + 0.5
            sy = (ny - 0.5) / scale + 0.5

            # Thin warm ochre hairline inset frame
            fr = abs(rounded_rect_sdf(sx, sy, 0.80, 0.80, 0.12)) - 0.008
            if fr < aa:
                col = blend(col, 200, 146, 98, max(0.0, min(1.0, (aa - fr) / (2 * aa))) * 0.72)

            # Underline rule beneath DZ
            ru = seg_dist(sx, sy, 0.31, 0.705, 0.69, 0.705) - 0.011
            if ru < aa:
                col = blend(col, 200, 146, 98, max(0.0, min(1.0, (aa - ru) / (2 * aa))))

            # DZ monogram in warm ivory
            dt = dz_serif_sdf(sx, sy)
            if dt < aa:
                col = blend(col, 247, 243, 235, max(0.0, min(1.0, (aa - dt) / (2 * aa))))

            if not maskable:
                rs = rounded_rect_sdf(nx, ny, 1.0, 1.0, 0.19)
                if rs > -aa:
                    a = max(0.0, min(1.0, (aa - rs) / (2 * aa)))
                    col = (col[0], col[1], col[2], int(255 * a))

            idx = (y * size + x) * 4
            buf[idx : idx + 4] = bytes(col)
    return bytes(buf)


def main():
    out = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "icons")
    os.makedirs(out, exist_ok=True)
    for name, sz, m in [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, True),
    ]:
        write_png(os.path.join(out, name), sz, sz, render_icon(sz, maskable=m))
        print("Generated", name)


if __name__ == "__main__":
    main()
