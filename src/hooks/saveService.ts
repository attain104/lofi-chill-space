import { useEffect, useRef } from 'react';
import {
  exportLocalBackup,
  getLocalDataCounts,
  importLocalBackup,
  saveLocalSnapshot,
  type BackupImportSummary,
  type ChillSpaceBackupPayload,
  type SaveSnapshotMeta,
} from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
} from '../store';
import type { SaveSnapshotKind } from '../types';
import { toLocalDateKey } from '../utils/date';
import {
  isDesktopRuntime,
  writeNativeSaveSnapshotWithStatus,
} from '../utils/desktopWindow';

const AUTO_SAVE_MIN_INTERVAL_MS = 10 * 60 * 1000;

export interface CreateSnapshotResult {
  record: SaveSnapshotMeta;
  payload: ChillSpaceBackupPayload;
  deduplicated: boolean;
  syncedToDisk: boolean;
  latestMirrored: boolean;
  diskError?: string;
}

export interface SafeRestoreResult {
  summary: BackupImportSummary;
  rollbackSnapshot: SaveSnapshotMeta | null;
  clearedCredentialKinds: Array<'ai' | 'voice'>;
  diskWarning?: string;
}

function formatFilenameTimestamp(epochMs: number): string {
  const d = new Date(epochMs);
  const datePart = toLocalDateKey(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${datePart}_${hh}${mm}${ss}`;
}

export async function flushAllPendingData(): Promise<void> {
  const prod = useProductivityStore.getState();
  await Promise.all([
    prod.flushFocus(),
    prod.flushMemos(),
    prod.flushDiaries(),
    sessionTracker.flush(true),
  ]);
}

export async function buildCurrentBackupPayload(): Promise<ChillSpaceBackupPayload> {
  await flushAllPendingData();
  const spaceSettings = useSpaceStore.getState().settings;
  const timerSettings = useTimerStore.getState().settings;
  const ambienceSettings = useAmbienceStore.getState().settings;
  const activeTodoId = useProductivityStore.getState().activeTodoId;

  return exportLocalBackup({
    spaceSettings,
    timerSettings,
    ambienceSettings,
    activeTodoId,
  });
}

export async function hasMeaningfulLocalData(): Promise<boolean> {
  const counts = await getLocalDataCounts();
  if (
    counts.sessionsCount > 0 ||
    counts.todosCount > 0 ||
    counts.memosCount > 0 ||
    counts.diariesCount > 0 ||
    counts.schedulesCount > 0 ||
    counts.focusLogsCount > 0
  ) {
    return true;
  }
  const bond = useBondStore.getState().progress;
  return (bond.bondExp ?? 0) > 0 || (bond.verifiedFocusSec ?? 0) > 0;
}

export async function createRollingSnapshot(
  kind: SaveSnapshotKind,
  label: string,
  options?: { deduplicateByChecksum?: boolean; mirrorDisk?: boolean },
): Promise<CreateSnapshotResult> {
  const payload = await buildCurrentBackupPayload();
  const { record, deduplicated } = await saveLocalSnapshot(kind, label, payload, {
    deduplicateByChecksum: options?.deduplicateByChecksum,
  });

  let syncedToDisk = false;
  let latestMirrored = false;
  let diskError: string | undefined;
  const shouldMirrorLatest = kind !== 'pre-restore';
  if (options?.mirrorDisk !== false && isDesktopRuntime() && !deduplicated) {
    const filename = `${kind}-${formatFilenameTimestamp(record.createdAt)}.json`;
    const writeRes = await writeNativeSaveSnapshotWithStatus(
      filename,
      JSON.stringify(payload, null, 2),
      shouldMirrorLatest,
    );
    if (writeRes.ok) {
      syncedToDisk = true;
      latestMirrored = shouldMirrorLatest ? writeRes.meta.latestMirrored !== false : true;
      if (shouldMirrorLatest && writeRes.meta.latestMirrored === false) {
        diskError = writeRes.meta.latestMirrorError
          ? `最新镜像 latest.json 写入失败：${writeRes.meta.latestMirrorError}`
          : '快照已写入，但更新 latest.json 失败';
      }
    } else {
      diskError = writeRes.error;
    }
  }

  return {
    record,
    payload,
    deduplicated,
    syncedToDisk,
    latestMirrored,
    ...(diskError ? { diskError } : {}),
  };
}

/**
 * Restores a validated backup payload atomically:
 * 1. Captures an automatic `pre-restore` rollback snapshot unless skipped or local DB is empty.
 * 2. Discards stale in-memory timers & buffers so they cannot overwrite restored data.
 * 3. Writes structured tables inside a Dexie transaction (preserving `saveSnapshots` & `ambienceAssets`).
 * 4. Restores Space, Timer, sanitized Ambience preferences (keeping local API keys safe), and activeTodoId.
 */
export async function restoreBackupPayloadSafely(
  payload: ChillSpaceBackupPayload,
  options: {
    skipPreRestoreSnapshot?: boolean;
    onDataRestored: () => Promise<void>;
  },
): Promise<SafeRestoreResult> {
  let rollbackSnapshot: SaveSnapshotMeta | null = null;
  if (!options.skipPreRestoreSnapshot) {
    // Flush any debounced memos/diaries/focus FIRST so newly written edits are never lost
    await flushAllPendingData();
    if (await hasMeaningfulLocalData()) {
      const snap = await createRollingSnapshot('pre-restore', '恢复前自动保护点', {
        deduplicateByChecksum: false,
        mirrorDisk: true,
      });
      rollbackSnapshot = snap.record;
    }
  }

  // Clear stale in-memory session & timer buffers before overwriting IndexedDB
  sessionTracker.discardCurrentSession();
  useTimerStore.getState().resetTimer();
  useProductivityStore.getState().cancelPendingBuffers();

  const summary = await importLocalBackup(payload);

  const clearedCredentialKinds: Array<'ai' | 'voice'> = [];
  if (payload.preferences?.spaceSettings) {
    const beforeSettings = useSpaceStore.getState().settings;
    const hadAiKey = Boolean(beforeSettings.ai?.apiKey?.trim());
    const hadVoiceKey = Boolean(beforeSettings.voice.customApiKey?.trim());
    useSpaceStore.getState().updateSettings(payload.preferences.spaceSettings);
    const afterSettings = useSpaceStore.getState().settings;
    if (hadAiKey && !afterSettings.ai?.apiKey?.trim()) {
      clearedCredentialKinds.push('ai');
    }
    if (hadVoiceKey && !afterSettings.voice.customApiKey?.trim()) {
      clearedCredentialKinds.push('voice');
    }
  }
  if (payload.preferences?.timerSettings) {
    useTimerStore.getState().updateSettings(payload.preferences.timerSettings);
  }
  if (payload.preferences?.ambienceSettings) {
    // Keep local custom Blob pointers cleared when restoring portable settings so no broken assets render
    useAmbienceStore.getState().updateSettings({
      ...payload.preferences.ambienceSettings,
      customImageAssetId: null,
      customAmbientAssetId: null,
      customMusicAssetId: null,
    });
  }

  await options.onDataRestored();

  // Reconcile activeTodoId explicitly against backup preferences (including null when backup had no active todo)
  const prod = useProductivityStore.getState();
  if (payload.preferences && 'activeTodoId' in payload.preferences) {
    const desiredTodoId = payload.preferences.activeTodoId ?? null;
    const validDesired =
      desiredTodoId && prod.todos.some((item) => item.id === desiredTodoId && !item.completed)
        ? desiredTodoId
        : null;
    await prod.setActiveTodo(validDesired);
  } else if (
    prod.activeTodoId &&
    !prod.todos.some((item) => item.id === prod.activeTodoId && !item.completed)
  ) {
    await prod.setActiveTodo(null);
  }

  // Mirror restored state into desktop latest.json so disk stays aligned with active DB
  let diskWarning: string | undefined;
  if (isDesktopRuntime()) {
    const postRestore = await buildCurrentBackupPayload();
    const mirrorRes = await writeNativeSaveSnapshotWithStatus(
      `restored-${formatFilenameTimestamp(Date.now())}.json`,
      JSON.stringify(postRestore, null, 2),
      true,
    );
    if (!mirrorRes.ok) {
      diskWarning = `数据已恢复，但同步写入本地磁盘失败：${mirrorRes.error}`;
    } else if (mirrorRes.meta.latestMirrored === false) {
      diskWarning = mirrorRes.meta.latestMirrorError
        ? `数据已恢复，但更新 latest.json 失败：${mirrorRes.meta.latestMirrorError}`
        : '数据已恢复，但更新 latest.json 失败';
    }
  }

  return {
    summary,
    rollbackSnapshot,
    clearedCredentialKinds,
    ...(diskWarning ? { diskWarning } : {}),
  };
}

/**
 * Silently maintains rolling auto-snapshots (Dexie + Desktop AppData disk):
 * - Once shortly after startup when local user data exists (checksum-deduplicated)
 * - Whenever a Pomodoro focus round or Stopwatch goal completes
 * - Throttled on window hide/blur (at most once every 10 minutes)
 */
export function useAutoSaveSnapshots(ready: boolean): void {
  const lastAutoSaveAtRef = useRef<number>(0);
  const runningRef = useRef<boolean>(false);

  useEffect(() => {
    if (!ready) return;

    const triggerAutoSnapshot = async (reason: string, forceThrottleBypass = false) => {
      if (runningRef.current) return;
      const now = Date.now();
      if (!forceThrottleBypass && now - lastAutoSaveAtRef.current < AUTO_SAVE_MIN_INTERVAL_MS) {
        return;
      }
      runningRef.current = true;
      try {
        if (!(await hasMeaningfulLocalData())) return;
        await createRollingSnapshot('auto', reason, {
          deduplicateByChecksum: true,
          mirrorDisk: true,
        });
        lastAutoSaveAtRef.current = Date.now();
      } catch {
        // Silent background safeguard; never interrupt user flow
      } finally {
        runningRef.current = false;
      }
    };

    const startupTimer = window.setTimeout(() => {
      void triggerAutoSnapshot('启动自动存档', true);
    }, 5000);

    const unsubTimer = useTimerStore.subscribe((state, prev) => {
      const completedPomodoro =
        prev.status === 'running' && state.status === 'completed' && state.phase === 'focus';
      const completedStopwatchGoal =
        state.settings.mode === 'stopwatch' && !prev.goalTriggered && state.goalTriggered;
      if (completedPomodoro || completedStopwatchGoal) {
        void triggerAutoSnapshot('专注完成自动存档', true);
      }
    });

    const onVisibility = () => {
      if (document.hidden) {
        void triggerAutoSnapshot('后台自动存档', false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(startupTimer);
      unsubTimer();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ready]);
}
