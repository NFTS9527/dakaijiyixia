const { formatDate, formatTimeOfDay } = require('../../utils/date');
const {
  addCheckin, listTags, listCheckinsByDate, getCheckins, fetchAll, cmd, serverDate,
  removeLatestCheckin, lastCheckinByTag, persistTagOrder,
} = require('../../utils/cloud');
const sorter = require('../../utils/sortable');

Page({
  data: {
    year: 2026,
    month: 7,
    weekHead: ['日', '一', '二', '三', '四', '五', '六'],
    days: [],            // 月历单元格（null 为占位）
    selectedDate: '',    // 当前选中日期 YYYY-MM-DD
    tags: [],            // 标签列表
    selectedCounts: {},  // { tagId: 当日次数 }
    dayTotal: 0,        // 选中日总打卡次数
    infoMap: {},         // { tagId: 副标题 } 按选中日期算：上次 HH:mm / HH:mm / 补卡 M-D
    subTypeMap: {},      // { tagId: 'last' | 'normal' | 'backfill' } 用于差异化样式
    tagColorMap: {},      // { tagId: color } 日历打点用标签色
    showPicker: false,     // 年月选择器弹层
    pickerYears: [],        // 可选年份列表
    pickerSelectedYear: 2026, // 弹层内当前选中的年份
    pickerScrollInto: '',     // 年份滚动定位到的元素 id
    todayYear: 2026,        // 真实今天年份（选择器里标圆点用）
    todayMonth: 7,           // 真实今天月份
    dragIndex: -1,         // 拖拽中：被拖行的下标
    dragging: false,       // 是否正在拖拽
    sortOffset: [],         // 每行 translateY 偏移（px）
  },

  onLoad() {
    const now = new Date();
    // 标签行拖拽排序：行高 100rpx，松手后写回 order
    this.sort = sorter.create(this, 'tags', 100, (ids) => this.onTagReorder(ids));
    this.setData({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      selectedDate: formatDate(now),
      // 原实现只在打开年月选择器时才写入，导致首屏「今天」标记用的是硬编码初始值
      todayYear: now.getFullYear(),
      todayMonth: now.getMonth() + 1,
    });
    this.buildCalendar();
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 });
    }
    this.refresh();
  },

  // 先加载标签（含 tagColorMap 供日历打点着色），再并行加载其余数据
  // 说明：loadDayData 已把「当日次数」与「副标题」合并为一次查询，
  // 刷新从 3 个并发请求降为 2 个，冷启动时体感更快。
  async refresh() {
    await this.loadTags().catch((e) => console.error('loadTags 失败:', e));
    await Promise.all([
      this.loadDayData().catch((e) => console.error('loadDayData 失败:', e)),
      this.loadMonthCounts().catch((e) => console.error('loadMonthCounts 失败:', e)),
    ]);
  },

  // 选中日期下的「各标签打卡次数 + 当日总数 + 副标题」，一次查询全部算出。
  // 原实现中 loadSelectedCounts / loadDateInfo 对同一天重复查库两次，合并后少一次网络往返。
  // 副标题规则：
  //  - 当天：上次 + 最近一次打卡时间(HH:mm)
  //  - 过往且非补卡：当日打卡时间(HH:mm)
  //  - 过往且为补卡：补卡 + 日期(M-D)
  async loadDayData() {
    const { selectedDate } = this.data;
    const todayStr = formatDate(new Date());
    const isToday = selectedDate === todayStr;
    const res = await listCheckinsByDate(selectedDate);

    // 1) 各标签当日次数 + 当日总打卡数
    const counts = {};
    res.data.forEach((c) => { counts[c.tagId] = (counts[c.tagId] || 0) + 1; });
    const dayTotal = Object.values(counts).reduce((a, b) => a + b, 0);

    // 2) 副标题
    const byTag = {};
    res.data.forEach((c) => {
      (byTag[c.tagId] = byTag[c.tagId] || []).push(c);
    });
    const infoMap = {};
    const subTypeMap = {};
    const tsOf = (r) => {
      if (!r || !r.createTime) return 0;
      const t = r.createTime instanceof Date ? r.createTime : new Date(r.createTime);
      const v = t.getTime();
      return isNaN(v) ? 0 : v;
    };
    const toDate = (r) => {
      if (!r || !r.createTime) return null;
      return r.createTime instanceof Date ? r.createTime : new Date(r.createTime);
    };
    Object.keys(byTag).forEach((tagId) => {
      const recs = byTag[tagId];
      const latest = recs.slice().sort((a, b) => tsOf(b) - tsOf(a))[0];
      if (isToday) {
        const t = toDate(latest);
        infoMap[tagId] = '上次 ' + (t ? formatTimeOfDay(t) : '');
        subTypeMap[tagId] = 'last';
      } else {
        const hasBackfill = recs.some((r) => r.backfill);
        const hasNormal = recs.some((r) => !r.backfill);
        if (hasBackfill && !hasNormal) {
          const parts = selectedDate.split('-');
          infoMap[tagId] = `补卡 ${Number(parts[1])}-${Number(parts[2])}`;
          subTypeMap[tagId] = 'backfill';
        } else {
          const pool = hasNormal ? recs.filter((r) => !r.backfill) : recs;
          const t = toDate(pool.slice().sort((a, b) => tsOf(b) - tsOf(a))[0]);
          infoMap[tagId] = t ? formatTimeOfDay(t) : '';
          subTypeMap[tagId] = 'normal';
        }
      }
    });
    // 一次性提交四个字段，避免多次 setData 引发的重复渲染
    this.setData({ selectedCounts: counts, dayTotal, infoMap, subTypeMap });
  },

  async loadTags() {
    const app = getApp();
    let tags;
    if (app.globalData.tags.length) {
      tags = app.globalData.tags;
    } else {
      const res = await listTags();
      app.globalData.tags = res.data;
      tags = res.data;
    }
    const tagColorMap = {};
    tags.forEach((t) => { tagColorMap[t._id] = t.color; });
    this.setData({ tags, tagColorMap });
  },

  // 构建月历网格（周日为第一列）
  buildCalendar() {
    const { year, month } = this.data;
    const first = new Date(year, month - 1, 1);
    const lead = first.getDay(); // 0=周日
    const daysInMonth = new Date(year, month, 0).getDate();
    const todayStr = formatDate(new Date());
    const cells = [];
    // 占位格用带唯一 date 的空对象而不是 null：
    // 否则 wx:key="date" 在 null 项上取不到值，控制台会刷 key 警告
    for (let i = 0; i < lead; i++) cells.push({ empty: true, date: 'pad-h' + i });
    for (let d = 1; d <= daysInMonth; d++) {
      const date = formatDate(new Date(year, month - 1, d));
      const wd = new Date(year, month - 1, d).getDay();
      cells.push({
        date,
        day: d,
        inMonth: true,
        isToday: date === todayStr,
        isFuture: date > todayStr, // 未来日期：置灰且不可选中（杜绝"未来打卡"）
        // 周末（0=周日, 6=周六）：数字用次要色，一眼看出「哪几天不用上班」。
        // 只做轻微区分——周末是正常日子，不该做得像"不可用"（未来日才是）。
        isWeekend: wd === 0 || wd === 6,
        count: 0,
        tags: [],
      });
    }
    let tail = 0;
    while (cells.length % 7 !== 0) {
      cells.push({ empty: true, date: 'pad-t' + tail });
      tail += 1;
    }
    this.setData({ days: cells });
  },

  changeMonth(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    let { year, month } = this.data;
    month += delta;
    if (month < 1) { month = 12; year -= 1; }
    if (month > 12) { month = 1; year += 1; }
    this.setData({ year, month });
    this.buildCalendar();
    this.loadMonthCounts().catch((e) => console.error('loadMonthCounts 失败:', e));
  },

  // 打开年月选择器：默认列出前 2 年 ~ 后 2 年，并将当前展示年份预选
  openPicker() {
    const now = new Date();
    const cur = now.getFullYear();
    const years = [];
    for (let y = cur - 2; y <= cur; y++) years.push(y);
    this.setData({
      showPicker: true,
      pickerYears: years,
      pickerSelectedYear: this.data.year,
      pickerScrollInto: 'y' + this.data.year,
      todayYear: cur,
      todayMonth: now.getMonth() + 1,
    });
  },

  // 手动往前（更早）扩展年份：在列表头部再补 5 年并滚动定位到最早那一年
  extendYears() {
    const years = this.data.pickerYears;
    if (!years.length) return;
    const earliest = years[0];
    const more = [];
    for (let y = earliest - 5; y <= earliest - 1; y++) more.push(y);
    this.setData({
      pickerYears: more.concat(years),
      pickerScrollInto: 'y' + more[0],
    });
  },

  closePicker() {
    this.setData({ showPicker: false });
  },

  // 仅切换弹层内高亮的年份（不立即跳转，等选月份时一起应用）
  selectPickerYear(e) {
    const y = Number(e.currentTarget.dataset.year);
    if (!y) return;
    this.setData({ pickerSelectedYear: y });
  },

  // 点月份 => 立即应用年份+月份并关闭弹层；选中日默认落到当月 1 号
  applyPickerMonth(e) {
    const month = Number(e.currentTarget.dataset.month);
    if (!month) return;
    const year = this.data.pickerSelectedYear;
    const selectedDate = formatDate(new Date(year, month - 1, 1));
    this.setData({
      year,
      month,
      selectedDate,
      showPicker: false,
    });
    this.buildCalendar();
    this.loadMonthCounts().catch((e) => console.error('loadMonthCounts 失败:', e));
    this.loadDayData().catch((e) => console.error('loadDayData 失败:', e));
  },

  // 拦截弹层内容区点击，避免冒泡到遮罩导致误关
  noop() {},

  // 拖拽手柄事件（委托到通用 sorter），与「打卡/撤销」点击互不冲突
  sortStart(e) { this.sort && this.sort.start(e); },
  sortMove(e) { this.sort && this.sort.move(e); },
  sortEnd(e) { this.sort && this.sort.end(e); },

  async onTagReorder(ids) {
    try {
      await persistTagOrder(ids);
      getApp().globalData.tags = []; // 清除缓存，tags 页按新顺序重载
    } catch (err) {
      console.error('标签排序保存失败:', err);
      wx.showToast({ title: '顺序保存失败，已恢复', icon: 'none' });
      this.loadTags().catch(() => {});
    }
  },

  selectDay(e) {
    const date = e.currentTarget.dataset.date;
    if (!date) return;
    // 未来日期直接拒绝选中：既没有数据可看，也避免误点后产生「未来打卡」脏数据
    if (date > formatDate(new Date())) {
      wx.showToast({ title: '还没到那天呢', icon: 'none', duration: 1200 });
      return;
    }
    this.setData({ selectedDate: date });
    this.loadDayData().catch((e) => console.error('loadDayData 失败:', e));
  },

  // 快捷回到今天（切到别的年月后一键归位）
  backToToday() {
    const now = new Date();
    const selectedDate = formatDate(now);
    this.setData({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      selectedDate,
    });
    this.buildCalendar();
    this.loadMonthCounts().catch((e) => console.error('loadMonthCounts 失败:', e));
    this.loadDayData().catch((e) => console.error('loadDayData 失败:', e));
  },

  // 空状态一键跳到标签页，省得新用户自己找
  goTags() {
    wx.switchTab({ url: '/pages/tags/tags' });
  },

  onPullDownRefresh() {
    // 下拉刷新：强制丢弃标签缓存重拉，保证改了标签/别设备打卡后能同步到
    getApp().globalData.tags = [];
    Promise.resolve(this.refresh())
      .catch(() => {})
      .then(() => wx.stopPullDownRefresh());
  },

  // 当月每天打卡总数，用于日历打点
  async loadMonthCounts() {
    const { year, month } = this.data;
    const monthStart = formatDate(new Date(year, month - 1, 1));
    const nextMonth = formatDate(new Date(
      month === 12 ? year + 1 : year,
      month === 12 ? 1 : month + 1,
      1,
    ));
    const records = await fetchAll(getCheckins(), {
      date: cmd().gte(monthStart).and(cmd().lt(nextMonth)),
    });
    const countMap = {};
    const dayTagsMap = {};   // date -> [tagId] 去重，用于日历打点
    records.forEach((r) => {
      countMap[r.date] = (countMap[r.date] || 0) + 1;
      if (!dayTagsMap[r.date]) dayTagsMap[r.date] = [];
      if (dayTagsMap[r.date].indexOf(r.tagId) === -1) dayTagsMap[r.date].push(r.tagId);
    });
    const days = this.data.days.map((c) =>
      (c && !c.empty)
        ? { ...c, count: countMap[c.date] || 0, tags: dayTagsMap[c.date] || [] }
        : c
    );
    this.setData({ days });
  },

  // 点击标签即打卡（不限次）。事件已改为单路径触发，不会重复 +2
  async doCheckin(e) {
    const tagId = e.currentTarget.dataset.tag;
    if (!tagId) return;
    const { selectedDate } = this.data;
    const todayStr = formatDate(new Date());
    const isToday = selectedDate === todayStr;

    // 兜底拦截：即使通过非常规路径进来，也绝不允许给未来日期写记录
    if (selectedDate > todayStr) {
      wx.showToast({ title: '不能给未来日期打卡', icon: 'none', duration: 1200 });
      return;
    }

    // 节流 300ms：连点/手抖只会产生一次写库，避免重复计数
    const now = Date.now();
    if (this._lastCheckinAt && now - this._lastCheckinAt < 300) return;
    this._lastCheckinAt = now;

    // 乐观更新：先让界面立刻 +1，体感顺滑（适合不限次快速打卡）
    const counts = { ...this.data.selectedCounts };
    counts[tagId] = (counts[tagId] || 0) + 1;
    const days = this.data.days.map((c) => {
      if (c && c.date === selectedDate) {
        const cur = c.tags || [];
        const tags = cur.indexOf(tagId) === -1 ? cur.concat(tagId) : cur;
        return { ...c, count: (c.count || 0) + 1, tags };
      }
      return c;
    });
    this.setData({
      selectedCounts: counts,
      dayTotal: this.data.dayTotal + 1,
      days,
    });
    wx.showToast({ title: '打卡成功', icon: 'success', duration: 500 });

    // 后台写库：冷启动自动重试；若最终仍失败，从库重新同步回滚
    try {
      // 非当日打卡 = 补卡，标记 backfill 便于界面区分
      await addCheckin({
        tagId,
        date: selectedDate,
        createTime: serverDate(),
        backfill: !isToday,
      });
      // 写库成功后刷新副标题（上次时间 / 补卡）
      this.loadDayData().catch(() => {});
    } catch (err) {
      console.error('打卡写库失败:', err);
      const detail = err && (err.errMsg || err.message) ? (err.errMsg || err.message) : '未知错误';
      wx.showToast({ title: '未保存: ' + String(detail).slice(0, 24), icon: 'none', duration: 2000 });
      // 回滚：以库里的真实数据为准重新同步
      this.loadDayData().catch(() => {});
      this.loadMonthCounts().catch(() => {});
    }
  },

  // 取消打卡：撤销该标签在选中当天最近的一次打卡（次数降到 0 后按钮自动隐藏）
  async undoCheckin(e) {
    const tagId = e.currentTarget.dataset.tag;
    if (!tagId) return;
    const { selectedDate, selectedCounts } = this.data;
    if (!(selectedCounts[tagId] > 0)) return;

    // 乐观更新：先让界面立刻 -1；该标签当天归零时同步移除日历打点
    const counts = { ...this.data.selectedCounts };
    const remaining = (counts[tagId] || 0) - 1;
    counts[tagId] = remaining;
    const days = this.data.days.map((c) => {
      if (c && c.date === selectedDate) {
        const tags = remaining > 0
          ? (c.tags || [])
          : (c.tags || []).filter((t) => t !== tagId);
        return { ...c, count: Math.max(0, (c.count || 0) - 1), tags };
      }
      return c;
    });
    this.setData({
      selectedCounts: counts,
      dayTotal: Math.max(0, this.data.dayTotal - 1),
      days,
    });
    wx.showToast({ title: '已取消', icon: 'none', duration: 500 });

    // 后台删库：失败则重新同步回滚
    try {
      const ok = await removeLatestCheckin(tagId, selectedDate);
      if (!ok) {
        this.loadDayData().catch(() => {});
        this.loadMonthCounts().catch(() => {});
      } else {
        // 删成功后刷新副标题（如「上次」退回到上一次）
        this.loadDayData().catch(() => {});
      }
    } catch (err) {
      console.error('取消打卡失败:', err);
      wx.showToast({ title: '网络异常，取消未生效', icon: 'none' });
      this.loadDayData().catch(() => {});
      this.loadMonthCounts().catch(() => {});
    }
  },
});
