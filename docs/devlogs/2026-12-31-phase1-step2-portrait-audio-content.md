# 开发日志 · 2026-12-31（Phase 1 Step 2：竖版回归、配乐旁白与 42 幕内容扩充）

## 本阶段目标

根据制作人最新拍板的产品方向调整与下一阶段推进计划：
1. 将新决定（回归全局竖版 9:16、加入年代氛围配乐 BGM、加入旁白语音解说）记录到构想库并正式写入 `docs/specs/v3-product-prd.md`（升级至 v3.1）。
2. 全量将前端 UI 与 Android 原生配置改回单手友好的 **9:16 竖屏沉浸式剧场**。
3. 构建 **年代氛围配乐（BGM）** 与 **旁白语音解说（Narration Voiceover）** 双音频系统，支持 Audio Ducking、切句即停不叠音与三轨独立开关。
4. 推进 Phase 1 内容深度扩充：将 `era-1978-2026` 时代胶囊从 25 个局面扩充至 **42 个零穿帮高两难局面**，正式跨入 PRD 要求的 40–50 局面标杆区间。

---

## 完成清单

### 1. 构想记录与 PRD v3.1 同步
- 新增构想文档：`docs/ideas/2026-12-31-portrait-bgm-narration-recalibration.md`，并更新索引 `docs/ideas/README.md`（已单独提交 `docs(ideas): ...`）。
- 更新 `docs/specs/v3-product-prd.md` 至 **v3.1**：
  - 将第 5.2 节升级为包含**年代氛围配乐（BGM）规范**与**旁白语音解说（Narration Voiceover）规范**；
  - 将第 6 章从横屏规范全面修订为 **移动端全局竖屏（9:16）单手沉浸式舞台交互规范**；
  - 同步更新第 8 章验收标准与第 9 章锁定决策清单。

### 2. 年代氛围配乐（BGM）与旁白语音解说服务
- `apps/game/src/services/bgm-service.ts`：
  - 基于 Web Audio API 打造纯本地、零外部大文件依赖的 6 主题中国五声音阶/温暖和弦氛围配乐引擎（`home`、`wuhan_warm`、`suzhou_canal`、`street_evening`、`solemn`、`ending`）；
  - 随城市、场景与情绪平滑切曲；旁白播报期间自动压低配乐音量（Audio Ducking），切后台自动静音，提供独立开关 `isBgmEnabled` / `setBgmEnabled`。
- `apps/game/src/services/narration-service.ts`：
  - 双层语音管线：优先播放 `StageBeat.audioUrl`（为 Phase 2 预录配音留好零重构通道），默认回退至本地自然中文语音引擎（Web Speech API 智能优选自然中文声线，并区分旁白/父亲/母亲等人物语速音调）；
  - 支持随时打断不叠音、自动联动 BGM Ducking、并在自动连播模式下等待旁白读完后顺滑切句；提供独立开关 `isNarrationEnabled` / `setNarrationEnabled`。

### 3. 全局 9:16 竖屏剧场重构与 Android 原生竖屏
- `apps/mobile/android/app/src/main/AndroidManifest.xml`：`MainActivity` 切回 `android:screenOrientation="portrait"`。
- `apps/game/src/app.css`：全面重写为 9:16 竖屏样式系统（手机端全屏铺满、桌面端居中 460px 竖屏画幅、适配 `safe-area-inset-top/bottom`、零垂直滚动溢出）。
- 重构 5 大页面与手账浮层（移除 `LandscapeGuard` 遮罩）：
  - `pages/index/index.tsx`：竖版首页（上方氛围舞台 + 下方现代图标与朱砂主按钮；设置弹窗内提供年代配乐、旁白解说、微音效 3 轨独立开关 + Android 版本更新卡片）。
  - `pages/setup/index.tsx`：竖版时代对照开局页（上下对照展示 `1978·武汉` 与 `1998·苏州`，切换时同步预览对应城市氛围配乐）。
  - `pages/play/index.tsx`：竖版主玩法舞台（上方竖幅舞台 + 人物立牌 + 下方对话/单列大热区抉择窗；新增“解说中”动态音波徽标，右上 `≡` 菜单支持配乐/旁白/音效/语速独立控制）。
  - `components/ArchiveJournalModal.tsx`：竖版单页纸质手账卡片，3 页签切换。
  - `pages/lifecard/index.tsx`：竖版单列羊皮纸终局履历长卷 + 终局余韵配乐与墓志铭旁白朗读 + 底部固定对照重玩 CTA。
  - `pages/collection/index.tsx`：竖版岁月图鉴（顶部切换 `1978·武汉` / `1998·苏州`）。

