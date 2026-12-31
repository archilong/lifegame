# 开发日志 · 2026-12-31（Phase 2 Step 1：解锁 1962·沈阳 × 1988·成都时代胶囊与跨人生双卷对照）

## 本阶段目标

正式进入 Phase 2（时代胶囊扩充与跨人生对照复盘）：
1. 解锁第 2 组强反差时代对照起点：**`1962·沈阳（铁西工人村 / 重工一代）`** vs **`1988·成都（老茶馆与高新区 / 跨世纪一代）`**。
2. 扩充 1962–2026 沈阳与成都专属高两难剧情（时代局面由 42 幕扩充至 **50 幕**），保持 0 错误、0 警告、0 时代穿帮。
3. 为新增全部台词增量生成离线微软神经网络多角色真人中文配音 MP3（总计 **446 条**，0 失败），并新增沈阳冬雪与成都茶馆两套专属年代 BGM 配色。
4. 将「岁月图鉴」全面升级为 **「人生档案库 + 命运双卷对照」**，支持四城筛选与任意两段人生的五类归因双柱并排复盘。

---

## 完成清单

### 1. 时代胶囊扩充（2 城 → 4 城，42 幕 → 50 幕）
- [meta.yaml](file:///d:/desk/code/lifegame/packages/content/yaml/eras/era-1978-2026/meta.yaml)：`yearStart` 扩展至 `1962`，新增 `start_1962_shenyang` 与 `start_1988_chengdu` 两组完整开篇演出节拍。
- [arc-shenyang-chengdu.yaml](file:///d:/desk/code/lifegame/packages/content/yaml/eras/era-1978-2026/arc-shenyang-chengdu.yaml)：新增 8 个高两难专属与共通局面：
  - **沈阳 1962 专属**：铁西冬夜煤炉认图纸、1977–1979 恢复高考 vs 顶班进重工（含“机械童子功”前置解锁）、1998 厂门口改制布告与南下潮（含“技术骨干”坚守路线）、老车间改建文创园讲解员；
  - **成都 1988 专属**：梧桐树下盖碗茶与少年微机班、毕业留川安居 vs 飞出盆地（含“少年微机底子”进天府软件园）、城南写字楼 vs 老巷烟火铺创业（含“老街生意经”轻资产路线）；
  - **跨城亲情补强**：寒冬里的一锅热汤。
- 舞台背景新增 `shenyang-1962-factory.jpg`（1962 沈阳铁西冬暮红砖原画）与 `chengdu-1988-teahouse.jpg`（暖茶金巴蜀老街氛围）。

### 2. 语音与配乐同步扩容
- 运行 `npx tsx tools/src/generate-era-voices.ts` 增量生成 66 条新台词神经网络真人配音，离线配音库扩充至 **446 条 MP3（20.39 MB，0 失败）**。
- [bgm-service.ts](file:///d:/desk/code/lifegame/apps/game/src/services/bgm-service.ts)：新增 `shenyang_winter` 与 `chengdu_teahouse` 两个专属城市主题曲并接入自动路由。

### 3. 双组时代切换与跨人生双卷对照复盘
- [setup/index.tsx](file:///d:/desk/code/lifegame/apps/game/src/pages/setup/index.tsx)：顶部新增双组对照切换（`1978 武汉 × 1998 苏州` / `1962 沈阳 × 1988 成都`），保持竖屏双卡饱满排版与开篇预览。
- [collection/index.tsx](file:///d:/desk/code/lifegame/apps/game/src/pages/collection/index.tsx)：新增 **「命运双卷对照」** 视图，支持任选两段人生并排对比城市年代、核心归宿称号、五类命运归因双向权重条与时代注脚；档案库视图支持四城快速筛选。

---

## 验收结果

- `pnpm typecheck`：PASS
- `pnpm test`：PASS（11 个测试文件，43/43 全部通过）
- `pnpm validate:content`：PASS（0 错误、0 警告、`eraSituations: 50`、`unreachableSituationsStatic: 0`）
- `pnpm --filter @lifegame/game build:h5` + `npx tsx tools/src/e2e-v3-portrait.ts`：PASS
