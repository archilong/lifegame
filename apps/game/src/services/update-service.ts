import { Capacitor, CapacitorHttp, registerPlugin } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { APP_VERSION_CODE, APP_VERSION_NAME } from "../version";

export const UPDATE_MANIFEST_URL =
  "https://github.com/archilong/lifegame/releases/latest/download/update.json";
export const UPDATE_RELEASES_URL =
  "https://github.com/archilong/lifegame/releases/latest";
export const DEFAULT_APK_URL =
  "https://github.com/archilong/lifegame/releases/latest/download/lifegame.apk";

export interface UpdateManifest {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  apkSize: number;
  apkSha256: string;
  releaseNotes: string;
  publishedAt: string;
  mandatory: boolean;
  minSupportedVersionCode: number;
}

export type CheckUpdateResult =
  | { status: "available"; manifest: UpdateManifest; isMandatory: boolean }
  | { status: "up-to-date"; manifest: UpdateManifest };

export interface NativeAppInfo {
  versionCode: number;
  versionName: string;
  packageName: string;
  signatureSha256: string;
  canRequestPackageInstalls: boolean;
  downloadedReady: boolean;
}

export interface DownloadProgress {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
}

interface LifeGameUpdaterNative {
  getInfo(): Promise<NativeAppInfo>;
  openInstallPermissionSettings(): Promise<{ allowed: boolean }>;
  downloadApk(options: {
    url: string;
    expectedSha256: string;
    expectedSize: number;
  }): Promise<{ cancelled: boolean; sha256?: string; size?: number }>;
  cancelDownload(): Promise<void>;
  installApk(): Promise<{ launched: boolean }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (progress: DownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
}

let nativePluginOverride: LifeGameUpdaterNative | null = null;

export function __setUpdaterNativeForTests(native: LifeGameUpdaterNative | null): void {
  nativePluginOverride = native;
}

function getNativePlugin(): LifeGameUpdaterNative {
  if (nativePluginOverride) return nativePluginOverride;
  return registerPlugin<LifeGameUpdaterNative>("LifeGameUpdater");
}

export function isAndroidNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
  } catch {
    return false;
  }
}

export function getDefaultLocalVersion(): { versionCode: number; versionName: string } {
  return { versionCode: APP_VERSION_CODE, versionName: APP_VERSION_NAME };
}

export async function getLocalVersion(): Promise<{ versionCode: number; versionName: string }> {
  if (!isAndroidNativePlatform()) return getDefaultLocalVersion();
  try {
    const info = await getNativePlugin().getInfo();
    return { versionCode: info.versionCode, versionName: info.versionName };
  } catch {
    return getDefaultLocalVersion();
  }
}

export function isAllowedDownloadUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    if (url.protocol !== "https:") return false;
    if (url.port && url.port !== "443") return false;
    const host = url.hostname.toLowerCase();
    return (
      host === "github.com" ||
      host.endsWith(".github.com") ||
      host.endsWith(".githubusercontent.com")
    );
  } catch {
    return false;
  }
}

export function parseUpdateManifest(raw: unknown): UpdateManifest {
  if (!raw || typeof raw !== "object") {
    throw new Error("更新清单格式不正确");
  }
  const m = raw as Record<string, unknown>;
  const versionCode = Number(m.versionCode);
  const minSupportedVersionCode = Number(m.minSupportedVersionCode);
  const apkSize = Number(m.apkSize);
  const versionName = typeof m.versionName === "string" ? m.versionName.trim() : "";
  const apkUrl = typeof m.apkUrl === "string" ? m.apkUrl.trim() : "";
  const apkSha256 = typeof m.apkSha256 === "string" ? m.apkSha256.trim().toLowerCase() : "";
  const releaseNotes = typeof m.releaseNotes === "string" ? m.releaseNotes : "";
  const publishedAt = typeof m.publishedAt === "string" ? m.publishedAt : "";
  const mandatory = m.mandatory === undefined ? false : m.mandatory === true;

  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    throw new Error("更新清单 versionCode 无效");
  }
  if (!versionName) {
    throw new Error("更新清单 versionName 不能为空");
  }
  if (!isAllowedDownloadUrl(apkUrl)) {
    throw new Error("更新包地址未通过 HTTPS/域名白名单校验");
  }
  if (!Number.isFinite(apkSize) || apkSize <= 0) {
    throw new Error("更新清单 apkSize 无效");
  }
  if (!/^[0-9a-f]{64}$/.test(apkSha256)) {
    throw new Error("更新清单 apkSha256 格式无效");
  }
  if (!Number.isInteger(minSupportedVersionCode) || minSupportedVersionCode <= 0) {
    throw new Error("更新清单 minSupportedVersionCode 无效");
  }
  if (minSupportedVersionCode > versionCode) {
    throw new Error("更新清单最低支持版本高于目标版本");
  }
  return {
    versionCode,
    versionName,
    apkUrl,
    apkSize,
    apkSha256,
    releaseNotes: releaseNotes.trim(),
    publishedAt,
    mandatory,
    minSupportedVersionCode,
  };
}

