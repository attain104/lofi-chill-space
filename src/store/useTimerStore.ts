import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { audioEngine } from '../engines/audioEngine';
import { playGentleChime } from '../engines/chime';
import { sessionTracker } from '../engines/sessionTracker';
import type { ReminderStyle, TimerMode, TimerSettings } from '../types';

export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  mode: 'pomodoro',
  pomodoroMinutes: 25,
  breakMinutes: 5,
  stopwatchGoalMinutes: 30,
  reminderStyle: 'gentle',
  enableAmbientChime: true,
};

export type ActiveTimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type PomodoroPhase = 'focus' | 'break';

export interface ActiveReminderPayload {
  style: ReminderStyle;
  phase: PomodoroPhase;
  title: string;
  subtitle: string;
}

interface TimerStoreState {
  settings: TimerSettings;
  status: ActiveTimerStatus;
  phase: PomodoroPhase;
  elapsedSec: number;
  remainingSec: number;
  goalTriggered: boolean;
  activeReminder: ActiveReminderPayload | null;

  updateSettings: (partial: Partial<TimerSettings>) => void;
  setMode: (mode: TimerMode) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  startBreak: () => void;
  startNextFocus: () => void;
  dismissReminder: () => void;
  tick: () => void;
}

export const useTimerStore = create<TimerStoreState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_TIMER_SETTINGS,
      status: 'idle',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: DEFAULT_TIMER_SETTINGS.pomodoroMinutes * 60,
      goalTriggered: false,
      activeReminder: null,

      updateSettings: (partial) =>
        set((state) => {
          const nextSettings = { ...state.settings, ...partial };
          const shouldSyncRemaining =
            state.status === 'idle' &&
            state.phase === 'focus' &&
            partial.pomodoroMinutes !== undefined;
          return {
            settings: nextSettings,
            remainingSec: shouldSyncRemaining
              ? nextSettings.pomodoroMinutes * 60
              : state.remainingSec,
          };
        }),

      setMode: (mode) => {
        const { settings } = get();
        sessionTracker.setActiveTimerRunning(false);
        sessionTracker.setTrackingMode(mode);
        set({
          settings: { ...settings, mode },
          status: 'idle',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          goalTriggered: false,
          activeReminder: null,
        });
      },

      startTimer: () => {
        const { settings } = get();
        if (settings.mode === 'passive') return;
        sessionTracker.setTrackingMode(settings.mode);
        sessionTracker.setActiveTimerRunning(true);
        set({
          status: 'running',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          goalTriggered: false,
          activeReminder: null,
        });
      },

      pauseTimer: () => {
        if (get().status !== 'running') return;
        sessionTracker.recordInterruption();
        sessionTracker.setActiveTimerRunning(false);
        set({ status: 'paused' });
      },

      resumeTimer: () => {
        if (get().status !== 'paused') return;
        sessionTracker.setActiveTimerRunning(true);
        set({ status: 'running' });
      },

      resetTimer: () => {
        const { settings } = get();
        sessionTracker.setActiveTimerRunning(false);
        set({
          status: 'idle',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          goalTriggered: false,
          activeReminder: null,
        });
      },

      startBreak: () => {
        const { settings } = get();
        sessionTracker.setActiveTimerRunning(true);
        set({
          status: 'running',
          phase: 'break',
          elapsedSec: 0,
          remainingSec: settings.breakMinutes * 60,
          goalTriggered: false,
          activeReminder: null,
        });
      },

      startNextFocus: () => {
        const { settings } = get();
        sessionTracker.setActiveTimerRunning(true);
        set({
          status: 'running',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          goalTriggered: false,
          activeReminder: null,
        });
      },

      dismissReminder: () =>
        set((state) => ({
          activeReminder: null,
          status: state.status === 'completed' ? 'idle' : state.status,
        })),

      tick: () => {
        const state = get();
        if (state.status !== 'running') return;

        const { settings, phase, elapsedSec, remainingSec, goalTriggered } = state;

        if (settings.mode === 'pomodoro') {
          const nextRemaining = Math.max(0, remainingSec - 1);
          const nextElapsed = elapsedSec + 1;

          if (nextRemaining === 0) {
            sessionTracker.setActiveTimerRunning(false);
            if (phase === 'focus') {
              sessionTracker.markCompletedGoal();
            }
            if (settings.enableAmbientChime) {
              playGentleChime(settings.reminderStyle);
            }
            if (settings.reminderStyle === 'gentle') {
              audioEngine.pulseGentleCue();
            }
            set({
              elapsedSec: nextElapsed,
              remainingSec: 0,
              status: 'completed',
              activeReminder: {
                style: settings.reminderStyle,
                phase,
                title: phase === 'focus' ? '本轮专注圆满完成' : '小憩时光结束',
                subtitle:
                  phase === 'focus'
                    ? `已并肩专注 ${settings.pomodoroMinutes} 分钟，喝口水歇一歇，或开启下一段时光。`
                    : '休息充能完成，随时准备进入下一轮专注。',
              },
            });
            return;
          }

          set({ elapsedSec: nextElapsed, remainingSec: nextRemaining });
          return;
        }

        if (settings.mode === 'stopwatch') {
          const nextElapsed = elapsedSec + 1;
          const goalSec = settings.stopwatchGoalMinutes * 60;

          if (goalSec > 0 && !goalTriggered && nextElapsed >= goalSec) {
            sessionTracker.markCompletedGoal();
            if (settings.enableAmbientChime) {
              playGentleChime(settings.reminderStyle);
            }
            if (settings.reminderStyle === 'gentle') {
              audioEngine.pulseGentleCue();
            }
            set({
              elapsedSec: nextElapsed,
              goalTriggered: true,
              activeReminder: {
                style: settings.reminderStyle,
                phase: 'focus',
                title: '已达成今日陪伴目标',
                subtitle: `本次正计时已满 ${settings.stopwatchGoalMinutes} 分钟，计时将继续安静推进。`,
              },
            });
            return;
          }

          set({ elapsedSec: nextElapsed });
        }
      },
    }),
    {
      name: 'chillspace-timer-settings',
      partialize: (state) => ({
        settings: state.settings,
      }),
    },
  ),
);
