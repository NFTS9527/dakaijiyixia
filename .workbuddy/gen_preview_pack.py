# -*- coding: utf-8 -*-
"""生成图标总览预览图（给用户确认用，不属于小程序资源）"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import render, OUT
from icons_data import ICON_PATHS, ICON_ORDER
from preview_render import new_buf, blend, round_rect, hex2rgb, mix_white, darken, write_png_wh, downscale

INK = (35, 38, 43)
TAG = ['#07c160', '#10aeff', '#ff976a', '#ee0a24', '#7232dd', '#ffc300', '#1aad19', '#0052d9']
COLS = 6
CELL = 112
GAP = 16


def main():
    rows = (len(ICON_ORDER) + COLS - 1) // COLS
    W = COLS * CELL
    grid_h = rows * CELL
    chip_h = rows * CELL
    H = grid_h + GAP + chip_h + GAP
    buf = new_buf(W, H, (252, 252, 253))

    # 上半：深墨网格（看清形状）
    for i, n in enumerate(ICON_ORDER):
        ic = render(ICON_PATHS[n], INK)
        sm = downscale(ic, OUT, CELL)
        blend(buf, W, sm, CELL, (i % COLS) * CELL, (i // COLS) * CELL)

    # 下半：彩色胶囊内实际效果（看配色是否统一）
    y0 = grid_h + GAP
    for i, n in enumerate(ICON_ORDER):
        base = hex2rgb(TAG[i % len(TAG)])
        face = mix_white(base, 0.82)
        ink = darken(base, 0.45)
        cx = (i % COLS) * CELL
        cy = y0 + (i // COLS) * CELL
        round_rect(buf, W, cx + 10, cy + 24, cx + CELL - 10, cy + 88, 32, face)
        ic = render(ICON_PATHS[n], ink)
        sm = downscale(ic, OUT, 42)
        blend(buf, W, sm, 42, cx + 30, cy + 35)
        # 文字占位（无中文字体，用色条示意）
        round_rect(buf, W, cx + 74, cy + 51, cx + 74 + 26, cy + 61, 5, ink, 200)

    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icon_pack_preview.png')
    write_png_wh(p, buf, W, H)
    print('wrote', p, W, 'x', H, '%.1f KB' % (os.path.getsize(p) / 1024.0))


if __name__ == '__main__':
    main()
