import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, mkdirSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileContentFromDir } from "@lifegame/content";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("transition video asset compiler checks", () => {
  it("accepts real assets and rejects a missing MP4 file on disk", () => {
    const tmp = mkdtempSync(path.join(tmpdir(), "lifegame-public-"));
    const yamlDir = path.join(repoRoot, "packages/content/yaml");
    try {
      const real = compileContentFromDir(yamlDir, tmp);
      expect(real.report.errors.some((e) => e.includes("资源文件不存在"))).toBe(true);

      const sampleDir = path.join(tmp, "transitions");
      mkdirSync(sampleDir, { recursive: true });
      for (const f of [
        "tv_study_bright.mp4",
        "tv_study_bright_low.mp4",
        "tv_study_bright.jpg",
        "tv_study_bright.srt",
      ]) {
        copyFileSync(path.join(repoRoot, "apps/game/public/transitions", f), path.join(sampleDir, f));
      }
      const partial = compileContentFromDir(yamlDir, tmp);
      expect(partial.report.errors.some((e) => e.includes("tv_study_bright"))).toBe(false);
      expect(partial.report.errors.some((e) => e.includes("资源文件不存在"))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
