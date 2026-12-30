import { ContentBundle, LocationCard } from "@lifegame/schema";
import { formatReport, ValidationReport } from "./compiler.js";
export { formatReport };
export type { ValidationReport };

export function validateCompiledBundle(bundle: ContentBundle): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const loc of bundle.locations as LocationCard[]) {
    const sorted = [...loc.profiles].sort((a, b) => a.eraStart - b.eraStart);
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i]!.eraStart > sorted[i]!.eraEnd) {
        errors.push(`地点 ${loc.id} 档案年代区间倒置: ${sorted[i]!.eraStart}-${sorted[i]!.eraEnd}`);
      }
    }
  }
  return { errors, warnings, stats: {} };
}
