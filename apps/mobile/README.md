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

### Android release APK 与自动更新（本机已验证）

原生 Android 工程 `apps/mobile/android/` 已纳入 Git 管理（构建产物、`local.properties`、`keystore.properties` 与 `.keystore` 仍被忽略）。`cap sync android` 之后提交前请注意只暂存源码与配置变更。

签名密钥固定使用仓库外的 `C:\Users\Administrator\.android\lifegame-release.keystore`（alias `lifegame-release`）。本地构建在 `apps/mobile/android/keystore.properties` 中配置签名路径与密码（模板见 `apps/mobile/keystore.properties.example`），或通过环境变量 `ANDROID_KEYSTORE_FILE`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` 传入。

正式版本号统一维护在 `apps/game/src/version.ts`（`APP_VERSION_CODE` / `APP_VERSION_NAME`），Gradle 会自动读取。

```powershell
pnpm --filter @lifegame/game build:h5
cd apps/mobile
pnpm exec cap sync android
cd android
$env:JAVA_HOME = Join-Path $env:TEMP 'event_schedule_jdk21\jdk-21.0.13.1+2'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
.\gradlew.bat assembleRelease --no-daemon
```

签名 APK 位于 `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`。生成 `update.json`：

```bash
pnpm exec tsx tools/src/generate-update-manifest.ts \
  --apk apps/mobile/android/app/build/outputs/apk/release/app-release.apk \
  --versionCode 2 --versionName 1.0.1 --tag v1.0.1 \
  --notes "更新说明" --out update.json
```

推送 tag `v1.0.1`（须与 `version.ts` 中 `versionName` 一致）即可触发 `.github/workflows/release-android.yml` 自动测试、构建签名 APK、生成 `update.json` 并发布 GitHub Release。应用内通过 `LifeGameUpdater` 原生插件检查更新、下载（支持断点续传）、校验 SHA-256 / 包名 / 签名，并通过 FileProvider 调起系统安装器。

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
