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

// 本年已过天数（含今天），1 月 1 日为第 1 天
function daysElapsedInYear(d) {
  const start = new Date(d.getFullYear(), 0, 1);
  const now = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor((now - start) / 86400000) + 1;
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

// 把「打卡日期」(YYYY-MM-DD 字符串) 格式化为「今天 / 昨天 / M月D日」
// 注意：这里用的是打卡记录上的 date 字段，而不是真实操作时间，
// 因此补卡历史某天也会正确显示为那一天，而不是补卡当天的真实时间。
function formatDateLabel(str) {
  if (!str) return '从未';
  const d = new Date(str.replace(/-/g, '/')); // 用 / 分隔规避 Safari 解析 UTC 偏移
  if (isNaN(d.getTime())) return str;
  const today = formatDate(new Date());
  const that = formatDate(d);
  if (today === that) return '今天';
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (formatDate(y) === that) return '昨天';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

// 距「打卡日期」(YYYY-MM-DD 字符串) 多少天前：今天=0，昨天=1，更早=差值。
// null 表示无记录。仅算日期差（不含时分），与 lastTimeText 同源。
function daysAgoFromDate(str) {
  if (!str) return null;
  const d = new Date(str.replace(/-/g, '/')); // 用 / 分隔规避 Safari 解析 UTC 偏移
  if (isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  return Math.round((today - d) / 86400000);
}

module.exports = {
  pad,
  formatDate,
  getWeekStart,
  daysElapsedInWeek,
  daysElapsedInMonth,
  daysElapsedInYear,
  formatTimeOfDay,
  formatRelative,
  formatDateLabel,
  formatAgo,
  daysAgoFromDate,
};
