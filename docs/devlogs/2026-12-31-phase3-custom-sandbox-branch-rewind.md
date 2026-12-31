# 开发日志 · 2026-12-31（Phase 3：真·自定义沙盒、关键分岔口重来与命运分享码）

## 本阶段目标

落地 PRD Phase 3 的三大核心深度重玩能力：
1. **真·自定义沙盒**：玩家自定义出生年份、全 8 城出身、家底、父母职业与家风态度、童年性格底色，真正接入 `KeyPerson` 关键人物系统与 `era-1978-2026` 50 幕故事弧引擎（不再是静态初始数值表）。
2. **关键分岔口重来（Branch Rewind）**：基于确定性种子引擎，支持从终局人生卡的「三枚命运转折」或局内岁月手账「前情回看」精准倒流回任意抉择分岔口重新选择，改写后续人生。
3. **命运分享码（Fate Code）**：支持一键复制标准局（`LG3...`）或自定义局（`LS2...`）的命运基因码，粘贴即可用完全相同的起点、父母设定与随机种子同手牌挑战。

---

## 完成清单

### 1. 引擎层能力（零 DOM、100% 确定性）
- [custom-life.ts](file:///d:/desk/code/lifegame/packages/engine/src/custom-life.ts)：
  - `createCustomLife` 支持传入 `eraPackId`（或通过 `era:era-1978-2026` 标签自动绑定），并把自定义家庭成员（父亲/母亲职业、亲密度、支持度、在世状态、求学态度）同步写入 `state.people`；
  - 新增 `encodeFateCode` / `decodeFateCode`，统一兼容 `LG3` 标准命运码与 `LS2` 自定义分享码。
- [engine.ts](file:///d:/desk/code/lifegame/packages/engine/src/engine.ts)：
  - 新增 `rewindToChoice(content, source, targetNonFateIndex)` 与 `findChoiceIndexByMonth(session, monthStr)`，精准重放前序选择并停在目标分岔口处境。
- [era-pack.test.ts](file:///d:/desk/code/lifegame/packages/engine/test/era-pack.test.ts)：新增沈阳/成都跑通、分岔口重来精准一致、命运码往返编解码与自定义父母同步至 `KeyPerson` 的单元测试。

### 2. 竖屏交互界面
- [setup/index.tsx](file:///d:/desk/code/lifegame/apps/game/src/pages/setup/index.tsx)：顶部 3 栏切换（`武汉×苏州` / `沈阳×成都` / `✦ 自定义`），在自定义页提供全 8 城、年份、家底、父母职业、家风态度、童年性格底色与「粘贴命运代码」载入入口。
- [lifecard/index.tsx](file:///d:/desk/code/lifegame/apps/game/src/pages/lifecard/index.tsx)：三枚命运转折每条新增 **「↺ 从此重选」** 按钮；底部操作栏新增 **「复制命运码」** 一键复制。
- [ArchiveJournalModal.tsx](file:///d:/desk/code/lifegame/apps/game/src/components/ArchiveJournalModal.tsx) & [play/index.tsx](file:///d:/desk/code/lifegame/apps/game/src/pages/play/index.tsx)：局内手账「前情回看」支持点击任意历史抉择 **「↺ 重选」** 立即回溯舞台。
