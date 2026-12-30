import type {
  ContentBundle,
  LifeSession,
  NarrativeBeat,
  PlaybackPlan,
  TransitionVideo,
} from "@lifegame/schema";

export interface DirectorOptions {
  recentVideoIds?: string[];
}

export function deriveLifeStage(age: number): string {
  if (age < 14) return "childhood";
  if (age < 30) return "youth";
  if (age < 45) return "career";
  if (age < 60) return "midlife";
  return "late";
}

export function matchTransitionVideo(
  plan: Pick<PlaybackPlan, "videoId">,
  content: ContentBundle,
): TransitionVideo | undefined {
  return content.transitionVideos.find((v) => v.id === plan.videoId);
}

function filterCandidates(
  candidates: TransitionVideo[],
  recent: string[],
): TransitionVideo[] {
  if (candidates.length === 0) return [];
  const last = recent[recent.length - 1];
  const lastTwoSame = recent.length >= 2 && recent[recent.length - 1] === recent[recent.length - 2];
  const prev = recent[recent.length - 2];
  // 优先排除上一次使用过的视频；若前两次相同则强制换片
  const fresh = candidates.filter((c) => {
    if (lastTwoSame && c.id === last) return false;
    if (c.id === last) return false;
    if (recent.length >= 3 && recent.slice(-c.cooldown || 2).includes(c.id)) return false;
    void prev;
    return true;
  });
  return fresh.length > 0 ? fresh : candidates.filter((c) => !(lastTwoSame && c.id === last));
}

export function createNarrativeDirector(
  content: ContentBundle,
  initialRecentIds: string[] = [],
) {
  const recentVideoIds = [...initialRecentIds];
  const byId = new Map(content.transitionVideos.map((v) => [v.id, v]));
  const pickVideo = (pool: TransitionVideo[]): TransitionVideo | undefined => {
    const filtered = filterCandidates(pool, recentVideoIds);
    if (filtered.length === 0) return undefined;
    const sorted = [...filtered].sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
    return sorted[0]!;
  };

  const planBeat = (beat: NarrativeBeat): PlaybackPlan => {
    const action = content.actions.find((a) => a.id === beat.actionId);
    const outcome = content.outcomes.find((o) => o.id === beat.outcomeId);
    const stageChanged = beat.stageAfter !== beat.stageBefore;

    if (stageChanged) {
      const rules = content.stageTransitionRules.filter((r) => {
        if (r.toStage !== beat.stageAfter && !beat.stageAfter.includes(r.toStage)) return false;
        if (r.fromStage && r.fromStage !== beat.stageBefore) return false;
        return true;
      });
      const ruleVideos = rules
        .map((r) => byId.get(r.videoId))
        .filter((v): v is TransitionVideo => Boolean(v));
      const byStagePool = content.transitionVideos.filter(
        (v) => v.tier === "stage_enter" && v.tags.includes(beat.stageAfter),
      );
      const chosenStage =
        pickVideo(ruleVideos) ??
        pickVideo(byStagePool) ??
        pickVideo(content.transitionVideos.filter((v) => v.tier === "stage_enter")) ??
        pickVideo(content.transitionVideos.filter((v) => v.tier === "choice_echo"));
      if (chosenStage) return toPlan(chosenStage, beat.resultSummary, beat.levelId);
    }

    const outcomeVideo = outcome?.transitionVideoId ? byId.get(outcome.transitionVideoId) : undefined;
    if (outcomeVideo && recentVideoIds[recentVideoIds.length - 1] !== outcomeVideo.id) {
      return toPlan(outcomeVideo, beat.resultSummary, beat.levelId);
    }

    const defaultVideo = action?.transitionVideoId ? byId.get(action.transitionVideoId) : undefined;
    const fallbackPool = content.transitionVideos.filter((v) => v.tier === "choice_echo");
    const chosen =
      (defaultVideo && filterCandidates([defaultVideo], recentVideoIds).length > 0
        ? defaultVideo
        : undefined) ?? pickVideo(fallbackPool);
    if (!chosen) throw new Error("没有可用的转场视频（内容校验应保证 Action 已映射视频）");
    return toPlan(chosen, beat.resultSummary, beat.levelId);
  };

  const planLevelIntro = (levelId: string): PlaybackPlan => {
    const level = content.careerLevels.find((l) => l.id === levelId);
    if (!level) throw new Error(`未知关卡: ${levelId}`);
    const video = byId.get(level.introVideoId);
    if (!video) throw new Error(`关卡 ${levelId} 缺少开场视频`);
    recentVideoIds.push(video.id);
    return toPlan(video, `进入关卡：${level.title}`, levelId);
  };

  const planLevelOutro = (levelId: string, resultSummary: string): PlaybackPlan => {
    const level = content.careerLevels.find((l) => l.id === levelId);
    if (!level) throw new Error(`未知关卡: ${levelId}`);
    const video = byId.get(level.outroVideoId);
    if (!video) throw new Error(`关卡 ${levelId} 缺少收尾视频`);
    recentVideoIds.push(video.id);
    return toPlan(video, resultSummary, levelId);
  };

  return {
    planBeat: (beat: NarrativeBeat) => {
      const plan = planBeat(beat);
      recentVideoIds.push(plan.videoId);
      if (recentVideoIds.length > 12) recentVideoIds.shift();
      return plan;
    },
    planLevelIntro: (levelId: string) => {
      const plan = planLevelIntro(levelId);
      if (recentVideoIds.length > 12) recentVideoIds.shift();
      return plan;
    },
    planLevelOutro: (levelId: string, summary: string) => {
      const plan = planLevelOutro(levelId, summary);
      if (recentVideoIds.length > 12) recentVideoIds.shift();
      return plan;
    },
    getRecentVideoIds: () => [...recentVideoIds],
  };
}

