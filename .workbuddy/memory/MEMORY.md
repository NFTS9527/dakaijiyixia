# 项目长期记忆：微信打卡小程序（dakaijiyixia）

## 工作交付约定
- **每次完成功能后，必须给用户一份「上传描述」**：含建议版本号 + 可直接粘贴到微信开发者工具「上传」弹窗的「项目备注」文本。
- **每一次回复都要在开头或结尾附带「当前版本号 + 项目备注」**（用户 2026-09-24 明确要求），不要只在"完成功能时"才给。
- **版本号由用户指定，不要自作主张递增**。2026-09-24 用户要求**重置为 1.2.1**（此前内部计到 v1.7.0/v1.8.0，作废，以用户给的为准）。下次若用户未说，沿用上次版本号并询问是否递增。
- **微信开发者工具两套上传极易混淆，必须分别叮嘱**：
  1. 右上角「上传」按钮 = 只更新**小程序前端包**（pages/*、utils/*、components/* 走这条）
  2. 左侧目录**右键 `cloudfunctions/<函数名>` → 「上传并部署：云端安装依赖」** = 才更新**云函数**（凡改了 `cloudfunctions/*` 必单独叮嘱这一步，且要明确选带「上传并部署」字样的项，不是「上传」、不是「增量上传」）
  - 验证信号：云函数未部署时，前端拿到 undefined 字段 → 有兜底不崩但显示 0/从未；部署后变真实值。

## 主题风格（用户已定，视觉方案必须服从，2026-10-06 确立）
- **微信绿 `#07c160` + 留白**。这是项目已确立的视觉主题，任何新视觉元素都要先对上它。
- ⚠️ **曾踩的坑：单色线性图标被否**。做了一套 34 枚纯黑线性图标（描边 1.8，24 网格），
  用户实机评价「一整团黑乎乎，太丑」——**纯黑线条与微信绿 + 留白冲突**。
  「纯黑 + 外轮廓」本身是好的扁平化语言，但脱离主题单独看成立、放进本项目就是脏色块。
  **教训：视觉方案必须匹配项目已确立的主题，不能孤立评估。**
  若将来再做图标，**必须用主题绿而非纯黑**，且要先小范围验证再铺开。
- emoji 图标保留（彩色柔和，与主题协调）。已知代价：不同系统 emoji 画风不一，
  用户已接受这个取舍，不必反复提议改造。

## 图标体系现状（2026-10-06 定稿：回退 emoji）
- 标签图标 = **emoji**（73 个，见 `pages/tags/tags.js` 的 `ICONS`）。
- `utils/icons.js` 是**兼容层**，由线性图标方案遗留下来，务必保留：
  导出 `emojiOf(key)`，把 emoji 和图标名（如 'dumbbell'）双向解析。
  线性图标那期间新建的标签可能存了图标名，没有这层解析，界面会露出英文字。
  **以后再换图标体系：改这张表 + 各处渲染即可，仍不必动数据库。**
- 图标生成工具全在 `.workbuddy/`（不进包，可随时重出）：
  `gen_line_icons.py`（迷你 SVG 路径描边器）、`icons_data.py`（path 单一数据源）、
  `gen_icons.py`（产出 PNG + 映射表）。
- 两个验证工具（下次做图标务必先用它们，别再只看大图）：
  `show_actual.py` 渲染到「实际显示像素」再放大（这次翻车的直接教训）；
  `check_density.py` 在 20px 尺度量不透明占比与最大连通块。
- **图标设计真正的铁律**：糊不糊取决于 **描边宽 / 图形尺寸** 这个比值，不是描边绝对值。
  Material Design 标准 = 2/20 = 10%。第一版做到 22.5% 必糊，第二版做到 8.3% 清晰但显弱。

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
