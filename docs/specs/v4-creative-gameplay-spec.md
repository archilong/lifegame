---
title: 人生模拟器 v4 · 创意玩法全面革新与时代试炼技术规格
version: v4.0
date: 2027-01-02
status: 已实现（v0.1.0）
source_idea: docs/ideas/2027-01-02-creative-gameplay-overhaul.md
---

# 人生模拟器 v4 · 创意玩法全面革新与时代试炼技术规格

## 1. 架构总览

v4 在严格保留「纯 TS 零 DOM 引擎 + 显式确定性种子 + Zod 声明式条件 + 零穿帮 Era Pack + 离线神经语音与年代配乐」工程地基之上，构建四位一体的主动策略玩法闭环：

```text
[读时代风向] ──▶ [流年筹谋：苦读/谋生/结缘/调养回筹码]
      ▲                                      │
      │                                      ▼
[获得信物 & 闯关星印] ◀── [命运天平落印 & 浮动反馈] ◀── [抉择姿态：藏锋 / 顺势 / 押注破釜]
```

所有新增机制均为纯确定性规则，支持完整序列化、`replay()` 复现与 `rewindToChoice()` 分岔口倒流。

---

## 2. Schema 契约升级（`packages/schema`）

1. **修复 2027 未来卷存档缺陷**：`LifeInputSchema.birthYear` 范围由 `1900..2020` 扩展至 `1500..2300`。
2. **抉择姿态（`ResolveStanceSchema`）**：`"steady" | "all_in" | "hedge"`；记录在 `ChoiceRecord.stance`（默认 `"steady"`，兼容历史存档）。
3. **流年筹谋（`LifeFocusIdSchema` & `FocusRecordSchema`）**：
   - `LifeFocusId`: `"study" | "hustle" | "bonds" | "rest"`；
   - `FocusRecord`: `{ monthIndex, age, focusId, afterChoiceCount }`；写入 `LifeSession.focusRecords`（默认 `[]`），保证回放与回溯完全复现。
4. **人生信物与破局筹码**：
   - `LifeState` 增量字段（全带安全默认值，兼容旧存档）：
     - `resolveChips: number`（默认 `2`，上限由 `maxResolveChips` 控制，默认 `3`）；
     - `maxResolveChips: number`（默认 `3`）；
     - `relicIds: string[]`（默认 `[]`）；
     - `relicOneShotUsed: string[]`（记录一次性护盾类信物是否触发，默认 `[]`）；
     - `trialId?: string`（若为时代试炼局，对应 `EraTrial.id`）；
     - `trialRewindsUsed: number`（默认 `0`）；
     - `trialUnlockedStarIds: string[]`（局内实时点亮的星印 ID，默认 `[]`）。
5. **结果增强（`ResolutionResult`）**：
   - `stance?: ResolveStance`
   - `triggeredRelics?: Array<{ id: string; name: string; seal: string; effectNote: string }>`
   - `newlyEarnedRelicIds?: string[]`
   - `newlyUnlockedStarIds?: string[]`
   - `peopleDelta?: Array<{ id: string; name: string; role: string; bondDelta: number }>`
6. **时代试炼（`EraTrialSchema` / `TrialChapterSchema` / `ChallengeProgressSchema`）**：
   - 独立于旧版 v1 `careerLevels`（不破坏任何既有测试与视频清单），新增 `ContentBundle.trialChapters` 与 `ContentBundle.eraTrials`。
   - 每个 `EraTrial` 必须声明 `eraPackId`、`featuredStartId`、`bgAsset`、`difficulty`、`rewindLimit`、`clearConditions` 与 3 枚 `starTargets`（`core` / `balance` / `hidden`），全部条件严格复用受限 `ConditionSchema`。

---

## 3. 引擎四大新模块（`packages/engine`）

### 3.1 抉择姿态与动态胜算透视（`attribution.ts` & `engine.ts`）

- `getCurrentChoices(session, content, stance?)` 为每个可选行动计算实时 `ChoiceOddsPreview`：
  - `momentum`: 综合时代、地方、家庭、个人积累、生效信物与当前姿态的势能分；
  - `label`: `"胜算极高" | "略占上风" | "势均力敌" | "险中求胜" | "孤注一掷"`；
  - `tone`: `"great" | "good" | "even" | "risky" | "dire"`；
  - `focusAttrs`: 该行动涉及的核心属性标签（如 `["学识", "家底"]`）；
  - `activeRelicNames`: 此次抉择将协同生效的信物名称列表；
  - `stanceEffectNote`: 当前姿态下的简明战术说明。
- `choose(session, content, actionId, stance = "steady")`：
  - **`all_in`（咬牙押注）**：需 `resolveChips >= 1`，消耗 1 筹码并附加 `-3 health`（若健康 ≤ 15 则免扣健康以防暴毙）；结算时势能 `+4.5`（显著提升 `triumph`/`smooth` 权重、压制 `costly`），正向收益放大 `×1.35`；若仍落入 `costly` 则额外 `-4 spirit` 反噬；若赢得 `triumph` 则触发「破局金印」解锁条件。
  - **`hedge`（藏锋守拙）**：不耗筹码；所有负向属性损失减轻 `40%`，保护关键人物羁绊不受负向冲击，但正向峰值收益封顶为 `×0.78`。
  - **`steady`（顺势而为）**：标准结算。

### 3.2 人生信物系统（`packages/engine/src/relics.ts`）

