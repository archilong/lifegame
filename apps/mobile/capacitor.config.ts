import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.lifegame.app",
  appName: "人生模拟器",
  webDir: "../game/dist",
  bundledWebRuntime: false,
  server: {
    androidScheme: "https",
  },
};

export default config;