### 4. Phase 1 时代胶囊内容扩充（25 → 42 幕）
- 新增 `packages/content/yaml/eras/era-1978-2026/arc-depth-expansion.yaml`（17 个高两难、零穿帮局面）：
  - **城市专属肌理**：`1988 武汉大院第一台彩电`、`2008 苏州夏夜与兴趣班`、`2004 武汉光谷大道招聘潮`、`2022+ 沪宁城际双城通勤`。
  - **新增延迟因果链**：`ep_youth_summer_job`（十八岁前的第一份工钱）→ 6 年后通过 `triggerSituationId` 高优触发 `ep_delayed_first_mentor_call`（老前辈邀你入伙）。
  - **跨年代共通对照与亲情高光**：`2008 金融寒冬`、`2025+ 智能算法岗位重构`、`功劳簿署名权`、`手足成家资助`、`异地车票考验`、`学区与童年天平`、`二十年同学聚会`、`五十岁前第二手本事`、`老屋铁皮饼干盒`、`老面馆最后一天`、`秋日圆桌家训`。

### 5. 真人级神经网络多角色配音 & 柔音钢琴混响配乐升级
- 针对试听反馈“系统 TTS 机械感太强、配乐偏电子”，新增离线多角色神经网络配音生成管线 [generate-era-voices.ts](file:///d:/desk/code/lifegame/tools/src/generate-era-voices.ts) + [edge-tts-batch.py](file:///d:/desk/code/lifegame/tools/src/edge-tts-batch.py)：
  - 为 `era-1978-2026` 全部 42 幕的开篇、处境、对白、结果演出、时代旁白与岁月回响批量生成 **380 条微软神经网络真人中文配音 MP3**（总计 17.15 MB，离线内置于 `apps/game/public/voice/` 与 `manifest.json`）；
  - 分角色独立声线：旁白/时代旁白/岁月回响（`zh-CN-YunyangNeural` 纪录片级播音男声）、母亲（`zh-CN-XiaoxiaoNeural` 温润女声）、父亲/师傅/前辈（`zh-CN-YunjianNeural` 沉厚男声）、伴侣（`zh-CN-XiaoyiNeural` 清澈女声）、发小（`zh-CN-YunxiNeural` 青年男声）。
- 升级 `apps/game/src/services/narration-service.ts`：全面改为基于文本哈希直读离线神经网络真人 MP3，**彻底移除机械系统 TTS 回退**。
- 升级 `apps/game/src/services/bgm-service.ts`：引入 2.4 秒温暖木质音乐厅立体声卷积混响（`ConvolverNode`）+ 多谐波衰减柔音钢琴（Felt Piano）+ 双失谐温暖大提琴长音 Pad，大幅提升真实乐器听感。

---

## 验收结果

- `pnpm typecheck`：**PASS**（0 错误）
- `pnpm validate:content`：**PASS**（0 错误、0 警告、`eraSituations: 42`、`unreachableSituationsStatic: 0`、0 时代穿帮）
- `pnpm test`：**PASS**（11 个测试文件、43/43 全部通过）
- `pnpm --filter @lifegame/game build:h5`：**PASS**
- `npx tsx tools/src/e2e-v3-portrait.ts`（`390×844` 手机竖屏全流程验收）：**PASS**（`{"ok":true,"homeOverflow":false,"pageErrors":[]}`），6 张竖屏截图全部肉眼确认排版清爽无遮挡。

---

## 下一步建议

1. 如需真机直接更新体验本版（竖版 + 配乐 + 旁白解说 + 42 幕内容），可直接将 `apps/game/src/version.ts` 升级至 `v2.1.0`（`APP_VERSION_CODE = 4`）并打 Tag 触发 GitHub Actions 发布新 APK，旧版 APP 即可在设置中直接在线更新安装。
2. 后续可继续深化：为关键人物升级半身时代立绘插画，或启动 Phase 2 写实短片/高品质预录旁白接入。
