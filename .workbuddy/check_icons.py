# -*- coding: utf-8 -*-
"""批量 ASCII 检查全部图标：一眼扫出画错的"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import parse_path, _sd_seg, GRID, STROKE
from icons_data import ICON_PATHS, ICON_ORDER


def ascii_lines(d, cols=26, stroke_w=STROKE):
    scale = cols / GRID
    rows = int(round(cols / 2.0))
    prow = rows * 2
    half = stroke_w * scale / 2.0
    subs = parse_path(d)
    px_lines = []
    for j in range(prow):
        py = (j + 0.5) / scale
        line = ''
        for i in range(cols):
            px = (i + 0.5) / scale
            best = 1e9
            for sp in subs:
                closed = (len(sp) > 2 and abs(sp[0][0] - sp[-1][0]) < 1e-6
                          and abs(sp[0][1] - sp[-1][1]) < 1e-6)
                for k in range(len(sp) - 1):
                    t = _sd_seg(px, py, sp[k][0], sp[k][1], sp[k + 1][0], sp[k + 1][1])
                    if t < best:
                        best = t
                if not closed:
                    for e in (sp[0], sp[-1]):
                        t = math.hypot(px - e[0], py - e[1])
                        if t < best:
                            best = t
            a = max(0.0, min(1.0, half - best + 0.5))
            line += '#' if a > 0.5 else ('.' if a > 0.12 else ' ')
        px_lines.append(line)
    return [''.join(a if a != ' ' else b for a, b in zip(px_lines[k], px_lines[k + 1]))
            for k in range(0, len(px_lines) - 1, 2)]


if __name__ == '__main__':
    names = [n for n in ICON_ORDER if n in ICON_PATHS]
    grid = {}
    for n in names:
        grid[n] = ascii_lines(ICON_PATHS[n])
    # 横向拼接：每行放 4 个
    COLS = 4
    for k in range(0, len(names), COLS):
        batch = names[k:k + COLS]
        head = '  '.join(('%-26s' % n) for n in batch)
        print(head)
        for r in range(len(grid[batch[0]])):
            print('  '.join(grid[n][r] for n in batch))
        print()
