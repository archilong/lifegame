import React from "react";
import { View } from "@tarojs/components";

export default function BottomActionBar({ children }: { children: React.ReactNode }) {
  return (
    <View className="bottom-action-bar" data-testid="bottom-action-bar">
      <View className="bottom-action-bar-inner">{children}</View>
    </View>
  );
}
