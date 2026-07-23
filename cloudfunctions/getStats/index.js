const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const $ = db.command.aggregate;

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
  let streak = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1]);
    const cur = new Date(sorted[i]);
    const diffDays = Math.round((prev - cur) / 86400000);
    if (diffDays === 1) streak++;
    else break;
  }
  return streak;
}

exports.main = async () => {
  const { OPENID } = cloud.getWXContext();
  if (!OPENID) return [];

  const now = new Date();
  const today = fmt(now);

  const day = now.getDay(); // 0=周日
  const diff = day === 0 ? 6 : day - 1;
  const ws = new Date(now);
  ws.setDate(now.getDate() - diff);
  const weekStart = fmt(ws);

  const monthStart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;

  const res = await db
    .collection('checkins')
    .aggregate()
    .match({ _openid: OPENID })
    .group({
      _id: '$tagId',
      today: $.sum($.cond([$.eq(['$date', today]), 1, 0])),
      week: $.sum($.cond([$.gte(['$date', weekStart]), 1, 0])),
      month: $.sum($.cond([$.gte(['$date', monthStart]), 1, 0])),
      lastTime: $.max('$createTime'),
      dates: $.addToSet('$date'), // 该标签所有去重打卡日期，用于算连续天数
    })
    .end();

  return (res.list || []).map((item) => ({
    _id: item._id,
    today: item.today,
    week: item.week,
    month: item.month,
    lastTime: item.lastTime ? new Date(item.lastTime).getTime() : null,
    streak: computeStreak(item.dates),
  }));
};
