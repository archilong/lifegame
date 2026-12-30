import { useState } from "react";
import { View, Text } from "@tarojs/components";
import { useDidShow } from "@tarojs/taro";
import { content } from "../../services/game-service";
import { loadCampaignProgress } from "../../services/storage";
import type { CampaignProgress } from "../../services/storage";
import { platformStorage } from "../../services/platform-storage";
import PageHeader from "../../components/PageHeader";
import { usePreserveScroll } from "../../hooks/usePreserveScroll";

export default function AchievementsPage() {
  const firstId = content.careerLevels[0]!.id;
  const [progress, setProgress] = useState<CampaignProgress>(() =>
    loadCampaignProgress(platformStorage, firstId),
  );
  useDidShow(() => setProgress(loadCampaignProgress(platformStorage, firstId)));
  usePreserveScroll("pages/achievements/index");

  const levels = content.careerLevels.slice().sort((a, b) => a.order - b.order);
  const total = levels.reduce((sum, lv) => sum + lv.achievements.length, 0);

  return (
    <View className="app-shell" data-testid="achievements-page">
      <PageHeader title="生涯成就" subtitle={`已解锁 ${progress.unlockedAchievementIds.length}/${total}`} />
      <View className="masthead">
        <Text className="masthead-title">生涯成就</Text>
        <Text className="stamp">
          {progress.unlockedAchievementIds.length}/{total}
        </Text>
      </View>
      <View className="muted" style={{ marginBottom: "16px" }}>
        生涯成就仅在生涯关卡中解锁，自定义人生不会计入。
      </View>
      {levels.map((lv) => (
        <View key={lv.id} className="paper-card" data-testid={`achievement-level-${lv.id}`}>
          <View className="section-title" style={{ marginTop: 0 }}>
            {lv.yearLabel} · {lv.title}
          </View>
          <View className="muted">{lv.locationLabel} · {lv.coreQuestion}</View>
          <View style={{ marginTop: "12px" }}>
            {lv.achievements.map((a) => {
              const got = progress.unlockedAchievementIds.includes(a.id);
              const at = progress.achievementUnlockedAt[a.id];
              return (
                <View key={a.id} className="ticket-card" style={{ borderColor: got ? "#9e2b25" : "#b4a58c", padding: "18px 20px" }}>
                  <View style={{ fontWeight: 700, fontSize: "27px" }}>
                    {got ? "【已达成】" : a.isHidden ? "【隐藏】" : "【未达成】"}
                    {a.isHidden && !got ? "未解之章" : a.title}
                  </View>
                  <View className="muted" style={{ marginTop: "6px" }}>
                    {a.isHidden && !got ? a.hint : a.description}
                  </View>
                  {got && at ? <View className="muted" style={{ marginTop: "4px", fontSize: "20px" }}>解锁于 {at.slice(0, 10)}</View> : null}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}
