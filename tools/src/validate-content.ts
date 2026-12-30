import { loadAndValidateContent, formatReport } from "./content-loader.js";
import { deepValidateContent } from "./validator.js";
const base = loadAndValidateContent();
const deep = deepValidateContent(base.bundle);
const errors = [...base.errors, ...deep.errors];
const warnings = [...base.warnings, ...deep.warnings];
console.log(
  formatReport({
    errors,
    warnings,
    stats: {
      ...base.stats,
      deepErrors: deep.errors.length,
      unreachableSituationsStatic: deep.unreachableSituations.length,
      unreachableEndingsStatic: deep.unreachableEndings.length,
    },
  }),
);
for (const u of deep.unreachableSituations) console.log(`[UNREACHABLE SITUATION] ${u}`);
for (const u of deep.unreachableEndings) console.log(`[UNREACHABLE ENDING] ${u}`);
if (
  errors.length > 0 ||
  deep.unreachableSituations.length > 0 ||
  deep.unreachableEndings.length > 0
) {
  process.exitCode = 1;
}
