---
title: GitHub APK 自动更新构想
date: 2026-12-31
status: 已确认（对应规格 `docs/specs/github-apk-update-spec.md`）
version: v1
tags:
  - 功能构想
  - Android
  - 自动更新
  - GitHub Releases
---

# GitHub APK 自动更新构想

## 一句话定位

Android 独立 APP 内提供“检查更新”和“立即更新”入口：点击后从 GitHub 拉取最新版 APK，校验完整性，再调起 Android 系统安装器完成覆盖安装。

## 适用范围

- 仅适用于 Android 独立 APK（Capacitor 外壳）。
- H5 部署后刷新即为最新版，不需要 APK 更新。
- 微信小程序通过微信审核和发布流程更新，不走 APK 更新。
- iOS 不能安装 APK，后续如需更新应走 App Store 或 TestFlight。

## 关键平台限制

- Android 普通应用不能完全静默安装新版本。应用可以自动检查、下载、校验并调起系统安装器，但最后一步“是否安装”必须由用户确认。
- Android 8.0 及以上需要用户为应用开启“允许安装未知应用”权限；应用可以引导用户进入系统设置页。
- 覆盖安装必须同时满足：包名一致、签名一致、新版本 `versionCode` 大于当前版本、设备允许安装该来源的 APK。
- 如果调试包和正式包使用不同签名，更新会失败；正式更新必须使用长期固定的 release 签名密钥。

## 推荐方案：GitHub Releases

不直接从仓库分支读取 APK 文件，使用 GitHub Releases：

```text
GitHub Release（tag 例如 v1.0.1）
├── lifegame.apk
└── update.json
```

应用读取稳定地址：

```text
https://github.com/<owner>/<repo>/releases/latest/download/update.json
```

`update.json` 示例：

```json
{
  "versionCode": 2,
  "versionName": "1.0.1",
  "apkUrl": "https://github.com/<owner>/<repo>/releases/latest/download/lifegame.apk",
  "apkSize": 9520000,
  "apkSha256": "<64位十六进制哈希>",
  "releaseNotes": "修复若干问题并增加更新功能",
  "publishedAt": "2026-12-31T00:00:00+08:00",
  "mandatory": false,
  "minSupportedVersionCode": 1
}
```

选择 GitHub Releases 的原因：

- 不把二进制 APK 提交到 Git 历史。
- 每次发布有独立版本和资产，便于回滚。
- `releases/latest/download/...` 地址稳定，不需要把 GitHub Token 放进 APK。
- 后续可加 GitHub Actions 自动构建和发布。

## 仓库公开性

- 已提供的仓库地址：`https://github.com/archilong/lifegame.git`。
- 2026-12-31 用户确认已切换为公开仓库；匿名访问 GitHub API 返回 `private: false`、默认分支 `main`。
- 当前仓库仍为空：`size: 0`，没有远程分支，也没有 Releases；需要先把本地代码推到 `main` 并创建首个 Release。
- 公开仓库的 Release 资产可以匿名下载，适合作为 APP 的更新源。
- 不需要把 GitHub Token 放进 APK，也不需要单独的公开 release 仓库。
- 国内网络访问 GitHub 可能不稳定，后续可增加镜像地址或备用下载源，但 APK 仍必须做 SHA-256 校验。

当前确定的更新源地址：

```text
https://github.com/archilong/lifegame/releases/latest/download/update.json
https://github.com/archilong/lifegame/releases/latest/download/lifegame.apk
```

这两个地址只有在仓库发布首个 Release 后才会生效。

## APP 内更新流程

1. 启动时静默检查更新，或用户进入“设置/关于”手动点击“检查更新”。
2. 请求 `update.json`，比较远程 `versionCode` 与本地 `BuildConfig.VERSION_CODE`。
3. 如果有新版本，弹出更新说明：版本号、大小、更新内容、是否强制。
4. 用户点击“立即更新”。
5. 检查“安装未知应用”权限；未开启时引导到系统设置页，返回后重新检查。
6. 下载 APK 到应用专属缓存目录，显示进度、已下载大小、取消和重试。
7. 下载完成后计算 SHA-256，与 `update.json` 中的 `apkSha256` 比较；不一致则删除文件并报错。
8. 通过 FileProvider 生成 `content://` URI，使用 `Intent.ACTION_VIEW` 调起系统安装器。
9. 系统安装器显示“更新应用”，用户点击安装；安装完成后新版本启动。

下载建议：

- 首版使用 Android `DownloadManager` 或原生下载模块，下载到应用专属外部目录，不需要存储权限。
- 下载过程支持前后台切换；回到应用时继续查询进度。
- 网络失败可重试；中断后尽量使用 HTTP Range 续传。
- 不使用 `file://` URI，使用 FileProvider 适配 Android 7.0 及以上。
- 安装失败时给出明确原因：签名不一致、版本号未提升、文件损坏、权限不足或系统拦截。

## 版本与签名

- `versionCode` 必须是单调递增整数；`versionName` 使用可读版本号，例如 `1.0.1`。
- 当前 Android 工程中 `versionCode` 为 `1`、`versionName` 为 `1.0`，需要建立正式的版本发布规则。
- 发布签名密钥只放在本地安全位置和 GitHub Actions Secrets，不提交到仓库。
- 每次发布必须先更新 `versionCode`，再构建、签名、计算 SHA-256，最后生成 `update.json` 和 GitHub Release。
- 测试更新必须使用同一套签名：先安装旧版本，再安装新版本，确认可以覆盖安装且本地存档保留。

