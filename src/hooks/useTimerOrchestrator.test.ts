import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const trackerMocks = vi.hoisted(() => ({
  setTrackingMode: vi.fn(),
  recordInteraction: vi.fn(),
  setActiveTimerRunning: vi.fn(),
  setPausedForBreak: vi.fn(),
  sealCurrentSession: vi.fn(),
  trimCurrentSession: vi.fn(),
  discardCurrentSession: vi.fn(),
  recordInterruption: vi.fn(),
  markCompletedGoal: vi.fn(),
}));

const audioMocks = vi.hoisted(() => ({
  pulseGentleCue: vi.fn(),
}));

const chimeMocks = vi.hoisted(() => ({
  playGentleChime: vi.fn(),
}));

vi.mock('../engines/sessionTracker', () => ({
  sessionTracker: trackerMocks,
}));

vi.mock('../engines/audioEngine', () => ({
  audioEngine: audioMocks,
}));

vi.mock('../engines/chime', () => ({
  playGentleChime: chimeMocks.playGentleChime,
}));

import { useBondStore } from '../store/useBondStore';
import { useProductivityStore } from '../store/useProductivityStore';
import { DEFAULT_TIMER_SETTINGS, useTimerStore } from '../store/useTimerStore';
import {
  useTimerOrchestrator,
  type TimerOrchestratorResult,
} from './useTimerOrchestrator';

describe('useTimerOrchestrator', () => {
  const grantExpSpy = vi.fn().mockResolvedValue(undefined);
  const creditPomodoroSpy = vi.fn().mockResolvedValue(undefined);
  const flushFocusSpy = vi.fn().mockResolvedValue(undefined);
  const flushMemosSpy = vi.fn().mockResolvedValue(undefined);
  const flushDiariesSpy = vi.fn().mockResolvedValue(undefined);
  const adjustActiveTodoFocusSpy = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 10, 0, 0));

    Object.values(trackerMocks).forEach((fn) => fn.mockClear());
    grantExpSpy.mockClear();
    creditPomodoroSpy.mockClear();
    flushFocusSpy.mockClear();
    flushMemosSpy.mockClear();
    flushDiariesSpy.mockClear();
    adjustActiveTodoFocusSpy.mockClear();

    useTimerStore.setState({
      settings: { ...DEFAULT_TIMER_SETTINGS, mode: 'pomodoro', pomodoroMinutes: 25, breakMinutes: 5 },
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

    useBondStore.setState({
      grantExp: grantExpSpy,
    });

    useProductivityStore.setState({
      loaded: true,
      activeTodoId: 'todo-1',
      todos: [
        {
          id: 'todo-1',
          title: '整理架构文档',
          completed: false,
          focusSec: 0,
          pomodoros: 0,
          createdAt: Date.now(),
        },
      ],
      creditPomodoro: creditPomodoroSpy,
      flushFocus: flushFocusSpy,
      flushMemos: flushMemosSpy,
      flushDiaries: flushDiariesSpy,
      adjustActiveTodoFocus: adjustActiveTodoFocusSpy,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function mountOrchestrator() {
    let latest!: TimerOrchestratorResult;
    function Harness() {
      latest = useTimerOrchestrator();
      return null;
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => {
      root.render(createElement(Harness));
    });
    return {
      get: () => latest,
      unmount: () => {
        act(() => {
          root.unmount();
        });
      },
    };
  }

  it('syncs timerMode to sessionTracker and handles focus start, pomodoro completion, and stop flush', () => {
    const hook = mountOrchestrator();

    expect(trackerMocks.setTrackingMode).toHaveBeenCalledWith('pomodoro');

    act(() => {
      useTimerStore.getState().updateSettings({ mode: 'stopwatch' });
    });
    expect(trackerMocks.setTrackingMode).toHaveBeenCalledWith('stopwatch');

    // Switch back to pomodoro and start via quick toggle
    act(() => {
      useTimerStore.getState().updateSettings({ mode: 'pomodoro', pomodoroMinutes: 20 });
    });
    act(() => {
      hook.get().handleQuickToggleTimer();
    });

    expect(useTimerStore.getState().status).toBe('running');
    expect(hook.get().companionWhisper).not.toBeNull();
    expect(hook.get().companionWhisper!.text).toContain('整理架构文档');

    // Simulate Pomodoro completion
    act(() => {
      useTimerStore.setState({ status: 'completed', remainingSec: 0 });
    });

    expect(creditPomodoroSpy).toHaveBeenCalledTimes(1);
    expect(grantExpSpy).toHaveBeenCalledWith(30, { isPomodoro: true });
    expect(flushFocusSpy).toHaveBeenCalledTimes(1);

    hook.unmount();
  });

  it('grants EXP and triggers whisper when a todo is marked completed, and flushes all buffers on unload', () => {
    const hook = mountOrchestrator();

    act(() => {
      useProductivityStore.setState({
        todos: [
          {
            id: 'todo-1',
            title: '整理架构文档',
            completed: true,
            completedAt: Date.now(),
            focusSec: 120,
            pomodoros: 1,
            createdAt: Date.now() - 10_000,
          },
        ],
      });
    });

    expect(grantExpSpy).toHaveBeenCalledWith(8);
    expect(hook.get().companionWhisper).not.toBeNull();
    expect(hook.get().companionWhisper!.text).toContain('整理架构文档');

    act(() => {
      window.dispatchEvent(new Event('beforeunload'));
    });

    expect(flushFocusSpy).toHaveBeenCalledTimes(1);
    expect(flushMemosSpy).toHaveBeenCalledTimes(1);
    expect(flushDiariesSpy).toHaveBeenCalledTimes(1);

    hook.unmount();
  });

  it('forwards away-check time adjustment to active todo focus', () => {
    const hook = mountOrchestrator();

    act(() => {
      useTimerStore.setState({
        settings: { ...DEFAULT_TIMER_SETTINGS, mode: 'stopwatch' },
        status: 'paused',
        elapsedSec: 1800,
        awayCheck: {
          reason: 'idle-away',
          pendingDeltaSec: 0,
          countedElapsedSec: 1800,
          suggestedTrimSec: 600,
          detectedAt: Date.now(),
        },
      });
    });

    act(() => {
      hook.get().handleResolveAwayCheck('discard-and-resume');
    });

    expect(adjustActiveTodoFocusSpy).toHaveBeenCalledWith(-600);

    hook.unmount();
  });
});
