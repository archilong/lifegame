import type {
  Action,
  Achievement,
  AttrKey,
  CareerLevel,
  ChoiceRecord,
  Condition,
  ContentBundle,
  CustomFamilyMember,
  CustomStartConfig,
  Ending,
  LifeCard,
  LifeInput,
  LifeRecord,
  LifeSession,
  LifeState,
  Outcome,
  ResolutionResult,
  ResolveStance,
  Situation,
  WorldEvent,
} from "@lifegame/schema";
import { ATTR_KEYS, ATTR_LABELS, HINT_LABELS, LifeSessionSchema } from "@lifegame/schema";
import { normalizeSeed, nextFloat, nextInt, pickWeighted } from "./rng.js";
import { computeAge, fromMonthIndex, parsePartialDate, toMonthIndex } from "./time.js";
import { evaluateAll, explainRequirementsFailure } from "./conditions.js";
import { applyDirectEffects, clampAttr } from "./effects.js";
import { familyInitialAttrs, generateFamilyBackground, getProfileForYear } from "./family.js";
import {
  buildFiveAttribution,
  buildTopAttributionStamps,
  computeModifiers,
  computeMomentumScore,
  computeOutcomeWeightMultiplier,
} from "./attribution.js";
import { tagLabel } from "./tags.js";
import { stableStringify } from "./serialize.js";
import { createCustomLife } from "./custom-life.js";
import { ageKeyPeopleOneYear, createInitialKeyPeople } from "./people.js";
import { buildPortraitEnding } from "./portrait.js";
import {
  applyRelicPostModifiers,
  computeRelicMomentumBonus,
  evaluateNewRelics,
} from "./relics.js";
import { applyLifeFocus } from "./focus.js";
import { evaluateTrialProgress } from "./challenge.js";

export const MAX_SIM_AGE = 105;
export const DEFAULT_MIN_CHOICE_GAP_MONTHS = 22;
export const MIN_CHOICE_GAP_FLOOR_MONTHS = 32;

/**
 * 分阶段动态时间流速（v3 Era Pack 专用）：
 * 6-14 岁童年启蒙：18-24 月；14-32 岁求学立业：10-16 月；33-55 岁中年承重：18-26 月；56+ 岁晚年沉静：28-40 月
 */
export function getDynamicMinChoiceGap(age: number): number {
  if (age < 14) return 18;
  if (age < 33) return 10;
  if (age < 56) return 18;
  return 28;
}

export interface ChoiceOddsPreview {
  momentum: number;
  label: string;
  tone: "great" | "good" | "even" | "risky" | "dire";
  hasRiskBranch: boolean;
  focusAttrLabels: string[];
  activeRelicNames: string[];
  stanceNote: string;
}

export interface ChoiceOptionView {
  action: Action;
  hintLabel: string;
  available: boolean;
  unavailableReason: string | null;
  costLabels: string[];
  unlockBadge?: string;
  valueTag?: string;
  odds?: ChoiceOddsPreview;
}

export interface AdvanceOutput {
  status: "choice" | "ended";
  fateCards: ResolutionResult[];
}

function findLocation(content: ContentBundle, locationId: string) {
  const loc = content.locations.find((l) => l.id === locationId);
  if (!loc) throw new Error(`未知地点: ${locationId}`);
  return loc;
}

export function eventActiveAtMonth(ev: WorldEvent, monthIndex: number): boolean {
  const s = parsePartialDate(ev.start);
  const startMonth = s.month ?? 1;
  const startIndex = toMonthIndex(s.year, startMonth);
  if (ev.end) {
    const e = parsePartialDate(ev.end);
    const endIndex = toMonthIndex(e.year, e.month ?? 12);
    return monthIndex >= startIndex && monthIndex <= endIndex;
  }
  const duration = ev.precision === "year" ? 12 : ev.precision === "month" ? 3 : 2;
  return monthIndex >= startIndex && monthIndex < startIndex + duration;
}

export function syncWorldAndLocation(session: LifeSession, content: ContentBundle): void {
  const state = session.state;
  const loc = findLocation(content, state.locationId);
  const year = Math.floor(state.currentMonthIndex / 12);
  const profile = getProfileForYear(loc, year);
  state.archiveName = profile.archiveName;
  state.costIndex = profile.costIndex;
  state.regionMods = {
    ...profile.regionMods,
  };
  for (const key of ATTR_KEYS) {
    state.regionMods[key] = (state.regionMods[key] ?? 0) + (state.customRegionMods?.[key] ?? 0);
  }
  const activeEvents =
    state.historyModeOff || state.worldRules?.historyMode === "off"
      ? []
      : content.worldEvents.filter(
          (ev) =>
            eventActiveAtMonth(ev, state.currentMonthIndex) &&
            (state.worldRules?.projectionsEnabled !== false || !ev.isProjection) &&
            (ev.scope === "national" ||
              ev.scope.includes(state.locationId) ||
              Boolean(state.baseLocationId && ev.scope.includes(state.baseLocationId))),
        );
  state.activeEventIds = activeEvents.map((e) => e.id);
  state.eraTags = Array.from(new Set(activeEvents.flatMap((e) => e.eraTags))).sort();
  for (const ev of activeEvents) {
    if (!session.seenWorldEventIds.includes(ev.id)) {
      session.seenWorldEventIds.push(ev.id);
      session.history.push({
        monthIndex: state.currentMonthIndex,
        month: state.currentMonth,
        age: state.age,
        kind: "world",
        title: ev.isProjection ? `${ev.name}（推演）` : ev.name,
        text: ev.text,
        score: 0,
        delta: {},
      });
    }
  }
}

export function getActiveWorldEvents(session: LifeSession, content: ContentBundle): WorldEvent[] {
  return content.worldEvents.filter((ev) => session.state.activeEventIds.includes(ev.id));
}

