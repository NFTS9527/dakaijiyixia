// 通用拖拽排序（混入式，供 tags / calendar / stats 三个页面复用）
//
// 用法（在 Page 里）：
//   const sorter = require('../../utils/sortable');
//   onLoad() {
//     this.sort = sorter.create(this, 'tags', 92, (ids) => this.onTagReorder(ids));
//   }
//   sortStart(e) { this.sort && this.sort.start(e); },
//   sortMove(e)  { this.sort && this.sort.move(e); },
//   sortEnd(e)   { this.sort && this.sort.end(e); },
//   async onTagReorder(ids) { await persistTagOrder(ids); getApp().globalData.tags = []; }
//
// WXML（每行）：
//   <view class="row {{index===dragIndex?'drag-on':''}}"
//         style="transform:translateY({{sortOffset[index]}}px); z-index:{{index===dragIndex?100:1}}">
//     <view class="drag-handle" bindtouchstart="sortStart"
//           catchtouchmove="sortMove" bindtouchend="sortEnd" data-index="{{index}}">≡</view>
//     ... 行内容 ...
//   </view>
//
// 说明：
//   - 仅「拖拽手柄」可触发拖动；整行其它区域的点按（如打卡/编辑）不受影响。
//   - 拖动中被拖行跟随手指，其余行按 ±一行高度实时让位；松手后本地立即重排并回调 onReorder。
//   - rowRpx 为该行在 WXSS 中的固定高度（rpx），用于换算手指位移对应「跨了几行」。

function getPxPerRpx() {
  try {
    const info = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync());
    return info.windowWidth / 750;
  } catch (e) {
    return 0.5; // 兜底：约 375px 宽屏
  }
}

function create(page, listKey, rowRpx, onReorder) {
  const rowPx = Math.max(1, Math.round(rowRpx * getPxPerRpx()));

  // 计算每一行的 translateY 偏移（px）：被拖行跟随手指，中间行让位 ±rowPx
  function offsets(state, len, dy) {
    const arr = new Array(len).fill(0);
    if (!state || state.origin < 0) return arr;
    arr[state.origin] = dy;
    if (state.origin < state.target) {
      for (let i = state.origin + 1; i <= state.target; i++) arr[i] = -rowPx;
    } else if (state.origin > state.target) {
      for (let i = state.target; i < state.origin; i++) arr[i] = rowPx;
    }
    return arr;
  }

  return {
    start(e) {
      const index = Number(e.currentTarget.dataset.index);
      if (isNaN(index)) return;
      const len = (page.data[listKey] || []).length;
      page._sort = { origin: index, target: index, startY: e.touches[0].clientY, dy: 0 };
      page.setData({ dragIndex: index, dragging: true, sortOffset: offsets(page._sort, len, 0) });
    },
    move(e) {
      if (!page._sort) return;
      const dy = e.touches[0].clientY - page._sort.startY;
      page._sort.dy = dy;
      const len = (page.data[listKey] || []).length;
      let target = page._sort.origin + Math.round(dy / rowPx);
      target = Math.max(0, Math.min(len - 1, target));
      page._sort.target = target;
      page.setData({ sortOffset: offsets(page._sort, len, dy) });
    },
    end() {
      if (!page._sort) return;
      const { origin, target } = page._sort;
      const list = (page.data[listKey] || []).slice();
      page._sort = null;
      if (origin !== target) {
        const moved = list.splice(origin, 1)[0];
        list.splice(target, 0, moved);
      }
      page.setData({ dragIndex: -1, dragging: false, sortOffset: [], [listKey]: list });
      if (origin !== target && typeof onReorder === 'function') {
        onReorder(list.map((t) => t._id));
      }
    },
  };
}

module.exports = { create };
