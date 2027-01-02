import { contentBundle } from "@lifegame/content/browser";
import type {
  ChallengeProgressData,
  ContentBundle,
  CustomStartConfig,
  LifeFocusId,
  LifeInput,
  LifeSession,
  ResolutionResult,
  ResolveStance,
} from "@lifegame/schema";
import {
  advanceToNextChoice,
  applyLifeFocus,
  choose as engineChoose,
  computeLevelResult,
  computeTrialSettlement,
  createCustomLife,
  createLife,
  createTrialLife,
  decodeFateCode,
  encodeFateCode,
  evaluateTrialProgress,
  findChoiceIndexByMonth,
  getAllRelics,
  getCurrentChoices,
  getRelicById,
  getUpcomingEraForecast,
  LIFE_FOCUS_OPTIONS,
  replay as engineReplay,
  rewindToChoice,
  shouldOfferLifeFocus,
} from "@lifegame/engine";
import type {
  ChoiceOptionView,
  CreateTrialOptions,
  EraForecastItem,
  FocusOutcome,
  LevelResultSummary,
  TrialProgressSnapshot,
  TrialSettlement,
} from "@lifegame/engine";
import {
  clearSession,
  loadCampaignProgress,
  loadTrialProgress,
  recordFinishedLife,
  recordTrialSettlement,
  saveCampaignProgress,
  saveSession,
  StorageAdapter,
} from "./storage.js";

export {
  decodeFateCode,
  encodeFateCode,
  findChoiceIndexByMonth,
  getAllRelics,
  getRelicById,
  LIFE_FOCUS_OPTIONS,
  shouldOfferLifeFocus,
};
export type {
  ChoiceOptionView,
  EraForecastItem,
  FocusOutcome,
  TrialProgressSnapshot,
  TrialSettlement,
};

export const content: ContentBundle = contentBundle as unknown as ContentBundle;

const recordedSessions = new WeakSet<LifeSession>();
const LAST_TRIAL_SETTLEMENT_KEY = "lifegame:v4:last-trial-settlement";

/** 每章首关默认解锁，让玩家既可立即体验任意时代，又能享受章内递进解锁与全 27 星印收集 */
export function getDefaultUnlockedTrialIds(): string[] {
  const firstPerChapter = content.trialChapters
    .map((ch) => ch.trialIds[0])
    .filter((id): id is string => Boolean(id));
  if (firstPerChapter.length > 0) return firstPerChapter;
  return content.eraTrials[0] ? [content.eraTrials[0].id] : [];
}

export function getTrialProgress(storage: StorageAdapter): ChallengeProgressData {
  return loadTrialProgress(storage, getDefaultUnlockedTrialIds());
}

export function getTrialSnapshot(session: LifeSession): TrialProgressSnapshot | null {
  return evaluateTrialProgress(session, content);
}

export function getTrialSettlementForSession(
  storage: StorageAdapter,
  session: LifeSession,
): TrialSettlement | null {
  if (!session.state.trialId) return null;
  const cached = storage.getItem(LAST_TRIAL_SETTLEMENT_KEY);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as TrialSettlement;
      if (parsed.trialId === session.state.trialId) return parsed;
    } catch {
      // fallback to fresh compute
    }
  }
  const progress = getTrialProgress(storage);
  return computeTrialSettlement(session, content, progress.records[session.state.trialId]);
}

function recordIfFinished(storage: StorageAdapter, session: LifeSession): LevelResultSummary | null {
  if (!session.lifeCard) return null;
  if (recordedSessions.has(session)) {
    const prev = storage.getItem("lifegame:last-level-result");
    try {
      return prev ? (JSON.parse(prev) as LevelResultSummary) : null;
    } catch {
      return null;
    }
  }
  recordedSessions.add(session);
  recordFinishedLife(storage, session);

  // v4 时代闯关（命运试炼）终局结算与解锁持久化
  if (session.state.trialId) {
    const progress = getTrialProgress(storage);
    const prevRec = progress.records[session.state.trialId];
    const settlement = computeTrialSettlement(session, content, prevRec);
    if (settlement) {
      recordTrialSettlement(
        storage,
        settlement,
        getDefaultUnlockedTrialIds(),
        session.lifeCard.portrait?.archetypeTitle ?? session.lifeCard.title,
      );
      storage.setItem(LAST_TRIAL_SETTLEMENT_KEY, JSON.stringify(settlement));
    }
    return null;
  }

  storage.removeItem(LAST_TRIAL_SETTLEMENT_KEY);

  if (session.lifeMode === "career" && session.careerLevelId) {
    const progress = loadCampaignProgress(storage, content.careerLevels[0]!.id);
    const result = computeLevelResult(
      content,
      session,
      progress.completedLevelIds,
      progress.unlockedAchievementIds,
    );
    if (result) {
      if (!progress.completedLevelIds.includes(session.careerLevelId))
        progress.completedLevelIds.push(session.careerLevelId);
      if (result.nextLevelId && !progress.unlockedLevelIds.includes(result.nextLevelId))
        progress.unlockedLevelIds.push(result.nextLevelId);
      for (const id of result.unlockedAchievementIds) {
        if (!progress.unlockedAchievementIds.includes(id)) {
          progress.unlockedAchievementIds.push(id);
          progress.achievementUnlockedAt[id] = new Date().toISOString();
        }
      }
      progress.bestEndingByLevel[session.careerLevelId] = session.lifeCard.endingId;
      saveCampaignProgress(storage, progress);
      storage.setItem("lifegame:last-level-result", JSON.stringify(result));
    }
    return result;
  }
  storage.removeItem("lifegame:last-level-result");
  return null;
}