export function createLife(content: ContentBundle, input: LifeInput, seed: number): LifeSession {
  const loc = findLocation(content, input.locationId);
  const birthMonthIndex = toMonthIndex(input.birthYear, input.birthMonth);
  const profile = getProfileForYear(loc, input.birthYear);
  const session: LifeSession = {
    schemaVersion: 1,
    seed: Math.trunc(seed),
    rngState: normalizeSeed(seed),
    initialInput: { ...input },
    contentVersion: content.contentVersion,
    state: {} as LifeState,
    currentSituation: null,
    currentSituationText: "",
    currentSituationTriggeredCount: 0,
    lastResults: [],
    pendingDelayedNotes: [],
    history: [],
    choices: [],
    lifeCard: null,
    seenWorldEventIds: [],
    monthsAdvanced: 0,
    focusRecords: [],
  };
  const family = generateFamilyBackground(session, profile, input.birthYear);
  const initialAttrs = familyInitialAttrs(family, session);
  const fateTargetCount = input.eraPackId ? 0 : nextInt(session, 3, 5);
  const firstOffset = input.eraPackId
    ? 999
    : nextInt(session, 4, Math.max(6, Math.floor(72 / fateTargetCount)));
  const nextFateMonthOffset = firstOffset;
  const people = input.eraPackId
    ? createInitialKeyPeople(session, input.birthYear, input.locationId, family)
    : [];
  session.state = {
    contentVersion: content.contentVersion,
    birthYear: input.birthYear,
    birthMonth: input.birthMonth,
    birthDay: input.birthDay,
    birthMonthIndex,
    currentMonth: fromMonthIndex(birthMonthIndex).str,
    currentMonthIndex: birthMonthIndex,
    age: 0,
    locationId: input.locationId,
    gender: input.gender,
    family,
    attrs: initialAttrs,
    tags: ["mar:single", "loc:local"],
    flags: [],
    delayedEffects: [],
    triggeredCounts: {},
    lastTriggeredMonth: {},
    lastChoiceMonthIndex: birthMonthIndex - 12,
    nextChoiceAfterMonthIndex: birthMonthIndex,
    choiceCount: 0,
    fateTargetCount,
    fateCardCount: 0,
    nextFateMonthOffset,
    alive: true,
    ended: false,
    activeEventIds: [],
    eraTags: [],
    archiveName: profile.archiveName,
    costIndex: profile.costIndex,
    regionMods: { ...profile.regionMods },
    attributionTotals: { era: 0, region: 0, family: 0, accumulation: 0, luck: 0 },
    careerMilestones: [],
    eraPackId: input.eraPackId,
    featuredStartId: input.featuredStartId,
    people,
    pendingSituationQueue: [],
    arcProgress: {},
    resolveChips: 2,
    maxResolveChips: 3,
    relicIds: [],
    relicOneShotUsed: [],
    delayedTriggeredCount: 0,
    trialRewindsUsed: 0,
    trialUnlockedStarIds: [],
  };
  syncWorldAndLocation(session, content);
  return session;
}

export function canSituationTrigger(session: LifeSession, sit: Situation): boolean {
  const state = session.state;
  // Era Pack 严格隔离：避免任何跨时代穿帮
  if (state.eraPackId) {
    if (sit.eraPackId !== state.eraPackId && sit.eraPackId !== "common") return false;
  } else if (sit.eraPackId) {
    return false;
  }
  const count = state.triggeredCounts[sit.id] ?? 0;
  if (count >= sit.maxPerLife) return false;
  const lastMonth = state.lastTriggeredMonth[sit.id];
  if (lastMonth !== undefined && state.currentMonthIndex - lastMonth < sit.cooldownMonths) {
    return false;
  }
  if (sit.kind === "choice") {
    const requiredGap = state.eraPackId
      ? sit.bypassGap
        ? 0
        : Math.max(sit.minGapMonths, getDynamicMinChoiceGap(state.age))
      : Math.max(sit.minGapMonths, MIN_CHOICE_GAP_FLOOR_MONTHS, DEFAULT_MIN_CHOICE_GAP_MONTHS);
    if (state.currentMonthIndex - state.lastChoiceMonthIndex < requiredGap) return false;
  }
  return evaluateAll(sit.conditions, state);
}

export function isActionAvailable(action: Action, state: LifeState): string | null {
  return explainRequirementsFailure(action.requirements, state, action.unavailableReason);
}

