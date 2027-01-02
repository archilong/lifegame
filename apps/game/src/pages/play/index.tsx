import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Taro from "@tarojs/taro";
import type {
  AttrKey,
  KeyPerson,
  LifeFocusId,
  LifeSession,
  OutcomeTier,
  ResolutionResult,
  ResolveStance,
  StageBeat,
  StageVisual,
} from "@lifegame/schema";
import { ATTR_KEYS, ATTR_LABELS } from "@lifegame/schema";
import { StageViewport } from "../../components/StageViewport";
import { ArchiveJournalModal, type JournalTabKey } from "../../components/ArchiveJournalModal";
import {
  chooseAndAdvance,
  commitLifeFocus,
  content,
  findChoiceIndexByMonth,
  getChoices,
  getEraForecast,
  getRelicById,
  getTrialProgress,
  getTrialSnapshot,
  LIFE_FOCUS_OPTIONS,
  proceedNextChoice,
  rewindLifeToChoice,
  shouldOfferLifeFocus,
} from "../../services/game-service";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { loadSession, saveSession } from "../../services/storage";
import { isAudioMuted, playSfx, setAudioMuted, unlockAudio } from "../../services/sfx-service";
import {
  isBgmEnabled,
  resolveBgmTheme,
  setBgmEnabled,
  setBgmTheme,
} from "../../services/bgm-service";
import {
  isNarrationEnabled,
  setNarrationEnabled,
  speakNarration,
  stopNarration,
} from "../../services/narration-service";

type StagePhase = "opening" | "situation" | "choosing" | "result" | "focus";

const ATTR_SHORT: Record<AttrKey, string> = {
  health: "健",
  knowledge: "学",
  network: "脉",
  spirit: "气",
  wealth: "财",
  family: "亲",
};

const TIER_META: Record<OutcomeTier, { label: string; cls: string }> = {
  triumph: { label: "破局大成", cls: "tier-badge--triumph" },
  smooth: { label: "顺水行舟", cls: "tier-badge--smooth" },
  scraping: { label: "勉力过关", cls: "tier-badge--scraping" },
  costly: { label: "代价沉重", cls: "tier-badge--costly" },
  twist: { label: "世事难料", cls: "tier-badge--twist" },
};

function seasonOfMonth(monthStr: string): string {
  const m = Number(monthStr.split("-")[1] ?? "6");
  if (m >= 3 && m <= 5) return "春";
  if (m >= 6 && m <= 8) return "夏";
  if (m >= 9 && m <= 11) return "秋";
  return "冬";
}

function defaultBgForSession(session: LifeSession, sceneKey?: string): string {
  if (sceneKey === "home-sunset") return "./stage/era-home-sunset.jpg";
  if (sceneKey === "street-evening") return "./stage/era-street-evening.jpg";
  if (sceneKey === "shanghai-bund") return "./stage/shanghai-1912-bund.jpg";
  if (sceneKey === "beiping-hutong") return "./stage/beiping-1926-hutong.jpg";
  if (sceneKey === "future-shanghai") return "./stage/future-2027-shanghai.jpg";
  if (sceneKey === "future-chengdu") return "./stage/future-2027-chengdu.jpg";
  if (sceneKey === "suzhou-canal") return "./stage/suzhou-1998-canal.jpg";
  if (sceneKey === "wuhan-courtyard") return "./stage/wuhan-1978-courtyard.jpg";
  if (sceneKey === "shenyang-factory") return "./stage/shenyang-1962-factory.jpg";
  if (sceneKey === "chengdu-teahouse") return "./stage/chengdu-1988-teahouse.jpg";
  if (session.state.eraPackId === "era-1900-1948") {
    return session.state.locationId === "beijing"
      ? "./stage/beiping-1926-hutong.jpg"
      : "./stage/shanghai-1912-bund.jpg";
  }
  if (session.state.eraPackId === "era-2027-2060") {
    return session.state.locationId === "chengdu"
      ? "./stage/future-2027-chengdu.jpg"
      : "./stage/future-2027-shanghai.jpg";
  }
  if (session.state.locationId === "suzhou") return "./stage/suzhou-1998-canal.jpg";
  if (session.state.locationId === "shenyang") return "./stage/shenyang-1962-factory.jpg";
  if (session.state.locationId === "chengdu") return "./stage/chengdu-1988-teahouse.jpg";
  return "./stage/wuhan-1978-courtyard.jpg";
}

function resolveActor(session: LifeSession, actorKey?: string): KeyPerson | null {
  if (!actorKey) return null;
  const people = session.state.people ?? [];
  const exact = people.find((p) => p.id === actorKey || p.portraitKey === actorKey);
  if (exact) return exact;
  if (actorKey === "friend") return people.find((p) => p.role.includes("发小")) ?? null;
  if (actorKey === "partner") return people.find((p) => p.role === "伴侣") ?? null;
  if (actorKey === "mentor") return people.find((p) => p.role === "师父") ?? null;
  return null;
}

