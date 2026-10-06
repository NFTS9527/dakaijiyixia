# -*- coding: utf-8 -*-
"""在「实际显示尺寸」下检测图标密度 —— 这是本次踩坑的核心工具

教训：在 96px 下看没问题，不代表在 16~20px 的实际显示尺寸下没问题。
元素间距如果只有 3 个逻辑单位（= 12px@96），缩到 16px 后只剩 2 像素，
抗锯齿一糊就连成一片 —— 用户看到的就是「黑乎乎一块」。

判断标准（在 20px 渲染下测量）：
  - 不透明占比：8% ~ 26% 为健康；> 30% 说明元素过密、间隙不足
  - 最大实心连通块占比：> 22% 说明已糊成一块
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import parse_path, _sd_seg, GRID
from icons_data import ICON_PATHS, ICON_ORDER


def render_at(path_d, size, stroke_w):
    """按任意输出尺寸渲染，返回 alpha 网格（0~255）"""
    scale = size / GRID
    half = stroke_w * scale / 2.0
    subs = parse_path(path_d)
    a_grid = [[0] * size for _ in range(size)]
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
            a_grid[j][i] = int(max(0.0, min(1.0, half - d + 0.5)) * 255)
    return a_grid


def measure(path_d, size=20, stroke_w=1.6):
    g = render_at(path_d, size, stroke_w)
    total = size * size
    opaque = sum(1 for row in g for v in row if v > 128)
    # 最大实心连通块（只统计「不透明」像素，4 邻域）
    seen = [[False] * size for _ in range(size)]
    biggest = 0
    for j in range(size):
        for i in range(size):
            if g[j][i] > 128 and not seen[j][i]:
                stack = [(i, j)]
                seen[j][i] = True
                cnt = 0
                while stack:
                    x, y = stack.pop()
                    cnt += 1
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < size and 0 <= ny < size and not seen[ny][nx] and g[ny][nx] > 128:
                            seen[ny][nx] = True
                            stack.append((nx, ny))
                if cnt > biggest:
                    biggest = cnt
    return opaque / float(total), biggest / float(total)


if __name__ == '__main__':
    size = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    stroke = float(sys.argv[2]) if len(sys.argv) > 2 else 1.6
    rows = []
    for n in ICON_ORDER:
        if n not in ICON_PATHS:
            continue
        ink, blob = measure(ICON_PATHS[n], size, stroke)
        flag = ''
        if blob > 0.22 or ink > 0.30:
            flag = '  <<< 过密'
        elif blob > 0.16:
            flag = '  <- 偏密'
        rows.append((blob, ink, n, flag))
    rows.sort(reverse=True)
    print('在 %dpx 显示尺寸下测量（描边 %.1f）：' % (size, stroke))
    print('%-13s %8s %8s' % ('图标', '不透明%%', '最大块%%'))
    for blob, ink, n, flag in rows:
        print('%-13s %7.1f%% %7.1f%%%s' % (n, ink * 100, blob * 100, flag))
