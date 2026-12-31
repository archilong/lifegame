import { useEffect, useState } from "react";
import Taro from "@tarojs/taro";
import type { LifeCard, LifeSession } from "@lifegame/schema";
import { LandscapeGuard } from "../../components/LandscapeGuard";
import { content } from "../../services/game-service";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { loadSession } from "../../services/storage";
import { playSfx } from "../../services/sfx-service";

export default function LifeCardPage() {
  const [session, setSession] = useState<LifeSession | null>(null);
  const [card, setCard] = useState<LifeCard | null>(null);

  useEffect(() => {
    const s = getSessionHolder().__lifegameSession ?? loadSession(platformStorage);
    if (!s || !s.lifeCard) {
      Taro.reLaunch({ url: "/pages/index/index" });
      return;
    }
    setSession(s);
    setCard(s.lifeCard);
  }, []);

  if (!session || !card) return null;

  const portrait = card.portrait;
  const ep = content.eraPacks[0];
  const currentStart = ep?.featuredStarts.find((fs) => fs.id === card.featuredStartId);
  const contrastStart = ep?.featuredStarts.find((fs) => fs.id === currentStart?.contrastPartnerId)
    ?? ep?.featuredStarts.find((fs) => fs.locationId !== session.initialInput.locationId);

  const attrRows = portrait?.topAttributions ?? [
    { category: "era", label: "时代大势", percent: 25 },
    { category: "region", label: "一方水土", percent: 20 },
    { category: "family", label: "原生家底", percent: 20 },
    { category: "accumulation", label: "个人积累", percent: 20 },
    { category: "luck", label: "时运机缘", percent: 15 },
  ];

  return (
    <div className="stage-shell">
      <LandscapeGuard />
      <div className="stage-frame">
        <div className="lifecard-shell">
          <div className="dossier-spread">
            {/* 左页：朱砂印章 + 组合式人生肖像 + 五类归因条 */}
            <div className="journal-page journal-page--left">
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span className="seal-stamp">
                  {portrait ? portrait.relationToneLabel : "人生终卷"}
                </span>
                <span style={{ fontSize: 11, color: "#5c4e43" }}>
                  {card.birthDate} — {card.deathDate}（{card.locationName}）
                </span>
              </div>

              <div className="dossier-title">
                {portrait ? portrait.archetypeTitle : card.title}
              </div>

              <div style={{ fontSize: 12, color: "#5c4e43", lineHeight: 1.5 }}>
                {card.summary}
              </div>

              <div className="dossier-epitaph">{card.epitaph}</div>

              <div style={{ marginTop: 4, display: "flex", flexDirection: "column", gap: 5 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#5c4e43" }}>
                  一生五类命运归因权重
                </div>
                {attrRows.map((row) => (
                  <div className="attr-meter" key={row.category}>
                    <span style={{ width: 58, fontSize: 11, color: "#5c4e43" }}>{row.label}</span>
                    <div className="attr-meter__bar">
                      <div
                        className="attr-meter__fill"
                        style={{ width: `${Math.max(6, Math.min(100, row.percent))}%` }}
                      />
                    </div>
                    <span style={{ width: 32, textAlign: "right", fontSize: 11 }}>
                      {row.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 右页：三个转折点 + 最深牵绊人物 + 对照重玩主入口 */}
            <div className="journal-page journal-page--right">
              <div className="journal-title">
                <span>三枚命运转折</span>
                <span style={{ fontSize: 11, fontWeight: 400, color: "#5c4e43" }}>
                  共历 {card.choiceCount} 次抉择
                </span>
              </div>

              {card.turningPoints.slice(0, 3).map((tp, idx) => (
                <div className="turning-item" key={`${tp.month}-${idx}`}>
                  <div style={{ fontWeight: 700, color: "#241c17", marginBottom: 2 }}>
                    {tp.month}（{tp.age}岁）· {tp.title}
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

              <div className="dossier-actions">
                {contrastStart && (
                  <button
                    type="button"
                    className="btn-dossier-primary"
                    onClick={() => {
                      playSfx("chime");
                      Taro.redirectTo({
                        url: `/pages/setup/index?startId=${contrastStart.id}`,
                      });
                    }}
                  >
                    去看看「{contrastStart.title}」的同一代人 →
                  </button>
                )}

                <div className="btn-dossier-row">
                  <button
                    type="button"
                    className="btn-dossier-sec"
                    onClick={() => {
                      playSfx("paper");
                      Taro.redirectTo({
                        url: `/pages/setup/index${currentStart ? `?startId=${currentStart.id}` : ""}`,
                      });
                    }}
                  >
                    同一起点，换条路重走
                  </button>
                  <button
                    type="button"
                    className="btn-dossier-sec"
                    onClick={() => {
                      playSfx("tap");
                      Taro.reLaunch({ url: "/pages/index/index" });
                    }}
                  >
                    回到首页
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