export function getCurrentChoices(
  session: LifeSession,
  content: ContentBundle,
  stance: ResolveStance = "steady",
): ChoiceOptionView[] {
  if (!session.currentSituation) return [];
  const activeEvents = getActiveWorldEvents(session, content);
  return session.currentSituation.actionIds
    .map((id) => content.actions.find((a) => a.id === id))
    .filter((a): a is Action => Boolean(a))
    .map((action) => {
      const reason = isActionAvailable(action, session.state);
      const costLabels: string[] = [];
      for (const key of ATTR_KEYS) {
        const v = action.costs[key] ?? 0;
        if (v < 0) {
          if (key === "wealth") costLabels.push(`耗家底 ${Math.abs(v)}`);
          else
            costLabels.push(
              `耗${key === "health" ? "健康" : key === "family" ? "亲情" : "心力"} ${Math.abs(v)}`,
            );
        }
      }

      // 计算 v4 动态天平胜算预览
      const candidates = action.outcomeIds
        .map((oid) => content.outcomes.find((o) => o.id === oid))
        .filter((o): o is Outcome => Boolean(o && evaluateAll(o.conditions, session.state)));
      const touchedSet = new Set<AttrKey>();
      for (const k of ATTR_KEYS) {
        if ((action.costs[k] ?? 0) !== 0) touchedSet.add(k);
      }
      for (const o of candidates) {
        for (const k of ATTR_KEYS) {
          if ((o.effects.add[k] ?? 0) !== 0) touchedSet.add(k);
        }
      }
      const focusAttrs = touchedSet.size > 0 ? Array.from(touchedSet) : (["spirit"] as AttrKey[]);
      const mods = computeModifiers(session.state, activeEvents, focusAttrs);
      const relicInfo = computeRelicMomentumBonus(session.state, focusAttrs, stance);
      const stanceBonus = stance === "all_in" ? 4.5 : stance === "hedge" ? 0.8 : 0;
      const momentum = Number(
        computeMomentumScore(mods, focusAttrs, relicInfo.momentumBonus + stanceBonus).toFixed(1),
      );
      const hasRiskBranch =
        candidates.length > 1 &&
        candidates.some((o) => o.tier === "costly" || o.tier === "scraping");
      const odds: ChoiceOddsPreview = (() => {
        if (!hasRiskBranch) {
          if (stance === "all_in") {
            return {
              momentum,
              label: "押注放大",
              tone: "great",
              hasRiskBranch: false,
              focusAttrLabels: focusAttrs.slice(0, 3).map((k) => ATTR_LABELS[k]),
              activeRelicNames: relicInfo.activeRelics.map((r) => r.name),
              stanceNote: "必成节点 · 押注可将本次正向收益放大约 35%",
            };
          }
          if (stance === "hedge") {
            return {
              momentum,
              label: "稳中留余",
              tone: "good",
              hasRiskBranch: false,
              focusAttrLabels: focusAttrs.slice(0, 3).map((k) => ATTR_LABELS[k]),
              activeRelicNames: relicInfo.activeRelics.map((r) => r.name),
              stanceNote: "藏锋姿态 · 代价减免 40% 且护住亲友羁绊",
            };
          }
          return {
            momentum,
            label: momentum >= 2.2 ? "顺势笃定" : "稳步落子",
            tone: momentum >= 2.2 ? "good" : "even",
            hasRiskBranch: false,
            focusAttrLabels: focusAttrs.slice(0, 3).map((k) => ATTR_LABELS[k]),
            activeRelicNames: relicInfo.activeRelics.map((r) => r.name),
            stanceNote:
              relicInfo.activeRelics.length > 0
                ? `信物共鸣：${relicInfo.activeRelics.map((r) => r.name).join("、")}`
                : "顺应当前时势与积累稳步推进",
          };
        }
        const tier: Pick<ChoiceOddsPreview, "label" | "tone"> =
          momentum >= 4.5
            ? { label: "胜算极高", tone: "great" }
            : momentum >= 1.8
              ? { label: "略占上风", tone: "good" }
              : momentum >= -1.5
                ? { label: "势均力敌", tone: "even" }
                : momentum >= -4.0
                  ? { label: "险中求胜", tone: "risky" }
                  : { label: "孤注一掷", tone: "dire" };
        const stanceNote =
          stance === "all_in"
            ? "破釜沉舟 · 大成胜算大增且收益 +35%，若败则心气受创"
            : stance === "hedge"
              ? "藏锋守拙 · 风险代价减轻 40%，上限略收"
              : relicInfo.activeRelics.length > 0
                ? `信物助力：${relicInfo.activeRelics.map((r) => r.name).join("、")}`
                : "可切换上方姿态押注破局或留有余地";
        return {
          momentum,
          ...tier,
          hasRiskBranch: true,
          focusAttrLabels: focusAttrs.slice(0, 3).map((k) => ATTR_LABELS[k]),
          activeRelicNames: relicInfo.activeRelics.map((r) => r.name),
          stanceNote,
        };
      })();

      return {
        action,
        hintLabel: HINT_LABELS[action.hintType],
        available: reason === null,
        unavailableReason: reason,
        costLabels,
        unlockBadge: action.unlockBadge,
        valueTag: action.valueTag,
        odds,
      };
    });
}

function pickSituationText(session: LifeSession, sit: Situation): string {
  const variant =
    sit.textVariants.find((v) => !v.conditions || evaluateAll(v.conditions, session.state)) ??
    sit.textVariants[sit.textVariants.length - 1]!;
  return variant.text;
}

function pickOutcomeText(session: LifeSession, outcome: Outcome): string {
  const candidates = outcome.textVariants.filter(
    (v) => !v.conditions || evaluateAll(v.conditions, session.state),
  );
  if (candidates.length === 0) {
    const generic = outcome.textVariants.find((v) => !v.conditions);
    return (generic ?? outcome.textVariants[0]!).text;
  }
  if (candidates.length === 1) return candidates[0]!.text;
  return candidates[nextInt(session, 0, candidates.length - 1)]!.text;
}

function scheduleNextFateOffset(session: LifeSession): void {
  const state = session.state;
  const remainingSlots = 72 - (state.currentMonthIndex - state.birthMonthIndex);
  const remainingCards = state.fateTargetCount - state.fateCardCount;
  if (remainingCards <= 0 || remainingSlots <= 0) {
    state.nextFateMonthOffset = state.currentMonthIndex - state.birthMonthIndex + 999;
    return;
  }
  const avgGap = Math.max(8, Math.floor(remainingSlots / (remainingCards + 1)));
  const gap = Math.max(8, Math.round(avgGap + nextInt(session, -4, 4)));
  state.nextFateMonthOffset = state.currentMonthIndex - state.birthMonthIndex + gap;
}

function settleDelayed(session: LifeSession, content: ContentBundle): void {
  void content;
  const state = session.state;
  if (state.delayedEffects.length === 0) return;
  const remaining = [];
  for (const item of state.delayedEffects) {
    if (item.dueMonthIndex <= state.currentMonthIndex) {
      if (evaluateAll(item.conditions, state)) {
        const res = applyDirectEffects(state, item.effects);
        state.delayedTriggeredCount = (state.delayedTriggeredCount ?? 0) + 1;
        session.pendingDelayedNotes.push({
          note: item.note,
          sourceSituationTitle: item.sourceSituationTitle,
          delta: res.delta,
        });
        session.history.push({
          monthIndex: state.currentMonthIndex,
          month: state.currentMonth,
          age: state.age,
          kind: "delayed",
          title: `回响：${item.sourceSituationTitle}`,
          text: item.note,
          score: 12,
          delta: res.delta,
        });
        if (item.triggerSituationId) {
          state.pendingSituationQueue = state.pendingSituationQueue ?? [];
          if (!state.pendingSituationQueue.some((q) => q.situationId === item.triggerSituationId)) {
            state.pendingSituationQueue.push({
              situationId: item.triggerSituationId,
              dueMonthIndex: state.currentMonthIndex,
              sourceTitle: item.sourceSituationTitle,
            });
          }
        }
      }
    } else {
      remaining.push(item);
    }
  }
  state.delayedEffects = remaining;
}

