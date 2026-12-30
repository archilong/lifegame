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

### Android debug APK（本机已验证）

Capacitor 7 编译要求 JDK 21。本机默认 `JAVA_HOME` 是 JDK 17，需切换到 JDK 21；本机已验证可用的便携 JDK 位于 `%TEMP%\event_schedule_jdk21\jdk-21.0.13.1+2`。

本机 `ANDROID_HOME` 已安装 `android-36`（未安装 Capacitor 7 默认的 `android-35`）。首次 `cap add android` 后，把本地原生工程 `android/variables.gradle` 中的 `compileSdkVersion` / `targetSdkVersion` 改为 `36`（`android/` 已被 Git 忽略，不入库），再执行：

```powershell
# 在仓库根目录先构建 H5 产物
pnpm --filter @lifegame/game build:h5
cd apps/mobile
pnpm exec cap sync android
$jdk = Join-Path $env:TEMP 'event_schedule_jdk21\jdk-21.0.13.1+2'
$env:JAVA_HOME = $jdk
$env:Path = "$jdk\bin;$env:Path"
cd android
.\gradlew.bat assembleDebug --no-daemon
```

产物位置：`apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`。

### iOS

iOS 配置保留，首次生成需在 macOS 上运行 `pnpm --filter @lifegame/mobile exec cap add ios`，再执行 `cap open ios` 用 Xcode 签名打包。
