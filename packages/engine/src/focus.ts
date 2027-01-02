import type {
  AttrKey,
  ContentBundle,
  LifeFocusId,
  LifeSession,
  WorldEvent,
} from "@lifegame/schema";
import { ATTR_KEYS, ATTR_LABELS } from "@lifegame/schema";
import { clampAttr } from "./effects.js";
import { bondScoreToTier } from "./people.js";
import { evaluateNewRelics } from "./relics.js";
import { evaluateTrialProgress } from "./challenge.js";
import { parsePartialDate } from "./time.js";

export interface LifeFocusOption {
  id: LifeFocusId;
  title: string;
  badge: string;
  subtitle: string;
  effectText: string;
  delta: Partial<Record<AttrKey, number>>;
  bondDeltaAll?: number;
  chipDelta?: number;
}

export const LIFE_FOCUS_OPTIONS: readonly LifeFocusOption[] = [
  {
    id: "study",
    title: "灯下苦读",
    badge: "蓄学",
    subtitle: "趁着这几年静心读书、考证或琢磨一门硬手艺",
    effectText: "学识 +6 · 心气 +2 · 健康 -2",
    delta: { knowledge: 6, spirit: 2, health: -2 },
  },
  {
    id: "hustle",
    title: "攒钱谋生",
    badge: "筑底",
    subtitle: "多接活、多攒钱，为家门和即将到来的风浪垫厚底子",
    effectText: "家底 +7 · 人脉 +2 · 心气 -2",
    delta: { wealth: 7, network: 2, spirit: -2 },
  },
  {
    id: "bonds",
    title: "走亲访友",
    badge: "结缘",
    subtitle: "常回家看看、联络老友前辈，把活人的情分焐热",
    effectText: "亲情 +6 · 人脉 +6 · 全体在世亲友羁绊 +6",
    delta: { family: 6, network: 6 },
    bondDeltaAll: 6,
  },
  {
    id: "rest",
    title: "调养蓄势",
    badge: "回筹",
    subtitle: "放缓脚步养好身子骨与精气神，重新攒足破局的底气",
    effectText: "健康 +8 · 心气 +6 · 恢复 1 枚破局筹码",
    delta: { health: 8, spirit: 6 },
    chipDelta: 1,
  },
];

export interface EraForecastItem {
  id: string;
  year: number;
  name: string;
  text: string;
  isProjection: boolean;
  tacticalHint: string;
}

export interface FocusOutcome {
  focusId: LifeFocusId;
  title: string;
  delta: Partial<Record<AttrKey, number>>;
  chipsGained: number;
  bondsBoosted: number;
  newlyEarnedRelicIds: string[];
  newlyUnlockedStarIds: string[];
  summaryText: string;
}

/** 是否应在当前节点呈现「流年筹谋」幕间策略面板 */
export function shouldOfferLifeFocus(session: LifeSession): boolean {
  const st = session.state;
  if (!st.eraPackId || st.ended || st.age >= 82) return false;
  if (st.choiceCount <= 0 || st.choiceCount % 2 !== 0) return false;
  const records = session.focusRecords ?? [];
  return !records.some((r) => r.afterChoiceCount === st.choiceCount);
}

/** 扫描未来 5 年内的时代大事件，为「流年筹谋」提供可操作的时代风向雷达 */
export function getUpcomingEraForecast(
  session: LifeSession,
  content: ContentBundle,
): EraForecastItem[] {
  const st = session.state;
  if (st.historyModeOff || st.worldRules?.historyMode === "off") return [];
  const curYear = Math.floor(st.currentMonthIndex / 12);
  const horizonEnd = curYear + 5;

  const matched: Array<{ ev: WorldEvent; startYear: number }> = [];
  for (const ev of content.worldEvents) {
    if (st.worldRules?.projectionsEnabled === false && ev.isProjection) continue;
    const scopeOk =
      ev.scope === "national" ||
      ev.scope.includes(st.locationId) ||
      Boolean(st.baseLocationId && ev.scope.includes(st.baseLocationId));
    if (!scopeOk) continue;
    const startYear = parsePartialDate(ev.start).year;
    if (startYear >= curYear && startYear <= horizonEnd) {
      matched.push({ ev, startYear });
    }
  }
  matched.sort((a, b) => a.startYear - b.startYear || a.ev.id.localeCompare(b.ev.id));

  return matched.slice(0, 2).map(({ ev, startYear }) => {
    const mods = ev.environment.mods;
    const pos: string[] = [];
    const neg: string[] = [];
    for (const key of ATTR_KEYS) {
      const v = mods[key] ?? 0;
      if (v > 0) pos.push(ATTR_LABELS[key]);
      if (v < 0) neg.push(ATTR_LABELS[key]);
    }
    let tacticalHint = "顺势留心时代动向，早做蓄力。";
    if (neg.length > 0) {
      tacticalHint = `风浪将触及${neg.join("、")}，提前「攒钱谋生」或「调养蓄势」可稳住底盘。`;
    } else if (pos.length > 0) {
      tacticalHint = `时代红利偏向${pos.join("、")}，趁早「灯下苦读」或「走亲访友」更易乘势而起。`;
    }
    return {
      id: ev.id,
      year: startYear,
      name: ev.name,
      text: ev.text,
      isProjection: ev.isProjection,
      tacticalHint,
    };
  });
}

