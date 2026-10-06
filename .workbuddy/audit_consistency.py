# -*- coding: utf-8 -*-
"""三页样式一致性巡检（2026-10-06 建）

自动比对三个页面 wxss 里**同名类**的属性定义，找出不一致项。

为什么需要它：单看任何一页都觉得没问题，跨页对比才暴露问题。
例如拖拽手柄曾在三页有三种 width（36/44/44），这类差异人工很难发现。

用法：python .workbuddy/audit_consistency.py
输出中「⚠️ 定义不一致」需人工判定：
  - 属**风格**差异（尺寸/字号/圆角/颜色）→ 应该统一
  - 属**布局适配**（margin-top/align-items 等，为对齐特定结构）→ 保留
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 三页都应遵循的公共规范（在此声明的类，不参与差异比对，只校验关键属性）
ALIGN_PROPS = ('width', 'height', 'font-size', 'font-weight', 'line-height',
               'border-radius', 'color', 'background', 'background-color')

FILES = {
    'calendar': 'pages/calendar/calendar.wxss',
    'tags': 'pages/tags/tags.wxss',
    'stats': 'pages/stats/stats.wxss',
    'app': 'app.wxss',
    'chip': 'components/tag-chip/tag-chip.wxss',
}


def collect(path):
    full = os.path.join(ROOT, path)
    if not os.path.exists(full):
        return {}
    s = open(full, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r'(^|\n)\.([a-zA-Z][\w-]*)\s*\{([^}]*)\}', s):
        # ⚠️ 必须先剥离注释再解析属性：本项目大量使用行尾注释（如
        # `margin-right: var(--s1);  /* 与另两页对齐 */`），
        # 不剥离的话 `k, v = p.split(':', 1)` 会把注释一起算进 key，
        # 导致该属性被当成"不存在"，巡检结果失真（曾因此误报 tags=None）。
        body = re.sub(r'/\*.*?\*/', '', m.group(3), flags=re.S)
        props = {}
        for p in body.split(';'):
            if ':' in p:
                k, v = p.split(':', 1)
                k = k.strip()
                if k:                      # 跳过空 key（连续 ;; 或纯标点）
                    props[k] = ' '.join(v.split())
        if props:
            out.setdefault(m.group(2), {}).update(props)
    return out


def main():
    files = {k: collect(v) for k, v in FILES.items()}
    pages = {k: files[k] for k in ('calendar', 'tags', 'stats')}
    common = set(pages['calendar']) & set(pages['tags']) & set(pages['stats'])

    print('三页共有类：%s' % (', '.join(sorted(common)) or '（无）'))
    if not common:
        return 0

    problems = 0
    for c in sorted(common):
        # 只比对「风格类」属性；margin/padding/align 等属布局适配，不报警
        sigs = {}
        for page in pages:
            sub = {k: v for k, v in pages[page][c].items() if k in ALIGN_PROPS}
            if sub:
                sigs[page] = sub
        if len(sigs) < 2:
            continue
        keys = set()
        for v in sigs.values():
            keys |= set(v)
        diff = []
        for k in sorted(keys):
            vals = {p: v.get(k) for p, v in sigs.items()}
            if len(set(vals.values())) > 1:
                diff.append('%s: %s' % (k, ' / '.join('%s=%s' % (p, vals[p]) for p in vals)))
        if diff:
            problems += 1
            print('\n⚠️  .%s 风格属性不一致：' % c)
            for d in diff:
                print('    %s' % d)

    print('\n%s' % ('发现 %d 处需人工判定' % problems if problems else '✅ 三页同名类的风格属性全部一致'))
    return 0


if __name__ == '__main__':
    sys.exit(main())