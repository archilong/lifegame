# 首版玩法规格（v1 Gameplay Spec）

本文档把 `docs/ideas/2026-12-30-life-simulator-v1.md` 中已确认的构想转化为引擎可执行的规则。

## 1. 时间与年龄

- 时间以 `YYYY-MM` 字符串表示，内部计算转为月序号 `year * 12 + (month - 1)`。
- 出生精确到月（玩家可选日，引擎内部以月粒度推进，日仅用于人生卡与存档展示）。
- 周岁年龄：当前月份未到出生月份则减 1。
- 引擎步长为 1 个月；平静月份自动推进，遇到以下任一情况停下：
  1. 触发了符合当前状态与处境触发条件的抉择（`Situation`）；
  2. 触发了命运卡节点（0–6 岁自动结算并记录到人生轨迹，单局共 3–5 张，`advanceToNextChoice` 一次调用内连续推进完童年命运卡并在返回结果中附带童年命运卡列表）；
  3. 角色死亡；
  4. 到达最大模拟年龄（默认 105 岁，触发寿终结算）。

## 2. 0–6 岁命运卡与 6 岁后选择

- 0 到 6 岁期间，引擎在满足年龄与条件的 `fate` 类处境中按种子权重抽取命运卡，单局 0–6 岁共 3 到 5 张（由种子决定目标张数，均匀分布在 0.5–6 岁之间）。
- 命运卡自动按权重选择可执行的 Action 并结算 Outcome，记录到人生轨迹。
- 6 岁生日当月起进入玩家抉择模式。每次有效选择消耗 1 次 `choiceCount`。
- 引擎使用处境的 `minGapMonths`（与上次有效抉择的最小间隔，内容侧常规取值 ≥ 32 个月，基础间隔地板值为 32 个月，少数关键命运转折通过 `bypassGap: true` 豁免）和 `cooldownMonths`（处境自身冷却）控制抉择频率，把典型人生的有效选择次数控制在 25–35 次附近。

## 3. 属性、资源与标签

六项核心属性均为 0–100 的有界数值：

| 属性 | key | 含义 | 范围 |
| --- | --- | --- | --- |
| 健康 | `health` | 身体素质与疾病抵抗力 | 0–100 |
| 学识 | `knowledge` | 教育、技能与认知积累 | 0–100 |
| 人脉 | `network` | 社会关系与社会资本 | 0–100 |
| 心气 | `spirit` | 心理韧性、希望感与驱动力 | 0–100 |
| 家底 | `wealth` | 相对当地生活成本基准的经济宽裕度 | 0–100 |
| 亲情 | `family` | 原生家庭与亲密关系质量 | 0–100 |

- **家底的跨年代归一化**：`wealth` 直接存 0–100 的相对指数，绝对金额只作叙事展示参考，所有修正使用相对值，不直接跨年代比较绝对金额。
- **标签（Tags）**：字符串集合。参与组内互斥的分组（`TAG_GROUPS`）为：`edu` 学历（`primary`/`junior`/`senior`/`college`/`master`）、`job` 当前职业（`factory`/`farming`/`teacher`/`cadre`/`merchant`/`tech`/`freelance`/`retired`/`none`/`student`）、`loc` 迁移（`local`/`urban`/`migrant`/`returned`）、`mar` 婚姻（`single`/`married`/`widowed`/`divorced`）、`care` 照护责任（`children`/`elderly`/`both`）、`hukou` 户籍。非互斥的履历标签 `career:*`（`factory`/`farming`/`teacher`/`medical`/`tech`/`service`）记录一生曾从事的职业轨迹，不因退休或换岗被清除。经历标记（flags）单独存放于 `flags` 字符串集合。

## 4. 选项门槛、成本与定性提示

- 每个 `Action` 定义 `requirements`（条件表达式数组）与 `costs`（属性即时消耗，负数为付出）。
- 门槛不满足时，选项仍展示但标记为不可选，并显示具体原因（如“需要学识 ≥ 35”“需要拥有高中学历标签”）。
- 定性提示映射到固定文案：`safe` 稳妥、`confident` 有把握、`chance` 看运气、`costly` 代价高、`risky` 风险很大。
- 选择前展示：定性提示、需要付出的属性（健康/家底/亲情/时间等）与条件不满足原因。

## 5. 结果公式与五类归因

一次选项结算包含一个 Outcome（按权重抽取，且满足其 `conditions`）。单个属性的基础增减由以下部分相加（最终限制在 0–100）：

