# 开发日志 · 2026-12-31（Phase 1 Step 3：时代人物立绘插画、终局仪式感与 v0.0.6 发布）

## 本阶段目标

在完成全局 9:16 竖屏大字大按钮优化后，继续推进 Phase 1 视觉沉浸度与角色表现力升级：
1. 为 5 位核心时代关键人物绘制统一水彩电影感肖像立绘，替换原本的纯文字单字头像。
2. 将人物肖像接入主舞台人物卡片与岁月手账，让关键人物真正“立起来”。
3. 为终局人生档案卡增加对应城市的年代氛围头图横幅，强化终卷仪式感。
4. 完成全量自动化测试与竖屏截图验收，并将版本号设为 `0.0.6`（`APP_VERSION_CODE = 6`）发布至 GitHub Releases。

---

## 完成清单

### 1. 5 位核心时代人物肖像立绘
- 生成并压缩 5 张 384×384 统一水彩电影质感肖像（总计仅 169 KB），存放于 `apps/game/public/stage/`：
  - `portrait-father.jpg`（父亲：深蓝工装与红砖院落夕阳）
  - `portrait-mother.jpg`（母亲：暖棕针织与室内灯火窗光）
  - `portrait-friend.jpg`（发小：米白复古夹克与暮色老街）
  - `portrait-partner.jpg`（伴侣：浅米毛衣与黄昏柔和窗光）
  - `portrait-mentor.jpg`（老周师傅/前辈：灰蓝工装与老车间午后光线）
- 新增 [portraits.ts](file:///d:/desk/code/lifegame/apps/game/src/components/portraits.ts)：按人物 `portraitKey` / `id` / `role` / `name` / `speaker` 自动匹配对应立绘，未知角色优雅回退至文字印章。

### 2. 主舞台与岁月手账视觉升级
- [StageViewport.tsx](file:///d:/desk/code/lifegame/apps/game/src/components/StageViewport.tsx)：将主舞台人物浮牌升级为 `64×64` 金边胶片相框立绘卡片（带柔和呼吸与入场动效）。
- [ArchiveJournalModal.tsx](file:///d:/desk/code/lifegame/apps/game/src/components/ArchiveJournalModal.tsx)：岁月手账「关键人物」页签升级为图文卡片布局，左侧展示 `54×54` 人物肖像，翻阅手账更有老相册温度。
- [lifecard/index.tsx](file:///d:/desk/code/lifegame/apps/game/src/pages/lifecard/index.tsx)：终局人生档案卡顶部新增对应城市（`1978·武汉` / `1998·苏州`）的年代氛围头图横幅与生卒注脚。

### 3. 版本号与发布
- 将 [version.ts](file:///d:/desk/code/lifegame/apps/game/src/version.ts) 更新为 `APP_VERSION_CODE = 6`、`APP_VERSION_NAME = "0.0.6"`（`versionCode` 严格递增，确保旧版 `v2.1.1` 可直接应用内检测并覆盖升级）。

---

## 验收结果

- `pnpm typecheck`：PASS
- `pnpm test`：PASS（11 个测试文件，43 项全部通过）
- `pnpm validate:content`：PASS（0 错误、0 警告）
- `pnpm --filter @lifegame/game build:h5` + `npx tsx tools/src/e2e-v3-portrait.ts`：PASS（390×844 竖屏截图复检人物立绘与手账显示清晰美观，无溢出）
