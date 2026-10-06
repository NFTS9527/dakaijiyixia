# -*- coding: utf-8 -*-
"""样张：先 ASCII 验证形状，再输出 PNG 预览"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import parse_path, _sd_seg, GRID, STROKE, OUT, render, write_png

ICONS = {
    'dumbbell':  'M 6.5 8 v 8 M 17.5 8 v 8 M 6.5 12 h 11 M 9.5 9.5 v 5 M 14.5 9.5 v 5',
    'shower':    'M 12 3 v 3 M 8 6 h 8 v 2 a 2 2 0 0 1 -2 2 h -4 a 2 2 0 0 1 -2 -2 z '
                 'M 9 13.5 l -0.8 2 M 12 13.5 l -0.8 2 M 15 13.5 l -0.8 2 '
                 'M 9 18 l -0.8 2 M 12 18 l -0.8 2 M 15 18 l -0.8 2',
    'scissors':  'M 6 6 a 2.5 2.5 0 1 0 0.01 0 M 6 18 a 2.5 2.5 0 1 0 0.01 0 '
                 'M 8.2 7.6 L 19 17 M 8.2 16.4 L 19 7',
    'nail':      'M 9 21 v -9.5 a 3 3 0 0 1 6 0 v 9.5 M 10.6 10.5 h 2.8',
    'droplet':   'M 12 3.5 c 3.2 4 5 6.6 5 9.3 a 5 5 0 0 1 -10 0 c 0 -2.7 1.8 -5.3 5 -9.3 z',
    'cup':       'M 4.5 8.5 h 12 v 5.5 a 5 5 0 0 1 -5 5 h -2 a 5 5 0 0 1 -5 -5 z '
                 'M 16.5 10.2 h 1.4 a 2.4 2.4 0 0 1 0 4.8 h -1.4 '
                 'M 8 5.6 c 0 -1 1 -1.2 1 -2.2 M 12 5.6 c 0 -1 1 -1.2 1 -2.2',
    'bowl':      'M 3.5 12 h 17 a 8.5 8.5 0 0 1 -17 0 z M 14 4 l 4.6 5',
    'cigarette': 'M 3 17.2 h 13 M 3 13.8 h 13 M 16 17.2 h 2.8 a 1.2 1.2 0 0 0 0 -2.4 h -2.8 '
                 'M 19 12.4 c 0 -1.2 1.5 -1.2 1.5 -2.4 M 17.2 11.6 c 0 -1 1.2 -1 1.2 -2',
    'pill':      'M 9.6 4.6 a 5.2 5.2 0 0 1 7.4 7.4 l -3.4 3.4 a 5.2 5.2 0 0 1 -7.4 -7.4 z '
                 'M 10.4 10.4 l 5 5',
    'book':      'M 4 5.6 a 2 2 0 0 1 2 -2 h 5.6 v 17.4 h -5.6 a 2 2 0 0 0 -2 2 z '
                 'M 20 5.6 a 2 2 0 0 0 -2 -2 h -5.4 v 17.4 h 5.4 a 2 2 0 0 1 2 2 z',
    'clock':     'M 12 3.5 a 8.5 8.5 0 0 1 0 17 a 8.5 8.5 0 0 1 0 -17 M 12 7.2 v 5 l 3.4 2',
    'car':       'M 3.5 16.8 v -3.2 l 2 -5.2 h 13 l 2 5.2 v 3.2 z M 3.5 13.4 h 17 '
                 'M 7 19.6 a 1.3 1.3 0 1 0 0.01 0 M 17 19.6 a 1.3 1.3 0 1 0 0.01 0',
}


def ascii_preview(d, cols=40, stroke_w=STROKE):
    """在低分辨率下算 alpha，用字符画出来，用于快速验证形状。

    终端字符高约为宽的 2 倍，所以「字符行数 = 列数/2」才是物理方正；
    但采样必须按像素行走（像素行数 = 字符行数 × 2），
    否则 y 方向下半程（y>12）会被整段跳过 —— 曾导致车/书/钟只显示上半截。"""
    scale = cols / GRID
    rows = int(round(cols / 2.0))     # 字符行数
    prow = rows * 2                    # 像素行数（每字符行占 2 个像素行）
    half = stroke_w * scale / 2.0
    subs = parse_path(d)
    lines = []
    for j in range(prow):
        py = (j + 0.5) / scale
        line = ''
        for i in range(cols):
            px = (i + 0.5) / scale
            best = 1e9
            for sp in subs:
                closed = len(sp) > 2 and abs(sp[0][0] - sp[-1][0]) < 1e-6 and abs(sp[0][1] - sp[-1][1]) < 1e-6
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
            line += '#' if a > 0.6 else ('+' if a > 0.25 else ('.' if a > 0.05 else ' '))
        lines.append(line[::1])
    # 每两个像素行合成一行字符（取较深的一行）
    out = []
    for k in range(0, len(lines) - 1, 2):
        out.append(''.join(a if a != ' ' else b for a, b in zip(lines[k], lines[k + 1])))
    return out


if __name__ == '__main__':
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for name, d in ICONS.items():
        if only and only != name:
            continue
        print('%-11s ---' % name)
        for ln in ascii_preview(d):
            print(ln)
        print()
