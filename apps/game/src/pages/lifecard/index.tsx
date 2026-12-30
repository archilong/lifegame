import { useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ATTR_LABELS } from "@lifegame/schema";
import { tagLabel } from "@lifegame/engine";
import type { LifeCard, LifeSession } from "@lifegame/schema";
import { loadCollection, loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { content, startNewLife, startCustomLife, startCareerLevel, advance } from "../../services/game-service";
import type { LevelResultSummary } from "@lifegame/engine";
import PageHeader from "../../components/PageHeader";
import BottomActionBar from "../../components/BottomActionBar";
import { navigateForward } from "../../services/navigation-service";
import { usePreserveScroll } from "../../hooks/usePreserveScroll";

function levelIntroId(levelId: string): string {
  return content.careerLevels.find((l) => l.id === levelId)?.introVideoId ?? "";
}
export default function LifeCardPage() {
  const [card, setCard] = useState<LifeCard | null>(null);
  const [seed, setSeed] = useState(0);
  const [levelResult, setLevelResult] = useState<LevelResultSummary | null>(null);
  const [savedSession, setSavedSession] = useState<LifeSession | null>(null);
  usePreserveScroll("pages/lifecard/index");
  useDidShow(() => {
    const g = globalThis as { __lifegameSession?: LifeSession | null };
    const s = g.__lifegameSession ?? loadSession(platformStorage);
    if (s?.lifeCard) {
      setCard(s.lifeCard);
      setSeed(s.seed);
      setSavedSession(s);
    } else {
      const col = loadCollection(platformStorage);
      if (col.records.length > 0) {
        setCard(col.records[0]!.card);
        setSeed(col.records[0]!.record.seed);
        setSavedSession(null);
      }
    }
    try {
      const raw = Taro.getStorageSync("lifegame:last-level-result");
      if (raw && typeof raw === "string") setLevelResult(JSON.parse(raw));
      else setLevelResult(null);
    } catch {
      setLevelResult(null);
    }
  });
  if (!card) {
    return (
      <View className="app-shell">
        <PageHeader title="人生卡" />
        <View className="masthead">
          <Text className="masthead-title">人生卡</Text>
        </View>
        <View className="paper-card">
          <Text className="body-text">还没有完结的人生卡，先去开启一段人生吧。</Text>
        </View>
        <View
          className="btn-primary"
          onClick={() => navigateForward("/pages/setup/index")}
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
  const modeLabel = card.lifeMode === "career" ? "生涯关卡" : card.lifeMode === "custom" ? "自定义人生" : "自由人生";
  const replayCurrent = () => {
    if (savedSession?.lifeMode === "career" && savedSession.careerLevelId) {
      const { session } = startCareerLevel(platformStorage, savedSession.careerLevelId);
      const out = advance(session);
      (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = session;
      Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
      Taro.setStorageSync("lifegame:pending-intro-video", levelIntroId(savedSession.careerLevelId));
      Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
      return;
    }
    if (savedSession?.lifeMode === "custom" && savedSession.customConfig) {
      const s = startCustomLife(platformStorage, savedSession.customConfig, { lifeMode: "custom" });
      const out = advance(s);
      (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = s;
      Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
      Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
      return;
    }
    const col = loadCollection(platformStorage);
    const rec = col.records.find((r) => r.card.endingId === card.endingId)?.record ?? col.records[0]?.record;
    if (rec) {
      const s = startNewLife(platformStorage, rec.initialInput, rec.seed);
      advance(s);
      (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = s;
      Taro.redirectTo({ url: "/pages/play/index" });
    }
  };
  const nextLevelId = levelResult?.nextLevelId;
  const nextLevel = nextLevelId ? content.careerLevels.find((l) => l.id === nextLevelId) : undefined;
  return (
    <View className="app-shell" data-testid="lifecard-page">
      <PageHeader title={modeLabel} subtitle="人生卡与关卡结算" />
      <View className="masthead">
        <Text className="masthead-title">{modeLabel} · 人生卡</Text>
        <Text className="stamp">终卷</Text>
      </View>
      <View className="paper-card">
        <View style={{ display: "flex", justifyContent: "space-between" }}>
          <Text className="muted">NO. {seed} · 起点与结局均已被记入图鉴</Text>
          <Text className={`tag-pill ${card.lifeMode === "career" ? "tag-pill-red" : ""}`} data-testid="lifecard-mode-tag">{modeLabel}</Text>
        </View>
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
      {levelResult && card.lifeMode === "career" && (
        <View className="paper-card" data-testid="level-result-block">
          <View style={{ display: "flex", justifyContent: "space-between" }}>
            <Text className="small-title">关卡结算 · {levelResult.levelTitle}</Text>
            <Text className="tag-pill tag-pill-red">
              {levelResult.firstClear ? "首次通关" : "已通关"}
            </Text>
          </View>
          <View className="body-text">结局称号：{levelResult.endingTitle}</View>
          <View className="small-title" style={{ marginTop: "12px" }}>目标达成</View>
          {levelResult.achievedObjectives.map((o) => (
            <View key={o.id} className="attr-row">
              <Text>{o.title}</Text>
              <Text style={{ color: o.achieved ? "#2e6b45" : "#6d6254" }}>{o.achieved ? "已达成" : "未达成"}</Text>
            </View>
          ))}
          <View className="small-title" style={{ marginTop: "12px" }}>关卡成就</View>
          {levelResult.achievements.map((a) => (
            <View key={a.id} className="muted" style={{ color: a.newlyUnlocked ? "#9e2b25" : undefined }}>
              {a.newlyUnlocked ? "【本次新解锁】" : "【成就】"}
              {a.title} — {a.description}
            </View>
          ))}
          {levelResult.firstClear && nextLevel && (
            <View className="ticket-card" data-testid="next-level-unlocked" style={{ marginTop: "12px" }}>
              <View className="small-title">下一关已解锁：{nextLevel.yearLabel}</View>
              <View
                className="btn-primary"
                onClick={() => {
                  const { session } = startCareerLevel(platformStorage, nextLevel.id);
                  const out = advance(session);
                  (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = session;
                  Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
                  Taro.setStorageSync("lifegame:pending-intro-video", nextLevel.introVideoId);
                  Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
                }}
              >
                前往下一关：{nextLevel.title}
              </View>
            </View>
          )}
        </View>
      )}
      {card.lifeMode === "career" && (
        <View className="btn-secondary" onClick={() => Taro.reLaunch({ url: "/pages/career/index" })}>
          回到时代长卷入口
        </View>
      )}
      {card.lifeMode === "custom" && (
        <View className="btn-secondary" onClick={() => Taro.reLaunch({ url: "/pages/custom/index" })}>
          再自定义一段人生
        </View>
      )}
      <View className="btn-secondary" data-testid="lifecard-replay-btn" onClick={replayCurrent}>
        重玩本关/同起点
      </View>
      <View
        className="btn-secondary"
        onClick={() => {
          Taro.setStorageSync("lifegame:view-history", "0");
          navigateForward("/pages/collection/index");
        }}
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
      <BottomActionBar>
        {levelResult && nextLevel && card.lifeMode === "career" ? (
          <View
            className="btn-primary"
            onClick={() => {
              const { session } = startCareerLevel(platformStorage, nextLevel.id);
              const out = advance(session);
              (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = session;
              Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
              Taro.setStorageSync("lifegame:pending-intro-video", nextLevel.introVideoId);
              void Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
            }}
          >
            前往下一关：{nextLevel.title}
          </View>
        ) : (
          <View className="btn-primary" data-testid="lifecard-share-btn" onClick={() => navigateForward("/pages/share/index")}>
            生成分享长图
          </View>
        )}
      </BottomActionBar>
    </View>
  );
}
