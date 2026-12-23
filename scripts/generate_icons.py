"""Generate crisp smooth-vector PNG PWA icons for DusraZabaan (pure Python)."""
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


def blend(dst, src_r, src_g, src_b, alpha):
    if alpha <= 0:
        return dst
    if alpha >= 1:
        return (src_r, src_g, src_b, 255)
    dr, dg, db, _ = dst
    return (
        int(src_r * alpha + dr * (1 - alpha)),
        int(src_g * alpha + dg * (1 - alpha)),
        int(src_b * alpha + db * (1 - alpha)),
        255,
    )


def seg_dist(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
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


def arch_sdf(nx: float, ny: float) -> float:
    dx = abs(nx - 0.5)
    if ny > 0.80:
        return max(ny - 0.80, dx - 0.27)
    if ny >= 0.54:
        d_side = dx - 0.27
        d_bot = ny - 0.80
        return d_side if d_side > 0 else max(d_side, d_bot)
    return math.hypot(dx + 0.22, ny - 0.54) - 0.49


def rounded_rect_sdf(x: float, y: float, w: float, h: float, r: float) -> float:
    qx = abs(x - 0.5) - (w * 0.5 - r)
    qy = abs(y - 0.5) - (h * 0.5 - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def dz_sdf(px: float, py: float) -> float:
    """Smooth geometric SDF for 'DZ' monogram centered around (0.5, 0.585)."""
    # Letter height 0.21 (y from 0.48 to 0.69), stroke radius 0.021
    y_top, y_bot, y_mid = 0.485, 0.685, 0.585
    half_h = 0.100
    stroke = 0.022

    # 'D' spine at x=0.335, curving out to x=0.455
    d_spine = seg_dist(px, py, 0.335, y_top, 0.335, y_bot)
    d_top_bar = seg_dist(px, py, 0.335, y_top, 0.375, y_top)
    d_bot_bar = seg_dist(px, py, 0.335, y_bot, 0.375, y_bot)
    # Right semicircular arc centered at (0.375, 0.585) radius 0.100 (for px >= 0.375)
    if px >= 0.375:
        d_arc = abs(math.hypot(px - 0.375, py - y_mid) - half_h)
    else:
        d_arc = min(math.hypot(px - 0.375, py - y_top), math.hypot(px - 0.375, py - y_bot))
    d_D = min(d_spine, d_top_bar, d_bot_bar, d_arc) - stroke

    # 'Z' from x=0.525 to x=0.665
    d_z_top = seg_dist(px, py, 0.530, y_top, 0.665, y_top)
    d_z_diag = seg_dist(px, py, 0.665, y_top, 0.530, y_bot)
    d_z_bot = seg_dist(px, py, 0.530, y_bot, 0.665, y_bot)
    d_Z = min(d_z_top, d_z_diag, d_z_bot) - stroke

    return min(d_D, d_Z)


def render_icon(size: int, maskable: bool = False) -> bytes:
    buf = bytearray(size * size * 4)
    scale = 0.72 if maskable else 1.0
    aa = 1.6 / size

    for y in range(size):
        ny = (y + 0.5) / size
        for x in range(size):
            nx = (x + 0.5) / size
            t = max(0.0, min(1.0, (nx * 0.50 + ny * 0.70)))
            bg_r = int(16 * (1 - t) + 7 * t)
            bg_g = int(122 * (1 - t) + 64 * t)
            bg_b = int(112 * (1 - t) + 60 * t)

            if not maskable:
                rs = rounded_rect_sdf(nx, ny, 1.0, 1.0, 0.22)
                if rs > aa:
                    continue

            col = (bg_r, bg_g, bg_b, 255)

            dist_c = math.hypot(nx - 0.5, ny - 0.44)
            col = blend(col, 251, 191, 36, max(0.0, 1.0 - dist_c * 2.0) * 0.16)

            sx = (nx - 0.5) / scale + 0.5
            sy = (ny - 0.5) / scale + 0.5
            d = arch_sdf(sx, sy)
            if d < -0.020:
                col = blend(col, 7, 46, 44, 0.56)
            edge = abs(d) - 0.019
            if edge < aa:
                alpha = max(0.0, min(1.0, (aa - edge) / (2 * aa)))
                gt = max(0.0, min(1.0, (sy - 0.16) / 0.65))
                col = blend(
                    col,
                    int(254 * (1 - gt) + 217 * gt),
                    int(240 * (1 - gt) + 145 * gt),
                    int(165 * (1 - gt) + 18 * gt),
                    alpha,
                )

            # Subtle inner hairline arch
            edge_inner = abs(d + 0.052) - 0.0045
            if edge_inner < aa and sy > 0.22 and sy < 0.77:
                alpha = max(0.0, min(1.0, (aa - edge_inner) / (2 * aa))) * 0.35
                col = blend(col, 253, 230, 138, alpha)

            # Crescent moon
            c_outer = math.hypot(sx - 0.50, sy - 0.350) - 0.048
            c_inner = math.hypot(sx - 0.519, sy - 0.339) - 0.039
            if c_outer < aa and c_inner > -aa:
                a_out = max(0.0, min(1.0, (aa - c_outer) / (2 * aa)))
                a_in = max(0.0, min(1.0, (c_inner + aa) / (2 * aa)))
                col = blend(col, 252, 211, 77, a_out * a_in)

            # Smooth drop shadow + crisp DZ monogram
            d_shadow = dz_sdf(sx, sy - 0.009)
            if d_shadow < aa:
                a_sh = max(0.0, min(1.0, (aa - d_shadow) / (2 * aa))) * 0.32
                col = blend(col, 3, 25, 24, a_sh)

            d_txt = dz_sdf(sx, sy)
            if d_txt < aa:
                a_txt = max(0.0, min(1.0, (aa - d_txt) / (2 * aa)))
                col = blend(col, 254, 246, 214, a_txt)

            if not maskable:
                rs = rounded_rect_sdf(nx, ny, 1.0, 1.0, 0.22)
                if rs > -aa:
                    a = max(0.0, min(1.0, (aa - rs) / (2 * aa)))
                    col = (col[0], col[1], col[2], int(255 * a))

            idx = (y * size + x) * 4
            buf[idx : idx + 4] = bytes(col)

    return bytes(buf)


def main() -> None:
    out_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "public", "icons")
    os.makedirs(out_dir, exist_ok=True)
    specs = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, True),
    ]
    for filename, size, maskable in specs:
        pixels = render_icon(size, maskable=maskable)
        target = os.path.join(out_dir, filename)
        write_png(target, size, size, pixels)
        print(f"Generated {target} ({size}x{size}, maskable={maskable})")


if __name__ == "__main__":
    main()
