# 项目长期记忆：微信打卡小程序（dakaijiyixia）

## 工作交付约定
- **每次完成功能后，必须给用户一份「上传描述」**：含建议版本号 + 可直接粘贴到微信开发者工具「上传」弹窗的「项目备注」文本。
- **微信开发者工具两套上传极易混淆，必须分别叮嘱**：
  1. 右上角「上传」按钮 = 只更新**小程序前端包**（pages/*、utils/*、components/* 走这条）
  2. 左侧目录**右键 `cloudfunctions/<函数名>` → 「上传并部署：云端安装依赖」** = 才更新**云函数**（凡改了 `cloudfunctions/*` 必单独叮嘱这一步，且要明确选带「上传并部署」字样的项，不是「上传」、不是「增量上传」）
  - 验证信号：云函数未部署时，前端拿到 undefined 字段 → 有兜底不崩但显示 0/从未；部署后变真实值。

## 项目关键事实
- appid：`wx0f8fca5ed3776079`；云环境：`cloudbase-d9gih624qc65c302f`；入口页 `pages/calendar`。
- 数据全在云开发数据库（checkins / tags），按 OpenID 绑定，跨设备/跨版本（体验版=正式版共用同一库）共享。
- **体验版白屏根因**：mp 后台「版本管理 → 体验版 → 修改页面路径」被设成 `pages/index/index`（项目无此页），改成 `pages/calendar/calendar` 解决。此配置在平台侧、不随重传更新。
- tabBar 用 6 个占位 PNG（`images/tab-*.png`），需用户替换为正式图标。
- GitHub 推送（私有仓 `NFTS9527/dakaijiyixia`）正常：`dev` 自动备份每次改动、`master` 仅用户说「发布」才合并；本机用内嵌 token 的 remote URL 可直推（无需手动）。
- **GitHub 连接会间歇性失败**（`Connection was reset` / `CONNECT tunnel failed 502`），未必真失败：判断依据是 push 输出里的 `old..new dev -> dev` 这行。失败时隔一会儿重试即可，勿改配置；失败时 `git status -sb` 会误显示 `[gone]`。
