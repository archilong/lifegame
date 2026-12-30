# 首版内容规格（v1 Content Spec）

## 1. 四层内容模型

1. `WorldEvent`：时间线事件。
   - `id`、`name`、`start`（`YYYY` 或 `YYYY-MM`）、`end`（可选，同为 `YYYY` 或 `YYYY-MM`）、`precision`（`year` | `month` | `day`）、`scope`（`national` 或地点 id 数组）、`eraTags`（如 `war`、`reform`、`wto`、`pandemic`）、`environment`（`mods` 对六维属性的修正、`riskBias` 风险偏移）、`isProjection`（是否推演）、`sources`（来源字符串数组）、`text`（时代简报）。
2. `Situation`：处境模板。
   - `id`、`kind`（`fate` 童年命运卡 / `choice` 抉择）、`title`、`conditions`（触发条件）、`weight`、`cooldownMonths`、`maxPerLife`、`minGapMonths`（与上次有效抉择的最小间隔）、`textVariants`（按条件匹配的叙事文本变体，每项 `{ text, conditions? }`，首个匹配项生效，末尾放无 `conditions` 的默认项）、`actionIds`（2–4 个关联 Action）。
3. `Action`：行为原型（可跨处境复用）。
   - `id`、`label`、`hintType`（`safe`/`confident`/`chance`/`costly`/`risky`）、`costs`（属性增减，负数为成本）、`requirements`（门槛条件）、`unavailableReason`（不满足时的说明）、`riskJitter`（运气波动幅度，默认 3）、`outcomeIds`（结算候选 Outcome id 列表，非空）。
4. `Outcome`：结果定义。
   - `id`、`weight`（在 Action 内的抽取权重，默认 1）、`conditions`（可选，条件不满足则不进入候选池）、`effects`（即时效果）、`delayed`（延迟回响数组：`delayMonths`、`conditions`、`effects`、`note`）、`textVariants`（结果叙事文本 `{ text, conditions? }[]`）、`attributionNote`（本次结果补充说明）、`milestoneScore`（转折点权重，默认 0）。

## 2. 受限声明式条件与效果 DSL

- 条件节点（`Condition`）：
  - `{ "op": "all", "args": Condition[] }`
  - `{ "op": "any", "args": Condition[] }`
  - `{ "op": "not", "arg": Condition }`
  - `{ "op": "attrGte" | "attrLte", "attr": AttrKey, "value": number }`
  - `{ "op": "ageGte" | "ageLte", "value": number }`
  - `{ "op": "yearGte" | "yearLte", "value": number }`
  - `{ "op": "hasTag" | "notTag", "tag": string }`
  - `{ "op": "flagSet" | "flagNotSet", "flag": string }`
  - `{ "op": "genderIs", "value": "male" | "female" }`
  - `{ "op": "locationIn", "values": string[] }`
  - `{ "op": "familyClassIn", "values": ("poor" | "modest" | "middle" | "well_off")[] }`
  - `{ "op": "eraTagIn", "values": string[] }`
- 效果节点（`Effects`）：`{ "add"?: Partial<Record<AttrKey, number>>, "setTags"?: string[], "removeTags"?: string[], "setFlags"?: string[], "clearFlags"?: string[] }`。

## 3. 出生年份、地点与家庭生成

- 10 个出生年份：`1900, 1912, 1937, 1949, 1962, 1978, 1988, 1998, 2008, 2020`。
- 8 个地点：`shanghai` 上海、`beijing` 北京、`guangzhou` 广州、`chengdu` 成都、`wuhan` 武汉、`shenyang` 沈阳、`suzhou` 苏州、`lanzhou` 兰州。
- 每个地点定义按年代段划分的档案（城市/县域/乡村名称、`costIndex`、`regionMods`）和家庭阶层权重（`poor`、`modest`、`middle`、`well_off` 随年代与地点调整）。
- 家庭初始属性：按家庭阶层给出 `wealth`、`family` 初始区间与少量 `network` 初始值，种子随机确定。

## 4. 时间线与史实要求

- 覆盖 1900–2100 年。
- 2026 年及以前发生的事件：必须有非空 `sources`（书名/档案/官方文献名等可查证出处）；只查到年份的资料 `precision` 只能是 `year`，`start` 写 `"YYYY"`（4 位年份），不得写具体月日。
- 2027 年及以后的事件：必须 `isProjection: true`，文本写成趋势推演。
- 内容校验器额外检查：所有 `Situation` 的 `actionIds` 引用存在；`Action` 的 `outcomeIds` 引用存在；`Situation` 与 `Ending` 静态条件非永假（年龄区间、年份区间等下界不大于上界）且通过批量模拟动态覆盖验证可达性。
- 首版纵向切片：出生年份 `1978`、`2008`；地点 `shanghai`、`lanzhou`；男女两种性别。切片包含约 30 个处境模板（其中 0–6 岁命运卡模板 ≥ 6 个）、8 个结局。
