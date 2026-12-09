import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanionProgress, FocusSession } from '../types';

const dbMocks = vi.hoisted(() => {
  let stored: CompanionProgress | undefined;
  return {
    reset: () => {
      stored = undefined;
    },
    getStored: () => stored,
    getCompanionProgress: vi.fn(async () => (stored ? { ...stored } : undefined)),
    saveCompanionProgress: vi.fn(async (progress: CompanionProgress) => {
      stored = { ...progress };
    }),
    transaction: vi.fn(
      async (_mode: string, _table: unknown, cb: () => Promise<CompanionProgress>) => cb(),
    ),
  };
});

vi.mock('../db', () => ({
  db: {
    companion: {},
    transaction: dbMocks.transaction,
  },
  getCompanionProgress: dbMocks.getCompanionProgress,
  saveCompanionProgress: dbMocks.saveCompanionProgress,
}));

import { useBondStore } from './useBondStore';

describe('useBondStore', () => {
  beforeEach(() => {
    dbMocks.reset();
    dbMocks.getCompanionProgress.mockClear();
    dbMocks.saveCompanionProgress.mockClear();
    useBondStore.setState({
      loaded: false,
      levelUpQueue: [],
    });
  });

  it('backfills fair EXP and unlocks from prior sessions on first load', async () => {
    const priorSessions: FocusSession[] = [
      {
        sessionId: 's1',
        date: '2026-05-10',
        startTime: 1000,
        endTime: 1801_000,
        durationSec: 1800, // 30 mins -> 30 EXP
        interruptions: 0,
        trackingMode: 'pomodoro',
        completedGoal: true, // +25 EXP -> total 55 EXP (Lv.2 >= 50)
      },
    ];

    await useBondStore.getState().load(priorSessions);

    const { progress, loaded } = useBondStore.getState();
    expect(loaded).toBe(true);
    expect(progress.bondExp).toBe(55);
    expect(progress.bondLevel).toBe(2);
    expect(progress.completedPomodoros).toBe(1);
    expect(progress.unlockedScenes).toContain('sakura-dusk');
    expect(progress.unlockedChapters).toContain('ch2-sakura-tea');
  });

  it('emits level-up notices for every level crossed during a multi-level EXP jump', async () => {
    await useBondStore.getState().load([]);
    expect(useBondStore.getState().progress.bondLevel).toBe(1);

    // Jump directly from Lv.1 (0 EXP) to Lv.3 (130 EXP, crossing Lv.2@50 and Lv.3@120)
    await useBondStore.getState().grantExp(130, { isPomodoro: true });

    const { progress, levelUpQueue } = useBondStore.getState();
    expect(progress.bondLevel).toBe(3);
    expect(progress.completedPomodoros).toBe(1);
    expect(progress.unlockedTracks).toContain('builtin:starlit-ballad');
    expect(levelUpQueue.map((n) => n.level)).toEqual([2, 3]);
    expect(levelUpQueue[0]?.unlockedChapterId).toBe('ch2-sakura-tea');
    expect(levelUpQueue[1]?.unlockedChapterId).toBe('ch3-starlit-tape');

    useBondStore.getState().dismissLevelUp();
    expect(useBondStore.getState().levelUpQueue.map((n) => n.level)).toEqual([3]);
  });

  it('syncs focus minutes idempotently and records read chapters once', async () => {
    await useBondStore.getState().load([]);

    await useBondStore.getState().syncFocusMinutes(185); // 3 mins -> +3 EXP
    expect(useBondStore.getState().progress.bondExp).toBe(3);

    // Calling again with same or smaller total should not grant duplicate EXP
    await useBondStore.getState().syncFocusMinutes(185);
    expect(useBondStore.getState().progress.bondExp).toBe(3);

    await useBondStore.getState().syncFocusMinutes(300); // 5 mins -> +2 EXP
    expect(useBondStore.getState().progress.bondExp).toBe(5);

    await useBondStore.getState().markChapterRead('ch1-rain-window');
    await useBondStore.getState().markChapterRead('ch1-rain-window');
    expect(useBondStore.getState().progress.readChapters).toEqual(['ch1-rain-window']);
  });
});
