# Capacitor 独立应用外壳
《人生模拟器》H5 产物通过 Capacitor 封装为 Android 与 iOS 应用。
## 准备与同步
```bash
pnpm --filter @lifegame/game build:h5
pnpm --filter @lifegame/mobile exec cap add android   # 首次添加平台（生成原生工程，不入 Git）
pnpm --filter @lifegame/mobile exec cap add ios       # 首次添加 iOS（需 macOS）
pnpm --filter @lifegame/mobile exec cap sync
```
`capacitor.config.ts` 中 `webDir` 指向 `../game/dist`，AppId 为 `com.lifegame.app`。
## 当前环境说明
- 本机未完成 Android SDK / Xcode 原生工具链验证，Android APK 与 iOS 真机签名打包需在安装 JDK 21、Android SDK / macOS Xcode 的环境中执行 `cap open android` / `cap open ios` 后构建。
- iOS 配置保留，按构想要求首版先发布 H5 验证体验，再产出 Android 包。
