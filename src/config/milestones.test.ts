import { describe, expect, it } from 'vitest';
import {
  ALL_STORY_CHAPTERS,
  ERI_STORY_CHAPTERS,
  HIDDEN_STORY_CHAPTERS,
  XIAOYU_STORY_CHAPTERS,
} from './companionStory';
import {
  computeEffectiveFocusSec,
  evaluateMilestones,
  formatFocusHoursCompact,
  formatRemainingCountdown,
  getNextMilestoneProgress,
  getSceneUnlockRequirement,
  getUnlockedRewards,
  HIDDEN_MILESTONES,
  MILESTONE_TRACK,
} from './milestones';
import type { FocusSession } from '../types';

function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    sessionId: overrides.sessionId ?? crypto.randomUUID(),
    date: overrides.date ?? '2026-06-01',
    startTime: overrides.startTime ?? new Date(2026, 5, 1, 14, 0, 0).getTime(),
    endTime: overrides.endTime ?? new Date(2026, 5, 1, 14, 25, 0).getTime(),
    durationSec: overrides.durationSec ?? 1500,
    interruptions: overrides.interruptions ?? 0,
    trackingMode: overrides.trackingMode ?? 'pomodoro',
    completedGoal: overrides.completedGoal ?? true,
    sceneId: overrides.sceneId ?? 'window-rain',
  };
}

