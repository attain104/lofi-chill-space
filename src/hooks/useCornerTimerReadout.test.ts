import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TIMER_SETTINGS, useTimerStore } from '../store/useTimerStore';
import {
  computeCornerTimerReadout,
  useCornerTimerReadout,
  type CornerTimerReadout,
} from './useCornerTimerReadout';

describe('useCornerTimerReadout', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    useTimerStore.setState({
      settings: {
        ...DEFAULT_TIMER_SETTINGS,
        mode: 'pomodoro',
        pomodoroMinutes: 25,
        breakMinutes: 5,
        stopwatchGoalMinutes: 0,
      },
      status: 'idle',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: 25 * 60,
      lastTickAt: null,
      goalTriggered: false,
      activeReminder: null,
      awayCheck: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('computes standby & active pomodoro focus/break branches accurately', () => {
    const idlePomodoro = computeCornerTimerReadout({
      settings: { mode: 'pomodoro', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 0 },
      status: 'idle',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: 1500,
    });
    expect(idlePomodoro.standbyLabel).toBe('25:00');
    expect(idlePomodoro.activeTimerLabel).toBeNull();
    expect(idlePomodoro.timerProgressRatio).toBe(0);

    const runningFocus = computeCornerTimerReadout({
      settings: { mode: 'pomodoro', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 0 },
      status: 'running',
      phase: 'focus',
      elapsedSec: 300,
      remainingSec: 1200,
    });
    expect(runningFocus.activeTimerLabel).toBe('20:00');
    expect(runningFocus.timerProgressRatio).toBeCloseTo(0.2, 6);

    const pausedBreak = computeCornerTimerReadout({
      settings: { mode: 'pomodoro', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 0 },
      status: 'paused',
      phase: 'break',
      elapsedSec: 150,
      remainingSec: 150,
    });
    expect(pausedBreak.activeTimerLabel).toBe('02:30');
    expect(pausedBreak.timerProgressRatio).toBeCloseTo(0.5, 6);

    const zeroDurationGuard = computeCornerTimerReadout({
      settings: { mode: 'pomodoro', pomodoroMinutes: 0, breakMinutes: 0, stopwatchGoalMinutes: 0 },
      status: 'running',
      phase: 'focus',
      elapsedSec: 10,
      remainingSec: 0,
    });
    expect(zeroDurationGuard.timerProgressRatio).toBe(0);
  });

  it('computes stopwatch with goal, stopwatch without goal, and passive branches', () => {
    const stopwatchGoal = computeCornerTimerReadout({
      settings: { mode: 'stopwatch', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 10 },
      status: 'running',
      phase: 'focus',
      elapsedSec: 300,
      remainingSec: 0,
    });
    expect(stopwatchGoal.standbyLabel).toBe('00:00');
    expect(stopwatchGoal.activeTimerLabel).toBe('+05:00');
    expect(stopwatchGoal.timerProgressRatio).toBeCloseTo(0.5, 6);

    const stopwatchGoalClamped = computeCornerTimerReadout({
      settings: { mode: 'stopwatch', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 10 },
      status: 'running',
      phase: 'focus',
      elapsedSec: 900,
      remainingSec: 0,
    });
    expect(stopwatchGoalClamped.timerProgressRatio).toBe(1);

    const stopwatchNoGoalRunning = computeCornerTimerReadout({
      settings: { mode: 'stopwatch', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 0 },
      status: 'running',
      phase: 'focus',
      elapsedSec: 75,
      remainingSec: 0,
    });
    expect(stopwatchNoGoalRunning.activeTimerLabel).toBe('+01:15');
    expect(stopwatchNoGoalRunning.timerProgressRatio).toBeCloseTo(15 / 60, 6);

    const stopwatchNoGoalPaused = computeCornerTimerReadout({
      settings: { mode: 'stopwatch', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 0 },
      status: 'paused',
      phase: 'focus',
      elapsedSec: 75,
      remainingSec: 0,
    });
    expect(stopwatchNoGoalPaused.activeTimerLabel).toBe('+01:15');
    expect(stopwatchNoGoalPaused.timerProgressRatio).toBe(0);

    const passiveMode = computeCornerTimerReadout({
      settings: { mode: 'passive', pomodoroMinutes: 25, breakMinutes: 5, stopwatchGoalMinutes: 0 },
      status: 'running',
      phase: 'focus',
      elapsedSec: 30,
      remainingSec: 0,
    });
    expect(passiveMode.standbyLabel).toBe('00:00');
    expect(passiveMode.activeTimerLabel).toBeNull();
    expect(passiveMode.timerProgressRatio).toBeCloseTo(0.5, 6);
  });

  it('subscribes reactively to useTimerStore updates via React hook', () => {
    let latest: CornerTimerReadout | null = null;
    function Harness() {
      latest = useCornerTimerReadout();
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(createElement(Harness));
    });

    expect(latest).not.toBeNull();
    expect(latest!.standbyLabel).toBe('25:00');
    expect(latest!.activeTimerLabel).toBeNull();

    act(() => {
      useTimerStore.setState({
        status: 'running',
        elapsedSec: 60,
        remainingSec: 24 * 60,
      });
    });

    expect(latest!.activeTimerLabel).toBe('24:00');
    expect(latest!.timerProgressRatio).toBeCloseTo(1 / 25, 6);

    act(() => {
      root.unmount();
    });
  });
});
