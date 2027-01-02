import type {
  ChallengeLevelRecord,
  ContentBundle,
  EraTrial,
  LifeSession,
  StarTarget,
} from "@lifegame/schema";
import { evaluateAll } from "./conditions.js";
import { createCustomLife } from "./custom-life.js";

export interface StarEvaluationItem {
  target: StarTarget;
  achieved: boolean;
}

export interface TrialProgressSnapshot {
  trial: EraTrial;
  cleared: boolean;
  starsEarned: number;
  starResults: StarEvaluationItem[];
  newlyUnlockedStarIds: string[];
  allUnlockedStarIds: string[];
}

export interface TrialSettlement {
  trialId: string;
  trialTitle: string;
  trialCode: string;
  cleared: boolean;
  firstClear: boolean;
  starsEarned: number;
  bestStarsAfter: number;
  unlockedStarIds: string[];
  starResults: StarEvaluationItem[];
  nextTrialId: string | null;
  nextTrialTitle: string | null;
  rewindsUsed: number;
  rewindLimit: number;
  canRewind: boolean;
}

export interface CreateTrialOptions {
  randomizeSeed?: boolean;
  customSeed?: number;
}

/** 创建一局严格绑定对应 EraPack 的「时代闯关（命运试炼）」会话 */
export function createTrialLife(
  content: ContentBundle,
  trialId: string,
  opts: CreateTrialOptions = {},
): LifeSession {
  const trial = content.eraTrials.find((t) => t.id === trialId);
  if (!trial) throw new Error(`未知时代试炼关卡: ${trialId}`);

  const startCfg = structuredClone(trial.start);
  if (opts.customSeed !== undefined) {
    startCfg.seed = Math.trunc(opts.customSeed);
  } else if (opts.randomizeSeed) {
    startCfg.seed = Math.trunc((Date.now() ^ (trial.order * 2654435761)) & 0x7fffffff);
  }

  const session = createCustomLife(content, startCfg, {
    lifeMode: "career",
    careerLevelId: trial.id,
    eraPackId: trial.eraPackId,
    featuredStartId: trial.featuredStartId,
    trialId: trial.id,
  });

  // 逆风难度的试炼也给予完整 2 枚初始筹码，确保玩家有策略破局空间
  session.state.resolveChips = 2;
  session.state.maxResolveChips = 3;
  session.state.trialId = trial.id;
  session.state.trialRewindsUsed = 0;
  session.state.trialUnlockedStarIds = [];
  return session;
}

/** 实时检测时代试炼的 3 枚朱砂星印与底线通关状态 */
export function evaluateTrialProgress(
  session: LifeSession,
  content: ContentBundle,
): TrialProgressSnapshot | null {
  const trialId = session.state.trialId;
  if (!trialId) return null;
  const trial = content.eraTrials.find((t) => t.id === trialId);
  if (!trial) return null;

  const state = session.state;
  const prevUnlocked = new Set(state.trialUnlockedStarIds ?? []);
  const newlyUnlockedStarIds: string[] = [];

  const starResults: StarEvaluationItem[] = trial.starTargets.map((target) => {
    const metNow = evaluateAll(target.conditions, state);
    // 局内已达成的非终局星印（或者终局时最终判定）
    const achieved = state.ended ? metNow : prevUnlocked.has(target.id) || metNow;
    if (achieved && !prevUnlocked.has(target.id)) {
      prevUnlocked.add(target.id);
      newlyUnlockedStarIds.push(target.id);
    }
    return { target, achieved };
  });

  if (!state.ended) {
    state.trialUnlockedStarIds = Array.from(prevUnlocked);
  } else {
    // 终局以最终状态严格结算星印，避免早年短暂满足但晚年崩盘却误判
    state.trialUnlockedStarIds = starResults.filter((r) => r.achieved).map((r) => r.target.id);
  }

  const cleared =
    state.ended &&
    (trial.clearConditions.length === 0 || evaluateAll(trial.clearConditions, state));
  const starsEarned = starResults.filter((r) => r.achieved).length;

  return {
    trial,
    cleared,
    starsEarned,
    starResults,
    newlyUnlockedStarIds,
    allUnlockedStarIds: state.trialUnlockedStarIds,
  };
}

/** 计算终局时代试炼结算报告 */
export function computeTrialSettlement(
  session: LifeSession,
  content: ContentBundle,
  previousRecord?: ChallengeLevelRecord,
): TrialSettlement | null {
  const snap = evaluateTrialProgress(session, content);
  if (!snap) return null;

  const prevCleared = Boolean(previousRecord?.cleared);
  const firstClear = snap.cleared && !prevCleared;
  const mergedStarIds = Array.from(
    new Set([...(previousRecord?.unlockedStarIds ?? []), ...snap.allUnlockedStarIds]),
  );
  const bestStarsAfter = Math.max(previousRecord?.bestStars ?? 0, snap.starsEarned);

  const sortedTrials = [...content.eraTrials].sort((a, b) => a.order - b.order);
  const nextTrial = sortedTrials.find((t) => t.order > snap.trial.order) ?? null;

  const rewindsUsed = session.state.trialRewindsUsed ?? 0;
  const rewindLimit = snap.trial.rewindLimit ?? 2;
  const alreadyClearedEver = prevCleared || snap.cleared;
  const canRewind = alreadyClearedEver || rewindsUsed < rewindLimit;

  return {
    trialId: snap.trial.id,
    trialTitle: snap.trial.title,
    trialCode: snap.trial.code,
    cleared: snap.cleared,
    firstClear,
    starsEarned: snap.starsEarned,
    bestStarsAfter,
    unlockedStarIds: mergedStarIds,
    starResults: snap.starResults,
    nextTrialId: nextTrial ? nextTrial.id : null,
    nextTrialTitle: nextTrial ? nextTrial.title : null,
    rewindsUsed,
    rewindLimit,
    canRewind,
  };
}