1. **行为基线**：`effects.add[attr]`（Outcome 属性基线）+ `costs[attr]`（Action 付出）。
2. **积累（accumulation）**：当前属性区间修正 + 经历 flags 修正。
3. **时代（era）**：当前激活的 WorldEvent `environment.mods` 按权重加权求和。
4. **地方（region）**：当前地点当前年代档案的 `regionMods`。
5. **家庭（family）**：家庭阶层修正表 + 家庭背景标记修正。
6. **运气（luck）**：确定性 PRNG 在 `[-riskJitter, +riskJitter]` 内产生的整数偏移（`riskJitter` 默认 3，安全行为可为 0–1）。

- **正负向修正分离与高位边际递减**：正向基础收益只受正向修正加成（反向修正减半），负向代价只被负向修正放大，避免时代负面环境影响把回血变成扣血；正向增长越过 70 后，超出 70 的部分按 0.55 折算，越过 85 后再按 0.2 折算（即超出 85 的部分合计保留 20%），结果四舍五入并保证不超过 `100 - before`。

> 注：基线（`base`）独立展示在结果卡“基础变化”栏；五类归因展示 `era / region / family / accumulation / luck` 各自的数值贡献与人话说明（来自 WorldEvent 名称、地点档案名、家庭阶层名、触发修正的具体标签/属性规则、以及“时运波动”）。

## 6. 延迟回响与死亡检查

- 延迟回响队列元素：`dueMonthIndex`、`sourceSituationId`、`sourceActionId`、`effects`、`note`、可选 `conditions`。
- 每次月度推进先结算到期的延迟回响（`dueMonthIndex <= currentMonthIndex` 且条件满足），追加到人生轨迹（`kind: "delayed"`），并在下一次结果卡上附带展示“迟来的回响”列表。
- 每次结算或推进后检查 `health <= 0`：立即死亡，进入 `finishLife` 判定结局。
- 66 岁起健康每年自然衰减（年龄越大衰减越快；当前健康 `<22` 时衰减乘 `0.25`，`<40` 时乘 `0.5`，避免低健康群体过早全部病逝）。
- 85 岁以后若健康仍大于 0，每年末按年龄段以确定性 PRNG 判定自然寿终（85–89 岁 8%，90–93 岁 16%，94–98 岁 30%，99 岁及以上 55%），自然寿终时记录 `causeOfDeath: "寿终正寝"` 并保持健康值 > 0，供 `causeOfDeathIs: natural` 结局判定。

## 7. 结局判定与人生卡

- 结局由 `Ending` 规则的 `priority`（高者优先）与 `conditions` 决定。首版优先级自高到低依次为：病逝细分层（`causeOfDeathIs: health` 配合年龄/时代/梦想 flag，P195–210）→ 标志性个人成就与人生轨迹层 → 变故与情感关系层 → 退休身份与生活方式层 → 病逝通用结局（P30，`causeOfDeathIs: health`）→ 普通寿终分层（P6）→ 无条件兜底结局（P0，`conditions: []`）。
- 死亡/寿终/健康归零均调用 `finishLife`；健康归零由病逝层及病逝通用结局承接，自然寿终未被前面具体轨迹/生活方式结局接住时落入普通寿终出口或 P0 兜底 `end_long_life_ordinary`。内容包强制要求至少一个 `conditions: []` 且 `priority <= 0` 的无条件兜底结局。
- 人生卡字段：`endingId`、结局称号、出生年月、生卒年月、出生地点名称、三个转折点（从人生轨迹中按 `milestoneScore + 属性变动绝对值之和` 排序取前 3 个）、一句人生注脚（`epitaph`）、五类归因累计摘要、核心属性终值、学历/职业/婚姻等关键标签、本局种子与选择数。

## 8. 图鉴与重玩

- 起点卡：`birthYear × locationId` 共 80 张。每张记录是否已玩过、已解锁结局列表、最近结局。
- 结局图鉴：目标结局按规则解锁；重复结局仍新增一条人生记录（含新的起点组合和关键转折）。
- 同一起点再来一次：保留性别/出生年月/地点，生成新种子重新开局。
- 不做付费重抽，不做付费稀有度。

## 9. 存档与回放

- 存档内容：`contentVersion`、`seed`、`rngState`、`initialInput`、`currentMonthIndex`、`state`、`choices`（已做选择序列：`monthIndex`、`situationId`、`actionId`、`outcomeId`）。
- `replay(content, session)`：从 `createLife(content, session.initialInput, session.seed)` 出发，重放 `session.choices`（推进到对应处境再执行 `choose`）并推进到相同终点，最终序列化快照必须与实时游玩完全一致。
