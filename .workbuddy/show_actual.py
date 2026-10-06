# -*- coding: utf-8 -*-
"""把图标渲染到「实际显示像素」再放大显示 —— 模拟真机所见

20px 逻辑像素在 3x 屏上只有 60 物理像素，96px 的图缩到这个尺寸后，
细线之间 1~2 像素的间隙会被抗锯齿抹平。本工具放大 4 倍输出，
让「糊」这件事在终端里直接可见，而不是靠想象。
"""
import os
import sys
import math

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import parse_path, _sd_seg, GRID
from icons_data import ICON_PATHS, ICON_ORDER

BG_VIS = ' '   # 透明
CH = {0: ' ', 1: '.', 2: '+', 3: '#'}


def render_alpha(path_d, size, stroke_w):
    scale = size / GRID
    half = stroke_w * scale / 2.0
    subs = parse_path(path_d)
    grid = [[0.0] * size for _ in range(size)]
    for j in range(size):
        py = (j + 0.5) / scale
        for i in range(size):
            px = (i + 0.5) / scale
            d = 1e9
            for sp in subs:
                closed = (len(sp) > 2 and abs(sp[0][0] - sp[-1][0]) < 1e-6
                          and abs(sp[0][1] - sp[-1][1]) < 1e-6)
                for k in range(len(sp) - 1):
                    t = _sd_seg(px, py, sp[k][0], sp[k][1], sp[k + 1][0], sp[k + 1][1])
                    if t < d:
                        d = t
                if not closed:
                    for e in (sp[0], sp[-1]):
                        t = math.hypot(px - e[0], py - e[1])
                        if t < d:
                            d = t
            grid[j][i] = max(0.0, min(1.0, half - d + 0.5))
    return grid


def show(name, size=20, zoom=4, stroke_w=1.6):
    g = render_alpha(ICON_PATHS[name], size, stroke_w)
    print('%-12s 实际 %dpx（放大 %dx 显示）' % (name, size, zoom))
    # 每 2 行合并成 1 行字符（终端字符高约为宽 2 倍）
    for j in range(0, size, 2):
        line = ''
        for i in range(size):
            a = max(g[j][i], g[j + 1][i] if j + 1 < size else 0)
            c = CH[min(3, int(a * 3.99))]
            line += c * zoom
        print('  ' + line)
    print()


if __name__ == '__main__':
    names = sys.argv[1:] or ['dumbbell', 'shower', 'book']
    size = 20
    stroke = 1.6
    args = [a for a in names if not a.startswith('--')]
    for a in names:
        if a.startswith('--size='):
            size = int(a.split('=')[1])
        elif a.startswith('--stroke='):
            stroke = float(a.split('=')[1])
    for n in args:
        show(n, size, 4, stroke)
