import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { audioEngine } from '../engines/audioEngine';
import { playGentleChime } from '../engines/chime';
import { sessionTracker } from '../engines/sessionTracker';
import type { ReminderStyle, TimerMode, TimerSettings } from '../types';
import { createDedupedStorage } from './dedupedStorage';

export const DEFAULT_TIMER_SETTINGS: TimerSettings = {
  mode: 'pomodoro',
  pomodoroMinutes: 25,
  breakMinutes: 5,
  stopwatchGoalMinutes: 30,
  reminderStyle: 'gentle',
  enableAmbientChime: true,
};

export const SLEEP_JUMP_THRESHOLD_SEC = 10 * 60;
export const STOPWATCH_IDLE_CHECK_SEC = 90 * 60;
export const STOPWATCH_MAX_CONTINUOUS_SEC = 4 * 60 * 60;

export type ActiveTimerStatus = 'idle' | 'running' | 'paused' | 'completed';
export type PomodoroPhase = 'focus' | 'break';

export interface ActiveReminderPayload {
  style: ReminderStyle;
  phase: PomodoroPhase;
  title: string;
  subtitle: string;
}

export interface AwayCheckPayload {
  reason: 'sleep-jump' | 'idle-away' | 'long-session';
  /** Uncounted jump seconds detected across OS sleep or deep suspension */
  pendingDeltaSec: number;
  /** Elapsed seconds already accumulated in this stopwatch run */
  countedElapsedSec: number;
  /** Estimated away seconds already counted before the idle guard triggered */
  suggestedTrimSec: number;
  detectedAt: number;
}

export type AwayCheckAction =
  | 'keep-and-resume'
  | 'discard-and-resume'
  | 'trim-and-stop';

interface TimerStoreState {
  settings: TimerSettings;
  status: ActiveTimerStatus;
  phase: PomodoroPhase;
  elapsedSec: number;
  remainingSec: number;
  /** Frozen planned round duration (seconds) captured when the current focus/break round started */
  plannedDurationSec: number;
  /** Preserved sub-second ms remainder across rapid pause/resume so short fragments are not dropped */
  pendingMsRemainder: number;
  /** Fixed wall-clock deadline (ms) for active Pomodoro countdowns (stable across Rust scheduler syncs) */
  roundDeadlineEpochMs: number | null;
  /** Wall-clock timestamp (ms) aligned to the last counted integer second while running */
  lastTickAt: number | null;
  /** Last confirmed user interaction timestamp (ms) for stopwatch idle-away guard */
  lastInteractionAt: number;
  goalTriggered: boolean;
  activeReminder: ActiveReminderPayload | null;
  awayCheck: AwayCheckPayload | null;

  updateSettings: (partial: Partial<TimerSettings>) => void;
  setMode: (mode: TimerMode) => void;
  startTimer: () => void;
  pauseTimer: () => number;
  resumeTimer: () => void;
  resetTimer: () => void;
  startBreak: () => void;
  startNextFocus: () => void;
  dismissReminder: () => void;
  recordUserActivity: (now?: number) => void;
  /** Resolves an away/sleep check; returns signed focus-second delta to apply to bound To-Do. */
  resolveAwayCheck: (action: AwayCheckAction) => number;
  /** Advances the running timer by real elapsed seconds; returns focus seconds to credit. */
  tick: (now?: number) => number;
}