function buildSituationBeats(session: LifeSession): StageBeat[] {
  const sit = session.currentSituation;
  if (!sit) return [];
  if (sit.beats && sit.beats.length > 0) {
    return sit.beats;
  }
  return [
    {
      id: `${sit.id}_default`,
      text: session.currentSituationText,
      visual: {
        mode: "card_stage",
        bgAsset: defaultBgForSession(session, sit.sceneKey),
        actorAsset: sit.speakerId,
        emotion: "calm",
        cameraMotion: "slow_in",
      },
      sfx: "paper",
    },
  ];
}

function buildResultBeats(session: LifeSession, res: ResolutionResult): StageBeat[] {
  if (res.outcomeBeats && res.outcomeBeats.length > 0) {
    return res.outcomeBeats;
  }
  const beats: StageBeat[] = [
    {
      id: `res_${res.outcomeId}_1`,
      text: res.text,
      visual: {
        mode: "card_stage",
        bgAsset: defaultBgForSession(session),
        emotion:
          res.outcomeTier === "costly"
            ? "sad"
            : res.outcomeTier === "triumph"
              ? "hopeful"
              : "warm",
        cameraMotion: "slow_out",
      },
      sfx: "stamp",
    },
  ];
  if (res.attributionNote) {
    beats.push({
      id: `res_${res.outcomeId}_2`,
      speaker: "时代旁白",
      text: res.attributionNote,
      visual: {
        mode: "card_stage",
        bgAsset: defaultBgForSession(session),
        emotion: "calm",
        cameraMotion: "slow_in",
      },
      sfx: "paper",
    });
  }
  if (res.delayedTriggered && res.delayedTriggered.length > 0) {
    for (let i = 0; i < res.delayedTriggered.length; i++) {
      const d = res.delayedTriggered[i]!;
      beats.push({
        id: `res_delay_${i}`,
        speaker: "岁月回响",
        text: d.note,
        visual: {
          mode: "card_stage",
          bgAsset: "./stage/era-home-sunset.jpg",
          emotion: "warm",
          cameraMotion: "slow_in",
        },
        sfx: "chime",
      });
    }
  }
  return beats;
}

