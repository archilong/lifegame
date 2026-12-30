import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileContentFromDir, formatReport } from "../src/compiler.js";
import { validateCompiledBundle } from "../src/validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const yamlDir = path.resolve(__dirname, "../yaml");
const { bundle, report } = compileContentFromDir(yamlDir);
const staticReport = validateCompiledBundle(bundle);
const combined = {
  errors: [...report.errors, ...staticReport.errors],
  warnings: [...report.warnings, ...staticReport.warnings],
  stats: { ...report.stats, ...staticReport.stats },
};
console.log(formatReport(combined));
if (combined.errors.length > 0) process.exitCode = 1;