function toPlan(video: TransitionVideo, resultSummary: string, levelId?: string): PlaybackPlan {
  return {
    videoId: video.id,
    tier: video.tier,
    videoUrl: video.videoUrl,
    lowVideoUrl: video.lowVideoUrl,
    audioUrl: video.audioUrl,
    posterUrl: video.posterUrl,
    subtitleText: video.subtitleText,
    durationMs: video.durationMs,
    canSkip: true,
    fallbackPoster: video.posterUrl,
    fallbackText: `${video.subtitleText} · ${resultSummary}`,
    resultSummary,
    levelId,
  };
}

export interface LevelResultSummary {
  levelId: string;
  levelTitle: string;
  endingId: string;
  endingTitle: string;
  achievedObjectiveIds: string[];
  achievedObjectives: { id: string; title: string; achieved: boolean }[];
  unlockedAchievementIds: string[];
  newlyUnlockedAchievementIds: string[];
  totalAchievementsInLevel: number;
  firstClear: boolean;
  nextLevelId: string | null;
  achievements: { id: string; title: string; description: string; shareText: string; newlyUnlocked: boolean }[];
}

export function computeLevelResult(
  content: ContentBundle,
  session: LifeSession,
  alreadyCompletedLevelIds: string[],
  previouslyUnlockedAchievementIds: string[],
): LevelResultSummary | null {
  if (session.lifeMode !== "career" || !session.careerLevelId || !session.lifeCard) return null;
  const level = content.careerLevels.find((l) => l.id === session.careerLevelId);
  if (!level) return null;
  const milestones = session.state.careerMilestones ?? [];
  const achievedSet = new Set(milestones);
  const achievedObjectiveIds = level.objectives
    .filter((o) => achievedSet.has(o.id))
    .map((o) => o.id);
  const unlocked = milestones.filter((id) => level.achievements.some((a) => a.id === id));
  const unlockedSet = new Set(unlocked);
  const prevAch = new Set(previouslyUnlockedAchievementIds);
  const firstClear = !alreadyCompletedLevelIds.includes(level.id);
  const next = content.careerLevels
    .filter((l) => l.order > level.order)
    .sort((a, b) => a.order - b.order)[0];
  const nextLevelId = next ? next.id : null;
  return {
    levelId: level.id,
    levelTitle: level.title,
    endingId: session.lifeCard.endingId,
    endingTitle: session.lifeCard.title,
    achievedObjectiveIds,
    achievedObjectives: level.objectives.map((o) => ({
      id: o.id,
      title: o.title,
      achieved: achievedObjectiveIds.includes(o.id),
    })),
    unlockedAchievementIds: level.achievements
      .filter((a) => unlockedSet.has(a.id))
      .map((a) => a.id),
    newlyUnlockedAchievementIds: level.achievements
      .filter((a) => unlockedSet.has(a.id) && !prevAch.has(a.id))
      .map((a) => a.id),
    totalAchievementsInLevel: level.achievements.length,
    firstClear,
    nextLevelId,
    achievements: level.achievements.map((a) => ({
      id: a.id,
      title: a.title,
      description: a.description,
      shareText: a.shareText,
      newlyUnlocked: unlockedSet.has(a.id) && !prevAch.has(a.id),
    })),
  };
}