function naturalAttrDrift(session: LifeSession): void {
  const state = session.state;
  if (state.age >= 66 && state.currentMonthIndex % 12 === 0) {
    const decay = state.age >= 88 ? 5 : state.age >= 80 ? 4 : state.age >= 73 ? 3 : 1.5;
    // 晚年机能自然衰退：健康基数越低，基础代谢衰退越慢，避免人人都在 80 岁前后耗尽健康
    let effectiveDecay =
      state.attrs.health < 22 ? decay * 0.25 : state.attrs.health < 40 ? decay * 0.5 : decay;
    if (state.eraPackId && (state.relicIds ?? []).includes("relic_thermos")) {
      effectiveDecay *= 0.65;
    }
    state.attrs.health = clampAttr(state.attrs.health - effectiveDecay);
  }
  // 年少与中年平稳期的家底自然恢复/压力微调（温和，避免永久负循环）
  if (state.currentMonthIndex % 12 === 0 && state.age >= 18 && state.age < 65) {
    if (state.attrs.wealth < 25) state.attrs.wealth = clampAttr(state.attrs.wealth + 1);
  }
}

function stepOneMonth(session: LifeSession, content: ContentBundle): void {
  session.state.currentMonthIndex += 1;
  session.monthsAdvanced += 1;
  session.state.currentMonth = fromMonthIndex(session.state.currentMonthIndex).str;
  session.state.age = computeAge(session.state.birthMonthIndex, session.state.currentMonthIndex);
  syncWorldAndLocation(session, content);
  settleDelayed(session, content);
  naturalAttrDrift(session);
  if (session.state.eraPackId && session.state.currentMonthIndex % 12 === 0) {
    const { events } = ageKeyPeopleOneYear(session, session.state);
    for (const evText of events) {
      session.history.push({
        monthIndex: session.state.currentMonthIndex,
        month: session.state.currentMonth,
        age: session.state.age,
        kind: "delayed",
        title: "亲友变故",
        text: evText,
        score: 18,
        delta: {},
      });
    }
  }
  // 85 岁以后若身体底子尚在，存在自然寿终（非病死）的可能，健康越好越能活到高寿
  if (
    !session.state.ended &&
    session.state.age >= 85 &&
    session.state.attrs.health > 0 &&
    session.state.currentMonthIndex % 12 === 0
  ) {
    const naturalDeathProb =
      session.state.age >= 99
        ? 0.55
        : session.state.age >= 94
          ? 0.3
          : session.state.age >= 90
            ? 0.16
            : 0.08;
    if (nextInt(session, 0, 999) < Math.round(naturalDeathProb * 1000)) {
      session.state.causeOfDeath = session.state.causeOfDeath ?? "寿终正寝";
      session.state.alive = false;
      session.state.ended = true;
      finishLife(session, content);
      return;
    }
  }
  if (session.state.age >= MAX_SIM_AGE) {
    session.state.causeOfDeath = session.state.causeOfDeath ?? "寿终正寝";
    session.state.alive = false;
    session.state.ended = true;
  }
  // 历史时间线覆盖 1900–2100 年；2027 未来推演卷覆盖至 2135 年（百岁人生完整落幕）
  const maxTimelineYear = session.state.eraPackId === "era-2027-2060" ? 2135 : 2100;
  if (session.state.currentMonthIndex > toMonthIndex(maxTimelineYear, 12)) {
    session.state.causeOfDeath = session.state.causeOfDeath ?? "跨越新世纪后安详寿终";
    session.state.alive = false;
    session.state.ended = true;
  }
}

