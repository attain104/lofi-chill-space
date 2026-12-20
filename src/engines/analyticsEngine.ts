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

const RECENT_SESSIONS_LIMIT = 12;

interface DailyAccumulator {
  totalSec: number;
  completedGoals: number;
  count: number;
}

interface SceneAccumulator {
  totalSec: number;
  sessionsCount: number;
}

function toSessionSummary(s: FocusSession): SessionSummaryItem {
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
}

/**
 * Maintains a stable descending top-K list by `startTime` in O(K) per candidate
 * so computing `recentSessions` stays O(N) instead of cloning and sorting all N sessions.
 */
function insertIntoTopRecent(top: FocusSession[], candidate: FocusSession): void {
  const len = top.length;
  if (len === RECENT_SESSIONS_LIMIT) {
    const tail = top[len - 1];
    if (tail && candidate.startTime <= tail.startTime) {
      return;
    }
  }
  let pos = len;
  while (pos > 0 && candidate.startTime > top[pos - 1]!.startTime) {
    pos -= 1;
  }
  top.splice(pos, 0, candidate);
  if (top.length > RECENT_SESSIONS_LIMIT) {
    top.pop();
  }
}

function sessionsEqualForAnalytics(a: FocusSession, b: FocusSession): boolean {
  return (
    a.sessionId === b.sessionId &&
    a.date === b.date &&
    a.startTime === b.startTime &&
    a.endTime === b.endTime &&
    safeDurationSec(a.durationSec) === safeDurationSec(b.durationSec) &&
    a.interruptions === b.interruptions &&
    a.trackingMode === b.trackingMode &&
    a.completedGoal === b.completedGoal &&
    a.sceneId === b.sceneId &&
    a.linkedTodoId === b.linkedTodoId
  );
}

