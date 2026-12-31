import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Taro from "@tarojs/taro";
import type {
  KeyPerson,
  LifeSession,
  ResolutionResult,
  StageBeat,
  StageVisual,
} from "@lifegame/schema";
import { StageViewport } from "../../components/StageViewport";
import { ArchiveJournalModal } from "../../components/ArchiveJournalModal";
import {
  chooseAndAdvance,
  content,
  findChoiceIndexByMonth,
  getChoices,
  proceedNextChoice,
  rewindLifeToChoice,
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

type StagePhase = "opening" | "situation" | "choosing" | "result";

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
  const [autoPlay, setAutoPlay] = useState(false);
  const [fastSpeed, setFastSpeed] = useState(false);
  const [muted, setMuted] = useState(isAudioMuted());
  const [bgmOn, setBgmOn] = useState(isBgmEnabled());
  const [narrationOn, setNarrationOn] = useState(isNarrationEnabled());
  const [speaking, setSpeaking] = useState(false);
  const [lastResult, setLastResult] = useState<ResolutionResult | null>(null);
  const [activeStampIdx, setActiveStampIdx] = useState<number | null>(null);
  const [showJournal, setShowJournal] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const pendingEndedRef = useRef(false);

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

  // 卸载页面时清理旁白语音
  useEffect(() => {
    return () => {
      stopNarration();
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

  // 旁白语音解说：每进入一句新节拍自动播报；进入抉择/打开浮层时优雅停止
  useEffect(() => {
    if (phase === "choosing" || !currentBeat || showJournal || showMenu) {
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

  // 打字机逐字浮现效果
  useEffect(() => {
    if (phase === "choosing" || !currentBeat) return;
    if (typedLen === 0 && currentBeat.sfx) {
      playSfx(currentBeat.sfx);
    }
    if (typedLen >= fullText.length) return;
    const stepMs = fastSpeed ? 15 : 30;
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
    setPhase("situation");
    setBeats(buildSituationBeats(s));
    setBeatIdx(0);
    setTypedLen(0);
  }, []);

  const handleAdvanceBeat = useCallback(() => {
    if (!session || phase === "choosing" || showJournal || showMenu) return;
    unlockAudio();
    setActiveStampIdx(null);

    // AVG 黄金两段手感：正在打字时点击立即补全整句
    if (!isTypingDone) {
      setTypedLen(fullText.length);
      return;
    }

    stopNarration();

    // 若还有下一句节拍
    if (beatIdx + 1 < beats.length) {
      playSfx("paper");
      setBeatIdx((i) => i + 1);
      setTypedLen(0);
      return;
    }

    // 当前阶段最后一个节拍播完，无缝切换下一态
    if (phase === "opening") {
      advanceNextSituation(session);
      return;
    }
    if (phase === "situation") {
      playSfx("tap");
      setPhase("choosing");
      return;
    }
    if (phase === "result") {
      if (pendingEndedRef.current || session.state.ended) {
        Taro.redirectTo({ url: "/pages/lifecard/index" });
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

  // 自动连播（剧集模式）或 autoAdvance 节拍自动推进（等待旁白读完后顺滑切句）
  useEffect(() => {
    if (phase === "choosing" || !currentBeat || !isTypingDone || showJournal || showMenu) return;
    if (!autoPlay && !currentBeat.autoAdvance) return;
    if (narrationOn && speaking) return;
    const waitMs = narrationOn
      ? 650
      : currentBeat.durationMs
        ? Math.max(900, currentBeat.durationMs - fullText.length * 20)
        : fastSpeed
          ? 1100
          : 1850;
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
    return getChoices(session);
  }, [session, phase]);

  const handleChoose = (actionId: string) => {
    if (!session) return;
    unlockAudio();
    stopNarration();
    playSfx("stamp");
    const { result, ended } = chooseAndAdvance(platformStorage, session, actionId);
    getSessionHolder().__lifegameSession = session;
    pendingEndedRef.current = ended;
    setSession({ ...session });
    setLastResult(result);
    setActiveStampIdx(null);
    const resBeats = buildResultBeats(session, result);
    setPhase("result");
    setBeats(resBeats);
    setBeatIdx(0);
    setTypedLen(0);
  };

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

  return (
    <div className="stage-shell">
      <div className="stage-frame">
        {/* 满屏竖幅视觉舞台 */}
        <StageViewport
          visual={currentVisual}
          dimmed={phase === "choosing"}
          actor={stageActor}
          actorLabelFallback={currentBeat?.speaker}
        />

        {/* 顶部透明浮层 HUD */}
        <div className="play-hud">
          <button
            type="button"
            className="hud-pill"
            onClick={() => {
              playSfx("paper");
              setShowJournal(true);
            }}
          >
            档案
          </button>

          <div className="hud-center">
            {yearNum}·{seasonOfMonth(session.state.currentMonth)} · {session.state.age}岁 ·{" "}
            {cityLabel}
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

        {/* 底部对话/旁白解说窗（opening / situation / result） */}
        {phase !== "choosing" && currentBeat && (
          <div className="dialogue-dock" onClick={handleAdvanceBeat}>
            <div className="dialogue-top-row">
              <div className="speaker-wrap">
                <div className="speaker-tag">
                  {currentBeat.speaker ??
                    (phase === "result"
                      ? "岁月落笔"
                      : session.currentSituation?.title ?? "时代开篇")}
                </div>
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
              <span style={{ fontSize: 13, color: "rgba(246,239,227,0.65)" }}>
                {phase === "opening"
                  ? "入场开篇"
                  : phase === "result"
                    ? "岁月落章"
                    : `${beatIdx + 1} / ${beats.length}`}
              </span>
            </div>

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
                  ? "点击印章查看命运因果"
                  : narrationOn
                    ? "旁白解说已开启 · 轻点任意处继续"
                    : "轻点任意处继续"}
              </span>
              <span className="dialogue-next-caret">{isTypingDone ? "▼ 继续" : "…"}</span>
            </div>
          </div>
        )}

        {/* 原地平滑切换：竖屏单列大热区抉择区 */}
        {phase === "choosing" && session.currentSituation && (
          <div className="choice-dock">
            <div className="choice-anchor">
              <span>▍{session.currentSituation.title}</span>
              <span style={{ fontSize: 13, color: "rgba(246,239,227,0.72)" }}>请做出抉择</span>
            </div>
            <div className="choice-grid">
              {choices.map((opt) => (
                <button
                  key={opt.action.id}
                  type="button"
                  disabled={!opt.available}
                  className={`choice-card ${opt.unlockBadge && opt.available ? "choice-card--unlock" : ""}`}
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
                  {!opt.available && opt.unavailableReason && (
                    <div className="choice-reason">暂不可选：{opt.unavailableReason}</div>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 档案手账浮层 */}
        {showJournal && (
          <ArchiveJournalModal
            session={session}
            onClose={() => setShowJournal(false)}
            onRewindToMonth={(monthStr) => {
              stopNarration();
              playSfx("chime");
              const targetIdx = findChoiceIndexByMonth(session, monthStr);
              const rewound = rewindLifeToChoice(platformStorage, session, targetIdx);
              getSessionHolder().__lifegameSession = rewound;
              pendingEndedRef.current = false;
              setShowJournal(false);
              setSession({ ...rewound });
              setLastResult(null);
              setActiveStampIdx(null);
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
