# ADR 0001：Monorepo 分包与纯引擎架构

- 日期：2026-12-30
- 状态：已接受

## 背景

游戏要求相同种子与选择序列完全复现、离线优先、跨 H5 / 微信小程序 / Android / iOS 运行，同时内容需经过严格校验后编译为 JSON。

## 决策

1. 使用 pnpm workspace + TypeScript project references 管理 `packages/schema`、`packages/engine`、`packages/content`、`apps/game`、`tools`。
2. 引擎不持有全局随机状态，所有随机数来自可序列化的 PRNG 状态（`rngState` 整数），每次抽样确定性更新状态。
3. 引擎对外 API（`createLife`、`advanceToNextChoice`、`choose`、`finishLife`、`replay`）操作可结构化克隆的会话对象（`LifeSession`），内部显式传递 session 推进，序列化 session 即完整存档。
4. 内容条件与效果采用 Zod discriminated union 校验的声明式 JSON DSL，严禁脚本字符串与 `eval`。
5. Taro 4.3.3 的 Vite runner 声明 peer `vite: ^4`，故 H5/小程序构建使用 Vite `^4.5.14` + `@vitejs/plugin-react` `^4`。

## 后果

- 黄金回放与存档续玩测试只需对比 JSON 快照即可验证一致性。
- YAML 内容改错会在编译或 `validate:content` 阶段直接报错，而不是运行到一半崩溃。