export const useTimerStore = create<TimerStoreState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_TIMER_SETTINGS,
      status: 'idle',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: DEFAULT_TIMER_SETTINGS.pomodoroMinutes * 60,
      plannedDurationSec: DEFAULT_TIMER_SETTINGS.pomodoroMinutes * 60,
      pendingMsRemainder: 0,
      roundDeadlineEpochMs: null,
      lastTickAt: null,
      lastInteractionAt: Date.now(),
      goalTriggered: false,
      activeReminder: null,
      awayCheck: null,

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
            plannedDurationSec: shouldSyncRemaining
              ? nextSettings.pomodoroMinutes * 60
              : state.plannedDurationSec,
          };
        }),

      setMode: (mode) => {
        const { settings } = get();
        sessionTracker.setPausedForBreak?.(false);
        sessionTracker.setActiveTimerRunning(false);
        sessionTracker.setTrackingMode(mode);
        set({
          settings: { ...settings, mode },
          status: 'idle',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          plannedDurationSec: settings.pomodoroMinutes * 60,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs: null,
          lastTickAt: null,
          lastInteractionAt: Date.now(),
          goalTriggered: false,
          activeReminder: null,
          awayCheck: null,
        });
      },

      startTimer: () => {
        const { settings } = get();
        if (settings.mode === 'passive') return;
        const now = Date.now();
        const plannedSec =
          settings.mode === 'pomodoro'
            ? settings.pomodoroMinutes * 60
            : settings.stopwatchGoalMinutes * 60;
        sessionTracker.setPausedForBreak?.(false);
        sessionTracker.setTrackingMode(settings.mode);
        sessionTracker.setActiveTimerRunning(true);
        set({
          status: 'running',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          plannedDurationSec: plannedSec,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs: settings.mode === 'pomodoro' ? now + plannedSec * 1000 : null,
          lastTickAt: now,
          lastInteractionAt: now,
          goalTriggered: false,
          activeReminder: null,
          awayCheck: null,
        });
      },

      pauseTimer: () => {
        if (get().status !== 'running') return 0;
        // Flush any whole seconds accumulated before pausing so rapid pause/resume never drops carry-over time
        const creditedFocusSec = get().tick();
        const state = get();
        if (state.status !== 'running') return creditedFocusSec;
        const now = Date.now();
        const remainderMs =
          state.lastTickAt !== null && now > state.lastTickAt
            ? Math.min(999, now - state.lastTickAt)
            : 0;
        sessionTracker.recordInterruption();
        sessionTracker.setActiveTimerRunning(false);
        set({
          status: 'paused',
          lastTickAt: null,
          roundDeadlineEpochMs: null,
          pendingMsRemainder: remainderMs,
        });
        return creditedFocusSec;
      },

      resumeTimer: () => {
        const state = get();
        // Never allow resumeTimer to silently bypass an unresolved away/sleep verification guard
        if (state.status !== 'paused' || state.awayCheck !== null) return;
        const now = Date.now();
        const isBreak = state.phase === 'break';
        if (isBreak) {
          sessionTracker.setPausedForBreak?.(true);
          sessionTracker.setActiveTimerRunning(false);
        } else {
          sessionTracker.setPausedForBreak?.(false);
          sessionTracker.setActiveTimerRunning(true);
        }
        set({
          status: 'running',
          lastTickAt: now - state.pendingMsRemainder,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs:
            state.settings.mode === 'pomodoro' && state.remainingSec > 0
              ? now + state.remainingSec * 1000 - state.pendingMsRemainder
              : null,
          lastInteractionAt: now,
          awayCheck: null,
        });
      },

      resetTimer: () => {
        const { settings } = get();
        sessionTracker.setPausedForBreak?.(false);
        sessionTracker.setActiveTimerRunning(false);
        set({
          status: 'idle',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: settings.pomodoroMinutes * 60,
          plannedDurationSec: settings.pomodoroMinutes * 60,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs: null,
          lastTickAt: null,
          lastInteractionAt: Date.now(),
          goalTriggered: false,
          activeReminder: null,
          awayCheck: null,
        });
      },

      startBreak: () => {
        const { settings } = get();
        const now = Date.now();
        const breakSec = settings.breakMinutes * 60;
        // Rest duration must NEVER be recorded as focus time in SessionTracker
        sessionTracker.setActiveTimerRunning(false);
        sessionTracker.setPausedForBreak?.(true);
        set({
          status: 'running',
          phase: 'break',
          elapsedSec: 0,
          remainingSec: breakSec,
          plannedDurationSec: breakSec,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs: now + breakSec * 1000,
          lastTickAt: now,
          lastInteractionAt: now,
          goalTriggered: false,
          activeReminder: null,
          awayCheck: null,
        });
      },

      startNextFocus: () => {
        const { settings } = get();
        const now = Date.now();
        const focusSec = settings.pomodoroMinutes * 60;
        sessionTracker.setPausedForBreak?.(false);
        sessionTracker.setTrackingMode(settings.mode);
        sessionTracker.setActiveTimerRunning(true);
        set({
          status: 'running',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: focusSec,
          plannedDurationSec: focusSec,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs: settings.mode === 'pomodoro' ? now + focusSec * 1000 : null,
          lastTickAt: now,
          lastInteractionAt: now,
          goalTriggered: false,
          activeReminder: null,
          awayCheck: null,
        });
      },

      dismissReminder: () =>
        set((state) => ({
          activeReminder: null,
          status: state.status === 'completed' ? 'idle' : state.status,
        })),

      recordUserActivity: (now = Date.now()) => {
        set({ lastInteractionAt: now });
      },

      resolveAwayCheck: (action) => {
        const state = get();
        const check = state.awayCheck;
        if (!check) return 0;

        const now = Date.now();
        if (action === 'keep-and-resume') {
          const nextElapsed = state.elapsedSec + check.pendingDeltaSec;
          const goalSec = state.settings.stopwatchGoalMinutes * 60;
          const newlyHitGoal =
            state.settings.mode === 'stopwatch' &&
            goalSec > 0 &&
            !state.goalTriggered &&
            nextElapsed >= goalSec;

          if (newlyHitGoal) {
            sessionTracker.markCompletedGoal();
          }
          sessionTracker.setActiveTimerRunning(true);
          set({
            status: 'running',
            elapsedSec: nextElapsed,
            lastTickAt: now,
            lastInteractionAt: now,
            goalTriggered: state.goalTriggered || newlyHitGoal,
            awayCheck: null,
          });
          return check.pendingDeltaSec;
        }

        const trimSec = Math.min(state.elapsedSec, Math.max(0, check.suggestedTrimSec));
        if (action === 'discard-and-resume') {
          const remainingElapsed = Math.max(0, state.elapsedSec - trimSec);
          const goalSec = state.settings.stopwatchGoalMinutes * 60;
          const revokeGoal = goalSec > 0 && remainingElapsed < goalSec;
          if (trimSec > 0 || revokeGoal) {
            void sessionTracker.trimCurrentSession?.(
              trimSec,
              revokeGoal,
              false,
              check.countedElapsedSec,
            );
          }
          sessionTracker.setActiveTimerRunning(true);
          set({
            status: 'running',
            elapsedSec: remainingElapsed,
            goalTriggered: revokeGoal ? false : state.goalTriggered,
            lastTickAt: now,
            lastInteractionAt: now,
            awayCheck: null,
          });
          return trimSec > 0 ? -trimSec : 0;
        }

        // 'trim-and-stop'
        const remainingElapsed = Math.max(0, state.elapsedSec - trimSec);
        const goalSec = state.settings.stopwatchGoalMinutes * 60;
        const revokeGoal = trimSec > 0 && (goalSec <= 0 || remainingElapsed < goalSec);
        sessionTracker.setActiveTimerRunning(false);
        if (trimSec > 0 || revokeGoal) {
          void sessionTracker.trimCurrentSession?.(
            trimSec,
            revokeGoal,
            true,
            check.countedElapsedSec,
          );
        } else {
          void sessionTracker.sealCurrentSession?.();
        }
        set({
          status: 'idle',
          phase: 'focus',
          elapsedSec: 0,
          remainingSec: state.settings.pomodoroMinutes * 60,
          plannedDurationSec: state.settings.pomodoroMinutes * 60,
          pendingMsRemainder: 0,
          roundDeadlineEpochMs: null,
          lastTickAt: null,
          lastInteractionAt: now,
          goalTriggered: false,
          activeReminder: null,
          awayCheck: null,
        });
        return trimSec > 0 ? -trimSec : 0;
      },

      tick: (now = Date.now()) => {
        if (!Number.isFinite(now)) return 0;
        const state = get();
        if (state.status !== 'running') return 0;

        const {
          settings,
          phase,
          elapsedSec,
          remainingSec,
          goalTriggered,
          lastTickAt,
          lastInteractionAt,
        } = state;

        let deltaSec = 1;
        let nextTickAt = now;

        if (lastTickAt !== null) {
          const elapsedMs = now - lastTickAt;
          if (elapsedMs < 0) {
            set({
              lastTickAt: now,
              lastInteractionAt: Math.min(lastInteractionAt, now),
            });
            return 0;
          }
          deltaSec = Math.floor(elapsedMs / 1000);
          if (deltaSec <= 0) return 0;
          nextTickAt = lastTickAt + deltaSec * 1000;
        }

        if (settings.mode === 'pomodoro') {
          const appliedSec = Math.min(remainingSec, deltaSec);
          const nextRemaining = Math.max(0, remainingSec - appliedSec);
          const nextElapsed = elapsedSec + appliedSec;
          const focusCreditSec = phase === 'focus' ? appliedSec : 0;

          if (nextRemaining === 0) {
            sessionTracker.setActiveTimerRunning(false);
            if (phase === 'focus') {
              sessionTracker.markCompletedGoal();
              // Seal the completed Pomodoro round immediately so subsequent rounds persist independently
              void sessionTracker.sealCurrentSession?.(now);
            } else {
              sessionTracker.setPausedForBreak?.(false);
            }
            if (settings.enableAmbientChime) {
              playGentleChime(settings.reminderStyle);
            }
            if (settings.reminderStyle === 'gentle') {
              audioEngine.pulseGentleCue();
            }
            const roundMinutes = Math.max(
              1,
              Math.round((state.plannedDurationSec || nextElapsed || settings.pomodoroMinutes * 60) / 60),
            );
            set({
              elapsedSec: nextElapsed,
              remainingSec: 0,
              status: 'completed',
              lastTickAt: null,
              roundDeadlineEpochMs: null,
              pendingMsRemainder: 0,
              activeReminder: {
                style: settings.reminderStyle,
                phase,
                title: phase === 'focus' ? '收获一颗饱满番茄' : '小憩时光结束',
                subtitle:
                  phase === 'focus'
                    ? `已并肩专注 ${roundMinutes} 分钟，喝口水歇一歇，或开启下一段时光。`
                    : '休息充能完成，随时准备进入下一轮专注。',
              },
            });
            return focusCreditSec;
          }

          set({
            elapsedSec: nextElapsed,
            remainingSec: nextRemaining,
            lastTickAt: nextTickAt,
          });
          return focusCreditSec;
        }

        if (settings.mode === 'stopwatch') {
          // Guard 1: OS sleep / long suspension jump -> pause & verify instead of inflating hours
          if (deltaSec >= SLEEP_JUMP_THRESHOLD_SEC) {
            sessionTracker.setActiveTimerRunning(false);
            set({
              status: 'paused',
              lastTickAt: null,
              awayCheck: {
                reason: 'sleep-jump',
                pendingDeltaSec: deltaSec,
                countedElapsedSec: elapsedSec,
                suggestedTrimSec: 0,
                detectedAt: now,
              },
            });
            return 0;
          }

          // Guard 2: Continuous stopwatch running with no user activity for 90+ minutes
          const idleSec = Math.floor((now - lastInteractionAt) / 1000);
          if (idleSec >= STOPWATCH_IDLE_CHECK_SEC) {
            sessionTracker.setActiveTimerRunning(false);
            set({
              status: 'paused',
              lastTickAt: null,
              awayCheck: {
                reason: 'idle-away',
                pendingDeltaSec: 0,
                countedElapsedSec: elapsedSec,
                // Subtract uncounted `deltaSec` so we only trim idle seconds already included in `elapsedSec`
                suggestedTrimSec: Math.min(elapsedSec, Math.max(0, idleSec - deltaSec)),
                detectedAt: now,
              },
            });
            return 0;
          }

          const nextElapsed = elapsedSec + deltaSec;

          // Guard 3: Safety check-in after 4 hours continuous stopwatch run
          if (
            elapsedSec < STOPWATCH_MAX_CONTINUOUS_SEC &&
            nextElapsed >= STOPWATCH_MAX_CONTINUOUS_SEC
          ) {
            sessionTracker.setActiveTimerRunning(false);
            set({
              status: 'paused',
              elapsedSec: nextElapsed,
              lastTickAt: null,
              awayCheck: {
                reason: 'long-session',
                pendingDeltaSec: 0,
                countedElapsedSec: nextElapsed,
                suggestedTrimSec: 0,
                detectedAt: now,
              },
            });
            return deltaSec;
          }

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
              lastTickAt: nextTickAt,
              goalTriggered: true,
              activeReminder: {
                style: settings.reminderStyle,
                phase: 'focus',
                title: '已达成今日陪伴目标',
                subtitle: `本次正计时已满 ${settings.stopwatchGoalMinutes} 分钟，计时将继续安静推进。`,
              },
            });
            return deltaSec;
          }

          set({ elapsedSec: nextElapsed, lastTickAt: nextTickAt });
          return deltaSec;
        }

        return 0;
      },
    }),
    {
      name: 'chillspace-timer-settings',
      storage: createDedupedStorage(),
      partialize: (state) => ({
        settings: state.settings,
      }),
    },
  ),
);
