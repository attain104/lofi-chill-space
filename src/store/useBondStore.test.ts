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

  it('evaluates 0h-100h milestones & hidden unlocks from sessions idempotently and saves story choices', async () => {
    await useBondStore.getState().load([]);

    const sessions: FocusSession[] = Array.from({ length: 21 }, (_, idx) => {
      const day = String(idx + 1).padStart(2, '0');
      return {
        sessionId: `m-s-${idx}`,
        date: `2026-06-${day}`,
        startTime: new Date(2026, 5, idx + 1, idx === 0 ? 23 : 10, 0, 0).getTime(),
        endTime: new Date(2026, 5, idx + 1, idx === 0 ? 23 : 10, 25, 0).getTime(),
        durationSec: idx === 0 ? 120_000 : 1200, // total pomodoro effective >= 180k (50h+)
        interruptions: 0,
        trackingMode: 'pomodoro',
        completedGoal: true,
        sceneId: 'window-rain',
      };
    });

    await useBondStore.getState().evaluateProgressFromSessions(sessions);
    const afterFirst = useBondStore.getState();

    expect(afterFirst.progress.verifiedFocusSec).toBeGreaterThanOrEqual(180_000);
    expect(afterFirst.progress.unlockedMilestones).toEqual(
      expect.arrayContaining(['m-00h', 'm-10h', 'm-35h', 'm-50h', 'h-steady-21d', 'h-night-lamps']),
    );
    expect(afterFirst.progress.unlockedScenes).toEqual(
      expect.arrayContaining(['summer-fireworks-town', 'blue-hour-harbor', 'dawn-cloud-sea']),
    );
    expect(afterFirst.progress.unlockedProps).toEqual(
      expect.arrayContaining(['xiaoyu:kettle', 'eri:handheld', 'xiaoyu:globe', 'eri:turntable']),
    );
    expect(afterFirst.progress.unlockedHiddenChapters).toContain('hidden-steady-21d');

    const queueLenAfterFirst = afterFirst.levelUpQueue.length;
    expect(queueLenAfterFirst).toBeGreaterThan(0);

    // Re-evaluating the same sessions must be idempotent (no duplicate milestone notices)
    await useBondStore.getState().evaluateProgressFromSessions(sessions);
    expect(useBondStore.getState().levelUpQueue).toHaveLength(queueLenAfterFirst);

    // Persists story branch choices per chapter & line index
    await useBondStore.getState().recordStoryChoice('eri-ch01-late-frame', 2, 1);
    expect(useBondStore.getState().progress.storyChoices).toEqual({
      'eri-ch01-late-frame': { 2: 1 },
    });
  });
});
