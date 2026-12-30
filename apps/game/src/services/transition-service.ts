import type { LifeSession, PlaybackPlan, ResolutionResult, TransitionVideo } from "@lifegame/schema";
import { ATTR_LABELS, type AttrKey } from "@lifegame/schema";
import { createNarrativeDirector, deriveLifeStage } from "@lifegame/engine";
import { content } from "./game-service";

type Director = ReturnType<typeof createNarrativeDirector>;
let cachedDirector: { version: string; director: Director } | null = null;

export function getDirector(): Director {
  if (!cachedDirector || cachedDirector.version !== content.contentVersion) {
    cachedDirector = { version: content.contentVersion, director: createNarrativeDirector(content) };
  }
  return cachedDirector.director;
}

export function summarizeResult(result: ResolutionResult): string {
  const deltas = Object.entries(result.finalDelta)
    .filter(([, v]) => v !== 0)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 3);
  const parts = deltas.map(([k, v]) => `${ATTR_LABELS[k as AttrKey] ?? k} ${v > 0 ? "+" : ""}${v}`);
  return `你选择${result.actionLabel}：${parts.length > 0 ? parts.join("，") : "心境有了一点变化"}`;
}

export function buildPlanForResult(
  beforeAge: number,
  beforeLocationId: string,
  after: LifeSession,
  result: ResolutionResult,
): PlaybackPlan {
  const beat = {
    actionId: result.actionId,
    outcomeId: result.outcomeId,
    stageBefore: deriveLifeStage(beforeAge),
    stageAfter: deriveLifeStage(after.state.age),
    resultSummary: summarizeResult(result),
    age: after.state.age,
    locationId: after.state.locationId,
    isEnded: after.state.ended,
    levelId: after.careerLevelId,
  };
  void beforeLocationId;
  return getDirector().planBeat(beat);
}

export function buildPlanByVideoId(videoId: string, summary: string): PlaybackPlan {
  const v: TransitionVideo | undefined = content.transitionVideos.find((item) => item.id === videoId);
  if (!v) throw new Error(`未知视频 ${videoId}`);
  const dir = getDirector();
  if (v.tier === "level_intro" && v.levelId) return dir.planLevelIntro(v.levelId);
  return {
    videoId: v.id,
    tier: v.tier,
    videoUrl: v.videoUrl,
    lowVideoUrl: v.lowVideoUrl,
    audioUrl: v.audioUrl,
    posterUrl: v.posterUrl,
    subtitleText: v.subtitleText,
    durationMs: v.durationMs,
    canSkip: true,
    fallbackPoster: v.posterUrl,
    fallbackText: `${v.subtitleText} · ${summary}`,
    resultSummary: summary,
    levelId: v.levelId,
  };
}

export function buildOutroPlan(levelId: string, summary: string): PlaybackPlan {
  return getDirector().planLevelOutro(levelId, summary);
}

export function preloadVideoAssets(plans: PlaybackPlan[]): void {
  if (typeof document === "undefined") return;
  for (const p of plans.slice(0, 2)) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = p.posterUrl;
    document.head.appendChild(link);
  }
}