export function formatApkSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "未知大小";
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function describeUpdateError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  const message = err instanceof Error ? err.message : String(err ?? "");
  if (code === "SHA256_MISMATCH" || /SHA-256/i.test(message)) {
    return "安装包完整性校验失败（SHA-256 不一致），文件已删除，请重试。";
  }
  if (code === "SIGNATURE_MISMATCH" || /签名.*不一致/.test(message)) {
    return "安装包签名与当前应用不一致，已阻止安装。若需换装同签名版本请确认下载来源。";
  }
  if (code === "PACKAGE_MISMATCH") {
    return "安装包包名与当前应用不一致，已阻止安装。";
  }
  if (code === "VERSION_NOT_INCREASED") {
    return "安装包版本号未高于当前版本，无法覆盖安装。";
  }
  if (code === "INSTALL_PERMISSION_REQUIRED") {
    return "尚未开启“允许安装未知应用”权限，请先开启后再试。";
  }
  if (code === "URL_NOT_ALLOWED") {
    return "下载地址未通过安全白名单校验。";
  }
  if (/ENOSPC|空间不足/i.test(message)) {
    return "设备存储空间不足，请清理空间后重试。";
  }
  return message || "操作失败，请检查网络后重试";
}

export async function checkForUpdate(options?: {
  currentVersionCode?: number;
  manifestUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<CheckUpdateResult> {
  const currentVersionCode =
    options?.currentVersionCode ?? (await getLocalVersion()).versionCode;
  const manifestUrl = options?.manifestUrl ?? UPDATE_MANIFEST_URL;
  const timeoutMs = options?.timeoutMs ?? 12000;
  const fetchImpl = options?.fetchImpl ?? globalThis.fetch.bind(globalThis);
  if (isAndroidNativePlatform() && !options?.fetchImpl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await Promise.race([
        CapacitorHttp.get({
          url: manifestUrl,
          responseType: "text",
          connectTimeout: timeoutMs,
          readTimeout: timeoutMs,
          headers: { Accept: "application/json" },
        }),
        new Promise<never>((_, reject) => {
          controller.signal.addEventListener("abort", () =>
            reject(new Error("AbortError")),
          );
        }),
      ]);
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`暂时无法检查更新（HTTP ${response.status}）`);
      }
      const text = typeof response.data === "string" ? response.data : JSON.stringify(response.data);
      const manifest = parseUpdateManifest(JSON.parse(text));
      const isMandatory =
        manifest.mandatory || manifest.minSupportedVersionCode > currentVersionCode;
      if (manifest.versionCode > currentVersionCode) {
        return { status: "available", manifest, isMandatory };
      }
      return { status: "up-to-date", manifest };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("AbortError")) throw new Error("检查更新超时，请稍后重试");
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(manifestUrl, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`暂时无法检查更新（HTTP ${response.status}）`);
    }
    const json: unknown = await response.json();
    const manifest = parseUpdateManifest(json);
    const isMandatory =
      manifest.mandatory || manifest.minSupportedVersionCode > currentVersionCode;
    if (manifest.versionCode > currentVersionCode) {
      return { status: "available", manifest, isMandatory };
    }
    return { status: "up-to-date", manifest };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("检查更新超时，请稍后重试");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function nativeCheckInstallPermission(): Promise<boolean> {
  const info = await getNativePlugin().getInfo();
  return info.canRequestPackageInstalls;
}

export async function nativeRequestInstallPermission(): Promise<boolean> {
  const res = await getNativePlugin().openInstallPermissionSettings();
  return res.allowed;
}

export async function nativeDownloadApk(
  manifest: UpdateManifest,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<{ cancelled: boolean }> {
  const native = getNativePlugin();
  let handle: PluginListenerHandle | null = null;
  try {
    handle = await native.addListener("downloadProgress", (p) => {
      onProgress?.(p);
    });
    return await native.downloadApk({
      url: manifest.apkUrl,
      expectedSha256: manifest.apkSha256,
      expectedSize: manifest.apkSize,
    });
  } finally {
    if (handle) {
      try {
        await handle.remove();
      } catch {
        // ignore listener cleanup failures
      }
    }
  }
}

export async function nativeCancelDownload(): Promise<void> {
  await getNativePlugin().cancelDownload();
}

export async function nativeInstallApk(): Promise<void> {
  await getNativePlugin().installApk();
}
