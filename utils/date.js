// 日期工具：统一本地日期字符串（YYYY-MM-DD）与相对时间显示
function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function formatDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 以周一为一周的开始，返回本周一的 0 点
function getWeekStart(d) {
  const day = d.getDay(); // 0=周日
  const diff = day === 0 ? 6 : day - 1;
  const ws = new Date(d);
  ws.setDate(d.getDate() - diff);
  ws.setHours(0, 0, 0, 0);
  return ws;
}

// 本周已过天数（含今天）。周一为起点 => 周日=7
function daysElapsedInWeek(d) {
  const day = d.getDay();
  return day === 0 ? 7 : day;
}

// 本月已过天数（含今天）
function daysElapsedInMonth(d) {
  return d.getDate();
}

// 相对时间：刚刚 / x分钟前 / 今天 HH:mm / 昨天 HH:mm / MM-DD HH:mm
function formatRelative(ts) {
  if (!ts) return '从未';
  const d = ts instanceof Date ? ts : new Date(ts);
  const now = new Date();
  const diffMin = Math.floor((now - d) / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  if (formatDate(now) === formatDate(d)) {
    return `今天 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (formatDate(y) === formatDate(d)) {
    return `昨天 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 仅取时分：HH:mm（用于「上次 14:30」「当日打卡时间」）
function formatTimeOfDay(ts) {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 距离上次的时长：刚刚 / x分钟前 / x小时前 / x天前 / x周前 / x个月前
function formatAgo(ts) {
  if (!ts) return '未打卡';
  const t = ts instanceof Date ? ts.getTime() : new Date(ts).getTime();
  const diffMin = Math.floor((Date.now() - t) / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}小时前`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}天前`;
  if (diffD < 30) return `${Math.floor(diffD / 7)}周前`;
  return `${Math.floor(diffD / 30)}个月前`;
}

module.exports = {
  pad,
  formatDate,
  getWeekStart,
  daysElapsedInWeek,
  daysElapsedInMonth,
  formatTimeOfDay,
  formatRelative,
  formatAgo,
};
