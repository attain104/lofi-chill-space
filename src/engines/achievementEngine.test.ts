import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AchievementRecord, FocusSession } from '../types';

const dbMocks = vi.hoisted(() => ({
  records: new Map<string, AchievementRecord>(),
  listAchievementRecords: vi.fn<() => Promise<AchievementRecord[]>>(),
  upsertAchievementRecords: vi.fn<(items: AchievementRecord[]) => Promise<void>>(),
}));

vi.mock('../db', () => ({
  listAchievementRecords: dbMocks.listAchievementRecords,
  upsertAchievementRecords: dbMocks.upsertAchievementRecords,
}));

import { evaluateAndPersistAchievements } from './achievementEngine';

function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    sessionId: overrides.sessionId ?? crypto.randomUUID(),
    date: overrides.date ?? '2026-05-15',
    startTime: overrides.startTime ?? new Date(2026, 4, 15, 14, 0, 0).getTime(),
    endTime: overrides.endTime ?? new Date(2026, 4, 15, 14, 30, 0).getTime(),
    durationSec: overrides.durationSec ?? 1800,
    interruptions: overrides.interruptions ?? 0,
    trackingMode: overrides.trackingMode ?? 'pomodoro',
    completedGoal: overrides.completedGoal ?? true,
    sceneId: overrides.sceneId ?? 'window-rain',
  };
}

describe('evaluateAndPersistAchievements', () => {
  beforeEach(() => {
    dbMocks.records.clear();
    dbMocks.listAchievementRecords.mockImplementation(async () =>
      Array.from(dbMocks.records.values()),
    );
    dbMocks.upsertAchievementRecords.mockImplementation(async (items) => {
      for (const item of items) {
        dbMocks.records.set(item.id, item);
      }
    });
  });

  it('unlocks milestone and hidden achievements and remains idempotent on re-evaluation', async () => {
    const sessions: FocusSession[] = [
      makeSession({
        date: '2026-05-15',
        startTime: new Date(2026, 4, 15, 23, 15, 0).getTime(),
        durationSec: 1800,
        interruptions: 0,
        completedGoal: true,
        sceneId: 'window-rain',
      }),
      makeSession({
        date: '2026-05-16',
        durationSec: 120,
        completedGoal: false,
        sceneId: 'misty-hills',
      }),
      makeSession({
        date: '2026-05-17',
        durationSec: 120,
        completedGoal: false,
        sceneId: 'bamboo-courtyard',
      }),
    ];

    const first = await evaluateAndPersistAchievements({ sessions });
    const unlockedIds = first.newlyUnlocked.map((a) => a.id);

    expect(unlockedIds).toEqual(
      expect.arrayContaining([
        'first_chill_session',
        'first_pomodoro_goal',
        'deep_focus_30m',
        'scene_explorer',
        'night_lamp_companion',
        'zero_interruption_flow',
      ]),
    );
    expect(unlockedIds).not.toContain('deep_focus_2h');
    expect(unlockedIds).not.toContain('steady_7_days');
    expect(dbMocks.upsertAchievementRecords).toHaveBeenCalledTimes(1);

    // Re-evaluating with the same sessions should not re-unlock or re-write records
    dbMocks.upsertAchievementRecords.mockClear();
    const second = await evaluateAndPersistAchievements({ sessions });
    expect(second.newlyUnlocked).toHaveLength(0);
    expect(dbMocks.upsertAchievementRecords).not.toHaveBeenCalled();
  });

  it('does not trigger zero_interruption_flow when a 20m+ session has interruptions', async () => {
    const sessions = [
      makeSession({
        startTime: new Date(2026, 4, 15, 11, 0, 0).getTime(),
        durationSec: 1500,
        interruptions: 1,
        completedGoal: false,
      }),
    ];

    const { evaluated } = await evaluateAndPersistAchievements({ sessions });
    const flow = evaluated.find((a) => a.id === 'zero_interruption_flow');
    const night = evaluated.find((a) => a.id === 'night_lamp_companion');

    expect(flow?.unlocked).toBe(false);
    expect(night?.unlocked).toBe(false);
  });

  it('evaluates long-horizon achievements (10h, 35h, 100h, 21-day streak, 100 Pomodoros) idempotently', async () => {
    const sessions: FocusSession[] = Array.from({ length: 100 }, (_, i) => {
      const day = String((i % 25) + 1).padStart(2, '0');
      return makeSession({
        sessionId: `long-${i}`,
        date: `2026-07-${day}`,
        durationSec: 3600, // 100 * 1h = 100h
        completedGoal: true,
      });
    });

    const first = await evaluateAndPersistAchievements({ sessions });
    const unlockedIds = first.newlyUnlocked.map((a) => a.id);

    expect(unlockedIds).toEqual(
      expect.arrayContaining([
        'deep_focus_10h',
        'deep_focus_35h',
        'deep_focus_100h',
        'steady_21_days',
        'pomodoro_100',
      ]),
    );

    dbMocks.upsertAchievementRecords.mockClear();
    const second = await evaluateAndPersistAchievements({ sessions });
    expect(second.newlyUnlocked).toHaveLength(0);
    expect(dbMocks.upsertAchievementRecords).not.toHaveBeenCalled();
  });
});
