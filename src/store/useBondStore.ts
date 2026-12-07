import { create } from 'zustand';
import {
  computeBondLevel,
  getUnlockedChaptersForLevel,
  getUnlockedScenesForLevel,
  getUnlockedTracksForLevel,
  STORY_CHAPTERS,
} from '../config/companionStory';
import { db, getCompanionProgress, saveCompanionProgress } from '../db';
import type { CompanionProgress, FocusSession } from '../types';

export interface BondLevelUpNotice {
  level: number;
  title: string;
  rewardLabel: string;
  unlockedChapterId?: string;
}

const DEFAULT_PROGRESS: CompanionProgress = {
  id: 'default',
  bondExp: 0,
  bondLevel: 1,
  completedPomodoros: 0,
  unlockedScenes: getUnlockedScenesForLevel(1),
  unlockedChapters: getUnlockedChaptersForLevel(1),
  unlockedTracks: getUnlockedTracksForLevel(1),
  readChapters: [],
  syncedFocusMinutes: 0,
  updatedAt: Date.now(),
};

interface BondStoreState {
  loaded: boolean;
  progress: CompanionProgress;
  levelUpQueue: BondLevelUpNotice[];

  load: (existingSessions?: FocusSession[]) => Promise<void>;
  grantExp: (
    deltaExp: number,
    options?: { isPomodoro?: boolean },
  ) => Promise<void>;
  syncFocusMinutes: (totalFocusSec: number) => Promise<void>;
  markChapterRead: (chapterId: string) => Promise<void>;
  dismissLevelUp: () => void;
}

function normalizeProgress(raw: CompanionProgress): CompanionProgress {
  const levelSpec = computeBondLevel(raw.bondExp);
  const level = Math.max(1, levelSpec.level);
  return {
    ...raw,
    bondLevel: level,
    unlockedScenes: getUnlockedScenesForLevel(level),
    unlockedChapters: getUnlockedChaptersForLevel(level),
    unlockedTracks: getUnlockedTracksForLevel(level),
    readChapters: raw.readChapters ?? [],
    syncedFocusMinutes: raw.syncedFocusMinutes ?? 0,
  };
}

/**
 * Serializes read-modify-write updates against IndexedDB so concurrent calls
 * or background tabs cannot overwrite newer `bondExp` / `readChapters`.
 */
async function updateCompanionInDb(
  mutator: (current: CompanionProgress) => CompanionProgress | null,
): Promise<CompanionProgress> {
  return db.transaction('rw', db.companion, async () => {
    const latest = normalizeProgress((await getCompanionProgress()) ?? DEFAULT_PROGRESS);
    const mutated = mutator(latest);
    if (!mutated) return latest;
    const normalized = normalizeProgress({ ...mutated, updatedAt: Date.now() });
    await saveCompanionProgress(normalized);
    return normalized;
  });
}

export const useBondStore = create<BondStoreState>((set, get) => ({
  loaded: false,
  progress: DEFAULT_PROGRESS,
  levelUpQueue: [],

  load: async (existingSessions = []) => {
    const stored = await getCompanionProgress();
    if (stored) {
      const normalized = normalizeProgress(stored);
      set({ progress: normalized, loaded: true });
      return;
    }

    // First run after Milestone 4: backfill fair EXP from prior sessions
    const totalSec = existingSessions.reduce((sum, s) => sum + s.durationSec, 0);
    const totalMins = Math.floor(totalSec / 60);
    const completedGoals = existingSessions.filter((s) => s.completedGoal).length;
    const initialExp = totalMins + completedGoals * 25;
    const levelSpec = computeBondLevel(initialExp);

    const seeded: CompanionProgress = normalizeProgress({
      ...DEFAULT_PROGRESS,
      bondExp: initialExp,
      bondLevel: levelSpec.level,
      completedPomodoros: completedGoals,
      syncedFocusMinutes: totalMins,
      updatedAt: Date.now(),
    });

    await saveCompanionProgress(seeded);
    set({ progress: seeded, loaded: true });
  },

  grantExp: async (deltaExp, options) => {
    if (deltaExp <= 0 && !options?.isPomodoro) return;
    let prevLevel = get().progress.bondLevel;
    const updated = await updateCompanionInDb((latest) => {
      prevLevel = latest.bondLevel;
      const nextExp = latest.bondExp + Math.max(0, Math.round(deltaExp));
      const nextSpec = computeBondLevel(nextExp);
      return {
        ...latest,
        bondExp: nextExp,
        bondLevel: nextSpec.level,
        completedPomodoros: latest.completedPomodoros + (options?.isPomodoro ? 1 : 0),
      };
    });

    const newNotices: BondLevelUpNotice[] = [];
    if (updated.bondLevel > prevLevel) {
      const nextSpec = computeBondLevel(updated.bondExp);
      const unlockedChapter = STORY_CHAPTERS.find((c) => c.unlockLevel === nextSpec.level);
      newNotices.push({
        level: nextSpec.level,
        title: nextSpec.title,
        rewardLabel: nextSpec.rewardLabel,
        unlockedChapterId: unlockedChapter?.id,
      });
    }

    set((s) => ({
      progress: updated,
      levelUpQueue:
        newNotices.length > 0 ? [...s.levelUpQueue, ...newNotices] : s.levelUpQueue,
    }));
  },

  syncFocusMinutes: async (totalFocusSec) => {
    if (!get().loaded) return;
    const totalMins = Math.floor(totalFocusSec / 60);
    let prevLevel = get().progress.bondLevel;
    let gained = false;

    const updated = await updateCompanionInDb((latest) => {
      prevLevel = latest.bondLevel;
      const synced = latest.syncedFocusMinutes ?? 0;
      const deltaMins = totalMins - synced;
      if (deltaMins <= 0) return null;
      gained = true;
      const nextExp = latest.bondExp + deltaMins;
      const nextSpec = computeBondLevel(nextExp);
      return {
        ...latest,
        bondExp: nextExp,
        bondLevel: nextSpec.level,
        syncedFocusMinutes: totalMins,
      };
    });

    if (!gained) {
      set({ progress: updated });
      return;
    }

    const newNotices: BondLevelUpNotice[] = [];
    if (updated.bondLevel > prevLevel) {
      const nextSpec = computeBondLevel(updated.bondExp);
      const unlockedChapter = STORY_CHAPTERS.find((c) => c.unlockLevel === nextSpec.level);
      newNotices.push({
        level: nextSpec.level,
        title: nextSpec.title,
        rewardLabel: nextSpec.rewardLabel,
        unlockedChapterId: unlockedChapter?.id,
      });
    }

    set((s) => ({
      progress: updated,
      levelUpQueue:
        newNotices.length > 0 ? [...s.levelUpQueue, ...newNotices] : s.levelUpQueue,
    }));
  },

  markChapterRead: async (chapterId) => {
    const updated = await updateCompanionInDb((latest) => {
      const existing = latest.readChapters ?? [];
      if (existing.includes(chapterId)) return null;
      return {
        ...latest,
        readChapters: [...existing, chapterId],
      };
    });
    set({ progress: updated });
  },

  dismissLevelUp: () =>
    set((s) => ({
      levelUpQueue: s.levelUpQueue.slice(1),
    })),
}));
