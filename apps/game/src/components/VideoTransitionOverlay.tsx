import React, { useEffect, useRef, useState } from "react";
import { View, Text, Video } from "@tarojs/components";
import type { PlaybackPlan, PlaybackState } from "@lifegame/schema";
import { useBackOverlay } from "../hooks/useBackOverlay";

interface Props {
  plan: PlaybackPlan;
  muted: boolean;
  dataSaver?: boolean;
  subtitlesOn?: boolean;
  onFinished: (reason: "ended" | "skipped" | "error") => void;
}

declare global {
  interface Window {
    __lifegameTransitionEvents?: Array<{ type: string; videoId?: string; at: number }>;
  }
}

function recordEvent(type: string, videoId?: string) {
  if (typeof window === "undefined") return;
  window.__lifegameTransitionEvents = window.__lifegameTransitionEvents ?? [];
  window.__lifegameTransitionEvents.push({ type, videoId, at: performance.now() });
}

export default function VideoTransitionOverlay({
  plan,
  muted,
  dataSaver = false,
  subtitlesOn = true,
  onFinished,
}: Props) {
  const [phase, setPhase] = useState<PlaybackState>("blackout");
  const [canSkip, setCanSkip] = useState(false);
  const [needTapToPlay, setNeedTapToPlay] = useState(false);
  const [subOn, setSubOn] = useState(subtitlesOn);
  const [isMuted, setIsMuted] = useState(muted);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const phaseRef = useRef<PlaybackState>("blackout");
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  const changePhase = (p: PlaybackState) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const finishOnce = (reason: "ended" | "skipped" | "error") => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    recordEvent(`finish_${reason}`, plan.videoId);
    onFinishedRef.current(reason);
  };

  const triggerFallback = (kind: string) => {
    if (finishedRef.current) return;
    recordEvent("fallback", `${plan.videoId}:${kind}`);
    changePhase("error");
    setTimeout(() => {
      if (finishedRef.current) return;
      changePhase("revealing");
      setTimeout(() => finishOnce("error"), 160);
    }, 1000);
  };

  useEffect(() => {
    recordEvent("overlay_open", plan.videoId);
    const t1 = setTimeout(() => {
      if (finishedRef.current) return;
      recordEvent("blackout_done", plan.videoId);
      changePhase("playing");
    }, 160);
    return () => clearTimeout(t1);
  }, [plan.videoId]);

  useEffect(() => {
    if (phase !== "playing") return;
    recordEvent("video_mount", plan.videoId);
    if (process.env.TARO_ENV !== "h5") {
      const tEnd = setTimeout(() => {
        if (finishedRef.current || phaseRef.current !== "playing") return;
        recordEvent("video_ended_fallback_timer", plan.videoId);
        changePhase("revealing");
        setTimeout(() => finishOnce("ended"), 180);
      }, Math.max(1800, plan.durationMs));
      const tEndSkip = setTimeout(() => {
        if (!finishedRef.current) setCanSkip(true);
      }, 300);
      return () => {
        clearTimeout(tEnd);
        clearTimeout(tEndSkip);
      };
    }
    const video = videoRef.current;
    if (video) {
      video.muted = isMuted;
      const p = video.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {
          if (finishedRef.current) return;
          setNeedTapToPlay(true);
          recordEvent("autoplay_blocked", plan.videoId);
        });
      }
    }
    const tSkip = setTimeout(() => {
      if (!finishedRef.current) setCanSkip(true);
    }, 300);
    const tGuard = setTimeout(() => {
      if (!finishedRef.current) triggerFallback("timeout");
    }, 6000);
    return () => {
      clearTimeout(tSkip);
      clearTimeout(tGuard);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const handleEnded = () => {
    if (finishedRef.current || phaseRef.current !== "playing") return;
    recordEvent("video_ended", plan.videoId);
    changePhase("revealing");
    setTimeout(() => finishOnce("ended"), 180);
  };

  useBackOverlay(true, () => {
    changePhase("skipped");
    finishOnce("skipped");
  });

  const src = dataSaver && plan.lowVideoUrl ? plan.lowVideoUrl : plan.videoUrl;
  const showPoster = phase === "error";

  return (
    <View
      className={`transition-overlay ${phase === "blackout" || phase === "revealing" ? "transition-blackout" : ""}`}
      data-testid="transition-overlay"
      data-phase={phase}
      data-video-id={plan.videoId}
      onClick={(e) => e.stopPropagation()}
    >
      {phase !== "blackout" && phase !== "revealing" && (
        <View className="transition-stage">
          {process.env.TARO_ENV !== "h5" && !showPoster && (
            <Video
              src={src}
              poster={plan.posterUrl}
              className="transition-video"
              controls={false}
              autoplay
              loop={false}
              muted={isMuted}
              showFullscreenBtn={false}
              onEnded={handleEnded}
              onError={() => triggerFallback("weapp_video_error")}
            />
          )}
          {process.env.TARO_ENV === "h5" &&
            React.createElement("video", {
              ref: videoRef,
              className: "transition-video",
              src: showPoster ? undefined : src,
              poster: plan.posterUrl,
              playsInline: true,
              webkitPlaysInline: true,
              muted: isMuted,
              autoPlay: true,
              preload: "auto",
              "data-testid": "transition-video-el",
              onEnded: handleEnded,
              onError: () => triggerFallback("video_error"),
            })}
          {showPoster && (
            <img src={plan.posterUrl} alt="转场海报" className="transition-video" data-testid="transition-poster-fallback" />
          )}
          {needTapToPlay && phase === "playing" && (
            <View
              className="transition-tap-resume"
              data-testid="transition-tap-resume"
              onClick={() => {
                const v = videoRef.current;
                setNeedTapToPlay(false);
                if (v) {
                  v.muted = isMuted;
                  void v.play().catch(() => undefined);
                }
              }}
            >
              <Text>点击继续播放</Text>
            </View>
          )}
          {subOn && (
            <View className="transition-subtitle" data-testid="transition-subtitle">
              <Text>{plan.subtitleText}</Text>
            </View>
          )}
          <View className="transition-bottom-bar">
            <View style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <View
                className="transition-mini-btn"
                data-testid="transition-mute-btn"
                onClick={() => {
                  const next = !isMuted;
                  setIsMuted(next);
                  if (videoRef.current) videoRef.current.muted = next;
                }}
              >
                {isMuted ? "静音中" : "有声"}
              </View>
              <View className="transition-mini-btn" onClick={() => setSubOn(!subOn)}>
                {subOn ? "字幕开" : "字幕关"}
              </View>
            </View>
            {canSkip && phase === "playing" && (
              <View
                className="transition-skip-btn"
                data-testid="transition-skip-btn"
                onClick={() => {
                  changePhase("skipped");
                  finishOnce("skipped");
                }}
              >
                跳过转场 ›
              </View>
            )}
          </View>
        </View>
      )}
      <View className="transition-progress-dots">
        <View className={`transition-dot ${phase === "blackout" ? "active" : ""}`} />
        <View className={`transition-dot ${phase === "playing" ? "active" : ""}`} />
        <View className={`transition-dot ${phase === "revealing" ? "active" : ""}`} />
      </View>
    </View>
  );
}
