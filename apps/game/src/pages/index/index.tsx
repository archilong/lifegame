import { useEffect, useState } from "react";
import Taro from "@tarojs/taro";
import { StageViewport } from "../../components/StageViewport";
import UpdateSettingsCard from "../../components/UpdateSettingsCard";
import { content, getTrialProgress } from "../../services/game-service";
import { loadCollection, loadSession } from "../../services/storage";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { isAudioMuted, playSfx, setAudioMuted, unlockAudio } from "../../services/sfx-service";
import { isBgmEnabled, setBgmEnabled, startBgm } from "../../services/bgm-service";
import {
  isNarrationEnabled,
  preloadVoiceManifest,
  setNarrationEnabled,
  stopNarration,
} from "../../services/narration-service";

export default function HomePage() {
  const [hasActiveRun, setHasActiveRun] = useState(false);
  const [activeSummary, setActiveSummary] = useState("");
  const [activeModeLabel, setActiveModeLabel] = useState("");
  const [completedCount, setCompletedCount] = useState(0);
  const [relicCount, setRelicCount] = useState(0);
  const [totalStars, setTotalStars] = useState(0);
  const [maxStars, setMaxStars] = useState(27);
  const [nextTrialHint, setNextTrialHint] = useState("第 1 关 · 石库门立身");
  const [showSettings, setShowSettings] = useState(false);
  const [muted, setMuted] = useState(false);
  const [bgmOn, setBgmOn] = useState(true);
  const [narrationOn, setNarrationOn] = useState(true);

  const refresh = () => {
    const saved = loadSession(platformStorage);
    if (saved && !saved.state.ended && !saved.lifeCard) {
      setHasActiveRun(true);
      setActiveSummary(
        `${saved.state.currentMonth.slice(0, 4)}年 · ${saved.state.age}岁 · ${saved.state.archiveName}`,
      );
      if (saved.state.trialId) {
        const tr = content.eraTrials.find((t) => t.id === saved.state.trialId);
        setActiveModeLabel(tr ? `试炼 ${tr.code} · ${tr.title}` : "时代试炼");
      } else {
        setActiveModeLabel(saved.lifeMode === "custom" ? "自由沙盒" : "命运对照");
      }
    } else {
      setHasActiveRun(false);
      setActiveSummary("");
      setActiveModeLabel("");
    }
    const col = loadCollection(platformStorage);
    setCompletedCount(col.records.length);
    setRelicCount((col.unlockedRelicIds ?? []).length);

    const tp = getTrialProgress(platformStorage);
    const totalTrialStars = content.eraTrials.length * 3;
    const earnedStars = content.eraTrials.reduce(
      (sum, tr) => sum + (tp.records[tr.id]?.bestStars ?? 0),
      0,
    );
    setTotalStars(earnedStars);
    setMaxStars(totalTrialStars);

    const nextTarget =
      content.eraTrials.find(
        (tr) => tp.unlockedTrialIds.includes(tr.id) && !tp.records[tr.id]?.cleared,
      ) ??
      content.eraTrials.find(
        (tr) => tp.unlockedTrialIds.includes(tr.id) && (tp.records[tr.id]?.bestStars ?? 0) < 3,
      ) ??
      content.eraTrials[0];
    if (nextTarget) {
      setNextTrialHint(`${nextTarget.code} · ${nextTarget.title}`);
    }

    setMuted(isAudioMuted());
    setBgmOn(isBgmEnabled());
    setNarrationOn(isNarrationEnabled());
  };

  useEffect(() => {
    refresh();
    stopNarration();
    void preloadVoiceManifest();
  }, []);

  const ensureAudioReady = () => {
    unlockAudio();
    if (isBgmEnabled()) {
      startBgm("home");
    }
  };

  const handleCampaign = () => {
    ensureAudioReady();
    playSfx("chime");
    Taro.navigateTo({ url: "/pages/campaign/index" });
  };

  const handleStart = () => {
    ensureAudioReady();
    playSfx("paper");
    Taro.navigateTo({ url: "/pages/setup/index" });
  };

  const handleContinue = () => {
    ensureAudioReady();
    playSfx("paper");
    const saved = loadSession(platformStorage);
    if (saved) {
      getSessionHolder().__lifegameSession = saved;
      Taro.navigateTo({ url: "/pages/play/index" });
    }
  };

  const handleCollection = () => {
    ensureAudioReady();
    playSfx("tap");
    Taro.navigateTo({ url: "/pages/collection/index" });
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAudioMuted(next);
    if (!next) {
      unlockAudio();
      playSfx("chime");
    }
  };

  const toggleBgm = () => {
    const next = !bgmOn;
    setBgmOn(next);
    unlockAudio();
    setBgmEnabled(next);
    if (next) startBgm("home");
  };

  const toggleNarration = () => {
    const next = !narrationOn;
    setNarrationOn(next);
    setNarrationEnabled(next);
  };

  return (
    <div className="stage-shell" onClick={ensureAudioReady}>
      <div className="stage-frame">
        <div className="home-layout">
          {/* 上半幅：竖幅时代氛围舞台 */}
          <div className="home-top">
            <StageViewport
              visual={{
                mode: "card_stage",
                bgAsset: "./stage/wuhan-1978-courtyard.jpg",
                emotion: "warm",
                cameraMotion: "slow_in",
              }}
            />
            <div className="home-top__quote">
              <div className="home-top__tag">v4 命运天平 · 流年筹谋 · 信物构筑</div>
              <div className="home-top__text">
                读懂时代风向、押注青春筹码、凝聚人生信物——把同样的抉择放进不同年代，亲手改写命运价码。
              </div>
            </div>
          </div>

          {/* 下半幅：双核心模式入口（单手拇指黄金区） */}
          <div className="home-bottom">
            <div className="home-brand">
              <img className="home-brand__icon" src="./app-icon.jpg" alt="人生模拟器" />
              <div>
                <div className="home-brand__title">人生模拟器</div>
                <div className="home-brand__sub">三大时代卷 · 命运博弈与试炼</div>
              </div>
            </div>

            <div className="home-actions">
              <button
                type="button"
                className="btn-cinnabar btn-cinnabar--rich"
                onClick={handleCampaign}
              >
                <div className="btn-cinnabar__main">时代闯关 · 命运试炼</div>
                <div className="btn-cinnabar__sub">
                  <span>{nextTrialHint}</span>
                  <span>
                    ★ {totalStars} / {maxStars}
                  </span>
                </div>
              </button>

              <button type="button" className="btn-gold-outline" onClick={handleStart}>
                开启一段人生（自由对照与沙盒）
              </button>

              {hasActiveRun && (
                <button type="button" className="btn-ghost" onClick={handleContinue}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>继续未完的人生</span>
                    <span className="home-resume-badge">{activeModeLabel}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: "#d5ab63", marginTop: 4, textAlign: "left" }}>
                    {activeSummary}
                  </div>
                </button>
              )}

              <div className="home-secondary-row">
                <button type="button" className="btn-ghost" onClick={handleCollection}>
                  岁月图鉴{completedCount > 0 || relicCount > 0 ? ` (${completedCount}卷·${relicCount}物)` : ""}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    ensureAudioReady();
                    playSfx("tap");
                    setShowSettings(true);
                  }}
                >
                  设置与声音
                </button>
              </div>
            </div>

            <div className="home-footer-note">
              <span>配乐：{bgmOn ? "开" : "关"} · 旁白：{narrationOn ? "开" : "关"}</span>
              <span>9 大时代试炼 · 16 枚信物</span>
            </div>
          </div>
        </div>

        {showSettings && (
          <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
            <div className="journal-book" onClick={(e) => e.stopPropagation()}>
              <div className="journal-page">
                <div className="journal-title">
                  <span>声音、配乐与版本更新</span>
                  <button
                    type="button"
                    className="journal-close"
                    onClick={() => setShowSettings(false)}
                  >
                    关闭
                  </button>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>年代氛围配乐（BGM）</span>
                    <button
                      type="button"
                      className={`journal-tab ${bgmOn ? "journal-tab--active" : ""}`}
                      onClick={toggleBgm}
                    >
                      {bgmOn ? "已开启" : "已关闭"}
                    </button>
                  </div>
                  <div className="person-row__note">
                    随年代、城市与情绪柔和切换，旁白解说时自动轻柔避让。
                  </div>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>旁白语音解说</span>
                    <button
                      type="button"
                      className={`journal-tab ${narrationOn ? "journal-tab--active" : ""}`}
                      onClick={toggleNarration}
                    >
                      {narrationOn ? "已开启" : "已关闭"}
                    </button>
                  </div>
                  <div className="person-row__note">
                    逐句解说开篇、处境旁白与人物对白，轻点切句立即响应不叠音。
                  </div>
                </div>

                <div className="person-row">
                  <div className="person-row__top">
                    <span>翻页、落章与押注音效</span>
                    <button
                      type="button"
                      className={`journal-tab ${!muted ? "journal-tab--active" : ""}`}
                      onClick={toggleMute}
                    >
                      {muted ? "已静音" : "已开启"}
                    </button>
                  </div>
                </div>

                <UpdateSettingsCard />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
