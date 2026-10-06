# -*- coding: utf-8 -*-
"""预览图：① 放大看形状  ② 按真机物理像素 1:1 模拟胶囊（这次踩坑后新增的关键验证）

教训：只出 96px 大图会严重误判。必须按「真机实际渲染尺寸」出图 ——
胶囊高 72rpx、圆底 52rpx、图标 44rpx，在 3x 屏上分别是 108 / 78 / 66 物理像素。
缩到这个尺度后有多少细节能活下来，才是真实观感。
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import render, OUT, STROKE
from icons_data import ICON_PATHS, ICON_ORDER, ICON_LABELS
from preview_render import (new_buf, blend, round_rect, hex2rgb, mix_white,
                            darken, write_png_wh, downscale)

INK = (35, 38, 43)
TAG = ['#07c160', '#10aeff', '#ff976a', '#ee0a24', '#7232dd', '#ffc300', '#1aad19', '#0052d9']
HERE = os.path.dirname(os.path.abspath(__file__))

# 真机物理像素（3x 屏）：1rpx = 3/2 px
DPR = 1.5
CHIP_H = int(72 * DPR)      # 108
ICON_WRAP = int(52 * DPR)   # 78
ICON_PX = int(44 * DPR)     # 66


def render_scaled(name, size, rgb, stroke=STROKE):
    """按目标像素尺寸渲染（模拟 96px 缩放到该尺寸后的结果）"""
    ic = render(ICON_PATHS[name], rgb, stroke_w=stroke)
    return downscale(ic, OUT, size)


def main():
    cols = 3
    rows = (len(ICON_ORDER) + cols - 1) // cols
    pad = 10
    cw = ICON_PX + 30
    ch = CHIP_H + 14
    W = cols * cw
    Hpad = rows * ch + pad * 2
    buf = new_buf(W, Hpad + 40, (255, 255, 255))

    # 真机 1:1 的胶囊模拟
    for i, n in enumerate(ICON_ORDER):
        base = hex2rgb(TAG[i % len(TAG)])
        face = mix_white(base, 0.82)
        edge = mix_white(base, 0.55)
        ink = darken(base, 0.45)
        halo = mix_white(base, 0.70)
        cx = (i % cols) * cw + 8
        cy = (i // cols) * ch + 8
        # 胶囊
        round_rect(buf, W, cx, cy, cx + cw - 16, cy + CHIP_H, CHIP_H // 2, face)
        round_rect(buf, W, cx + 4, cy + 4, cx + cw - 20, cy + CHIP_H - 4, CHIP_H // 2 - 4, face)
        # 圆形底
        cyc = cy + (CHIP_H - ICON_WRAP) // 2
        round_rect(buf, W, cx + 10, cyc, cx + 10 + ICON_WRAP, cyc + ICON_WRAP,
                   ICON_WRAP // 2, halo)
        # 图标
        ic = render_scaled(n, ICON_PX, ink)
        blend(buf, W, ic, ICON_PX, cx + 10 + (ICON_WRAP - ICON_PX) // 2,
              cy + (CHIP_H - ICON_PX) // 2)
        # 文字占位条
        tw = 34 + (len(ICON_LABELS.get(n, '')) * 9)
        round_rect(buf, W, cx + 10 + ICON_WRAP + 10, cy + CHIP_H // 2 - 7,
                   cx + 10 + ICON_WRAP + 10 + tw, cy + CHIP_H // 2 + 7, 7, ink, 210)

    # 放大 3 倍看形状（同一套图标，独立一区）
    big_cell = 112
    bcols = 6
    brows = (len(ICON_ORDER) + bcols - 1) // bcols
    Bh = brows * big_cell
    W2 = bcols * big_cell
    buf2 = new_buf(W2, Bh, (252, 252, 253))
    for i, n in enumerate(ICON_ORDER):
        ic = render_scaled(n, big_cell - 16, INK)
        blend(buf2, W2, ic, big_cell - 16, (i % bcols) * big_cell + 8,
              (i // bcols) * big_cell + 8)

    p1 = os.path.join(HERE, 'icon_actual_size.png')
    write_png_wh(p1, buf, W, Hpad + 40)
    p2 = os.path.join(HERE, 'icon_zoom.png')
    write_png_wh(p2, buf2, W2, Bh)
    for p in (p1, p2):
        print('wrote', os.path.basename(p), '%.1f KB' % (os.path.getsize(p) / 1024.0))


if __name__ == '__main__':
    main()
