import type { KeyPerson, StageVisual } from "@lifegame/schema";
import { resolvePortraitAsset } from "./portraits";

interface StageViewportProps {
  visual: StageVisual;
  dimmed?: boolean;
  actor?: KeyPerson | null;
  actorLabelFallback?: string;
}

const ACTOR_FALLBACK_NAMES: Record<string, { name: string; role: string }> = {
  father: { name: "父亲", role: "家门脊梁" },
  mother: { name: "母亲", role: "灯火守望" },
  friend: { name: "发小", role: "同路旧交" },
  mentor: { name: "老周师傅", role: "车间前辈" },
  partner: { name: "林敏", role: "同行伴侣" },
};

export function StageViewport({
  visual,
  dimmed = false,
  actor,
  actorLabelFallback,
}: StageViewportProps) {
  const motionClass = `stage-motion-${visual.cameraMotion ?? "slow_in"}`;
  const emotionClass = `stage-emotion-${visual.emotion ?? "calm"}`;

  const portraitUrl = resolvePortraitAsset({
    person: actor,
    actorAsset: visual.actorAsset,
    speaker: actorLabelFallback,
  });

  const displayActor = actor
    ? {
        char: actor.role.slice(0, 1),
        title: `${actor.role} · ${actor.name}`,
        status: `${actor.age}岁 · ${actor.statusTag}`,
        portraitUrl,
      }
    : visual.actorAsset
      ? (() => {
          const fb = ACTOR_FALLBACK_NAMES[visual.actorAsset] ?? {
            name: actorLabelFallback ?? visual.actorAsset,
            role: "关键人物",
          };
          return {
            char: fb.name.slice(0, 1),
            title: fb.name,
            status: fb.role,
            portraitUrl,
          };
        })()
      : null;

  return (
    <div className={`stage-viewport ${emotionClass}`}>
      {visual.mode === "realistic_video" && visual.videoUrl ? (
        <video
          key={visual.videoUrl}
          className={`stage-bg-media ${dimmed ? "stage-bg-media--dim" : ""}`}
          src={visual.videoUrl}
          poster={visual.posterUrl ?? visual.bgAsset}
          autoPlay
          muted
          playsInline
          loop={visual.loop ?? true}
        />
      ) : (
        <img
          key={`${visual.bgAsset}-${visual.cameraMotion}`}
          className={`stage-bg-media ${motionClass} ${dimmed ? "stage-bg-media--dim" : ""}`}
          src={visual.bgAsset}
          alt="时代舞台"
        />
      )}

      <div className="stage-vignette" />

      {displayActor && (
        <div className="stage-actor-wrap" key={displayActor.title}>
          <div className="stage-actor-card">
            {displayActor.portraitUrl ? (
              <img
                className="stage-actor-portrait"
                src={displayActor.portraitUrl}
                alt={displayActor.title}
              />
            ) : (
              <div className="stage-actor-avatar">{displayActor.char}</div>
            )}
            <div className="stage-actor-meta">
              <div className="stage-actor-name">{displayActor.title}</div>
              <div className="stage-actor-status">{displayActor.status}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
