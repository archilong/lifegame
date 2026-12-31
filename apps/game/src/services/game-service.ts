import { contentBundle } from "@lifegame/content/browser";
import type { CustomStartConfig, LifeInput, LifeSession, ResolutionResult } from "@lifegame/schema";
import {
  advanceToNextChoice,
  choose as engineChoose,
  computeLevelResult,
  createLife,
  createCustomLife,
  decodeFateCode,
  encodeFateCode,
  findChoiceIndexByMonth,
  getCurrentChoices,
  replay as engineReplay,
  rewindToChoice,
} from "@lifegame/engine";
export { decodeFateCode, encodeFateCode, findChoiceIndexByMonth };
import type { LevelResultSummary } from "@lifegame/engine";
import type { ChoiceOptionView } from "@lifegame/engine";
import {
  saveSession,
  recordFinishedLife,
  loadCampaignProgress,
  saveCampaignProgress,
  StorageAdapter,
  clearSession,
} from "./storage.js";
export const content = contentBundle;

const recordedSessions = new WeakSet<LifeSession>();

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
  saveSession(storage, session);
  return session;
}

export function startCustomLife(
  storage: StorageAdapter,
  config: CustomStartConfig,
  opts: { lifeMode?: "custom" | "career"; careerLevelId?: string; eraPackId?: string } = {},
): LifeSession {
  const session = createCustomLife(content, config, opts);
  saveSession(storage, session);
  return session;
}

export function rewindLifeToChoice(
  storage: StorageAdapter,
  source: LifeSession,
  targetNonFateIndex: number,
): LifeSession {
  const rewound = rewindToChoice(content, source, targetNonFateIndex);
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

export function finishSessionNow(storage: StorageAdapter, session: LifeSession): LevelResultSummary | null {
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
export function getChoices(session: LifeSession): ChoiceOptionView[] {
  return getCurrentChoices(session, content);
}
export function chooseAndAdvance(
  storage: StorageAdapter,
  session: LifeSession,
  actionId: string,
): { result: ResolutionResult; ended: boolean; nextFateCards: ResolutionResult[] } {
  const result = engineChoose(session, content, actionId);
  saveSession(storage, session);
  if (session.state.ended) {
    recordIfFinished(storage, session);
    saveSession(storage, session);
    return { result, ended: true, nextFateCards: [] };
  }
  return { result, ended: false, nextFateCards: [] };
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
