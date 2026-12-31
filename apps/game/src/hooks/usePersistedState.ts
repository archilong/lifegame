import { useEffect, useState } from "react";
import { platformStorage } from "../services/platform-storage";

export function readPersisted<T>(key: string, fallback: T): T {
  try {
    const raw = platformStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as T) };
  } catch {
    return fallback;
  }
}

export function usePersistedState<T extends object>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(() => readPersisted(key, fallback));
  useEffect(() => {
    try {
      platformStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore quota errors
    }
  }, [key, value]);
  return [value, setValue] as const;
}