### 已确认的密钥方案

- 用户目前没有 release 签名密钥，由执行会话生成一套固定的 Android release 密钥。
- 建议生成 RSA 4096 位、PKCS12 格式密钥，别名 `lifegame-release`，有效期不少于 25 年。
- 密钥文件保存在仓库外，例如 `C:\Users\Administrator\.android\lifegame-release.keystore`；密码单独保存到同目录下的受限文件，不写入项目源码、不提交 Git、不上传公开仓库。
- 生成后记录证书 SHA-256 指纹，并备份密钥文件和密码；密钥丢失后，新 APK 无法覆盖安装旧版本，只能卸载重装并丢失本地数据。
- 本地 Gradle 从环境变量或未提交的本地配置读取签名信息；GitHub Actions 从 Secrets 读取。
- GitHub Actions 需要配置 `ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` 等 Secrets。
- 执行会话只上传 APK 和 `update.json` 到 GitHub Releases，绝不上传 keystore、密码或签名配置。

## 发布流程

推荐用 GitHub Actions 自动完成：

1. 推送版本标签，例如 `v1.0.1`。
2. 构建 H5 和 Android release APK。
3. 使用固定签名密钥签名。
4. 计算 APK 的 SHA-256 和大小。
5. 生成 `update.json`。
6. 创建 GitHub Release，上传 `lifegame.apk` 和 `update.json`。

## 界面与交互

- 首页或“设置/关于”页显示当前版本号和“检查更新”按钮。
- 应用启动时自动检查一次，发现新版本时显示轻量提示，不强制打断游戏。
- 更新弹窗显示：新版本号、安装包大小、更新说明、“稍后”和“立即更新”。
- 下载页显示进度条、百分比、取消和重试。
- 下载完成后明确提示“即将打开系统安装器”，避免用户以为已经安装完成。
- 可选的强制更新：当 `minSupportedVersionCode` 大于当前版本时，不允许继续使用旧版；首版默认不启用强制更新。
- 更新完成后保留本地存档、图鉴和自定义预设。

## 安全与异常处理

- 只从白名单 HTTPS 地址下载 APK，默认只允许配置的 GitHub 仓库和 GitHub 资产域名。
- 必须校验 SHA-256；校验失败不调起安装器。
- 不把 GitHub Token、签名密码或私钥写入 APK。
- 更新清单请求失败、超时或无网络时，不影响正常游戏，只提示“暂时无法检查更新”。
- 下载空间不足、用户取消、切后台、文件被清理、系统安装器被拒绝都要有明确提示和恢复路径。
- 安装前检查包名和签名一致性；签名不一致时提示需要卸载旧版，并提醒这会清除本地数据。

## 首版验收场景

1. 当前版本等于最新版本时，提示“已是最新版本”。
2. 当前版本低于最新版本时，能显示版本号、大小和更新说明。
3. 点击“立即更新”后能下载 APK，并显示真实进度。
4. 下载完成后 SHA-256 校验通过，能调起系统安装器。
5. 使用同一签名构建的旧版本可以覆盖安装新版本，本地存档保留。
6. 签名不一致、版本号未提升或哈希错误时，安装被阻止并给出明确提示。
7. 未开启“安装未知应用”权限时，能引导到系统设置并返回继续。
8. 无网络、下载中断、取消下载、空间不足时，不崩溃且可以重试。
9. H5 和微信小程序不显示 APK 自动安装入口，或只显示下载引导。

## 待确认

- 默认 `mandatory: false`（可选更新），同时支持 `minSupportedVersionCode` 强制更新字段。
- 首版直连 GitHub Releases，不引入第三方镜像；APK 仍强制 SHA-256 与签名一致性校验。
- 入口放在首页底部“设置 / 关于”卡片，启动时另做一次静默检查。
- 已配置 `origin=https://github.com/archilong/lifegame.git` 并推送 `main`；`gh` 已以 `archilong` 登录。

## 讨论记录

### 2026-12-31

- 用户提出手机 APP 增加更新功能，点击后从 GitHub 拉取最新 APK，下载后自动更新。
- 明确仅 Android 独立 APK 可以安装 APK；H5、微信小程序和 iOS 不走此流程。
- 明确 Android 普通应用不能完全静默安装，只能自动检查、下载、校验并调起系统安装器。
- 推荐使用 GitHub Releases 存放 `lifegame.apk` 和 `update.json`，不把 APK 提交进 Git 历史。
- 用户提供 GitHub 地址：`https://github.com/archilong/lifegame.git`。
- 用户确认仓库已切换为公开仓库；检查确认 `private: false`、默认分支 `main`。
- 当前仓库为空，尚未推送代码、没有远程分支和 Releases；更新功能需要先推送代码并创建首个 Release。
- 确定使用 `archilong/lifegame` 作为唯一公开更新源，不再需要单独的 release 仓库。
- 用户确认没有 release 签名密钥，由执行会话生成固定密钥；密钥和密码只保存在本机安全位置和 GitHub Actions Secrets，不上传到公开仓库。
- 检查确认本机 `keytool` 可用，`gh` 当前未登录 GitHub，本地 Git 尚未配置远程。
- 已转化为正式实现规格 `docs/specs/github-apk-update-spec.md`，进入开发执行。

