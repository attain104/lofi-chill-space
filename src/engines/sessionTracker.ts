import { deleteSession, upsertSession } from '../db';
import type { BuiltinBackgroundId, FocusSession, SessionTrackingMode } from '../types';

export const HEARTBEAT_INTERVAL_MS = 30_000;
export const SILENCE_SPLIT_MS = 5 * 60 * 1000;
/** Single heartbeat gap over 15 min indicates OS sleep/hibernation; cap session at pre-sleep timestamp. */
export const SESSION_SLEEP_GUARD_MS = 15 * 60 * 1000;

export type SessionMutation =
  | { seq: number; kind: 'upsert'; session: FocusSession }
  | { seq: number; kind: 'delete'; sessionId: string };

const MAX_RETAINED_MUTATIONS = 128;

export interface SessionSnapshot {
  activeSession: FocusSession | null;
  lastFlushedAt: number | null;
  totalHeartbeats: number;
  /** Monotonic sequence counter incremented on every persisted session upsert or delete. */
  mutationSeq: number;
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
  private isPausedForBreak = false;
  private lastActivityAt = 0;
  private lastFlushedAt: number | null = null;
  private totalHeartbeats = 0;
  private mutationSeq = 0;
  private mutationLog: SessionMutation[] = [];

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
      mutationSeq: this.mutationSeq,
    };
  }

  /**
   * Returns all persisted session mutations since `sinceSeq` so incremental analytics caches
   * can apply O(1) deltas without rescanning IndexedDB on every 30s heartbeat.
   */
  getMutationsSince(sinceSeq: number): {
    overflow: boolean;
    latestSeq: number;
    mutations: SessionMutation[];
  } {
    if (sinceSeq >= this.mutationSeq) {
      return { overflow: false, latestSeq: this.mutationSeq, mutations: [] };
    }
    const oldest = this.mutationLog[0];
    if (!oldest || sinceSeq < oldest.seq - 1) {
      return { overflow: true, latestSeq: this.mutationSeq, mutations: [] };
    }
    const pending = this.mutationLog.filter((m) => m.seq > sinceSeq);
    return { overflow: false, latestSeq: this.mutationSeq, mutations: pending };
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
      // Never retag an already-completed Pomodoro/Stopwatch session when user switches mode afterwards
      if (this.current.completedGoal) {
        void this.sealAndFlush(this.current.endTime || this.lastActivityAt);
        return;
      }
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
   * Pauses focus session recording during Pomodoro break phases so rest minutes
   * are never counted as verified focus duration.
   */
  setPausedForBreak(inBreak: boolean): void {
    this.isPausedForBreak = inBreak;
    if (inBreak) {
      this.isActiveTimerRunning = false;
      if (this.current) {
        void this.sealAndFlush(this.current.endTime || this.lastActivityAt);
      }
    }
  }

  /**
   * Keeps the companion session alive while Pomodoro / Stopwatch is actively ticking,
   * even when the user is working in another app or reading physical books!
   */
  setActiveTimerRunning(running: boolean): void {
    if (running) {
      this.isPausedForBreak = false;
    }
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
    if (this.isPausedForBreak) return;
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

  /**
   * Explicitly seals the current active session (e.g., when a Pomodoro focus round finishes)
   * so consecutive rounds persist as distinct FocusSession entries instead of collapsing into one.
   */
  async sealCurrentSession(forcedEndTime?: number): Promise<void> {
    await this.sealAndFlush(forcedEndTime);
  }

  /**
   * Rolls back unverified idle/away duration already flushed to IndexedDB on the active session.
   * When `sealAfter` is true (trim-and-stop), persists the trimmed snapshot and closes the session
   * immediately so subsequent heartbeats or Date.now() cannot re-inflate the trimmed span.
   * When `sealAfter` is false (discard-and-resume), shifts `startTime` forward to `now - nextDuration`
   * so continued focusing accrues cleanly on top of the kept duration.
   */
  async trimCurrentSession(
    trimSec: number,
    revokeGoal = false,
    sealAfter = false,
    frozenTotalSec?: number,
  ): Promise<void> {
    if (!this.current) return;
    const now = Date.now();
    const safeTrim = Number.isFinite(trimSec) && trimSec > 0 ? Math.floor(trimSec) : 0;
    const liveDuration =
      typeof frozenTotalSec === 'number' && Number.isFinite(frozenTotalSec) && frozenTotalSec >= 0
        ? Math.floor(frozenTotalSec)
        : Math.max(
            this.current.durationSec,
            Math.max(0, Math.floor((now - this.current.startTime) / 1000)),
          );
    const nextDuration = Math.max(0, liveDuration - safeTrim);

    this.current.durationSec = nextDuration;
    if (sealAfter) {
      this.current.endTime = Math.max(
        this.current.startTime,
        this.current.startTime + nextDuration * 1000,
      );
    } else {
      this.current.startTime = now - nextDuration * 1000;
      this.current.endTime = now;
    }
    if (revokeGoal) {
      this.current.completedGoal = false;
    }
    this.lastActivityAt = now;
    this.dirty = false;

    const snapshot: FocusSession = { ...this.current };
    if (snapshot.durationSec < 5 && !snapshot.completedGoal) {
      const doomedId = snapshot.sessionId;
      this.stopTimers();
      this.current = null;
      if (typeof deleteSession === 'function') {
        await deleteSession(doomedId).catch(() => {});
      }
      this.recordMutation({ kind: 'delete', sessionId: doomedId });
      this.lastFlushedAt = now;
      this.emit();
      return;
    }

    if (sealAfter) {
      this.stopTimers();
      this.current = null;
    }

    await upsertSession(snapshot);
    this.recordMutation({ kind: 'upsert', session: snapshot });
    this.lastFlushedAt = now;
    this.emit();
  }

  /**
   * Discards in-memory session state without writing to IndexedDB (used during backup restore
   * so stale pre-restore memory never overwrites restored data on the next heartbeat).
   */
  discardCurrentSession(): void {
    this.stopTimers();
    this.current = null;
    this.dirty = false;
    this.isActiveTimerRunning = false;
    this.isPausedForBreak = false;
    this.lastActivityAt = 0;
    this.emit();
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
      // Split live sessions across local midnight so post-midnight minutes count towards the new day
      const todayKey = toLocalDateString(now);
      if (this.current.date !== todayKey) {
        const midnightDate = new Date(now);
        midnightDate.setHours(0, 0, 0, 0);
        const midnightMs = midnightDate.getTime();
        if (midnightMs > this.current.startTime) {
          // Cap previous-day slice strictly at midnight (never double-count post-midnight seconds)
          const prevSlice: FocusSession = {
            ...this.current,
            endTime: midnightMs,
            durationSec: Math.max(0, Math.round((midnightMs - this.current.startTime) / 1000)),
          };
          // Synchronously transition to the new day's continuation slice BEFORE awaiting DB persistence
          // so concurrent flushes or sealing never overwrite or duplicate the midnight split
          const continuation: FocusSession = {
            sessionId: crypto.randomUUID(),
            date: todayKey,
            startTime: midnightMs,
            endTime: now,
            durationSec: Math.max(0, Math.round((now - midnightMs) / 1000)),
            interruptions: 0,
            trackingMode: this.currentMode,
            completedGoal: false,
            sceneId: this.currentSceneId,
            linkedTodoId: this.currentLinkedTodoId,
          };
          this.current = continuation;
          this.lastActivityAt = now;
          if (prevSlice.durationSec >= 5 || prevSlice.completedGoal) {
            await upsertSession(prevSlice);
            this.recordMutation({ kind: 'upsert', session: prevSlice });
            // Abort if this.current was sealed, discarded, or replaced while awaiting persistence
            if (this.current !== continuation) return;
          }
        }
      }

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
    this.recordMutation({ kind: 'upsert', session: snapshot });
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
      this.recordMutation({ kind: 'upsert', session: sessionToSeal });
      this.lastFlushedAt = Date.now();
      this.emit();
    }
  }

  private startTimers(): void {
    this.stopTimers();
    this.heartbeatTimerId = window.setInterval(() => {
      if (!this.current || this.isPausedForBreak) return;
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

  private recordMutation(
    mutation: { kind: 'upsert'; session: FocusSession } | { kind: 'delete'; sessionId: string },
  ): void {
    this.mutationSeq += 1;
    const entry: SessionMutation =
      mutation.kind === 'upsert'
        ? { seq: this.mutationSeq, kind: 'upsert', session: { ...mutation.session } }
        : { seq: this.mutationSeq, kind: 'delete', sessionId: mutation.sessionId };
    this.mutationLog.push(entry);
    if (this.mutationLog.length > MAX_RETAINED_MUTATIONS) {
      this.mutationLog.splice(0, this.mutationLog.length - MAX_RETAINED_MUTATIONS);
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
