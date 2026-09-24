# -*- coding: utf-8 -*-
"""
生成微信小程序 tabBar 图标（纯标准库，无第三方依赖）

为什么不用 AI 生图：tabBar 图标只有 81x81，AI 生成的图风格难统一、
背景要抠、还要花积分；这里用 SDF（有向距离场）+ 4x 超采样直接绘制，
三个图标线宽/圆角/边距完全一致，边缘抗锯齿，改参数即可重出。

输出：6 个 PNG（3 个图标 × 未选中/选中两色），透明背景。
"""
import math
import os
import struct
import zlib

SIZE = 81          # 微信 tabBar 图标建议 81x81
SS = 4             # 超采样倍数（抗锯齿）
S = SIZE * SS

COLOR_NORMAL = (154, 160, 166)   # #9aa0a6 未选中
COLOR_ACTIVE = (7, 193, 96)      # #07c160 选中（与项目主色一致）


# ---------- PNG 编码（标准库实现） ----------
def write_png(path, width, height, rgba):
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # filter type 0
        raw += rgba[y * stride:(y + 1) * stride]
    comp = zlib.compress(bytes(raw), 9)

    def chunk(tag, data):
        out = struct.pack('>I', len(data)) + tag + data
        return out + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', comp)
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


# ---------- SDF 图元 ----------
def sd_round_rect(px, py, x0, y0, x1, y1, r):
    """圆角矩形的有向距离（内部为负）"""
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    bx, by = (x1 - x0) / 2.0, (y1 - y0) / 2.0
    qx = abs(px - cx) - bx + r
    qy = abs(py - cy) - by + r
    return min(max(qx, qy), 0.0) + math.hypot(max(qx, 0.0), max(qy, 0.0)) - r


def sd_segment(px, py, ax, ay, bx, by):
    """线段的距离（用于画圆头线条）"""
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    den = bax * bax + bay * bay
    h = 0.0 if den == 0 else max(0.0, min(1.0, (pax * bax + pay * bay) / den))
    return math.hypot(pax - bax * h, pay - bay * h)


def sd_circle(px, py, cx, cy, r):
    return math.hypot(px - cx, py - cy) - r


def stroke(d, width):
    """把 SDF 距离转成描边透明度（带 1px 软边，抗锯齿）"""
    return max(0.0, min(1.0, (width / 2.0 - d) + 0.5))


def fill(d):
    """把 SDF 距离转成填充透明度"""
    return max(0.0, min(1.0, 0.5 - d))


# 几何单位换算：下面所有坐标按 81x81 逻辑坐标书写，内部乘 SS
def _u(v):
    return v * SS


# ---------- 三个图标的形状定义 ----------
def shape_calendar(px, py):
    """打卡：日历外框 + 两个挂耳 + 中间对勾"""
    x0, y0, x1, y1 = _u(13), _u(19), _u(68), _u(70)
    d = sd_round_rect(px, py, x0, y0, x1, y1, _u(8))
    a = stroke(abs(d), _u(6))          # 只描边：|d| 取到边框的距离

    # 顶部两个挂耳
    for cx in (24, 57):
        a = max(a, stroke(sd_segment(px, py, _u(cx), _u(11), _u(cx), _u(23)), _u(6)))

    # 框内横线
    a = max(a, stroke(sd_segment(px, py, _u(17), _u(33), _u(64), _u(33)), _u(5)))

    # 对勾：两段线段
    k1 = sd_segment(px, py, _u(29), _u(49), _u(38), _u(58))
    k2 = sd_segment(px, py, _u(38), _u(58), _u(55), _u(41))
    a = max(a, stroke(min(k1, k2), _u(6.5)))
    return a


def sd_polygon(px, py, pts):
    """任意多边形的精确有向距离（射线法判内侧）。

    用单一多边形描述「吊牌」，而不是矩形 ∪ 三角形：union 后的 SDF 在取
    abs() 描边时会在两个形状重叠处留下一条虚假的内部隔膜线。
    """
    n = len(pts)
    d = float('inf')
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        d = min(d, sd_segment(px, py, ax, ay, bx, by))

    inside = False
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > py) != (yj > py):
            xint = (xj - xi) * (py - yi) / float(yj - yi) + xi
            if px < xint:
                inside = not inside
        j = i
    return -d if inside else d


