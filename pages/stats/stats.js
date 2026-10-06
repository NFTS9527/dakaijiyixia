const dateUtil = require('../../utils/date');
// listTags 带冷启动重试，比裸 get() 更稳（原实现未走重试封装，冷启动易超时）
const { listTags, persistTagOrder } = require('../../utils/cloud');
const { emojiOf } = require('../../utils/icons');
const sorter = require('../../utils/sortable');

// 包装 callFunction，加手动超时，避免函数未部署时一直转圈
function callGetStats(timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject({ errMsg: 'callFunction:timeout' }), timeoutMs);
    Promise.resolve(wx.cloud.callFunction({ name: 'getStats' })).then(
      (res) => { clearTimeout(timer); resolve(res); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

Page({
  data: {
    list: [],
    trend: [],       // 最近 14 天每日打卡数（趋势图）
    trendTotal: 0,
    trendAvg: '0.0',
    // 选中的某一天（点击柱子的常驻详情），null = 未选中。
    // 原先用 wx.showToast 反馈，1400ms 一闪而过还会遮住图表，
    // 想对比两天的高低根本来不及。改成常驻在图表下方的信息条。
    selTrend: null,
    loading: true,
    errMsg: '',          // 加载失败原因；非空时显示失败态而非空状态
    dragIndex: -1,
    dragging: false,
    sortOffset: [],
  },

  onLoad() {
    // 标签卡片拖拽排序：卡片高 260rpx，松手后写回 order
    this.sort = sorter.create(this, 'list', 310, (ids) => this.onTagReorder(ids));
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    // 已有数据时静默刷新：避免每次切 tab 都闪一次 loading
    this.loadStats(this.data.list.length > 0);
  },

  onPullDownRefresh() {
    this.loadStats(true).then(() => wx.stopPullDownRefresh());
  },

  // 拖拽手柄事件（委托到通用 sorter）
  sortStart(e) { this.sort && this.sort.start(e); },
  sortMove(e) { this.sort && this.sort.move(e); },
  sortEnd(e) { this.sort && this.sort.end(e); },

  // 点趋势柱：用 toast 报出当天具体次数（柱高只表达相对量，精确值靠这里补）
  // 点柱子：切到「常驻详情」而不是弹 toast。
  // 再点同一根 = 取消选中（比"只能点别的柱子才能切换"省一次点击）。
  showDay(e) {
    const date = e.currentTarget.dataset.date;
    const count = Number(e.currentTarget.dataset.count) || 0;
    if (this.data.selTrend && this.data.selTrend.date === date) {
      this.setData({ selTrend: null });
      return;
    }
    const d = new Date(String(date).replace(/-/g, '/'));
    this.setData({
      selTrend: {
        date,
        count,
        label: `${d.getMonth() + 1}月${d.getDate()}日`,
        week: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()],
      },
    });
  },

  // 空状态引导：跳到标签页添加
  goTags() {
    wx.switchTab({ url: '/pages/tags/tags' });
  },

  // 失败态的「重新加载」：走静默模式，靠页内骨架屏反馈
  retry() {
    this.loadStats(true);
  },

  async onTagReorder(ids) {
    try {
      await persistTagOrder(ids);
      getApp().globalData.tags = []; // 清除缓存，calendar/tags 页按新顺序重载
    } catch (err) {
      console.error('标签排序保存失败:', err);
      wx.showToast({ title: '顺序保存失败，已恢复', icon: 'none' });
      this.loadStats();
    }
  },

  async loadStats(silent) {
    // 不用 wx.showLoading：它的系统级遮罩会整个盖住页面，
    // 页内骨架屏就白做了（两个加载态叠加只会更乱）。
    // 改成切 loading=true，由页面自己渲染骨架屏。
    if (!silent) this.setData({ loading: true, errMsg: '' });
    try {
      const [statRes, tagRes] = await Promise.all([
        callGetStats(),
        listTags(),
      ]);

      // 兼容两种云函数返回：新版 { list, daily }，旧版纯数组（云函数没重新部署时也不会崩）
      const raw = statRes.result || {};
      const statList = Array.isArray(raw) ? raw : (raw.list || []);
      const daily = Array.isArray(raw) ? [] : (raw.daily || []);

      const statMap = {};
      statList.forEach((s) => { statMap[s._id] = s; });

      const list = tagRes.data.map((t) => {
        const s = statMap[t._id] || { today: 0, week: 0, month: 0, year: 0, lastTime: null, lastDate: null, lastDateExclToday: null };
        // 自纠错：最近打卡日 = 今天，且该标签存在更早的补卡记录时，
        // 判定今天这条是「打开日历默认选中今天」误触产生，改用最近的历史补卡日。
        // 仅当今天记录是该标签唯一记录（无历史）时才保留「今天」。
        let lastDate = s.lastDate || null;
        const todayStr = dateUtil.formatDate(new Date());
        if (lastDate === todayStr && s.lastDateExclToday && s.lastDateExclToday !== '1970-01-01') {
          lastDate = s.lastDateExclToday;
        }
        // 今天也打卡了、且存在更早的历史记录时：上次使用显示历史日，
        // 并额外提示「今天也使用了」（目的是看两次打卡间隔，今天打没打用户自己知道）
        const hasToday = (s.today || 0) > 0;
        const hasHistory = !!(s.lastDateExclToday && s.lastDateExclToday !== '1970-01-01');
        const todayUsedHint = hasToday && hasHistory;
        // 平均多少天一次：首次打卡日 → 「真实最近打卡日」的跨度 ÷ (次数-1)。
        // 必须用原始 s.lastDate（含今天），不能用自纠错的 lastDate——
        // 后者把「今天误触」排除后会取历史日，导致首末同日、间隔为0、错显「首打卡」。
        // 次数 < 2 或同天多打卡（无跨度）时算不出，兜底显示「首打卡 X天前」。
        let avgDaysText = '';
        const total = s.total || 0;
        if (total >= 2 && s.firstDate && s.lastDate) {
          const firstAgo = dateUtil.daysAgoFromDate(s.firstDate); // 距首次打卡多少天
          const lastAgo = dateUtil.daysAgoFromDate(s.lastDate);   // 距真实最近打卡（含今天）多少天
          const span = (firstAgo !== null && lastAgo !== null) ? firstAgo - lastAgo : null;
          if (span !== null && span > 0) {
            avgDaysText = `平均 ${(span / (total - 1)).toFixed(1)}天/次`;
          }
        }
        if (!avgDaysText && s.firstDate) {
          const fa = dateUtil.daysAgoFromDate(s.firstDate);
          if (fa !== null) {
            avgDaysText = fa === 0 ? '今天首打卡' : `首打卡 ${fa}天前`;
          }
        }
        // 把「前缀 数值」拆成固定宽度的前缀槽 + 数值，使各格数值纵向对齐
        const subToday = (() => {
          if (!avgDaysText) return null;
          const i = avgDaysText.indexOf(' ');
          if (i < 0) return { k: '', v: avgDaysText };
          return { k: avgDaysText.slice(0, i), v: avgDaysText.slice(i + 1) };
        })();
        // 三类「平均」：分母统一用「首次打卡日 → 今天」总天数（含两端），
        // 而非本周/本月/本年各自已过天数（口径不一致、显怪）。
        let dayAvg = '0.00次';    // 日均 = 总次数 / 总天数
        let weekAvg = '0.0次';     // 周均 = 总次数 / (总天数/7)
        let monthAvg = '0.0次';    // 月均 = 总次数 / (总天数/30.44)
        let spanDays = 0;        // 首次打卡至今天数，用于「至今 N 天」
        if (total >= 1 && s.firstDate) {
          const firstAgo = dateUtil.daysAgoFromDate(s.firstDate); // 今天=0
          if (firstAgo !== null) {
            spanDays = firstAgo + 1; // 含两端：今天=1天、昨天起=2天
            dayAvg = (total / spanDays).toFixed(2) + '次';
            weekAvg = (total / (spanDays / 7)).toFixed(1) + '次';
            monthAvg = (total / (spanDays / 30.4375)).toFixed(1) + '次';
          }
        }
        return {
          _id: t._id,
          name: t.name,
          color: t.color,
          icon: emojiOf(t.icon),
          today: s.today,
          week: s.week,
          month: s.month,
          year: s.year || 0,
          subToday,
          dayAvg,
          weekAvg,
          monthAvg,
          spanDays,
          // 上次使用：显示「打卡日期」而非真实操作时间（补卡历史日也按那天算）
          lastTimeText: dateUtil.formatDateLabel(lastDate),
          lastTime: lastDate ? new Date(lastDate.replace(/-/g, '/')).getTime() : 0,
          // 距上次打卡多少天前：今天=0/昨天=1 已由 lastTimeText 表达，
          // 这里只在 ≥2 天时补「x天前」，避免「今天（0天前）」这类啰嗦。
          lastDaysAgoText: (() => {
            const ago = dateUtil.daysAgoFromDate(lastDate);
            return (ago !== null && ago >= 2) ? `${ago}天前` : '';
          })(),
          todayUsedHint,
          streak: s.streak || 0,
        };
      });

      // 有记录优先，按上次使用时间倒序
      list.sort((a, b) => (b.lastTime || 0) - (a.lastTime || 0));

      // 趋势图数据：按最大值归一化柱高；0 次保留 4% 的底，避免"没打卡的日子"在图上凭空消失
      const maxCount = daily.reduce((m, d) => Math.max(m, d.count || 0), 0);
      const trend = daily.map((d, i) => {
        const dt = new Date(String(d.date).replace(/-/g, '/'));
        return {
          date: d.date,
          count: d.count || 0,
          height: d.count > 0
            ? Math.max(10, Math.round((d.count / (maxCount || 1)) * 100))
            : 7,   // 零值柱原来是 4%（≈7rpx），实际几乎看不见；
                  // 「当天没打卡」本身是信息，得能看出来，只是要比有数据的柱子弱
          // 日期标签隔 3 天显示一次、末位(今天)必显示，否则 14 个标签会挤成一团
          label: (i % 3 === 0 || i === daily.length - 1)
            ? `${dt.getMonth() + 1}/${dt.getDate()}`
            : '',
          isToday: i === daily.length - 1,
        };
      });
      const trendTotal = daily.reduce((a, d) => a + (d.count || 0), 0);
      const trendAvg = daily.length ? (trendTotal / daily.length).toFixed(1) : '0.0';

      // 刷新后清空选中态：旧选中的日期可能已不在新的 14 天窗口里，
      // 留着会出现「信息条显示某天，但图上没有那根柱子」的错位
      this.setData({ list, trend, trendTotal, trendAvg, loading: false, errMsg: '', selTrend: null });
    } catch (err) {
      console.error('统计加载失败:', err);
      const m = ((err && (err.errMsg || err.message)) || '') + '';
      let msg = '加载失败，请稍后重试';
      if (m.indexOf('not exist') >= 0 || m.indexOf('timeout') >= 0) {
        msg = '统计云函数未部署，请上传 getStats';
      }
      // 失败原因要留在页面上，不能只弹一次 toast 就消失：
      // 用户需要能分辨「没数据」和「没连上」，才知道该不该重试。
      this.setData({ loading: false, errMsg: msg });
      wx.showToast({ title: msg, icon: 'none' });
    }
  },
});
