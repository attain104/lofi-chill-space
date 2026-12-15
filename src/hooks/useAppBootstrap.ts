import { useCallback, useEffect, useRef, useState } from 'react';
import { db, listAllSessions } from '../db';
import {
  clearPrewarmedRigAssets,
  getRigManifest,
  prewarmRigAssets,
} from '../engines/companionRigEngine';
import { sessionTracker } from '../engines/sessionTracker';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
} from '../store';
import type { FocusSession } from '../types';

export interface AppBootstrapState {
  loading: boolean;
  error: string | null;
  /** One-shot consumer for startup sessions so the historical array is freed after initial analytics. */
  consumeInitialSessions: () => FocusSession[] | null;
}

export function useAppBootstrap(): AppBootstrapState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const initialSessionsRef = useRef<FocusSession[] | null>(null);

  const consumeInitialSessions = useCallback(() => {
    const sessions = initialSessionsRef.current;
    initialSessionsRef.current = null;
    return sessions;
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        // Prewarm active 2.5D rig WebP fetches + ImageBitmap trims in parallel with IndexedDB boot
        const initialSpace = useSpaceStore.getState().settings;
        if (initialSpace.companionVisible) {
          prewarmRigAssets(getRigManifest(initialSpace.companionPack));
        }

        await db.open();
        if (!active) return;
        const existingSessions = await listAllSessions();
        if (!active) return;
        initialSessionsRef.current = existingSessions;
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
        clearPrewarmedRigAssets();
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

  return { loading, error, consumeInitialSessions };
}
