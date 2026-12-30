# 人生模拟器（Life Simulator）

以中国为背景、单机离线优先的竖屏文字卡牌人生模拟游戏。同一套选择，在不同年代、地域、家庭与个人积累下，产生可以看懂原因的不同结果。

## 仓库结构

- `docs/ideas/`：原始游戏构想与讨论记录（索引 `README.md`，模板 `_template.md`）
- `docs/specs/`：已确认的产品与玩法规格
- `docs/decisions/`：技术选型与架构决策（ADR）
- `packages/schema/`：核心数据契约与 Zod 校验（WorldEvent、Situation、Action、Outcome、LifeState、Ending、LifeRecord 等）
- `packages/engine/`：纯 TypeScript 模拟引擎（种子随机、月度推进、条件与效果、延迟回响、归因、回放、结局判定）
- `packages/content/`：YAML 内容源、编译脚本与编译后的类型化 JSON
- `apps/game/`：Taro + React 跨端界面（H5 / 微信小程序）
- `apps/mobile/`：Capacitor 独立应用外壳配置
- `tools/`：内容校验、批量模拟、长期平衡检查与端到端测试脚本

## 快速开始

```bash
pnpm install
pnpm build:content      # 编译 YAML 内容并校验
pnpm validate:content   # 内容完整性、来源、推演标注、可达性检查
pnpm simulate           # 批量模拟与平衡报告（1760 样本）
pnpm test               # 单元测试、黄金回放、内容测试
pnpm typecheck          # 内容编译 + 全仓 TypeScript 类型检查
pnpm --filter @lifegame/game dev:h5   # 启动 H5 开发服务器
pnpm --filter @lifegame/game build:h5 # 构建 H5（产物在 apps/game/dist）
pnpm --filter @lifegame/game build:weapp # 构建微信小程序（产物在 apps/game/dist-weapp）
pnpm run test:e2e:h5    # H5 端到端测试（需本机 Chrome，可用 CHROME_PATH 指定）
```

> 注意：`apps/game/src/index.html` 中的 `<script><%= htmlWebpackPlugin.options.script %></script>` 必须保持单行，已加入 `.prettierignore`；若被 Prettier 折成多行，Taro Vite 构建将不会注入入口脚本。

## 当前版本规模与实测指标（`1.0.0-v1`）

- 内容规模：80 张起点卡（10 出生年 × 8 城市）、80 个世界事件（历史事件附来源、4 个 2027 年后推演事件标注 `isProjection: true`）、120 个处境（8 命运卡 + 112 抉择）、262 个 Action、478 个 Outcome、500 条叙事变体、48 个结局。
- 静态校验：0 错误、0 警告，静态不可达处境 0、静态不可达结局 0。
- 批量模拟（1760 局，覆盖全部 80 个起点组合的男女样本）：平均寿命 85.78 岁，平均有效选择 30.67 次（25–35 次区间占比 88.7%），处境覆盖率 120/120（100%），48/48 结局全部自然触达，回放一致性抽样 20/20 通过。
- 测试与构建：`vitest` 15 项全部通过，`tsc` 类型检查通过，Taro H5 与微信小程序构建通过，H5 E2E 14 项流程断言全部通过。
- Android：Capacitor 7 原生工程可通过 `apps/mobile` 生成并打出 debug APK（详见 `apps/mobile/README.md`）。

## 规则速览

- 所有新构想必须写入 `docs/ideas/` 并单独提交（见 `AGENTS.md`）。
- 内容与代码分离：内容在 `packages/content/yaml/` 中维护，构建时用 Zod 校验并编译。
- 2026 年以前历史事件必须注明来源；2027 年以后内容必须标记 `isProjection: true`。

## v2 模式与转场视频说明

- 首页提供两个主入口：`生涯模式`（时代长卷 1900 上海、1978 武汉、1998 苏州三关，顺序解锁、每关 3 目标 3 成就）和 `自定义模式`（自定义起点五页签、推荐预设、字段锁定随机、我的预设管理）。自定义人生标注“自定义人生”，不计入生涯成就。
- 转场视频片库共 26 条（14 `choice_echo` + 6 `stage_enter` + 3 关开场/收尾），全部为 2.0 秒 720×1280 H.264/AAC MP4，含 4–10 字 SAPI 中文旁白、同源字幕、首帧海报与低码率省流版 `*_low.mp4`。
- 重新生成转场视频（构建阶段离线运行，运行时无 AI）：

  ```bash
  python tools/video-gen/generate_transition_videos.py
  pnpm build:content
  ```

  依赖本机 `ffmpeg` / `ffprobe`、Pillow、Windows SAPI 中文语音（优先 Microsoft Huihui Desktop，缺失自动回退）。
- 视频与字幕通过 Vite 自定义插件（`apps/game/config/transitions-plugin.ts`）同时支持 H5 dev 静态服务（含 HTTP Range 206）与构建时拷贝至 `apps/game/dist/transitions`。微信小程序构建不打包 MP4 进主包，真机需配置 HTTPS 远程视频域名；Capacitor 可直接通过 `cap sync` 随包内置。
- AI 按已确认决策本轮不实现，也不接入运行时模型；自定义配置、关卡目标与成就均通过受限声明式条件驱动，后续若引入 AI 仅作为构建期辅助生成 YAML 素材。