export function startNewLife(
  storage: StorageAdapter,
  input: LifeInput,
  seed = Date.now() % 2147483647,
): LifeSession {
  const session = createLife(content, input, seed);
  storage.removeItem(LAST_TRIAL_SETTLEMENT_KEY);
  saveSession(storage, session);
  return session;
}

export function startCustomLife(
  storage: StorageAdapter,
  config: CustomStartConfig,
  opts: {
    lifeMode?: "custom" | "career";
    careerLevelId?: string;
    eraPackId?: string;
    featuredStartId?: string;
    trialId?: string;
  } = {},
): LifeSession {
  const session = createCustomLife(content, config, opts);
  storage.removeItem(LAST_TRIAL_SETTLEMENT_KEY);
  saveSession(storage, session);
  return session;
}

export function startTrialLife(
  storage: StorageAdapter,
  trialId: string,
  opts: CreateTrialOptions = {},
): LifeSession {
  const session = createTrialLife(content, trialId, opts);
  storage.removeItem(LAST_TRIAL_SETTLEMENT_KEY);
  saveSession(storage, session);
  return session;
}

export function rewindLifeToChoice(
  storage: StorageAdapter,
  source: LifeSession,
  targetNonFateIndex: number,
): LifeSession {
  const rewound = rewindToChoice(content, source, targetNonFateIndex);
  storage.removeItem(LAST_TRIAL_SETTLEMENT_KEY);
  saveSession(storage, rewound);
  return rewound;
}

export function startCareerLevel(
  storage: StorageAdapter,
  levelId: string,
): { session: LifeSession; introVideoId: string } {
  const level = content.careerLevels.find((l) => l.id === levelId);
  if (!level) throw new Error(`未知关卡: ${levelId}`);
  const session = startCustomLife(storage, level.start, {
    lifeMode: "career",
    careerLevelId: level.id,
  });
  return { session, introVideoId: level.introVideoId };
}

export function finishSessionNow(
  storage: StorageAdapter,
  session: LifeSession,
): LevelResultSummary | null {
  const levelResult = recordIfFinished(storage, session);
  saveSession(storage, session);
  return levelResult;
}

export function computeCurrentLevelResult(
  session: LifeSession,
  alreadyCompletedBefore: string[],
  alreadyUnlockedBefore: string[],
): LevelResultSummary | null {
  return computeLevelResult(content, session, alreadyCompletedBefore, alreadyUnlockedBefore);
}

export function advance(session: LifeSession): { fateCards: ResolutionResult[]; ended: boolean } {
  const out = advanceToNextChoice(session, content);
  return { fateCards: out.fateCards, ended: out.status === "ended" };
}

export function getChoices(
  session: LifeSession,
  stance: ResolveStance = "steady",
): ChoiceOptionView[] {
  return getCurrentChoices(session, content, stance);
}

export function getEraForecast(session: LifeSession): EraForecastItem[] {
  return getUpcomingEraForecast(session, content);
}

export function commitLifeFocus(
  storage: StorageAdapter,
  session: LifeSession,
  focusId: LifeFocusId,
): FocusOutcome {
  const outcome = applyLifeFocus(session, content, focusId);
  saveSession(storage, session);
  return outcome;
}

export function chooseAndAdvance(
  storage: StorageAdapter,
  session: LifeSession,
  actionId: string,
  stance: ResolveStance = "steady",
): {
  result: ResolutionResult;
  ended: boolean;
  nextFateCards: ResolutionResult[];
  offerFocus: boolean;
} {
  const result = engineChoose(session, content, actionId, stance);
  saveSession(storage, session);
  if (session.state.ended) {
    recordIfFinished(storage, session);
    saveSession(storage, session);
    return { result, ended: true, nextFateCards: [], offerFocus: false };
  }
  return {
    result,
    ended: false,
    nextFateCards: [],
    offerFocus: shouldOfferLifeFocus(session),
  };
}

export function proceedNextChoice(
  storage: StorageAdapter,
  session: LifeSession,
): { fateCards: ResolutionResult[]; ended: boolean } {
  const out = advance(session);
  saveSession(storage, session);
  if (out.ended) {
    recordIfFinished(storage, session);
    saveSession(storage, session);
  }
  return out;
}

export function verifyReplay(session: LifeSession): boolean {
  const r = engineReplay(content, session);
  return r.lifeCard?.endingId === session.lifeCard?.endingId;
}

export { clearSession };
