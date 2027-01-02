# 游戏构想库

这里保存每一次关于游戏玩法、世界观、内容方向和产品取舍的讨论结果。代码实现可以继续迭代，但构想文档要保留决策来路，避免后续开发反复推翻或遗忘。

## 记录规则

- 每次产生新的游戏构想，新建 `YYYY-MM-DD-短名称.md`。
- 同一个构想继续讨论时，在原文档末尾追加“讨论记录”，不覆盖旧结论。
- 已经确认、准备进入开发的内容，再单独整理到 `docs/specs/`。
- 每次新增或修改构想文档后，同步更新本页索引，并随代码一起提交 Git。
- 文档只记录构想、决策和待验证问题，不把未确认的猜测写成既定事实。

## 文档索引

| 日期 | 文档 | 状态 | 摘要 |
| --- | --- | --- | --- |
| 2026-12-30 | [人生模拟器首版构想](./2026-12-30-life-simulator-v1.md) | 已确认 | 中国背景、可组合规则、收集式人生模拟游戏的首版方向 |
| 2026-12-30 | [视频与配音转场系统构想](./2026-12-30-video-voice-transitions.md) | 已确认 → [规格](../specs/v2-video-transition-spec.md) | 每次选择后的 2 秒黑屏转场、必有视频、短旁白和兜底方案 |
| 2026-12-30 | [自定义模式构想](./2026-12-30-custom-mode.md) | 已确认 → [规格](../specs/v2-custom-mode-spec.md) | 首版先做自定义起点，命运编排和剧本工坊后置 |
| 2026-12-30 | [闯关式生涯与成就系统构想](./2026-12-30-career-campaign-achievements.md) | 已确认 → [规格](../specs/v2-career-achievements-spec.md) | 固定关卡、任意结局解锁下一关，先做 3 个试点关卡 |
| 2026-12-30 | [AI 对话与未来 AI 要素构想](./2026-12-30-ai-dialogue-future.md) | 记录，暂不实现 | AI 负责对话、引擎负责结算，以及人物记忆和 AI 功能路线 |
| 2026-12-30 | [移动端返回与点击交互优化构想](./2026-12-30-mobile-navigation-interaction.md) | 已确认 → [规格](../specs/mobile-navigation-ux-spec.md) | 固定顶部返回、系统返回键/手势、点击热区和单手操作 |
| 2026-12-31 | [GitHub APK 自动更新构想](./2026-12-31-github-apk-auto-update.md) | 已确认 → [规格](../specs/github-apk-update-spec.md) | GitHub Releases 发布 APK，应用内检查、下载、校验并调起系统安装器 |
| 2026-12-31 | [初期高标准游戏审视与设计纠偏意见](./2026-12-31-early-design-review-and-recalibration.md) | 已确认 → [PRD](../specs/v3-product-prd.md) | 以高标准游戏审视当前项目偏离，确认命运对照实验、舞台式逐句演出、因果人物与分阶段路线 |
| 2026-12-31 | [回归竖版体验、年代氛围配乐与旁白语音解说构想](./2026-12-31-portrait-bgm-narration-recalibration.md) | 已确认 → [PRD](../specs/v3-product-prd.md) | 回归 9:16 单手竖版舞台，加入年代氛围配乐与旁白语音解说并同步写入 v3.1 PRD |
| 2026-12-31 | [v3 时代闯关（命运试炼）玩法构想](./2026-12-31-v3-challenge-campaign-mode.md) | 已确认 → [PRD](../specs/v3-product-prd.md) | 在 v3 竖屏舞台与三大 Era Pack 之上构建 3 章 9 关时代闯关、三星破局与分岔口回溯玩法，写入 v3.2 PRD |
| 2027-01-02 | [v4 创意玩法全面革新](./2027-01-02-creative-gameplay-overhaul.md) | 已确认 → [规格](../specs/v4-creative-gameplay-spec.md) | 引入命运天平与押注姿态、流年筹谋与时代风向、16 枚人生信物构筑与 3 章 9 关时代试炼的全面玩法与交互革新 |

## 模板

新文档从 [`_template.md`](./_template.md) 开始，写完后在索引表中增加一行。

