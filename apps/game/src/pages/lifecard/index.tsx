import { useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ATTR_LABELS } from "@lifegame/schema";
import { tagLabel } from "@lifegame/engine";
import type { LifeCard, LifeSession } from "@lifegame/schema";
import { loadCollection, loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { startNewLife } from "../../services/game-service";
export default function LifeCardPage() {
  const [card, setCard] = useState<LifeCard | null>(null);
  const [seed, setSeed] = useState(0);
  useDidShow(() => {
    const g = globalThis as { __lifegameSession?: LifeSession | null };
    const s = g.__lifegameSession ?? loadSession(platformStorage);
    if (s?.lifeCard) {
      setCard(s.lifeCard);
      setSeed(s.seed);
    } else {
      const col = loadCollection(platformStorage);
      if (col.records.length > 0) {
        setCard(col.records[0]!.card);
        setSeed(col.records[0]!.record.seed);
      }
    }
  });
  if (!card) {
    return (
      <View className="app-shell">
        <View className="masthead">
          <Text className="masthead-title">人生卡</Text>
        </View>
        <View className="paper-card">
          <Text className="body-text">还没有完结的人生卡，先去开启一段人生吧。</Text>
        </View>
        <View
          className="btn-primary"
          onClick={() => Taro.navigateTo({ url: "/pages/setup/index" })}
        >
          去开局
        </View>
      </View>
    );
  }
  const sameStartAgain = (sameSeed: boolean) => {
    const col = loadCollection(platformStorage);
    const rec = col.records.find((r) => r.card.endingId === card.endingId)?.record;
    const input = rec?.initialInput ?? {
      gender: "male" as const,
      birthYear: Number(card.birthDate.slice(0, 4)),
      birthMonth: 6,
      birthDay: 1,
      locationId: "shanghai",
    };
    const newSeed = sameSeed ? seed : ((seed * 31 + 97) % 2147483647) + 1;
    const s = startNewLife(platformStorage, input, newSeed);
    (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = s;
    Taro.navigateTo({ url: "/pages/setup/index" });
  };
  void sameStartAgain;
  return (
    <View className="app-shell">
      <View className="masthead">
        <Text className="masthead-title">人生卡</Text>
        <Text className="stamp">终卷</Text>
      </View>
      <View className="paper-card">
        <View className="muted">NO. {seed} · 起点与结局均已被记入图鉴</View>
        <View className="section-title" style={{ color: "#9e2b25", fontSize: "40px" }}>
          {card.title}
        </View>
        <View className="body-text">
          {card.locationName} · {card.archiveName}
        </View>
        <View className="body-text">
          {card.birthDate} — {card.deathDate}
        </View>
        <View className="muted">
          共 {card.choiceCount} 次有效抉择 · 种子 {card.seed}
        </View>
        <View style={{ margin: "20px 0", borderTop: "1px dashed #b4a58c", paddingTop: "16px" }}>
          <View className="small-title">一生综述</View>
          <View className="body-text">{card.summary}</View>
        </View>
        <View className="small-title">三个转折点</View>
        {card.turningPoints.map((tp, i) => (
          <View key={i} className="timeline-item">
            <View style={{ fontWeight: 700 }}>
              {tp.age} 岁（{tp.month}）· {tp.title}
            </View>
            <View className="muted">{tp.text}</View>
          </View>
        ))}
        <View
          style={{
            margin: "20px 0",
            padding: "20px",
            background: "#efe7d6",
            borderLeft: "6px solid #9e2b25",
          }}
        >
          <View className="small-title">一句人生注脚</View>
          <View className="body-text">“{card.epitaph}”</View>
        </View>
        <View className="small-title">五类归因人生摘要</View>
        {Object.entries(card.attributionSummary).map(([k, v]) => (
          <View key={k} className="muted">
            {v.note}
          </View>
        ))}
        <View className="small-title" style={{ marginTop: "16px" }}>
          终局属性
        </View>
        <View className="grid-2">
          {Object.entries(card.finalAttrs).map(([k, v]) => (
            <View key={k} className="attr-row">
              <Text>{ATTR_LABELS[k as keyof typeof ATTR_LABELS]}</Text>
              <Text>{v}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: "12px" }}>
          {card.tags.slice(0, 8).map((t) => (
            <Text key={t} className="tag-pill">
              {tagLabel(t)}
            </Text>
          ))}
        </View>
      </View>
      <View className="btn-primary" onClick={() => Taro.navigateTo({ url: "/pages/share/index" })}>
        生成分享长图
      </View>
      <View
        className="btn-secondary"
        onClick={() => Taro.navigateTo({ url: "/pages/collection/index" })}
      >
        查看人生图鉴
      </View>
      <View
        className="btn-secondary"
        onClick={() => {
          const col = loadCollection(platformStorage);
          const rec = col.records[0];
          if (rec) {
            const s = startNewLife(platformStorage, rec.record.initialInput, rec.record.seed);
            import("../../services/game-service").then(({ advance }) => {
              const out = advance(s);
              import("../../services/storage").then(({ saveSession }) =>
                saveSession(platformStorage, s),
              );
              (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = s;
              Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
              Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
            });
          } else {
            Taro.redirectTo({ url: "/pages/setup/index" });
          }
        }}
      >
        同一起点同种子再来一次
      </View>
    </View>
  );
}
