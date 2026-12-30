import React from "react";
import { View, Text } from "@tarojs/components";
import { goBackFromHeader } from "../services/navigation-service";

interface Props {
  title: string;
  showBack?: boolean;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  onBack?: () => void;
}

export default function PageHeader({ title, showBack = true, subtitle, rightSlot, onBack }: Props) {
  return (
    <View className="page-header" data-testid="page-header">
      <View className="page-header-inner">
        {showBack ? (
          <View
            className="page-back-btn"
            role="button"
            aria-label="返回"
            hoverClass="page-back-btn-active"
            data-testid="page-back-btn"
            onClick={(e) => {
              e.stopPropagation();
              if (onBack) onBack();
              else void goBackFromHeader();
            }}
          >
            <Text className="page-back-icon">‹</Text>
          </View>
        ) : (
          <View className="page-header-placeholder" aria-hidden="true" />
        )}
        <View className="page-header-titles">
          <Text className="page-header-title">{title}</Text>
          {subtitle ? <Text className="page-header-subtitle">{subtitle}</Text> : null}
        </View>
        <View className="page-header-right">{rightSlot}</View>
      </View>
    </View>
  );
}
