import { useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { content } from "../../services/game-service";
import { loadCollection, loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import { navigateForward } from "../../services/navigation-service";
import { usePreserveScroll } from "../../hooks/usePreserveScroll";
import UpdateSettingsCard from "../../components/UpdateSettingsCard";
import type { LifeSession } from "@lifegame/schema";

export default function IndexPage() {
  const [saved, setSaved] = useState<LifeSession | null>(null);
  const [colCount, setColCount] = useState(0);
  const [endCount, setEndCount] = useState(0);
  useDidShow(() => {
    setSaved(loadSession(platformStorage));
    const col = loadCollection(platformStorage);
    setColCount(col.records.length);
    setEndCount(col.unlockedEndingIds.length);
  });
  usePreserveScroll("pages/index/index");
  const continueGame = () => {
    if (!saved) return;
    (globalThis as { __lifegameSession?: LifeSession }).__lifegameSession = saved;
    void Taro.redirectTo({ url: saved.lifeCard ? "/pages/lifecard/index" : "/pages/play/index" });
  };
  return (
    <View className="app-shell app-shell-home" data-testid="home-page">
      <View className="masthead">
        <Text className="masthead-title">人生模拟器</Text>
        <Text className="masthead-sub">岁月档案 · 第一卷</Text>
      </View>
      <View className="paper-card">
        <View style={{ display: "flex", justifyContent: "space-between", marginBottom: "18px" }}>
          <Text className="small-title">单机 · 离线 · 2 秒视频转场</Text>
          <Text className="stamp">档</Text>
        </View>
        <View className="body-text" style={{ marginBottom: "18px" }}>
          三种起点，三种问法：在固定年代关卡里闯关收集成就，或亲手写下你的出身。
        </View>
        <View className="muted">
          每次抉择后都会先播放一段约 2 秒的竖屏短影像与旁白，再展开下一组人生选项。
        </View>
      </View>
      {saved && (
        <View className="ticket-card">
          <View className="small-title">未完的档案 · 续玩</View>
          <View className="body-text">
            {saved.state.archiveName}，{saved.state.currentMonth}，{saved.state.age} 岁
          </View>
          <View className="muted">
            已完成 {saved.state.choiceCount} 次抉择 · 种子 {saved.seed}
          </View>
          <View className="btn-primary" hoverClass="btn-primary-active" onClick={continueGame}>
            继续这段人生
          </View>
        </View>
      )}
      <View className="btn-primary" hoverClass="btn-primary-active" data-testid="home-career-btn" onClick={() => navigateForward("/pages/career/index")}>
        生涯模式
      </View>
      <View className="btn-primary" hoverClass="btn-primary-active" data-testid="home-custom-btn" onClick={() => navigateForward("/pages/custom/index")}>
        自定义模式
      </View>
      <View className="btn-secondary" hoverClass="btn-secondary-active" data-testid="home-setup-btn" onClick={() => navigateForward("/pages/setup/index")}>
        快捷自由开局（经典随机起点）
      </View>
      <View className="grid-2" style={{ marginTop: "16px" }}>
        <View
          className="btn-secondary"
          hoverClass="btn-secondary-active"
          data-testid="home-collection-btn"
          onClick={() => {
            Taro.setStorageSync("lifegame:view-history", "0");
            navigateForward("/pages/collection/index");
          }}
        >
          人生图鉴（{endCount}）
        </View>
        <View
          className="btn-secondary"
          hoverClass="btn-secondary-active"
          data-testid="home-history-btn"
          onClick={() => {
            Taro.setStorageSync("lifegame:view-history", "1");
            navigateForward("/pages/collection/index");
          }}
        >
          历史回看（{colCount}）
        </View>
      </View>
      <View className="btn-secondary" hoverClass="btn-secondary-active" data-testid="home-achievements-btn" onClick={() => navigateForward("/pages/achievements/index")}>
        生涯成就总览
      </View>
      <View className="muted" style={{ marginTop: "28px", textAlign: "center" }}>
        本版含 {content.birthYears.length} 个出生年份 · {content.locations.length} 张地点卡 ·{" "}
        {content.worldEvents.length} 条时代事件
      </View>
      <UpdateSettingsCard />
    </View>
  );
}
