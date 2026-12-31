import { describe, expect, it, vi } from "vitest";
import {
  __setUpdaterNativeForTests,
  checkForUpdate,
  describeUpdateError,
  formatApkSize,
  isAllowedDownloadUrl,
  nativeDownloadApk,
  parseUpdateManifest,
} from "./update-service";

const validManifest = {
  versionCode: 2,
  versionName: "1.0.1",
  apkUrl: "https://github.com/archilong/lifegame/releases/latest/download/lifegame.apk",
  apkSize: 9520000,
  apkSha256: "a".repeat(64),
  releaseNotes: "1. 支持应用内检查与下载更新\n2. 校验安装包完整性",
  publishedAt: "2026-12-31T12:00:00+08:00",
  mandatory: false,
  minSupportedVersionCode: 1,
};

describe("update-service", () => {
  it("parses a valid manifest and normalizes sha256 case", () => {
    const m = parseUpdateManifest({ ...validManifest, apkSha256: "A".repeat(64) });
    expect(m.versionCode).toBe(2);
    expect(m.apkSha256).toBe("a".repeat(64));
    expect(m.mandatory).toBe(false);
  });

  it("rejects non-HTTPS or non-whitelist download hosts and invalid hashes", () => {
    expect(isAllowedDownloadUrl("https://github.com/archilong/lifegame/releases/download/v1/lifegame.apk")).toBe(true);
    expect(isAllowedDownloadUrl("https://objects.githubusercontent.com/x.apk")).toBe(true);
    expect(isAllowedDownloadUrl("http://github.com/archilong/lifegame/releases/download/v1/lifegame.apk")).toBe(false);
    expect(isAllowedDownloadUrl("https://evil.com/lifegame.apk")).toBe(false);
    expect(isAllowedDownloadUrl("https://github.com:8443/x.apk")).toBe(false);
    expect(() => parseUpdateManifest({ ...validManifest, apkUrl: "https://evil.com/a.apk" })).toThrow();
    expect(() => parseUpdateManifest({ ...validManifest, apkSha256: "short" })).toThrow();
    expect(() => parseUpdateManifest({ ...validManifest, minSupportedVersionCode: 5 })).toThrow("最低支持版本高于目标版本");
  });

  it("returns available when remote versionCode is higher and up-to-date otherwise", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(validManifest), { status: 200 }));
    const available = await checkForUpdate({ currentVersionCode: 1, fetchImpl });
    expect(available.status).toBe("available");
    if (available.status === "available") expect(available.isMandatory).toBe(false);

    const current = await checkForUpdate({ currentVersionCode: 2, fetchImpl });
    expect(current.status).toBe("up-to-date");

    const downgrade = await checkForUpdate({ currentVersionCode: 3, fetchImpl });
    expect(downgrade.status).toBe("up-to-date");
  });

  it("marks update mandatory when minSupportedVersionCode exceeds current version", async () => {
    const manifest = { ...validManifest, minSupportedVersionCode: 2 };
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(manifest), { status: 200 }));
    const res = await checkForUpdate({ currentVersionCode: 1, fetchImpl });
    expect(res).toEqual(expect.objectContaining({ status: "available", isMandatory: true }));
  });

  it("handles network failures and non-200 responses gracefully", async () => {
    const failing = vi.fn(async () => new Response("Not Found", { status: 404 }));
    await expect(checkForUpdate({ currentVersionCode: 1, fetchImpl: failing })).rejects.toThrow("HTTP 404");
    const offline = vi.fn(async () => { throw new Error("network down"); });
    await expect(checkForUpdate({ currentVersionCode: 1, fetchImpl: offline })).rejects.toThrow("network down");
  });

  it("formats sizes and maps native error codes to user-friendly hints", () => {
    expect(formatApkSize(9520000)).toBe("9.08 MB");
    expect(describeUpdateError({ code: "SHA256_MISMATCH", message: "bad" })).toContain("SHA-256");
    expect(describeUpdateError({ code: "SIGNATURE_MISMATCH" })).toContain("签名");
    expect(describeUpdateError({ code: "VERSION_NOT_INCREASED" })).toContain("版本号未高于");
  });

  it("passes manifest integrity parameters to native downloader and cleans up listener", async () => {
    const remove = vi.fn();
    const addListener = vi.fn(async () => ({ remove }));
    const downloadApk = vi.fn(async () => ({ cancelled: false, sha256: "a".repeat(64) }));
    __setUpdaterNativeForTests({
      getInfo: vi.fn(),
      openInstallPermissionSettings: vi.fn(),
      downloadApk,
      cancelDownload: vi.fn(),
      installApk: vi.fn(),
      addListener,
    } as never);
    try {
      const manifest = parseUpdateManifest(validManifest);
      const res = await nativeDownloadApk(manifest);
      expect(res.cancelled).toBe(false);
      expect(downloadApk).toHaveBeenCalledWith({
        url: manifest.apkUrl,
        expectedSha256: manifest.apkSha256,
        expectedSize: manifest.apkSize,
      });
      expect(remove).toHaveBeenCalled();
    } finally {
      __setUpdaterNativeForTests(null);
    }
  });
});
