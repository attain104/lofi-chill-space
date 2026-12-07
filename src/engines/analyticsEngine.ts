import type { BuiltinBackgroundId, FocusSession } from '../types';

export interface DailyDurationPoint {
  date: string;
  label: string;
  totalSec: number;
  completedGoals: number;
}

export interface MonthDayCell {
  date: string;
  dayOfMonth: number;
  totalSec: number;
  active: boolean;
}

export interface SceneDurationStat {
  sceneId: BuiltinBackgroundId;
  sceneLabel: string;
  totalSec: number;
  sessionsCount: number;
}

export interface SessionSummaryItem {
  sessionId: string;
  date: string;
  startTime: number;
  durationSec: number;
  interruptions: number;
  trackingMode: string;
  completedGoal: boolean;
  sceneLabel: string;
}

export interface FocusAnalytics {
  totalDurationSec: number;
  todayDurationSec: number;
  completedGoalsCount: number;
  totalSessions: number;
  activeDaysAllTime: number;
  monthlyActiveDays: number;
  monthlyDaysInMonth: number;
  monthLabel: string;
  monthCells: MonthDayCell[];
  dailySeries: DailyDurationPoint[];
  sceneStats: SceneDurationStat[];
  recentSessions: SessionSummaryItem[];
}

const SCENE_LABELS: Record<BuiltinBackgroundId, string> = {
  none: '纯色静室',
  'misty-hills': '薄雾远山',
  'window-rain': '窗畔细雨',
  'bamboo-courtyard': '静竹庭院',
  'starlit-horizon': '暮夜星野',
  'sakura-dusk': '樱吹暮色',
  'hearth-cabin': '冬夜暖炉',
};

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeFocusAnalytics(
  sessions: FocusSession[],
  now = new Date(),
): FocusAnalytics {
  const todayStr = toLocalDateStr(now);
  const dailyMap = new Map<string, { totalSec: number; completedGoals: number }>();
  const sceneMap = new Map<BuiltinBackgroundId, SceneDurationStat>();

  let totalDurationSec = 0;
  let todayDurationSec = 0;
  let completedGoalsCount = 0;

  for (const s of sessions) {
    totalDurationSec += s.durationSec;
    if (s.date === todayStr) {
      todayDurationSec += s.durationSec;
    }
    if (s.completedGoal) {
      completedGoalsCount += 1;
    }

    const prevDay = dailyMap.get(s.date) ?? { totalSec: 0, completedGoals: 0 };
    dailyMap.set(s.date, {
      totalSec: prevDay.totalSec + s.durationSec,
      completedGoals: prevDay.completedGoals + (s.completedGoal ? 1 : 0),
    });

    const sceneKey: BuiltinBackgroundId = s.sceneId ?? 'window-rain';
    const prevScene = sceneMap.get(sceneKey) ?? {
      sceneId: sceneKey,
      sceneLabel: SCENE_LABELS[sceneKey],
      totalSec: 0,
      sessionsCount: 0,
    };
    sceneMap.set(sceneKey, {
      ...prevScene,
      totalSec: prevScene.totalSec + s.durationSec,
      sessionsCount: prevScene.sessionsCount + 1,
    });
  }

  const dailySeries: DailyDurationPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = toLocalDateStr(d);
    const stat = dailyMap.get(key) ?? { totalSec: 0, completedGoals: 0 };
    dailySeries.push({
      date: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      totalSec: stat.totalSec,
      completedGoals: stat.completedGoals,
    });
  }

  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthCells: MonthDayCell[] = [];
  let monthlyActiveDays = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const sec = dailyMap.get(dateStr)?.totalSec ?? 0;
    const active = sec > 0;
    if (active) monthlyActiveDays += 1;
    monthCells.push({
      date: dateStr,
      dayOfMonth: day,
      totalSec: sec,
      active,
    });
  }

  const sceneStats = Array.from(sceneMap.values()).sort((a, b) => b.totalSec - a.totalSec);

  const recentSessions: SessionSummaryItem[] = [...sessions]
    .sort((a, b) => b.startTime - a.startTime)
    .slice(0, 12)
    .map((s) => {
      const sceneKey: BuiltinBackgroundId = s.sceneId ?? 'window-rain';
      return {
        sessionId: s.sessionId,
        date: s.date,
        startTime: s.startTime,
        durationSec: s.durationSec,
        interruptions: s.interruptions,
        trackingMode: s.trackingMode,
        completedGoal: s.completedGoal,
        sceneLabel: SCENE_LABELS[sceneKey],
      };
    });

  return {
    totalDurationSec,
    todayDurationSec,
    completedGoalsCount,
    totalSessions: sessions.length,
    activeDaysAllTime: dailyMap.size,
    monthlyActiveDays,
    monthlyDaysInMonth: daysInMonth,
    monthLabel: `${year} 年 ${month + 1} 月`,
    monthCells,
    dailySeries,
    sceneStats,
    recentSessions,
  };
}
