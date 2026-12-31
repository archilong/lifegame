# GitHub APK 自动更新实现规格

- 状态：已确认并实施（2026-12-31）
- 对应构想：`docs/ideas/2026-12-31-github-apk-auto-update.md`
- 适用平台：Android Capacitor 独立安装包（包名 `com.lifegame.app`）

## 1. 更新源与发布产物

- 仓库：`https://github.com/archilong/lifegame`（公开仓库，不含 Token）。
- 稳定更新清单：`https://github.com/archilong/lifegame/releases/latest/download/update.json`
- 安装包：`https://github.com/archilong/lifegame/releases/latest/download/lifegame.apk`
- `update.json` 字段：`versionCode`、`versionName`、`apkUrl`、`apkSize`、`apkSha256`、`releaseNotes`、`publishedAt`、`mandatory`、`minSupportedVersionCode`。

## 2. 版本号与签名规则

- 单一版本号来源：`apps/game/src/version.ts`（`APP_VERSION_CODE` / `APP_VERSION_NAME`）。
- `apps/mobile/android/app/build.gradle` 直接读取 `version.ts`，前端本地版本兜底也读取同一文件；Android 原生端运行时以 `PackageManager` 返回的真实 `versionCode` 为准。
- 每次发布递增 `versionCode` 并同步提升 `versionName`，Git Tag 必须为 `v<versionName>`。
- 签名：固定 RSA 4096 / PKCS12 / alias `lifegame-release`（有效期 30 年）。
- 证书 SHA-256 指纹（公钥证书指纹，可公开）：
  `71:D3:70:F7:F5:99:E5:11:12:BC:48:57:42:D0:A5:2E:68:2E:77:A4:25:FF:26:FF:3C:5C:F4:87:42:E6:1C:00`
- 密钥文件位于仓库外 `C:\Users\Administrator\.android\lifegame-release.keystore`；密码经 Windows DPAPI 加密保存在同目录 `lifegame-release.credential.xml`（NTFS ACL 仅当前用户可读），`keystore.properties` 与密钥均被 `.gitignore` 忽略。
- GitHub Actions Secrets 已配置：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。

## 3. 原生与前端实现

- 原生插件 `LifeGameUpdaterPlugin`（`apps/mobile/android/app/src/main/java/com/lifegame/app/updater/`），在 `MainActivity.onCreate` 中通过 `registerPlugin` 注册。
- 权限：`INTERNET`、`REQUEST_INSTALL_PACKAGES`；Android 8.0+ 通过 `Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES` 跳转系统设置页并由 `ActivityResult` 回调检查授权结果。
- 下载：
  - 后台单线程池执行，使用 `HttpURLConnection`，支持手动跟随 HTTPS 重定向（最多 10 次，每次重定向均校验域名白名单）与 HTTP Range 断点续传（`.part` 临时文件）。
  - 下载目录为应用专属外部缓存 `externalCacheDir/updates/`（不可用时回退内部缓存），无需存储权限。
  - 通过 `downloadProgress` 事件上报 `downloadedBytes` / `totalBytes` / `percent`；支持取消下载。
- 安装前校验：
  1. SHA-256 必须与 `update.json` 的 `apkSha256` 完全一致，失败立即删除文件；
  2. 文件大小必须与 `apkSize` 一致；
  3. `PackageManager.getPackageArchiveInfo` 校验包名等于 `com.lifegame.app`；
  4. 校验 APK 签名证书 SHA-256 与当前安装应用一致；
  5. 校验 `versionCode` 不低于当前版本；
  6. 通过 `FileProvider`（authority `${applicationId}.fileprovider`）生成 `content://` URI，使用 `Intent.ACTION_VIEW` 调起系统安装器。
- URL 白名单：仅允许 `https://`、443 端口的 `github.com`、`*.github.com`、`*.githubusercontent.com`。
- 前端清单拉取：Android 原生端使用 `CapacitorHttp.get`（原生网络栈，避免 WebView CORS 限制）并带超时控制；支持 `mandatory` 或 `minSupportedVersionCode > currentVersionCode` 的强制更新提示。

## 4. 界面与平台隔离

- 首页底部新增“设置 / 关于”卡片：显示当前版本号与版本代码（`1.0.1（2）`），Android 端显示“检查更新”按钮。
- 启动 1.5 秒后静默检查一次更新：有新版本时弹 Toast 轻量提示，不打断游戏；强制更新时直接弹出更新弹窗。
- 手动点击“检查更新”：显示检查中 / 已是最新版本 / 新版本弹窗（版本号、大小、更新说明、“稍后”/“立即更新”）/ 错误提示与“重新检查”。
- 更新弹窗接入 `useBackOverlay`，系统返回键优先关闭弹窗或取消下载。
- H5 / 微信小程序不显示 APK 下载/安装按钮，只显示版本说明与“复制 Android 下载页”引导。

## 5. 发布方式

1. 手动发布：修改 `apps/game/src/version.ts` → 构建签名 release APK → `pnpm exec tsx tools/src/generate-update-manifest.ts ...` → `gh release create vX.Y.Z lifegame.apk update.json`。
2. GitHub Actions 自动发布（`.github/workflows/release-android.yml`）：推送 `v*.*.*` tag 或 `workflow_dispatch` 输入 tag 触发。工作流会校验 tag 与 `version.ts` 一致、运行 `typecheck` / `test` / `validate:content`、用 JDK 21 与 Secrets 签名构建、生成 `update.json` 并创建/更新 GitHub Release，只上传 `lifegame.apk` 与 `update.json`。
