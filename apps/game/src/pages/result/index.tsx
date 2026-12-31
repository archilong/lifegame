import { useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ATTR_LABELS } from "@lifegame/schema";
import type { ResolutionResult, LifeSession } from "@lifegame/schema";
import { proceedNextChoice } from "../../services/game-service";
import { loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import PageHeader from "../../components/PageHeader";
import BottomActionBar from "../../components/BottomActionBar";
const CAT_LABELS: Record<string, string> = {
  era: "时代",
  region: "地方",
  family: "家庭",
  accumulation: "积累",
  luck: "运气",
};
export default function ResultPage() {
  const [result, setResult] = useState<ResolutionResult | null>(null);
  useDidShow(() => {
    try {
      const raw = Taro.getStorageSync("lifegame:last-result");
      if (raw) setResult(JSON.parse(raw));
    } catch {
      // ignore
    }
  });
  const nextStep = () => {
    const g = globalThis as { __lifegameSession?: LifeSession | null };
    const s = g.__lifegameSession ?? loadSession(platformStorage);
    if (!s) {
      Taro.redirectTo({ url: "/pages/setup/index" });
      return;
    }
    if (s.state.ended || s.lifeCard) {
      Taro.redirectTo({ url: "/pages/lifecard/index" });
      return;
    }
    const out = proceedNextChoice(platformStorage, s);
    g.__lifegameSession = s;
    if (out.ended || out.fateCards.length > 0) {
      Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
    }
    Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
  };
  if (!result)
    return (
      <View className="app-shell">
        <PageHeader title="结果档案" />
        <Text>暂无结果</Text>
      </View>
    );
  return (
    <View className="app-shell" data-testid="result-page">
      <PageHeader title="结果档案" />
      <View className="masthead">
        <Text className="masthead-title">结果档案</Text>
        <Text className="stamp">已落印</Text>
      </View>
      <View className="paper-card">
        <View className="small-title">
          {result.month} · {result.age} 岁
        </View>
        <View className="section-title" style={{ marginTop: 0 }}>
          {result.situationTitle} · {result.actionLabel}
        </View>
        <View className="body-text">{result.text}</View>
        {result.attributionNote ? (
          <View className="muted" style={{ marginTop: "12px" }}>
            注解：{result.attributionNote}
          </View>
        ) : null}
        {result.newTags.length > 0 && (
          <View style={{ marginTop: "12px" }}>
            <Text className="small-title">新身份标签：</Text>
            {result.newTags.map((t) => (
              <Text key={t} className="tag-pill">
                {t}
              </Text>
            ))}
          </View>
        )}
      </View>
      <View className="paper-card">
        <View className="small-title">属性即时变化</View>
        {Object.keys(result.finalDelta).map((k) => {
          const d = result.finalDelta[k] ?? 0;
          return (
            <View className="attr-row" key={k}>
              <Text>{ATTR_LABELS[k as keyof typeof ATTR_LABELS] ?? k}</Text>
              <Text className={d >= 0 ? "delta-pos" : "delta-neg"}>{d >= 0 ? `+${d}` : d}</Text>
            </View>
          );
        })}
      </View>
      <View className="paper-card">
        <View className="small-title">五类归因 · 为什么会这样？</View>
        {Object.entries(result.attribution).map(([key, item]) => (
          <View key={key} className="attribution-card">
            <Text style={{ fontWeight: 700 }}>
              {CAT_LABELS[key] ?? key}（{item.value > 0 ? `+${item.value}` : item.value}）：
            </Text>
            <Text>{item.note}</Text>
          </View>
        ))}
      </View>
      {result.delayedTriggered.length > 0 && (
        <View className="ticket-card">
          <View className="small-title">迟来的回响</View>
          {result.delayedTriggered.map((d, i) => (
            <View key={i} className="muted" style={{ marginBottom: "8px" }}>
              【{d.sourceSituationTitle}】{d.note}
            </View>
          ))}
        </View>
      )}
      {result.scheduledDelayedCount > 0 && (
        <View className="muted" style={{ marginBottom: "12px" }}>
          这次决定埋下了 {result.scheduledDelayedCount} 颗延迟回响的种子，未来某天会生效。
        </View>
      )}
      <BottomActionBar>
      <View className="btn-primary" data-testid="result-next-btn" onClick={nextStep}>
        继续往前走
      </View>
      </BottomActionBar>
    </View>
  );
}
