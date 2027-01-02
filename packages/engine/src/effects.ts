import type { AttrKey, Effects, LifeState } from "@lifegame/schema";
import { ATTR_KEYS } from "@lifegame/schema";
import { applyTagChanges } from "./tags.js";
import { applyPersonUpdates, type PersonBondDelta } from "./people.js";
export function clampAttr(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
export function applyDirectEffects(
  state: LifeState,
  effects: Effects,
  options: { protectPeopleNegative?: boolean } = {},
): {
  delta: Partial<Record<AttrKey, number>>;
  newTags: string[];
  newFlags: string[];
  peopleDelta: PersonBondDelta[];
} {
  const delta: Partial<Record<AttrKey, number>> = {};
  for (const key of ATTR_KEYS) {
    const raw = effects.add[key] ?? 0;
    if (raw !== 0) {
      const before = state.attrs[key] ?? 50;
      const after = clampAttr(before + raw);
      state.attrs[key] = after;
      delta[key] = after - before;
    }
  }
  const tagResult = applyTagChanges(state.tags, effects.setTags, effects.removeTags);
  state.tags = tagResult.tags;
  const flagSet = new Set(state.flags);
  for (const f of effects.clearFlags) flagSet.delete(f);
  const newFlags: string[] = [];
  for (const f of effects.setFlags) {
    if (!flagSet.has(f)) {
      flagSet.add(f);
      newFlags.push(f);
    }
  }
  state.flags = Array.from(flagSet).sort();
  const peopleDelta =
    effects.updatePeople && effects.updatePeople.length > 0
      ? applyPersonUpdates(state, effects.updatePeople, options.protectPeopleNegative)
      : [];
  return { delta, newTags: tagResult.added, newFlags, peopleDelta };
}
