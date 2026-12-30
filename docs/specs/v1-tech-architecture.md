# 首版技术架构规格（v1 Tech Architecture）

## 1. 技术栈与版本约束

- 包管理：pnpm workspace（Node ≥ 20，TypeScript 5.8）。
- 模拟核心：纯 TypeScript，零运行时 DOM 依赖。
  - `@lifegame/schema`：Zod 数据契约与编译期类型导出。
  - `@lifegame/engine`：纯 TypeScript 模拟引擎（自带确定性 PRNG `mulberry32`，不使用 `Math.random`）。
  - `@lifegame/content`：YAML 源文件、Node 端编译脚本（输出 `dist/compiled-content.json` 并提供 TS 入口加载编译产物）。
- 跨端 UI：`apps/game` 使用 Taro 4.3.3 + React 18 + Vite 4（Taro `vite-runner` peer 要求 Vite ^4）。同构构建 `h5` 与 `weapp`。
- 移动端外壳：`apps/mobile` 使用 Capacitor 封装 `apps/game/dist` 的 H5 产物。
- 测试：Vitest（单元测试、黄金回放、内容校验、批量模拟、工具链测试）；H5 端到端测试使用 Playwright（若浏览器二进制受环境限制无法安装则记录到 `docs/` 并提供替代的全流程集成测试）。

## 2. 目录与包依赖方向

`packages/schema` <-- `packages/engine` <-- `packages/content` <-- `apps/game`，`tools` 同时依赖前三者。

- `packages/schema` 不依赖其他内部包。
- `packages/engine` 只依赖 `schema`，不直接读取文件系统或网络；内容通过参数注入（编译后的 JSON），方便离线缓存与版本绑定。
- `apps/game` 引用 `@lifegame/content` 编译出的静态 JSON（内联打包，保证离线可用）。

## 3. 本地存储与分享长图

- 存档接口抽象为 `StorageAdapter`（H5 用 localStorage，小程序用 Taro storage API，Node 测试用内存 Map 适配）。
- 键名：`lifegame:save:v1`（当前人生）、`lifegame:collection:v1`（图鉴与历史人生卡列表）。
- 分享长图：H5 端用 Canvas 2D 原生绘制竖版人生卡长图并导出 PNG 下载，零外部依赖、离线可用。

## 4. 视觉风格

年代档案编辑设计风格：米色旧纸底色（`#f3ecdc`）、墨色正文（`#26221c`）、朱砂印章红（`#9e2b25`）、档案蓝灰（`#3f5566`），衬线标题字体栈，卡片带细边框、编号、票根与印章元素；竖屏单拇指操作，主操作按钮集中在屏幕下半部。

## 5. 外部依赖与后续待办记录

- Capacitor Android/iOS 原生打包需要 JDK、Android SDK / Xcode；本轮提供 `apps/mobile` 配置与同步脚本，原生工具链缺失情况记录到文档。
- 微信小程序真机预览需要 AppID；本轮保证 `build:weapp` 编译通过。
