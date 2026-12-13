import { useMemo } from 'react';
import { useTimerStore } from '../store';
import type { TimerMode, TimerSettings } from '../types';
import { formatCompactTimer } from '../utils/date';

export interface CornerTimerReadout {
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerPhase: 'focus' | 'break';
  standbyLabel: string;
  activeTimerLabel: string | null;
  timerProgressRatio: number;
}

export function computeCornerTimerReadout(input: {
  settings: Pick<
    TimerSettings,
    'mode' | 'pomodoroMinutes' | 'breakMinutes' | 'stopwatchGoalMinutes'
  >;
  status: 'idle' | 'running' | 'paused' | 'completed';
  phase: 'focus' | 'break';
  elapsedSec: number;
  remainingSec: number;
}): CornerTimerReadout {
  const { settings, status, phase, elapsedSec, remainingSec } = input;
  const timerMode = settings.mode;

  const standbyLabel =
    timerMode === 'pomodoro'
      ? formatCompactTimer(settings.pomodoroMinutes * 60)
      : '00:00';

  const activeTimerLabel =
    timerMode !== 'passive' && (status === 'running' || status === 'paused')
      ? timerMode === 'pomodoro'
        ? formatCompactTimer(remainingSec)
        : formatCompactTimer(elapsedSec, '+')
      : null;

  let timerProgressRatio = 0;
  if (timerMode === 'pomodoro') {
    const totalSec =
      (phase === 'focus' ? settings.pomodoroMinutes : settings.breakMinutes) * 60;
    if (totalSec > 0) {
      timerProgressRatio =
        status === 'idle'
          ? 0
          : Math.min(1, Math.max(0, 1 - remainingSec / totalSec));
    }
  } else if (timerMode === 'stopwatch' && settings.stopwatchGoalMinutes > 0) {
    timerProgressRatio = Math.min(
      1,
      Math.max(0, elapsedSec / (settings.stopwatchGoalMinutes * 60)),
    );
  } else {
    timerProgressRatio = status === 'running' ? (elapsedSec % 60) / 60 : 0;
  }

  return {
    timerMode,
    timerStatus: status,
    timerPhase: phase,
    standbyLabel,
    activeTimerLabel,
    timerProgressRatio,
  };
}

export function useCornerTimerReadout(): CornerTimerReadout {
  const settings = useTimerStore((s) => s.settings);
  const status = useTimerStore((s) => s.status);
  const phase = useTimerStore((s) => s.phase);
  const elapsedSec = useTimerStore((s) => s.elapsedSec);
  const remainingSec = useTimerStore((s) => s.remainingSec);

  return useMemo(
    () =>
      computeCornerTimerReadout({
        settings,
        status,
        phase,
        elapsedSec,
        remainingSec,
      }),
    [
      settings.mode,
      settings.pomodoroMinutes,
      settings.breakMinutes,
      settings.stopwatchGoalMinutes,
      status,
      phase,
      elapsedSec,
      remainingSec,
    ],
  );
}
