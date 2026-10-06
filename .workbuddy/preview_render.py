# -*- coding: utf-8 -*-
"""输出预览 PNG：① 深色图标网格  ② 模拟胶囊内实际配色效果"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import render, write_png, OUT
from preview_line_icons import ICONS

HERE = os.path.dirname(os.path.abspath(__file__))
OUTDIR = os.path.join(os.path.dirname(HERE), 'images')


# ---------- 简易合成 ----------
def write_png_wh(path, rgba, w, h):
    """任意宽高的 PNG 写入。

    注意不要直接用 gen_line_icons.write_png —— 那个是正方形的（第三个参数
    是边长），传宽进去会把高当边长、读越界，产出错乱的图。"""
    import struct
    import zlib
    raw = bytearray()
    stride = w * 4
    for y in range(h):
        raw.append(0)
        raw += rgba[y * stride:(y + 1) * stride]
    comp = zlib.compress(bytes(raw), 9)

    def chunk(tag, data):
        out = struct.pack('>I', len(data)) + tag + data
        return out + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', comp)
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def downscale(icon, src, dst):
    """把 src x src 的图标缓冲最近邻缩放到 dst x dst"""
    out = bytearray(dst * dst * 4)
    for y in range(dst):
        for x in range(dst):
            s = ((y * src) // dst) * src + (x * src) // dst
            d = (y * dst + x) * 4
            out[d:d + 4] = icon[s * 4:s * 4 + 4]
    return out


def new_buf(w, h, rgb=(255, 255, 255)):
    b = bytearray(w * h * 4)
    for i in range(0, len(b), 4):
        b[i] = rgb[0]
        b[i + 1] = rgb[1]
        b[i + 2] = rgb[2]
        b[i + 3] = 255
    return b


def blend(dst, dw, src, sw, ox, oy):
    for y in range(sw):
        dy = oy + y
        if dy < 0 or dy >= dw:
            continue
        for x in range(sw):
            dx = ox + x
            if dx < 0 or dx >= dw:
                continue
            s = (y * sw + x) * 4
            a = src[s + 3] / 255.0
            if a <= 0:
                continue
            d = (dy * dw + dx) * 4
            for c in range(3):
                dst[d + c] = int(src[s + c] * a + dst[d + c] * (1 - a))


def round_rect(buf, w, x0, y0, x1, y1, r, rgb, alpha=255):
    for y in range(max(0, y0), min(w, y1)):
        for x in range(max(0, x0), min(w, x1)):
            # 圆角判定
            cx = min(max(x, x0 + r), x1 - r)
            cy = min(max(y, y0 + r), y1 - r)
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            a = 1.0 if d <= r - 0.5 else (0.0 if d >= r + 0.5 else r + 0.5 - d)
            if a <= 0:
                continue
            o = (y * w + x) * 4
            al = a * (alpha / 255.0)
            for c in range(3):
                buf[o + c] = int(rgb[c] * al + buf[o + c] * (1 - al))


def hex2rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def mix_white(rgb, r):
    return tuple(int(255 - (255 - c) * (1 - r)) for c in rgb)


def darken(rgb, r):
    return tuple(int(c * r) for c in rgb)


LABELS = ['健身', '洗澡', '理发', '剪指甲', '喝水', '咖啡', '吃饭', '抽烟',
          '吃药', '阅读', '时间', '出行']

# 配色：与项目现有 8 色标签色一致，循环取用
TAG_COLORS = ['#07c160', '#10aeff', '#ff976a', '#ee0a24',
              '#7232dd', '#ffc300', '#1aad19', '#0052d9']


def grid_preview():
    cols, cell = 4, 148
    rows = (len(ICONS) + cols - 1) // cols
    W, H = cols * cell, rows * cell
    buf = new_buf(W, H, (250, 250, 251))
    names = list(ICONS.keys())
    for i, name in enumerate(names):
        ic = render(ICONS[name], (26, 28, 32))
        cx = (i % cols) * cell + (cell - OUT) // 2
        cy = (i // cols) * cell + (cell - OUT) // 2
        blend(buf, W, ic, OUT, cx, cy)
    p = os.path.join(OUTDIR, '_preview_icons.png')
    write_png(p, buf, W)
    print('wrote', p, W, 'x', H)


def chip_preview():
    """模拟真实胶囊：图标跟着标签色走，展示"单色图标可染色"的价值"""
    cols, cw, ch = 3, 236, 96
    rows = (len(ICONS) + cols - 1) // cols
    W, H = cols * cw, rows * ch
    buf = new_buf(W, H, (244, 246, 249))
    names = list(ICONS.keys())
    for i, name in enumerate(names):
        base = hex2rgb(TAG_COLORS[i % len(TAG_COLORS)])
        face = mix_white(base, 0.84)
        ink = darken(base, 0.45)
        bx = (i % cols) * cw + 16
        by = (i // cols) * ch + 12
        round_rect(buf, W, bx, by, bx + 204, by + 72, 36, face)
        # 图标：2 倍尺寸缩小显示效果，40rpx ≈ 像素级的视觉重量
        ic = render(ICONS[name], ink, scale=2, stroke_w=1.9)
        small = bytearray(48 * 48 * 4)
        for y in range(48):
            for x in range(48):
                s = ((y * 2) * 96 + x * 2) * 4
                d = (y * 48 + x) * 4
                small[d:d + 4] = ic[s:s + 4]
        blend(buf, W, small, 48, bx + 22, by + 12)
        # 文字占位条（模拟中文名宽度）
        tw = min(96, 30 + len(LABELS[i % len(LABELS)]) * 15)
        round_rect(buf, W, bx + 80, by + 30, bx + 80 + tw, by + 42, 6, ink, 190)
    p = os.path.join(OUTDIR, '_preview_chips.png')
    write_png(p, buf, W)
    print('wrote', p, W, 'x', H)


if __name__ == '__main__':
    grid_preview()
    chip_preview()
