import { describe, expect, it } from 'vitest';
import {
  computeFocusAnalytics,
  formatCountHuman,
  formatDurationHuman,
} from './analyticsEngine';
import type { FocusSession } from '../types';

function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    sessionId: overrides.sessionId ?? crypto.randomUUID(),
    date: overrides.date ?? '2026-05-15',
    startTime: overrides.startTime ?? new Date(2026, 4, 15, 10, 0, 0).getTime(),
    endTime: overrides.endTime ?? new Date(2026, 4, 15, 10, 25, 0).getTime(),
    durationSec: overrides.durationSec ?? 1500,
    interruptions: overrides.interruptions ?? 0,
    trackingMode: overrides.trackingMode ?? 'pomodoro',
    completedGoal: overrides.completedGoal ?? true,
    sceneId: overrides.sceneId ?? 'window-rain',
  };
}

describe('computeFocusAnalytics', () => {
  it('computes totals, 14-day series, monthly calendar, and scene breakdown', () => {
    const now = new Date(2026, 4, 15, 18, 0, 0); // 2026-05-15
    const sessions: FocusSession[] = [
      makeSession({
        date: '2026-05-15',
        startTime: new Date(2026, 4, 15, 9, 0).getTime(),
        durationSec: 1500,
        completedGoal: true,
        sceneId: 'window-rain',
      }),
      makeSession({
        date: '2026-05-15',
        startTime: new Date(2026, 4, 15, 14, 0).getTime(),
        durationSec: 900,
        completedGoal: false,
        sceneId: 'bamboo-courtyard',
      }),
      makeSession({
        date: '2026-05-10',
        startTime: new Date(2026, 4, 10, 20, 0).getTime(),
        durationSec: 3600,
        completedGoal: true,
        sceneId: 'bamboo-courtyard',
      }),
      // Previous month session should count toward all-time totals but not May calendar
      makeSession({
        date: '2026-04-28',
        startTime: new Date(2026, 3, 28, 11, 0).getTime(),
        durationSec: 600,
        completedGoal: false,
        sceneId: undefined,
      }),
    ];

    const result = computeFocusAnalytics(sessions, now);

    expect(result.totalDurationSec).toBe(6600);
    expect(result.todayDurationSec).toBe(2400);
    expect(result.completedGoalsCount).toBe(2);
    expect(result.totalSessions).toBe(4);
    expect(result.activeDaysAllTime).toBe(3);

    expect(result.monthLabel).toBe('2026 年 5 月');
    expect(result.monthlyDaysInMonth).toBe(31);
    expect(result.monthlyActiveDays).toBe(2);
    expect(result.monthCells).toHaveLength(31);
    expect(result.monthCells[14]).toEqual({
      date: '2026-05-15',
      dayOfMonth: 15,
      totalSec: 2400,
      active: true,
    });

    expect(result.dailySeries).toHaveLength(14);
    expect(result.dailySeries[0]?.date).toBe('2026-05-02');
    expect(result.dailySeries[13]).toEqual({
      date: '2026-05-15',
      label: '5/15',
      totalSec: 2400,
      completedGoals: 1,
    });

    // bamboo-courtyard: 4500s > window-rain (1500 + default 600 = 2100s)
    expect(result.sceneStats).toEqual([
      {
        sceneId: 'bamboo-courtyard',
        sceneLabel: '静竹庭院',
        totalSec: 4500,
        sessionsCount: 2,
      },
      {
        sceneId: 'window-rain',
        sceneLabel: '窗畔细雨',
        totalSec: 2100,
        sessionsCount: 2,
      },
    ]);
  });

  it('caps recentSessions to the 12 most recent entries sorted descending', () => {
    const base = new Date(2026, 4, 15, 8, 0, 0).getTime();
    const sessions = Array.from({ length: 15 }, (_, i) =>
      makeSession({
        sessionId: `s-${i}`,
        startTime: base + i * 60_000,
      }),
    );

    const result = computeFocusAnalytics(sessions, new Date(base + 20 * 60_000));
    expect(result.recentSessions).toHaveLength(12);
    expect(result.recentSessions[0]?.sessionId).toBe('s-14');
    expect(result.recentSessions[11]?.sessionId).toBe('s-3');
  });

  it('labels all 4 Eri modern urban window scenes in sceneStats and recentSessions', () => {
    const base = new Date(2026, 4, 15, 20, 0, 0).getTime();
    const sessions: FocusSession[] = [
      makeSession({ sessionId: 'u1', startTime: base, durationSec: 1800, sceneId: 'urban-neon-rain' }),
      makeSession({ sessionId: 'u2', startTime: base + 1000, durationSec: 1200, sceneId: 'cinema-dusk-rooftop' }),
      makeSession({ sessionId: 'u3', startTime: base + 2000, durationSec: 900, sceneId: 'dawn-metro-bay' }),
      makeSession({ sessionId: 'u4', startTime: base + 3000, durationSec: 600, sceneId: 'midnight-snow-tower' }),
    ];

    const result = computeFocusAnalytics(sessions, new Date(base + 60_000));
    expect(result.sceneStats.map((s) => s.sceneLabel)).toEqual([
      '霓虹雨夜',
      '天台暮幕',
      '海湾晨轨',
      '雪夜都会',
    ]);
    expect(result.recentSessions[0]?.sceneLabel).toBe('雪夜都会');
  });

  it('labels all 5 new milestone scenes and formats 100h, 1000h, and 10000h+ cleanly without NaN', () => {
    const base = new Date(2026, 4, 15, 20, 0, 0).getTime();
    const sessions: FocusSession[] = [
      makeSession({ sessionId: 'm1', startTime: base, durationSec: 360_000, sceneId: 'summer-fireworks-town' }),
      makeSession({ sessionId: 'm2', startTime: base + 1000, durationSec: 3_600_000, sceneId: 'autumn-maple-rain' }),
      makeSession({ sessionId: 'm3', startTime: base + 2000, durationSec: 36_000_000, sceneId: 'blue-hour-harbor' }),
      makeSession({ sessionId: 'm4', startTime: base + 3000, durationSec: 1800, sceneId: 'midnight-film-skyline' }),
      makeSession({ sessionId: 'm5', startTime: base + 4000, durationSec: 900, sceneId: 'dawn-cloud-sea' }),
      makeSession({ sessionId: 'bad', startTime: base + 5000, durationSec: Number.NaN, sceneId: 'dawn-cloud-sea' }),
    ];

    const result = computeFocusAnalytics(sessions, new Date(base + 60_000));
    expect(result.sceneStats.map((s) => s.sceneLabel)).toEqual([
      '蓝调港湾',
      '初秋枫雨',
      '夏夜花火',
      '午夜影院',
      '黎明云海',
    ]);
    expect(Number.isFinite(result.totalDurationSec)).toBe(true);
    expect(formatDurationHuman(360_000)).toBe('100 小时');
    expect(formatDurationHuman(3_600_000)).toBe('1,000 小时');
    expect(formatDurationHuman(36_000_000)).toBe('10,000 小时');
    expect(formatDurationHuman(Number.NaN)).toBe('0 秒');
    expect(formatDurationHuman(-120)).toBe('0 秒');
    expect(formatCountHuman(12_345)).toBe('12,345');
    expect(formatCountHuman(Number.NaN)).toBe('0');
  });
});
