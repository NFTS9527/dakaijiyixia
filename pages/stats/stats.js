const dateUtil = require('../../utils/date');
const { getTags } = require('../../utils/cloud');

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
    loading: true,
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    this.loadStats();
  },

  onPullDownRefresh() {
    this.loadStats().then(() => wx.stopPullDownRefresh());
  },

  async loadStats() {
    wx.showLoading({ title: '加载中' });
    try {
      const [statRes, tagRes] = await Promise.all([
        callGetStats(),
        getTags().orderBy('order', 'asc').get(),
      ]);

      const statMap = {};
      (statRes.result || []).forEach((s) => { statMap[s._id] = s; });

      const now = new Date();
      const weekDays = dateUtil.daysElapsedInWeek(now);
      const monthDays = dateUtil.daysElapsedInMonth(now);

      const list = tagRes.data.map((t) => {
        const s = statMap[t._id] || { today: 0, week: 0, month: 0, lastTime: null };
        return {
          _id: t._id,
          name: t.name,
          color: t.color,
          icon: t.icon,
          today: s.today,
          week: s.week,
          month: s.month,
          weekAvg: (s.week / weekDays).toFixed(1),
          monthAvg: (s.month / monthDays).toFixed(1),
          lastTimeText: dateUtil.formatRelative(s.lastTime),
          streak: s.streak || 0,
        };
      });

      // 有记录优先，按上次使用时间倒序
      list.sort((a, b) => (b.lastTime || 0) - (a.lastTime || 0));

      this.setData({ list, loading: false });
    } catch (err) {
      console.error('统计加载失败:', err);
      const m = ((err && (err.errMsg || err.message)) || '') + '';
      let msg = '加载失败，请稍后重试';
      if (m.indexOf('not exist') >= 0 || m.indexOf('timeout') >= 0) {
        msg = '统计云函数未部署，请上传 getStats';
      }
      wx.showToast({ title: msg, icon: 'none' });
      this.setData({ loading: false });
    } finally {
      wx.hideLoading();
    }
  },
});
