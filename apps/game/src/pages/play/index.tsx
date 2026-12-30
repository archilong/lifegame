import { useState, useRef, useEffect, useCallback } from "react";
import { View, Text, ScrollView } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ATTR_KEYS, ATTR_LABELS } from "@lifegame/schema";
import type { PlaybackPlan, ResolutionResult, LifeSession } from "@lifegame/schema";
import { tagLabel } from "@lifegame/engine";
import { content, getChoices, chooseAndAdvance, proceedNextChoice } from "../../services/game-service";
import { loadSession, saveSession } from "../../services/storage";
import { platformStorage, getSessionHolder } from "../../services/platform-storage";
import PageHeader from "../../components/PageHeader";
import BottomActionBar from "../../components/BottomActionBar";
import { useBackOverlay } from "../../hooks/useBackOverlay";
import {
  backController,
  setActiveExitConfirmRequester,
  setActivePlaySaver,
} from "../../services/navigation-service";
import {
  buildOutroPlan,
  buildPlanByVideoId,
  buildPlanForResult,
  summarizeResult,
} from "../../services/transition-service";
import VideoTransitionOverlay from "../../components/VideoTransitionOverlay";

export default function PlayPage() {
  const [session, setSession] = useState<LifeSession | null>(null);
  const [fateOpen, setFateOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);
  const [lastResult, setLastResult] = useState<ResolutionResult | null>(null);
  const [plan, setPlan] = useState<PlaybackPlan | null>(null);
  const [outroPlan, setOutroPlan] = useState<PlaybackPlan | null>(null);
  const [fateCards, setFateCards] = useState<
    Array<{ situationTitle: string; actionLabel: string; text: string; month: string }>
  >([]);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const lockRef = useRef(false);
  const sessionRef = useRef<LifeSession | null>(null);
  sessionRef.current = session;
  const exitConfirmResolveRef = useRef<((ok: boolean) => void) | null>(null);

  const settleExitConfirm = useCallback((ok: boolean) => {
    const resolve = exitConfirmResolveRef.current;
    exitConfirmResolveRef.current = null;
    setExitConfirmOpen(false);
    resolve?.(ok);
  }, []);

  useEffect(() => {
    setActiveExitConfirmRequester(
      () =>
        new Promise<boolean>((resolve) => {
          exitConfirmResolveRef.current = resolve;
          setExitConfirmOpen(true);
        }),
    );
    setActivePlaySaver(() => {
      const s = sessionRef.current;
      if (s && !s.lifeCard && !s.state.ended) saveSession(platformStorage, s);
    });
    return () => {
      setActiveExitConfirmRequester(null);
      setActivePlaySaver(null);
    };
  }, []);

  useEffect(() => {
    if (process.env.TARO_ENV !== "weapp") return;
    if (session && !session.state.ended && !session.lifeCard) {
      Taro.enableAlertBeforeUnload({ message: "退出本局？进度已保存" });
    } else {
      Taro.disableAlertBeforeUnload();
    }
    return () => {
      Taro.disableAlertBeforeUnload();
    };
  }, [session, session?.state.ended, session?.lifeCard]);

  useBackOverlay(exitConfirmOpen, () => settleExitConfirm(false));
  useBackOverlay(fateOpen, () => setFateOpen(false));
  useBackOverlay(drawerOpen, () => setDrawerOpen(false));
  useBackOverlay(goalOpen, () => setGoalOpen(false));
  useBackOverlay(whyOpen, () => setWhyOpen(false));
  void backController;

  useDidShow(() => {
    let s = getSessionHolder().__lifegameSession ?? null;
    if (!s) s = loadSession(platformStorage);
    if (!s) {
      Taro.redirectTo({ url: "/pages/career/index" });
      return;
    }
    getSessionHolder().__lifegameSession = s;
    setSession({ ...s });
    try {
      const raw = Taro.getStorageSync("lifegame:last-fate-cards");
      if (raw && typeof raw === "string") setFateCards(JSON.parse(raw));
      const introId = Taro.getStorageSync("lifegame:pending-intro-video");
      if (introId && typeof introId === "string" && introId.length > 0) {
        Taro.removeStorageSync("lifegame:pending-intro-video");
        setPlan(buildPlanByVideoId(introId, "一段新的生涯开始了"));
      }
    } catch {
      // ignore
    }
  });

  if (!session)
    return (
      <View className="app-shell">
        <PageHeader title="人生进行" />
        <Text>载入中…</Text>
      </View>
    );

  const views = session.currentSituation ? getChoices(session) : [];
  const recentWorld = session.history.filter((h) => h.kind === "world").slice(-2);
  const level = session.careerLevelId
    ? content.careerLevels.find((l) => l.id === session.careerLevelId)
    : undefined;

  const onChoose = (actionId: string) => {
    if (lockRef.current || plan || !session || session.state.ended) return;
    lockRef.current = true;
    const beforeAge = session.state.age;
    const beforeLoc = session.state.locationId;
    try {
      const res = chooseAndAdvance(platformStorage, session, actionId);
      Taro.setStorageSync("lifegame:last-result", JSON.stringify(res.result));
      setLastResult(res.result);
      const nextPlan = buildPlanForResult(beforeAge, beforeLoc, session, res.result);
      setPlan(nextPlan);
      setSession({ ...session });
    } catch {
      // 保持当前处境可重试
    } finally {
      setTimeout(() => {
        lockRef.current = false;
      }, 160);
    }
  };

  const handleTransitionDone = () => {
    if (outroPlan) {
      setPlan(outroPlan);
      setOutroPlan(null);
      return;
    }
    setPlan(null);
    const s = session;
    if (s.state.ended) {
      proceedNextChoice(platformStorage, s);
      setSession({ ...s });
      Taro.redirectTo({ url: "/pages/lifecard/index" });
      return;
    }
    if (!s.currentSituation) {
      const out = proceedNextChoice(platformStorage, s);
      if (out.fateCards.length > 0) {
        setFateCards(out.fateCards);
        Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
      }
      if (out.ended) {
        Taro.redirectTo({ url: "/pages/lifecard/index" });
        return;
      }
    }
    setSession({ ...s });
  };

  const rules = session.customConfig?.worldRules;
  const isMuted = rules?.audio === "muted" || Boolean(Taro.getStorageSync("lifegame:video-muted"));

  return (
    <View className="app-shell">
      <PageHeader title={`${session.state.currentMonth} · ${session.state.age} 岁`} subtitle={session.lifeMode === "career" ? "生涯关卡进行中" : "人生进行中"} />
      <View className="masthead">
        <Text className="masthead-title">{session.state.currentMonth}</Text>
        <Text className="stamp">{session.state.age} 岁</Text>
      </View>
      <View className="ticket-card">
        <View style={{ display: "flex", justifyContent: "space-between" }}>
          <Text className="small-title">
            {session.lifeMode === "career"
              ? `生涯关卡 · ${level?.yearLabel ?? session.state.archiveName}`
              : session.lifeMode === "custom"
                ? "自定义人生"
                : `车票 · ${session.state.archiveName}`}
          </Text>
          <Text className="muted">第 {session.state.choiceCount + 1} 次抉择</Text>
        </View>
        <View className="muted">
          {session.state.displayLocationName ??
            content.locations.find((l) => l.id === session.state.locationId)?.name}
          {" · "}种子 {session.seed}
        </View>
      </View>
      {lastResult && !plan && (
        <View className="result-summary-bar" data-testid="result-summary-bar">
          <View className="small-title">上一段回响</View>
          <View style={{ fontSize: "26px" }}>{summarizeResult(lastResult)}</View>
          <View
            className="btn-secondary"
            style={{ margin: "8px 0 0", padding: "10px 16px", fontSize: "23px" }}
            onClick={() => setWhyOpen(true)}
          >
            为什么 · 五类归因
          </View>
        </View>
      )}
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
      {session.currentSituation && (
        <View className="paper-card" data-testid="current-situation-card">
          <View className="small-title">
            处境 · 第 {session.currentSituationTriggeredCount} 次经历
          </View>
          <View className="section-title" style={{ marginTop: 0 }}>
            {session.currentSituation.title}
          </View>
          <View className="body-text">{session.currentSituationText}</View>
        </View>
      )}
      <View className="small-title">你打算怎么做？（选择前只看定性提示）</View>
      {views.map((v) => (
        <View
          key={v.action.id}
          className={`btn-choice ${v.available ? "" : "btn-choice-disabled"}`}
          onClick={() => v.available && onChoose(v.action.id)}
        >
          <View style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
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
      <BottomActionBar>
        <View className="bottom-action-row">
        <View className="btn-secondary" style={{ flex: 1 }} onClick={() => setDrawerOpen(true)}>
          属性与人生档案
        </View>
        {level && (
          <View className="btn-secondary" style={{ flex: 1 }} data-testid="open-goals-drawer" onClick={() => setGoalOpen(true)}>
            本关目标
          </View>
        )}
        {fateCards.length > 0 && (
          <View className="btn-secondary" style={{ flex: 1 }} onClick={() => setFateOpen(true)}>
            童年命运卡（{fateCards.length}）
          </View>
        )}
        </View>
      </BottomActionBar>
      {exitConfirmOpen && (
        <View className="confirm-modal-mask" data-testid="exit-game-modal" onClick={() => settleExitConfirm(false)}>
          <View className="confirm-modal-card" onClick={(e) => e.stopPropagation()}>
            <View className="section-title">退出本局？</View>
            <View className="body-text" style={{ fontSize: "27px" }}>
              进度已保存，下次可从首页“继续这段人生”接着玩。
            </View>
            <View className="confirm-modal-actions">
              <View
                className="btn-secondary"
                data-testid="exit-game-cancel-btn"
                onClick={() => settleExitConfirm(false)}
              >
                继续游戏
              </View>
              <View
                className="btn-primary"
                data-testid="exit-game-confirm-btn"
                onClick={() => {
                  saveSession(platformStorage, session);
                  settleExitConfirm(true);
                }}
              >
                保存并退出
              </View>
            </View>
          </View>
        </View>
      )}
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
      {goalOpen && level && (
        <View className="drawer-mask" onClick={() => setGoalOpen(false)}>
          <View className="drawer" onClick={(e) => e.stopPropagation()}>
            <View className="section-title">本关目标</View>
            {level.objectives.map((o, i) => (
              <View key={o.id} className="paper-card" style={{ padding: "18px" }}>
                <View className="small-title">
                  {i + 1}. {o.title}
                </View>
                <View className="body-text" style={{ fontSize: "25px" }}>{o.description}</View>
              </View>
            ))}
            <View className="btn-primary" onClick={() => setGoalOpen(false)}>合上目标</View>
          </View>
        </View>
      )}
      {whyOpen && lastResult && (
        <View className="drawer-mask" onClick={() => setWhyOpen(false)}>
          <View className="drawer" onClick={(e) => e.stopPropagation()}>
            <View className="section-title">五类归因 · 为什么会这样？</View>
            <View className="body-text" style={{ marginBottom: "14px" }}>{lastResult.text}</View>
            {Object.entries(lastResult.attribution).map(([k, item]) => (
              <View key={k} className="attribution-card">
                <Text style={{ fontWeight: 700 }}>
                  {k === "era" ? "时代" : k === "region" ? "地域" : k === "family" ? "家庭" : k === "accumulation" ? "积累" : "运气"}：
                </Text>
                <Text>
                  {item.note}（{item.value > 0 ? "+" : ""}
                  {item.value}）
                </Text>
              </View>
            ))}
            <View className="small-title" style={{ marginTop: "12px" }}>完整数值变化</View>
            <View className="muted">
              {Object.entries(lastResult.finalDelta)
                .map(([k, v]) => `${ATTR_LABELS[k as keyof typeof ATTR_LABELS] ?? k} ${v > 0 ? "+" : ""}${v}`)
                .join(" · ") || "无明显数值变化"}
            </View>
            <View className="btn-primary" onClick={() => setWhyOpen(false)}>继续选择</View>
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
      {plan && (
        <VideoTransitionOverlay
          key={`${plan.videoId}-${plan.resultSummary}`}
          plan={plan}
          muted={isMuted}
          dataSaver={rules?.videoQuality === "data_saver"}
          onFinished={handleTransitionDone}
        />
      )}
    </View>
  );
}
