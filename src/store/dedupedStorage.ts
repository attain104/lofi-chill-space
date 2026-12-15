import { createJSONStorage, type StateStorage } from 'zustand/middleware';

const lastWrittenByKey = new Map<string, string>();

function getRawLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Drop-in localStorage StateStorage wrapper for Zustand `persist`.
 * Preserves exact storage keys and serialized JSON format while skipping
 * redundant synchronous `localStorage.setItem` calls when a non-persisted
 * field (e.g. per-second timer tick or pendingFocusSec) mutates.
 */
const dedupedRawStorage: StateStorage = {
  getItem: (name: string): string | null => {
    const raw = getRawLocalStorage();
    if (!raw) return null;
    try {
      const value = raw.getItem(name);
      if (value === null) {
        lastWrittenByKey.delete(name);
      } else {
        lastWrittenByKey.set(name, value);
      }
      return value;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    const raw = getRawLocalStorage();
    if (!raw) return;
    try {
      // Skip synchronous disk/IPC write if serialized value is identical to what's already stored
      if (lastWrittenByKey.get(name) === value && raw.getItem(name) === value) {
        return;
      }
      raw.setItem(name, value);
      lastWrittenByKey.set(name, value);
    } catch {
      // Ignore quota / private browsing errors
    }
  },
  removeItem: (name: string): void => {
    lastWrittenByKey.delete(name);
    const raw = getRawLocalStorage();
    if (!raw) return;
    try {
      raw.removeItem(name);
    } catch {
      // Ignore storage errors
    }
  },
};

export function createDedupedStorage<S>() {
  return createJSONStorage<S>(() => dedupedRawStorage);
}

/** Test-only helper to clear the in-memory write cache. */
export function __resetDedupedStorageCache(): void {
  lastWrittenByKey.clear();
}
