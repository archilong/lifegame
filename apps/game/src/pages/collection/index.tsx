import { useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import type { CollectionData } from "@lifegame/schema";
import { content } from "../../services/game-service";
import { loadCollection } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import PageHeader from "../../components/PageHeader";
import { usePreserveScroll } from "../../hooks/usePreserveScroll";
import { usePersistedState } from "../../hooks/usePersistedState";

type TabKey = "endings" | "starts" | "history";
export default function CollectionPage() {
  const [savedTab, setSavedTab] = usePersistedState("lifegame:collection-tab:v1", { tab: "endings" as TabKey });
  const [tab, setTabState] = useState<TabKey>(() => {
    const viewHistory = Taro.getStorageSync("lifegame:view-history");
    if (viewHistory === "1") return "history";
    return savedTab.tab;
  });
  const setTab = (next: TabKey) => {
    setTabState(next);
    setSavedTab({ tab: next });
  };
  const [col, setCol] = useState<CollectionData>(() => loadCollection(platformStorage));
  useDidShow(() => setCol(loadCollection(platformStorage)));
  usePreserveScroll("pages/collection/index");
  return (
    <View className="app-shell" data-testid="collection-page">
      <PageHeader title="岁月图鉴" />
      <View className="masthead">
        <Text className="masthead-title">岁月图鉴</Text>
        <Text className="stamp">
          {col.unlockedEndingIds.length}/{content.endings.length}
        </Text>
      </View>
      <View className="grid-3" style={{ marginBottom: "20px" }}>
        {(
          [
            ["endings", "结局图鉴"],
            ["starts", "80张起点卡"],
            ["history", "人生档案"],
          ] as const
        ).map(([k, label]) => (
          <View
            key={k}
            data-testid={`collection-tab-${k}`}
            className={`chip-select ${tab === k ? "chip-selected" : ""}`}
            onClick={() => setTab(k)}
          >
            {label}
          </View>
        ))}
      </View>
      {tab === "endings" &&
        content.endings.map((e) => {
          const unlocked = col.unlockedEndingIds.includes(e.id);
          const times = col.records.filter((r) => r.card.endingId === e.id).length;
          return (
            <View key={e.id} className="paper-card" style={{ opacity: unlocked ? 1 : 0.65 }}>
              <View style={{ display: "flex", justifyContent: "space-between" }}>
                <Text style={{ fontWeight: 700, fontSize: "30px" }}>
                  {unlocked ? e.title : "？？？（未解锁）"}
                </Text>
                {unlocked && <Text className="tag-pill tag-pill-red">{times} 次</Text>}
              </View>
              <View className="muted" style={{ marginTop: "8px" }}>
                {unlocked ? e.summary : "在不同年代、地点与家庭做出不同选择，解锁这段人生轨迹。"}
              </View>
            </View>
          );
        })}
      {tab === "starts" && (
        <View className="grid-2">
          {content.birthYears.map((y) =>
            content.locations.map((loc) => {
              const p = col.startCards.find((s) => s.birthYear === y && s.locationId === loc.id);
              return (
                <View
                  key={`${y}-${loc.id}`}
                  className={`ticket-card`}
                  style={{ borderColor: p ? "#9e2b25" : "#8a7b66" }}
                >
                  <View style={{ fontWeight: 700 }}>
                    {y} · {loc.name}
                  </View>
                  <View className="muted" style={{ fontSize: "21px" }}>
                    {p ? `已走 ${p.played} 次 · 结局 ${p.unlockedEndingIds.length}` : "未踏足"}
                  </View>
                </View>
              );
            }),
          )}
        </View>
      )}
      {tab === "history" &&
        (col.records.length === 0 ? (
          <View className="paper-card">
            <Text className="body-text">
              还没有完结的人生记录。重复获得的结局也会在这里保留新的起点组合与关键转折。
            </Text>
          </View>
        ) : (
          col.records.map((r) => (
            <View key={r.id} className="paper-card">
              <View className="small-title">
                {r.card.lifeMode === "custom" ? "【自定义人生】" : r.card.lifeMode === "career" ? "【生涯关卡】" : ""}
                {r.record.initialInput.birthYear} 年 ·{" "}
                {r.record.initialInput.locationId === "shanghai"
                  ? "上海"
                  : r.record.initialInput.locationId === "lanzhou"
                    ? "兰州"
                    : r.record.initialInput.locationId}{" "}
                · 种子 {r.record.seed}
              </View>
              <View style={{ fontWeight: 700, fontSize: "30px" }}>{r.card.title}</View>
              <View className="muted">
                {r.card.birthDate} — {r.card.deathDate}
              </View>
              <View className="muted" style={{ marginTop: "8px" }}>
                注脚：{r.card.epitaph}
              </View>
            </View>
          ))
        ))}
    </View>
  );
}
