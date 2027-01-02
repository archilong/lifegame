import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import {
  ActionSchema,
  ContentBundle,
  ContentBundleSchema,
  EndingSchema,
  EraPackSchema,
  LocationCardSchema,
  OutcomeSchema,
  TransitionVideoSchema,
  StageTransitionRuleSchema,
  ChapterSchema,
  CareerLevelSchema,
  EraTrialSchema,
  SituationSchema,
  TrialChapterSchema,
  WorldEventSchema,
} from "@lifegame/schema";
import { transitionVideoManifest } from "./generated-videos.js";
import type { Condition } from "@lifegame/schema";

export interface ValidationReport {
  errors: string[];
  warnings: string[];
  stats: Record<string, number>;
}

export function formatReport(report: ValidationReport): string {
  const lines: string[] = [];
  lines.push(`内容校验：${report.errors.length} 个错误，${report.warnings.length} 个警告`);
  lines.push(`统计：${JSON.stringify(report.stats)}`);
  for (const err of report.errors) lines.push(`[ERROR] ${err}`);
  for (const warn of report.warnings) lines.push(`[WARN] ${warn}`);
  return lines.join("\n");
}

function readYamlFiles(dir: string): { file: string; data: unknown }[] {
  const out: { file: string; data: unknown }[] = [];
  const walk = (d: string) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".yaml") || entry.name.endsWith(".yml")) {
        const parsed = YAML.parse(readFileSync(full, "utf-8"));
        if (Array.isArray(parsed)) {
          for (const item of parsed) out.push({ file: path.basename(full), data: item });
        }
      }
    }
  };
  walk(dir);
  return out;
}

