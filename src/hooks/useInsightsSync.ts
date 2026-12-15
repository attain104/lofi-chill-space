import { useCallback, useEffect, useRef, useState } from 'react';
import { listAllSessions } from '../db';
import {
  evaluateAndPersistAchievements,
  type EvaluatedAchievement,
} from '../engines/achievementEngine';
import { computeFocusAnalytics, type FocusAnalytics } from '../engines/analyticsEngine';
import { sessionTracker } from '../engines/sessionTracker';
import { useBondStore, useSpaceStore } from '../store';

export interface InsightsSyncResult {
  analytics: FocusAnalytics | null;
  achievements: EvaluatedAchievement[];
  todayPomodoros: number;
  toastQueue: EvaluatedAchievement[];
  dismissAchievementToast: () => void;
  refreshInsights: () => Promise<void>;
}

export function useInsightsSync(loading: boolean): InsightsSyncResult {
  const syncFocusMinutes = useBondStore((s) => s.syncFocusMinutes);
  const evaluateProgressFromSessions = useBondStore((s) => s.evaluateProgressFromSessions);

  const [analytics, setAnalytics] = useState<FocusAnalytics | null>(null);
  const [achievements, setAchievements] = useState<EvaluatedAchievement[]>([]);
  const [toastQueue, setToastQueue] = useState<EvaluatedAchievement[]>([]);
  const lastEvaluatedFlushRef = useRef<number | null>(null);

  const refreshInsights = useCallback(async () => {
    const persistedSessions = await listAllSessions();
    const active = sessionTracker.getSnapshot().activeSession;
    const mergedSessions = [...persistedSessions];

    if (active && active.durationSec >= 1) {
      const idx = mergedSessions.findIndex((s) => s.sessionId === active.sessionId);
      if (idx >= 0) {
        mergedSessions[idx] = active;
      } else {
        mergedSessions.unshift(active);
      }
    }

    const nextAnalytics = computeFocusAnalytics(mergedSessions);
    const { evaluated, newlyUnlocked } = await evaluateAndPersistAchievements({
      sessions: mergedSessions,
    });

    const noticeMode = useSpaceStore.getState().settings.storyUnlockNoticeMode ?? 'instant';
    setAnalytics(nextAnalytics);
    setAchievements(evaluated);
    void syncFocusMinutes(
      nextAnalytics.totalDurationSec,
      noticeMode === 'instant' ? undefined : { noticeMode },
    );
    void evaluateProgressFromSessions(
      mergedSessions,
      noticeMode === 'instant' ? undefined : { noticeMode },
    );
    if (newlyUnlocked.length > 0) {
      setToastQueue((prev) => [...prev, ...newlyUnlocked]);
    }
  }, [syncFocusMinutes, evaluateProgressFromSessions]);

  useEffect(() => {
    return sessionTracker.subscribe((snap) => {
      if (snap.lastFlushedAt && snap.lastFlushedAt !== lastEvaluatedFlushRef.current) {
        lastEvaluatedFlushRef.current = snap.lastFlushedAt;
        void refreshInsights();
      }
    });
  }, [refreshInsights]);

  useEffect(() => {
    if (!loading) {
      void refreshInsights();
    }
  }, [loading, refreshInsights]);

  const dismissAchievementToast = useCallback(() => {
    setToastQueue((prev) => prev.slice(1));
  }, []);

  const todayPomodoros =
    analytics?.dailySeries[analytics.dailySeries.length - 1]?.completedGoals ?? 0;

  return {
    analytics,
    achievements,
    todayPomodoros,
    toastQueue,
    dismissAchievementToast,
    refreshInsights,
  };
}
