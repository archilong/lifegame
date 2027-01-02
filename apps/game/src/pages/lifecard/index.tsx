import { useEffect, useState } from "react";
import Taro from "@tarojs/taro";
import type { LifeCard, LifeSession } from "@lifegame/schema";
import {
  content,
  encodeFateCode,
  findChoiceIndexByMonth,
  getRelicById,
  getTrialSettlementForSession,
  rewindLifeToChoice,
  startTrialLife,
  type TrialSettlement,
} from "../../services/game-service";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { loadSession } from "../../services/storage";
import { playSfx, unlockAudio } from "../../services/sfx-service";
import { isBgmEnabled, resolveBgmTheme, setBgmTheme } from "../../services/bgm-service";
import { speakNarration, stopNarration } from "../../services/narration-service";

export default function LifeCardPage() {
  const [session, setSession] = useState<LifeSession | null>(null);
  const [card, setCard] = useState<LifeCard | null>(null);
  const [trialSettlement, setTrialSettlement] = useState<TrialSettlement | null>(null);
  const [copiedMsg, setCopiedMsg] = useState("");

  useEffect(() => {
    const s = getSessionHolder().__lifegameSession ?? loadSession(platformStorage);
    if (!s || !s.lifeCard) {
      Taro.reLaunch({ url: "/pages/index/index" });
      return;
    }
    setSession(s);
    setCard(s.lifeCard);
    const settlement = getTrialSettlementForSession(platformStorage, s);
    setTrialSettlement(settlement);
    if (settlement?.cleared) {
      playSfx("star");
    }
    if (isBgmEnabled()) {
      setBgmTheme("ending");
    }
    speakNarration({
      text: `${s.lifeCard.portrait?.archetypeTitle ?? s.lifeCard.title}。${s.lifeCard.epitaph}`,
    });
    return () => {
      stopNarration();
    };
  }, []);

  if (!session || !card) return null;

  const portrait = card.portrait;
  const ep =
    content.eraPacks.find((p) => p.id === session.initialInput.eraPackId) ?? content.eraPacks[0];
  const currentStart = ep?.featuredStarts.find((fs) => fs.id === card.featuredStartId);
  const contrastStart =
    ep?.featuredStarts.find((fs) => fs.id === currentStart?.contrastPartnerId) ??
    ep?.featuredStarts.find((fs) => fs.locationId !== session.initialInput.locationId);

  const earnedRelicIds = session.state.relicIds ?? card.relicIds ?? [];

  const attrRows = portrait?.topAttributions ?? [
    { category: "era", label: "时代大势", percent: 25 },
    { category: "region", label: "一方水土", percent: 20 },
    { category: "family", label: "原生家底", percent: 20 },
    { category: "accumulation", label: "个人积累", percent: 20 },
    { category: "luck", label: "时运机缘", percent: 15 },
  ];

  const bannerImg =
    session.initialInput.eraPackId === "era-1900-1948"
      ? session.initialInput.locationId === "beijing"
        ? "./stage/beiping-1926-hutong.jpg"
        : "./stage/shanghai-1912-bund.jpg"
      : session.initialInput.eraPackId === "era-2027-2060"
        ? session.initialInput.locationId === "chengdu"
          ? "./stage/future-2027-chengdu.jpg"
          : "./stage/future-2027-shanghai.jpg"
        : session.initialInput.locationId === "suzhou"
          ? "./stage/suzhou-1998-canal.jpg"
          : session.initialInput.locationId === "shenyang"
            ? "./stage/shenyang-1962-factory.jpg"
            : session.initialInput.locationId === "chengdu"
              ? "./stage/chengdu-1988-teahouse.jpg"
              : "./stage/wuhan-1978-courtyard.jpg";

  const canRewind = trialSettlement ? trialSettlement.canRewind : true;

  const handleRewindTurningPoint = (monthStr: string) => {
    if (!session || !canRewind) return;
    stopNarration();
    playSfx("chime");
    const targetIdx = findChoiceIndexByMonth(session, monthStr);
    const rewound = rewindLifeToChoice(platformStorage, session, targetIdx);
    getSessionHolder().__lifegameSession = rewound;
    Taro.redirectTo({ url: "/pages/play/index" });
  };

  const handleStartNextTrial = () => {
    if (!trialSettlement?.nextTrialId) return;
    const nextTrial = content.eraTrials.find((t) => t.id === trialSettlement.nextTrialId);
    if (!nextTrial) return;
    unlockAudio();
    stopNarration();
    playSfx("star");
    if (isBgmEnabled()) {
      setBgmTheme(
        resolveBgmTheme({
          locationId: nextTrial.start.locationId,
          eraPackId: nextTrial.eraPackId,
        }),
      );
    }
    const nextSession = startTrialLife(platformStorage, nextTrial.id);
    getSessionHolder().__lifegameSession = nextSession;
    Taro.redirectTo({ url: "/pages/play/index?fresh=1" });
  };

  const handleRetryCurrentTrial = () => {
    if (!trialSettlement) return;
    unlockAudio();
    stopNarration();
    playSfx("paper");
    const fresh = startTrialLife(platformStorage, trialSettlement.trialId);
    getSessionHolder().__lifegameSession = fresh;
    Taro.redirectTo({ url: "/pages/play/index?fresh=1" });
  };

  const handleCopyFateCode = async () => {
    if (!session) return;
    playSfx("tap");
    const code = encodeFateCode(session);
    try {
      await Taro.setClipboardData({ data: code });
      setCopiedMsg("已复制命运代码，可发给朋友同手牌挑战！");
    } catch {
      try {
        await navigator.clipboard.writeText(code);
        setCopiedMsg("已复制命运代码，可发给朋友同手牌挑战！");
      } catch {
        setCopiedMsg(`命运代码：${code}`);
      }
    }
  };

  return (
    <div className="stage-shell">
      <div className="stage-frame">
        <div className="lifecard-shell">
          <div className="dossier-card">
            <div className="dossier-scroll">
              <div className="dossier-banner">
                <img className="dossier-banner__img" src={bannerImg} alt={card.locationName} />
                <div className="dossier-banner__shade" />
                <div className="dossier-banner__meta">
                  <span>
                    {trialSettlement
                      ? `试炼 ${trialSettlement.trialCode} · ${trialSettlement.trialTitle}`
                      : `${card.locationName} · 时代终卷`}
                  </span>
                  <span>
                    {card.birthDate} — {card.deathDate}
                  </span>
                </div>
              </div>

              {/* v4 时代试炼三星印章结算区 */}
              {trialSettlement && (
                <div className="trial-settlement-box">
                  <div className="trial-settlement-head">
                    <span
                      className={`seal-stamp ${trialSettlement.cleared ? "" : "seal-stamp--muted"}`}
                    >
                      {trialSettlement.cleared
                        ? trialSettlement.firstClear
                          ? "首次破局通关"
                          : "试炼通关"
                        : "尚未达底线"}
                    </span>
                    <div className="trial-stars-row trial-stars-row--lg">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className={`star-seal star-seal--lg ${i < trialSettlement.starsEarned ? "star-seal--lit" : ""}`}
                        >
                          ★
                        </span>
                      ))}
                    </div>
                  </div>

                  {trialSettlement.firstClear && trialSettlement.nextTrialTitle && (
                    <div className="trial-unlock-note">
                      ✦ 已解锁下一卷试炼：《{trialSettlement.nextTrialTitle}》
                    </div>
                  )}

                  {trialSettlement.starResults.map(({ target, achieved }) => (
                    <div
                      key={target.id}
                      className={`trial-star-detail ${achieved ? "trial-star-detail--lit" : ""}`}
                    >
                      <div className="trial-star-detail__top">
                        <span>
                          {achieved ? "★ " : "☆ "}
                          {target.title}
                        </span>
                        <span>{achieved ? "已点亮" : "未点亮"}</span>
                      </div>
                      <div className="trial-star-detail__desc">
                        {achieved ? target.description : `复盘建议：${target.failureTip}`}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span className="seal-stamp">
                  {portrait ? portrait.relationToneLabel : "人生终卷"}
                </span>
                <span style={{ fontSize: 13, color: "#5c4e43" }}>
                  共历 {card.choiceCount} 幕抉择 · {session.focusRecords?.length ?? 0} 次筹谋
                </span>
              </div>

              <div className="dossier-title">
                {portrait ? portrait.archetypeTitle : card.title}
              </div>

              <div style={{ fontSize: 15, color: "#5c4e43", lineHeight: 1.62 }}>{card.summary}</div>

              <div className="dossier-epitaph">{card.epitaph}</div>

              {/* 本局凝聚的人生信物 */}
              {earnedRelicIds.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#5c4e43" }}>
                    本局凝聚的人生信物（{earnedRelicIds.length} 枚）
                  </div>
                  <div className="lifecard-relics-row">
                    {earnedRelicIds.map((rid) => {
                      const r = getRelicById(rid);
                      if (!r) return null;
                      return (
                        <div key={rid} className="lifecard-relic-chip">
                          <span className="lifecard-relic-chip__seal">{r.seal}</span>
                          <span>{r.name}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#5c4e43" }}>
                  一生五类命运归因权重
                </div>
                {attrRows.map((row) => (
                  <div className="attr-meter" key={row.category}>
                    <span style={{ width: 68, fontSize: 14, color: "#5c4e43" }}>{row.label}</span>
                    <div className="attr-meter__bar">
                      <div
                        className="attr-meter__fill"
                        style={{ width: `${Math.max(6, Math.min(100, row.percent))}%` }}
                      />
                    </div>
                    <span style={{ width: 38, textAlign: "right", fontSize: 13 }}>
                      {row.percent}%
                    </span>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: 14, fontWeight: 700, color: "#5c4e43", marginTop: 6 }}>
                三枚命运转折（{canRewind ? "点击可回到分岔口改写人生" : "本局回溯次数已用完"}）
              </div>
              {card.turningPoints.slice(0, 3).map((tp, idx) => (
                <div className="turning-item" key={`${tp.month}-${idx}`}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      marginBottom: 4,
                    }}
                  >
                    <span style={{ fontWeight: 700, color: "#241c17" }}>
                      {tp.month}（{tp.age}岁）· {tp.title}
                    </span>
                    <button
                      type="button"
                      disabled={!canRewind}
                      className="rewind-pill"
                      onClick={() => handleRewindTurningPoint(tp.month)}
                    >
                      ↺ 从此重选
                    </button>
                  </div>
                  <div style={{ color: "#5c4e43" }}>{tp.text}</div>
                </div>
              ))}

              {portrait?.keyPersonSummary && (
                <div className="turning-item" style={{ borderColor: "rgba(184,59,42,0.35)" }}>
                  <strong style={{ color: "#b83b2a" }}>最深牵绊：</strong>
                  {portrait.keyPersonSummary}
                </div>
              )}
            </div>

            <div className="dossier-footer">
              {trialSettlement ? (
                <>
                  {trialSettlement.cleared && trialSettlement.nextTrialTitle ? (
                    <button
                      type="button"
                      className="btn-dossier-primary"
                      onClick={handleStartNextTrial}
                    >
                      开启下一关 · {trialSettlement.nextTrialTitle} →
                    </button>
                  ) : trialSettlement.starsEarned < 3 && canRewind && card.turningPoints[0] ? (
                    <button
                      type="button"
                      className="btn-dossier-primary"
                      onClick={() => handleRewindTurningPoint(card.turningPoints[0]!.month)}
                    >
                      ↺ 回溯关键分岔口冲三星
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-dossier-primary"
                      onClick={handleRetryCurrentTrial}
                    >
                      重开本关试炼
                    </button>
                  )}

                  <div className="btn-dossier-row btn-dossier-row--3">
                    <button
                      type="button"
                      className="btn-dossier-sec"
                      onClick={handleRetryCurrentTrial}
                    >
                      重开本关
                    </button>
                    <button
                      type="button"
                      className="btn-dossier-sec"
                      onClick={() => {
                        stopNarration();
                        playSfx("paper");
                        Taro.redirectTo({ url: "/pages/campaign/index" });
                      }}
                    >
                      试炼地图
                    </button>
                    <button
                      type="button"
                      className="btn-dossier-sec"
                      onClick={() => {
                        stopNarration();
                        playSfx("tap");
                        Taro.reLaunch({ url: "/pages/index/index" });
                      }}
                    >
                      回到首页
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {contrastStart && (
                    <button
                      type="button"
                      className="btn-dossier-primary"
                      onClick={() => {
                        stopNarration();
                        playSfx("chime");
                        Taro.redirectTo({
                          url: `/pages/setup/index?startId=${contrastStart.id}`,
                        });
                      }}
                    >
                      去看看「{contrastStart.title}」的同一代人 →
                    </button>
                  )}

                  {copiedMsg && (
                    <div style={{ fontSize: 12.5, color: "#b83b2a", textAlign: "center" }}>
                      {copiedMsg}
                    </div>
                  )}

                  <div className="btn-dossier-row btn-dossier-row--3">
                    <button
                      type="button"
                      className="btn-dossier-sec"
                      onClick={() => void handleCopyFateCode()}
                    >
                      复制命运码
                    </button>
                    <button
                      type="button"
                      className="btn-dossier-sec"
                      onClick={() => {
                        stopNarration();
                        playSfx("paper");
                        Taro.redirectTo({
                          url: `/pages/setup/index${currentStart ? `?startId=${currentStart.id}` : ""}`,
                        });
                      }}
                    >
                      重走此生
                    </button>
                    <button
                      type="button"
                      className="btn-dossier-sec"
                      onClick={() => {
                        stopNarration();
                        playSfx("tap");
                        Taro.reLaunch({ url: "/pages/index/index" });
                      }}
                    >
                      回到首页
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
