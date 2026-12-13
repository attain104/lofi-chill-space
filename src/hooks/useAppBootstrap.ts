import { useEffect, useState } from 'react';
import { db, listAllSessions } from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useTimerStore,
} from '../store';

export interface AppBootstrapState {
  loading: boolean;
  error: string | null;
}

export function useAppBootstrap(): AppBootstrapState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        await db.open();
        if (!active) return;
        const existingSessions = await listAllSessions();
        if (!active) return;
        await Promise.all([
          useProductivityStore.getState().load(),
          useAmbienceStore.getState().refreshMusicTracks(),
          useBondStore.getState().load(existingSessions),
        ]);
        if (!active) return;
        const timerMode = useTimerStore.getState().settings.mode;
        const builtinImageId = useAmbienceStore.getState().settings.builtinImageId;
        sessionTracker.startSession(timerMode, builtinImageId);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : '本地数据库初始化失败');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  return { loading, error };
}
