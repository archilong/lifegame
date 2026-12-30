# 移动端返回与点击交互优化规格（Mobile Navigation UX Spec）

对应构想：`docs/ideas/2026-12-30-mobile-navigation-interaction.md`（已确认）。

## 1. 目标与范围

- 所有非首页页面在顶部固定 `PageHeader` 提供 44×44 CSS px 返回按钮，不再把返回放在内容流末尾。
- 建立统一返回服务，串联顶部返回按钮、Android Capacitor `backButton`（全面屏手势同通道）、微信原生返回确认与 H5 浏览器返回（`history.block` / `popstate`）。
- 返回优先级：已打开的遮罩/抽屉/视频/关卡详情 > 进行中的游戏退出确认与保存 > 普通页面 `navigateBack` > 栈深不足时回首页。
- 覆盖首页、开局页（`setup`）、游戏进行页（`play`）、结果页（`result`）、人生卡/关卡结算页（`lifecard`）、图鉴页（`collection`）、分享页（`share`）、自定义模式（`custom`）、时代长卷（`career`）、关卡详情（长卷内详情面板）与成就总览（新增 `achievements` 页面）。

## 2. 固定顶部栏 `PageHeader`

- `position: fixed; top: 0`，适配 `env(safe-area-inset-top)`，内容区顶部预留等量占位高度。
- 左侧返回按钮固定 `44PX × 44PX`（大写 `PX` 不被 Taro `pxtransform` 缩放，保证真机至少 44 CSS px），带 `role="button"`、`aria-label="返回"` 与 `data-testid="page-back-btn"`。
- 首页 `showBack=false`；二级页面统一显示返回按钮与页面标题，右侧可放不超过 44px 最小热区的快捷入口。
- H5 设置全局 `navigationStyle: "custom"`，关闭 Taro 自带 `#taro-navigation-bar`，避免双顶栏或绕过确认逻辑；微信小程序保持原生导航栏并补充各页 `navigationBarTitleText`，同时保留自定义顶部返回栏。

## 3. 统一返回服务与防抖

`navigation-service` 提供可单测的 `createBackController(driver)` 与运行时单例：

1. 450ms 内重复触发直接忽略，防止一次双击连退两层或连关弹窗后再退页面。
2. 有已注册的遮罩/抽屉/视频/关卡详情时，只关闭最上层遮罩。
3. 游戏进行页且人生尚未结束：弹出 `Taro.showModal`，标题“退出本局？”，文案说明进度已保存；确认后强制 `saveSession` 并 `reLaunch` 回首页；取消留在原局面。弹窗确认期间忽略重复返回。
4. 结果页（`result`）：返回首页，不回到已结束的选择页。
5. 其余二级页面（含人生卡、图鉴、分享、成就、自定义、时代长卷）：`stackDepth > 1` 时 `navigateBack({ delta: 1 })`；直接深链打开（`stackDepth <= 1`）时 `reLaunch` 回首页。
6. 首页系统返回：2000ms 内第二次返回，原生 Capacitor 调用 `App.exitApp()`，H5 放行浏览器回退；首次返回提示“再按一次退出”。

## 4. 平台接入

- **Capacitor / Android**：仅在原生环境（`Capacitor.isNativePlatform()`）注册 `App.addListener("backButton")`，全面屏手势与物理返回键都走 Android `backButton` 同一入口。`apps/mobile` 同步安装 `@capacitor/app`，保证 `cap sync android` 后原生插件进入 `MainActivity` 桥。
- **H5**：采用按需挂载的 Taro 底层 `history.block`：仅在游戏进行页、结果页、深链栈深为 1 或存在打开遮罩时挂载 blocker，普通二级页面不挂 blocker 而由 Taro 原生处理 `POP`（避免多步回滚导致页面栈错位）。拦截时由 `backController` 关闭遮罩、弹出退出确认（取消则 URL 与当前局面均保持不变）或回首页；放行时先移除 blocker 再 `tx.retry()`，120ms 后按当时页面状态重新计算是否需要挂载。提供 `window.__lifegameSystemBack()` 测试钩子供原生 WebView 联调与 E2E 使用。
- **微信**：`play` 页面对未结束人生调用 `Taro.enableAlertBeforeUnload({ message: "退出本局？进度已保存" })`，离开页面或结束后 `disableAlertBeforeUnload`；右上角胶囊与侧边返回手势由微信原生处理，进度在选择与推进时已实时写入本地存储。

## 5. 前进跳转与替换规范

- 从首页进入生涯、自定义、开局、图鉴、成就均使用 `navigateTo`（加 350ms 防连点锁），保证 `navigateBack` 能回到来源页。
- 开局完成进入 `play`、关卡结算进入人生卡使用 `redirectTo` 替换已结束的中间步骤。
- 人生卡“查看图鉴”“生成分享长图”使用 `navigateTo`，从分享返回可直接回到人生卡。

## 6. 热区、底部操作栏与状态保持

- 所有按钮、选项卡、标签选择、返回按钮、关闭按钮最小高度 `44PX`，点击容器整体响应；补齐 `:active` / `hover-class` 按下态与 `.btn-disabled` 禁用态；开局/开始关卡加防重复提交锁。
- 新增 `BottomActionBar`：`position: fixed; bottom: 0`，适配 `env(safe-area-inset-bottom)`，页面正文底部增加等量留白（含安全区），不遮挡正文。各页主操作（开局、开始关卡、开始自定义人生、分享下载、下一关/分享入口）放入底部固定操作栏。
- 移除图鉴页、分享页底部的“返回”文字按钮；人生卡页“返回时代长卷”改名为模式入口“回到时代长卷”并配合顶部返回。
- 滚动位置：离开页面时记录 `window.scrollY`，返回显示时恢复。
- 表单与筛选状态：自定义页草稿（含当前页签、锁定字段、已选配置）与开局页配置持久化到本地存储，主动点“重置”才清空；图鉴页记住上次页签，并正确消费首页“历史回看”写入的标记直接打开“人生档案”页签。

## 7. 验收与测试

- 单元测试覆盖返回服务：遮罩优先、游戏确认取消/确认保存、防抖、深链回首页、结果页回首页、首页双击退出。
- H5 E2E 覆盖：顶部返回按钮持续可见、底部无重复返回、滚动恢复、图鉴页签保留、抽屉/视频优先关闭、浏览器 `goBack` 拦截、深链直接打开回退首页、热区尺寸 >= 44 CSS px、新增成就页往返。
- 阶段检查：`pnpm typecheck`、`pnpm test`、`pnpm validate:content`、`pnpm test:e2e:h5`、`build:weapp`、`cap sync android`（并尽可能验证 `assembleDebug`）。