describe('milestones data-driven engine', () => {
  it('freezes all 11 main milestone IDs, exact thresholds, 4 hidden IDs, and 24 story chapters', () => {
    expect(MILESTONE_TRACK.map((m) => m.id)).toEqual([
      'm-00h',
      'm-01h',
      'm-03h',
      'm-06h',
      'm-10h',
      'm-20h',
      'm-35h',
      'm-50h',
      'm-70h',
      'm-85h',
      'm-100h',
    ]);
    expect(MILESTONE_TRACK.map((m) => m.thresholdSec)).toEqual([
      0, 3600, 10800, 21600, 36000, 72000, 126000, 180000, 252000, 306000, 360000,
    ]);
    expect(HIDDEN_MILESTONES.map((h) => h.id)).toEqual([
      'h-night-lamps',
      'h-rain-streak',
      'h-zero-interrupt',
      'h-steady-21d',
    ]);

    // 10 Xiaoyu + 10 Eri + 4 Hidden = 24 chapters, with all 7 CG paths registered
    expect(XIAOYU_STORY_CHAPTERS).toHaveLength(10);
    expect(ERI_STORY_CHAPTERS).toHaveLength(10);
    expect(HIDDEN_STORY_CHAPTERS).toHaveLength(4);
    expect(ALL_STORY_CHAPTERS).toHaveLength(24);

    const cgPaths = ALL_STORY_CHAPTERS.map((c) => c.cgImage).filter(Boolean);
    expect(cgPaths).toEqual(
      expect.arrayContaining([
        '/art/cg/xiaoyu-10h.webp',
        '/art/cg/xiaoyu-35h.webp',
        '/art/cg/xiaoyu-100h.webp',
        '/art/cg/eri-10h.webp',
        '/art/cg/eri-35h.webp',
        '/art/cg/eri-100h.webp',
        '/art/cg/hidden-night-lamps.webp',
      ]),
    );

    // Every chapter ID referenced by milestones must exist in ALL_STORY_CHAPTERS
    const validChapterIds = new Set(ALL_STORY_CHAPTERS.map((c) => c.id));
    for (const m of [...MILESTONE_TRACK, ...HIDDEN_MILESTONES]) {
      for (const chId of m.rewards.chapters ?? []) {
        expect(validChapterIds.has(chId)).toBe(true);
      }
    }
  });

  it('gives completed Pomodoro sessions 1.5x progression credit over passive idling', () => {
    const pomodoroSession = makeSession({
      durationSec: 1500, // 25m
      trackingMode: 'pomodoro',
      completedGoal: true,
    });
    const passiveSession = makeSession({
      durationSec: 1500, // 25m
      trackingMode: 'passive',
      completedGoal: false,
    });
    const stopwatchGoal = makeSession({
      durationSec: 1600,
      trackingMode: 'stopwatch',
      completedGoal: true,
    });

    expect(computeEffectiveFocusSec([pomodoroSession])).toBe(2250);
    expect(computeEffectiveFocusSec([passiveSession])).toBe(1500);
    expect(computeEffectiveFocusSec([stopwatchGoal])).toBe(2000);
    expect(computeEffectiveFocusSec([pomodoroSession])).toBeGreaterThan(
      computeEffectiveFocusSec([passiveSession]),
    );
  });

  it('evaluates 0h -> 100h milestones and exact rewards idempotently', () => {
    // 100h achieved via Pomodoro sessions (240_000 raw sec * 1.5 = 360_000 effective sec)
    const sessions: FocusSession[] = [
      makeSession({
        durationSec: 240_000,
        trackingMode: 'pomodoro',
        completedGoal: true,
      }),
    ];

    const first = evaluateMilestones({ sessions });
    expect(first.effectiveFocusSec).toBe(360_000);
    expect(first.unlockedMainIds).toHaveLength(11);
    expect(first.rewards.props).toEqual(
      expect.arrayContaining([
        'xiaoyu:calendar',
        'xiaoyu:cat',
        'eri:clock',
        'eri:cat',
        'xiaoyu:candle',
        'eri:cradle',
        'xiaoyu:cassette',
        'eri:camera',
        'xiaoyu:polaroid',
        'eri:filmcan',
        'xiaoyu:kettle',
        'eri:handheld',
        'xiaoyu:vase',
        'eri:hourglass',
        'xiaoyu:globe',
        'eri:turntable',
      ]),
    );
    expect(first.rewards.scenes).toEqual(
      expect.arrayContaining([
        'sakura-dusk',
        'hearth-cabin',
        'summer-fireworks-town',
        'blue-hour-harbor',
        'autumn-maple-rain',
        'midnight-film-skyline',
      ]),
    );
    expect(first.rewards.tracks).toContain('starlit-ballad');

    // Re-evaluating with previouslyUnlockedIds yields zero duplicate new unlocks
    const second = evaluateMilestones({
      sessions,
      previouslyUnlockedIds: first.unlockedIds,
    });
    expect(second.newlyUnlockedMain).toHaveLength(0);
    expect(second.newlyUnlockedHidden).toHaveLength(0);
  });

  it('triggers all 4 hidden milestones accurately and unlocks dawn-cloud-sea on 21 active days', () => {
    const sessions: FocusSession[] = Array.from({ length: 21 }, (_, idx) => {
      const day = String(idx + 1).padStart(2, '0');
      return makeSession({
        date: `2026-05-${day}`,
        startTime: new Date(2026, 4, idx + 1, idx === 0 ? 23 : 15, 0, 0).getTime(),
        durationSec: idx === 0 ? 2700 : 1200, // day 1: 45m late-night 0-interrupt; 3+ rain goals
        interruptions: 0,
        completedGoal: idx < 3,
        sceneId: idx < 3 ? 'window-rain' : 'misty-hills',
      });
    });

    const result = evaluateMilestones({ sessions });
    expect(result.unlockedHiddenIds).toEqual(
      expect.arrayContaining([
        'h-night-lamps',
        'h-rain-streak',
        'h-zero-interrupt',
        'h-steady-21d',
      ]),
    );
    expect(result.rewards.scenes).toContain('dawn-cloud-sea');
    expect(result.rewards.hiddenChapters).toEqual(
      expect.arrayContaining([
        'hidden-night-lamps',
        'hidden-rain-streak',
        'hidden-zero-interrupt',
        'hidden-steady-21d',
      ]),
    );
  });

  it('computes next milestone countdown, 1.5x pomodoro estimate, and scene unlock specs dynamically', () => {
    const progress = getNextMilestoneProgress(1800, ['m-00h'], 25);
    expect(progress.current.id).toBe('m-00h');
    expect(progress.next?.id).toBe('m-01h');
    expect(progress.remainingSec).toBe(1800);
    // 25m pomodoro * 1.5x = 2250s effective >= 1800s -> 1 pomodoro remaining
    expect(progress.remainingPomodoros).toBe(1);
    expect(progress.ratio).toBeCloseTo(0.5);
    expect(progress.rewardPreview.length).toBeGreaterThan(0);

    const finished = getNextMilestoneProgress(
      500_000,
      MILESTONE_TRACK.map((m) => m.id),
    );
    expect(finished.next).toBeNull();
    expect(finished.ratio).toBe(1);

    expect(getSceneUnlockRequirement('summer-fireworks-town')).toMatchObject({
      milestoneId: 'm-50h',
      shortBadge: '50h',
      isHidden: false,
    });
    expect(getSceneUnlockRequirement('midnight-film-skyline')).toMatchObject({
      milestoneId: 'm-100h',
      shortBadge: '100h',
      isHidden: false,
    });
    expect(getSceneUnlockRequirement('dawn-cloud-sea')).toMatchObject({
      milestoneId: 'h-steady-21d',
      shortBadge: '21天',
      isHidden: true,
    });

    // getUnlockedRewards handles subsets cleanly
    const rewards3h = getUnlockedRewards(['m-00h', 'm-01h', 'm-03h']);
    expect(rewards3h.scenes).toEqual(['sakura-dusk']);
    expect(rewards3h.props).toContain('xiaoyu:cassette');
    expect(rewards3h.props).toContain('eri:camera');
  });

  it('formats 100h, 1000h, and 10000h+ durations safely without NaN', () => {
    expect(formatFocusHoursCompact(360_000)).toBe('100 小时');
    expect(formatFocusHoursCompact(3_600_000)).toBe('1,000 小时');
    expect(formatFocusHoursCompact(36_000_000)).toBe('10,000 小时');
    expect(formatFocusHoursCompact(Number.NaN)).toBe('0 秒');
    expect(formatRemainingCountdown(360_000)).toBe('100 小时');
    expect(formatRemainingCountdown(-50)).toBe('即将解锁');
  });
});