export function settleChoiceInternal(
  session: LifeSession,
  content: ContentBundle,
  situation: Situation,
  action: Action,
  isFateCard: boolean,
  stance: ResolveStance = "steady",
): ResolutionResult {
  const state = session.state;
  if (isActionAvailable(action, state)) {
    throw new Error(`选项当前不可选: ${action.id}（${isActionAvailable(action, state)}）`);
  }
  const effectiveStance: ResolveStance = isFateCard ? "steady" : stance;
  if (effectiveStance === "all_in") {
    const chips = state.resolveChips ?? 0;
    if (chips < 1) {
      throw new Error("破局筹码不足，无法开启「咬牙押注」姿态");
    }
    state.resolveChips = chips - 1;
  }
  const candidates = action.outcomeIds
    .map((id) => content.outcomes.find((o) => o.id === id))
    .filter((o): o is Outcome => Boolean(o && evaluateAll(o.conditions, state)));
  if (candidates.length === 0) {
    throw new Error(`Action ${action.id} 没有可命中的 Outcome`);
  }
  const activeEventsForMods = getActiveWorldEvents(session, content);
  const stanceMomentum =
    effectiveStance === "all_in" ? 4.5 : effectiveStance === "hedge" ? 0.8 : 0;
  const outcome =
    state.eraPackId || effectiveStance !== "steady"
      ? pickWeighted(session, candidates, (o) => {
          const previewAttrs = Object.keys(o.effects.add).filter(
            (k) => (o.effects.add[k as AttrKey] ?? 0) !== 0,
          ) as AttrKey[];
          const attrsUse = previewAttrs.length > 0 ? previewAttrs : (["spirit"] as AttrKey[]);
          const previewMods = computeModifiers(state, activeEventsForMods, attrsUse);
          const relicBonus = computeRelicMomentumBonus(state, attrsUse, effectiveStance).momentumBonus;
          return (
            o.weight *
            computeOutcomeWeightMultiplier(
              o,
              previewMods,
              attrsUse,
              relicBonus + stanceMomentum,
            )
          );
        })
      : pickWeighted(session, candidates, (o) => o.weight);
  const direct = action.costs as Partial<Record<AttrKey, number>>;
  const combinedBase: Partial<Record<AttrKey, number>> = {};
  for (const key of ATTR_KEYS) {
    const v = (direct[key] ?? 0) + (outcome.effects.add[key] ?? 0);
    if (v !== 0) combinedBase[key] = v;
  }
  const effectAttrs = (Object.keys(combinedBase) as AttrKey[]).filter(
    (k) => (combinedBase[k] ?? 0) !== 0,
  );
  const mods = computeModifiers(
    state,
    activeEventsForMods,
    effectAttrs.length > 0 ? effectAttrs : ["spirit"],
  );
  const luckByAttr: Record<string, number> = {};
  const jitter = action.riskJitter;
  const finalDelta: Partial<Record<AttrKey, number>> = {};
  for (const key of effectAttrs) {
    const luck = jitter > 0 ? nextInt(session, -jitter, jitter) : 0;
    const bias = state.luckBias === "hardship" ? -1 : state.luckBias === "smooth" ? 1 : 0;
    luckByAttr[key] = luck + bias;
    // 正向基础收益只受正向时代/地域/家庭修正加成，负向代价只被负向环境放大（不被减负放大伤害）
    const rawBase = combinedBase[key] ?? 0;
    const scaleMod = (m: number) => {
      if (m === 0) return 0;
      if (rawBase >= 0) return m > 0 ? m : m * 0.5;
      return m < 0 ? m : -m * 0.4;
    };
    const target = clampAttr(
      (state.attrs[key] ?? 50) +
        (combinedBase[key] ?? 0) +
        scaleMod(mods.era[key]) +
        scaleMod(mods.region[key]) +
        scaleMod(mods.family[key]) +
        mods.accumulation[key] +
        luck,
    );
    let delta = target - (state.attrs[key] ?? 50);
    // 属性高位边际递减：避免长期正面选择把所有精神/亲情/人脉都推到满值失去区分度
    if (delta > 0) {
      const before = state.attrs[key] ?? 50;
      const overflow70 = Math.max(0, before + delta - 70);
      const overflow85 = Math.max(0, before + delta - 85);
      delta -= overflow70 * 0.45 + overflow85 * 0.35;
      delta = Math.round(delta);
      if (effectiveStance === "all_in") {
        delta = Math.max(1, Math.round(delta * 1.35));
      } else if (effectiveStance === "hedge") {
        delta = Math.max(1, Math.round(delta * 0.78));
      }
      finalDelta[key] = Math.min(delta, 100 - before);
    } else {
      if (effectiveStance === "hedge" && delta < 0) {
        delta = Math.round(delta * 0.6);
      }
      finalDelta[key] = delta;
    }
  }
  // 咬牙押注的体力付出与逆风反噬
  if (effectiveStance === "all_in") {
    if ((state.attrs.health ?? 50) > 15) {
      finalDelta.health = (finalDelta.health ?? 0) - 3;
    }
    if (outcome.tier === "costly") {
      finalDelta.spirit = (finalDelta.spirit ?? 0) - 4;
    }
  }
  const attrsResult = applyDirectEffects(
    state,
    { ...outcome.effects, add: finalDelta },
    { protectPeopleNegative: effectiveStance === "hedge" },
  );
  // 用真实钳制后的增量回填 finalDelta，并运行 v4 人生信物协同修正
  for (const key of Object.keys(attrsResult.delta) as AttrKey[]) {
    finalDelta[key] = attrsResult.delta[key];
  }
  for (const key of Object.keys(combinedBase) as AttrKey[]) {
    if (finalDelta[key] === undefined) finalDelta[key] = 0;
  }
  const triggeredRelics = applyRelicPostModifiers(
    state,
    finalDelta,
    outcome.tier,
    effectiveStance,
  );
  const newlyEarnedRelicIds = evaluateNewRelics(state, {
    stance: effectiveStance,
    outcomeTier: outcome.tier,
  });
  for (const item of outcome.delayed) {
    state.delayedEffects.push({
      id: `${item.id ?? outcome.id}:${state.currentMonthIndex}:${state.delayedEffects.length}`,
      dueMonthIndex: state.currentMonthIndex + item.delayMonths,
      sourceSituationId: situation.id,
      sourceSituationTitle: situation.title,
      sourceActionLabel: action.label,
      conditions: item.conditions,
      effects: item.effects,
      note: item.note,
      triggerSituationId: item.triggerSituationId,
    });
  }
  if (situation.arcId) {
    state.arcProgress = state.arcProgress ?? {};
    state.arcProgress[situation.arcId] = (state.arcProgress[situation.arcId] ?? 0) + 1;
  }
  const text = pickOutcomeText(session, outcome);
  const attribution = buildFiveAttribution(
    effectAttrs.length > 0 ? effectAttrs : ["spirit"],
    mods,
    luckByAttr,
    state.archiveName,
  );
  for (const cat of ["era", "region", "family", "accumulation", "luck"] as const) {
    state.attributionTotals[cat] += Math.abs(attribution[cat].value);
  }
  state.triggeredCounts[situation.id] = (state.triggeredCounts[situation.id] ?? 0) + 1;
  state.lastTriggeredMonth[situation.id] = state.currentMonthIndex;
  if (isFateCard) {
    state.fateCardCount += 1;
    scheduleNextFateOffset(session);
  } else {
    state.choiceCount += 1;
    state.lastChoiceMonthIndex = state.currentMonthIndex;
  }
  const choiceRec: ChoiceRecord = {
    monthIndex: state.currentMonthIndex,
    age: state.age,
    situationId: situation.id,
    actionId: action.id,
    outcomeId: outcome.id,
    isFateCard,
    ...(effectiveStance !== "steady" ? { stance: effectiveStance } : {}),
  };
  session.choices.push(choiceRec);
  session.currentSituationTriggeredCount = state.triggeredCounts[situation.id] ?? 1;
  const score = outcome.milestoneScore + absSum(finalDelta);
  session.history.push({
    monthIndex: state.currentMonthIndex,
    month: state.currentMonth,
    age: state.age,
    kind: isFateCard ? "fate" : "choice",
    title: `${situation.title}：${action.label}`,
    text,
    score,
    delta: { ...finalDelta },
  });
  if (state.attrs.health <= 0) {
    state.alive = false;
    state.ended = true;
    state.causeOfDeath = "健康耗尽，因病离世";
  }
  if (session.lifeMode === "career" && session.careerLevelId) {
    trackCareerMilestones(session, content, session.careerLevelId);
  }
  const trialSnap = evaluateTrialProgress(session, content);
  const newlyUnlockedStarIds = trialSnap ? trialSnap.newlyUnlockedStarIds : [];
  const result: ResolutionResult = {
    situationId: situation.id,
    situationTitle: situation.title,
    situationText: session.currentSituationText,
    actionId: action.id,
    actionLabel: action.label,
    outcomeId: outcome.id,
    month: state.currentMonth,
    age: state.age,
    isFateCard,
    baseDelta: combinedBase,
    finalDelta: { ...finalDelta },
    attribution,
    delayedTriggered: [],
    scheduledDelayedCount: outcome.delayed.length,
    text,
    attributionNote: outcome.attributionNote,
    milestoneScore: score,
    newTags: attrsResult.newTags.map(tagLabel),
    newFlags: attrsResult.newFlags,
    outcomeTier: outcome.tier,
    outcomeBeats: outcome.beats,
    topStamps: buildTopAttributionStamps(attribution, 3),
    ...(effectiveStance !== "steady" ? { stance: effectiveStance } : {}),
    ...(triggeredRelics.length > 0 ? { triggeredRelics } : {}),
    ...(newlyEarnedRelicIds.length > 0 ? { newlyEarnedRelicIds } : {}),
    ...(newlyUnlockedStarIds.length > 0 ? { newlyUnlockedStarIds } : {}),
    ...(attrsResult.peopleDelta.length > 0 ? { peopleDelta: attrsResult.peopleDelta } : {}),
  };
  session.lastResults.push(result);
  if (session.lastResults.length > 12) session.lastResults.shift();
  session.currentSituation = null;
  session.currentSituationText = "";
  return result;
}

