# -*- coding: utf-8 -*-
"""解码自己生成的 PNG，检查 alpha 分布 —— 定位「黑块」是图的问题还是显示尺寸问题"""
import os
import sys
import zlib
import struct

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_png(path):
    with open(path, 'rb') as f:
        data = f.read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not png'
    pos = 8
    w = h = bd = ct = None
    idat = b''
    while pos < len(data):
        ln = struct.unpack('>I', data[pos:pos + 4])[0]
        tag = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + ln]
        if tag == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', body[:10])
        elif tag == b'IDAT':
            idat += body
        pos += 12 + ln
    raw = zlib.decompress(idat)
    return w, h, bd, ct, raw


def ascii_alpha(path, cols=32):
    w, h, bd, ct, raw = read_png(path)
    bpp = 4 if ct == 6 else 3
    stride = w * bpp
    # 反 filter（本项目写出时只用 filter 0，但稳妥起见支持 1/2/3/4）
    out = bytearray()
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        ft = raw[p]
        p += 1
        line = bytearray(raw[p:p + stride])
        p += stride
        if ft == 1:
            for i in range(bpp, stride):
                line[i] = (line[i] + line[i - bpp]) & 0xFF
        elif ft == 2:
            for i in range(stride):
                line[i] = (line[i] + prev[i]) & 0xFF
        elif ft == 3:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 0xFF
        elif ft == 4:
            for i in range(stride):
                a = line[i - bpp] if i >= bpp else 0
                b = prev[i]
                c = prev[i - bpp] if i >= bpp else 0
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xFF
        out += line
        prev = line

    # 统计
    opaque = semi = clear = 0
    for i in range(0, len(out), bpp):
        a = out[i + 3]
        if a > 200:
            opaque += 1
        elif a > 10:
            semi += 1
        else:
            clear += 1
    total = w * h
    print('%s  %dx%d bd=%d ct=%d' % (os.path.basename(path), w, h, bd, ct))
    print('  像素: 不透明 %d (%.1f%%) | 半透明 %d (%.1f%%) | 全透明 %d (%.1f%%)'
          % (opaque, 100.0 * opaque / total, semi, 100.0 * semi / total,
             clear, 100.0 * clear / total))

    rows = int(round(cols / 2.0))
    prow = rows * 2
    lines = []
    for j in range(prow):
        yy = j * h // prow
        line = ''
        for i in range(cols):
            xx = i * w // cols
            a = out[(yy * w + xx) * bpp + 3]
            line += '#' if a > 200 else ('+' if a > 90 else ('.' if a > 15 else ' '))
        lines.append(line)
    for k in range(0, len(lines) - 1, 2):
        print('  ' + ''.join(x if x != ' ' else y for x, y in zip(lines[k], lines[k + 1])))


if __name__ == '__main__':
    names = sys.argv[1:] or ['dumbbell', 'shower', 'scissors']
    for n in names:
        ascii_alpha(os.path.join(ROOT, 'images', 'icons', n + '.png'))
        print()
