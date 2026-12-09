import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FocusSession } from '../types';

const upsertSessionMock = vi.hoisted(() =>
  vi.fn<(session: FocusSession) => Promise<void>>(async () => {}),
);

vi.mock('../db', () => ({
  upsertSession: upsertSessionMock,
}));

import {
  HEARTBEAT_INTERVAL_MS,
  SESSION_SLEEP_GUARD_MS,
  SILENCE_SPLIT_MS,
  SessionTracker,
} from './sessionTracker';

describe('SessionTracker', () => {
  let tracker: SessionTracker;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 10, 0, 0));
    upsertSessionMock.mockClear();
    tracker = new SessionTracker();
  });

  afterEach(async () => {
    await tracker.dispose();
    vi.useRealTimers();
  });

  it('persists active session on 30s heartbeat with scene and linked todo metadata', async () => {
    tracker.setLinkedTodoId('todo-42');
    tracker.startSession('pomodoro', 'bamboo-courtyard');

    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);

    expect(upsertSessionMock).toHaveBeenCalledTimes(1);
    const saved = upsertSessionMock.mock.calls[0]?.[0];
    expect(saved).toMatchObject({
      trackingMode: 'pomodoro',
      sceneId: 'bamboo-courtyard',
      linkedTodoId: 'todo-42',
      durationSec: 30,
    });
  });

  it('seals session after 5 minutes of silence when no active timer is running', async () => {
    tracker.startSession('passive', 'window-rain');
    vi.advanceTimersByTime(10_000);
    tracker.recordInteraction();

    const firstId = tracker.getSnapshot().activeSession?.sessionId;
    expect(firstId).toBeTruthy();

    await vi.advanceTimersByTimeAsync(SILENCE_SPLIT_MS);
    expect(tracker.getSnapshot().activeSession).toBeNull();

    tracker.recordInteraction();
    const secondId = tracker.getSnapshot().activeSession?.sessionId;
    expect(secondId).toBeTruthy();
    expect(secondId).not.toBe(firstId);
  });

  it('keeps session alive continuously across silence when an active timer is running', async () => {
    tracker.startSession('pomodoro', 'window-rain');
    tracker.setActiveTimerRunning(true);

    const sessionId = tracker.getSnapshot().activeSession?.sessionId;
    await vi.advanceTimersByTimeAsync(SILENCE_SPLIT_MS + HEARTBEAT_INTERVAL_MS);

    const snap = tracker.getSnapshot();
    expect(snap.activeSession?.sessionId).toBe(sessionId);
    expect(snap.activeSession?.durationSec).toBeGreaterThanOrEqual(330);
  });

  it('records interruptions and goal completion', async () => {
    tracker.startSession('pomodoro', 'window-rain');
    tracker.recordInterruption();
    tracker.recordInterruption();
    tracker.markCompletedGoal();

    await Promise.resolve();

    const saved = upsertSessionMock.mock.calls.at(-1)?.[0];
    expect(saved?.interruptions).toBe(2);
    expect(saved?.completedGoal).toBe(true);
  });

  it('caps session at pre-sleep timestamp when a huge OS sleep gap occurs during flush', async () => {
    tracker.startSession('stopwatch', 'window-rain');
    tracker.setActiveTimerRunning(true);

    vi.advanceTimersByTime(60_000);
    await tracker.flush(true);

    // Jump system clock directly without intermediate heartbeats (simulating OS sleep overnight)
    vi.setSystemTime(Date.now() + SESSION_SLEEP_GUARD_MS + 3_600_000);
    await tracker.flush(true);

    expect(tracker.getSnapshot().activeSession).toBeNull();
    const lastSaved = upsertSessionMock.mock.calls.at(-1)?.[0];
    expect(lastSaved?.durationSec).toBe(60);
  });
});
