---
title: Phase 1 全面重构开发日志（v3 PRD 落地 + APP 图标与 16:9 舞台）
date: 2026-12-31
prd_ref: docs/specs/v3-product-prd.md
status: Phase 1 第一步核心框架、内容切片、APP 图标与 16:9 横屏舞台已全部落地并通过验收
---

# 开发日志：v3 全面重构（Phase 1 第一步）

## 1. 本次改造总览

依据最新定稿总纲 [v3-product-prd.md](../specs/v3-product-prd.md)，完成了从旧版“竖屏表单 + 黑屏几何视频弹窗”到新版“**全局 16:9 横屏视觉舞台 + 逐句对话/自动连播 + 故事弧与关键人物 + 时代胶囊对照实验**”的全面重构，并同步设计落盘了游戏 APP 图标及 4 张 16:9 年代舞台艺术底图。

---

## 2. 本次核心交付清单

### 2.1 游戏 APP 图标与 16:9 舞台美术资产
- **游戏 APP 图标（现代极简文字版，1024×1024 方形 + 全套 Android 自适应图标）**：
  - 源文件：`assets/app-icon/app-icon-1024.jpg`
  - 前端引用：`apps/game/public/app-icon.jpg`（已接入 `index.html` favicon / `apple-touch-icon` 与首页品牌徽标）
  - Android 启动图标：已同步生成并替换 `apps/mobile/android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher*.png` 及 `#19222B` 自适应底色
  - 设计立意：去复古化，采用深邃曜石蓝灰渐变与右下角克制暖红微光，居中以现代粗黑无衬线字体呈现「人生」二字及纤细朱红下划线，现代感强、桌面辨识度极高。
- **Android 原生强制横屏与热更新发布**：
  - `AndroidManifest.xml` 已为 `MainActivity` 锁定 `android:screenOrientation="sensorLandscape"`
  - 版本号升级至 `v2.0.0`（`APP_VERSION_CODE = 3`），首页设置弹窗继续挂载 `UpdateSettingsCard`，推送标签 `v2.0.0` 触发 GitHub Actions 自动签名打包并发布 `lifegame.apk` 与 `update.json`，旧版安装包可直接检查更新并覆盖升级。
- **Phase 1 `card_stage` 16:9 舞台艺术底图**（存放于 `apps/game/public/stage/`）：
  - `wuhan-1978-courtyard.jpg`：1978 武汉国企红砖家属院与远景长江大桥
  - `suzhou-1998-canal.jpg`：1998 苏州水巷暮色与远景工业园区灯火
  - `era-street-evening.jpg`：90–10 年代雨后老街书店与灯火夜市
  - `era-home-sunset.jpg`：老屋窗畔黄昏餐桌与家庭对话场景

### 2.2 Schema 与纯引擎增量演进（保持零 DOM 与 100% 确定性回放）
- **`packages/schema/src/index.ts`**：
  - 新增 `EraPack` / `EraFeaturedStart` / `EraForbiddenTerm`（时代胶囊与防穿帮词表）
  - 新增 `KeyPerson` / `PersonBondTier` / `PersonUpdate`（2–4 位活人关键人物及羁绊档位）
  - 新增条件算子 `personAlive`、`personBondGte`、`personHasStatus`、`eraPackIs`
  - 扩展 `DelayedEffectSpec.triggerSituationId`（支持未来 N 个月后高优触发专属因果处境）
  - 新增统一视觉舞台协议 `StageVisual`（支持 `card_stage` 与 Phase 2 `realistic_video` 热切换）与 `StageBeat`
  - 新增 `PortraitEnding`（主轴归宿 × 关系底色 × 动态时代注脚）与 `ResolutionResult.topStamps`
- **`packages/engine/src/`**：
  - 新增 `people.ts`：按城市与年代生成父母初始人物、逐年自然衰老/退休/离世演进、`updatePeople` 实时增改人物
  - 新增 `portrait.ts`：12 种核心人生主轴 × 5 种关系底色 × 动态五类归因时代注脚生成
  - 升级 `attribution.ts`：`computeOutcomeWeightMultiplier` 让五类归因真实偏移结果档位权重（`triumph` / `smooth` / `scraping` / `costly` / `twist`），并生成当屏前 2–3 枚归因印章 `buildTopAttributionStamps`
  - 升级 `engine.ts`：
    - 接入 Era Pack 严格隔离（彻底杜绝跨时代串池穿帮）
    - 取消 Era Pack 模式下的 32 个月硬冷却，改用 `getDynamicMinChoiceGap(age)` 分阶段动态时间流速
    - 优先调度 `pendingSituationQueue` 延迟因果预约处境
    - 清除 `getCurrentChoices` 中误导性的“约需投入 32 个月精力”文案
  - 新增单测 `packages/engine/test/era-pack.test.ts` 验证 `1978·武汉` 与 `1998·苏州` 完整人生模拟、关键人物、印章、组合式肖像结局及 100% 确定性回放。

