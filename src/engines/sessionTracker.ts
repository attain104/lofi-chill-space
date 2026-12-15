import { upsertSession } from '../db';
import type { BuiltinBackgroundId, FocusSession, SessionTrackingMode } from '../types';

export const HEARTBEAT_INTERVAL_MS = 30_000;
export const SILENCE_SPLIT_MS = 5 * 60 * 1000;
/** Single heartbeat gap over 15 min indicates OS sleep/hibernation; cap session at pre-sleep timestamp. */
export const SESSION_SLEEP_GUARD_MS = 15 * 60 * 1000;

export interface SessionSnapshot {
  activeSession: FocusSession | null;
  lastFlushedAt: number | null;
  totalHeartbeats: number;
}

type SnapshotListener = (snapshot: SessionSnapshot) => void;

function toLocalDateString(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Pure TypeScript focus & companion session tracker (React-free).
 * - 30s heartbeat persistence to IndexedDB
 * - 5-minute idle splitter (when active timer is NOT running)
 * - Keeps session alive continuously while an active Pomodoro/Stopwatch timer is running
 */
export class SessionTracker {
  private current: FocusSession | null = null;
  private currentMode: SessionTrackingMode = 'pomodoro';
  private currentSceneId: BuiltinBackgroundId = 'window-rain';
  private currentLinkedTodoId: string | undefined = undefined;
  private isActiveTimerRunning = false;
  private lastActivityAt = 0;
  private lastFlushedAt: number | null = null;
  private totalHeartbeats = 0;

  private heartbeatTimerId: number | null = null;
  private silenceTimerId: number | null = null;
  private dirty = false;
  private isHidden = false;

  private listeners = new Set<SnapshotListener>();
  private boundVisibilityHandler: (() => void) | null = null;
  private boundBeforeUnloadHandler: (() => void) | null = null;

  constructor() {
    this.attachBrowserLifecycle();
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): SessionSnapshot {
    return {
      activeSession: this.current ? { ...this.current } : null,
      lastFlushedAt: this.lastFlushedAt,
      totalHeartbeats: this.totalHeartbeats,
    };
  }

  startSession(mode?: SessionTrackingMode, sceneId?: BuiltinBackgroundId): void {
    if (mode) this.currentMode = mode;
    if (sceneId) this.currentSceneId = sceneId;

    if (this.current) {
      this.current.trackingMode = this.currentMode;
      this.current.sceneId = this.currentSceneId;
      this.applyInteraction(Date.now());
      return;
    }

    this.openNewSession();
  }

  setTrackingMode(mode: SessionTrackingMode): void {
    this.currentMode = mode;
    if (this.current) {
      this.current.trackingMode = mode;
      this.dirty = true;
      this.emit();
    }
  }

  setSceneId(sceneId: BuiltinBackgroundId): void {
    this.currentSceneId = sceneId;
    if (this.current) {
      this.current.sceneId = sceneId;
      this.dirty = true;
      this.emit();
    }
  }

  /** Links the active session (and future sessions) to a To-Do item. */
  setLinkedTodoId(todoId: string | null): void {
    this.currentLinkedTodoId = todoId ?? undefined;
    if (this.current) {
      this.current.linkedTodoId = this.currentLinkedTodoId;
      this.dirty = true;
      this.emit();
    }
  }

  /**
   * Keeps the companion session alive while Pomodoro / Stopwatch is actively ticking,
   * even when the user is working in another app or reading physical books!
   */
  setActiveTimerRunning(running: boolean): void {
    this.isActiveTimerRunning = running;
    if (running) {
      const now = Date.now();
      if (!this.current) {
        this.openNewSession();
      } else if (
        this.lastActivityAt > 0 &&
        now - this.lastActivityAt >= SESSION_SLEEP_GUARD_MS
      ) {
        // Seal stale pre-sleep session before resuming so OS sleep never inflates focus hours
        void this.sealAndFlush(this.lastActivityAt);
        this.openNewSession();
      } else {
        this.lastActivityAt = Math.max(this.lastActivityAt, now);
        this.resetSilenceTimer();
      }
    } else {
      this.resetSilenceTimer();
    }
  }

  recordInteraction(): void {
    const now = Date.now();

    if (!this.current) {
      this.openNewSession();
      this.applyInteraction(now);
      return;
    }

    if (
      this.lastActivityAt > 0 &&
      (now - this.lastActivityAt >= SESSION_SLEEP_GUARD_MS ||
        (!this.isActiveTimerRunning && now - this.lastActivityAt >= SILENCE_SPLIT_MS))
    ) {
      void this.sealAndFlush(this.lastActivityAt);
      this.openNewSession();
      this.applyInteraction(now);
      return;
    }

    this.applyInteraction(now);
  }

  recordInterruption(): void {
    if (!this.current) return;
    this.current.interruptions += 1;
    this.dirty = true;
    this.emit();
  }

  markCompletedGoal(): void {
    if (!this.current) {
      this.openNewSession();
    }
    if (!this.current) return;
    this.current.completedGoal = true;
    this.dirty = true;
    void this.flush(true);
  }

  async flush(force = false): Promise<void> {
    if (!this.current) return;
    if (!this.dirty && !force) return;

    const now = Date.now();
    // Guard against overnight laptop sleep inflating a single session into 24h+
    if (this.lastActivityAt > 0 && now - this.lastActivityAt >= SESSION_SLEEP_GUARD_MS) {
      await this.sealAndFlush(this.lastActivityAt);
      return;
    }
    const isBackwardsClockSkew = this.lastActivityAt > 0 && now < this.lastActivityAt;
    if (!isBackwardsClockSkew) {
      if (this.isActiveTimerRunning) {
        this.lastActivityAt = now;
      }
      const effectiveEnd = Math.max(
        this.current.startTime,
        this.current.endTime,
        this.isActiveTimerRunning ? now : Math.min(now, this.lastActivityAt + SILENCE_SPLIT_MS),
      );
      this.current.endTime = effectiveEnd;
      this.current.durationSec = Math.max(
        this.current.durationSec,
        Math.round((this.current.endTime - this.current.startTime) / 1000),
      );
    }

    const snapshot: FocusSession = { ...this.current };
    this.dirty = false;
    this.lastFlushedAt = now;
    this.totalHeartbeats += 1;

    await upsertSession(snapshot);
    this.emit();
  }

  async dispose(): Promise<void> {
    this.stopTimers();
    this.detachBrowserLifecycle();
    await this.sealAndFlush();
  }

  private openNewSession(): void {
    const now = Date.now();
    this.lastActivityAt = now;
    this.dirty = true;

    this.current = {
      sessionId: crypto.randomUUID(),
      date: toLocalDateString(now),
      startTime: now,
      endTime: now,
      durationSec: 0,
      interruptions: 0,
      trackingMode: this.currentMode,
      completedGoal: false,
      sceneId: this.currentSceneId,
      linkedTodoId: this.currentLinkedTodoId,
    };

    this.startTimers();
    this.emit();
  }

  private applyInteraction(now: number): void {
    if (!this.current) return;

    if (this.lastActivityAt > 0 && now < this.lastActivityAt) {
      this.resetSilenceTimer();
      return;
    }

    this.lastActivityAt = now;
    this.current.endTime = Math.max(this.current.endTime, now);
    this.current.durationSec = Math.max(
      this.current.durationSec,
      Math.round((this.current.endTime - this.current.startTime) / 1000),
    );

    this.dirty = true;
    this.resetSilenceTimer();
    this.emit();
  }

  private async sealAndFlush(forcedEndTime?: number): Promise<void> {
    this.stopTimers();
    if (!this.current) return;

    const sessionToSeal: FocusSession = { ...this.current };
    const end = Math.max(
      sessionToSeal.startTime,
      sessionToSeal.endTime,
      forcedEndTime ?? this.lastActivityAt ?? Date.now(),
    );
    sessionToSeal.endTime = end;
    sessionToSeal.durationSec = Math.max(
      sessionToSeal.durationSec,
      Math.round((end - sessionToSeal.startTime) / 1000),
    );

    // Clear active session synchronously before awaiting I/O so a newly opened session is never clobbered
    this.current = null;
    this.dirty = false;
    this.emit();

    if (sessionToSeal.durationSec >= 5 || sessionToSeal.completedGoal) {
      await upsertSession(sessionToSeal);
      this.lastFlushedAt = Date.now();
      this.emit();
    }
  }

  private startTimers(): void {
    this.stopTimers();
    this.heartbeatTimerId = window.setInterval(() => {
      if (!this.current) return;
      // Unlike an e-reader, a companion Pomodoro timer IS expected to run in background/side-window!
      if (this.isHidden && !this.isActiveTimerRunning) return;

      const now = Date.now();
      if (this.isActiveTimerRunning || now - this.lastActivityAt < SILENCE_SPLIT_MS) {
        this.dirty = true;
        void this.flush(true);
      }
    }, HEARTBEAT_INTERVAL_MS);

    this.resetSilenceTimer();
  }

  private resetSilenceTimer(): void {
    if (this.silenceTimerId !== null) {
      window.clearTimeout(this.silenceTimerId);
      this.silenceTimerId = null;
    }
    if (this.isActiveTimerRunning) return;

    this.silenceTimerId = window.setTimeout(() => {
      if (!this.current || this.isActiveTimerRunning) return;
      void this.sealAndFlush(this.lastActivityAt);
    }, SILENCE_SPLIT_MS);
  }

  private stopTimers(): void {
    if (this.heartbeatTimerId !== null) {
      window.clearInterval(this.heartbeatTimerId);
      this.heartbeatTimerId = null;
    }
    if (this.silenceTimerId !== null) {
      window.clearTimeout(this.silenceTimerId);
      this.silenceTimerId = null;
    }
  }

  private attachBrowserLifecycle(): void {
    this.boundVisibilityHandler = () => {
      if (document.hidden) {
        this.isHidden = true;
        if (this.current) {
          this.dirty = true;
          void this.flush(true);
        }
      } else {
        this.isHidden = false;
        if (this.current) {
          const now = Date.now();
          const gapMs = now - this.lastActivityAt;
          if (
            this.lastActivityAt > 0 &&
            (gapMs >= SESSION_SLEEP_GUARD_MS ||
              (!this.isActiveTimerRunning && gapMs >= SILENCE_SPLIT_MS))
          ) {
            void this.sealAndFlush(this.lastActivityAt);
            this.openNewSession();
          } else {
            this.lastActivityAt = Math.max(this.lastActivityAt, now);
            this.resetSilenceTimer();
          }
        }
      }
    };

    this.boundBeforeUnloadHandler = () => {
      void this.flush(true);
    };

    document.addEventListener('visibilitychange', this.boundVisibilityHandler);
    window.addEventListener('beforeunload', this.boundBeforeUnloadHandler);
  }

  private detachBrowserLifecycle(): void {
    if (this.boundVisibilityHandler) {
      document.removeEventListener('visibilitychange', this.boundVisibilityHandler);
      this.boundVisibilityHandler = null;
    }
    if (this.boundBeforeUnloadHandler) {
      window.removeEventListener('beforeunload', this.boundBeforeUnloadHandler);
      this.boundBeforeUnloadHandler = null;
    }
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}

export const sessionTracker = new SessionTracker();
