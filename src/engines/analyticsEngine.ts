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
  'urban-neon-rain': '霓虹雨夜',
  'cinema-dusk-rooftop': '天台暮幕',
  'dawn-metro-bay': '海湾晨轨',
  'midnight-snow-tower': '雪夜都会',
  'summer-fireworks-town': '夏夜花火',
  'autumn-maple-rain': '初秋枫雨',
  'blue-hour-harbor': '蓝调港湾',
  'midnight-film-skyline': '午夜影院',
  'dawn-cloud-sea': '黎明云海',
};

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function safeDurationSec(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.floor(raw);
}

/**
 * Formats focus durations cleanly across arbitrary scales (0s -> 100h -> 1,000h -> 10,000h+)
 * without NaN, overflow, or awkward multi-line wrapping in compact KPI cards.
 */
export function formatDurationHuman(totalSec: number): string {
  const safe = safeDurationSec(totalSec);
  if (safe < 60) return `${safe} 秒`;
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs >= 1000) {
    return `${hrs.toLocaleString('en-US')} 小时`;
  }
  if (hrs >= 100) {
    return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
  }
  return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
}

/**
 * Formats compact KPI count numbers (e.g. 1200 -> "1,200") safely without NaN.
 */
export function formatCountHuman(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  return Math.floor(count).toLocaleString('en-US');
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
    const dur = safeDurationSec(s.durationSec);
    totalDurationSec += dur;
    if (s.date === todayStr) {
      todayDurationSec += dur;
    }
    if (s.completedGoal) {
      completedGoalsCount += 1;
    }

    const prevDay = dailyMap.get(s.date) ?? { totalSec: 0, completedGoals: 0 };
    dailyMap.set(s.date, {
      totalSec: prevDay.totalSec + dur,
      completedGoals: prevDay.completedGoals + (s.completedGoal ? 1 : 0),
    });

    const sceneKey: BuiltinBackgroundId = s.sceneId ?? 'window-rain';
    const prevScene = sceneMap.get(sceneKey) ?? {
      sceneId: sceneKey,
      sceneLabel: SCENE_LABELS[sceneKey] ?? '窗前风景',
      totalSec: 0,
      sessionsCount: 0,
    };
    sceneMap.set(sceneKey, {
      ...prevScene,
      totalSec: prevScene.totalSec + dur,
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
        durationSec: safeDurationSec(s.durationSec),
        interruptions: s.interruptions,
        trackingMode: s.trackingMode,
        completedGoal: s.completedGoal,
        sceneLabel: SCENE_LABELS[sceneKey] ?? '窗前风景',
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
