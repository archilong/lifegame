# 人生模拟器（Life Simulator · v4）

以中国百年年代为背景、离线优先、9:16 单手竖屏沉浸舞台式**命运博弈与时代对照人生模拟游戏**。

玩家不只在阅读剧情与点选分支，更需要**读懂未来五年的时代风向、通过「流年筹谋」分配光阴、在关键十字路口切换「藏锋 / 顺势 / 咬牙押注」姿态博弈命运天平、凝聚 16 枚时代「人生信物」形成协同构筑**，并在三大时代卷（民国烽烟 / 岁月长河 / 智纪推演）的 **9 大时代试炼关卡** 与 **自由命运对照沙盒** 中走出截然不同的人生归宿。

## v4 核心玩法亮点（`v0.1.0`）

- **命运天平与三态抉择姿态**：每局携带「破局筹码」，抉择前可实时切换**藏锋守拙**（减损 40% 且护亲友羁绊）、**顺势而为**、**🔥 咬牙押注**（耗 1 筹码大幅提升大成胜算并放大收益 +35%），所有选项动态展示实时胜算与信物共鸣。
- **流年筹谋与时代风向雷达**：每 2 幕插入一拍单手策略抉择——预报未来 5 年的真实历史或 2027+ 推演大事件，在**灯下苦读 / 攒钱谋生 / 走亲访友 / 调养蓄势（回筹码）**之间主动布局。
- **16 枚时代「人生信物」构筑**：红木旧算盘、泛黄借书证、母亲的旧棉袄（危机护心气护盾）、破局金印、手稿樟木箱、算力协作密钥、绿道盖碗茶杯等跨时代信物，真实改写结算势能与结果并收入岁月图鉴。
- **时代闯关 · 命运试炼（3 章 9 关 × 27 枚朱砂星印）**：严格绑定三大零穿帮 `EraPack`（1912 上海 / 1926 北平 / 1962 沈阳 / 1978 武汉 / 1988 成都 / 1998 苏州 / 2027 上海 & 成都推演），低挫败底线过关 + 三星破局 + 分岔口时光回溯冲三星。
- **沉浸式 9:16 竖屏视听与离线神经配音**：578 条离线微软中文神经网络多角色配音、10 套 Web Audio 柔音钢琴/弦乐年代配乐（自动 Audio Ducking）、多层次交互微音效、2–4 位会变老牵动抉择的活人关键人物与三维度组合式终局肖像。

## 仓库结构

- `docs/ideas/`：原始游戏构想与讨论记录（索引 `README.md`，模板 `_template.md`）
- `docs/specs/`：已确认的产品与玩法规格（含 `v3-product-prd.md`、`v4-creative-gameplay-spec.md`）
- `docs/devlogs/`：各阶段研发日志与验收记录
- `packages/schema/`：核心数据契约与 Zod 声明式校验（零 `eval`）
- `packages/engine/`：纯 TypeScript 确定性模拟引擎（零 DOM、显式种子、命运天平、流年筹谋、信物、时代试炼、回放与分岔口回溯）
- `packages/content/`：YAML 内容源、零穿帮禁用词与史实/推演静态校验编译器
- `apps/game/`：Taro + React 9:16 竖屏跨端界面（H5 / Android Capacitor）
- `apps/mobile/`：Capacitor Android 原生工程与 GitHub Releases 自动更新插件
- `tools/`：内容校验、批量模拟、神经配音批处理与 Playwright 竖屏 E2E 脚本

## 快速开始

```bash
pnpm install
pnpm build:content               # 编译 YAML 内容并执行零穿帮/史实静态校验
pnpm validate:content            # 深度内容完整性、史实来源、2027+ 推演标注与可达性校验
pnpm test                        # 全仓单元测试、黄金回放、9 大时代试炼全自动可达性模拟
pnpm typecheck                   # 内容编译 + 全仓 TypeScript 类型检查
pnpm --filter @lifegame/game dev:h5    # 启动 H5 开发服务器（支持桌面快捷键 Space/1-4/QWE）
pnpm --filter @lifegame/game build:h5  # 构建生产 H5（产物在 apps/game/dist）
npx tsx tools/src/e2e-v3-portrait.ts   # 运行 9:16 手机竖屏 Playwright E2E 截图验收
```

> 注意：`apps/game/src/index.html` 中的 `<script><%= htmlWebpackPlugin.options.script %></script>` 必须保持单行（已配置在 `.prettierignore`）。

## 工程与内容红线

- 引擎与 Schema 严禁依赖 DOM / 网络 API，严禁调用 `Math.random()` 或 `eval`，保证相同起点、种子、姿态与流年筹谋序列 100% 确定性复现。
- 2026 年及以前历史事件必须注明可核查 `sources`，仅有年份资料不得虚构具体月日；2027 年及以后推演内容必须显式标注 `isProjection: true`。
- 推送 `v*.*.*` 标签（与 `apps/game/src/version.ts` 一致）将自动触发 `.github/workflows/release-android.yml` 跑全量校验并构建签名 Android APK 发布至 GitHub Releases。