export function compileContentFromDir(dir: string, publicAssetDir?: string): {
  bundle: ContentBundle;
  report: ValidationReport;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const items = readYamlFiles(dir);
  const locations: unknown[] = [];
  const worldEvents: unknown[] = [];
  const situations: unknown[] = [];
  const actions: unknown[] = [];
  const outcomes: unknown[] = [];
  const endings: unknown[] = [];
  const chapters: unknown[] = [];
  const careerLevels: unknown[] = [];
  const stageTransitionRules: unknown[] = [];
  const eraPacks: unknown[] = [];
  const trialChapters: unknown[] = [];
  const eraTrials: unknown[] = [];
  let contentVersion = "0.1.0-slice";
  let birthYears = [1900, 1912, 1937, 1949, 1962, 1978, 1988, 1998, 2008, 2020];

  for (const { file, data } of items) {
    if (!data || typeof data !== "object") continue;
    const rec = data as Record<string, unknown>;
    if (rec.kind === "meta") {
      if (typeof rec.contentVersion === "string") contentVersion = rec.contentVersion;
      if (Array.isArray(rec.birthYears)) birthYears = rec.birthYears as number[];
    } else if (rec.kind === "location") locations.push(rec.data);
    else if (rec.kind === "worldEvent") worldEvents.push(rec.data);
    else if (rec.kind === "situation") situations.push(rec.data);
    else if (rec.kind === "action") actions.push(rec.data);
    else if (rec.kind === "outcome") outcomes.push(rec.data);
    else if (rec.kind === "ending") endings.push(rec.data);
    else if (rec.kind === "eraPack") eraPacks.push(rec.data);
    else if (rec.kind === "trialChapter") trialChapters.push(rec.data);
    else if (rec.kind === "eraTrial") eraTrials.push(rec.data);
    else if (rec.featuredStarts && rec.yearStart) eraPacks.push(rec);
    else if (rec.profiles) locations.push(rec);
    else if (rec.eraTags && rec.start) worldEvents.push(rec);
    else if (rec.actionIds) situations.push(rec);
    else if (rec.hintType) actions.push(rec);
    else if (rec.textVariants && rec.effects) outcomes.push(rec);
    else if (rec.epitaph) endings.push(rec);
    else if (rec.chapterId && rec.introVideoId) careerLevels.push(rec);
    else if (rec.theme && rec.levelIds) chapters.push(rec);
    else if (rec.fromStage || rec.toStage) stageTransitionRules.push(rec);
    else warnings.push(`${file}: 未识别的内容条目 ${JSON.stringify(Object.keys(rec))}`);
  }

  const locParsed = parseAll(locations, LocationCardSchema, "LocationCard", errors);
  const weParsed = parseAll(worldEvents, WorldEventSchema, "WorldEvent", errors);
  const sitParsed = parseAll(situations, SituationSchema, "Situation", errors);
  const actParsed = parseAll(actions, ActionSchema, "Action", errors);
  const outParsed = parseAll(outcomes, OutcomeSchema, "Outcome", errors);
  const endParsed = parseAll(endings, EndingSchema, "Ending", errors);
  const chParsed = parseAll(chapters, ChapterSchema, "Chapter", errors);
  const levelParsed = parseAll(careerLevels, CareerLevelSchema, "CareerLevel", errors);
  const ruleParsed = parseAll(
    stageTransitionRules,
    StageTransitionRuleSchema,
    "StageTransitionRule",
    errors,
  );
  const tvParsed = parseAll(
    transitionVideoManifest,
    TransitionVideoSchema,
    "TransitionVideo",
    errors,
  );
  const eraPackParsed = parseAll(eraPacks, EraPackSchema, "EraPack", errors);
  const trialChapterParsed = parseAll(trialChapters, TrialChapterSchema, "TrialChapter", errors);
  const eraTrialParsed = parseAll(eraTrials, EraTrialSchema, "EraTrial", errors);
  assertUniqueIds(
    eraPackParsed.map((ep) => ep.id),
    "eraPack",
    errors,
  );
  assertUniqueIds(
    trialChapterParsed.map((tc) => tc.id),
    "trialChapter",
    errors,
  );
  assertUniqueIds(
    eraTrialParsed.map((et) => et.id),
    "eraTrial",
    errors,
  );

  assertUniqueIds(
    locParsed.map((l) => l.id),
    "location",
    errors,
  );
  assertUniqueIds(
    weParsed.map((e) => e.id),
    "worldEvent",
    errors,
  );
  assertUniqueIds(
    sitParsed.map((s) => s.id),
    "situation",
    errors,
  );
  assertUniqueIds(
    actParsed.map((a) => a.id),
    "action",
    errors,
  );
  assertUniqueIds(
    outParsed.map((o) => o.id),
    "outcome",
    errors,
  );
  assertUniqueIds(
    endParsed.map((e) => e.id),
    "ending",
    errors,
  );

  const actionIds = new Set(actParsed.map((a) => a.id));
  const outcomeIds = new Set(outParsed.map((o) => o.id));
  const locIds = new Set(locParsed.map((l) => l.id));

  const sitIds = new Set(sitParsed.map((s) => s.id));
  const eraPackActionIds = new Set<string>();
  const eraPackMap = new Map(eraPackParsed.map((ep) => [ep.id, ep]));

  for (const s of sitParsed) {
    if (s.eraPackId) {
      for (const aid of s.actionIds) eraPackActionIds.add(aid);
      if (s.eraPackId !== "common" && !eraPackMap.has(s.eraPackId)) {
        errors.push(`Situation ${s.id} 引用了不存在的 EraPack: ${s.eraPackId}`);
      }
      // 时代禁用词静态扫描（防止时代穿帮）
      const ep = eraPackMap.get(s.eraPackId);
      if (ep && ep.forbiddenTerms.length > 0) {
        const minYear = extractMinYear(s.conditions, ep.yearStart);
        const allText = [
          s.title,
          ...s.textVariants.map((v) => v.text),
          ...(s.beats ?? []).map((b) => b.text),
        ].join("\n");
        for (const ft of ep.forbiddenTerms) {
          if (minYear < ft.minYear && allText.includes(ft.term)) {
            errors.push(
              `时代穿帮：Situation ${s.id} 最早可在 ${minYear} 年触发，却包含禁用词「${ft.term}」（要求 >= ${ft.minYear} 年：${ft.reason}）`,
            );
          }
        }
      }
    }
    for (const aid of s.actionIds) {
      if (!actionIds.has(aid)) errors.push(`Situation ${s.id} 引用了不存在的 Action: ${aid}`);
    }
  }
  for (const o of outParsed) {
    for (const d of o.delayed) {
      if (d.triggerSituationId && !sitIds.has(d.triggerSituationId)) {
        errors.push(`Outcome ${o.id} 的延迟触发引用了不存在的 Situation: ${d.triggerSituationId}`);
      }
    }
  }
  for (const a of actParsed) {
    for (const oid of a.outcomeIds) {
      if (!outcomeIds.has(oid)) errors.push(`Action ${a.id} 引用了不存在的 Outcome: ${oid}`);
    }
  }
  for (const ev of weParsed) {
    if (Array.isArray(ev.scope)) {
      for (const l of ev.scope) {
        if (!locIds.has(l)) errors.push(`WorldEvent ${ev.id} 的 scope 引用了不存在的地点: ${l}`);
      }
    }
  }

  for (const ev of weParsed) {
    const startYear = Number(ev.start.slice(0, 4));
    if (startYear >= 2027 && !ev.isProjection) {
      errors.push(`未来事件未标记推演（isProjection 必须为 true）: ${ev.id}（${ev.start}）`);
    }
    if (startYear < 2027 && ev.isProjection) {
      errors.push(`历史事件被错误标记为推演: ${ev.id}（${ev.start}）`);
    }
    if (!ev.isProjection) {
      if (ev.sources.length === 0) {
        errors.push(`历史事件缺少来源（sources）: ${ev.id}`);
      }
      if (ev.precision === "year" && ev.start.includes("-")) {
        errors.push(`只有年份资料的事件不得虚构具体日期: ${ev.id}`);
      }
      if (ev.precision === "year" && ev.end && ev.end.includes("-")) {
        errors.push(`只有年份资料的事件结束时间不得含具体月份: ${ev.id}`);
      }
    }
  }

  for (const s of sitParsed) {
    checkConditionsNonContradictory(s.conditions, `Situation ${s.id}`, errors);
    if (!s.textVariants.some((v) => !v.conditions || v.conditions.length === 0)) {
      warnings.push(`Situation ${s.id} 缺少无条件的兜底叙事文本变体`);
    }
  }
  for (const e of endParsed) {
    checkConditionsNonContradictory(e.conditions, `Ending ${e.id}`, errors);
  }
  const tvIds = new Set(tvParsed.map((t) => t.id));
  for (const t of tvParsed) {
    const hanCount = t.narrationText.replace(/[^一-鿿]/g, "").length;
    if (hanCount < 4 || hanCount > 10) {
      errors.push(`TransitionVideo ${t.id} 旁白汉字数 ${hanCount} 不在 4-10 字范围内`);
    }
    if (process.env.LIFEGAME_SKIP_ASSET_CHECK !== "1") {
      const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
      const assetRoot = publicAssetDir ?? path.join(repoRoot, "apps/game/public");
      for (const rel of [t.videoUrl, t.lowVideoUrl, t.posterUrl, t.subtitleUrl].filter(Boolean) as string[]) {
        if (!existsSync(path.join(assetRoot, rel))) {
          errors.push(`TransitionVideo ${t.id} 的资源文件不存在: ${rel}`);
        }
      }
    }
  }
  for (const a of actParsed) {
    if (!a.transitionVideoId) {
      if (!eraPackActionIds.has(a.id)) {
        errors.push(`Action ${a.id} 缺少 transitionVideoId`);
      }
    } else if (!tvIds.has(a.transitionVideoId)) {
      errors.push(`Action ${a.id} 引用了不存在的 TransitionVideo: ${a.transitionVideoId}`);
    }
  }
  for (const o of outParsed) {
    if (o.transitionVideoId && !tvIds.has(o.transitionVideoId)) {
      errors.push(`Outcome ${o.id} 引用了不存在的 TransitionVideo: ${o.transitionVideoId}`);
    }
  }
  for (const r of ruleParsed) {
    if (!tvIds.has(r.videoId)) errors.push(`StageTransitionRule ${r.id} 引用了不存在的视频: ${r.videoId}`);
  }
  assertUniqueIds(
    levelParsed.map((l) => l.id),
    "careerLevel",
    errors,
  );
  const allAchIds = levelParsed.flatMap((l) => l.achievements.map((a) => a.id));
  assertUniqueIds(allAchIds, "achievement", errors);
  for (const lv of levelParsed) {
    const intro = tvParsed.find((t) => t.id === lv.introVideoId);
    const outro = tvParsed.find((t) => t.id === lv.outroVideoId);
    if (!intro || intro.tier !== "level_intro") errors.push(`关卡 ${lv.id} 缺少有效的 level_intro 视频`);
    if (!outro || outro.tier !== "level_outro") errors.push(`关卡 ${lv.id} 缺少有效的 level_outro 视频`);
  }
  const trialChapterIds = new Set(trialChapterParsed.map((tc) => tc.id));
  const eraTrialIds = new Set(eraTrialParsed.map((et) => et.id));
  for (const tc of trialChapterParsed) {
    if (!eraPackMap.has(tc.eraPackId)) {
      errors.push(`TrialChapter ${tc.id} 引用了不存在的 EraPack: ${tc.eraPackId}`);
    }
    for (const tid of tc.trialIds) {
      if (!eraTrialIds.has(tid)) {
        errors.push(`TrialChapter ${tc.id} 引用了不存在的 EraTrial: ${tid}`);
      }
    }
  }
  for (const et of eraTrialParsed) {
    if (!trialChapterIds.has(et.chapterId)) {
      errors.push(`EraTrial ${et.id} 引用了不存在的 TrialChapter: ${et.chapterId}`);
    }
    const ep = eraPackMap.get(et.eraPackId);
    if (!ep) {
      errors.push(`EraTrial ${et.id} 引用了不存在的 EraPack: ${et.eraPackId}`);
    } else if (!ep.featuredStarts.some((fs) => fs.id === et.featuredStartId)) {
      errors.push(`EraTrial ${et.id} 引用了 EraPack ${et.eraPackId} 中不存在的起点: ${et.featuredStartId}`);
    }
    if (et.start.birthYear >= 2027) {
      if (!et.isProjection) {
        errors.push(`EraTrial ${et.id} 为 2027+ 未来推演，必须设置 isProjection: true`);
      }
      if (et.eraPackId !== "era-2027-2060") {
        errors.push(`EraTrial ${et.id} 出生年份 >= 2027，必须绑定 era-2027-2060`);
      }
      if (!et.start.worldRules.projectionsEnabled) {
        errors.push(`EraTrial ${et.id} 为未来推演，必须开启 projectionsEnabled`);
      }
    }
    checkConditionsNonContradictory(et.clearConditions, `EraTrial ${et.id} clearConditions`, errors);
    assertUniqueIds(
      et.starTargets.map((st) => st.id),
      `EraTrial ${et.id} starTarget`,
      errors,
    );
    for (const st of et.starTargets) {
      checkConditionsNonContradictory(st.conditions, `EraTrial ${et.id}/${st.id}`, errors);
    }
  }
  if (!endParsed.some((e) => e.conditions.length === 0 && e.priority <= 0)) {
    errors.push("缺少无条件兜底结局（priority <= 0 且 conditions 为空）");
  }
  if (!sitParsed.some((s) => s.kind === "fate")) {
    errors.push("缺少 0-6 岁命运卡处境（kind: fate）");
  }

  const bundle: ContentBundle = {
    contentVersion,
    birthYears,
    locations: locParsed,
    worldEvents: weParsed,
    situations: sitParsed,
    actions: actParsed,
    outcomes: outParsed,
    endings: endParsed,
    transitionVideos: tvParsed,
    stageTransitionRules: ruleParsed,
    chapters: chParsed,
    careerLevels: levelParsed,
    eraPacks: eraPackParsed,
    trialChapters: trialChapterParsed,
    eraTrials: eraTrialParsed,
  };
  const parsedBundle = ContentBundleSchema.safeParse(bundle);
  if (!parsedBundle.success) {
    errors.push(`Bundle Zod 校验失败：${parsedBundle.error.message.slice(0, 300)}`);
  }
  const textVariantCount = outParsed.reduce((s, o) => s + o.textVariants.length, 0);
  return {
    bundle: parsedBundle.success ? parsedBundle.data : bundle,
    report: {
      errors: Array.from(new Set(errors)),
      warnings,
      stats: {
        locations: locParsed.length,
        worldEvents: weParsed.length,
        situations: sitParsed.length,
        fateSituations: sitParsed.filter((s) => s.kind === "fate").length,
        choiceSituations: sitParsed.filter((s) => s.kind === "choice").length,
        actions: actParsed.length,
        outcomes: outParsed.length,
        outcomeTextVariants: textVariantCount,
        endings: endParsed.length,
        transitionVideos: tvParsed.length,
        careerLevels: levelParsed.length,
        achievements: allAchIds.length,
        eraPacks: eraPackParsed.length,
        eraSituations: sitParsed.filter((s) => Boolean(s.eraPackId)).length,
        trialChapters: trialChapterParsed.length,
        eraTrials: eraTrialParsed.length,
        startCards: locParsed.length * birthYears.length,
      },
    },
  };
}