### 2.3 Phase 1 标杆时代胶囊与零穿帮校验
- **`packages/content/yaml/eras/era-1978-2026/`**：
  - `meta.yaml`：锁定 Phase 1 标杆对照组 **`1978·武汉`** vs **`1998·苏州`**，内置开篇 3 拍入场演出脚本与 9 条年代禁用词规则
  - `arc-study-youth.yaml`、`arc-migration-era.yaml`、`arc-family-love.yaml`、`arc-contrast-moments.yaml`：首批 25 个零穿帮高两难时代专属处境（含 71 个选项、91 个分级结果），覆盖 5 条故事弧（求学与出路、离乡与扎根、家庭与亲情、时代风口、情感与伴侣）及延迟因果处境 `ep_delayed_friend_loan`（发小深夜借钱回响）
- **`packages/content/src/compiler.ts` & `tools/src/validator.ts`**：
  - 接入 `eraPacks` 编译与**时代禁用词静态扫描**（自动比对处境最早可触发年份与禁用词 `minYear`）
  - 校验 `triggerSituationId` 引用完整性

### 2.4 全局 16:9 横屏前端重塑（`apps/game`）
- **视觉与交互基座**：
  - `src/app.css`：全新 16:9 电影画幅样式系统（零垂直滚动、刘海安全区 `env(safe-area-inset-*)`、Ken Burns 镜头推拉、人物卡片微呼吸、朱砂落章动效）
  - `src/components/LandscapeGuard.tsx`：移动端竖屏打开时弹出“请横握手机，推开时代画卷”优雅提示，并尝试 `screen.orientation.lock("landscape")`
  - `src/components/StageViewport.tsx`：统一 `StageVisual` 舞台组件，Phase 1 渲染 `card_stage`，Phase 2 可零重构无缝渲染 `realistic_video`
  - `src/components/ArchiveJournalModal.tsx`：横版双页对开手账浮层（关键人物羁绊、个人底色、最近 20 条前情回看）
  - `src/services/sfx-service.ts`：纯 Web Audio 轻纸页/落章/风铃微音效，彻底下线旧版机械 SAPI TTS
- **五大核心横屏界面**：
  - `pages/index/index.tsx`：左 64% 氛围舞台 + 右 36% 极简品牌与单一主按钮「开启一段人生」
  - `pages/setup/index.tsx`：`1978·武汉` vs `1998·苏州` 左右并排对照卡 + 未来时代胶囊灰态槽位 + 性别与温暖原生家庭开篇预览
  - `pages/play/index.tsx`：满屏舞台 + 顶栏透明 HUD + AVG 黄金两段点击手感 + 右上「自动」剧集连播模式 + 原地 2×2 双列抉择区 + 当屏右上朱砂归因印章（点击原地气泡解释）
  - `pages/lifecard/index.tsx`：双页摊开个人履历档案（朱砂关系底色印章、组合式称号、五类归因条、3 个命运转折点、最深牵绊人物、一键跳转对照起点重玩）
  - `pages/collection/index.tsx`：`1978·武汉` vs `1998·苏州` 左右对照岁月图鉴

---

## 3. 验收结果

| 校验项 | 命令 | 结果 |
| --- | --- | --- |
| 类型检查 | `pnpm typecheck` | 通过（0 错误） |
| 内容与防穿帮校验 | `pnpm validate:content` | 通过（0 错误，0 警告，Era Pack 静态禁用词扫描 0 穿帮） |
| 单元测试（含回放与 Era Pack） | `pnpm test` | 通过（11 个测试文件，43/43 用例全绿） |
| H5 生产构建 | `pnpm build` | 通过（`app-icon.jpg` 与 `stage/*.jpg` 全部打包入 `dist/`） |
| 16:9 移动端横屏 E2E 视觉巡检 | `npx tsx tools/src/e2e-v3-landscape.ts` | 通过（844×390 视口 0 报错、0 纵向溢出，截图存 `tools/reports/screenshots-v3/`） |

---

## 4. 后续继续开发建议（Phase 1 深化 → Phase 2）

1. **内容厚度扩充至 45–50 个高两难处境（Phase 1 收口）**：
   - 当前 `era-1978-2026` 已搭建 25 个核心骨架处境（含 5 条完整故事弧与延迟回响闭环），后续可在 `packages/content/yaml/eras/era-1978-2026/` 继续补充 15–25 个更细密的武汉/苏州专属生活肌理处境（如武汉过早文化/汉口码头外贸/光谷创业潮、苏州评弹茶馆/沪苏双城早高峰/外企裁员潮），将单局抉择稳定推至 22–30 次。
2. **人物立绘与场景美术深化**：
   - 当前 `StageViewport` 已支持 `actorAsset` 立牌展示，后续可将父母、发小、师父、伴侣升级为半身水彩/国风立绘（支持青年/中年/老年三态换装）。
3. **真实玩家盲测（5–10 人）**：
   - 直接运行 `pnpm --filter @lifegame/game preview:h5` 在手机横屏或桌面 16:9 窗口开展试玩盲测，记录玩家最纠结的 2 个选项与重开意愿。
4. **Phase 2 写实生视频接入**：
   - 直接复用 `StageVisual.mode = "realistic_video"` 与 `videoUrl` / `posterUrl` 字段，将开篇动画与关键转场节点热替换为 16:9 写实 MP4 短片，无需改动引擎或页面逻辑。
