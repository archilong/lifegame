import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface GenerateManifestOptions {
  apkPath: string;
  versionCode: number;
  versionName: string;
  tag: string;
  repo?: string;
  releaseNotes: string;
  mandatory?: boolean;
  minSupportedVersionCode?: number;
  publishedAt?: string;
  outPath: string;
}

export function buildUpdateManifest(options: GenerateManifestOptions) {
  const stat = statSync(options.apkPath);
  const sha256 = createHash("sha256").update(readFileSync(options.apkPath)).digest("hex");
  const repo = options.repo ?? "archilong/lifegame";
  const versionCode = Number(options.versionCode);
  const minSupportedVersionCode = options.minSupportedVersionCode ?? 1;
  if (!Number.isInteger(versionCode) || versionCode <= 0) {
    throw new Error(`无效的 versionCode: ${options.versionCode}`);
  }
  if (minSupportedVersionCode > versionCode) {
    throw new Error("minSupportedVersionCode 不能大于 versionCode");
  }
  return {
    versionCode,
    versionName: options.versionName,
    apkUrl: `https://github.com/${repo}/releases/latest/download/lifegame.apk`,
    apkSize: stat.size,
    apkSha256: sha256,
    releaseNotes: options.releaseNotes.trim(),
    publishedAt: options.publishedAt ?? new Date().toISOString(),
    mandatory: options.mandatory ?? false,
    minSupportedVersionCode,
  };
}

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i] ?? "";
    const val = argv[i + 1] ?? "";
    if (!key.startsWith("--")) throw new Error(`未知参数: ${key}`);
    out[key.slice(2)] = val;
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? process.argv[1])) {
  const args = parseArgs(process.argv.slice(2));
  const manifest = buildUpdateManifest({
    apkPath: path.resolve(args.apk!),
    versionCode: Number(args.versionCode),
    versionName: args.versionName!,
    tag: args.tag ?? "",
    repo: args.repo,
    releaseNotes: args.notes ?? "",
    mandatory: args.mandatory === "true",
    minSupportedVersionCode: args.minVersionCode ? Number(args.minVersionCode) : 1,
    outPath: path.resolve(args.out!),
  });
  writeFileSync(args.out!, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
  console.log(`Wrote update.json: ${args.out} (apkSize=${manifest.apkSize}, sha256=${manifest.apkSha256})`);
}
