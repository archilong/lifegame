import { useEffect, useState } from "react";
import Taro from "@tarojs/taro";
import { LandscapeGuard } from "../../components/LandscapeGuard";
import { StageViewport } from "../../components/StageViewport";
import UpdateSettingsCard from "../../components/UpdateSettingsCard";
import { loadCollection, loadSession } from "../../services/storage";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { isAudioMuted, playSfx, setAudioMuted, unlockAudio } from "../../services/sfx-service";

export default function HomePage() {
  const [hasActiveRun, setHasActiveRun] = useState(false);
  const [activeSummary, setActiveSummary] = useState("");
  const [completedCount, setCompletedCount] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [muted, setMuted] = useState(false);

  const refresh = () => {
    const saved = loadSession(platformStorage);
    if (saved && !saved.state.ended && !saved.lifeCard) {
      setHasActiveRun(true);
      setActiveSummary(
        `${saved.state.currentMonth.slice(0, 4)}年 · ${saved.state.age}岁 · ${saved.state.archiveName}`,
      );
    } else {
      setHasActiveRun(false);
      setActiveSummary("");
    }
    const col = loadCollection(platformStorage);
    setCompletedCount(col.records.length);
    setMuted(isAudioMuted());
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleStart = () => {
    unlockAudio();
    playSfx("paper");
    Taro.navigateTo({ url: "/pages/setup/index" });
  };

  const handleContinue = () => {
    unlockAudio();
    playSfx("paper");
    const saved = loadSession(platformStorage);
    if (saved) {
      getSessionHolder().__lifegameSession = saved;
      Taro.navigateTo({ url: "/pages/play/index" });
    }
  };

  const handleCollection = () => {
    unlockAudio();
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

  return (
    <div className="stage-shell">
      <LandscapeGuard />
      <div className="stage-frame">
        <div className="home-layout">
          {/* 左半幅 64%：满幅时代氛围舞台 */}
          <div className="home-left">
            <StageViewport
              visual={{
                mode: "card_stage",
                bgAsset: "./stage/wuhan-1978-courtyard.jpg",
                emotion: "warm",
                cameraMotion: "slow_in",
              }}
            />
            <div className="home-left__quote">
              <div className="home-left__tag">时代对照实验 · 1978 武汉 × 1998 苏州</div>
              <div className="home-left__text">
                同样的读书、离乡与守家，放进不同的年代与城池，便会走出截然不同的价码与归宿。
              </div>
            </div>
          </div>

          {/* 右半幅 36%：极简聚焦档案入口 */}
          <div className="home-right">
            <div className="home-brand">
              <img className="home-brand__icon" src="./app-icon.jpg" alt="人生模拟器" />
              <div>
                <div className="home-brand__title">人生模拟器</div>
                <div className="home-brand__sub">推开一扇年代之门</div>
              </div>
            </div>

            <div className="home-actions">
              <button type="button" className="btn-cinnabar" onClick={handleStart}>
                开启一段人生
              </button>

              {hasActiveRun && (
                <button type="button" className="btn-ghost" onClick={handleContinue}>
                  继续未完的人生
                  <div style={{ fontSize: 10, color: "#d5ab63", marginTop: 2 }}>{activeSummary}</div>
                </button>
              )}

              <div className="home-secondary-row">
                <button type="button" className="btn-ghost" onClick={handleCollection}>
                  岁月图鉴{completedCount > 0 ? ` (${completedCount})` : ""}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => {
                    unlockAudio();
                    playSfx("tap");
                    setShowSettings(true);
                  }}
                >
                  设置
                </button>
              </div>
            </div>

            <div className="home-footer-note">
              <span>纯本地离线体验</span>
              <span>v2.0.0 · 改开卷</span>
            </div>
          </div>
        </div>

        {showSettings && (
          <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
            <div
              className="journal-book"
              style={{ maxWidth: 480, maxHeight: 330, gridTemplateColumns: "1fr" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="journal-page journal-page--right">
                <div className="journal-title">
                  <span>舞台、声音与版本更新</span>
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
                    <span>翻页与落章微音效</span>
                    <button type="button" className="journal-tab journal-tab--active" onClick={toggleMute}>
                      {muted ? "已静音" : "已开启"}
                    </button>
                  </div>
                  <div className="person-row__note">
                    轻柔纸页与朱砂印章提示音，不干扰阅读沉浸感。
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
