import { useEffect, useState } from "react";
import Taro from "@tarojs/taro";
import type { CollectionData } from "@lifegame/schema";
import { loadCollection } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { playSfx } from "../../services/sfx-service";

export default function CollectionPage() {
  const [data, setData] = useState<CollectionData | null>(null);
  const [activeCity, setActiveCity] = useState<"wuhan" | "suzhou">("wuhan");

  useEffect(() => {
    setData(loadCollection(platformStorage));
  }, []);

  const wuhanRuns = (data?.records ?? []).filter(
    (r) => r.record.initialInput.locationId === "wuhan" && r.record.initialInput.birthYear === 1978,
  );
  const suzhouRuns = (data?.records ?? []).filter(
    (r) => r.record.initialInput.locationId === "suzhou" && r.record.initialInput.birthYear === 1998,
  );

  const currentRuns = activeCity === "wuhan" ? wuhanRuns : suzhouRuns;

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
            <div className="setup-header__title">岁月图鉴</div>
            <div style={{ fontSize: 11, color: "#d5ab63" }}>
              共 {data?.records.length ?? 0} 段人生
            </div>
          </div>

          <div
            className="journal-book"
            style={{ maxWidth: "100%", maxHeight: "100%", flex: 1 }}
          >
            <div className="journal-page" style={{ flex: 1 }}>
              <div className="journal-tabs" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <button
                  type="button"
                  className={`journal-tab ${activeCity === "wuhan" ? "journal-tab--active" : ""}`}
                  onClick={() => {
                    playSfx("tap");
                    setActiveCity("wuhan");
                  }}
                >
                  1978 · 武汉 ({wuhanRuns.length})
                </button>
                <button
                  type="button"
                  className={`journal-tab ${activeCity === "suzhou" ? "journal-tab--active" : ""}`}
                  onClick={() => {
                    playSfx("tap");
                    setActiveCity("suzhou");
                  }}
                >
                  1998 · 苏州 ({suzhouRuns.length})
                </button>
              </div>

              {currentRuns.length === 0 ? (
                <div className="person-row">
                  <div className="person-row__note">
                    {activeCity === "wuhan"
                      ? "尚未体验 1978·武汉 国企大院人生。"
                      : "尚未体验 1998·苏州 水巷与工业园人生。"}
                  </div>
                  <button
                    type="button"
                    className="btn-dossier-primary"
                    style={{ marginTop: 8 }}
                    onClick={() =>
                      Taro.navigateTo({
                        url: `/pages/setup/index?startId=${
                          activeCity === "wuhan" ? "start_1978_wuhan" : "start_1998_suzhou"
                        }`,
                      })
                    }
                  >
                    {activeCity === "wuhan"
                      ? "去推开 1978·武汉 的门"
                      : "去推开 1998·苏州 的门"}
                  </button>
                </div>
              ) : (
                currentRuns.slice(0, 12).map((r) => (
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
