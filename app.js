// 云开发环境 ID（与 config.js 中保持一致）
const CLOUD_ENV = 'cloudbase-d9gih624qc65c302f';

App({
  globalData: {
    openid: null,
    tags: [],
  },

  onLaunch() {
    // 防御：任何初始化异常都不能拖垮整个 app service
    // （否则框架会等不到 ready → 报 timeout + 页面不存在）
    try {
      if (!wx.cloud) {
        console.error('[app] 当前基础库版本过低，请使用 2.2.3 以上基础库以使用云开发');
        return;
      }
      wx.cloud.init({
        env: CLOUD_ENV,
        traceUser: true,
      });
    } catch (e) {
      console.error('[app] onLaunch 初始化失败（已捕获，不影响页面渲染）:', e);
    }
  },

  onError(err) {
    console.error('[app] 全局错误:', err);
  },

  onPageNotFound() {
    console.error('[app] 页面未找到，请检查 app.json 的 pages 与 tabBar 路径');
  },
});
