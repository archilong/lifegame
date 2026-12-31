# 开发日志：Phase 4 — 多时代独立扩展包（民国卷 + 未来推演卷）与时代印记勋章墙

- **日期**：2026-12-31
- **阶段**：Phase 4（v3.1 PRD 长期扩展包与时代印记）
- **状态**：已完成并通过全量验证

## 1. 本阶段核心交付

### A. 两大全新独立 Era Pack（严格时代隔离、零穿帮）
1. **民国风云卷（`era-1900-1948`）**
   - 文件：`packages/content/yaml/eras/era-1900-1948/meta.yaml`、`arc-republic.yaml`
   - 双城强反差起点：**`1912 · 上海`（石库门弄堂 · 商埠新潮）** vs **`1926 · 北平`（胡同四合院 · 书院风骨）**
   - 10 幕高两难民国人生主线：私塾算盘与新式学堂、外滩洋行学徒/报馆夜班校对、北平老书铺/随师长南迁、战时粮荒分济邻里、媒人红帖与灯下知音、战后老字号/联营新厂、中年两头难、旧友手稿托付、老院落翻新、灯下口述百年旧事。
   - 严格禁用 1949 年后现代词（静态穿帮扫描 0 错）。
2. **未来推演卷（`era-2027-2060`）**
   - 文件：`packages/content/yaml/eras/era-2027-2060/meta.yaml`、`arc-future.yaml`、`world-events-future.yaml`
   - 双城强反差起点：**`2027 · 上海`（算力都会 · 智纪推演）** vs **`2027 · 成都`（慢城社区 · 远程一代）**
   - 8 幕面向智能协作与百岁人生的推演困境：算法伴学 vs 手作工坊、名校基础学科 vs 人机实战营、全球远程协作 vs 绿道社区主理人、岗位自动化重构、伴侣择城、50 岁中场重启、康养机器人与陪伴、晚年数字分身遗产。
   - 新增 3 条 2028–2075 推演世界事件，严格遵循 `AGENTS.md` 标记 `isProjection: true`。

### B. 全量真人神经配音 + 专属配乐 + 时代舞台画面
- 运行 `npx tsx tools/src/generate-era-voices.ts` 增量合成 132 条新台词配音 → 离线中文神经配音库扩展至 **578 个 MP3 文件（26.62 MB，0 失败）**。
- `apps/game/src/services/bgm-service.ts` 新增 `republic_strings`（民国沉静弦乐与老钢琴）和 `future_ambient`（未来清透极简电钢），并按 `eraPackId` 与 `sceneKey` 自动路由。
- 新增 4 张时代舞台背景图：`shanghai-1912-bund.jpg`、`beiping-1926-hutong.jpg`、`future-2027-shanghai.jpg`、`future-2027-chengdu.jpg`。

### C. 多时代卷选择器与「时代印记」勋章墙
- `apps/game/src/pages/setup/index.tsx`：升级为 5 格时代卷切换条（`武苏·改开` / `沈蓉·双卷` / `民国·1912` / `未来·推演` / `✦ 自定义`），自定义沙盒支持 1912–2027 年份并自动按年份路由至对应 Era Pack。
- `apps/game/src/pages/collection/index.tsx`：新增第 3 分页 **「时代印记」**，克制呈现 8 枚基于玩家真实档案实时计算的时代叙事印记（初推时代门、双城对照者、跨代见证人、民国风骨、改开潮声、智纪行者、岁月长卷、守望归宿），不打断局内沉浸体验。
- `apps/game/src/pages/lifecard/index.tsx` & `play/index.tsx`：全链路适配 3 个 Era Pack 与 8 个特色起点横幅与同卷对照跳转。

## 2. 质量验收
- `pnpm typecheck`：通过
- `pnpm test`：通过（新增 Phase 4 民国卷与未来推演卷严格隔离通关单测）
- `pnpm validate:content`：0 错误，0 警告（3 Era Packs，68 幕 Era Pack 情境，188 总情境，83 世界事件）
- `pnpm --filter @lifegame/game build:h5`：通过
- `npx tsx tools/src/e2e-v3-portrait.ts`：9:16 竖屏 E2E 与截图核验通过
