# -*- coding: utf-8 -*-
"""生成标签图标资源与映射表

产出：
  1. dakaijiyixia/images/icons/<name>.png   单色线性图标（96x96 透明底）
  2. dakaijiyixia/utils/icons.js            emoji→图标映射 + 取图函数（供小程序引用）

改图标后重跑本脚本即可，映射表自动同步，不会与资源脱节。
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_line_icons import render, write_png, OUT
from icons_data import ICON_PATHS, ICON_ORDER, ICON_LABELS, EMOJI_TO_ICON

# 统一深墨色：与正文同色系，保证任何标签色下都清晰、克制
INK = (35, 38, 43)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_DIR = os.path.join(ROOT, 'images', 'icons')
JS_PATH = os.path.join(ROOT, 'utils', 'icons.js')


def main():
    os.makedirs(IMG_DIR, exist_ok=True)
    total = 0
    for name in ICON_ORDER:
        path_d = ICON_PATHS.get(name)
        if not path_d:
            print('!! 缺失路径:', name)
            continue
        buf = render(path_d, INK)
        out = os.path.join(IMG_DIR, name + '.png')
        write_png(out, buf)
        size = os.path.getsize(out)
        total += size
        print('  %-11s %6d bytes' % (name, size))

    print('\n%d 个图标，合计 %.1f KB' % (len(ICON_ORDER), total / 1024.0))

    js = (
        '// 本文件由 .workbuddy/gen_icons.py 自动生成，请勿手改。\n'
        '// 源数据：.workbuddy/icons_data.py（改了图标就重跑脚本）\n'
        '//\n'
        '// 图标为 24x24 网格的单色线性描边，导出 96x96 透明 PNG。\n'
        '// 关键设计：数据库里存的仍是 emoji 字符串，渲染时用 EMOJI_TO_ICON 换成图标，\n'
        '// 映射不到的（用户以前选过的冷门 emoji）自动回退显示 emoji 本身 —— 零数据迁移。\n'
        '\n'
        'const ICON_ORDER = ' + json.dumps(ICON_ORDER, ensure_ascii=False, indent=2) + ';\n\n'
        'const ICON_LABELS = ' + json.dumps(ICON_LABELS, ensure_ascii=False, indent=2) + ';\n\n'
        'const EMOJI_TO_ICON = ' + json.dumps(EMOJI_TO_ICON, ensure_ascii=False, indent=2) + ';\n\n'
        '// 传入 emoji 或图标名，返回图片路径；两者都匹配不到时返回空串（调用方回退 emoji）\n'
        'function iconSrc(key) {\n'
        '  if (!key) return \'\';\n'
        '  const name = EMOJI_TO_ICON[key] || (ICON_ORDER.indexOf(key) >= 0 ? key : \'\');\n'
        '  return name ? \'/images/icons/\' + name + \'.png\' : \'\';\n'
        '}\n\n'
        'module.exports = { ICON_ORDER, ICON_LABELS, EMOJI_TO_ICON, iconSrc };\n'
    )
    with open(JS_PATH, 'w', encoding='utf-8') as f:
        f.write(js)
    print('wrote', JS_PATH)


if __name__ == '__main__':
    main()
