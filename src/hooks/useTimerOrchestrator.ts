import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildFocusCompleteDialogue,
  buildFocusStartDialogue,
  buildTodoDoneDialogue,
  type CompanionDialogue,
} from '../config/companionDialogues';
import { getNextMilestoneProgress } from '../config/milestones';
import { playGentleChime } from '../engines/chime';
import { getRigManifest } from '../engines/companionRigEngine';
import { pluginHost } from '../engines/pluginHost';
import { sessionTracker } from '../engines/sessionTracker';
import {
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
  type AwayCheckAction,
} from '../store';
import type { ScheduleItem } from '../types';
import type { PetStateSnapshot } from '../types/ui';
import { toLocalDateKey } from '../utils/date';
import {
  broadcastPetSnapshot,
  exitDesktopPetMode,
  isDesktopRuntime,
  subscribeMainWindowVisibility,
  subscribePetCommands,
  subscribePetSyncRequests,
  subscribeSchedulerAlarms,
  syncDesktopScheduler,
} from '../utils/desktopWindow';

export interface TimerOrchestratorOptions {
  /** Real completed goals for today (sourced from useInsightsSync) for Pet snapshot accuracy. */
  todayPomodoros?: number;
}

export interface TimerOrchestratorResult {
  companionWhisper: CompanionDialogue | null;
  pushExternalWhisper: (dialogue: CompanionDialogue) => void;
  handleQuickToggleTimer: () => void;
  handleResolveAwayCheck: (action: AwayCheckAction) => void;
}

export const WEB_SCHEDULE_GRACE_MS = 2 * 60 * 1000;

export interface DueWebScheduleMatch {
  item: ScheduleItem;
  triggerDateKey: string;
  displayTimeOfDay: string;
  isSnooze: boolean;
}

function parseHhmmParts(hhmm: string): { hour: number; minute: number } | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