function extractMinYear(conditions: Condition[], fallbackYear: number): number {
  let minY = fallbackYear;
  const walk = (c: Condition) => {
    if (c.op === "all") c.args.forEach(walk);
    else if (c.op === "yearGte") minY = Math.max(minY, c.value);
  };
  conditions.forEach(walk);
  return minY;
}

function parseAll<T>(
  list: unknown[],
  schema: {
    safeParse: (
      v: unknown,
    ) => { success: true; data: T } | { success: false; error: { message: string } };
  },
  label: string,
  errors: string[],
): T[] {
  const out: T[] = [];
  for (const item of list) {
    const res = schema.safeParse(item);
    if (res.success) out.push(res.data);
    else {
      const id = (item as { id?: string })?.id ?? JSON.stringify(item).slice(0, 60);
      errors.push(`${label} ${id} 结构校验失败: ${res.error.message.slice(0, 300)}`);
    }
  }
  return out;
}

function assertUniqueIds(ids: string[], label: string, errors: string[]) {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) errors.push(`重复的 ${label} ID: ${id}`);
    seen.add(id);
  }
}

function checkConditionsNonContradictory(conditions: Condition[], label: string, errors: string[]) {
  const ageBounds = { min: 0, max: 105 };
  const yearBounds = { min: 1900, max: 2100 };
  const attrBounds: Record<string, { min: number; max: number }> = {};
  const walk = (c: Condition) => {
    if (c.op === "all") c.args.forEach(walk);
    else if (c.op === "ageGte") ageBounds.min = Math.max(ageBounds.min, c.value);
    else if (c.op === "ageLte") ageBounds.max = Math.min(ageBounds.max, c.value);
    else if (c.op === "yearGte") yearBounds.min = Math.max(yearBounds.min, c.value);
    else if (c.op === "yearLte") yearBounds.max = Math.min(yearBounds.max, c.value);
    else if (c.op === "attrGte") {
      const cur = attrBounds[c.attr] ?? { min: 0, max: 100 };
      cur.min = Math.max(cur.min, c.value);
      attrBounds[c.attr] = cur;
    } else if (c.op === "attrLte") {
      const cur = attrBounds[c.attr] ?? { min: 0, max: 100 };
      cur.max = Math.min(cur.max, c.value);
      attrBounds[c.attr] = cur;
    }
  };
  conditions.forEach(walk);
  if (ageBounds.min > ageBounds.max)
    errors.push(`${label} 年龄条件矛盾：${ageBounds.min} > ${ageBounds.max}，不可达`);
  if (yearBounds.min > yearBounds.max)
    errors.push(`${label} 年份条件矛盾：${yearBounds.min} > ${yearBounds.max}，不可达`);
  for (const [attr, b] of Object.entries(attrBounds)) {
    if (b.min > b.max) errors.push(`${label} 属性 ${attr} 条件矛盾：${b.min} > ${b.max}，不可达`);
  }
}
