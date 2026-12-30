import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileContentFromDir, validateCompiledBundle, formatReport } from "@lifegame/content";
import type { ContentBundle } from "@lifegame/schema";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const yamlDir = path.resolve(__dirname, "../../packages/content/yaml");
export function loadAndValidateContent(): {
  bundle: ContentBundle;
  errors: string[];
  warnings: string[];
  stats: Record<string, number>;
} {
  const { bundle, report } = compileContentFromDir(yamlDir);
  const extra = validateCompiledBundle(bundle);
  return {
    bundle,
    errors: [...report.errors, ...extra.errors],
    warnings: [...report.warnings, ...extra.warnings],
    stats: report.stats,
  };
}
export { formatReport };
