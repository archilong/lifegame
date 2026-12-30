import { useState } from "react";
import { View, Text, ScrollView } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ATTR_KEYS, ATTR_LABELS } from "@lifegame/schema";
import { tagLabel } from "@lifegame/engine";
import type { LifeSession } from "@lifegame/schema";
import {
  content,
  getChoices,
  chooseAndAdvance,
  proceedNextChoice,
} from "../../services/game-service";
import { loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
export default function PlayPage() {
  const [session, setSession] = useState<LifeSession | null>(null);
  const [fateOpen, setFateOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fateCards, setFateCards] = useState<
    Array<{ situationTitle: string; actionLabel: string; text: string; month: string }>
  >([]);
  useDidShow(() => {
    let s = (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession ?? null;
    if (!s) s = loadSession(platformStorage);
    if (!s) {
      Taro.redirectTo({ url: "/pages/setup/index" });
      return;
    }
    (globalThis as { __lifegameSession?: LifeSession | null }).__lifegameSession = s;
    setSession({ ...s });
    try {
      const raw = Taro.getStorageSync("lifegame:last-fate-cards");
      if (raw && typeof raw === "string") setFateCards(JSON.parse(raw));
    } catch {
      // ignore
    }
  });
  if (!session || !session.currentSituation)
    return (
      <View className="app-shell">
        <Text>载入中…</Text>
      </View>
    );
  const views = getChoices(session);
  const recentWorld = session.history.filter((h) => h.kind === "world").slice(-2);
  const onChoose = (actionId: string) => {
    const res = chooseAndAdvance(platformStorage, session, actionId);
    Taro.setStorageSync("lifegame:last-result", JSON.stringify(res.result));
    Taro.redirectTo({ url: "/pages/result/index" });
  };
  return (
    <View className="app-shell">
      <View className="masthead">
        <Text className="masthead-title">{session.state.currentMonth}</Text>
        <Text className="stamp">{session.state.age} 岁</Text>
      </View>
      <View className="ticket-card">
        <View style={{ display: "flex", justifyContent: "space-between" }}>
          <Text className="small-title">车票 · {session.state.archiveName}</Text>
          <Text className="muted">第 {session.state.choiceCount + 1} 次抉择</Text>
        </View>
        <View className="muted">家底按当地年代生活水平折算 · 种子 {session.seed}</View>
      </View>
      {recentWorld.map((w) => (
        <View
          className="paper-card"
          key={`${w.title}-${w.monthIndex}`}
          style={{ borderLeft: "8px solid #3f5566", padding: "20px" }}
        >
          <View className="small-title">时代简报 · {w.month}</View>
          <View style={{ fontSize: "26px", lineHeight: "1.7" }}>
            <Text>
              {w.title}：{w.text}
            </Text>
          </View>
        </View>
      ))}
      <View className="paper-card">
        <View className="small-title">
          处境 · 第 {session.currentSituationTriggeredCount} 次经历
        </View>
        <View className="section-title" style={{ marginTop: 0 }}>
          {session.currentSituation.title}
        </View>
        <View className="body-text">{session.currentSituationText}</View>
      </View>
      <View className="small-title">你打算怎么做？（选择前只看定性提示）</View>
      {views.map((v) => (
        <View
          key={v.action.id}
          className={`btn-choice ${v.available ? "" : "btn-choice-disabled"}`}
          onClick={() => v.available && onChoose(v.action.id)}
        >
          <View
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "10px",
            }}
          >
            <View>
              <Text className="hint-badge">{v.hintLabel}</Text>
              <Text style={{ fontSize: "30px", fontWeight: 700 }}>{v.action.label}</Text>
            </View>
          </View>
          {v.costLabels.length > 0 && (
            <View className="muted" style={{ fontSize: "23px" }}>
              代价：{v.costLabels.join(" · ")}
            </View>
          )}
          {!v.available && (
            <View style={{ color: "#9e2b25", fontSize: "24px", marginTop: "8px" }}>
              暂不可选：{v.unavailableReason}
            </View>
          )}
        </View>
      ))}
      <View style={{ display: "flex", gap: "16px" }}>
        <View className="btn-secondary" style={{ flex: 1 }} onClick={() => setDrawerOpen(true)}>
          属性与人生档案
        </View>
        {fateCards.length > 0 && (
          <View className="btn-secondary" style={{ flex: 1 }} onClick={() => setFateOpen(true)}>
            童年命运卡（{fateCards.length}）
          </View>
        )}
      </View>
      <View
        className="btn-secondary"
        onClick={() => {
          // 显式推进：自动执行下一次抉择前的时光流逝（供玩家查看平静月份）
          const out = proceedNextChoice(platformStorage, session);
          if (out.ended) Taro.redirectTo({ url: "/pages/lifecard/index" });
          else setSession({ ...session });
        }}
      >
        推进到下一处人生关口
      </View>
      {fateOpen && (
        <View className="drawer-mask" onClick={() => setFateOpen(false)}>
          <View className="drawer" onClick={(e) => e.stopPropagation()}>
            <View className="section-title">0–6 岁命运卡回顾</View>
            {fateCards.map((f, i) => (
              <View key={i} className="timeline-item">
                <View className="small-title">
                  {f.month} · {f.situationTitle}
                </View>
                <View className="body-text" style={{ fontSize: "26px" }}>
                  {f.actionLabel}——{f.text}
                </View>
              </View>
            ))}
            <View className="btn-primary" onClick={() => setFateOpen(false)}>
              收起
            </View>
          </View>
        </View>
      )}
      {drawerOpen && (
        <View className="drawer-mask" onClick={() => setDrawerOpen(false)}>
          <View className="drawer" onClick={(e) => e.stopPropagation()}>
            <View className="section-title">当前人物档案</View>
            {ATTR_KEYS.map((k) => (
              <View className="attr-row" key={k}>
                <Text>{ATTR_LABELS[k]}</Text>
                <Text>{session.state.attrs[k]}</Text>
              </View>
            ))}
            <View className="small-title" style={{ marginTop: "18px" }}>
              身份与经历标签
            </View>
            {session.state.tags.map((t) => (
              <Text key={t} className="tag-pill">
                {tagLabel(t)}
              </Text>
            ))}
            <View className="small-title" style={{ marginTop: "18px" }}>
              延迟回响（{session.state.delayedEffects.length} 项未兑现）
            </View>
            {session.state.delayedEffects.map((d) => (
              <View key={d.id} className="muted">
                {d.sourceSituationTitle}：{d.note}
              </View>
            ))}
            <View className="small-title" style={{ marginTop: "18px" }}>
              人生履历
            </View>
            <ScrollView scrollY style={{ maxHeight: "36vh" }}>
              {[...session.history].reverse().map((h, i) => (
                <View key={i} className="timeline-item">
                  <View className="small-title">
                    {h.month}（{h.age} 岁）
                  </View>
                  <View className="muted">{h.text}</View>
                </View>
              ))}
            </ScrollView>
            <View className="btn-primary" onClick={() => setDrawerOpen(false)}>
              合上档案
            </View>
          </View>
        </View>
      )}
      <View className="muted" style={{ textAlign: "center", marginTop: "12px" }}>
        内容版本 {content.contentVersion}
      </View>
    </View>
  );
}
