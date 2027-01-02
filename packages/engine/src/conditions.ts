import type { AttributionCategory, Condition, LifeState } from "@lifegame/schema";
import { ATTR_KEYS, FAMILY_CLASS_LABELS, ATTR_LABELS } from "@lifegame/schema";
import { computeAge } from "./time.js";
import { tagLabel } from "./tags.js";

export function evaluateCondition(cond: Condition, state: LifeState): boolean {
  switch (cond.op) {
    case "all":
      return cond.args.every((c) => evaluateCondition(c, state));
    case "any":
      return cond.args.some((c) => evaluateCondition(c, state));
    case "not":
      return !evaluateCondition(cond.arg, state);
    case "attrGte":
      return (state.attrs[cond.attr] ?? 0) >= cond.value;
    case "attrLte":
      return (state.attrs[cond.attr] ?? 0) <= cond.value;
    case "ageGte":
      return state.age >= cond.value;
    case "ageLte":
      return state.age <= cond.value;
    case "yearGte":
      return Math.floor(state.currentMonthIndex / 12) >= cond.value;
    case "yearLte":
      return Math.floor(state.currentMonthIndex / 12) <= cond.value;
    case "hasTag":
      return state.tags.includes(cond.tag);
    case "notTag":
      return !state.tags.includes(cond.tag);
    case "hasAnyTag":
      return cond.tags.some((t) => state.tags.includes(t));
    case "flagSet":
      return state.flags.includes(cond.flag);
    case "flagNotSet":
      return !state.flags.includes(cond.flag);
    case "genderIs":
      return state.gender === cond.value;
    case "locationIn":
      return cond.values.includes(state.locationId);
    case "familyClassIn":
      return cond.values.includes(state.family.class);
    case "eraTagIn":
      return cond.values.some((tag) => state.eraTags.includes(tag));
    case "causeOfDeathIs":
      if (cond.value === "natural") {
        return (
          state.alive === false &&
          state.attrs.health > 0 &&
          Boolean(
            state.causeOfDeath?.includes("寿终") ||
            state.causeOfDeath?.includes("安详") ||
            state.causeOfDeath?.includes("走完"),
          )
        );
      }
      return state.alive === false && state.attrs.health <= 0;
    case "personAlive": {
      const p = (state.people ?? []).find((x) => x.id === cond.personId);
      const want = cond.alive ?? true;
      return want ? Boolean(p && p.alive) : !p || !p.alive;
    }
    case "personBondGte": {
      const p = (state.people ?? []).find((x) => x.id === cond.personId);
      return Boolean(p && p.bondScore >= cond.value);
    }
    case "personHasStatus": {
      const p = (state.people ?? []).find((x) => x.id === cond.personId);
      return Boolean(p && p.statusTag.includes(cond.status));
    }
    case "eraPackIs":
      return state.eraPackId === cond.value;
    case "hasRelic":
      return (state.relicIds ?? []).includes(cond.relicId);
    case "relicCountGte":
      return (state.relicIds ?? []).length >= cond.value;
    case "allAttrsGte":
      return ATTR_KEYS.every((k) => (state.attrs[k] ?? 0) >= cond.value);
    case "delayedTriggeredGte":
      return (state.delayedTriggeredCount ?? 0) >= cond.value;
    case "topAttributionIn": {
      const totals = state.attributionTotals;
      const ranked = (["era", "region", "family", "accumulation", "luck"] as AttributionCategory[])
        .map((cat) => ({ cat, val: Math.abs(totals[cat] ?? 0) }))
        .sort((a, b) => b.val - a.val);
      const topTwo = ranked.slice(0, 2).map((x) => x.cat);
      return cond.categories.some((c) => topTwo.includes(c));
    }
  }
}
export function evaluateAll(conditions: Condition[] | undefined, state: LifeState): boolean {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every((c) => evaluateCondition(c, state));
}
export function explainCondition(cond: Condition, state: LifeState): string {
  switch (cond.op) {
    case "attrGte":
      return `需要${ATTR_LABELS[cond.attr]} ≥ ${cond.value}（当前 ${state.attrs[cond.attr] ?? 0}）`;
    case "attrLte":
      return `需要${ATTR_LABELS[cond.attr]} ≤ ${cond.value}（当前 ${state.attrs[cond.attr] ?? 0}）`;
    case "ageGte":
      return `需要年满 ${cond.value} 岁`;
    case "ageLte":
      return `需要不超过 ${cond.value} 岁`;
    case "yearGte":
      return `需在 ${cond.value} 年或之后`;
    case "yearLte":
      return `需在 ${cond.value} 年或之前`;
    case "hasTag":
      return `需要：${tagLabel(cond.tag)}`;
    case "notTag":
      return `不能处于：${tagLabel(cond.tag)}`;
    case "hasAnyTag":
      return `需要以下身份之一：${cond.tags.map(tagLabel).join(" / ")}`;
    case "flagSet":
      return `需要曾有相关经历（${cond.flag}）`;
    case "flagNotSet":
      return `与既往经历冲突（${cond.flag}）`;
    case "genderIs":
      return `仅限${cond.value === "male" ? "男性" : "女性"}起点`;
    case "locationIn":
      return `仅限特定地域`;
    case "familyClassIn":
      return `仅限家庭背景：${cond.values.map((v) => FAMILY_CLASS_LABELS[v]).join("/")}`;
    case "eraTagIn":
      return `需要处于特定时代背景`;
    case "causeOfDeathIs":
      return cond.value === "natural" ? "寿终正寝时触发" : "健康耗尽离世时触发";
    case "personAlive":
      return cond.alive === false ? "相关亲友已离世时触发" : "需要相关亲友健在";
    case "personBondGte":
      return "需要更深厚的亲友羁绊";
    case "personHasStatus":
      return `需要亲友处于「${cond.status}」状态`;
    case "eraPackIs":
      return "仅限对应时代切片";
    case "hasRelic":
      return "需要拥有特定人生信物";
    case "relicCountGte":
      return `需要至少凝聚 ${cond.value} 枚人生信物`;
    case "allAttrsGte":
      return `需要六维底色全部 ≥ ${cond.value}`;
    case "delayedTriggeredGte":
      return `需要触发至少 ${cond.value} 次岁月回响`;
    case "topAttributionIn":
      return "需要指定归因进入人生前二主导权重";
    case "not":
      return "不满足排除条件";
    case "any":
      return cond.args.map((c) => explainCondition(c, state)).join(" 或 ");
    case "all":
      return cond.args
        .filter((c) => !evaluateCondition(c, state))
        .map((c) => explainCondition(c, state))
        .join("；");
  }
}
export function explainRequirementsFailure(
  requirements: Condition[],
  state: LifeState,
  fallback?: string,
): string | null {
  const failed = requirements.filter((c) => !evaluateCondition(c, state));
  if (failed.length === 0) return null;
  if (fallback) return fallback;
  const parts = failed.map((c) => explainCondition(c, state)).filter(Boolean);
  return parts.length > 0 ? parts.join("；") : "条件不满足";
}
export { computeAge };
