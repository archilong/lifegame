import { useEffect, useRef, useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import type { CareerLevel } from "@lifegame/schema";
import { content, startCareerLevel, advance } from "../../services/game-service";
import { loadCampaignProgress, saveSession } from "../../services/storage";
import type { CampaignProgress } from "../../services/storage";
import { platformStorage, getSessionHolder } from "../../services/platform-storage";
import PageHeader from "../../components/PageHeader";
import { useBackOverlay } from "../../hooks/useBackOverlay";
import { usePreserveScroll } from "../../hooks/usePreserveScroll";
import { useDidHide } from "@tarojs/taro";

export default function CareerPage() {
  const levels = content.careerLevels.slice().sort((a, b) => a.order - b.order);
  const firstId = levels[0]!.id;
  const [progress, setProgress] = useState<CampaignProgress>(() =>
    loadCampaignProgress(platformStorage, firstId),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [showAchievementsInline, setShowAchievementsInline] = useState(false);
  const startingRef = useRef(false);
  usePreserveScroll("pages/career/index");
  useDidShow(() => {
    setProgress(loadCampaignProgress(platformStorage, firstId));
  });
  const selected: CareerLevel | undefined = levels.find((l) => l.id === selectedId);
  useDidHide(() => setSelectedId(null));
  useBackOverlay(Boolean(selected), () => setSelectedId(null));
  useEffect(() => {}, [selectedId]);

  const levelStatus = (lv: CareerLevel) => {
    if (!progress.unlockedLevelIds.includes(lv.id)) return "locked";
    const ach = lv.achievements.filter((a) => progress.unlockedAchievementIds.includes(a.id)).length;
    if (ach === lv.achievements.length) return "all_achievements";
    if (progress.completedLevelIds.includes(lv.id)) return "completed";
    return "available";
  };
  const statusLabel: Record<string, string> = {
    locked: "未解锁",
    available: "可进入",
    completed: "已完成",
    all_achievements: "全成就",
  };

  const startLevel = (lv: CareerLevel) => {
    if (startingRef.current) return;
    startingRef.current = true;
    const { session } = startCareerLevel(platformStorage, lv.id);
    const out = advance(session);
    saveSession(platformStorage, session);
    getSessionHolder().__lifegameSession = session;
    Taro.setStorageSync("lifegame:last-fate-cards", JSON.stringify(out.fateCards));
    Taro.setStorageSync("lifegame:pending-intro-video", lv.introVideoId);
    Taro.redirectTo({ url: out.ended ? "/pages/lifecard/index" : "/pages/play/index" });
  };

  const totalAch = content.careerLevels.reduce((n, l) => n + l.achievements.length, 0);
  return (
    <View className="app-shell" data-testid="career-page">
      <PageHeader
        title="时代长卷"
        rightSlot={
          <View
            className="page-action-btn"
            data-testid="career-achievements-btn"
            onClick={() => setShowAchievementsInline(!showAchievementsInline)}
          >
            成就
          </View>
        }
      />
      <View className="masthead">
        <Text className="masthead-title">时代长卷</Text>
        <Text className="stamp">生涯模式</Text>
      </View>
      <View className="paper-card">
        <View className="small-title">试点章节 · 山河岁月三部曲</View>
        <View className="body-text" style={{ fontSize: "26px" }}>
          已完成 {progress.completedLevelIds.length}/{levels.length} 关 · 生涯成就{" "}
          {progress.unlockedAchievementIds.length}/{totalAch}
        </View>
        <View className="muted">固定起点与固定种子，任何结局都可解锁下一关。</View>
      </View>
      {showAchievementsInline && (
        <View className="paper-card" data-testid="career-achievements-panel">
          <View className="section-title">生涯成就总览（{progress.unlockedAchievementIds.length}/{totalAch}）</View>
          {levels.map((lv) => (
            <View key={lv.id} style={{ marginBottom: "14px" }}>
              <View className="small-title">{lv.yearLabel} · {lv.title}</View>
              {lv.achievements.map((a) => {
                const got = progress.unlockedAchievementIds.includes(a.id);
                return (
                  <View key={a.id} className="muted" style={{ color: got ? "#9e2b25" : undefined }}>
                    {got ? "【已达成】" : a.isHidden ? "【隐藏】" : "【未达成】"}{" "}
                    {a.isHidden && !got ? a.hint : `${a.title}：${a.description}`}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
      {levels.map((lv) => {
        const st = levelStatus(lv);
        return (
          <View
            key={lv.id}
            className="paper-card career-level-node"
            data-testid={`career-node-${lv.id}`}
            data-status={st}
            style={{ opacity: st === "locked" ? 0.58 : 1 }}
            hoverClass="chip-select-active"
            onClick={() => {
              if (st === "locked") {
                setNotice(`「${lv.yearLabel}」尚未解锁：先完成上一关的任意结局。`);
                setSelectedId(null);
              } else {
                setNotice("");
                const nextId = lv.id === selectedId ? null : lv.id;
                setSelectedId(nextId);
                if (nextId) setTimeout(() => {
                  if (typeof document !== "undefined") {
                    document.querySelector('[data-testid="level-detail"]')?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }, 60);
              }
            }}
          >
            <View style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <Text className="section-title" style={{ margin: 0 }}>
                {lv.yearLabel} · {lv.title}
              </Text>
              <Text className={`tag-pill ${st !== "locked" ? "tag-pill-red" : ""}`}>
                {statusLabel[st]}
              </Text>
            </View>
            <View className="muted" style={{ marginTop: "8px" }}>{lv.coreQuestion}</View>
            <View className="muted">
              成就 {lv.achievements.filter((a) => progress.unlockedAchievementIds.includes(a.id)).length}/3
            </View>
          </View>
        );
      })}
      {notice && (
        <View className="ticket-card" data-testid="career-lock-tip">
          <Text className="body-text" style={{ fontSize: "25px" }}>{notice}</Text>
        </View>
      )}
      {selected && (
        <View className="drawer-mask level-detail-mask" data-testid="level-detail-overlay" onClick={() => setSelectedId(null)}>
        <View className="drawer level-detail-sheet" data-testid="level-detail" onClick={(e) => e.stopPropagation()}>
          <View className="small-title">{selected.yearLabel} · 关卡详情</View>
          <View className="section-title">{selected.title}</View>
          <View className="body-text" style={{ fontSize: "26px" }}>{selected.introText}</View>
          <View className="ticket-card" style={{ marginTop: "14px" }}>
            <View className="small-title">固定起点（不可修改）</View>
            <View>出生：{selected.start.birthYear}-{String(selected.start.birthMonth).padStart(2, "0")}-{String(selected.start.birthDay).padStart(2, "0")}</View>
            <View>性别：{selected.start.gender === "female" ? "女" : "男"} · 地点：{selected.locationLabel}</View>
            <View>家庭阶层：{selected.start.familyClass} · 固定种子：{selected.start.seed}</View>
            <View className="muted">
              初始属性：健康 {selected.start.attrs?.health} · 学识 {selected.start.attrs?.knowledge} · 人脉{" "}
              {selected.start.attrs?.network} · 心气 {selected.start.attrs?.spirit} · 家底{" "}
              {selected.start.attrs?.wealth} · 亲情 {selected.start.attrs?.family}
            </View>
          </View>
          <View className="small-title">核心问题</View>
          <View className="body-text">{selected.coreQuestion}</View>
          <View className="small-title" style={{ marginTop: "14px" }}>三个目标</View>
          {selected.objectives.map((o, i) => (
            <View key={o.id} className="muted" style={{ fontSize: "26px", color: "#26221c" }}>
              {i + 1}. {o.title}：{o.description}
            </View>
          ))}
          <View className="small-title" style={{ marginTop: "14px" }}>三个成就</View>
          {selected.achievements.map((a) => {
            const got = progress.unlockedAchievementIds.includes(a.id);
            return (
              <View key={a.id} className="muted" style={{ color: got ? "#9e2b25" : undefined }}>
                {got ? "【已达成】" : a.isHidden ? "【隐藏】" : "【未达成】"}{" "}
                {a.isHidden && !got ? a.hint : `${a.title}：${a.description}`}
              </View>
            );
          })}
          <View className="small-title" style={{ marginTop: "14px" }}>历史注记与来源</View>
          {selected.historyNotes.map((n) => (
            <View key={n} className="muted">{n}</View>
          ))}
          <View className="muted">资料来源：{selected.sources.join("；")}</View>
          <View style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
            <View className="btn-secondary" onClick={() => setSelectedId(null)}>关闭详情</View>
            <View
              className="btn-primary"
              style={{ flex: 1 }}
              data-testid="start-level-btn"
              onClick={() => startLevel(selected)}
            >
              开始这段人生（播开场视频）
            </View>
          </View>
          </View>
        </View>
      )}
    </View>
  );
}