内置 16 枚时代真实信物（跨三时代卷），每次抉择与流年筹谋后自动评估声明式获得条件，单局不重复获得且全程可查：
- 商贸/家底系：`relic_abacus`（红木旧算盘）、`relic_south_ticket`（南下硬座车票）、`relic_workshop_badge`（车间油污工作证）
- 学识/风骨系：`relic_library_card`（泛黄借书证）、`relic_manuscript_box`（手稿樟木箱）、`relic_fountain_pen`（旧钢笔与日记本）
- 人情/家门系：`relic_mother_coat`（母亲的旧棉袄，含一次危机护心气护盾）、`relic_friend_card`（江湖人情帖）、`relic_family_photo`（泛黄全家福）
- 韧性/搏命系：`relic_thermos`（老式保温杯，减缓晚年健康衰减）、`relic_gambit_seal`（破局金印，+1 筹码上限与押注势能）、`relic_calloused_hands`（老茧与图纸）
- 民国专属：`relic_press_type`（铅字校对章）、`relic_silver_dollar`（压箱银元）
- 2027 未来专属：`relic_compute_key`（算力协作密钥）、`relic_teacup_greenway`（绿道盖碗茶杯）

### 3.3 流年筹谋与时代风向（`packages/engine/src/focus.ts`）

- `getUpcomingEraForecast(session, content)`：扫描当前年份起未来 5 年内的 `WorldEvent`（严格遵守 `projectionsEnabled` 与地域/全国范围），提炼 1–2 条时代风向预告与策略建议。
- `applyLifeFocus(session, content, focusId)`：
  - `study`（灯下苦读）：`+6 knowledge, +2 spirit, -2 health`
  - `hustle`（攒钱谋生）：`+7 wealth, +2 network, -2 spirit`
  - `bonds`（走亲访友）：`+6 network, +6 family`，所有在世 `KeyPerson` 羁绊 `+6`
  - `rest`（调养蓄势）：`+8 health, +6 spirit`，回复 `+1 resolveChips`（至 `maxResolveChips`）
  - 完整记录进 `session.focusRecords` 与 `session.history`，`replay()` 和 `rewindToChoice()` 会在对应 `choiceCount` 精确重放每一次筹谋！

### 3.4 时代闯关引擎（`packages/engine/src/challenge.ts`）

- `createTrialLife(content, trialId, opts?)`：严格绑定 `trial.eraPackId` 与 `trial.featuredStartId`，通过 `createCustomLife` 同步父母与起点设定，注入 `state.trialId` 与 `resolveChips`。
- `evaluateTrialProgress(session, content)`：实时校验 `clearConditions` 与 3 枚 `starTargets`，返回最新点亮星印、全量达成明细及终局 `TrialSettlement`。
- `rewindToChoice` 完整透传 `trialId`、递增 `trialRewindsUsed` 并精确重放该节点之前的全部 `stance` 与 `focusRecords`。

---

## 4. 跨时代体验修复（`people.ts` / `portrait.ts` / `custom-life.ts`）

- `people.ts`：补全沈阳铁西、成都街巷、1912 上海石库门、1926 北平胡同、2027 上海滨江、2027 成都慢城专属父母姓名与时代职业，杜绝所有城市共用武汉/苏州人设的问题。
- `portrait.ts`：新增民国卷与未来推演卷专属人生主轴（如《十里洋场商脉客》《青砖胡同守墨人》《算力潮头编排师》《百岁慢城守望者》）及对应时代注脚。
- `custom-life.ts`：修复 `era:<id>` 标签识别逻辑，支持全部三大 Era Pack 正确载入 `LS2` 分享码。

---

## 5. 前端交互与页面规格（`apps/game`）

1. **首页（`pages/index`）**：双主按钮（朱砂主钮「时代闯关 · 命运试炼」含当前关卡与星印进度 + 鎏金次钮「自由命运对照」），继续未完人生显示模式徽标，下方保留岁月图鉴与声音设置。
2. **时代闯关页（`pages/campaign`）**：9:16 竖屏 3 章切换 + 9 关氛围卷宗卡 + 三枚朱砂星印状态 + 弹窗展示出身、3 项星印目标、固定/换运种子开关与「接下这份命运」按钮。
3. **主舞台（`pages/play`）**：
   - 顶部 HUD + 紧凑「生命脉搏条（六维微条 + 破局筹码 + 信物徽章）」+ 活跃「时代风向条」+ 试炼模式 `[★ X/3]` 目标胶囊；
   - 抉择态提供三态姿态切换条 + 动态胜算徽标；
   - 选完呈现「命运天平五档落印 + 浮动数值/羁绊胶囊 + 生效信物高光」；
   - 每 2 幕触发一次单手「流年筹谋」卡片（含未来 5 年历史风向预告）；
   - 获得新信物或点亮星印时弹出 2.4 秒非阻塞金边提示横幅；
   - 桌面键盘快捷键：`Space/Enter` 推进，`1-4` 抉择，`Q/W/E` 切换姿态。
4. **终局档案卡（`pages/lifecard`）**：新增试炼三星结算栏、未点亮星印复盘策略、本局所获人生信物展柜、「↺ 回溯分岔口冲三星」与「开启下一关 →」。
5. **岁月图鉴（`pages/collection`）**：新增第 4 页签「信物图鉴（16 枚）」与试炼印记联动。
