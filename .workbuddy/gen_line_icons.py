# -*- coding: utf-8 -*-
"""
标签线性图标生成器（纯标准库，无第三方依赖）

与 gen_tabbar_icons.py 的区别：
  tabBar 只有 3 个图标，用 SDF 图元硬写即可；
  标签图标有 30+ 个且形状复杂（剪刀/牙齿/跑步等），
  因此这里实现一个**迷你 SVG 路径描边器**：
    SVG path 字符串 → 曲线采样成折线 → 逐段距离场取最小 → 描边
  好处：图标用标准 SVG path 语法书写，可读、可改、可直接迁移到任何设计工具。

设计规范（不要随意改，改了所有图标会失衡）：
  网格 24x24 · 描边 1.8 · 圆头圆角 · 单色（由调用方指定）
输出：96x96 透明底 PNG（= 4 倍图，rpx 显示时足够锐利）
"""
import math
import os
import re
import struct
import zlib

GRID = 24.0        # 图标逻辑网格
OUT = 96           # 输出像素（96/24 = 4x）
STROKE = 1.5       # 逻辑描边宽度。1.8 在 20px 实际显示下过粗（线宽占图形高度
                   # 22%，抗锯齿软边一糊就成黑块），收到 1.5 后间隙才保得住。
CURVE_STEPS = 16   # 每段曲线的采样数


# ---------------- PNG 编码 ----------------
def write_png(path, rgba, size=OUT):
    raw = bytearray()
    stride = size * 4
    for y in range(size):
        raw.append(0)
        raw += rgba[y * stride:(y + 1) * stride]
    comp = zlib.compress(bytes(raw), 9)

    def chunk(tag, data):
        out = struct.pack('>I', len(data)) + tag + data
        return out + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', comp)
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


# ---------------- SVG path 解析 ----------------
TOKEN = re.compile(r'([MmLlHhVvCcSsQqTtAaZz])|(-?\d*\.?\d+(?:e[-+]?\d+)?)')


def _bezier3(p0, p1, p2, p3, n):
    pts = []
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        x = u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0]
        y = u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1]
        pts.append((x, y))
    return pts


def _bezier2(p0, p1, p2, n):
    pts = []
    for i in range(1, n + 1):
        t = i / n
        u = 1 - t
        pts.append((u*u*p0[0] + 2*u*t*p1[0] + t*t*p2[0],
                    u*u*p0[1] + 2*u*t*p1[1] + t*t*p2[1]))
    return pts


