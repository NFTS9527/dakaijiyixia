const { getTags, getCheckins, fetchAll, serverDate, persistTagOrder } = require('../../utils/cloud');
const sorter = require('../../utils/sortable');
const { emojiOf } = require('../../utils/icons');

const COLORS = ['#07c160', '#10aeff', '#ff976a', '#ee0a24', '#7232dd', '#ffc300', '#1aad19', '#0052d9'];

// 标签图标沿用 emoji：emoji 彩色柔和，与「微信绿 + 留白」的主题协调。
// 曾试过单色线性图标（工具仍留在 .workbuddy/），但纯黑线条与整体风格冲突，已回退。
const ICONS = [
  // 运动健身
  '🏃', '💪', '🧘', '🚴', '🏊', '⚽', '🏀', '🏸', '🎾', '🥊', '🤸', '🏋️',
  // 饮食
  '🍚', '🥤', '🍎', '🍳', '🥬', '☕', '🍵', '🚭', '🍰', '🥗', '🍺', '🍜',
  // 洗漱卫生
  '🛁', '🪥', '🧴', '💇', '💇‍♂️', '💅', '🧼', '🧺', '🧹', '🚿',
  // 睡眠休息
  '🛏️', '😴', '🛋️', '🌙',
  // 学习工作
  '📚', '✍️', '📝', '💡', '💻', '💼', '🎯', '📖',
  // 健康
  '💊', '🩺', '⚖️', '🩸', '🦷', '🌿', '🩹',
  // 娱乐
  '🎵', '🎮', '🎬', '📷', '🎨', '🎸', '📺', '🎧',
  // 生活日常
  '🪴', '🐱', '🐕', '🛒', '✈️', '📔', '🔥', '💰', '🚗', '🌞', '🪣', '✂️',
];

Page({
  data: {
    tags: [],
    colors: COLORS,
    icons: ICONS,
    showModal: false,
    dragIndex: -1,
    dragging: false,
    sortOffset: [],
    form: {
      editId: '',
      name: '',
      color: COLORS[0],
      icon: ICONS[0],
    },
  },

  onLoad() {
    // 拖拽排序：行高 92rpx，松手后把新顺序写回标签 order 字段
    this.sort = sorter.create(this, 'tags', 92, (ids) => this.onTagReorder(ids));
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 });
    }
    this.loadTags();
  },

  // 拖拽手柄事件（委托到通用 sorter）
  sortStart(e) { this.sort && this.sort.start(e); },
  sortMove(e) { this.sort && this.sort.move(e); },
  sortEnd(e) { this.sort && this.sort.end(e); },

  async onTagReorder(ids) {
    try {
      await persistTagOrder(ids);
      getApp().globalData.tags = []; // 清除缓存，calendar 等页面下次按新顺序重载
    } catch (err) {
      console.error('标签排序保存失败:', err);
      wx.showToast({ title: '顺序保存失败，已恢复', icon: 'none' });
      this.loadTags();
    }
  },

  async loadTags() {
    const res = await getTags().orderBy('order', 'asc').get();
    // 统一把图标值解析成 emoji：库里绝大多数是 emoji，
    // 但线性图标那期间可能存过 'dumbbell' 这类图标名，直接渲染会露出英文字。
    const tags = (res.data || []).map((t) => ({ ...t, icon: emojiOf(t.icon) }));
    this.setData({ tags });
  },

  openAdd() {
    this.setData({
      showModal: true,
      form: { editId: '', name: '', color: COLORS[0], icon: ICONS[0] },
    });
  },

  openEdit(e) {
    const id = e.currentTarget.dataset.id;
    const tag = this.data.tags.find((t) => t._id === id);
    if (!tag) return;
    // emojiOf 已在 loadTags 里把图标名还原成 emoji，这里直接用；
    // 兜底再解析一次，保证选择器一定能高亮当前项。
    const icon = emojiOf(tag.icon) || ICONS[0];
    this.setData({
      showModal: true,
      form: { editId: id, name: tag.name, color: tag.color, icon },
    });
  },

  closeModal() {
    this.setData({ showModal: false });
  },

  noop() {},

  onNameInput(e) {
    this.setData({ 'form.name': e.detail.value });
  },

  selectColor(e) {
    this.setData({ 'form.color': e.currentTarget.dataset.color });
  },

  selectIcon(e) {
    this.setData({ 'form.icon': e.currentTarget.dataset.icon });
  },

  async saveTag() {
    const { name, color, icon, editId } = this.data.form;
    const trimmed = (name || '').trim();
    if (!trimmed) {
      wx.showToast({ title: '请填写标签名称', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '保存中', mask: true });
    try {
      if (editId) {
        await getTags().doc(editId).update({ data: { name: trimmed, color, icon } });
      } else {
        const order = this.data.tags.length;
        await getTags().add({
          data: { name: trimmed, color, icon, order, createTime: serverDate() },
        });
      }
      getApp().globalData.tags = []; // 清除缓存，下次打卡页刷新
      await this.loadTags();
      this.setData({ showModal: false });
      wx.hideLoading();
      wx.showToast({ title: '已保存', icon: 'success' });
    } catch (err) {
      console.error('保存标签失败:', err);
      wx.hideLoading();
      wx.showToast({ title: '保存失败，请检查云开发环境', icon: 'none' });
    }
  },

  async deleteTag(e) {
    const id = e.currentTarget.dataset.id;
    const tag = this.data.tags.find((t) => t._id === id);
    const modal = await wx.showModal({
      title: '删除标签',
      content: `确定删除「${tag ? tag.name : ''}」？其所有打卡记录也会一并删除，且不可恢复。`,
      confirmColor: '#ee0a24',
    });
    if (!modal.confirm) return;

    wx.showLoading({ title: '删除中', mask: true });
    try {
      await getTags().doc(id).remove();

      // 级联删除该标签的全部打卡记录：
      // 优先 where().remove() 一次性批量删除——原实现逐条删除，每条一次网络往返，
      // 记录上百条时要等几十秒；极端环境下批量不可用则回退逐条（并发）删除，保证功能不丢。
      try {
        await getCheckins().where({ tagId: id }).remove();
      } catch (e) {
        console.warn('批量删除打卡记录失败，回退逐条删除:', e);
        const records = await fetchAll(getCheckins(), { tagId: id });
        await Promise.all(records.map((r) =>
          getCheckins().doc(r._id).remove().catch(() => null)
        ));
      }

      getApp().globalData.tags = [];
      await this.loadTags();
      wx.hideLoading();
      wx.showToast({ title: '已删除', icon: 'success' });
    } catch (err) {
      console.error('删除标签失败:', err);
      wx.hideLoading();
      wx.showToast({ title: '删除失败，请检查云开发环境', icon: 'none' });
    }
  },
});
