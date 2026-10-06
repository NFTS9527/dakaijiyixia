# 项目长期记忆：微信打卡小程序（dakaijiyixia）

## 工作交付约定
- **每次完成功能后，必须给用户一份「上传描述」**：含建议版本号 + 可直接粘贴到微信开发者工具「上传」弹窗的「项目备注」文本。
- **每一次回复都要在开头或结尾附带「当前版本号 + 项目备注」**（用户 2026-09-24 明确要求），不要只在"完成功能时"才给。
- **版本号由用户指定，不要自作主张递增**。2026-09-24 用户要求**重置为 1.2.1**（此前内部计到 v1.7.0/v1.8.0，作废，以用户给的为准）。下次若用户未说，沿用上次版本号并询问是否递增。
- **微信开发者工具两套上传极易混淆，必须分别叮嘱**：
  1. 右上角「上传」按钮 = 只更新**小程序前端包**（pages/*、utils/*、components/* 走这条）
  2. 左侧目录**右键 `cloudfunctions/<函数名>` → 「上传并部署：云端安装依赖」** = 才更新**云函数**（凡改了 `cloudfunctions/*` 必单独叮嘱这一步，且要明确选带「上传并部署」字样的项，不是「上传」、不是「增量上传」）
  - 验证信号：云函数未部署时，前端拿到 undefined 字段 → 有兜底不崩但显示 0/从未；部署后变真实值。

## 图标体系（2026-10-06 建立，勿随意破坏）
- **34 个单色线性图标**存于 `images/icons/*.png`（96x96 透明底，合计 57.7KB），
  统一深墨 `#23262B`；规范 24x24 网格 · 描边 1.8 · 圆头圆角。
  取代了原来的 73 个 emoji（emoji 由系统渲染、各机型画风不一且不能跟随配色）。
- **`utils/icons.js` 是自动生成的，请勿手改**。源数据 = `.workbuddy/icons_data.py`。
  要改图标/加图标：编辑 `icons_data.py` → 跑 `.workbuddy/gen_icons.py`
  （自动重新产出全部 PNG **和** utils/icons.js，两边永不失同步）。
- **零数据迁移是刻意设计**：库里存的仍是原 emoji 字符串，渲染时经 `iconSrc()` 换成图标；
  映射不到的回退显示 emoji 本身，绝不出现空白。
  → **不要**去批量刷库改写历史数据，没有这个必要。
- 接入点三处：`components/tag-chip`（打卡页胶囊）、`pages/tags`（列表项 + 选择器）、
  `pages/stats`（卡片头部）。都遵循「有 iconPath 用 image，否则回退 emoji」。
- 图标显示尺寸比原 emoji 放大一档（线性描边视觉重量天生比实心图形轻）：
  胶囊内 40rpx / 列表 48rpx / 统计卡 44rpx。
- 生成脚本全在 `.workbuddy/`（已被 `packOptions.ignore` 排除，不会进小程序包）。

## 项目关键事实
- appid：`wx0f8fca5ed3776079`；云环境：`cloudbase-d9gih624qc65c302f`；入口页 `pages/calendar`。
- 数据全在云开发数据库（checkins / tags），按 OpenID 绑定，跨设备/跨版本（体验版=正式版共用同一库）共享。
- **体验版白屏根因**：mp 后台「版本管理 → 体验版 → 修改页面路径」被设成 `pages/index/index`（项目无此页），改成 `pages/calendar/calendar` 解决。此配置在平台侧、不随重传更新。
- tabBar 6 个图标**已于 2026-09-24 替换为正式图标**（日历打卡/吊牌标签/柱状统计 × 灰绿两态），不再是占位图。
  生成脚本 `.workbuddy/gen_tabbar_icons.py`（纯标准库 SDF 绘制，无需 AI 生图/无需 API key），改颜色或形状后重跑即可。
- GitHub 推送（私有仓 `NFTS9527/dakaijiyixia`）正常：`dev` 自动备份每次改动、`master` 仅用户说「发布」才合并；本机用内嵌 token 的 remote URL 可直推（无需手动）。
- **GitHub 网络必须走本机代理**：环境变量 `HTTP_PROXY/HTTPS_PROXY=http://127.0.0.1:52972`（端口会变，51721 已失效；可用 `netstat -ano | grep LISTENING | grep ':5[0-9]{4}'` 找当前端口）。**禁用代理直连不通**（443 超时）。
  - 代理故障时的报错马甲：`Connection was reset` / `CONNECT tunnel failed, response 502` / `schannel: failed to receive handshake`。
  - 判断推送是否成功**只看 push 输出里的 `old..new dev -> dev` 这行**；失败时本地 remote-tracking refs 会丢失，`git status -sb` 误显示 `[gone]`。
  - 应对：失败就隔几秒重试；连续失败是代理组件本身坏了 → 重启 WorkBuddy 后重推，**不要改 git 配置或 remote URL**。
- **⚠️ 不要给 app.json 加 `lazyCodeLoading`**（2026-09-24 踩坑）：
  曾加 `"lazyCodeLoading": "components"` 想做按需注入，结果用户开发者工具按**对象**解析该字段，
  报 `app.json: lazyCodeLoading.requiredComponents 不能为空`，项目直接打不开。
  本项目主包仅 150KB（限制 2MB），按需注入收益可忽略，**不要再加**。已移除（提交 5ffa3c3）。
- **⚠️ `[渲染层错误] Listener added for a 'DOMNodeRemoved' mutation event` 是工具噪音，不要排查业务代码**（2026-09-24 确认）：
  Chromium 已移除 DOM Mutation Events（见 chromestatus.com/feature/5083947249172480），微信开发者工具的 WebView
  内部代码（热重载 / WXML 面板 / 基础库）仍在注册该事件，于是内核抛 `[Deprecation]` 警告。
  - 判定依据：本项目零第三方依赖（无 node_modules、无 echarts/f2），业务代码不含任何 `document.`/`addEventListener`；
    Taro 官方 issue #16421 也是同一种警告，同样来自框架内部。
  - 影响：**仅开发者工具控制台可见，真机预览与线上不会出现**，不影响功能、不影响上传。
  - 处理：**忽略**。它反而说明工具/基础库是新版。不要为此改配置或改代码。
- **⚠️ 切换 git 分支会把 `.workbuddy/memory/` 下部分文件从磁盘抹掉**（已发生两次：文件在两端分支树里都有，但 checkout 后磁盘副本消失，`git status` 显示 D）。
  - 每次 dev↔master 合并发布后必须检查，用 `git checkout -- .workbuddy/memory/` 即可恢复，并用 `git status --short .workbuddy/memory/` 确认输出为空。
