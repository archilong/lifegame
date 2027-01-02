import { useEffect, useMemo, useState } from "react";
import Taro from "@tarojs/taro";
import type { ChallengeProgressData, EraTrial } from "@lifegame/schema";
import { FAMILY_CLASS_LABELS } from "@lifegame/schema";
import {
  content,
  getTrialProgress,
  startTrialLife,
} from "../../services/game-service";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { playSfx, unlockAudio } from "../../services/sfx-service";
import { isBgmEnabled, resolveBgmTheme, setBgmTheme } from "../../services/bgm-service";

const TIER_BADGES: Record<"core" | "balance" | "hidden", string> = {
  core: "立身印",
  balance: "平衡印",
  hidden: "隐藏印",
};

export default function CampaignPage() {
  const chapters = useMemo(
    () => [...content.trialChapters].sort((a, b) => a.order - b.order),
    [],
  );
  const [activeChapterId, setActiveChapterId] = useState<string>(chapters[0]?.id ?? "");
  const [progress, setProgress] = useState<ChallengeProgressData | null>(null);
  const [selectedTrial, setSelectedTrial] = useState<EraTrial | null>(null);
  const [randomizeSeed, setRandomizeSeed] = useState(false);

  useEffect(() => {
    const p = getTrialProgress(platformStorage);
    setProgress(p);
    try {
      const targetTrialId = Taro.getCurrentInstance().router?.params?.trialId;
      if (targetTrialId) {
        const found = content.eraTrials.find((t) => t.id === targetTrialId);
        if (found) {
          setActiveChapterId(found.chapterId);
          if (p.unlockedTrialIds.includes(found.id)) {
            setSelectedTrial(found);
          }
        }
      }
    } catch {
      // ignore router param errors
    }
  }, []);

  const activeChapter =
    chapters.find((c) => c.id === activeChapterId) ?? chapters[0] ?? null;

  const chapterTrials = useMemo(() => {
    if (!activeChapter) return [];
    return activeChapter.trialIds
      .map((id) => content.eraTrials.find((t) => t.id === id))
      .filter((t): t is EraTrial => Boolean(t));
  }, [activeChapter]);

  const totalStarsMax = content.eraTrials.length * 3;
  const totalStarsEarned = useMemo(() => {
    if (!progress) return 0;
    return content.eraTrials.reduce(
      (sum, t) => sum + (progress.records[t.id]?.bestStars ?? 0),
      0,
    );
  }, [progress]);

  const handleLaunchTrial = () => {
    if (!selectedTrial) return;
    unlockAudio();
    playSfx("star");
    if (isBgmEnabled()) {
      setBgmTheme(
        resolveBgmTheme({
          locationId: selectedTrial.start.locationId,
          eraPackId: selectedTrial.eraPackId,
        }),
      );
    }
    const session = startTrialLife(platformStorage, selectedTrial.id, { randomizeSeed });
    getSessionHolder().__lifegameSession = session;
    Taro.redirectTo({ url: "/pages/play/index?fresh=1" });
  };

  return (
    <div className="stage-shell">
      <div className="stage-frame">
        <div className="setup-layout">
          <div className="setup-header">
            <button
              type="button"
              className="hud-pill"
              onClick={() => {
                playSfx("tap");
                Taro.navigateBack().catch(() => Taro.reLaunch({ url: "/pages/index/index" }));
              }}
            >
              ← 返回
            </button>
            <div className="setup-header__title">时代试炼</div>
            <div className="trial-star-counter">
              ★ {totalStarsEarned} / {totalStarsMax}
            </div>
          </div>

          {/* 3 章节切换条 */}
          <div className="pair-switcher pair-switcher--3">
            {chapters.map((ch) => {
              const chStars = ch.trialIds.reduce(
                (s, tid) => s + (progress?.records[tid]?.bestStars ?? 0),
                0,
              );
              const chMax = ch.trialIds.length * 3;
              const active = ch.id === activeChapter?.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  className={`pair-tab ${active ? "pair-tab--active" : ""}`}
                  onClick={() => {
                    playSfx("tap");
                    setActiveChapterId(ch.id);
                  }}
                >
                  <div>{ch.title.replace(/^第.章 · /, "")}</div>
                  <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                    ★ {chStars}/{chMax}
                  </div>
                </button>
              );
            })}
          </div>

          {activeChapter && (
            <div className="chapter-banner">
              <div className="chapter-banner__seal">{activeChapter.badgeSeal}</div>
              <div className="chapter-banner__body">
                <div className="chapter-banner__title">
                  {activeChapter.title} · {activeChapter.eraRangeLabel}
                </div>
                <div className="chapter-banner__sub">{activeChapter.subtitle}</div>
              </div>
            </div>
          )}

          {/* 关卡卷轴列表 */}
          <div className="trial-list-scroll">
            {chapterTrials.map((trial) => {
              const unlocked = Boolean(progress?.unlockedTrialIds.includes(trial.id));
              const rec = progress?.records[trial.id];
              const stars = rec?.bestStars ?? 0;
              const cleared = Boolean(rec?.cleared);
              return (
                <button
                  key={trial.id}
                  type="button"
                  disabled={!unlocked}
                  className={`trial-card ${unlocked ? "" : "trial-card--locked"} ${cleared ? "trial-card--cleared" : ""}`}
                  onClick={() => {
                    if (!unlocked) return;
                    playSfx("paper");
                    setRandomizeSeed(false);
                    setSelectedTrial(trial);
                  }}
                >
                  <img className="trial-card__bg" src={trial.bgAsset} alt={trial.title} />
                  <div className="trial-card__shade" />
                  <div className="trial-card__inner">
                    <div className="trial-card__top">
                      <div className="trial-card__badges">
                        <span className="trial-code-badge">{trial.code}</span>
                        <span className="trial-era-tag">{trial.yearLabel}</span>
                        {trial.difficulty === "hardship" && (
                          <span className="trial-hard-tag">逆风</span>
                        )}
                        {trial.isProjection && (
                          <span className="trial-proj-tag">推演</span>
                        )}
                      </div>
                      <div className="trial-stars-row">
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className={`star-seal ${i < stars ? "star-seal--lit" : ""}`}
                          >
                            ★
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="trial-card__title">
                      {unlocked ? trial.title : `🔒 ${trial.title}`}
                    </div>
                    <div className="trial-card__prop">
                      {unlocked ? trial.proposition : "通过上一关时代试炼后解锁本卷命运"}
                    </div>

                    <div className="trial-card__foot">
                      <span>底线：{trial.clearLabel}</span>
                      <span>
                        {!unlocked
                          ? "未解锁"
                          : cleared
                            ? stars === 3
                              ? "三星圆满 ✓"
                              : "已通关 · 可冲三星"
                            : "点击接下命运 →"}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 试炼卷宗详情弹窗 */}
        {selectedTrial && (
          <div className="modal-backdrop" onClick={() => setSelectedTrial(null)}>
            <div className="journal-book" onClick={(e) => e.stopPropagation()}>
              <div className="journal-page">
                <div className="journal-title">
                  <span>
                    试炼 {selectedTrial.code} · {selectedTrial.title}
                  </span>
                  <button
                    type="button"
                    className="journal-close"
                    onClick={() => setSelectedTrial(null)}
                  >
                    关闭
                  </button>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>
                      {selectedTrial.yearLabel} ·{" "}
                      {FAMILY_CLASS_LABELS[selectedTrial.start.familyClass]}之家
                    </span>
                    <span className="person-bond-pill">
                      {selectedTrial.difficulty === "hardship" ? "逆风试炼" : "标准试炼"}
                    </span>
                  </div>
                  <div className="person-row__note">{selectedTrial.introText}</div>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>过关底线（解锁下一关）</span>
                    <span className="person-bond-pill">
                      {progress?.records[selectedTrial.id]?.cleared ? "已通关 ✓" : "待挑战"}
                    </span>
                  </div>
                  <div className="person-row__note">{selectedTrial.clearLabel}</div>
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, color: "#5c4e43" }}>
                  三枚朱砂星印目标（可善用流年筹谋、押注筹码与时光回溯破局）
                </div>

                {selectedTrial.starTargets.map((st) => {
                  const unlockedBefore = Boolean(
                    progress?.records[selectedTrial.id]?.unlockedStarIds.includes(st.id),
                  );
                  const isHiddenLocked = st.tier === "hidden" && !unlockedBefore;
                  return (
                    <div
                      key={st.id}
                      className={`person-row ${unlockedBefore ? "star-row--lit" : ""}`}
                    >
                      <div className="person-row__top">
                        <span>
                          {unlockedBefore ? "★ " : "☆ "}
                          {st.title}
                        </span>
                        <span className="person-bond-pill">{TIER_BADGES[st.tier]}</span>
                      </div>
                      <div className="person-row__note">
                        {isHiddenLocked ? `隐藏线索：${st.hint}` : st.description}
                      </div>
                    </div>
                  );
                })}

                <div className="person-row">
                  <div className="person-row__top">
                    <span>同手牌模式（固定命运种子）</span>
                    <button
                      type="button"
                      className={`journal-tab ${!randomizeSeed ? "journal-tab--active" : ""}`}
                      onClick={() => {
                        playSfx("tap");
                        setRandomizeSeed((v) => !v);
                      }}
                    >
                      {randomizeSeed ? "换运随机" : "固定手牌"}
                    </button>
                  </div>
                  <div className="person-row__note">
                    {randomizeSeed
                      ? "每次重开更换新时运种子，适合自由探索不同随机组合。"
                      : `固定种子 #${selectedTrial.start.seed}，公平对照策略优劣；每局含 ${selectedTrial.rewindLimit} 次分岔口时光回溯。`}
                  </div>
                </div>
              </div>

              <div className="dossier-footer">
                <button
                  type="button"
                  className="btn-dossier-primary"
                  onClick={handleLaunchTrial}
                >
                  接下这份命运 · 开启试炼
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