def _arc(p0, rx, ry, rot, large, sweep, p1, n):
    """SVG 椭圆弧 → 折线点列

    ⚠️ 关键特例：起点终点几乎重合时（如 `M 12 3.5 a 8.5 8.5 0 1 1 0.01 0`
    这类「相对弧画整圆」的写法），常规的角度换算会退化、算出错误的圆心。
    SVG 规范此时应忽略 large-arc/sweep 直接画整圆，这里显式处理。"""
    if rx == 0 or ry == 0:
        return [p1]

    rot_r = math.radians(rot)
    co_, si_ = math.cos(rot_r), math.sin(rot_r)

    # 容差 0.05：相对弧画整圆时常用 `0.01` 的微小偏移来规避「同点」歧义，
    # 若按严格相等判断会走常规路径、角度换算退化、圆心算错。
    if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.05:
        # 整圆：圆心在起点正上/正下方（按 sweep 方向），起点相对圆心 ±90°
        cx = p0[0]
        cy = p0[1] - ry if sweep else p0[1] + ry
        th1 = math.pi / 2 if sweep else -math.pi / 2
        dth = 2 * math.pi if sweep else -2 * math.pi
    else:
        dx2, dy2 = (p0[0] - p1[0]) / 2.0, (p0[1] - p1[1]) / 2.0
        x1p = co_ * dx2 + si_ * dy2
        y1p = -si_ * dx2 + co_ * dy2
        lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
        if lam > 1:
            s = math.sqrt(lam)
            rx, ry = rx * s, ry * s
        num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
        den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
        co = math.sqrt(max(0.0, num / den)) if den > 0 else 0.0
        if large == sweep:
            co = -co
        cxp = co * rx * y1p / ry
        cyp = -co * ry * x1p / rx
        cx = co_ * cxp - si_ * cyp + (p0[0] + p1[0]) / 2.0
        cy = si_ * cxp + co_ * cyp + (p0[1] + p1[1]) / 2.0

        def ang(ux, uy, vx, vy):
            dot = ux * vx + uy * vy
            n1 = math.hypot(ux, uy) * math.hypot(vx, vy)
            a = math.acos(max(-1.0, min(1.0, dot / n1)))
            return -a if ux * vy - uy * vx < 0 else a

        th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
        dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
        if not sweep and dth > 0:
            dth -= 2 * math.pi
        elif sweep and dth < 0:
            dth += 2 * math.pi

    segs = max(2, int(abs(dth) / (math.pi / 2)))
    pts = []
    for i in range(segs):
        t0 = th1 + dth * i / segs
        t1 = th1 + dth * (i + 1) / segs
        span = t1 - t0
        k = 4.0 / 3.0 * math.tan(span / 4.0)

        def pt_on(th):
            x, y = math.cos(th) * rx, math.sin(th) * ry
            return (cx + co_ * x - si_ * y, cy + si_ * x + co_ * y)

        def dv_on(th):
            x, y = -math.sin(th) * rx, math.cos(th) * ry
            return (co_ * x - si_ * y, si_ * x + co_ * y)

        a0 = pt_on(t0)
        d0 = dv_on(t0)
        b0 = (a0[0] + k * d0[0], a0[1] + k * d0[1])
        a1 = pt_on(t1)
        d1 = dv_on(t1)
        c1 = (a1[0] - k * d1[0], a1[1] - k * d1[1])
        pts.extend(_bezier3(a0, b0, c1, a1, max(4, n // segs)))
    return pts


def parse_path(d):
    """把 SVG path 字符串解析成若干条折线子路径。返回 [[(x,y),...], ...]

    ⚠️ 必须区分绝对/相对：SVG 的 a/c/q 等命令坐标是相对的，
    早期版本漏了这层换算，导致所有含圆弧的图标形状错乱。"""
    toks = TOKEN.findall(d)
    i = 0
    subs = []
    cur = []
    start = None
    pt = (0.0, 0.0)
    cmd = None
    while i < len(toks):
        if toks[i][0]:
            cmd = toks[i][0]
            i += 1
            if cmd in 'Zz':
                if cur:
                    cur.append(start)
                    subs.append(cur)
                    cur = []
                pt = start
                continue
        nums = []
        need = {'M': 2, 'L': 2, 'H': 1, 'V': 1, 'C': 6, 'S': 4, 'Q': 4, 'T': 2, 'A': 7}.get(cmd.upper())
        while need and len(nums) < need:
            if i < len(toks) and toks[i][1]:
                nums.append(float(toks[i][1]))
                i += 1
            else:
                i += 1
        if not nums:
            break
        rel = cmd.islower()
        u = cmd.upper()
        ox, oy = (pt[0], pt[1]) if rel else (0.0, 0.0)

        if u == 'M':
            pt = (nums[0] + ox, nums[1] + oy)
            start = pt
            if cur:
                subs.append(cur)
            cur = [pt]
            cmd = 'l' if rel else 'L'
        elif u == 'L':
            pt = (nums[0] + ox, nums[1] + oy)
            cur.append(pt)
        elif u == 'H':
            pt = (nums[0] + ox, pt[1])
            cur.append(pt)
        elif u == 'V':
            pt = (pt[0], nums[0] + oy)
            cur.append(pt)
        elif u == 'C':
            p1 = (nums[0] + ox, nums[1] + oy)
            p2 = (nums[2] + ox, nums[3] + oy)
            p3 = (nums[4] + ox, nums[5] + oy)
            cur.extend(_bezier3(pt, p1, p2, p3, CURVE_STEPS))
            pt = p3
        elif u == 'Q':
            p1 = (nums[0] + ox, nums[1] + oy)
            p2 = (nums[2] + ox, nums[3] + oy)
            cur.extend(_bezier2(pt, p1, p2, CURVE_STEPS))
            pt = p2
        elif u == 'A':
            p1 = (nums[5] + ox, nums[6] + oy)
            cur.extend(_arc(pt, nums[0], nums[1], nums[2], int(nums[3]), int(nums[4]), p1, CURVE_STEPS))
            pt = p1
    if cur:
        subs.append(cur)
    return subs


# ---------------- 描边 ----------------
def _sd_seg(px, py, ax, ay, bx, by):
    pax, pay = px - ax, py - ay
    bax, bay = bx - ax, by - ay
    den = bax * bax + bay * bay
    h = 0.0 if den == 0 else max(0.0, min(1.0, (pax * bax + pay * bay) / den))
    return math.hypot(pax - bax * h, pay - bay * h)


def render(path_d, rgb, scale=OUT / GRID, stroke_w=STROKE):
    """把 path 渲染成 RGBA 像素缓冲（带 1px 软边抗锯齿）"""
    subs = parse_path(path_d)
    w_px = stroke_w * scale
    half = w_px / 2.0
    buf = bytearray(OUT * OUT * 4)
    for j in range(OUT):
        py = (j + 0.5) / scale
        for i in range(OUT):
            px = (i + 0.5) / scale
            d = 1e9
            for sp in subs:
                closed = len(sp) > 2 and abs(sp[0][0] - sp[-1][0]) < 1e-6 and abs(sp[0][1] - sp[-1][1]) < 1e-6
                for k in range(len(sp) - 1):
                    t = _sd_seg(px, py, sp[k][0], sp[k][1], sp[k + 1][0], sp[k + 1][1])
                    if t < d:
                        d = t
                if not closed and w_px > 0:
                    # 圆头端点
                    for e in (sp[0], sp[-1]):
                        t = math.hypot(px - e[0], py - e[1])
                        if t < d:
                            d = t
            a = max(0.0, min(1.0, half - d + 0.5))
            if a > 0:
                o = (j * OUT + i) * 4
                buf[o] = rgb[0]
                buf[o + 1] = rgb[1]
                buf[o + 2] = rgb[2]
                buf[o + 3] = int(a * 255)
    return buf
