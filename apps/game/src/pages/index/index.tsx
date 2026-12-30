import { useEffect, useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { content } from "../../services/game-service";
import { loadCollection, loadSession } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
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
  useEffect(() => {}, []);
  const continueGame = () => {
    if (!saved) return;
    (globalThis as { __lifegameSession?: LifeSession }).__lifegameSession = saved;
    Taro.redirectTo({ url: saved.lifeCard ? "/pages/lifecard/index" : "/pages/play/index" });
  };
  return (
    <View className="app-shell">
      <View className="masthead">
        <Text className="masthead-title">人生模拟器</Text>
        <Text className="masthead-sub">岁月档案 · 第一卷</Text>
      </View>
      <View className="paper-card">
        <View style={{ display: "flex", justifyContent: "space-between", marginBottom: "18px" }}>
          <Text className="small-title">单机 · 离线 · 可回放</Text>
          <Text className="stamp">档</Text>
        </View>
        <View className="body-text" style={{ marginBottom: "18px" }}>
          同一段人生，出生在 1900 年的兰州与 2008 年的上海，会走向截然不同的路口。
        </View>
        <View className="muted">
          选一个出生年代与一座城市，让家庭与时代为你铺开场。0 到 6 岁由命运推进，6
          岁起每一张人生抉择卡都握在你手里。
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
          <View className="btn-primary" onClick={continueGame}>
            继续这段人生
          </View>
        </View>
      )}
      <View className="btn-primary" onClick={() => Taro.navigateTo({ url: "/pages/setup/index" })}>
        开启新的人生
      </View>
      <View className="grid-2" style={{ marginTop: "16px" }}>
        <View
          className="btn-secondary"
          onClick={() => Taro.navigateTo({ url: "/pages/collection/index" })}
        >
          人生图鉴（{endCount}）
        </View>
        <View
          className="btn-secondary"
          onClick={() => {
            Taro.setStorageSync("lifegame:view-history", "1");
            Taro.navigateTo({ url: "/pages/collection/index" });
          }}
        >
          历史回看（{colCount}）
        </View>
      </View>
      <View className="muted" style={{ marginTop: "28px", textAlign: "center" }}>
        本版含 {content.birthYears.length} 个出生年份 · {content.locations.length} 张地点卡 ·{" "}
        {content.worldEvents.length} 条时代事件
      </View>
    </View>
  );
}
