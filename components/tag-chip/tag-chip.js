// 颜色工具：把标签色混入白色，得到「实色」浅底 / 深墨色 / 同色系描边。
// 为什么不用 rgba 或 8 位 hex（如 #07c16018）：
//   半透明色叠在不同底色上会得到不同结果，且没有边界 → 胶囊像浮在卡片上（轻飘飘）。
//   实色 + 同色系描边才能给胶囊一个明确的「边缘」，视觉上真正坐实在卡片里。
const { iconSrc } = require('../../utils/icons');

function hexToRgb(hex) {
  let h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (h.length !== 6 || /[^0-9a-fA-F]/.test(h)) return { r: 7, g: 193, b: 96 };
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function toHex(n) {
  const v = Math.max(0, Math.min(255, Math.round(n)));
  return (v < 16 ? '0' : '') + v.toString(16);
}

// 与白色混合：ratio 为「底色占比」，1 = 纯白，0 = 纯标签色
function mixWhite(rgb, ratio) {
  return '#' + toHex(255 - (255 - rgb.r) * (1 - ratio))
    + toHex(255 - (255 - rgb.g) * (1 - ratio))
    + toHex(255 - (255 - rgb.b) * (1 - ratio));
}

// 加深：向黑色靠，用于文字与描边（保证任何标签色下对比度都够）
function darken(rgb, ratio) {
  return '#' + toHex(rgb.r * ratio) + toHex(rgb.g * ratio) + toHex(rgb.b * ratio);
}

Component({
  properties: {
    name: { type: String, value: '' },
    color: { type: String, value: '#07c160' },
    icon: { type: String, value: '' },
    count: { type: Number, value: 0 },
    active: { type: Boolean, value: false },
  },

  data: {
    face: '#e8f7ee',   // 胶囊实色底
    edge: '#b7e6c8',   // 同色系描边
    ink: '#0a7a41',    // 文字墨色
    halo: '#c6ecd6',   // 图标圆底（比 face 再深一档）
    iconPath: '',      // 线性图标资源路径；为空则回退渲染 emoji 字
  },

  observers: {
    // 图标：把标签存的 emoji（或图标名）换成线性图标资源。
    // 数据库里的历史值不用动 —— 映射不到的冷门 emoji 会让 iconPath 为空，
    // 模板自动回退成原来的 emoji 显示，不会出现空白胶囊。
    'icon': function (icon) {
      this.setData({ iconPath: iconSrc(icon) });
    },

    'color': function (color) {
      const rgb = hexToRgb(color);

      // 感知亮度归一化（0~1）。高亮度色（黄/青/浅绿）若和低亮度色用同一个
      // 掺白比例，得到的浅底会白到几乎看不见 —— 正是「轻飘飘」的来源。
      // 所以亮色少掺一点白，让所有标签的「存在感」拉到同一水平。
      const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;

      const faceRatio = 0.86 - lum * 0.10;   // 0.76 ~ 0.86：底
      const edgeRatio = 0.58 - lum * 0.12;   // 0.46 ~ 0.58：描边
      const haloRatio = faceRatio - 0.16;    // 图标圆底：比胶囊底再深一档

      this.setData({
        face: mixWhite(rgb, faceRatio),
        edge: mixWhite(rgb, edgeRatio),
        ink: darken(rgb, 0.45),   // 压暗到 45%：浅底上中文对比度稳定 > 5:1
        halo: mixWhite(rgb, haloRatio),
      });
    },
  },

  methods: {
    // 点击即触发打卡；用自定义事件名 'check'，与原生 tap 冒泡分离，杜绝重复 +2
    onTap() {
      this.triggerEvent('check', {});
    },
  },
});
