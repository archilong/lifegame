import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAndValidateContent } from "./content-loader.js";
import { runBatchSimulation } from "./simulator.js";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { bundle, errors } = loadAndValidateContent();
if (errors.length > 0) {
  console.error("内容存在错误，无法模拟：", errors);
  process.exit(1);
}
const summary = runBatchSimulation(bundle, { runsPerCombo: 20, checkReplay: true });
const outDir = path.resolve(__dirname, "../reports");
mkdirSync(outDir, { recursive: true });
writeFileSync(
  path.join(outDir, "simulation-report.json"),
  JSON.stringify(summary, null, 2),
  "utf-8",
);
console.log("=== 批量模拟报告 ===");
console.log(`总样本数：${summary.total}`);
console.log(
  `寿命：均值 ${summary.avgLifespan}，范围 ${summary.minLifespan}–${summary.maxLifespan} 岁`,
);
console.log(
  `有效选择次数：均值 ${summary.avgChoices}，范围 ${summary.minChoices}–${summary.maxChoices}，25–35 次占比 ${(summary.in25to35Share * 100).toFixed(1)}%`,
);
console.log(`命运卡张数分布：${JSON.stringify(summary.fateCardCounts)}`);
console.log(
  `处境覆盖率：${summary.coveredSituations}/${summary.totalSituations}（${(summary.situationCoverage * 100).toFixed(1)}%）`,
);
console.log(`结局分布：${JSON.stringify(summary.endings, null, 2)}`);
console.log(`回放一致性抽样验证：${summary.replayVerified} 局通过`);
if (summary.unreachableBySimSituations.length > 0)
  console.log(`模拟未覆盖处境：${summary.unreachableBySimSituations.join(", ")}`);
if (summary.unreachableBySimEndings.length > 0)
  console.log(`模拟未触达结局：${summary.unreachableBySimEndings.join(", ")}`);
