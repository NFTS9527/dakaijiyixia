Component({
  properties: {
    name: { type: String, value: '' },
    color: { type: String, value: '#07c160' },
    icon: { type: String, value: '' },
    count: { type: Number, value: 0 },
    active: { type: Boolean, value: false },
  },
  methods: {
    // 点击即触发打卡；用自定义事件名 'check'，与原生 tap 冒泡分离，杜绝重复 +2
    onTap() {
      this.triggerEvent('check', {});
    },
  },
});
