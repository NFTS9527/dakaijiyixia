const { getTags, getCheckins, fetchAll, serverDate, persistTagOrder } = require('../../utils/cloud');
const sorter = require('../../utils/sortable');
const { iconSrc, ICON_ORDER, ICON_LABELS, EMOJI_TO_ICON } = require('../../utils/icons');

const COLORS = ['#07c160', '#10aeff', '#ff976a', '#ee0a24', '#7232dd', '#ffc300', '#1aad19', '#0052d9'];

// 图标选择器数据：图标名 + 资源路径 + 中文名。
// 用线性图标替换原来的 73 个 emoji —— emoji 由操作系统渲染，各机型画风不一、
// 无法跟随配色，是与界面其他部分最不协调的一块。线性图标随包走，任何机型完全一致。
const ICONS = ICON_ORDER.map((name) => ({
  name,
  src: iconSrc(name),
  label: ICON_LABELS[name] || name,
}));
const DEFAULT_ICON = ICON_ORDER[0];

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
      icon: DEFAULT_ICON,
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
    // 预计算图标路径：老标签存的是 emoji，映射成线性图标；
    // 映射不到的（用户以前选过的冷门 emoji）保持空串，模板回退显示 emoji 本身。
    const tags = (res.data || []).map((t) => ({ ...t, iconPath: iconSrc(t.icon) }));
    this.setData({ tags });
  },

  openAdd() {
    this.setData({
      showModal: true,
      form: { editId: '', name: '', color: COLORS[0], icon: DEFAULT_ICON },
    });
  },

  openEdit(e) {
    const id = e.currentTarget.dataset.id;
    const tag = this.data.tags.find((t) => t._id === id);
    if (!tag) return;
    // 老数据存 emoji：反查成图标名，选择器才能正确高亮当前项；
    // 用户保存后写入的就是图标名，等于顺手完成了数据迁移（无需批量刷库）。
    const iconName = EMOJI_TO_ICON[tag.icon]
      || (ICON_ORDER.indexOf(tag.icon) >= 0 ? tag.icon : DEFAULT_ICON);
    this.setData({
      showModal: true,
      form: { editId: id, name: tag.name, color: tag.color, icon: iconName },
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
