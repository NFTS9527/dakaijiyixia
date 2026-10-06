// 标签图标解析：把数据库里存的图标值统一还原成 emoji 字符。
//
// 背景：2026-10-06 曾尝试用 34 个单色线性图标替换 emoji（完整生成工具留在
// .workbuddy/ 下，gen_icons.py 可随时重出）。但纯黑图标与本项目
// 「微信绿 + 留白」的主题冲突，已回退到 emoji。
//
// 保留这张表是**必要的兼容层**：那期间创建的标签可能已经存下了图标名
// （如 'dumbbell'）。没有它，界面上会直接显示 'dumbbell' 这样的英文字。
// 有了它，两种值都能正常显示 emoji —— 零数据迁移、零刷库。
//
// 以后若要换别的图标体系：改这张表 + 各处渲染即可，仍不必动数据库。

// emoji → 曾用图标名
const EMOJI_TO_ICON = {
  '🏃': 'run', '💪': 'dumbbell', '🏋️': 'dumbbell', '🧘': 'yoga', '🤸': 'yoga',
  '🚴': 'run', '🏊': 'swim', '⚽': 'dumbbell', '🏀': 'dumbbell',
  '🏸': 'dumbbell', '🎾': 'dumbbell', '🥊': 'dumbbell',
  '🍚': 'bowl', '🥤': 'cup', '🍎': 'bowl', '🍳': 'bowl', '🥬': 'bowl',
  '☕': 'cup', '🍵': 'cup', '🚭': 'cigarette', '🍰': 'bowl', '🥗': 'bowl',
  '🍺': 'cup', '🍜': 'bowl',
  '🛁': 'shower', '🚿': 'shower', '🪥': 'tooth', '🧴': 'soap', '🧼': 'soap',
  '💇': 'scissors', '💇‍♂️': 'scissors', '💅': 'nail', '🧺': 'broom',
  '🧹': 'broom',
  '🛏️': 'moon', '😴': 'moon', '🛋️': 'moon', '🌙': 'moon',
  '📚': 'book', '📖': 'book', '✍️': 'book', '📝': 'book', '📔': 'book',
  '💡': 'sun', '💻': 'laptop', '💼': 'laptop', '🎯': 'check',
  '💊': 'pill', '🩺': 'pill', '🩹': 'pill', '⚖️': 'scale', '🩸': 'droplet',
  '🦷': 'tooth', '🌿': 'plant',
  '🎵': 'music', '🎸': 'music', '🎧': 'music', '🎮': 'game', '🎬': 'game',
  '📺': 'game', '📷': 'phone', '🎨': 'book',
  '🪴': 'plant', '🐱': 'cat', '🐕': 'cat', '🛒': 'shopping', '✈️': 'car',
  '🔥': 'fire', '💰': 'wallet', '🚗': 'car', '🌞': 'sun', '🪣': 'water',
  '✂️': 'scissors',
};

// 图标名 → emoji（自动取该图标名下的第一个 emoji）
const ICON_TO_EMOJI = {};
Object.keys(EMOJI_TO_ICON).forEach((e) => {
  if (!ICON_TO_EMOJI[EMOJI_TO_ICON[e]]) ICON_TO_EMOJI[EMOJI_TO_ICON[e]] = e;
});

/**
 * 把任意图标值解析成可直接显示的 emoji。
 * @param {string} key 数据库里的图标值（emoji 或图标名）
 * @returns {string} emoji 字符；空值返回空串
 */
function emojiOf(key) {
  if (!key) return '';
  if (EMOJI_TO_ICON[key]) return key;              // 本身是 emoji，原样返回
  if (ICON_TO_EMOJI[key]) return ICON_TO_EMOJI[key]; // 是图标名 → 代表 emoji
  return key;                                        // 未知值原样返回（多为 emoji）
}

module.exports = { emojiOf, EMOJI_TO_ICON, ICON_TO_EMOJI };
