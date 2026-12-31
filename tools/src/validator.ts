import type { Condition, ContentBundle, Situation } from "@lifegame/schema";
export interface DeepValidationResult {
  errors: string[];
  warnings: string[];
  unreachableSituations: string[];
  unreachableEndings: string[];
}
export function deepValidateContent(bundle: ContentBundle): DeepValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unreachableSituations: string[] = [];
  const unreachableEndings: string[] = [];
  const actionMap = new Map(bundle.actions.map((a) => [a.id, a]));
  const outcomeMap = new Map(bundle.outcomes.map((o) => [o.id, o]));
  const locIds = new Set(bundle.locations.map((l) => l.id));
  for (const s of bundle.situations) {
    if (s.actionIds.length < 2 || s.actionIds.length > 4) {
      errors.push(`处境 ${s.id} 选项数量为 ${s.actionIds.length}，不在 2-4 范围内`);
    }
    for (const aid of s.actionIds) {
      if (!actionMap.has(aid)) errors.push(`处境 ${s.id} 错误引用行动 ${aid}`);
    }
  }
  for (const a of bundle.actions) {
    for (const oid of a.outcomeIds) {
      if (!outcomeMap.has(oid)) errors.push(`行动 ${a.id} 错误引用结果 ${oid}`);
    }
  }
  const videoMap = new Map(bundle.transitionVideos.map((v) => [v.id, v]));
  for (const v of bundle.transitionVideos) {
    if (!v.narrationText || !v.subtitleText) errors.push(`转场视频 ${v.id} 缺少旁白或字幕`);
    const hanCount = (v.narrationText ?? "").replace(/[^一-鿿]/g, "").length;
    if (hanCount < 4 || hanCount > 10)
      errors.push(`转场视频 ${v.id} 旁白汉字数 ${hanCount} 不在 4-10 字范围内`);
    if (v.durationMs < 1800 || v.durationMs > 2400)
      errors.push(`转场视频 ${v.id} 时长 ${v.durationMs} 越界（1800-2400ms）`);
  }
  const eraPackActionIds = new Set(
    bundle.situations.filter((s) => Boolean(s.eraPackId)).flatMap((s) => s.actionIds),
  );
  for (const a of bundle.actions) {
    if (!a.transitionVideoId) {
      if (!eraPackActionIds.has(a.id)) errors.push(`行动 ${a.id} 缺少 transitionVideoId`);
    } else if (!videoMap.has(a.transitionVideoId))
      errors.push(`行动 ${a.id} 引用了不存在的视频 ${a.transitionVideoId}`);
  }
  for (const o of bundle.outcomes) {
    if (o.transitionVideoId && !videoMap.has(o.transitionVideoId))
      errors.push(`结果 ${o.id} 引用了不存在的视频 ${o.transitionVideoId}`);
  }
  for (const lv of bundle.careerLevels) {
    if (!videoMap.has(lv.introVideoId)) errors.push(`关卡 ${lv.id} 缺少开场视频 ${lv.introVideoId}`);
    if (!videoMap.has(lv.outroVideoId)) errors.push(`关卡 ${lv.id} 缺少收尾视频 ${lv.outroVideoId}`);
  }
  const producedTags = new Set<string>(["mar:single", "loc:local"]);
  const producedFlags = new Set<string>();
  for (const o of bundle.outcomes) {
    for (const t of o.effects.setTags) producedTags.add(t);
    for (const f of o.effects.setFlags) producedFlags.add(f);
    for (const d of o.delayed) {
      for (const t of d.effects.setTags) producedTags.add(t);
      for (const f of d.effects.setFlags) producedFlags.add(f);
    }
  }
  const checkRefsInCond = (c: Condition, context: string): void => {
    if (c.op === "locationIn") {
      for (const l of c.values)
        if (!locIds.has(l)) errors.push(`${context} locationIn 引用了不存在的地点: ${l}`);
    } else if (c.op === "hasTag" || c.op === "notTag") {
      if (c.op === "hasTag" && !producedTags.has(c.tag))
        warnings.push(`${context} 依赖的标签 ${c.tag} 没有任何结果产生`);
    } else if (c.op === "hasAnyTag") {
      for (const t of c.tags)
        if (!producedTags.has(t)) warnings.push(`${context} 依赖的标签 ${t} 没有任何结果产生`);
    } else if (c.op === "flagSet") {
      if (!c.flag.startsWith("milestone_") && !producedFlags.has(c.flag))
        warnings.push(`${context} 依赖的标记 ${c.flag} 没有任何结果设置`);
    } else if (c.op === "all" || c.op === "any") {
      c.args.forEach((sub) => checkRefsInCond(sub, context));
    } else if (c.op === "not") {
      checkRefsInCond(c.arg, context);
    }
  };
  for (const s of bundle.situations) {
    s.conditions.forEach((c) => checkRefsInCond(c, `处境 ${s.id}`));
    const missingFlags: string[] = [];
    const missingTags: string[] = [];
    for (const c of s.conditions) {
      if (c.op === "flagSet" && !producedFlags.has(c.flag)) missingFlags.push(c.flag);
      if (c.op === "hasTag" && !producedTags.has(c.tag)) missingTags.push(c.tag);
    }
    if (missingFlags.length > 0 || missingTags.length > 0) {
      unreachableSituations.push(
        `${s.id}（依赖无法产生的标记/标签：${[...missingFlags, ...missingTags].join(",")}）`,
      );
    }
    // 时间线与年龄一致性检查：若限制出生年份与当前年份差（year - birthYear）需等于 age
    // 推断 birthYear 必须属于 bundle.birthYears 的可行区间
    let minBy = 1900;
    let maxBy = 2020;
    let minYr = 1900;
    let maxYr = 2100;
    let minAg = 0;
    let maxAg = 105;
    const scan = (c: Condition) => {
      if (c.op === "all") c.args.forEach(scan);
      else if (c.op === "yearGte") minYr = Math.max(minYr, c.value);
      else if (c.op === "yearLte") maxYr = Math.min(maxYr, c.value);
      else if (c.op === "ageGte") minAg = Math.max(minAg, c.value);
      else if (c.op === "ageLte") maxAg = Math.min(maxAg, c.value);
    };
    s.conditions.forEach(scan);
    if (s.kind === "choice") minAg = Math.max(minAg, 6);
    // 存在可行 birthYear in [minBy, maxBy] ∩ bundle.birthYears 使得 minYr <= by + age <= maxYr
    const candidateBys = bundle.birthYears.filter((by) => by >= minBy && by <= maxBy);
    const feasibleBirthYears = candidateBys.filter((by) => {
      const low = Math.max(minYr - maxAg, minBy);
      const high = Math.min(maxYr - minAg, maxBy);
      return by >= low && by <= high;
    });
    if (
      s.conditions.some((c) => c.op === "yearGte" || c.op === "yearLte") &&
      feasibleBirthYears.length === 0
    ) {
      unreachableSituations.push(
        `${s.id}（年份窗口 [${minYr},${maxYr}] 与年龄 [${minAg},${maxAg}] 对所有开放出生年份不可达）`,
      );
    }
    for (const aid of s.actionIds) {
      const a = actionMap.get(aid);
      if (!a) continue;
      const hasPossibleOutcome = a.outcomeIds.some((oid) => Boolean(outcomeMap.get(oid)));
      if (!hasPossibleOutcome) errors.push(`处境 ${s.id} 的行动 ${aid} 无任何可用结果包`);
    }
  }
  for (const e of bundle.endings) {
    e.conditions.forEach((c) => checkRefsInCond(c, `结局 ${e.id}`));
    const impossible = e.conditions.some((c) => c.op === "flagSet" && !producedFlags.has(c.flag));
    if (impossible) unreachableEndings.push(e.id);
  }
  for (const lv of bundle.careerLevels) {
    lv.objectives.forEach((obj) =>
      obj.conditions.forEach((c) => checkRefsInCond(c, `关卡 ${lv.id} 目标 ${obj.id}`)),
    );
    lv.achievements.forEach((ach) =>
      ach.conditions.forEach((c) => checkRefsInCond(c, `关卡 ${lv.id} 成就 ${ach.id}`)),
    );
  }
  for (const ev of bundle.worldEvents) {
    const year = Number(ev.start.slice(0, 4));
    if (year < 2027 && !ev.isProjection) {
      if (ev.sources.length === 0) errors.push(`历史事件无来源：${ev.id}`);
      if (ev.precision === "year" && ev.start.includes("-"))
        errors.push(`年份精度事件含虚构月份：${ev.id}`);
    }
    if (year >= 2027 && !ev.isProjection) errors.push(`未来事件未标记推演：${ev.id}`);
  }
  const referencedActions = new Set(bundle.situations.flatMap((s) => s.actionIds));
  for (const a of bundle.actions) {
    if (!referencedActions.has(a.id)) warnings.push(`孤立行动未被任何处境引用：${a.id}`);
  }
  return { errors, warnings, unreachableSituations, unreachableEndings };
}
export function formatSituationList(list: Situation[]): string {
  return list.map((s) => s.id).join(", ");
}
