# AGENTS.md —— 后续开发会话必须遵守的规则

## 游戏构想记录规则（强制）

1. **每次讨论出新的游戏构想，都必须立即以 Markdown 文档保存到 `docs/ideas/` 目录，并提交到 Git。** 不允许只留在聊天记录里。
2. 新构想文件命名建议为 `YYYY-MM-DD-<kebab-case-topic>.md`，正文使用 `docs/ideas/_template.md` 的结构（背景、构想内容、与现有机制的关系、影响范围、状态）。
3. 新增或修改构想文档后，必须同步更新索引 `docs/ideas/README.md`。
4. 构想文档的 Git 提交使用 `docs(ideas): ...` 前缀，独立提交，不与无关代码改动混在一起。
5. 已被确认并转化为正式规格的构想，其对应的实现规格写入 `docs/specs/`，并在原构想文档的“状态”一栏标注已确认及对应规格路径。

## 工程规则

1. **Git 工作流**：`main` 分支必须保持可运行、测试通过。较大的功能开发使用短生命周期分支（如 `feat/engine`、`feat/h5-slice`），完成测试后合并回 `main` 并删除临时分支。提交信息使用 `docs:`、`feat(engine):`、`feat(game):`、`feat(content):`、`test:`、`chore:` 等前缀。
2. **严禁提交**：`node_modules/`、构建产物（`dist/`、`build/` 等）、`.env` 环境变量、任何密钥、签名文件（`.keystore`、`.jks`、`.mobileprovision` 等）和本地数据库文件（`.gitignore` 已配置，提交前仍需自查 `git status`）。
3. **内容安全与史实约束**：
   - 条件与效果只能使用 `packages/schema` 定义的受限声明式结构，禁止 `eval` 或任意代码执行。
   - 2026 年及以前的历史事件必须填写可核查的 `sources`；只有年份资料的事件，`precision` 只能是 `year`，不得虚构具体月日。
   - 2027 年及以后的推演内容必须显式设置 `isProjection: true`。
   - 首版运行时不使用 AI 实时生成文本，所有文本必须来自经过编辑与校验的 YAML 内容。
4. **可复现性**：引擎必须使用显式种子随机数（不得调用 `Math.random()`），相同起点、种子和选择序列必须产生完全相同的结果；引擎与 `packages/schema` 不得依赖 DOM 或网络 API。
5. **阶段验收**：每个阶段完成后先运行 `pnpm typecheck`、`pnpm test`、`pnpm validate:content`，通过后再提交。