function absSum(rec: Partial<Record<string, number>>): number {
  return Object.values(rec).reduce<number>((s, v) => s + Math.abs(v ?? 0), 0);
}

function pickAutoAction(session: LifeSession, options: ChoiceOptionView[]): Action {
  const available = options.filter((o) => o.available);
  const pool = available.length > 0 ? available : options;
  const action = pickWeighted(session, pool, (o) => (o.action.hintType === "risky" ? 0.6 : 1));
  return action.action;
}

function pickRandomSituation(session: LifeSession, candidates: Situation[]): Situation {
  return pickWeighted(session, candidates, (s) => {
    // 提高未见过的处境权重，减少单局重复感
    const seen = (session.state.triggeredCounts[s.id] ?? 0) > 0 ? 0.35 : 1;
    const densityMul =
      s.kind !== "choice"
        ? 1
        : session.state.eventDensity === "sparse"
          ? 0.75
          : session.state.eventDensity === "dense"
            ? 1.3
            : 1;
    return s.weight * seen * densityMul * (s.bypassGap ? 12 : 1);
  });
}

export function trackCareerMilestones(
  session: LifeSession,
  content: ContentBundle,
  levelId: string,
): { objectiveIds: string[]; achievementIds: string[] } {
  const level = content.careerLevels.find((l) => l.id === levelId);
  if (!level) return { objectiveIds: [], achievementIds: [] };
  const reached = new Set(session.state.careerMilestones);
  for (const obj of level.objectives) {
    if (!reached.has(obj.id) && evaluateAll(obj.conditions, session.state)) {
      reached.add(obj.id);
    }
  }
  for (const obj of level.objectives) {
    if (reached.has(obj.id) && !session.state.flags.includes(`milestone_${obj.id}`)) {
      session.state.flags.push(`milestone_${obj.id}`);
      session.state.flags.sort();
    }
  }
  session.state.careerMilestones = Array.from(reached).sort();
  if (!session.state.ended && !session.lifeCard) {
    return { objectiveIds: level.objectives.filter((o) => reached.has(o.id)).map((o) => o.id), achievementIds: [] };
  }
  const objectiveIds = level.objectives
    .filter((o) => reached.has(o.id))
    .map((o) => o.id);
  const achievementIds = level.achievements
    .filter((a) => {
      if (a.type === "clear") return session.state.ended || Boolean(session.lifeCard);
      return a.conditions.every((c) =>
        c.op === "flagSet" && c.flag.startsWith("milestone_")
          ? reached.has(c.flag.slice("milestone_".length))
          : evaluateAll([c], session.state),
      );
    })
    .map((a) => a.id);
  for (const id of achievementIds) {
    if (!reached.has(id)) reached.add(id);
  }
  session.state.careerMilestones = Array.from(reached).sort();
  return { objectiveIds, achievementIds };
}

export function advanceToNextChoice(session: LifeSession, content: ContentBundle): AdvanceOutput {
  if (session.state.ended) {
    if (!session.lifeCard) finishLife(session, content);
    return { status: "ended", fateCards: [] };
  }
  session.pendingDelayedNotes = [];
  const fateCards: ResolutionResult[] = [];
  let guard = 0;
  while (!session.state.ended && guard < 2400) {
    guard += 1;
    const state = session.state;
    // 0-6 岁命运卡优先检查
    if (state.age < 6 && state.fateCardCount < state.fateTargetCount) {
      const ageInMonths = state.currentMonthIndex - state.birthMonthIndex;
      if (
        ageInMonths >= state.nextFateMonthOffset &&
        state.currentMonthIndex > state.birthMonthIndex
      ) {
        const fates = content.situations.filter(
          (s) => s.kind === "fate" && canSituationTrigger(session, s),
        );
        if (fates.length > 0) {
          const sit = pickRandomSituation(session, fates);
          session.currentSituation = sit;
          session.currentSituationText = pickSituationText(session, sit);
          const views = getCurrentChoices(session, content);
          const chosen = pickAutoAction(session, views);
          const res = settleChoiceInternal(session, content, sit, chosen, true);
          res.delayedTriggered = drainPendingDelayed(session);
          fateCards.push(res);
          continue;
        }
      }
    }
    if (state.age >= 6) {
      // 优先检查延迟因果预约队列（Delayed Situation Trigger）
      if (state.eraPackId && state.pendingSituationQueue && state.pendingSituationQueue.length > 0) {
        const dueIndex = state.pendingSituationQueue.findIndex(
          (q) => q.dueMonthIndex <= state.currentMonthIndex,
        );
        if (dueIndex >= 0) {
          const queued = state.pendingSituationQueue[dueIndex]!;
          const queuedSit = content.situations.find((s) => s.id === queued.situationId);
          state.pendingSituationQueue.splice(dueIndex, 1);
          if (
            queuedSit &&
            (state.triggeredCounts[queuedSit.id] ?? 0) < queuedSit.maxPerLife &&
            evaluateAll(queuedSit.conditions, state)
          ) {
            session.currentSituation = queuedSit;
            session.currentSituationText = pickSituationText(session, queuedSit);
            session.currentSituationTriggeredCount = (state.triggeredCounts[queuedSit.id] ?? 0) + 1;
            return { status: "choice", fateCards };
          }
        }
      }
      const candidates = content.situations.filter(
        (s) => s.kind === "choice" && canSituationTrigger(session, s),
      );
      if (candidates.length > 0) {
        const sit = pickRandomSituation(session, candidates);
        session.currentSituation = sit;
        session.currentSituationText = pickSituationText(session, sit);
        session.currentSituationTriggeredCount = (state.triggeredCounts[sit.id] ?? 0) + 1;
        return { status: "choice", fateCards };
      }
    }
    stepOneMonth(session, content);
    if (session.state.ended) break;
  }
  if (!session.state.ended) {
    // 安全兜底：若极端内容空窗超过 200 年，以寿终结算
    session.state.alive = false;
    session.state.ended = true;
    session.state.causeOfDeath = session.state.causeOfDeath ?? "自然寿终";
  }
  finishLife(session, content);
  return { status: "ended", fateCards };
}

