import { useCallback, useEffect, useState } from 'react';
import {
  buildFocusStartDialogue,
  buildTodoDoneDialogue,
  type CompanionDialogue,
} from '../config/companionDialogues';
import { sessionTracker } from '../engines/sessionTracker';
import {
  useBondStore,
  useProductivityStore,
  useTimerStore,
  type AwayCheckAction,
} from '../store';

export interface TimerOrchestratorResult {
  companionWhisper: CompanionDialogue | null;
  handleQuickToggleTimer: () => void;
  handleResolveAwayCheck: (action: AwayCheckAction) => void;
}

export function useTimerOrchestrator(): TimerOrchestratorResult {
  const timerMode = useTimerStore((s) => s.settings.mode);
  const timerStatus = useTimerStore((s) => s.status);
  const startTimer = useTimerStore((s) => s.startTimer);
  const pauseTimer = useTimerStore((s) => s.pauseTimer);
  const resumeTimer = useTimerStore((s) => s.resumeTimer);
  const tickTimer = useTimerStore((s) => s.tick);
  const recordTimerActivity = useTimerStore((s) => s.recordUserActivity);
  const resolveAwayCheck = useTimerStore((s) => s.resolveAwayCheck);

  const creditFocus = useProductivityStore((s) => s.creditFocus);
  const adjustActiveTodoFocus = useProductivityStore((s) => s.adjustActiveTodoFocus);
  const grantBondExp = useBondStore((s) => s.grantExp);

  const [companionWhisper, setCompanionWhisper] = useState<CompanionDialogue | null>(null);

  // Keep sessionTracker trackingMode aligned whenever timerMode changes
  useEffect(() => {
    sessionTracker.setTrackingMode(timerMode);
  }, [timerMode]);

  // Throttled user activity ping (drives sessionTracker & stopwatch idle-away guard)
  useEffect(() => {
    let lastPing = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastPing < 4000) return;
      lastPing = now;
      sessionTracker.recordInteraction();
      recordTimerActivity(now);
    };

    window.addEventListener('keydown', onActivity, { passive: true });
    window.addEventListener('pointerdown', onActivity, { passive: true });

    return () => {
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('pointerdown', onActivity);
    };
  }, [recordTimerActivity]);

  // Drive wall-clock-accurate Pomodoro / Stopwatch tick (resistant to background throttling)
  useEffect(() => {
    if (timerStatus !== 'running') return;
    const syncTick = () => {
      const creditedFocusSec = tickTimer();
      if (creditedFocusSec > 0) {
        creditFocus(creditedFocusSec);
        if (useTimerStore.getState().status !== 'running') {
          void useProductivityStore.getState().flushFocus();
        }
      }
    };
    const id = window.setInterval(syncTick, 500);
    const onVisibility = () => {
      if (!document.hidden) syncTick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [timerStatus, tickTimer, creditFocus]);

  // Pomodoro completion → credit a tomato to the active To-Do; flush focus time when timer stops
  useEffect(() => {
    return useTimerStore.subscribe((state, prev) => {
      const productivity = useProductivityStore.getState();
      if (
        (prev.status === 'idle' || prev.status === 'completed') &&
        state.status === 'running' &&
        state.phase === 'focus'
      ) {
        const activeTitle = productivity.activeTodoId
          ? (productivity.todos.find((t) => t.id === productivity.activeTodoId)?.title ?? null)
          : null;
        setCompanionWhisper(buildFocusStartDialogue(activeTitle));
      }
      if (
        prev.status === 'running' &&
        state.status === 'completed' &&
        state.phase === 'focus' &&
        state.settings.mode === 'pomodoro'
      ) {
        void productivity.creditPomodoro();
        const expGain = Math.max(15, Math.round(state.settings.pomodoroMinutes * 1.5));
        void grantBondExp(expGain, { isPomodoro: true });
      }
      if (
        state.settings.mode === 'stopwatch' &&
        !prev.goalTriggered &&
        state.goalTriggered
      ) {
        void grantBondExp(25, { isPomodoro: true });
      }
      if (prev.status === 'running' && state.status !== 'running') {
        void productivity.flushFocus();
      }
    });
  }, [grantBondExp]);

  // Companion cheer & small EXP reward when completing a To-Do item
  useEffect(() => {
    return useProductivityStore.subscribe((state, prev) => {
      if (!prev.loaded || !state.loaded || state.todos === prev.todos) return;
      const newlyDone = state.todos.find((t) => {
        if (!t.completed) return false;
        const old = prev.todos.find((p) => p.id === t.id);
        return old && !old.completed;
      });
      if (newlyDone) {
        setCompanionWhisper(buildTodoDoneDialogue(newlyDone.title));
        void grantBondExp(8);
      }
    });
  }, [grantBondExp]);

  // Persist pending To-Do focus time, memo drafts & diary drafts when leaving / hiding
  useEffect(() => {
    const flushAll = () => {
      const productivity = useProductivityStore.getState();
      void productivity.flushFocus();
      void productivity.flushMemos();
      void productivity.flushDiaries();
    };
    const onVisibility = () => {
      if (document.hidden) flushAll();
    };
    window.addEventListener('beforeunload', flushAll);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flushAll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const handleQuickToggleTimer = useCallback(() => {
    if (timerStatus === 'running') {
      pauseTimer();
    } else if (timerStatus === 'paused') {
      resumeTimer();
    } else {
      startTimer();
    }
  }, [timerStatus, pauseTimer, resumeTimer, startTimer]);

  const handleResolveAwayCheck = useCallback(
    (action: AwayCheckAction) => {
      const deltaSec = resolveAwayCheck(action);
      if (deltaSec !== 0) {
        void adjustActiveTodoFocus(deltaSec);
      }
    },
    [resolveAwayCheck, adjustActiveTodoFocus],
  );

  return {
    companionWhisper,
    handleQuickToggleTimer,
    handleResolveAwayCheck,
  };
}
