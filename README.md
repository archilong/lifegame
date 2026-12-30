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
pnpm simulate           # 批量模拟与平衡报告
pnpm test               # 单元测试、黄金回放、内容测试
pnpm --filter @lifegame/game dev:h5   # 启动 H5 开发服务器
pnpm --filter @lifegame/game build:h5 # 构建 H5（产物在 apps/game/dist）
```

## 规则速览

- 所有新构想必须写入 `docs/ideas/` 并单独提交（见 `AGENTS.md`）。
- 内容与代码分离：内容在 `packages/content/yaml/` 中维护，构建时用 Zod 校验并编译。
- 2026 年以前历史事件必须注明来源；2027 年以后内容必须标记 `isProjection: true`。