def shape_tags(px, py):
    """标签：吊牌轮廓（矩形 + 右侧尖角，单一多边形）挖掉一个小圆孔"""
    pts = [(_u(17), _u(25)), (_u(51), _u(25)), (_u(68), _u(41)), (_u(51), _u(57)), (_u(17), _u(57))]
    d = sd_polygon(px, py, pts) - _u(5)   # 减 r 得到圆角效果
    a = stroke(abs(d), _u(6))
    # 吊牌绳孔：描边风格内部是透明的，抠洞看不出来，所以画成一个小圆圈
    a = max(a, stroke(abs(sd_circle(px, py, _u(31), _u(41), _u(4.5))), _u(3)))
    return a


def sd_triangle(px, py, ax, ay, bx, by, cx, cy):
    """三角形内部的近似距离（用于 union 拼接）。

    凸多边形内部 = 所有边的有符号距离都 <= 0，所以取 max（取 min 会把
    远离三角形的点也判成内部，导致整块被填掉、描边消失）。
    """
    return max(
        sd_segment_side(px, py, ax, ay, bx, by),
        sd_segment_side(px, py, bx, by, cx, cy),
        sd_segment_side(px, py, cx, cy, ax, ay),
    )


def sd_segment_side(px, py, ax, ay, bx, by):
    """有向距离：点在边的左侧为负（假定顶点按逆时针给出）"""
    ex, ey = bx - ax, by - ay
    return ((px - ax) * ey - (py - ay) * ex) / (math.hypot(ex, ey) or 1.0)


def shape_stats(px, py):
    """统计：三根实心柱 + 底部基线"""
    a = 0.0
    for x0, y0, x1 in ((15, 45, 27), (33, 31, 45), (51, 18, 63)):
        d = sd_round_rect(px, py, _u(x0), _u(y0), _u(x1), _u(66), _u(3))
        a = max(a, fill(d))
    a = max(a, stroke(sd_segment(px, py, _u(12), _u(66), _u(66), _u(66)), _u(5)))
    return a


# ---------- 渲染主流程 ----------
def render(shape_fn):
    """超采样渲染，返回 SIZE*SIZE 的 alpha 列表（0~255）"""
    buf = [0.0] * (SIZE * SIZE)
    for sy in range(S):
        py = sy + 0.5
        row_base = (sy // SS) * SIZE
        for sx in range(S):
            px = sx + 0.5
            a = shape_fn(px, py)
            if a <= 0:
                continue
            buf[row_base + (sx // SS)] += a
    # 下采样：一个逻辑像素由 SS*SS 个子样本平均而来
    n = float(SS * SS)
    return [max(0, min(255, int(round(v / n * 255)))) for v in buf]


def save(alpha, color, path):
    r, g, b = color
    data = bytearray()
    for v in alpha:
        if v == 0:
            data += b'\x00\x00\x00\x00'      # 全透明
        else:
            data += bytes((r, g, b, v))      # 颜色 + alpha
    write_png(path, SIZE, SIZE, data)


def preview(alpha, name):
    """在终端用字符画预览，方便不打开图片也能确认形状"""
    print('\n--- %s ---' % name)
    chars = ' .:-=+*#%@'
    for y in range(0, SIZE, 2):          # 纵向隔行取样，抵消字符高宽比
        row = ''
        for x in range(SIZE):
            v = alpha[y * SIZE + x]
            row += chars[min(len(chars) - 1, v * len(chars) // 256)]
        print(row)


def main():
    out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           '..', 'images')
    os.makedirs(out_dir, exist_ok=True)

    icons = {
        'calendar': shape_calendar,
        'tags': shape_tags,
        'stats': shape_stats,
    }
    for name, fn in icons.items():
        alpha = render(fn)
        preview(alpha, 'tab-%s' % name)
        p1 = os.path.join(out_dir, 'tab-%s.png' % name)
        p2 = os.path.join(out_dir, 'tab-%s-active.png' % name)
        save(alpha, COLOR_NORMAL, p1)
        save(alpha, COLOR_ACTIVE, p2)
        print('%-14s %5d bytes  ->  %s' % ('tab-%s' % name, os.path.getsize(p1), p1))
        print('%-14s %5d bytes  ->  %s' % ('tab-%s-active' % name, os.path.getsize(p2), p2))
    print('\n输出目录:', out_dir)


if __name__ == '__main__':
    main()
