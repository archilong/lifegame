import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { useBackOverlay } from "../hooks/useBackOverlay";
import {
  UPDATE_MANIFEST_URL,
  UPDATE_RELEASES_URL,
  checkForUpdate,
  describeUpdateError,
  formatApkSize,
  getLocalVersion,
  isAndroidNativePlatform,
  nativeCancelDownload,
  nativeCheckInstallPermission,
  nativeDownloadApk,
  nativeInstallApk,
  nativeRequestInstallPermission,
  type CheckUpdateResult,
  type UpdateManifest,
} from "../services/update-service";

type Phase =
  | "idle"
  | "checking"
  | "up-to-date"
  | "available"
  | "checking-permission"
  | "permission-needed"
  | "downloading"
  | "downloaded"
  | "installing"
  | "error";

function isMandatoryUpdate(manifest: UpdateManifest, currentVersionCode: number): boolean {
  return manifest.mandatory || manifest.minSupportedVersionCode > currentVersionCode;
}

export default function UpdateSettingsCard() {
  const isAndroid = isAndroidNativePlatform();
  const [versionText, setVersionText] = useState("...");
  const [currentCode, setCurrentCode] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [manifest, setManifest] = useState<UpdateManifest | null>(null);
  const [mandatory, setMandatory] = useState(false);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [downloadedMb, setDownloadedMb] = useState("");
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const modalRef = useRef(false);
  modalRef.current = modalOpen;
  const silentTried = useRef(false);

  const closeModal = useCallback(() => {
    if (phase === "downloading") {
      void nativeCancelDownload();
      setPhase("idle");
    }
    setModalOpen(false);
    setShowInstallGuide(false);
  }, [phase]);

  useBackOverlay(modalOpen, closeModal);

  useEffect(() => {
    void getLocalVersion().then((v) => {
      setVersionText(`${v.versionName}（${v.versionCode}）`);
      setCurrentCode(v.versionCode);
    });
  }, []);

  const handleAvailable = useCallback(
    (result: Extract<CheckUpdateResult, { status: "available" }>, silent: boolean) => {
      setManifest(result.manifest);
      setMandatory(result.isMandatory);
      if (result.isMandatory) {
        setModalOpen(true);
        setPhase("available");
        setMessage("");
        return;
      }
      if (silent) {
        // 启动静默检查发现新版本时给出轻量提示，不强制打断游戏
        void Taro.showToast({ title: `发现新版本 v${result.manifest.versionName}，可在底部“设置/关于”更新`, icon: "none", duration: 3500 });
        return;
      }
      setModalOpen(true);
      setPhase("available");
      setMessage("");
    },
    [],
  );

  const runCheck = useCallback(
    async (silent: boolean) => {
      if (!isAndroidNativePlatform()) {
        setModalOpen(true);
        setShowInstallGuide(false);
        setPhase("idle");
        return;
      }
      if (!silent) {
        setModalOpen(true);
        setPhase("checking");
        setMessage("");
        setManifest(null);
      }
      try {
        const local = await getLocalVersion();
        setCurrentCode(local.versionCode);
        setVersionText(`${local.versionName}（${local.versionCode}）`);
        const result = await checkForUpdate({ currentVersionCode: local.versionCode });
        if (result.status === "available") {
          handleAvailable(result, silent);
        } else if (!silent) {
          setPhase("up-to-date");
          setMessage("当前已是最新版本");
        }
      } catch (err) {
        if (!silent) {
          setPhase("error");
          setMessage(describeUpdateError(err) || "暂时无法检查更新");
        }
      }
    },
    [handleAvailable],
  );

  useEffect(() => {
    if (silentTried.current || !isAndroid) return;
    silentTried.current = true;
    const timer = setTimeout(() => {
      void runCheck(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [isAndroid, runCheck]);

  const startUpdate = async () => {
    if (!manifest) return;
    if (isMandatoryUpdate(manifest, currentCode)) setMandatory(true);
    setPhase("checking-permission");
    setMessage("正在检查安装权限...");
    try {
      const allowed = await nativeCheckInstallPermission();
      if (!allowed) {
        setPhase("permission-needed");
        setMessage("安装新版本需要开启“允许安装未知应用”权限。点击下方按钮前往系统设置开启后返回。");
        return;
      }
      await runDownload();
    } catch (err) {
      setPhase("error");
      setMessage(describeUpdateError(err));
    }
  };

  const requestPermission = async () => {
    setPhase("checking-permission");
    try {
      const allowed = await nativeRequestInstallPermission();
      if (allowed) {
        setPhase("available");
        setMessage("安装权限已开启，可继续更新。");
      } else {
        setPhase("permission-needed");
        setMessage("尚未开启安装未知应用权限。开启后请返回本页继续。");
      }
    } catch (err) {
      setPhase("permission-needed");
      setMessage(describeUpdateError(err));
    }
  };

  const runDownload = async () => {
    if (!manifest) return;
    setPhase("downloading");
    setProgress(0);
    setDownloadedMb(`0.00 / ${formatApkSize(manifest.apkSize)}`);
    setMessage("正在下载更新包...");
    try {
      const res = await nativeDownloadApk(manifest, (p) => {
        setProgress(Math.max(0, Math.min(100, p.percent)));
        const dl = (p.downloadedBytes / (1024 * 1024)).toFixed(2);
        const total = p.totalBytes > 0 ? formatApkSize(p.totalBytes) : formatApkSize(manifest.apkSize);
        setDownloadedMb(`${dl} MB / ${total}`);
      });
      if (res.cancelled) {
        setPhase("available");
        setMessage("已取消下载，可重新下载（支持断点续传）。");
        return;
      }
      setProgress(100);
      setPhase("downloaded");
      setMessage("下载与 SHA-256 校验完成，即将打开系统安装器，请在系统页面确认安装。");
      await openInstaller();
    } catch (err) {
      setPhase("error");
      setMessage(describeUpdateError(err));
    }
  };

  const openInstaller = async () => {
    setPhase("installing");
    try {
      await nativeInstallApk();
      setPhase("downloaded");
      setMessage("已调起系统安装器。请在系统弹窗中点击“更新/安装”，安装完成后会自动覆盖升级并保留本地存档。");
    } catch (err) {
      setPhase("error");
      setMessage(describeUpdateError(err));
    }
  };

  const copyLink = async (url: string, label: string) => {
    try {
      await Taro.setClipboardData({ data: url });
      void Taro.showToast({ title: `${label}链接已复制`, icon: "none" });
    } catch {
      void Taro.showToast({ title: "复制失败，请手动访问下载页", icon: "none" });
    }
  };

  return (
    <View className="paper-card update-card" data-testid="update-settings-card">
      <View className="update-card-row">
        <View>
          <View className="small-title">设置 / 关于</View>
          <View className="muted" data-testid="current-version-text">
            当前版本：{versionText}
          </View>
        </View>
        {isAndroid ? (
          <View
            className="btn-secondary update-check-btn"
            hoverClass="btn-secondary-active"
            data-testid="check-update-btn"
            onClick={() => void runCheck(false)}
          >
            检查更新
          </View>
        ) : null}
      </View>
      {isAndroid ? (
        <View className="muted update-hint">启动时会静默检查新版本；更新包经 SHA-256 与签名双重校验。</View>
      ) : (
        <View className="muted update-hint">
          {process.env.TARO_ENV === "weapp"
            ? "微信小程序版本由微信自动更新，无需手动安装。"
            : "网页版无需安装更新包，刷新页面即为最新版本。如需 Android 安装包，可前往 GitHub 下载。"}
        </View>
      )}

      {modalOpen ? (
        <View className="confirm-modal-mask update-modal-mask" data-testid="update-modal-mask">
          <View className="confirm-modal update-modal" data-testid="update-modal">
            <View className="small-title" data-testid="update-modal-title">
              {isAndroid ? "版本与更新" : "关于人生模拟器"}
            </View>
            <View className="muted update-modal-version">当前版本：{versionText}</View>

            {isAndroid && phase === "checking" ? <View className="body-text">正在检查最新版本...</View> : null}
            {isAndroid && phase === "up-to-date" ? (
              <View className="body-text" data-testid="update-up-to-date">{message || "已是最新版本"}</View>
            ) : null}
            {isAndroid && phase === "error" ? (
              <View className="update-error-text" data-testid="update-error-text">{message}</View>
            ) : null}

            {isAndroid && manifest && phase !== "up-to-date" ? (
              <View className="update-detail-box" data-testid="update-detail-box">
                <View className="body-text">
                  新版本：v{manifest.versionName}（{manifest.versionCode}）
                </View>
                <View className="muted">安装包大小：{formatApkSize(manifest.apkSize)}</View>
                {mandatory ? (
                  <View className="update-mandatory-tip">此版本包含必要更新，建议尽快完成升级。</View>
                ) : null}
                <View className="update-notes" data-testid="update-release-notes">
                  {manifest.releaseNotes || "修复已知问题并优化体验。"}
                </View>
              </View>
            ) : null}

            {isAndroid && (phase === "permission-needed" || phase === "checking-permission") ? (
              <View className="body-text">{message}</View>
            ) : null}
            {isAndroid && phase === "downloading" ? (
              <View className="update-progress-box" data-testid="update-progress-box">
                <View className="update-progress-track">
                  <View className="update-progress-fill" style={{ width: `${progress}%` }} />
                </View>
                <View className="muted">
                  {progress.toFixed(1)}% · {downloadedMb}
                </View>
                <View className="muted">切到后台或返回系统桌面后，可回到应用继续查看进度。</View>
              </View>
            ) : null}
            {isAndroid && (phase === "downloaded" || phase === "installing") ? (
              <View className="body-text">{message}</View>
            ) : null}
            {!isAndroid ? (
              <View className="body-text">
                当前平台不支持直接安装 Android APK。你可以前往 GitHub Releases 下载 Android 安装包，或直接在浏览器/小程序继续使用最新版本。
              </View>
            ) : null}

            <View className="drawer-close-row" style={{ flexWrap: "wrap" }}>
              {!isAndroid ? (
                <View
                  className="btn-secondary"
                  hoverClass="btn-secondary-active"
                  data-testid="open-release-page-btn"
                  onClick={() => void copyLink(UPDATE_RELEASES_URL, "下载页")}
                >
                  复制 Android 下载页
                </View>
              ) : null}
              {phase === "available" ? (
                <View
                  className="btn-primary"
                  hoverClass="btn-primary-active"
                  data-testid="start-update-btn"
                  onClick={() => void startUpdate()}
                >
                  立即更新
                </View>
              ) : null}
              {phase === "permission-needed" ? (
                <View
                  className="btn-primary"
                  hoverClass="btn-primary-active"
                  data-testid="open-install-permission-btn"
                  onClick={() => void requestPermission()}
                >
                  去开启安装权限
                </View>
              ) : null}
              {phase === "error" ? (
                <View
                  className="btn-primary"
                  hoverClass="btn-primary-active"
                  data-testid="retry-update-btn"
                  onClick={() => void runCheck(false)}
                >
                  重新检查
                </View>
              ) : null}
              {phase === "downloaded" ? (
                <View
                  className="btn-primary"
                  hoverClass="btn-primary-active"
                  data-testid="open-installer-again-btn"
                  onClick={() => void openInstaller()}
                >
                  再次打开安装器
                </View>
              ) : null}
              {phase !== "downloading" ? (
                <View
                  className="btn-secondary"
                  hoverClass="btn-secondary-active"
                  data-testid="close-update-modal-btn"
                  onClick={closeModal}
                >
                  {phase === "available" && !mandatory ? "稍后" : "关闭"}
                </View>
              ) : (
                <View
                  className="btn-secondary"
                  hoverClass="btn-secondary-active"
                  data-testid="cancel-download-btn"
                  onClick={() => {
                    void nativeCancelDownload();
                    setPhase("available");
                    setMessage("正在取消下载...");
                  }}
                >
                  取消下载
                </View>
              )}
            </View>
            {isAndroid ? (
              <View
                className="muted update-source-link"
                onClick={() => void copyLink(UPDATE_MANIFEST_URL, "更新源")}
              >
                更新源：GitHub Releases（点击复制清单地址）
              </View>
            ) : null}
            {showInstallGuide ? <View className="muted">请按页面提示前往系统设置开启权限。</View> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