function drainPendingDelayed(session: LifeSession) {
  const notes = session.pendingDelayedNotes;
  session.pendingDelayedNotes = [];
  return notes;
}

export function choose(
  session: LifeSession,
  content: ContentBundle,
  actionId: string,
  stance: ResolveStance = "steady",
): ResolutionResult {
  if (session.state.ended) throw new Error("人生已结束，无法继续选择");
  const sit = session.currentSituation;
  if (!sit) throw new Error("当前没有待抉择处境，请先调用 advanceToNextChoice");
  if (!sit.actionIds.includes(actionId)) {
    throw new Error(`Action ${actionId} 不属于当前处境 ${sit.id}`);
  }
  const action = content.actions.find((a) => a.id === actionId);
  if (!action) throw new Error(`未知 Action: ${actionId}`);
  const reason = isActionAvailable(action, session.state);
  if (reason) throw new Error(`选项不可选：${reason}`);
  const result = settleChoiceInternal(session, content, sit, action, false, stance);
  session.state.nextChoiceAfterMonthIndex =
    session.state.currentMonthIndex +
    (session.state.eraPackId
      ? Math.max(getDynamicMinChoiceGap(session.state.age), sit.minGapMonths)
      : Math.max(MIN_CHOICE_GAP_FLOOR_MONTHS, sit.minGapMonths));
  result.delayedTriggered = drainPendingDelayed(session);
  if (session.state.ended) {
    result.delayedTriggered = drainPendingDelayed(session);
    finishLife(session, content);
  }
  return result;
}

export function finishLife(session: LifeSession, content: ContentBundle): LifeCard {
  if (session.lifeMode === "career" && session.careerLevelId) {
    trackCareerMilestones(session, content, session.careerLevelId);
  }
  if (session.lifeCard) return session.lifeCard;
  const state = session.state;
  state.ended = true;
  evaluateNewRelics(state, {});
  evaluateTrialProgress(session, content);
  if (!state.causeOfDeath) state.causeOfDeath = "走完了这一生";
  const candidates = content.endings
    .filter((e) => evaluateAll(e.conditions, state))
    .sort((a, b) => b.priority - a.priority);
  const ending: Ending = candidates[0] ?? content.endings[content.endings.length - 1]!;
  const loc = findLocation(content, state.locationId);
  const sortedTurning = [...session.history]
    .filter((h) => h.kind !== "world")
    .sort((a, b) => b.score - a.score || a.monthIndex - b.monthIndex);
  const picked: typeof sortedTurning = [];
  for (const item of sortedTurning) {
    if (picked.length >= 3) break;
    if (picked.every((p) => Math.abs(p.monthIndex - item.monthIndex) >= 6)) {
      picked.push(item);
    }
  }
  picked.sort((a, b) => a.monthIndex - b.monthIndex);
  const turningPoints = picked.map((p) => ({
    month: p.month,
    age: p.age,
    title: p.title,
    text: p.text,
  }));
  while (turningPoints.length < 3) {
    turningPoints.push({
      month: state.currentMonth,
      age: state.age,
      title:
        turningPoints.length === 0
          ? "出生人间"
          : turningPoints.length === 1
            ? "岁月流转"
            : "归于尘土",
      text: `在${state.archiveName}度过平凡而真实的一段光阴。`,
    });
  }
  const totalAttr = Object.values(state.attributionTotals).reduce((s, n) => s + n, 0) || 1;
  const catNameMap: Record<string, string> = {
    era: "时代",
    region: "地方",
    family: "家庭",
    accumulation: "个人积累",
    luck: "运气",
  };
  const attributionSummary: Record<string, { total: number; note: string }> = {};
  for (const cat of ["era", "region", "family", "accumulation", "luck"]) {
    const total = state.attributionTotals[cat as keyof typeof state.attributionTotals];
    const pct = Math.round((total / totalAttr) * 100);
    attributionSummary[cat] = {
      total,
      note: `${catNameMap[cat]}约占人生转折影响权重的 ${pct}%`,
    };
  }
  const portrait = state.eraPackId ? buildPortraitEnding(session) : undefined;
  const deathMonth = state.currentMonth;
  const card: LifeCard = {
    endingId: portrait ? portrait.archetypeId : ending.id,
    title: portrait ? `${portrait.archetypeTitle} · ${portrait.relationToneLabel}` : ending.title,
    birthDate: `${inputYear(state)}年${state.birthMonth}月`,
    deathDate: `${deathMonth.split("-")[0]}年${Number(deathMonth.split("-")[1])}月`,
    deathLabel: state.age >= 85 ? "寿终" : "卒年",
    locationName: state.displayLocationName ?? loc.name,
    archiveName: state.archiveName,
    summary: portrait ? portrait.archetypeSummary : ending.summary,
    epitaph: portrait ? portrait.eraEpitaph : ending.epitaph,
    turningPoints,
    attributionSummary,
    finalAttrs: { ...state.attrs },
    tags: [...state.tags],
    seed: session.seed,
    choiceCount: state.choiceCount,
    causeOfDeath: state.causeOfDeath,
    lifeMode: session.lifeMode,
    displayLocationName: state.displayLocationName ?? loc.name,
    priorLifeSummary:
      session.history.find((h) => h.title === "此前人生摘要")?.text ?? undefined,
    portrait,
    eraPackId: state.eraPackId,
    featuredStartId: state.featuredStartId,
    peopleSnapshot: state.people && state.people.length > 0 ? state.people.map((p) => ({ ...p })) : undefined,
    relicIds: state.relicIds && state.relicIds.length > 0 ? [...state.relicIds] : undefined,
    trialId: state.trialId,
  };
  session.lifeCard = card;
  return card;
}

