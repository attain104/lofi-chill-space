import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const engineMocks = vi.hoisted(() => ({
  pulseGentleCue: vi.fn(),
  playGentleChime: vi.fn(),
  setActiveTimerRunning: vi.fn(),
  setTrackingMode: vi.fn(),
  recordInterruption: vi.fn(),
  markCompletedGoal: vi.fn(),
}));

vi.mock('../engines/audioEngine', () => ({
  audioEngine: {
    pulseGentleCue: engineMocks.pulseGentleCue,
  },
}));

vi.mock('../engines/chime', () => ({
  playGentleChime: engineMocks.playGentleChime,
}));

vi.mock('../engines/sessionTracker', () => ({
  sessionTracker: {
    setActiveTimerRunning: engineMocks.setActiveTimerRunning,
    setTrackingMode: engineMocks.setTrackingMode,
    recordInterruption: engineMocks.recordInterruption,
    markCompletedGoal: engineMocks.markCompletedGoal,
  },
}));

import {
  DEFAULT_TIMER_SETTINGS,
  SLEEP_JUMP_THRESHOLD_SEC,
  STOPWATCH_IDLE_CHECK_SEC,
  useTimerStore,
} from './useTimerStore';

describe('useTimerStore (wall-clock drift-free timing)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 10, 0, 0));
    Object.values(engineMocks).forEach((fn) => fn.mockClear());
    useTimerStore.setState({
      settings: { ...DEFAULT_TIMER_SETTINGS, pomodoroMinutes: 25, breakMinutes: 5 },
      status: 'idle',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: 25 * 60,
      lastTickAt: null,
      lastInteractionAt: Date.now(),
      goalTriggered: false,
      activeReminder: null,
      awayCheck: null,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('catches up accurately when timer callbacks are throttled in the background', () => {
    const store = useTimerStore.getState();
    store.startTimer();

    // Simulate a background tab throttled for 15.4 seconds before waking up
    vi.advanceTimersByTime(15_400);
    const credited1 = useTimerStore.getState().tick();

    expect(credited1).toBe(15);
    expect(useTimerStore.getState().elapsedSec).toBe(15);
    expect(useTimerStore.getState().remainingSec).toBe(25 * 60 - 15);

    // 600ms later, total elapsed is 16.0s -> sub-second remainder was preserved without drift
    vi.advanceTimersByTime(600);
    const credited2 = useTimerStore.getState().tick();

    expect(credited2).toBe(1);
    expect(useTimerStore.getState().elapsedSec).toBe(16);
    expect(useTimerStore.getState().remainingSec).toBe(25 * 60 - 16);
  });

  it('caps credited focus seconds at remaining Pomodoro duration if asleep past completion', () => {
    useTimerStore.getState().updateSettings({ pomodoroMinutes: 1 });
    useTimerStore.getState().startTimer();

    // Advance 3 minutes while a 1-minute Pomodoro was running
    vi.advanceTimersByTime(180_000);
    const credited = useTimerStore.getState().tick();

    const state = useTimerStore.getState();
    expect(credited).toBe(60);
    expect(state.status).toBe('completed');
    expect(state.remainingSec).toBe(0);
    expect(state.elapsedSec).toBe(60);
    expect(state.lastTickAt).toBeNull();
    expect(state.activeReminder?.phase).toBe('focus');
    expect(engineMocks.markCompletedGoal).toHaveBeenCalledTimes(1);
    expect(engineMocks.playGentleChime).toHaveBeenCalledTimes(1);
    expect(engineMocks.pulseGentleCue).toHaveBeenCalledTimes(1);
  });

  it('does not credit focus seconds or mark goal during break phase', () => {
    useTimerStore.getState().updateSettings({ breakMinutes: 1 });
    useTimerStore.getState().startBreak();

    vi.advanceTimersByTime(60_000);
    const credited = useTimerStore.getState().tick();

    expect(credited).toBe(0);
    expect(useTimerStore.getState().status).toBe('completed');
    expect(useTimerStore.getState().activeReminder?.phase).toBe('break');
    expect(engineMocks.markCompletedGoal).not.toHaveBeenCalled();
  });

  it('preserves remaining time across pause/resume and ignores backwards clock jumps', () => {
    useTimerStore.getState().startTimer();
    vi.advanceTimersByTime(10_000);
    expect(useTimerStore.getState().tick()).toBe(10);

    useTimerStore.getState().pauseTimer();
    expect(engineMocks.recordInterruption).toHaveBeenCalledTimes(1);

    // Time passes while paused -> must not advance timer
    vi.advanceTimersByTime(30_000);
    expect(useTimerStore.getState().tick()).toBe(0);
    expect(useTimerStore.getState().remainingSec).toBe(25 * 60 - 10);

    useTimerStore.getState().resumeTimer();
    // Simulate clock moving backwards 5s
    const backwardsNow = Date.now() - 5_000;
    expect(useTimerStore.getState().tick(backwardsNow)).toBe(0);
    expect(useTimerStore.getState().remainingSec).toBe(25 * 60 - 10);

    // 3s after the re-anchored timestamp
    expect(useTimerStore.getState().tick(backwardsNow + 3_000)).toBe(3);
    expect(useTimerStore.getState().remainingSec).toBe(25 * 60 - 13);
  });

  it('triggers stopwatch goal once and keeps counting focus time', () => {
    useTimerStore.getState().setMode('stopwatch');
    useTimerStore.getState().updateSettings({ stopwatchGoalMinutes: 1 });
    useTimerStore.getState().startTimer();

    vi.advanceTimersByTime(65_000);
    const credited1 = useTimerStore.getState().tick();

    expect(credited1).toBe(65);
    expect(useTimerStore.getState().goalTriggered).toBe(true);
    expect(useTimerStore.getState().status).toBe('running');
    expect(engineMocks.markCompletedGoal).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10_000);
    const credited2 = useTimerStore.getState().tick();

    expect(credited2).toBe(10);
    expect(useTimerStore.getState().elapsedSec).toBe(75);
    expect(engineMocks.markCompletedGoal).toHaveBeenCalledTimes(1);
  });

  it('intercepts overnight sleep jumps in stopwatch mode instead of inflating hours', () => {
    useTimerStore.getState().setMode('stopwatch');
    useTimerStore.getState().startTimer();

    // Normal 5 minutes of focus
    vi.advanceTimersByTime(5 * 60 * 1000);
    expect(useTimerStore.getState().tick()).toBe(300);

    // Simulate laptop sleeping for 10 hours (36,000s > SLEEP_JUMP_THRESHOLD_SEC)
    const sleepSec = Math.max(SLEEP_JUMP_THRESHOLD_SEC + 100, 10 * 3600);
    vi.advanceTimersByTime(sleepSec * 1000);
    const creditedOnWake = useTimerStore.getState().tick();

    const pausedState = useTimerStore.getState();
    expect(creditedOnWake).toBe(0);
    expect(pausedState.status).toBe('paused');
    expect(pausedState.elapsedSec).toBe(300);
    expect(pausedState.awayCheck?.reason).toBe('sleep-jump');
    expect(pausedState.awayCheck?.pendingDeltaSec).toBe(sleepSec);

    // Choosing trim-and-stop discards the sleep jump cleanly
    const adjustment = useTimerStore.getState().resolveAwayCheck('trim-and-stop');
    expect(adjustment).toBe(0);
    expect(useTimerStore.getState().status).toBe('idle');
    expect(useTimerStore.getState().awayCheck).toBeNull();
  });

  it('triggers idle-away check after 90m of unassisted stopwatch ticking and supports rollback', () => {
    useTimerStore.getState().setMode('stopwatch');
    useTimerStore.getState().updateSettings({ stopwatchGoalMinutes: 0 });
    useTimerStore.getState().startTimer();

    // Simulate periodic 5-minute ticks with zero user interaction until hitting 90m
    for (let i = 0; i < 17; i++) {
      vi.advanceTimersByTime(5 * 60 * 1000);
      useTimerStore.getState().tick();
    }
    expect(useTimerStore.getState().status).toBe('running');
    expect(useTimerStore.getState().elapsedSec).toBe(85 * 60);

    // Crossing STOPWATCH_IDLE_CHECK_SEC (90m)
    vi.advanceTimersByTime(5 * 60 * 1000);
    const credited = useTimerStore.getState().tick();

    const checked = useTimerStore.getState();
    expect(credited).toBe(0);
    expect(checked.status).toBe('paused');
    expect(checked.awayCheck?.reason).toBe('idle-away');
    expect(checked.awayCheck?.suggestedTrimSec).toBe(
      Math.min(85 * 60, STOPWATCH_IDLE_CHECK_SEC),
    );

    // Trimming rolls back the unverified idle time via negative focus-second adjustment
    const adjustment = useTimerStore.getState().resolveAwayCheck('discard-and-resume');
    expect(adjustment).toBe(-(85 * 60));
    expect(useTimerStore.getState().elapsedSec).toBe(0);
    expect(useTimerStore.getState().status).toBe('running');
  });
});