function formatEpochHhmm(epochMs: number): string {
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Evaluates due schedules for Web runtime using full local timestamps, supporting:
 * - Active temporary snooze deadlines (`snoozedUntilEpochMs`) without mutating recurring times
 * - Sleep/throttle catch-up within `graceMs` (default 2 min)
 * - Cross-midnight rollover (e.g., 23:59 schedule when waking at 00:00–00:01)
 */
export function findDueWebSchedules(
  schedules: ScheduleItem[],
  nowMs: number,
  graceMs = WEB_SCHEDULE_GRACE_MS,
): DueWebScheduleMatch[] {
  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toLocalDateKey(todayStart);

  const candidateDays: Array<{ dayDate: Date; dayKey: string; isWeekday: boolean }> = [];
  if (nowMs - todayStart.getTime() <= graceMs + 60_000) {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yDow = yesterday.getDay();
    candidateDays.push({
      dayDate: yesterday,
      dayKey: toLocalDateKey(yesterday),
      isWeekday: yDow >= 1 && yDow <= 5,
    });
  }
  const tDow = todayStart.getDay();
  candidateDays.push({
    dayDate: todayStart,
    dayKey: todayKey,
    isWeekday: tDow >= 1 && tDow <= 5,
  });

  const due: DueWebScheduleMatch[] = [];
  for (const item of schedules) {
    if (!item.enabled) continue;

    if (
      typeof item.snoozedUntilEpochMs === 'number' &&
      Number.isFinite(item.snoozedUntilEpochMs) &&
      !item.completedDates?.includes(todayKey)
    ) {
      const snoozeDelta = nowMs - item.snoozedUntilEpochMs;
      if (snoozeDelta >= 0 && snoozeDelta <= graceMs) {
        due.push({
          item,
          triggerDateKey: todayKey,
          displayTimeOfDay: formatEpochHhmm(item.snoozedUntilEpochMs),
          isSnooze: true,
        });
        continue;
      }
    }

    const parts = parseHhmmParts(item.timeOfDay);
    if (!parts) continue;

    for (const cand of candidateDays) {
      if (item.lastTriggeredDate === cand.dayKey) continue;
      if (item.completedDates?.includes(cand.dayKey)) continue;
      if (item.repeat === 'once' && item.date && item.date !== cand.dayKey) continue;
      if (item.repeat === 'weekdays' && !cand.isWeekday) continue;

      const scheduledAtMs = new Date(
        cand.dayDate.getFullYear(),
        cand.dayDate.getMonth(),
        cand.dayDate.getDate(),
        parts.hour,
        parts.minute,
        0,
        0,
      ).getTime();
      const deltaMs = nowMs - scheduledAtMs;
      if (deltaMs >= 0 && deltaMs <= graceMs) {
        due.push({
          item,
          triggerDateKey: cand.dayKey,
          displayTimeOfDay: item.timeOfDay,
          isSnooze: false,
        });
        break;
      }
    }
  }
  return due;
}

export function useTimerOrchestrator(
  options: TimerOrchestratorOptions = {},
): TimerOrchestratorResult {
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
  const petAlertTitleRef = useRef<string | null>(null);
  const petVisibleRef = useRef<boolean>(false);
  const lastPetDriftSyncAtRef = useRef<number>(0);
  const todayPomodorosRef = useRef<number>(options.todayPomodoros ?? 0);
  todayPomodorosRef.current = options.todayPomodoros ?? 0;

  const pushExternalWhisper = useCallback((dialogue: CompanionDialogue) => {
    setCompanionWhisper(dialogue);
  }, []);

  const buildCurrentPetSnapshot = useCallback((): PetStateSnapshot => {
    const t = useTimerStore.getState();
    const s = useSpaceStore.getState().settings;
    const p = useProductivityStore.getState();
    const b = useBondStore.getState().progress;
    const packId = s.companionPack ?? 'xiaoyu';
    const manifest = getRigManifest(packId);
    const activeTodoTitle = p.activeTodoId
      ? (p.todos.find((item) => item.id === p.activeTodoId)?.title ?? null)
      : null;
    const nextMs = getNextMilestoneProgress(
      b.verifiedFocusSec ?? 0,
      b.unlockedMilestones ?? [],
    );
    const nextMilestoneLabel = nextMs.next
      ? `${nextMs.next.title} · 还差 ${Math.max(1, Math.ceil(nextMs.remainingSec / 60))} 分钟`
      : '已达成 100h 全程里程碑';
    const totalSec =
      t.settings.mode === 'pomodoro'
        ? t.plannedDurationSec > 0
          ? t.plannedDurationSec
          : (t.phase === 'focus' ? t.settings.pomodoroMinutes : t.settings.breakMinutes) * 60
        : t.settings.stopwatchGoalMinutes * 60;

    const nowMs = Date.now();
    const timerDeadlineEpochMs =
      t.status === 'running' && t.settings.mode === 'pomodoro'
        ? (t.roundDeadlineEpochMs ?? nowMs + Math.max(0, t.remainingSec) * 1000)
        : null;

    return {
      packId,
      characterName: manifest.characterName,
      theme: s.theme,
      timerMode: t.settings.mode,
      timerStatus: t.status,
      timerPhase: t.phase,
      remainingSec: t.remainingSec,
      elapsedSec: t.elapsedSec,
      pomodoroTotalSec: totalSec,
      timerDeadlineEpochMs,
      syncedAtEpochMs: nowMs,
      activeTodoTitle,
      bubbleText: t.activeReminder?.title ?? null,
      alertTitle: petAlertTitleRef.current ?? t.activeReminder?.title ?? null,
      nextMilestoneLabel,
      todayPomodoros: todayPomodorosRef.current,
    };
  }, []);

  // Unified tick pipeline used by interval, visibilitychange, and Rust timer alarms
  // so background-settled Pomodoros never drop To-Do focus seconds.
  const runTimerTick = useCallback(() => {
    const creditedFocusSec = tickTimer();
    if (creditedFocusSec > 0) {
      creditFocus(creditedFocusSec);
      if (useTimerStore.getState().status !== 'running') {
        void useProductivityStore.getState().flushFocus();
      }
    }
    // PetApp runs its own 1Hz wall-clock countdown from timerDeadlineEpochMs;
    // only push periodic drift-reconciliation IPC every 10s while Q-Pet is actually active.
    if (isDesktopRuntime() && petVisibleRef.current) {
      const now = Date.now();
      if (now - lastPetDriftSyncAtRef.current >= 10_000) {
        lastPetDriftSyncAtRef.current = now;
        void broadcastPetSnapshot(buildCurrentPetSnapshot());
      }
    }
  }, [tickTimer, creditFocus, buildCurrentPetSnapshot]);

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
    const id = window.setInterval(runTimerTick, 500);
    const onVisibility = () => {
      if (!document.hidden) runTimerTick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [timerStatus, runTimerTick]);

  // Sync timer target & schedules to Rust background scheduler + push pet snapshot on state changes
  const syncSchedulerAndPet = useCallback(() => {
    if (!isDesktopRuntime()) return;
    const t = useTimerStore.getState();
    const p = useProductivityStore.getState();
    const todayKey = toLocalDateKey();
    const timerTargetEpochMs =
      t.status === 'running' && t.settings.mode === 'pomodoro' && t.remainingSec > 0
        ? (t.roundDeadlineEpochMs ?? Date.now() + t.remainingSec * 1000)
        : null;
    void syncDesktopScheduler({
      timerTargetEpochMs,
      timerPhase: t.status === 'running' ? t.phase : null,
      timerTitle:
        t.phase === 'focus' ? '收获一颗饱满番茄' : '小憩时光结束',
      schedules: (p.schedules ?? []).map((s) => ({
        id: s.id,
        title: s.title,
        timeOfDay: s.timeOfDay,
        date: s.date ?? null,
        repeat: s.repeat,
        enabled: s.enabled,
        remindWithVoice: s.remindWithVoice,
        lastTriggeredDate: s.lastTriggeredDate ?? null,
        completedDate: s.completedDates?.includes(todayKey) ? todayKey : null,
        snoozedUntilEpochMs: s.snoozedUntilEpochMs ?? null,
      })),
    });
    void broadcastPetSnapshot(buildCurrentPetSnapshot());
  }, [buildCurrentPetSnapshot]);

  // Re-broadcast snapshot whenever today's real pomodoro count changes
  useEffect(() => {
    if (isDesktopRuntime()) {
      void broadcastPetSnapshot(buildCurrentPetSnapshot());
    }
  }, [options.todayPomodoros, buildCurrentPetSnapshot]);

  useEffect(() => {
    if (!isDesktopRuntime()) return;
    syncSchedulerAndPet();
    const unsubTimer = useTimerStore.subscribe((state, prev) => {
      if (
        state.status !== prev.status ||
        state.phase !== prev.phase ||
        state.settings.mode !== prev.settings.mode ||
        state.activeReminder !== prev.activeReminder
      ) {
        syncSchedulerAndPet();
      }
    });
    const unsubProd = useProductivityStore.subscribe((state, prev) => {
      if (state.schedules !== prev.schedules || state.activeTodoId !== prev.activeTodoId) {
        syncSchedulerAndPet();
      }
    });
    const unsubSpace = useSpaceStore.subscribe((state, prev) => {
      if (
        state.settings.companionPack !== prev.settings.companionPack ||
        state.settings.theme !== prev.settings.theme
      ) {
        syncSchedulerAndPet();
      }
    });
    const unsubSyncReq = subscribePetSyncRequests(() => {
      petVisibleRef.current = true;
      lastPetDriftSyncAtRef.current = Date.now();
      void broadcastPetSnapshot(buildCurrentPetSnapshot());
    });
    const unsubMainVis =
      typeof subscribeMainWindowVisibility === 'function'
        ? subscribeMainWindowVisibility((visible) => {
            if (visible) {
              petVisibleRef.current = false;
            }
          })
        : () => {};
    return () => {
      unsubTimer();
      unsubProd();
      unsubSpace();
      unsubSyncReq();
      unsubMainVis();
    };
  }, [syncSchedulerAndPet, buildCurrentPetSnapshot]);

  // Listen to Q-Pet commands (start/pause/break/next-focus/switch-pack/dismiss-alert)
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    return subscribePetCommands((cmd) => {
      const t = useTimerStore.getState();
      if (cmd.action === 'toggle-timer') {
        if (t.awayCheck !== null) {
          // Surface main window so the user can confirm/trim the unresolved awayCheck
          void exitDesktopPetMode();
          return;
        }
        if (t.status === 'running') {
          const credited = t.pauseTimer();
          if (credited > 0) creditFocus(credited);
        } else if (t.status === 'paused') {
          t.resumeTimer();
        } else if (t.settings.mode === 'passive') {
          t.setMode('pomodoro');
          useTimerStore.getState().startTimer();
        } else {
          t.startTimer();
        }
      } else if (cmd.action === 'open-main') {
        petAlertTitleRef.current = null;
        if (cmd.payload === 'focus-note') {
          window.dispatchEvent(new CustomEvent('chillspace:focus-note'));
        }
      } else if (cmd.action === 'start-break') {
        petAlertTitleRef.current = null;
        t.startBreak();
      } else if (cmd.action === 'next-focus') {
        petAlertTitleRef.current = null;
        t.startNextFocus();
      } else if (cmd.action === 'dismiss-alert') {
        petAlertTitleRef.current = null;
        t.dismissReminder();
      } else if (cmd.action === 'switch-pack') {
        const curPack = useSpaceStore.getState().settings.companionPack ?? 'xiaoyu';
        const nextPack = cmd.payload || (curPack === 'eri' ? 'xiaoyu' : 'eri');
        useSpaceStore.getState().updateSettings({ companionPack: nextPack });
      }
      syncSchedulerAndPet();
    });
  }, [syncSchedulerAndPet]);

  // Shared helper to fire a scheduled reminder alarm cleanly
  const triggerScheduleReminder = useCallback(
    (
      scheduleId: string | undefined,
      title: string,
      timeOfDay?: string,
      remindWithVoice?: boolean,
      triggerDateKey?: string,
    ) => {
      const todayKey = triggerDateKey ?? toLocalDateKey();
      const prod = useProductivityStore.getState();
      const matchedItem = scheduleId
        ? (prod.schedules ?? []).find((item) => item.id === scheduleId)
        : undefined;
      if (scheduleId && typeof prod.markScheduleTriggeredToday === 'function') {
        void prod.markScheduleTriggeredToday(scheduleId, todayKey);
      }
      petAlertTitleRef.current = `日程提醒 · ${title}`;
      const timerSettings = useTimerStore.getState().settings;
      if (timerSettings.enableAmbientChime) {
        playGentleChime(timerSettings.reminderStyle);
      }
      const packId = useSpaceStore.getState().settings.companionPack ?? 'xiaoyu';
      const shouldSpeak =
        remindWithVoice !== undefined
          ? remindWithVoice
          : (matchedItem?.remindWithVoice ?? true);
      const line =
        packId === 'eri'
          ? `${timeOfDay ? `${timeOfDay} 到了` : '时间到了'}。日程「${title}」，别错过节点。`
          : `${timeOfDay ? `已经 ${timeOfDay} 啦，` : ''}提醒你该处理日程「${title}」了哦。`;
      setCompanionWhisper({
        id: `schedule-${scheduleId ?? Date.now()}-${todayKey}-${timeOfDay ?? Date.now()}`,
        tag: timeOfDay ? `日程 · ${timeOfDay}` : '日程提醒',
        text: line,
        voiceMode: shouldSpeak ? 'force' : 'silent',
        scheduleId,
        snoozeMinutes: 5,
      });
      pluginHost.emit('schedule:trigger', {
        scheduleId: scheduleId ?? 'ad-hoc',
        title,
        timeOfDay: timeOfDay ?? '',
      });
      if (isDesktopRuntime()) {
        void broadcastPetSnapshot(buildCurrentPetSnapshot());
      }
    },
    [buildCurrentPetSnapshot],
  );

  // Desktop: subscribe to Rust background scheduler alarms
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    return subscribeSchedulerAlarms((alarm) => {
      if (alarm.kind === 'schedule') {
        triggerScheduleReminder(
          alarm.scheduleId,
          alarm.title,
          alarm.timeOfDay,
          alarm.remindWithVoice,
        );
      } else if (alarm.kind === 'timer') {
        runTimerTick();
      }
    });
  }, [triggerScheduleReminder, runTimerTick]);

  // Web browser fallback: check due schedules immediately and every 15 seconds (2-minute grace + cross-midnight + snooze)
  useEffect(() => {
    if (isDesktopRuntime()) return;
    const checkSchedules = () => {
      const prod = useProductivityStore.getState();
      if (!prod.loaded || !Array.isArray(prod.schedules) || prod.schedules.length === 0) return;
      const dueMatches = findDueWebSchedules(prod.schedules, Date.now());
      for (const match of dueMatches) {
        triggerScheduleReminder(
          match.item.id,
          match.item.title,
          match.displayTimeOfDay,
          match.item.remindWithVoice,
          match.triggerDateKey,
        );
      }
    };
    checkSchedules();
    const id = window.setInterval(checkSchedules, 15_000);
    return () => window.clearInterval(id);
  }, [triggerScheduleReminder]);

  // Pomodoro completion → credit a tomato to the active To-Do; emit plugin events; flush focus time when timer stops
  useEffect(() => {
    return useTimerStore.subscribe((state, prev) => {
      const productivity = useProductivityStore.getState();
      const activeTitle = productivity.activeTodoId
        ? (productivity.todos.find((t) => t.id === productivity.activeTodoId)?.title ?? null)
        : null;

      if (
        (prev.status === 'idle' || prev.status === 'completed') &&
        state.status === 'running' &&
        state.phase === 'focus'
      ) {
        productivity.resetRoundFocusTracking?.();
        petAlertTitleRef.current = null;
        const packId = useSpaceStore.getState().settings.companionPack ?? 'xiaoyu';
        setCompanionWhisper(buildFocusStartDialogue(activeTitle, packId));
        pluginHost.emit('timer:start', {
          mode: state.settings.mode,
          phase: 'focus',
          targetSec:
            state.settings.mode === 'pomodoro'
              ? state.settings.pomodoroMinutes * 60
              : state.settings.stopwatchGoalMinutes * 60,
          todoTitle: activeTitle,
        });
      }
      if (prev.status !== 'running' && state.status === 'running' && state.phase === 'break') {
        petAlertTitleRef.current = null;
        pluginHost.emit('break:start', { breakMinutes: state.settings.breakMinutes });
      }
      if (prev.status === 'running' && state.status === 'paused') {
        pluginHost.emit('timer:pause', {
          mode: state.settings.mode,
          elapsedSec: state.elapsedSec,
          remainingSec: state.remainingSec,
        });
      }
      if (
        prev.status === 'running' &&
        state.status === 'completed' &&
        state.phase === 'focus' &&
        state.settings.mode === 'pomodoro'
      ) {
        void productivity.creditPomodoro();
        const roundSec =
          state.plannedDurationSec > 0
            ? state.plannedDurationSec
            : state.elapsedSec > 0
              ? state.elapsedSec
              : state.settings.pomodoroMinutes * 60;
        const roundMinutes = roundSec / 60;
        const expGain = Math.max(15, Math.round(roundMinutes * 1.5));
        const noticeMode = useSpaceStore.getState().settings.storyUnlockNoticeMode ?? 'instant';
        void grantBondExp(
          expGain,
          noticeMode === 'instant'
            ? { isPomodoro: true }
            : { isPomodoro: true, noticeMode },
        );
        if (noticeMode === 'after-round') {
          useBondStore.getState().flushDeferredNotices();
        }
        const packId = useSpaceStore.getState().settings.companionPack ?? 'xiaoyu';
        setCompanionWhisper(buildFocusCompleteDialogue(roundMinutes, activeTitle, packId));
        pluginHost.emit('timer:complete', {
          mode: 'pomodoro',
          phase: 'focus',
          durationSec: roundSec,
          todoTitle: activeTitle,
        });
      }
      if (
        state.settings.mode === 'stopwatch' &&
        !prev.goalTriggered &&
        state.goalTriggered
      ) {
        // Stopwatch goals receive 1.25x credit via sessionTracker; do NOT mark isPomodoro: true
        // (which would falsely add +12.5m fallback pomodoro bonus).
        const noticeMode = useSpaceStore.getState().settings.storyUnlockNoticeMode ?? 'instant';
        void grantBondExp(
          25,
          noticeMode === 'instant'
            ? { isPomodoro: false }
            : { isPomodoro: false, noticeMode },
        );
        if (noticeMode === 'after-round') {
          useBondStore.getState().flushDeferredNotices();
        }
        pluginHost.emit('timer:complete', {
          mode: 'stopwatch',
          phase: 'focus',
          durationSec: state.elapsedSec,
          todoTitle: activeTitle,
        });
      }
      if (prev.status === 'running' && state.status !== 'running') {
        void productivity.flushFocus();
      }
      if (state.status === 'idle' && prev.status !== 'idle') {
        productivity.resetRoundFocusTracking?.();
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
        const packId = useSpaceStore.getState().settings.companionPack ?? 'xiaoyu';
        setCompanionWhisper(buildTodoDoneDialogue(newlyDone.title, packId));
        void grantBondExp(8);
        pluginHost.emit('todo:done', { todoId: newlyDone.id, title: newlyDone.title });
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
      const credited = pauseTimer();
      if (credited > 0) creditFocus(credited);
    } else if (timerStatus === 'paused') {
      resumeTimer();
    } else {
      startTimer();
    }
  }, [timerStatus, pauseTimer, creditFocus, resumeTimer, startTimer]);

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
    pushExternalWhisper,
    handleQuickToggleTimer,
    handleResolveAwayCheck,
  };
}