export function computeFocusAnalytics(
  sessions: FocusSession[],
  now = new Date(),
): FocusAnalytics {
  const todayStr = toLocalDateStr(now);
  const dailyMap = new Map<string, DailyAccumulator>();
  const sceneMap = new Map<BuiltinBackgroundId, SceneAccumulator>();
  const topRecent: FocusSession[] = [];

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

    let dayEntry = dailyMap.get(s.date);
    if (!dayEntry) {
      dayEntry = { totalSec: 0, completedGoals: 0, count: 0 };
      dailyMap.set(s.date, dayEntry);
    }
    dayEntry.totalSec += dur;
    dayEntry.completedGoals += s.completedGoal ? 1 : 0;
    dayEntry.count += 1;

    const sceneKey: BuiltinBackgroundId = s.sceneId ?? 'window-rain';
    let sceneEntry = sceneMap.get(sceneKey);
    if (!sceneEntry) {
      sceneEntry = { totalSec: 0, sessionsCount: 0 };
      sceneMap.set(sceneKey, sceneEntry);
    }
    sceneEntry.totalSec += dur;
    sceneEntry.sessionsCount += 1;

    insertIntoTopRecent(topRecent, s);
  }

  const dailySeries: DailyDurationPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = toLocalDateStr(d);
    const stat = dailyMap.get(key);
    dailySeries.push({
      date: key,
      label: `${d.getMonth() + 1}/${d.getDate()}`,
      totalSec: stat?.totalSec ?? 0,
      completedGoals: stat?.completedGoals ?? 0,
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

  const sceneStats: SceneDurationStat[] = Array.from(sceneMap.entries())
    .map(([sceneId, stat]) => ({
      sceneId,
      sceneLabel: SCENE_LABELS[sceneId] ?? '窗前风景',
      totalSec: stat.totalSec,
      sessionsCount: stat.sessionsCount,
    }))
    .sort((a, b) => b.totalSec - a.totalSec);

  const recentSessions: SessionSummaryItem[] = topRecent.map(toSessionSummary);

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

/**
 * Incremental O(1) focus analytics cache for long-lived sessions (1,000–50,000+ records).
 * - Hydrates once from IndexedDB on startup or backup restore.
 * - Applies persisted session upserts/deletions in O(1) without rescanning IndexedDB.
 * - Overlays the live active session non-destructively and memoizes snapshots by (version, day, overlay).
 */
export class FocusAnalyticsCache {
  private sessionsById = new Map<string, FocusSession>();
  private dailyMap = new Map<string, DailyAccumulator>();
  private sceneMap = new Map<BuiltinBackgroundId, SceneAccumulator>();
  private totalDurationSec = 0;
  private completedGoalsCount = 0;
  private version = 0;
  private hydrated = false;
  private cachedSessionsList: FocusSession[] | null = null;
  private cachedRecentTop: FocusSession[] | null = null;
  private lastSnapshotKey: string | null = null;
  private lastSnapshotValue: FocusAnalytics | null = null;

  isHydrated(): boolean {
    return this.hydrated;
  }

  getSize(): number {
    return this.sessionsById.size;
  }

  hydrate(sessions: FocusSession[]): void {
    this.sessionsById.clear();
    this.dailyMap.clear();
    this.sceneMap.clear();
    this.totalDurationSec = 0;
    this.completedGoalsCount = 0;
    this.cachedSessionsList = null;
    this.cachedRecentTop = null;
    this.lastSnapshotKey = null;
    this.lastSnapshotValue = null;

    const topRecent: FocusSession[] = [];
    for (const s of sessions) {
      const copy: FocusSession = { ...s };
      const existing = this.sessionsById.get(copy.sessionId);
      if (existing) {
        this.applyDelta(existing, -1);
      }
      this.sessionsById.set(copy.sessionId, copy);
      this.applyDelta(copy, 1);
    }

    for (const s of this.sessionsById.values()) {
      insertIntoTopRecent(topRecent, s);
    }
    this.cachedRecentTop = topRecent;
    this.hydrated = true;
    this.version += 1;
  }

  upsert(session: FocusSession): boolean {
    const prev = this.sessionsById.get(session.sessionId);
    if (prev && sessionsEqualForAnalytics(prev, session)) {
      return false;
    }

    const copy: FocusSession = { ...session };
    if (prev) {
      this.applyDelta(prev, -1);
    }
    this.sessionsById.set(copy.sessionId, copy);
    this.applyDelta(copy, 1);

    this.cachedSessionsList = null;
    this.lastSnapshotKey = null;
    this.lastSnapshotValue = null;

    if (this.cachedRecentTop) {
      const prevIdx = prev
        ? this.cachedRecentTop.findIndex((item) => item.sessionId === copy.sessionId)
        : -1;
      if (prevIdx >= 0 && prev && copy.startTime < prev.startTime) {
        // Demoting a top-K item may expose a 13th-place session; rebuild lazily on next read
        this.cachedRecentTop = null;
      } else {
        if (prevIdx >= 0) {
          this.cachedRecentTop.splice(prevIdx, 1);
        }
        insertIntoTopRecent(this.cachedRecentTop, copy);
      }
    }

    this.version += 1;
    return true;
  }

  remove(sessionId: string): boolean {
    const prev = this.sessionsById.get(sessionId);
    if (!prev) return false;

    this.applyDelta(prev, -1);
    this.sessionsById.delete(sessionId);
    this.cachedSessionsList = null;
    this.lastSnapshotKey = null;
    this.lastSnapshotValue = null;

    if (
      this.cachedRecentTop &&
      this.cachedRecentTop.some((item) => item.sessionId === sessionId)
    ) {
      this.cachedRecentTop = null;
    }

    this.version += 1;
    return true;
  }

  getAllSessions(activeOverlay?: FocusSession | null): FocusSession[] {
    if (!this.cachedSessionsList) {
      this.cachedSessionsList = Array.from(this.sessionsById.values());
    }
    if (!activeOverlay || safeDurationSec(activeOverlay.durationSec) < 1) {
      return this.cachedSessionsList;
    }
    const existing = this.sessionsById.get(activeOverlay.sessionId);
    if (existing && sessionsEqualForAnalytics(existing, activeOverlay)) {
      return this.cachedSessionsList;
    }
    const merged = this.cachedSessionsList.slice();
    if (existing) {
      const idx = merged.findIndex((item) => item.sessionId === activeOverlay.sessionId);
      if (idx >= 0) {
        merged[idx] = { ...activeOverlay };
        return merged;
      }
    }
    merged.unshift({ ...activeOverlay });
    return merged;
  }

  snapshot(now = new Date(), activeOverlay?: FocusSession | null): FocusAnalytics {
    const todayStr = toLocalDateStr(now);
    const hasValidOverlay = Boolean(activeOverlay && safeDurationSec(activeOverlay.durationSec) >= 1);
    const overlay = hasValidOverlay ? activeOverlay! : null;
    const prevForOverlay = overlay ? this.sessionsById.get(overlay.sessionId) : undefined;
    const overlayEffective =
      overlay && !(prevForOverlay && sessionsEqualForAnalytics(prevForOverlay, overlay))
        ? overlay
        : null;

    const snapshotKey = overlayEffective
      ? `${this.version}|${todayStr}|${overlayEffective.sessionId}:${overlayEffective.date}:${safeDurationSec(overlayEffective.durationSec)}:${overlayEffective.completedGoal ? 1 : 0}:${overlayEffective.sceneId ?? ''}:${overlayEffective.interruptions}:${overlayEffective.startTime}:${overlayEffective.trackingMode}`
      : `${this.version}|${todayStr}|none`;

    if (snapshotKey === this.lastSnapshotKey && this.lastSnapshotValue) {
      return this.lastSnapshotValue;
    }

    const prevOverlayDur = prevForOverlay ? safeDurationSec(prevForOverlay.durationSec) : 0;
    const prevOverlayGoal = prevForOverlay?.completedGoal ? 1 : 0;
    const prevOverlayDate = prevForOverlay?.date ?? null;
    const prevOverlayScene: BuiltinBackgroundId | null = prevForOverlay
      ? (prevForOverlay.sceneId ?? 'window-rain')
      : null;

    const nextOverlayDur = overlayEffective ? safeDurationSec(overlayEffective.durationSec) : 0;
    const nextOverlayGoal = overlayEffective?.completedGoal ? 1 : 0;
    const nextOverlayDate = overlayEffective?.date ?? null;
    const nextOverlayScene: BuiltinBackgroundId | null = overlayEffective
      ? (overlayEffective.sceneId ?? 'window-rain')
      : null;

    const totalDurationSec =
      this.totalDurationSec + (overlayEffective ? nextOverlayDur - prevOverlayDur : 0);
    const completedGoalsCount =
      this.completedGoalsCount + (overlayEffective ? nextOverlayGoal - prevOverlayGoal : 0);
    const totalSessions =
      this.sessionsById.size + (overlayEffective && !prevForOverlay ? 1 : 0);

    const getDayStat = (dateKey: string): { totalSec: number; completedGoals: number } => {
      const base = this.dailyMap.get(dateKey);
      let sec = base?.totalSec ?? 0;
      let goals = base?.completedGoals ?? 0;
      if (overlayEffective) {
        if (prevOverlayDate === dateKey) {
          sec -= prevOverlayDur;
          goals -= prevOverlayGoal;
        }
        if (nextOverlayDate === dateKey) {
          sec += nextOverlayDur;
          goals += nextOverlayGoal;
        }
      }
      return { totalSec: Math.max(0, sec), completedGoals: Math.max(0, goals) };
    };

    const todayDurationSec = getDayStat(todayStr).totalSec;

    let activeDaysAllTime = this.dailyMap.size;
    if (overlayEffective && nextOverlayDate !== prevOverlayDate) {
      if (prevOverlayDate !== null && (this.dailyMap.get(prevOverlayDate)?.count ?? 0) === 1) {
        activeDaysAllTime -= 1;
      }
      if (nextOverlayDate !== null && !this.dailyMap.has(nextOverlayDate)) {
        activeDaysAllTime += 1;
      }
    }

    const dailySeries: DailyDurationPoint[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = toLocalDateStr(d);
      const stat = getDayStat(key);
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
      const sec = getDayStat(dateStr).totalSec;
      const active = sec > 0;
      if (active) monthlyActiveDays += 1;
      monthCells.push({
        date: dateStr,
        dayOfMonth: day,
        totalSec: sec,
        active,
      });
    }

    const sceneKeys = new Set<BuiltinBackgroundId>(this.sceneMap.keys());
    if (nextOverlayScene) sceneKeys.add(nextOverlayScene);
    const sceneStats: SceneDurationStat[] = [];
    for (const sceneId of sceneKeys) {
      const base = this.sceneMap.get(sceneId);
      let sec = base?.totalSec ?? 0;
      let count = base?.sessionsCount ?? 0;
      if (overlayEffective) {
        if (prevOverlayScene === sceneId) {
          sec -= prevOverlayDur;
          count -= 1;
        }
        if (nextOverlayScene === sceneId) {
          sec += nextOverlayDur;
          count += 1;
        }
      }
      if (count <= 0) continue;
      sceneStats.push({
        sceneId,
        sceneLabel: SCENE_LABELS[sceneId] ?? '窗前风景',
        totalSec: Math.max(0, sec),
        sessionsCount: count,
      });
    }
    sceneStats.sort((a, b) => b.totalSec - a.totalSec);

    const baseTop = this.ensureRecentTop();
    let recentSource = baseTop;
    if (overlayEffective) {
      const prevInTop = prevForOverlay
        ? baseTop.findIndex((item) => item.sessionId === overlayEffective.sessionId)
        : -1;
      if (prevInTop >= 0 && prevForOverlay && overlayEffective.startTime < prevForOverlay.startTime) {
        // Rare: live overlay moved backwards in startTime out of top-K; compute exact merged top-K
        const rebuilt: FocusSession[] = [];
        for (const s of this.sessionsById.values()) {
          insertIntoTopRecent(
            rebuilt,
            s.sessionId === overlayEffective.sessionId ? overlayEffective : s,
          );
        }
        recentSource = rebuilt;
      } else {
        const copyTop = baseTop.slice();
        if (prevInTop >= 0) {
          copyTop.splice(prevInTop, 1);
        }
        insertIntoTopRecent(copyTop, overlayEffective);
        recentSource = copyTop;
      }
    }

    const result: FocusAnalytics = {
      totalDurationSec,
      todayDurationSec,
      completedGoalsCount,
      totalSessions,
      activeDaysAllTime: Math.max(0, activeDaysAllTime),
      monthlyActiveDays,
      monthlyDaysInMonth: daysInMonth,
      monthLabel: `${year} 年 ${month + 1} 月`,
      monthCells,
      dailySeries,
      sceneStats,
      recentSessions: recentSource.map(toSessionSummary),
    };

    this.lastSnapshotKey = snapshotKey;
    this.lastSnapshotValue = result;
    return result;
  }

  private ensureRecentTop(): FocusSession[] {
    if (this.cachedRecentTop) return this.cachedRecentTop;
    const top: FocusSession[] = [];
    for (const s of this.sessionsById.values()) {
      insertIntoTopRecent(top, s);
    }
    this.cachedRecentTop = top;
    return top;
  }

  private applyDelta(session: FocusSession, sign: 1 | -1): void {
    const dur = safeDurationSec(session.durationSec);
    const goal = session.completedGoal ? 1 : 0;

    this.totalDurationSec = Math.max(0, this.totalDurationSec + sign * dur);
    this.completedGoalsCount = Math.max(0, this.completedGoalsCount + sign * goal);

    let dayEntry = this.dailyMap.get(session.date);
    if (!dayEntry && sign === 1) {
      dayEntry = { totalSec: 0, completedGoals: 0, count: 0 };
      this.dailyMap.set(session.date, dayEntry);
    }
    if (dayEntry) {
      dayEntry.totalSec = Math.max(0, dayEntry.totalSec + sign * dur);
      dayEntry.completedGoals = Math.max(0, dayEntry.completedGoals + sign * goal);
      dayEntry.count += sign;
      if (dayEntry.count <= 0) {
        this.dailyMap.delete(session.date);
      }
    }

    const sceneKey: BuiltinBackgroundId = session.sceneId ?? 'window-rain';
    let sceneEntry = this.sceneMap.get(sceneKey);
    if (!sceneEntry && sign === 1) {
      sceneEntry = { totalSec: 0, sessionsCount: 0 };
      this.sceneMap.set(sceneKey, sceneEntry);
    }
    if (sceneEntry) {
      sceneEntry.totalSec = Math.max(0, sceneEntry.totalSec + sign * dur);
      sceneEntry.sessionsCount += sign;
      if (sceneEntry.sessionsCount <= 0) {
        this.sceneMap.delete(sceneKey);
      }
    }
  }
}