/** 确定性执行「流年筹谋」，完整记录进 session.focusRecords 与 history，支持 100% 精准回放 */
export function applyLifeFocus(
  session: LifeSession,
  content: ContentBundle,
  focusId: LifeFocusId,
): FocusOutcome {
  const opt = LIFE_FOCUS_OPTIONS.find((o) => o.id === focusId);
  if (!opt) throw new Error(`未知流年筹谋: ${focusId}`);
  const st = session.state;
  const appliedDelta: Partial<Record<AttrKey, number>> = {};

  for (const key of ATTR_KEYS) {
    let raw = opt.delta[key] ?? 0;
    if (raw === 0) continue;
    // 老式保温杯信物加成：调养蓄势时额外 +3 健康
    if (focusId === "rest" && key === "health" && (st.relicIds ?? []).includes("relic_thermos")) {
      raw += 3;
    }
    const before = st.attrs[key] ?? 50;
    let delta = raw;
    if (delta > 0) {
      const overflow75 = Math.max(0, before + delta - 75);
      delta = Math.max(1, Math.round(delta - overflow75 * 0.4));
    }
    const next = clampAttr(before + delta);
    const actual = next - before;
    st.attrs[key] = next;
    if (actual !== 0) appliedDelta[key] = actual;
  }

  let bondsBoosted = 0;
  if (opt.bondDeltaAll && st.people && st.people.length > 0) {
    for (const p of st.people) {
      if (!p.alive) continue;
      p.bondScore = Math.max(-100, Math.min(100, p.bondScore + opt.bondDeltaAll));
      p.bond = bondScoreToTier(p.bondScore);
      bondsBoosted += 1;
    }
  }

  let chipsGained = 0;
  if (opt.chipDelta) {
    const beforeChips = st.resolveChips ?? 2;
    const maxChips = st.maxResolveChips ?? 3;
    st.resolveChips = Math.min(maxChips, beforeChips + opt.chipDelta);
    chipsGained = st.resolveChips - beforeChips;
  }

  session.focusRecords = session.focusRecords ?? [];
  session.focusRecords.push({
    monthIndex: st.currentMonthIndex,
    age: st.age,
    focusId,
    afterChoiceCount: st.choiceCount,
  });

  const newlyEarnedRelicIds = evaluateNewRelics(st, { focusCount: session.focusRecords.length });
  const trialEval = evaluateTrialProgress(session, content);
  const newlyUnlockedStarIds = trialEval ? trialEval.newlyUnlockedStarIds : [];

  const summaryText =
    focusId === "study"
      ? "这几年你在台灯下沉住气啃书练艺，底子厚实了不少。"
      : focusId === "hustle"
        ? "这几年你脚踏实地攒下积蓄，手头宽裕了，遇事也更有底气。"
        : focusId === "bonds"
          ? "你常惦记着家里与旧交，人情冷暖里多了几双肯拉你一把的手。"
          : chipsGained > 0
            ? "你缓下节奏养精蓄锐，不仅身子骨硬朗起来，也重新攒回一枚破局筹码。"
            : "你缓下节奏调养身心，精气神重新饱满起来。";

  session.history.push({
    monthIndex: st.currentMonthIndex,
    month: st.currentMonth,
    age: st.age,
    kind: "focus",
    title: `流年筹谋：${opt.title}`,
    text: summaryText,
    score: 6,
    delta: { ...appliedDelta },
  });

  return {
    focusId,
    title: opt.title,
    delta: appliedDelta,
    chipsGained,
    bondsBoosted,
    newlyEarnedRelicIds,
    newlyUnlockedStarIds,
    summaryText,
  };
}
