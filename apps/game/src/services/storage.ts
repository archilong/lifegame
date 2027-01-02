import {
  ChallengeProgressDataSchema,
  CollectionDataSchema,
  LifeSessionSchema,
  type ChallengeProgressData,
  type LifeMode,
} from "@lifegame/schema";
import type { CollectionData as Collection, LifeSession as Session } from "@lifegame/schema";
import type { TrialSettlement } from "@lifegame/engine";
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
  return { records: [], startCards: [], unlockedEndingIds: [], unlockedRelicIds: [] };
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
        lifeMode: session.lifeMode,
        careerLevelId: session.careerLevelId,
        customConfig: session.customConfig,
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
  const earnedRelics = session.state.relicIds ?? card.relicIds ?? [];
  col.unlockedRelicIds = Array.from(new Set([...(col.unlockedRelicIds ?? []), ...earnedRelics]));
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

export interface SavedPreset {
  id: string;
  name: string;
  updatedAt: string;
  config: unknown;
}

const PRESETS_KEY = "lifegame:custom-presets:v1";

export function loadPresets(storage: StorageAdapter): SavedPreset[] {
  try {
    const raw = storage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPreset[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePresets(storage: StorageAdapter, list: SavedPreset[]): void {
  storage.setItem(PRESETS_KEY, JSON.stringify(list));
}

export function savePreset(storage: StorageAdapter, name: string, config: unknown): SavedPreset[] {
  const list = loadPresets(storage);
  const seq = list.reduce((max, p) => {
    const n = Number(p.id.split("_")[1]);
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, Date.now());
  const item: SavedPreset = {
    id: `preset_${seq + 1}_local`,
    name: name.trim() || "未命名起点",
    updatedAt: new Date().toISOString(),
    config,
  };
  writePresets(storage, [item, ...list]);
  return loadPresets(storage);
}

export function renamePreset(storage: StorageAdapter, id: string, name: string): SavedPreset[] {
  writePresets(
    storage,
    loadPresets(storage).map((p) => (p.id === id ? { ...p, name: name.trim() || p.name } : p)),
  );
  return loadPresets(storage);
}

export function copyPreset(storage: StorageAdapter, id: string): SavedPreset[] {
  const list = loadPresets(storage);
  const src = list.find((p) => p.id === id);
  if (!src) return list;
  writePresets(storage, [
    {
      ...src,
      id: `preset_${Date.now()}_copy_${list.length}`,
      name: `${src.name}（副本）`,
      updatedAt: new Date().toISOString(),
      config: structuredClone(src.config),
    },
    ...list,
  ]);
  return loadPresets(storage);
}

export function deletePreset(storage: StorageAdapter, id: string): SavedPreset[] {
  writePresets(
    storage,
    loadPresets(storage).filter((p) => p.id !== id),
  );
  return loadPresets(storage);
}

export interface CampaignProgress {
  completedLevelIds: string[];
  unlockedLevelIds: string[];
  unlockedAchievementIds: string[];
  achievementUnlockedAt: Record<string, string>;
  bestEndingByLevel: Record<string, string>;
}

const CAMPAIGN_KEY = "lifegame:campaign-progress:v1";

export function initialCampaignProgress(firstLevelId: string): CampaignProgress {
  return {
    completedLevelIds: [],
    unlockedLevelIds: [firstLevelId],
    unlockedAchievementIds: [],
    achievementUnlockedAt: {},
    bestEndingByLevel: {},
  };
}

export function loadCampaignProgress(
  storage: StorageAdapter,
  firstLevelId: string,
): CampaignProgress {
  try {
    const raw = storage.getItem(CAMPAIGN_KEY);
    if (!raw) return initialCampaignProgress(firstLevelId);
    const p = JSON.parse(raw) as Partial<CampaignProgress>;
    return {
      completedLevelIds: p.completedLevelIds ?? [],
      unlockedLevelIds: Array.from(new Set([firstLevelId, ...(p.unlockedLevelIds ?? [])])),
      unlockedAchievementIds: p.unlockedAchievementIds ?? [],
      achievementUnlockedAt: p.achievementUnlockedAt ?? {},
      bestEndingByLevel: p.bestEndingByLevel ?? {},
    };
  } catch {
    return initialCampaignProgress(firstLevelId);
  }
}

export function saveCampaignProgress(storage: StorageAdapter, progress: CampaignProgress): void {
  storage.setItem(CAMPAIGN_KEY, JSON.stringify(progress));
}

export function normalizeLifeMode(value?: string): LifeMode {
  return value === "career" ? "career" : "custom";
}

const TRIAL_PROGRESS_KEY = "lifegame:v4:trial-progress:v1";

export function initialTrialProgress(defaultUnlockedIds: string[]): ChallengeProgressData {
  return {
    version: 1,
    unlockedTrialIds: Array.from(new Set(defaultUnlockedIds)),
    records: {},
  };
}

export function loadTrialProgress(
  storage: StorageAdapter,
  defaultUnlockedIds: string[],
): ChallengeProgressData {
  try {
    const raw = storage.getItem(TRIAL_PROGRESS_KEY);
    if (!raw) return initialTrialProgress(defaultUnlockedIds);
    const parsed = ChallengeProgressDataSchema.parse(JSON.parse(raw));
    parsed.unlockedTrialIds = Array.from(
      new Set([...defaultUnlockedIds, ...parsed.unlockedTrialIds]),
    );
    return parsed;
  } catch {
    return initialTrialProgress(defaultUnlockedIds);
  }
}

export function saveTrialProgress(storage: StorageAdapter, data: ChallengeProgressData): void {
  storage.setItem(TRIAL_PROGRESS_KEY, JSON.stringify(data));
}

export function recordTrialSettlement(
  storage: StorageAdapter,
  settlement: TrialSettlement,
  defaultUnlockedIds: string[],
  endingTitle?: string,
): ChallengeProgressData {
  const progress = loadTrialProgress(storage, defaultUnlockedIds);
  const prev = progress.records[settlement.trialId];
  const clearedNow = Boolean(prev?.cleared) || settlement.cleared;
  const mergedStars = Array.from(
    new Set([...(prev?.unlockedStarIds ?? []), ...settlement.unlockedStarIds]),
  );
  progress.records[settlement.trialId] = {
    trialId: settlement.trialId,
    cleared: clearedNow,
    bestStars: Math.max(prev?.bestStars ?? 0, settlement.starsEarned, mergedStars.length),
    unlockedStarIds: mergedStars,
    bestEndingTitle: endingTitle ?? prev?.bestEndingTitle,
    attempts: (prev?.attempts ?? 0) + 1,
    clearedAt:
      prev?.clearedAt ?? (settlement.cleared ? new Date().toISOString() : undefined),
  };
  if (clearedNow && settlement.nextTrialId) {
    if (!progress.unlockedTrialIds.includes(settlement.nextTrialId)) {
      progress.unlockedTrialIds.push(settlement.nextTrialId);
    }
  }
  saveTrialProgress(storage, progress);
  return progress;
}
