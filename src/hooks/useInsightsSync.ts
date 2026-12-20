import { useCallback, useEffect, useRef, useState } from 'react';
import { listAllSessions } from '../db';
import {
  evaluateAndPersistAchievements,
  type EvaluatedAchievement,
} from '../engines/achievementEngine';
import { FocusAnalyticsCache, type FocusAnalytics } from '../engines/analyticsEngine';
import { sessionTracker } from '../engines/sessionTracker';
import { useBondStore, useSpaceStore } from '../store';
import type { FocusSession } from '../types';

export interface InsightsRefreshOptions {
  preloadedSessions?: FocusSession[];
  forceReload?: boolean;
}

export interface InsightsSyncResult {
  analytics: FocusAnalytics | null;
  achievements: EvaluatedAchievement[];
  todayPomodoros: number;
  toastQueue: EvaluatedAchievement[];
  dismissAchievementToast: () => void;
  refreshInsights: (input?: FocusSession[] | InsightsRefreshOptions) => Promise<void>;
}

export function useInsightsSync(
  loading: boolean,
  consumeInitialSessions?: () => FocusSession[] | null,
): InsightsSyncResult {
  const syncFocusMinutes = useBondStore((s) => s.syncFocusMinutes);
  const evaluateProgressFromSessions = useBondStore((s) => s.evaluateProgressFromSessions);

  const [analytics, setAnalytics] = useState<FocusAnalytics | null>(null);
  const [achievements, setAchievements] = useState<EvaluatedAchievement[]>([]);
  const [toastQueue, setToastQueue] = useState<EvaluatedAchievement[]>([]);
  const lastEvaluatedFlushRef = useRef<number | null>(null);
  const lastMutationSeqRef = useRef<number>(0);
  const cacheRef = useRef<FocusAnalyticsCache | null>(null);
  if (!cacheRef.current) {
    cacheRef.current = new FocusAnalyticsCache();
  }
  const consumeInitialSessionsRef = useRef(consumeInitialSessions);
  consumeInitialSessionsRef.current = consumeInitialSessions;
  const initialHydratedRef = useRef(false);

  const refreshInsights = useCallback(
    async (input?: FocusSession[] | InsightsRefreshOptions) => {
      const cache = cacheRef.current!;
      const preloadedSessions = Array.isArray(input) ? input : input?.preloadedSessions;
      const forceReload = !Array.isArray(input) && Boolean(input?.forceReload);

      if (preloadedSessions) {
        cache.hydrate(preloadedSessions);
        lastMutationSeqRef.current = sessionTracker.getSnapshot().mutationSeq;
      } else if (forceReload || !cache.isHydrated()) {
        const persistedSessions = await listAllSessions();
        cache.hydrate(persistedSessions);
        lastMutationSeqRef.current = sessionTracker.getSnapshot().mutationSeq;
      } else {
        const delta = sessionTracker.getMutationsSince(lastMutationSeqRef.current);
        if (delta.overflow) {
          const persistedSessions = await listAllSessions();
          cache.hydrate(persistedSessions);
          lastMutationSeqRef.current = sessionTracker.getSnapshot().mutationSeq;
        } else {
          for (const mutation of delta.mutations) {
            if (mutation.kind === 'upsert') {
              cache.upsert(mutation.session);
            } else {
              cache.remove(mutation.sessionId);
            }
          }
          lastMutationSeqRef.current = delta.latestSeq;
        }
      }

      const active = sessionTracker.getSnapshot().activeSession;
      const nextAnalytics = cache.snapshot(new Date(), active);
      const mergedSessions = cache.getAllSessions(active);

      const { evaluated, newlyUnlocked } = await evaluateAndPersistAchievements({
        sessions: mergedSessions,
      });

      const noticeMode = useSpaceStore.getState().settings.storyUnlockNoticeMode ?? 'instant';
      setAnalytics((prev) => (prev === nextAnalytics ? prev : nextAnalytics));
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
    },
    [syncFocusMinutes, evaluateProgressFromSessions],
  );

  useEffect(() => {
    return sessionTracker.subscribe((snap) => {
      if (
        (snap.lastFlushedAt && snap.lastFlushedAt !== lastEvaluatedFlushRef.current) ||
        snap.mutationSeq !== lastMutationSeqRef.current
      ) {
        lastEvaluatedFlushRef.current = snap.lastFlushedAt;
        void refreshInsights();
      }
    });
  }, [refreshInsights]);

  useEffect(() => {
    if (!loading && !initialHydratedRef.current) {
      initialHydratedRef.current = true;
      const preloaded = consumeInitialSessionsRef.current?.() ?? undefined;
      void refreshInsights(preloaded);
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
