import { useMemo, useState } from "react";
import Taro from "@tarojs/taro";
import type { Gender } from "@lifegame/schema";
import { content, startNewLife } from "../../services/game-service";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { playSfx, unlockAudio } from "../../services/sfx-service";
import { isBgmEnabled, setBgmTheme } from "../../services/bgm-service";

const FAMILY_PREVIEW: Record<string, Record<Gender, string>> = {
  start_1978_wuhan: {
    male: "档案开篇：1978 年秋生于武汉老国营厂红砖家属院。父亲在车间做技工，母亲在棉纺厂倒班，江风和汽笛声里，家里攒着供你读书的劲。",
    female: "档案开篇：1978 年秋生于武汉老国营厂红砖家属院。父母都在老厂做工，大院邻里热络，屋里煤炉常年暖着，盼你走出比上一代更宽的路。",
  },
  start_1998_suzhou: {
    male: "档案开篇：1998 年秋生于苏州老城水巷人家。桥头外正建起第一批工业园区玻璃厂房，父母起早贪黑操持生计，眼里满是对千禧新世界的盼头。",
    female: "档案开篇：1998 年秋生于苏州老城水巷人家。青石板巷里桂花飘香，城东园区灯火渐亮，你在传统江南烟火与现代浪潮的交界处长大。",
  },
};

export default function SetupPage() {
  const eraPack = content.eraPacks[0];
  const featuredStarts = useMemo(() => eraPack?.featuredStarts ?? [], [eraPack]);

  const initialStartId = (() => {
    try {
      const params = Taro.getCurrentInstance().router?.params;
      if (params?.startId && featuredStarts.some((s) => s.id === params.startId)) {
        return params.startId;
      }
    } catch {
      // ignore
    }
    return featuredStarts[0]?.id ?? "start_1978_wuhan";
  })();

  const [selectedId, setSelectedId] = useState<string>(initialStartId);
  const [gender, setGender] = useState<Gender>("male");

  const selectedStart = featuredStarts.find((s) => s.id === selectedId) ?? featuredStarts[0];

  const handleSelectStart = (id: string) => {
    playSfx("paper");
    setSelectedId(id);
    if (isBgmEnabled()) {
      setBgmTheme(id === "start_1998_suzhou" ? "suzhou_canal" : "wuhan_warm");
    }
  };

  const handleBegin = () => {
    if (!selectedStart || !eraPack) return;
    unlockAudio();
    playSfx("chime");
    if (isBgmEnabled()) {
      setBgmTheme(selectedStart.locationId === "suzhou" ? "suzhou_canal" : "wuhan_warm");
    }
    const seed = Math.floor(Date.now() % 2147483647);
    const session = startNewLife(
      platformStorage,
      {
        gender,
        birthYear: selectedStart.birthYear,
        birthMonth: selectedStart.birthMonth,
        birthDay: 1,
        locationId: selectedStart.locationId,
        eraPackId: eraPack.id,
        featuredStartId: selectedStart.id,
      },
      seed,
    );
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
            <div className="setup-header__title">选择时代对照起点</div>
            <div style={{ fontSize: 13, color: "#d5ab63" }}>标杆对照</div>
          </div>

          <div className="setup-cards-col">
            {featuredStarts.map((item) => {
              const active = item.id === selectedId;
              return (
                <div
                  key={item.id}
                  className={`era-card ${active ? "era-card--selected" : ""}`}
                  onClick={() => handleSelectStart(item.id)}
                >
                  <img className="era-card__bg" src={item.bgAsset} alt={item.title} />
                  <div className="era-card__shade" />
                  <div className="era-card__content">
                    <div className="era-card__badge">{item.eraLabel}</div>
                    <div className="era-card__title">{item.title}</div>
                    <div className="era-card__sub">{item.subtitle}</div>
                    <div className="era-card__desc">{item.atmosphere}</div>
                  </div>
                </div>
              );
            })}

            <div className="era-upcoming-bar">
              <span>✦ 更多时代胶囊陆续开放</span>
              <span style={{ color: "#d5ab63" }}>1962 沈阳 · 1988 成都</span>
            </div>
          </div>

          <div className="setup-bottom">
            <div className="setup-gender-row">
              <span style={{ fontSize: 15, fontWeight: 600, color: "#d5ab63" }}>档案性别</span>
              <div className="gender-pills">
                <button
                  type="button"
                  className={`gender-pill ${gender === "male" ? "gender-pill--active" : ""}`}
                  onClick={() => {
                    playSfx("tap");
                    setGender("male");
                  }}
                >
                  男
                </button>
                <button
                  type="button"
                  className={`gender-pill ${gender === "female" ? "gender-pill--active" : ""}`}
                  onClick={() => {
                    playSfx("tap");
                    setGender("female");
                  }}
                >
                  女
                </button>
              </div>
            </div>

            <div className="setup-preview-note">
              {selectedStart
                ? FAMILY_PREVIEW[selectedStart.id]?.[gender] ?? selectedStart.atmosphere
                : ""}
            </div>

            <button type="button" className="btn-cinnabar" onClick={handleBegin}>
              推开这一年的门
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
