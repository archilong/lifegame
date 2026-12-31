import { useEffect, useState } from "react";
import Taro from "@tarojs/taro";
import type { CollectionData } from "@lifegame/schema";
import { LandscapeGuard } from "../../components/LandscapeGuard";
import { loadCollection } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { playSfx } from "../../services/sfx-service";

export default function CollectionPage() {
  const [data, setData] = useState<CollectionData | null>(null);

  useEffect(() => {
    setData(loadCollection(platformStorage));
  }, []);

  const wuhanRuns = (data?.records ?? []).filter(
    (r) => r.record.initialInput.locationId === "wuhan" && r.record.initialInput.birthYear === 1978,
  );
  const suzhouRuns = (data?.records ?? []).filter(
    (r) => r.record.initialInput.locationId === "suzhou" && r.record.initialInput.birthYear === 1998,
  );

  return (
    <div className="stage-shell">
      <LandscapeGuard />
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
            <div className="setup-header__title">岁月图鉴 · 命运对照档案</div>
            <div style={{ fontSize: 11, color: "#d5ab63" }}>
              共走过 {data?.records.length ?? 0} 段人生
            </div>
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 14,
            }}
          >
            {/* 左列：1978·武汉 */}
            <div className="journal-page journal-page--left" style={{ borderRadius: 12, color: "#241c17" }}>
              <div className="journal-title">
                <span>1978 · 武汉（改开一代）</span>
                <span className="person-bond-pill">{wuhanRuns.length} 局</span>
              </div>
              {wuhanRuns.length === 0 ? (
                <div className="person-row">
                  <div className="person-row__note">尚未体验 1978·武汉 国企大院人生。</div>
                  <button
                    type="button"
                    className="btn-dossier-primary"
                    style={{ marginTop: 6 }}
                    onClick={() => Taro.navigateTo({ url: "/pages/setup/index?startId=start_1978_wuhan" })}
                  >
                    去推开 1978·武汉 的门
                  </button>
                </div>
              ) : (
                wuhanRuns.slice(0, 6).map((r) => (
                  <div className="person-row" key={r.id}>
                    <div className="person-row__top">
                      <span>{r.card.title}</span>
                      <span style={{ fontSize: 10, color: "#5c4e43" }}>
                        {r.card.birthDate} – {r.card.deathDate}
                      </span>
                    </div>
                    <div className="person-row__note">{r.card.epitaph}</div>
                  </div>
                ))
              )}
            </div>

            {/* 右列：1998·苏州 */}
            <div className="journal-page journal-page--right" style={{ borderRadius: 12, color: "#241c17" }}>
              <div className="journal-title">
                <span>1998 · 苏州（千禧一代）</span>
                <span className="person-bond-pill">{suzhouRuns.length} 局</span>
              </div>
              {suzhouRuns.length === 0 ? (
                <div className="person-row">
                  <div className="person-row__note">尚未体验 1998·苏州 水巷与工业园人生。</div>
                  <button
                    type="button"
                    className="btn-dossier-primary"
                    style={{ marginTop: 6 }}
                    onClick={() => Taro.navigateTo({ url: "/pages/setup/index?startId=start_1998_suzhou" })}
                  >
                    去推开 1998·苏州 的门
                  </button>
                </div>
              ) : (
                suzhouRuns.slice(0, 6).map((r) => (
                  <div className="person-row" key={r.id}>
                    <div className="person-row__top">
                      <span>{r.card.title}</span>
                      <span style={{ fontSize: 10, color: "#5c4e43" }}>
                        {r.card.birthDate} – {r.card.deathDate}
                      </span>
                    </div>
                    <div className="person-row__note">{r.card.epitaph}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
