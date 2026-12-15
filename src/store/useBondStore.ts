import { create } from 'zustand';
import {
  BOND_LEVELS,
  computeBondLevel,
  getUnlockedChaptersForLevel,
  getUnlockedScenesForLevel,
  getUnlockedTracksForLevel,
  LEVEL_UNLOCKED_CHAPTERS,
} from '../config/bondLevels';
import {
  describeMilestoneRewards,
  evaluateMilestones,
  getUnlockedRewards,
  MILESTONE_TRACK,
} from '../config/milestones';
import { db, getCompanionProgress, saveCompanionProgress } from '../db';
import type { CompanionProgress, FocusSession, StoryUnlockNoticeMode } from '../types';

export interface BondLevelUpNotice {
  level: number;
  title: string;
  rewardLabel: string;
  unlockedChapterId?: string;
  milestoneId?: string;
}

function dedupeStrings(items: Iterable<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

const INITIAL_MILESTONE_REWARDS = getUnlockedRewards(['m-00h']);

const DEFAULT_PROGRESS: CompanionProgress = {
  id: 'default',
  bondExp: 0,
  bondLevel: 1,
  completedPomodoros: 0,
  unlockedScenes: dedupeStrings([
    ...getUnlockedScenesForLevel(1),
    ...INITIAL_MILESTONE_REWARDS.scenes,
  ]),
  unlockedChapters: dedupeStrings([
    ...getUnlockedChaptersForLevel(1),
    ...INITIAL_MILESTONE_REWARDS.chapters,
  ]),
  unlockedTracks: dedupeStrings([
    ...getUnlockedTracksForLevel(1),
    ...INITIAL_MILESTONE_REWARDS.tracks.map((id) => `builtin:${id}`),
  ]),
  readChapters: [],
  syncedFocusMinutes: 0,
  verifiedFocusSec: 0,
  unlockedMilestones: ['m-00h'],
  unlockedProps: [...INITIAL_MILESTONE_REWARDS.props],
  unlockedExpressions: [...INITIAL_MILESTONE_REWARDS.expressions],
  unlockedHiddenChapters: [],
  storyChoices: {},
  updatedAt: Date.now(),
};

interface BondStoreState {
  loaded: boolean;
  progress: CompanionProgress;
  levelUpQueue: BondLevelUpNotice[];
  deferredNotices: BondLevelUpNotice[];

  load: (existingSessions?: FocusSession[]) => Promise<void>;
  grantExp: (
    deltaExp: number,
    options?: { isPomodoro?: boolean; noticeMode?: StoryUnlockNoticeMode },
  ) => Promise<void>;
  syncFocusMinutes: (
    totalFocusSec: number,
    options?: { noticeMode?: StoryUnlockNoticeMode },
  ) => Promise<void>;
  evaluateProgressFromSessions: (
    sessions: FocusSession[],
    options?: { noticeMode?: StoryUnlockNoticeMode },
  ) => Promise<void>;
  recordStoryChoice: (
    chapterId: string,
    lineIdx: number,
    choiceIdx: number,
  ) => Promise<void>;
  markChapterRead: (chapterId: string) => Promise<void>;
  dismissLevelUp: () => void;
  flushDeferredNotices: () => void;
}

function buildLevelUpNotices(prevLevel: number, nextLevel: number): BondLevelUpNotice[] {
  if (nextLevel <= prevLevel) return [];
  const notices: BondLevelUpNotice[] = [];
  for (let lv = prevLevel + 1; lv <= nextLevel; lv++) {
    const spec = BOND_LEVELS.find((item) => item.level === lv);
    if (!spec) continue;
    const unlockedChapter = LEVEL_UNLOCKED_CHAPTERS.find((c) => c.unlockLevel === lv);
    notices.push({
      level: spec.level,
      title: spec.title,
      rewardLabel: spec.rewardLabel,
      unlockedChapterId: unlockedChapter?.id,
    });
  }
  return notices;
}

function normalizeProgress(raw: CompanionProgress): CompanionProgress {
  const verifiedFocusSec = Math.max(
    0,
    Number.isFinite(raw.verifiedFocusSec) ? Math.floor(raw.verifiedFocusSec!) : 0,
  );

  const reachedMainMilestones = MILESTONE_TRACK.filter(
    (m) => verifiedFocusSec >= m.thresholdSec,
  ).map((m) => m.id);

  const unlockedMilestones = dedupeStrings([
    'm-00h',
    ...(raw.unlockedMilestones ?? []),
    ...reachedMainMilestones,
  ]);
  const milestoneRewards = getUnlockedRewards(unlockedMilestones);

  // Align Bond Level cleanly with the 11-tier 0h->100h milestone ladder while
  // staying strictly compatible with early EXP thresholds (Lv.1..Lv.3).
  const expLevel = computeBondLevel(raw.bondExp).level;
  const reachedMainCount = MILESTONE_TRACK.filter((m) =>
    unlockedMilestones.includes(m.id),
  ).length;
  const milestoneTier = Math.max(1, Math.min(BOND_LEVELS.length, reachedMainCount));
  const level = Math.max(1, expLevel, milestoneTier);

  const unlockedHiddenChapters = dedupeStrings([
    ...(raw.unlockedHiddenChapters ?? []),
    ...milestoneRewards.hiddenChapters,
  ]);

  const unlockedScenes = dedupeStrings([
    ...getUnlockedScenesForLevel(level),
    ...milestoneRewards.scenes,
    ...(raw.unlockedScenes ?? []),
  ]);

  // Plan A conservative compatibility: preserve any legacy unlocked/read chapters
  // without re-locking old saves, while new unlocks obey the milestone ladder.
  const unlockedChapters = dedupeStrings([
    ...getUnlockedChaptersForLevel(level),
    ...milestoneRewards.chapters,
    ...unlockedHiddenChapters,
    ...(raw.unlockedChapters ?? []),
    ...(raw.readChapters ?? []),
  ]);

  const unlockedTracks = dedupeStrings([
    ...getUnlockedTracksForLevel(level),
    ...milestoneRewards.tracks.map((id) => `builtin:${id}`),
    ...(raw.unlockedTracks ?? []),
  ]);

  const unlockedProps = dedupeStrings([
    ...milestoneRewards.props,
    ...(raw.unlockedProps ?? []),
  ]);

  const unlockedExpressions = dedupeStrings([
    ...milestoneRewards.expressions,
    ...(raw.unlockedExpressions ?? []),
  ]);

  return {
    ...raw,
    bondLevel: level,
    unlockedScenes,
    unlockedChapters,
    unlockedTracks,
    readChapters: raw.readChapters ?? [],
    syncedFocusMinutes: raw.syncedFocusMinutes ?? 0,
    verifiedFocusSec,
    unlockedMilestones,
    unlockedProps,
    unlockedExpressions,
    unlockedHiddenChapters,
    storyChoices: raw.storyChoices ?? {},
  };
}

function enqueueNotices(
  state: Pick<BondStoreState, 'levelUpQueue' | 'deferredNotices'>,
  incoming: BondLevelUpNotice[],
  noticeMode: StoryUnlockNoticeMode = 'instant',
): Pick<BondStoreState, 'levelUpQueue' | 'deferredNotices'> {
  if (incoming.length === 0 || noticeMode === 'silent') {
    return {
      levelUpQueue: state.levelUpQueue,
      deferredNotices: state.deferredNotices,
    };
  }
  if (noticeMode === 'after-round') {
    return {
      levelUpQueue: state.levelUpQueue,
      deferredNotices: [...state.deferredNotices, ...incoming],
    };
  }
  return {
    levelUpQueue: [...state.levelUpQueue, ...incoming],
    deferredNotices: state.deferredNotices,
  };
}

/**
 * Serializes read-modify-write updates against IndexedDB so concurrent calls
 * or background tabs cannot overwrite newer `bondExp`, `unlockedMilestones`, or `readChapters`.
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
  deferredNotices: [],

  load: async (existingSessions = []) => {
    const stored = await getCompanionProgress();
    if (stored) {
      const base = normalizeProgress(stored);
      if (existingSessions.length > 0) {
        const evalRes = evaluateMilestones({
          sessions: existingSessions,
          completedPomodoros: base.completedPomodoros,
          existingVerifiedFocusSec: base.verifiedFocusSec,
          previouslyUnlockedIds: base.unlockedMilestones,
        });
        const merged = normalizeProgress({
          ...base,
          verifiedFocusSec: evalRes.effectiveFocusSec,
          unlockedMilestones: evalRes.unlockedIds,
          unlockedProps: dedupeStrings([...(base.unlockedProps ?? []), ...evalRes.rewards.props]),
          unlockedExpressions: dedupeStrings([
            ...(base.unlockedExpressions ?? []),
            ...evalRes.rewards.expressions,
          ]),
          unlockedHiddenChapters: dedupeStrings([
            ...(base.unlockedHiddenChapters ?? []),
            ...evalRes.rewards.hiddenChapters,
          ]),
        });
        const changed =
          merged.verifiedFocusSec !== base.verifiedFocusSec ||
          (merged.unlockedMilestones?.length ?? 0) !== (base.unlockedMilestones?.length ?? 0) ||
          merged.unlockedScenes.length !== base.unlockedScenes.length ||
          merged.unlockedChapters.length !== base.unlockedChapters.length;
        if (changed) {
          await saveCompanionProgress({ ...merged, updatedAt: Date.now() });
        }
        set({ progress: merged, loaded: true });
        return;
      }
      set({ progress: base, loaded: true });
      return;
    }

    // First run: backfill fair EXP & 0h-100h milestones from prior sessions
    const totalSec = existingSessions.reduce(
      (sum, s) => sum + (Number.isFinite(s.durationSec) && s.durationSec > 0 ? s.durationSec : 0),
      0,
    );
    const totalMins = Math.floor(totalSec / 60);
    const completedGoals = existingSessions.filter((s) => s.completedGoal).length;
    const initialExp = totalMins + completedGoals * 25;
    const levelSpec = computeBondLevel(initialExp);

    const evalRes = evaluateMilestones({
      sessions: existingSessions,
      completedPomodoros: completedGoals,
    });

    const seeded: CompanionProgress = normalizeProgress({
      ...DEFAULT_PROGRESS,
      bondExp: initialExp,
      bondLevel: levelSpec.level,
      completedPomodoros: completedGoals,
      syncedFocusMinutes: totalMins,
      verifiedFocusSec: evalRes.effectiveFocusSec,
      unlockedMilestones: evalRes.unlockedIds,
      unlockedProps: evalRes.rewards.props,
      unlockedExpressions: evalRes.rewards.expressions,
      unlockedHiddenChapters: evalRes.rewards.hiddenChapters,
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

    const newNotices = buildLevelUpNotices(prevLevel, updated.bondLevel);

    set((s) => ({
      progress: updated,
      ...enqueueNotices(s, newNotices, options?.noticeMode),
    }));
  },

  syncFocusMinutes: async (totalFocusSec, options) => {
    if (!get().loaded) return;
    const safeSec = Number.isFinite(totalFocusSec) && totalFocusSec > 0 ? Math.floor(totalFocusSec) : 0;
    const totalMins = Math.floor(safeSec / 60);
    let prevLevel = get().progress.bondLevel;
    let gained = false;

    const updated = await updateCompanionInDb((latest) => {
      prevLevel = latest.bondLevel;
      const synced = latest.syncedFocusMinutes ?? 0;
      const deltaMins = totalMins - synced;
      const nextVerifiedSec = Math.max(latest.verifiedFocusSec ?? 0, safeSec);
      const secAdvanced = nextVerifiedSec > (latest.verifiedFocusSec ?? 0);

      if (deltaMins <= 0 && !secAdvanced) return null;

      if (deltaMins > 0) gained = true;
      const nextExp = latest.bondExp + Math.max(0, deltaMins);
      const nextSpec = computeBondLevel(nextExp);
      return {
        ...latest,
        bondExp: nextExp,
        bondLevel: nextSpec.level,
        syncedFocusMinutes: Math.max(synced, totalMins),
        verifiedFocusSec: nextVerifiedSec,
      };
    });

    if (!gained) {
      set({ progress: updated });
      return;
    }

    const newNotices = buildLevelUpNotices(prevLevel, updated.bondLevel);

    set((s) => ({
      progress: updated,
      ...enqueueNotices(s, newNotices, options?.noticeMode),
    }));
  },

  evaluateProgressFromSessions: async (sessions, options) => {
    const milestoneNotices: BondLevelUpNotice[] = [];

    const updated = await updateCompanionInDb((latest) => {
      const evalRes = evaluateMilestones({
        sessions,
        completedPomodoros: latest.completedPomodoros,
        existingVerifiedFocusSec: latest.verifiedFocusSec,
        previouslyUnlockedIds: latest.unlockedMilestones,
      });

      for (const m of evalRes.newlyUnlockedMain) {
        if (m.id === 'm-00h') continue;
        milestoneNotices.push({
          level: Math.max(latest.bondLevel, m.order + 1),
          title: `${m.hoursLabel} · ${m.title}`,
          rewardLabel: describeMilestoneRewards(m.rewards).join(' · ') || m.subtitle,
          unlockedChapterId: m.rewards.chapters?.[0],
          milestoneId: m.id,
        });
      }

      for (const h of evalRes.newlyUnlockedHidden) {
        milestoneNotices.push({
          level: latest.bondLevel,
          title: `隐藏解锁 · ${h.title}`,
          rewardLabel: describeMilestoneRewards(h.rewards).join(' · ') || h.subtitle,
          unlockedChapterId: h.rewards.chapters?.[0],
          milestoneId: h.id,
        });
      }

      const prevMilestones = latest.unlockedMilestones ?? [];
      const changed =
        evalRes.effectiveFocusSec !== (latest.verifiedFocusSec ?? 0) ||
        evalRes.unlockedIds.length !== prevMilestones.length ||
        evalRes.newlyUnlockedMain.length > 0 ||
        evalRes.newlyUnlockedHidden.length > 0;

      if (!changed) return null;

      return {
        ...latest,
        verifiedFocusSec: evalRes.effectiveFocusSec,
        unlockedMilestones: evalRes.unlockedIds,
        unlockedProps: dedupeStrings([...(latest.unlockedProps ?? []), ...evalRes.rewards.props]),
        unlockedExpressions: dedupeStrings([
          ...(latest.unlockedExpressions ?? []),
          ...evalRes.rewards.expressions,
        ]),
        unlockedHiddenChapters: dedupeStrings([
          ...(latest.unlockedHiddenChapters ?? []),
          ...evalRes.rewards.hiddenChapters,
        ]),
      };
    });

    set((s) => ({
      progress: updated,
      ...enqueueNotices(s, milestoneNotices, options?.noticeMode),
    }));
  },

  recordStoryChoice: async (chapterId, lineIdx, choiceIdx) => {
    if (!chapterId || lineIdx < 0 || choiceIdx < 0) return;
    const updated = await updateCompanionInDb((latest) => {
      const prevChoices = latest.storyChoices ?? {};
      const prevChapter = prevChoices[chapterId] ?? {};
      if (prevChapter[lineIdx] === choiceIdx) return null;
      return {
        ...latest,
        storyChoices: {
          ...prevChoices,
          [chapterId]: {
            ...prevChapter,
            [lineIdx]: choiceIdx,
          },
        },
      };
    });
    set({ progress: updated });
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

  flushDeferredNotices: () =>
    set((s) =>
      s.deferredNotices.length === 0
        ? s
        : {
            levelUpQueue: [...s.levelUpQueue, ...s.deferredNotices],
            deferredNotices: [],
          },
    ),
}));
