Component({
  properties: {
    // 初始展示年/月（可选）。不传则默认当前月。
    defaultYear: { type: Number, value: 0 },
    defaultMonth: { type: Number, value: 0 },
  },

  data: {
    year: 0,
    month: 0, // 1-12
    monthLabel: '',
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    cells: [], // 固定 42 格
  },

  lifetimes: {
    attached() {
      const now = new Date();
      const y = this.data.defaultYear || now.getFullYear();
      const m = this.data.defaultMonth || now.getMonth() + 1;
      this.setData({ year: y, month: m });
      this.build();
    },
  },

  methods: {
    build() {
      const { year, month } = this.data;
      const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0=周日
      const daysInMonth = new Date(year, month, 0).getDate();
      const now = new Date();
      const isCurMonth =
        now.getFullYear() === year && now.getMonth() + 1 === month;
      const todayDate = now.getDate();

      const cells = [];
      for (let i = 0; i < 42; i++) {
        const dayNum = i - firstWeekday + 1;
        if (dayNum >= 1 && dayNum <= daysInMonth) {
          cells.push({
            day: dayNum,
            inMonth: true,
            isToday: isCurMonth && dayNum === todayDate,
          });
        } else {
          cells.push({ day: '', inMonth: false, isToday: false });
        }
      }

      this.setData({
        monthLabel: year + '年' + month + '月',
        cells,
      });
    },

    prev() {
      let { year, month } = this.data;
      month -= 1;
      if (month < 1) {
        month = 12;
        year -= 1;
      }
      this.setData({ year, month });
      this.build();
      this.triggerEvent('monthchange', { year, month });
    },

    next() {
      let { year, month } = this.data;
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
      this.setData({ year, month });
      this.build();
      this.triggerEvent('monthchange', { year, month });
    },
  },
});