export default function PlayPage() {
  const [session, setSession] = useState<LifeSession | null>(null);
  const [phase, setPhase] = useState<StagePhase>("opening");
  const [beats, setBeats] = useState<StageBeat[]>([]);
  const [beatIdx, setBeatIdx] = useState(0);
  const [typedLen, setTypedLen] = useState(0);
  const [stance, setStance] = useState<ResolveStance>("steady");
  const [autoPlay, setAutoPlay] = useState(false);
  const [fastSpeed, setFastSpeed] = useState(false);
  const [muted, setMuted] = useState(isAudioMuted());
  const [bgmOn, setBgmOn] = useState(isBgmEnabled());
  const [narrationOn, setNarrationOn] = useState(isNarrationEnabled());
  const [speaking, setSpeaking] = useState(false);
  const [lastResult, setLastResult] = useState<ResolutionResult | null>(null);
  const [recentDelta, setRecentDelta] = useState<Partial<Record<AttrKey, number>>>({});
  const [activeStampIdx, setActiveStampIdx] = useState<number | null>(null);
  const [activeRelicTip, setActiveRelicTip] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ kind: "relic" | "star" | "focus"; text: string } | null>(
    null,
  );
  const [showJournal, setShowJournal] = useState(false);
  const [journalTab, setJournalTab] = useState<JournalTabKey | undefined>(undefined);
  const [showMenu, setShowMenu] = useState(false);
  const pendingEndedRef = useRef(false);
  const pendingFocusRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((kind: "relic" | "star" | "focus", text: string) => {
    setToastMsg({ kind, text });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  // 初始化会话并准备开篇动画或恢复当前处境
  useEffect(() => {
    const holder = getSessionHolder();
    const s = holder.__lifegameSession ?? loadSession(platformStorage);
    if (!s) {
      Taro.reLaunch({ url: "/pages/index/index" });
      return;
    }
    if (s.state.ended || s.lifeCard) {
      holder.__lifegameSession = s;
      Taro.redirectTo({ url: "/pages/lifecard/index" });
      return;
    }
    holder.__lifegameSession = s;
    const isFresh = (() => {
      try {
        return Taro.getCurrentInstance().router?.params?.fresh === "1";
      } catch {
        return false;
      }
    })();

    if (isFresh && s.state.choiceCount === 0 && s.state.featuredStartId) {
      const ep = content.eraPacks.find((p) => p.id === s.state.eraPackId);
      const start = ep?.featuredStarts.find((fs) => fs.id === s.state.featuredStartId);
      if (start && start.openingBeats.length > 0) {
        setSession({ ...s });
        setPhase("opening");
        setBeats(start.openingBeats);
        setBeatIdx(0);
        setTypedLen(0);
        return;
      }
    }

    if (!s.currentSituation) {
      if (shouldOfferLifeFocus(s)) {
        setSession({ ...s });
        setPhase("focus");
        return;
      }
      const out = proceedNextChoice(platformStorage, s);
      if (out.ended) {
        Taro.redirectTo({ url: "/pages/lifecard/index" });
        return;
      }
    }
    setSession({ ...s });
    setPhase("situation");
    setBeats(buildSituationBeats(s));
    setBeatIdx(0);
    setTypedLen(0);
  }, []);

  useEffect(() => {
    return () => {
      stopNarration();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const currentBeat = beats[beatIdx] ?? null;
  const fullText = currentBeat?.text ?? "";
  const isTypingDone = typedLen >= fullText.length;

  // 随场景/城市/情绪平滑切换年代配乐主题
  useEffect(() => {
    if (!session || !bgmOn) return;
    const theme = resolveBgmTheme({
      locationId: session.state.locationId,
      sceneKey: session.currentSituation?.sceneKey,
      emotion: currentBeat?.visual?.emotion,
      eraPackId: session.state.eraPackId,
    });
    setBgmTheme(theme);
  }, [session, bgmOn, currentBeat?.visual?.emotion, session?.currentSituation?.sceneKey]);

  // 旁白语音解说
  useEffect(() => {
    if (phase === "choosing" || phase === "focus" || !currentBeat || showJournal || showMenu) {
      stopNarration();
      setSpeaking(false);
      return;
    }
    if (!narrationOn) {
      stopNarration();
      setSpeaking(false);
      return;
    }
    speakNarration({
      text: currentBeat.text,
      speaker: currentBeat.speaker,
      audioUrl: currentBeat.audioUrl,
      fast: fastSpeed,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
    return () => {
      stopNarration();
      setSpeaking(false);
    };
  }, [phase, currentBeat, narrationOn, fastSpeed, showJournal, showMenu]);

  // 打字机逐字浮现
  useEffect(() => {
    if (phase === "choosing" || phase === "focus" || !currentBeat) return;
    if (typedLen === 0 && currentBeat.sfx) {
      playSfx(currentBeat.sfx);
    }
    if (typedLen >= fullText.length) return;
    const stepMs = fastSpeed ? 14 : 28;
    const timer = window.setTimeout(() => {
      setTypedLen((prev) => Math.min(fullText.length, prev + 1));
    }, stepMs);
    return () => window.clearTimeout(timer);
  }, [phase, currentBeat, typedLen, fullText, fastSpeed]);

  const advanceNextSituation = useCallback((s: LifeSession) => {
    stopNarration();
    const out = proceedNextChoice(platformStorage, s);
    getSessionHolder().__lifegameSession = s;
    if (out.ended || s.state.ended) {
      Taro.redirectTo({ url: "/pages/lifecard/index" });
      return;
    }
    setSession({ ...s });
    setLastResult(null);
    setActiveStampIdx(null);
    setStance("steady");
    setPhase("situation");
    setBeats(buildSituationBeats(s));
    setBeatIdx(0);
    setTypedLen(0);
  }, []);

  const handleAdvanceBeat = useCallback(() => {
    if (!session || phase === "choosing" || phase === "focus" || showJournal || showMenu) return;
    unlockAudio();
    setActiveStampIdx(null);
    setActiveRelicTip(null);

    if (!isTypingDone) {
      setTypedLen(fullText.length);
      return;
    }

    stopNarration();

    if (beatIdx + 1 < beats.length) {
      playSfx("paper");
      setBeatIdx((i) => i + 1);
      setTypedLen(0);
      return;
    }

    if (phase === "opening") {
      advanceNextSituation(session);
      return;
    }
    if (phase === "situation") {
      playSfx("tap");
      setStance("steady");
      setPhase("choosing");
      return;
    }
    if (phase === "result") {
      if (pendingEndedRef.current || session.state.ended) {
        Taro.redirectTo({ url: "/pages/lifecard/index" });
        return;
      }
      if (pendingFocusRef.current && shouldOfferLifeFocus(session)) {
        pendingFocusRef.current = false;
        playSfx("paper");
        setPhase("focus");
        return;
      }
      advanceNextSituation(session);
    }
  }, [
    session,
    phase,
    showJournal,
    showMenu,
    isTypingDone,
    fullText.length,
    beatIdx,
    beats.length,
    advanceNextSituation,
  ]);

  // 自动连播（剧集模式）
  useEffect(() => {
    if (
      phase === "choosing" ||
      phase === "focus" ||
      !currentBeat ||
      !isTypingDone ||
      showJournal ||
      showMenu
    ) {
      return;
    }
    if (!autoPlay && !currentBeat.autoAdvance) return;
    if (narrationOn && speaking) return;
    const waitMs = narrationOn
      ? 650
      : currentBeat.durationMs
        ? Math.max(900, currentBeat.durationMs - fullText.length * 20)
        : fastSpeed
          ? 1100
          : 1800;
    const timer = window.setTimeout(() => {
      handleAdvanceBeat();
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [
    phase,
    currentBeat,
    isTypingDone,
    autoPlay,
    narrationOn,
    speaking,
    fastSpeed,
    showJournal,
    showMenu,
    fullText.length,
    handleAdvanceBeat,
  ]);

  const choices = useMemo(() => {
    if (!session || phase !== "choosing") return [];
    return getChoices(session, stance);
  }, [session, phase, stance]);

  const forecastItems = useMemo(() => {
    if (!session || phase !== "focus") return [];
    return getEraForecast(session);
  }, [session, phase]);

  const handleChoose = useCallback(
    (actionId: string) => {
      if (!session) return;
      unlockAudio();
      stopNarration();
      const effectiveStance: ResolveStance =
        stance === "all_in" && (session.state.resolveChips ?? 0) < 1 ? "steady" : stance;
      const { result, ended, offerFocus } = chooseAndAdvance(
        platformStorage,
        session,
        actionId,
        effectiveStance,
      );
      getSessionHolder().__lifegameSession = session;
      pendingEndedRef.current = ended;
      pendingFocusRef.current = offerFocus;

      if (result.outcomeTier === "triumph") playSfx("triumph");
      else if (result.outcomeTier === "costly") playSfx("costly");
      else playSfx("stamp");

      if (result.newlyUnlockedStarIds && result.newlyUnlockedStarIds.length > 0) {
        const snap = getTrialSnapshot(session);
        const st = snap?.trial.starTargets.find((t) => t.id === result.newlyUnlockedStarIds![0]);
        playSfx("star");
        pushToast("star", `★ 点亮星印：${st?.title ?? "时代破局"}`);
      } else if (result.newlyEarnedRelicIds && result.newlyEarnedRelicIds.length > 0) {
        const relic = getRelicById(result.newlyEarnedRelicIds[0]!);
        playSfx("relic");
        pushToast("relic", `✦ 凝聚人生信物：${relic?.name ?? "岁月遗珍"}`);
      }

      setSession({ ...session });
      setLastResult(result);
      setRecentDelta(result.finalDelta as Partial<Record<AttrKey, number>>);
      setActiveStampIdx(null);
      setActiveRelicTip(null);
      setStance("steady");
      const resBeats = buildResultBeats(session, result);
      setPhase("result");
      setBeats(resBeats);
      setBeatIdx(0);
      setTypedLen(0);
    },
    [session, stance, pushToast],
  );

  const handleSelectFocus = useCallback(
    (focusId: LifeFocusId) => {
      if (!session) return;
      unlockAudio();
      playSfx("focus");
      const outcome = commitLifeFocus(platformStorage, session, focusId);
      getSessionHolder().__lifegameSession = session;
      setRecentDelta(outcome.delta);
      if (outcome.newlyUnlockedStarIds.length > 0) {
        const snap = getTrialSnapshot(session);
        const st = snap?.trial.starTargets.find((t) => t.id === outcome.newlyUnlockedStarIds[0]);
        playSfx("star");
        pushToast("star", `★ 点亮星印：${st?.title ?? "时代破局"}`);
      } else if (outcome.newlyEarnedRelicIds.length > 0) {
        const relic = getRelicById(outcome.newlyEarnedRelicIds[0]!);
        playSfx("relic");
        pushToast("relic", `✦ 凝聚人生信物：${relic?.name ?? "岁月遗珍"}`);
      } else {
        pushToast(
          "focus",
          `${outcome.title}${outcome.chipsGained > 0 ? " · 破局筹码 +1" : ""}`,
        );
      }
      advanceNextSituation(session);
    },
    [session, pushToast, advanceNextSituation],
  );

  // 桌面端快捷键：Space/Enter 推进对话，1-4 选抉择/流年筹谋，Q/W/E 切换姿态
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showJournal || showMenu || !session) return;
      if (e.key === " " || e.key === "Enter") {
        if (phase === "opening" || phase === "situation" || phase === "result") {
          e.preventDefault();
          handleAdvanceBeat();
        }
        return;
      }
      if (phase === "choosing") {
        if (e.key === "q" || e.key === "Q") {
          setStance("hedge");
          playSfx("tap");
        } else if (e.key === "w" || e.key === "W") {
          setStance("steady");
          playSfx("tap");
        } else if (e.key === "e" || e.key === "E") {
          if ((session.state.resolveChips ?? 0) > 0) {
            setStance("all_in");
            playSfx("gamble");
          }
        } else if (["1", "2", "3", "4"].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const opt = choices[idx];
          if (opt && opt.available) handleChoose(opt.action.id);
        }
      } else if (phase === "focus" && ["1", "2", "3", "4"].includes(e.key)) {
        const opt = LIFE_FOCUS_OPTIONS[Number(e.key) - 1];
        if (opt) handleSelectFocus(opt.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showJournal, showMenu, session, phase, choices, handleAdvanceBeat, handleChoose, handleSelectFocus]);

  if (!session) return null;

  const currentVisual: StageVisual = currentBeat?.visual ?? {
    mode: "card_stage",
    bgAsset: defaultBgForSession(session, session.currentSituation?.sceneKey),
    actorAsset: session.currentSituation?.speakerId,
    emotion: "calm",
    cameraMotion: "slow_in",
  };
  const stageActor = resolveActor(session, currentVisual.actorAsset);
  const yearNum = session.state.currentMonth.slice(0, 4);
  const cityLabel =
    content.locations.find((l) => l.id === session.state.locationId)?.name ??
    session.state.locationId;
  const stamps = phase === "result" ? lastResult?.topStamps ?? [] : [];
  const resolveChips = session.state.resolveChips ?? 2;
  const maxResolveChips = session.state.maxResolveChips ?? 3;
  const relicIds = session.state.relicIds ?? [];
  const trialSnap = getTrialSnapshot(session);
  const activeWorldEvent =
    session.state.activeEventIds.length > 0
      ? content.worldEvents.find(
          (w) => w.id === session.state.activeEventIds[session.state.activeEventIds.length - 1],
        )
      : null;

  // 试炼回溯剩余次数判定
  const trialProgress = session.state.trialId ? getTrialProgress(platformStorage) : null;
  const trialClearedEver = Boolean(
    session.state.trialId && trialProgress?.records[session.state.trialId]?.cleared,
  );
  const trialRewindLimit = trialSnap?.trial.rewindLimit ?? 2;
  const trialRewindsUsed = session.state.trialRewindsUsed ?? 0;
  const canRewindNow =
    !session.state.trialId || trialClearedEver || trialRewindsUsed < trialRewindLimit;
  const rewindRemainingText = session.state.trialId
    ? trialClearedEver
      ? "本关已通关 · 时光回溯不限次"
      : `本局时光回溯剩余 ${Math.max(0, trialRewindLimit - trialRewindsUsed)} / ${trialRewindLimit} 次`
    : undefined;

  const deltaEntries =
    phase === "result" && lastResult
      ? ATTR_KEYS.map((k) => ({ key: k, val: lastResult.finalDelta[k] ?? 0 })).filter(
          (x) => x.val !== 0,
        )
      : [];

  return (
    <div className="stage-shell">
      <div className="stage-frame">
        {/* 满屏竖幅视觉舞台 */}
        <StageViewport
          visual={currentVisual}
          dimmed={phase === "choosing" || phase === "focus"}
          actor={stageActor}
          actorLabelFallback={currentBeat?.speaker}
        />

        {/* 顶部透明浮层 HUD */}
        <div className="play-hud">
          <div className="hud-left">
            <button
              type="button"
              className="hud-pill"
              onClick={() => {
                playSfx("paper");
                setJournalTab(undefined);
                setShowJournal(true);
              }}
            >
              档案
            </button>
            {trialSnap && (
              <button
                type="button"
                className="hud-pill hud-pill--trial"
                onClick={() => {
                  playSfx("tap");
                  setJournalTab("trial");
                  setShowJournal(true);
                }}
              >
                ★ {trialSnap.starsEarned}/3
              </button>
            )}
          </div>

          <div className="hud-center">
            {trialSnap
              ? `${yearNum}·${seasonOfMonth(session.state.currentMonth)} · ${session.state.age}岁`
              : `${yearNum}·${seasonOfMonth(session.state.currentMonth)} · ${session.state.age}岁 · ${cityLabel}`}
          </div>

          <div className="hud-right">
            <button
              type="button"
              className={`hud-pill ${autoPlay ? "hud-pill--active" : ""}`}
              onClick={() => {
                playSfx("tap");
                setAutoPlay((v) => !v);
              }}
            >
              {autoPlay ? "自动中" : "自动"}
            </button>
            <button
              type="button"
              className="hud-pill"
              onClick={() => {
                playSfx("tap");
                setShowMenu(true);
              }}
            >
              ≡
            </button>
          </div>
        </div>

        {/* v4 紧凑生命脉搏条 + 破局筹码 + 信物栏 + 时代风向电报 */}
        <div className="vitality-strip">
          <div className="vitality-attrs">
            {ATTR_KEYS.map((key) => {
              const val = Math.round(session.state.attrs[key] ?? 50);
              const d = recentDelta[key] ?? 0;
              const low = key === "health" && val <= 30;
              return (
                <div
                  key={key}
                  className={`vital-cell ${low ? "vital-cell--warn" : ""}`}
                  title={`${ATTR_LABELS[key]} ${val}`}
                >
                  <div className="vital-cell__top">
                    <span className="vital-cell__label">{ATTR_SHORT[key]}</span>
                    <span className="vital-cell__val">{val}</span>
                    {d !== 0 && (
                      <span className={`vital-cell__delta ${d > 0 ? "is-pos" : "is-neg"}`}>
                        {d > 0 ? `+${d}` : d}
                      </span>
                    )}
                  </div>
                  <div className="vital-cell__bar">
                    <div
                      className={`vital-cell__fill vital-cell__fill--${key}`}
                      style={{ width: `${Math.max(4, Math.min(100, val))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="vitality-meta-row">
            <div className="chips-indicator" title="破局筹码：用于抉择时开启「咬牙押注」">
              <span className="chips-indicator__label">筹码</span>
              {Array.from({ length: maxResolveChips }).map((_, i) => (
                <span
                  key={i}
                  className={`chip-gem ${i < resolveChips ? "chip-gem--lit" : ""}`}
                >
                  ◆
                </span>
              ))}
            </div>

            {relicIds.length > 0 ? (
              <div className="relic-mini-strip">
                {relicIds.slice(0, 5).map((rid) => {
                  const r = getRelicById(rid);
                  if (!r) return null;
                  return (
                    <button
                      key={rid}
                      type="button"
                      className="relic-mini-seal"
                      onClick={(e) => {
                        e.stopPropagation();
                        playSfx("tap");
                        setActiveRelicTip((prev) => (prev === rid ? null : rid));
                      }}
                    >
                      {r.seal}
                    </button>
                  );
                })}
                {relicIds.length > 5 && (
                  <button
                    type="button"
                    className="relic-mini-seal relic-mini-seal--more"
                    onClick={() => {
                      setJournalTab("relics");
                      setShowJournal(true);
                    }}
                  >
                    +{relicIds.length - 5}
                  </button>
                )}
              </div>
            ) : activeWorldEvent ? (
              <div className="era-wind-pill">
                风向 · {activeWorldEvent.name}
              </div>
            ) : (
              <div className="era-wind-pill">行囊待启</div>
            )}
          </div>

          {activeRelicTip && (() => {
            const relic = getRelicById(activeRelicTip);
            if (!relic) return null;
            return (
              <div
                className="relic-quick-tip"
                onClick={() => setActiveRelicTip(null)}
              >
                <strong>{relic.name}：</strong>
                {relic.effectSummary}
              </div>
            );
          })()}

          {activeWorldEvent && relicIds.length > 0 && (
            <div className="era-ticker-bar">
              <span>📻 时代风向：{activeWorldEvent.name}</span>
            </div>
          )}
        </div>

        {/* 非阻塞金边落章横幅（新信物 / 新星印 / 筹谋反馈） */}
        {toastMsg && (
          <div className={`stage-toast stage-toast--${toastMsg.kind}`}>
            {toastMsg.text}
          </div>
        )}

        {/* 底部对话/旁白解说窗（opening / situation / result） */}
        {phase !== "choosing" && phase !== "focus" && currentBeat && (
          <div className="dialogue-dock" onClick={handleAdvanceBeat}>
            <div className="dialogue-top-row">
              <div className="speaker-wrap">
                <div className="speaker-tag">
                  {currentBeat.speaker ??
                    (phase === "result"
                      ? "岁月落笔"
                      : session.currentSituation?.title ?? "时代开篇")}
                </div>
                {phase === "result" && lastResult?.outcomeTier && (
                  <span className={`tier-badge ${TIER_META[lastResult.outcomeTier].cls}`}>
                    {TIER_META[lastResult.outcomeTier].label}
                  </span>
                )}
                {narrationOn && speaking && (
                  <span className="voice-badge">
                    <span className="voice-bars">
                      <span />
                      <span />
                      <span />
                    </span>
                    解说中
                  </span>
                )}
              </div>
              <span style={{ fontSize: 12.5, color: "rgba(246,239,227,0.65)" }}>
                {phase === "opening"
                  ? "入场开篇"
                  : phase === "result"
                    ? lastResult?.stance === "all_in"
                      ? "破釜落章"
                      : lastResult?.stance === "hedge"
                        ? "藏锋落章"
                        : "岁月落章"
                    : `${beatIdx + 1} / ${beats.length}`}
              </span>
            </div>

            {/* 结果态浮动数值/羁绊变动胶囊 */}
            {phase === "result" && (deltaEntries.length > 0 || (lastResult?.peopleDelta?.length ?? 0) > 0) && (
              <div className="delta-pills-row">
                {deltaEntries.map((item) => (
                  <span
                    key={item.key}
                    className={`delta-pill ${item.val > 0 ? "delta-pill--pos" : "delta-pill--neg"}`}
                  >
                    {ATTR_LABELS[item.key]} {item.val > 0 ? `+${item.val}` : item.val}
                  </span>
                ))}
                {(lastResult?.peopleDelta ?? []).map((pd) => (
                  <span
                    key={pd.id}
                    className={`delta-pill ${pd.bondDelta > 0 ? "delta-pill--bond" : "delta-pill--neg"}`}
                  >
                    {pd.role}羁绊 {pd.bondDelta > 0 ? `+${pd.bondDelta}` : pd.bondDelta}
                  </span>
                ))}
              </div>
            )}

            {/* 结果态触发的信物高光 */}
            {phase === "result" && lastResult?.triggeredRelics && lastResult.triggeredRelics.length > 0 && (
              <div className="relic-trigger-strip">
                {lastResult.triggeredRelics.slice(0, 2).map((tr, i) => (
                  <span key={`${tr.id}-${i}`} className="relic-trigger-pill">
                    <b>{tr.seal}</b> {tr.effectNote}
                  </span>
                ))}
              </div>
            )}

            {stamps.length > 0 && (
              <div className="stamps-row" onClick={(e) => e.stopPropagation()}>
                {stamps.map((st, idx) => (
                  <button
                    key={`${st.category}-${idx}`}
                    type="button"
                    className={`attr-stamp attr-stamp--${st.direction}`}
                    onClick={() => {
                      playSfx("tap");
                      setActiveStampIdx((prev) => (prev === idx ? null : idx));
                    }}
                  >
                    {st.shortTag}
                  </button>
                ))}
              </div>
            )}

            {activeStampIdx !== null && stamps[activeStampIdx] && (
              <div
                className="stamp-tooltip"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveStampIdx(null);
                }}
              >
                <strong style={{ color: "#d5ab63", marginRight: 6 }}>
                  {stamps[activeStampIdx]!.shortTag}
                </strong>
                {stamps[activeStampIdx]!.explanation}
              </div>
            )}

            <div className="dialogue-body">{fullText.slice(0, typedLen)}</div>

            <div className="dialogue-footer">
              <span>
                {stamps.length > 0
                  ? "点击印章可看因果 · 轻点任意处继续"
                  : narrationOn
                    ? "旁白解说已开启 · 轻点任意处继续"
                    : "轻点任意处继续"}
              </span>
              <span className="dialogue-next-caret">{isTypingDone ? "▼ 继续" : "…"}</span>
            </div>
          </div>
        )}

        {/* v4 命运天平抉择区：姿态切换条 + 动态胜算徽标 */}
        {phase === "choosing" && session.currentSituation && (
          <div className={`choice-dock ${stance === "all_in" ? "choice-dock--allin" : ""}`}>
            <div className="choice-anchor">
              <span>▍{session.currentSituation.title}</span>
              <span style={{ fontSize: 12.5, color: "rgba(246,239,227,0.72)" }}>
                先定姿态 · 再落子
              </span>
            </div>

            {/* 三态抉择姿态条 */}
            <div className="stance-bar">
              <button
                type="button"
                className={`stance-btn ${stance === "hedge" ? "stance-btn--hedge" : ""}`}
                onClick={() => {
                  playSfx("tap");
                  setStance("hedge");
                }}
              >
                <span className="stance-btn__title">藏锋守拙</span>
                <span className="stance-btn__sub">减损40%·护亲情</span>
              </button>
              <button
                type="button"
                className={`stance-btn ${stance === "steady" ? "stance-btn--steady" : ""}`}
                onClick={() => {
                  playSfx("tap");
                  setStance("steady");
                }}
              >
                <span className="stance-btn__title">顺势而为</span>
                <span className="stance-btn__sub">标准态势</span>
              </button>
              <button
                type="button"
                disabled={resolveChips < 1}
                className={`stance-btn ${stance === "all_in" ? "stance-btn--allin" : ""}`}
                onClick={() => {
                  if (resolveChips < 1) return;
                  playSfx("gamble");
                  setStance("all_in");
                }}
              >
                <span className="stance-btn__title">🔥 咬牙押注</span>
                <span className="stance-btn__sub">
                  {resolveChips > 0 ? `耗1筹码·收益+35%` : "筹码耗尽(调养恢复)"}
                </span>
              </button>
            </div>

            <div className="choice-grid">
              {choices.map((opt) => (
                <button
                  key={opt.action.id}
                  type="button"
                  disabled={!opt.available}
                  className={`choice-card ${opt.unlockBadge && opt.available ? "choice-card--unlock" : ""} ${stance === "all_in" && opt.available ? "choice-card--gamble" : ""}`}
                  onClick={() => handleChoose(opt.action.id)}
                >
                  <div className="choice-card__top">
                    {opt.unlockBadge ? (
                      <span className="choice-tag choice-tag--unlock">★ {opt.unlockBadge}</span>
                    ) : (
                      <span className="choice-tag">{opt.valueTag ?? opt.hintLabel}</span>
                    )}
                    <span>{opt.action.label}</span>
                  </div>

                  {opt.available && opt.odds && (
                    <div className="choice-meta-row">
                      <span className={`odds-pill odds-pill--${opt.odds.tone}`}>
                        {opt.odds.label}
                      </span>
                      {opt.odds.focusAttrLabels.length > 0 && (
                        <span className="choice-attr-cue">
                          关涉：{opt.odds.focusAttrLabels.join("·")}
                        </span>
                      )}
                      {opt.odds.activeRelicNames.length > 0 && (
                        <span className="choice-relic-cue">
                          ✦ {opt.odds.activeRelicNames[0]}
                        </span>
                      )}
                      {opt.costLabels.length > 0 && (
                        <span className="choice-cost-cue">{opt.costLabels[0]}</span>
                      )}
                    </div>
                  )}

                  {!opt.available && opt.unavailableReason && (
                    <div className="choice-reason">暂不可选：{opt.unavailableReason}</div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* v4 流年筹谋幕间策略界面 */}
        {phase === "focus" && (
          <div className="focus-dock">
            <div className="focus-dock__head">
              <div>
                <div className="focus-dock__kicker">岁序流转 · 流年筹谋</div>
                <div className="focus-dock__title">未来数年，你打算把心力押在哪里？</div>
              </div>
              <span className="focus-chip-pill">
                筹码 ◆ {resolveChips}/{maxResolveChips}
              </span>
            </div>

            {forecastItems.length > 0 ? (
              <div className="forecast-box">
                <div className="forecast-box__title">📻 未来五年时代风向预告</div>
                {forecastItems.map((f) => (
                  <div key={f.id} className="forecast-item">
                    <div className="forecast-item__head">
                      <strong>
                        {f.year} · {f.name}
                        {f.isProjection ? "（推演）" : ""}
                      </strong>
                    </div>
                    <div className="forecast-item__hint">{f.tacticalHint}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="forecast-box">
                <div className="forecast-box__title">📜 岁月静流期</div>
                <div className="forecast-item__hint">
                  眼下未见剧烈大浪，正好借这段光阴补齐短板、攒足家底或养回破局筹码。
                </div>
              </div>
            )}

            <div className="focus-grid">
              {LIFE_FOCUS_OPTIONS.map((opt) => {
                const needRest =
                  opt.id === "rest" &&
                  (resolveChips < maxResolveChips || session.state.attrs.health < 45);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`focus-card ${needRest ? "focus-card--highlight" : ""}`}
                    onClick={() => handleSelectFocus(opt.id)}
                  >
                    <div className="focus-card__top">
                      <span className="focus-card__badge">{opt.badge}</span>
                      <span className="focus-card__title">{opt.title}</span>
                    </div>
                    <div className="focus-card__sub">{opt.subtitle}</div>
                    <div className="focus-card__effect">{opt.effectText}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 档案手账浮层 */}
        {showJournal && (
          <ArchiveJournalModal
            session={session}
            initialTab={journalTab}
            canRewind={canRewindNow}
            rewindRemainingText={rewindRemainingText}
            onClose={() => setShowJournal(false)}
            onRewindToMonth={(monthStr) => {
              if (!canRewindNow) return;
              stopNarration();
              playSfx("chime");
              const targetIdx = findChoiceIndexByMonth(session, monthStr);
              const rewound = rewindLifeToChoice(platformStorage, session, targetIdx);
              getSessionHolder().__lifegameSession = rewound;
              pendingEndedRef.current = false;
              pendingFocusRef.current = false;
              setShowJournal(false);
              setSession({ ...rewound });
              setLastResult(null);
              setRecentDelta({});
              setActiveStampIdx(null);
              setStance("steady");
              setPhase("situation");
              setBeats(buildSituationBeats(rewound));
              setBeatIdx(0);
              setTypedLen(0);
            }}
          />
        )}

        {/* 右上 ≡ 轻量设置菜单 */}
        {showMenu && (
          <div className="modal-backdrop" onClick={() => setShowMenu(false)}>
            <div className="journal-book" onClick={(e) => e.stopPropagation()}>
              <div className="journal-page">
                <div className="journal-title">
                  <span>舞台与声音菜单</span>
                  <button
                    type="button"
                    className="journal-close"
                    onClick={() => setShowMenu(false)}
                  >
                    继续游玩
                  </button>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>年代氛围配乐（BGM）</span>
                    <button
                      type="button"
                      className={`journal-tab ${bgmOn ? "journal-tab--active" : ""}`}
                      onClick={() => {
                        const next = !bgmOn;
                        setBgmOn(next);
                        setBgmEnabled(next);
                      }}
                    >
                      {bgmOn ? "已开启" : "已关闭"}
                    </button>
                  </div>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>旁白语音解说</span>
                    <button
                      type="button"
                      className={`journal-tab ${narrationOn ? "journal-tab--active" : ""}`}
                      onClick={() => {
                        const next = !narrationOn;
                        setNarrationOn(next);
                        setNarrationEnabled(next);
                      }}
                    >
                      {narrationOn ? "已开启" : "已关闭"}
                    </button>
                  </div>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>微音效开关</span>
                    <button
                      type="button"
                      className={`journal-tab ${!muted ? "journal-tab--active" : ""}`}
                      onClick={() => {
                        const next = !muted;
                        setMuted(next);
                        setAudioMuted(next);
                      }}
                    >
                      {muted ? "已静音" : "已开启"}
                    </button>
                  </div>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>文字与解说语速</span>
                    <button
                      type="button"
                      className="journal-tab journal-tab--active"
                      onClick={() => setFastSpeed((v) => !v)}
                    >
                      {fastSpeed ? "快速" : "标准"}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-dossier-primary"
                  onClick={() => {
                    stopNarration();
                    saveSession(platformStorage, session);
                    Taro.reLaunch({ url: "/pages/index/index" });
                  }}
                >
                  保存进度并回到首页
                </button>

                <div style={{ fontSize: 12, color: "#7a6a5a", textAlign: "right" }}>
                  档案编号 #{session.seed}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
