import Taro from "@tarojs/taro";
import type { StorageAdapter } from "./storage";
export const platformStorage: StorageAdapter = {
  getItem(key: string): string | null {
    try {
      const v = Taro.getStorageSync(key);
      return typeof v === "string" && v.length > 0 ? v : null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      Taro.setStorageSync(key, value);
    } catch {
      // 存储满或隐私模式下忽略异常，保证游戏可继续
    }
  },
  removeItem(key: string): void {
    try {
      Taro.removeStorageSync(key);
    } catch {
      // ignore
    }
  },
};
export function getSessionHolder() {
  return globalThis as unknown as {
    __lifegameSession?: import("@lifegame/schema").LifeSession | null;
  };
}
