import { CollectionDataSchema, LifeSessionSchema } from "@lifegame/schema";
import type { CollectionData as Collection, LifeSession as Session } from "@lifegame/schema";
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export function createMemoryStorage(): StorageAdapter {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}
export const SAVE_KEY = "lifegame:save:v1";
export const COLLECTION_KEY = "lifegame:collection:v1";
export function loadSession(storage: StorageAdapter): Session | null {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return null;
    return LifeSessionSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}
export function saveSession(storage: StorageAdapter, session: Session): void {
  storage.setItem(SAVE_KEY, JSON.stringify(session));
}
export function clearSession(storage: StorageAdapter): void {
  storage.removeItem(SAVE_KEY);
}
export function emptyCollection(): Collection {
  return { records: [], startCards: [], unlockedEndingIds: [] };
}
export function loadCollection(storage: StorageAdapter): Collection {
  try {
    const raw = storage.getItem(COLLECTION_KEY);
    if (!raw) return emptyCollection();
    return CollectionDataSchema.parse(JSON.parse(raw));
  } catch {
    return emptyCollection();
  }
}
export function recordFinishedLife(storage: StorageAdapter, session: Session): Collection {
  const col = loadCollection(storage);
  if (!session.lifeCard) return col;
  const card = session.lifeCard;
  const birthYear = session.initialInput.birthYear;
  const locationId = session.initialInput.locationId;
  col.records.unshift({
    id: `${session.seed}-${col.records.length}-${card.birthDate}`,
    createdAt: new Date().toISOString(),
    record: {
      contentVersion: session.contentVersion,
      seed: session.seed,
      rngState: session.rngState,
      initialInput: session.initialInput,
      currentMonth: session.state.currentMonth,
      choices: session.choices,
      lifeCard: card,
    },
    card,
  });
  if (!col.unlockedEndingIds.includes(card.endingId)) col.unlockedEndingIds.push(card.endingId);
  const scIndex = col.startCards.findIndex(
    (s) => s.birthYear === birthYear && s.locationId === locationId,
  );
  const existing =
    scIndex >= 0
      ? col.startCards[scIndex]!
      : { birthYear, locationId, played: 0, unlockedEndingIds: [] };
  const unlocked = Array.from(new Set([...existing.unlockedEndingIds, card.endingId]));
  const nextSc = {
    birthYear,
    locationId,
    played: existing.played + 1,
    unlockedEndingIds: unlocked,
    latestEndingId: card.endingId,
    latestTitle: card.title,
  };
  if (scIndex >= 0) col.startCards[scIndex] = nextSc;
  else col.startCards.push(nextSc);
  storage.setItem(COLLECTION_KEY, JSON.stringify(col));
  return col;
}
