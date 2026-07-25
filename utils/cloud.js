// 云数据库封装：延迟获取 database 实例，避免模块加载早于 wx.cloud.init 时报错
let _db = null;

function getDB() {
  if (!_db) _db = wx.cloud.database();
  return _db;
}

function cmd() {
  return getDB().command;
}

// 服务端时间（存库时记录真实时间用）。注意：serverDate 是 db 实例的方法，不是 command 上的。
// 兜底：若环境异常取不到服务端时间，退回客户端时间，避免整条写入失败（读侧代码已兼容 Date 与字符串两种形态）
function serverDate() {
  try {
    return getDB().serverDate();
  } catch (e) {
    return new Date();
  }
}

function getCheckins() {
  return getDB().collection('checkins');
}

function getTags() {
  return getDB().collection('tags');
}

// 云调用重试：环境闲置后首次连库常因「冷启动」超时，自动重试可吸收绝大多数抖动
async function dbOp(fn, retries = 3) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }
  throw lastErr;
}

// 以下为带重试的安全封装，页面直接调用，无需自己处理冷启动
function addCheckin(data) {
  return dbOp(() => getCheckins().add({ data }));
}

function listTags() {
  return dbOp(() => getTags().orderBy('order', 'asc').get());
}

function listCheckinsByDate(date) {
  // fetchAll 返回数组，调用方（loadDateInfo / loadSelectedCounts）按 res.data 取值，需包回 { data }
  return fetchAll(getCheckins(), { date }).then((list) => ({ data: list }));
}

// 取消打卡：删除某标签在某一天的最新一条记录（同一 tag+date 不限次会产生多条，撤销最近的一次）
function removeLatestCheckin(tagId, date) {
  return dbOp(async () => {
    const res = await getCheckins()
      .where({ tagId, date })
      .orderBy('createTime', 'desc')
      .limit(1)
      .get();
    if (!res.data.length) return false; // 已无记录可删
    await getCheckins().doc(res.data[0]._id).remove();
    return true;
  });
}

// 各标签最近一次打卡时间（全局，跨日期），用于「距离上次多久」
async function lastCheckinByTag() {
  const records = await fetchAll(getCheckins(), {});
  const map = {};
  records.forEach((r) => {
    const t = r.createTime
      ? (r.createTime instanceof Date ? r.createTime.getTime() : new Date(r.createTime).getTime())
      : 0;
    if (!map[r.tagId] || t > map[r.tagId]) map[r.tagId] = t;
  });
  return map;
}

// 不受默认 20 条/次 限制的分页拉取（个人数据量很小，循环几次即可）
async function fetchAll(col, where) {
  const result = [];
  const LIMIT = 20;
  let skip = 0;
  while (true) {
    const res = await dbOp(() => col.where(where).skip(skip).limit(LIMIT).get());
    result.push(...res.data);
    if (res.data.length < LIMIT) break;
    skip += LIMIT;
  }
  return result;
}

// 标签拖拽排序后持久化：按新顺序（数组下标）写入每个 tag 的 order 字段
// 三个页面共用同一 order，故改一处会自动同步到另外两页
async function persistTagOrder(ids) {
  const col = getTags();
  const tasks = ids.map((id, idx) =>
    dbOp(() => col.doc(id).update({ data: { order: idx } }))
  );
  await Promise.all(tasks);
}

module.exports = {
  cmd,
  serverDate,
  getDB,
  getCheckins,
  getTags,
  fetchAll,
  addCheckin,
  listTags,
  listCheckinsByDate,
  removeLatestCheckin,
  lastCheckinByTag,
  persistTagOrder,
};