function inputYear(state: LifeState): number {
  return state.birthYear;
}

export function toLifeRecord(session: LifeSession): LifeRecord {
  return {
    contentVersion: session.contentVersion,
    seed: session.seed,
    rngState: session.rngState,
    initialInput: { ...session.initialInput },
    currentMonth: session.state.currentMonth,
    choices: session.choices.map((c) => ({ ...c })),
    lifeCard: session.lifeCard ? { ...session.lifeCard } : undefined,
    lifeMode: session.lifeMode,
    careerLevelId: session.careerLevelId,
    customConfig: session.customConfig,
  };
}

export function replay(
  content: ContentBundle,
  source: Pick<
    LifeSession,
    "initialInput" | "seed" | "choices" | "state" | "customConfig" | "lifeMode" | "careerLevelId"
  > & { focusRecords?: LifeSession["focusRecords"] },
): LifeSession {
  const replaySession = source.customConfig
    ? createCustomLife(content, source.customConfig, {
        lifeMode: source.lifeMode ?? "custom",
        careerLevelId: source.careerLevelId,
        eraPackId: source.initialInput.eraPackId,
        featuredStartId: source.initialInput.featuredStartId,
        trialId: source.state.trialId,
      })
    : createLife(content, source.initialInput, source.seed);
  if (source.state.trialRewindsUsed) {
    replaySession.state.trialRewindsUsed = source.state.trialRewindsUsed;
  }
  const focusRecords = source.focusRecords ?? [];
  for (const record of source.choices) {
    if (record.isFateCard) continue;
    const out = advanceToNextChoice(replaySession, content);
    if (out.status === "ended" || !replaySession.currentSituation) {
      throw new Error(`回放提前结束：期待处境 ${record.situationId}`);
    }
    if (replaySession.currentSituation.id !== record.situationId) {
      throw new Error(
        `回放处境不一致：期待 ${record.situationId}，实际 ${replaySession.currentSituation.id}`,
      );
    }
    const outcomeResult = choose(
      replaySession,
      content,
      record.actionId,
      record.stance ?? "steady",
    );
    if (outcomeResult.outcomeId !== record.outcomeId) {
      throw new Error(`回放结果不一致：期待 ${record.outcomeId}，实际 ${outcomeResult.outcomeId}`);
    }
    for (const f of focusRecords) {
      if (f.afterChoiceCount === replaySession.state.choiceCount) {
        applyLifeFocus(replaySession, content, f.focusId);
      }
    }
  }
  if (
    !source.state.ended &&
    source.state.currentMonthIndex > replaySession.state.currentMonthIndex
  ) {
    // 存档发生在两次选择之间的平静月份：推进相同月数（中间无选择因此只有延迟回响与世界事件）
    const targetMonthIndex = source.state.currentMonthIndex;
    while (!replaySession.state.ended && replaySession.state.currentMonthIndex < targetMonthIndex) {
      stepOneMonth(replaySession, content);
    }
  }
  if (source.state.ended && !replaySession.state.ended) advanceToNextChoice(replaySession, content);
  return replaySession;
}

/** Phase 3/4：确定性关键分岔口重来——精准倒流回第 targetNonFateIndex 个抉择处，完整保留姿态、流年筹谋与时代试炼上下文 */
export function rewindToChoice(
  content: ContentBundle,
  source: Pick<
    LifeSession,
    "initialInput" | "seed" | "choices" | "customConfig" | "lifeMode" | "careerLevelId"
  > & { state?: Partial<LifeState>; focusRecords?: LifeSession["focusRecords"] },
  targetNonFateIndex: number,
): LifeSession {
  const nonFateChoices = source.choices.filter((c) => !c.isFateCard);
  const clampedTarget = Math.max(0, Math.min(targetNonFateIndex, nonFateChoices.length));

  const rewound = source.customConfig
    ? createCustomLife(content, source.customConfig, {
        lifeMode: source.lifeMode ?? "custom",
        careerLevelId: source.careerLevelId,
        eraPackId: source.initialInput.eraPackId,
        featuredStartId: source.initialInput.featuredStartId,
        trialId: source.state?.trialId,
      })
    : createLife(content, source.initialInput, source.seed);

  if (source.state?.trialId) {
    rewound.state.trialId = source.state.trialId;
    rewound.state.trialRewindsUsed = (source.state.trialRewindsUsed ?? 0) + 1;
  }

  const focusRecords = source.focusRecords ?? [];
  for (let i = 0; i < clampedTarget; i++) {
    const record = nonFateChoices[i]!;
    const out = advanceToNextChoice(rewound, content);
    if (out.status === "ended" || !rewound.currentSituation) break;
    choose(rewound, content, record.actionId, record.stance ?? "steady");
    for (const f of focusRecords) {
      if (f.afterChoiceCount === rewound.state.choiceCount) {
        applyLifeFocus(rewound, content, f.focusId);
      }
    }
  }

  // 推进到目标分岔口本身，等待玩家做出新选择
  advanceToNextChoice(rewound, content);
  return rewound;
}

export function findChoiceIndexByMonth(
  session: Pick<LifeSession, "choices">,
  monthStr: string,
): number {
  const nonFate = session.choices.filter((c) => !c.isFateCard);
  const exact = nonFate.findIndex((c) => fromMonthIndex(c.monthIndex).str === monthStr);
  if (exact >= 0) return exact;
  const yearPrefix = monthStr.slice(0, 4);
  const byYear = nonFate.findIndex((c) => fromMonthIndex(c.monthIndex).str.startsWith(yearPrefix));
  return byYear >= 0 ? byYear : Math.max(0, nonFate.length - 1);
}

export function serializeSession(session: LifeSession): string {
  return stableStringify(session);
}

export function deserializeSession(json: string): LifeSession {
  return LifeSessionSchema.parse(JSON.parse(json));
}
