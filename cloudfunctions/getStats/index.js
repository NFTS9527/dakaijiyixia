const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const $ = db.command.aggregate;
const _ = db.command; // 普通查询操作符（用于 match 阶段）

function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 连续打卡天数：自最近一次打卡日（YYYY-MM-DD）往回数，相邻两天差 1 天则连续 +1
function computeStreak(dates) {
  if (!dates || dates.length === 0) return 0;
  const sorted = [...dates].sort().reverse(); // 降序：最新在前
  // 与前端 date.js 保持一致：用 / 分隔解析为本地时间，规避 UTC 偏移导致的跨日误差
  const toLocal = (s) => new Date(String(s).replace(/-/g, '/'));
  let streak = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = toLocal(sorted[i - 1]);
    const cur = toLocal(sorted[i]);
    const diffDays = Math.round((prev - cur) / 86400000);
    if (diffDays === 1) streak++;
    else break;
  }
  return streak;
}

// 趋势图回看天数
const TREND_DAYS = 14;

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) return { list: [], daily: [] };

  const now = new Date();
  const today = fmt(now);

  const day = now.getDay(); // 0=周日
  const diff = day === 0 ? 6 : day - 1;
  const ws = new Date(now);
  ws.setDate(now.getDate() - diff);
  const weekStart = fmt(ws);

  const monthStart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const yearStart = `${now.getFullYear()}-01-01`;

  // 只统计「今天及以前」的记录：
  // 若不过滤，历史上的「未来日期补卡」会把未来打卡也算进本周/本月/今年，口径失真。
  // 放在 match 阶段统一过滤，today/week/month/year/total/首末日期/连续天数全部自动受益。
  const res = await db
    .collection('checkins')
    .aggregate()
    .match({ _openid: OPENID, date: _.lte(today) })
    .group({
      _id: '$tagId',
      today: $.sum($.cond([$.eq(['$date', today]), 1, 0])),
      week: $.sum($.cond([$.gte(['$date', weekStart]), 1, 0])),
      month: $.sum($.cond([$.gte(['$date', monthStart]), 1, 0])),
      year: $.sum($.cond([$.gte(['$date', yearStart]), 1, 0])),
      total: $.sum(1), // 总打卡次数（含重复日）
      firstDate: $.min('$date'), // 首次打卡日，用于算平均间隔
      // 上次使用：取「打卡日期」最新的一天（而非真实操作时间），补卡历史日也按那天算
      lastDate: $.max('$date'),
      // 自纠错字段：仅取「今天之前」的最近打卡日（不含今天）。
      // 当标签同时存在「今天」与历史补卡记录时，今天这条多为
      // 打开日历默认选中「今天」误触产生，取历史日更准确。
      // 哨兵 '1970-01-01' 表示「没有今天之前的记录」。
      lastDateExclToday: $.max($.cond([$.lt(['$date', today]), '$date', '1970-01-01'])),
      dates: $.addToSet('$date'), // 该标签所有去重打卡日期，用于算连续天数
    })
    .end();

  const list = (res.list || []).map((item) => ({
    _id: item._id,
    today: item.today,
    week: item.week,
    month: item.month,
    year: item.year,
    total: item.total || 0,
    firstDate: item.firstDate || null,
    // lastTime 仅用于排序：取打卡日期当天 0 点，保证「按最近打卡日倒序」
    lastTime: item.lastDate ? new Date(item.lastDate.replace(/-/g, '/')).getTime() : null,
    lastDate: item.lastDate || null,
    lastDateExclToday: item.lastDateExclToday || null,
    streak: computeStreak(item.dates),
  }));

  // 近 N 天每日打卡次数（跨标签汇总），供统计页画趋势图。
  // 与上面的聚合共用一次调用，前端不需要额外发请求。
  const trendStart = fmt(new Date(now.getTime() - (TREND_DAYS - 1) * 86400000));
  const dailyRes = await db
    .collection('checkins')
    .aggregate()
    .match({ _openid: OPENID, date: _.gte(trendStart).and(_.lte(today)) })
    .group({ _id: '$date', count: $.sum(1) })
    .sort({ _id: 1 })
    .end();

  const dailyMap = {};
  (dailyRes.list || []).forEach((d) => { dailyMap[d._id] = d.count; });

  // 补齐空缺日期为 0，保证前端拿到的是连续 N 天（断打卡的日子也要有一根空柱）
  const daily = [];
  for (let i = TREND_DAYS - 1; i >= 0; i--) {
    const key = fmt(new Date(now.getTime() - i * 86400000));
    daily.push({ date: key, count: dailyMap[key] || 0 });
  }

  return { list, daily };
};
