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
  - `{ "op": "causeOfDeathIs", "value": "natural" | "health" }`（用于结局判定：`natural` 表示已死亡且健康值仍 > 0 的自然寿终，`health` 表示健康耗尽归零导致的病逝）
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
- 内容校验器额外检查：所有 `Situation` 的 `actionIds` 引用存在；`Action` 的 `outcomeIds` 引用存在；`Situation` 与 `Ending` 静态条件非永假（年龄区间、年份区间等下界不大于上界）、存在 `conditions: []` 且 `priority <= 0` 的无条件兜底结局，并通过批量模拟动态覆盖验证可达性。

## 5. 首版完整内容规模（`contentVersion: "1.0.0-v1"`）

- 起点：10 个出生年份 × 8 个地点 = 80 张起点卡；男女均可选。
- 时间线事件：`80` 个 WorldEvent（其中 2027 年及以后 4 个推演事件显式标记 `isProjection: true`，历史事件均附 `sources`）。
- 处境：`120` 个（`fate` 命运卡 8 个 + `choice` 抉择 112 个），按童年求学、青年起步、中年家庭/迁徙/婚姻/创业、晚年与年代地域特色四批扩充，文件分别为 `situations/slice-situations.yaml` 与 `situations/exp-01..04-*.yaml`。
- 行为与结果：`262` 个 Action、`478` 个 Outcome、`500` 条结果叙事变体。
- 结局：`48` 个 Ending，分为病逝细分层（P195–210）、标志成就/个人轨迹层（P165–189）、变故与关系层、退休身份与生活方式层、病逝通用层与寿终普通生活出口（`priority: 6`）及无条件 P0 兜底结局 `end_long_life_ordinary`（`priority: 0`）。
- 履历标签：除 `job:*`（当前职业，互斥，退休后会被 `job:retired` 替换）外，使用不参与互斥分组的 `career:factory` / `career:farming` / `career:teacher` / `career:medical` / `career:tech` / `career:service` 记录曾经从事过的职业轨迹，使“退休老工人”“返乡务农”等结局在身份变更后仍能准确判定。
