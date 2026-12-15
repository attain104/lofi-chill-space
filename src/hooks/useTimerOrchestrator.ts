import { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import type { PetStateSnapshot } from '../types/ui';
import { toLocalDateKey } from '../utils/date';
import {
  broadcastPetSnapshot,
  isDesktopRuntime,
  subscribePetCommands,
  subscribeSchedulerAlarms,
  syncDesktopScheduler,
} from '../utils/desktopWindow';

export interface TimerOrchestratorResult {
  companionWhisper: CompanionDialogue | null;
  pushExternalWhisper: (dialogue: CompanionDialogue) => void;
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
  const petAlertTitleRef = useRef<string | null>(null);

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
        ? (t.phase === 'focus' ? t.settings.pomodoroMinutes : t.settings.breakMinutes) * 60
        : t.settings.stopwatchGoalMinutes * 60;

    return {
      packId,
      characterName: manifest.characterName,
      timerMode: t.settings.mode,
      timerStatus: t.status,
      timerPhase: t.phase,
      remainingSec: t.remainingSec,
      elapsedSec: t.elapsedSec,
      pomodoroTotalSec: totalSec,
      activeTodoTitle,
      bubbleText: t.activeReminder?.title ?? null,
      alertTitle: petAlertTitleRef.current ?? t.activeReminder?.title ?? null,
      nextMilestoneLabel,
      todayPomodoros: b.completedPomodoros,
    };
  }, []);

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
      if (isDesktopRuntime()) {
        void broadcastPetSnapshot(buildCurrentPetSnapshot());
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
  }, [timerStatus, tickTimer, creditFocus, buildCurrentPetSnapshot]);

  // Sync timer target & schedules to Rust background scheduler + push pet snapshot on state changes
  const syncSchedulerAndPet = useCallback(() => {
    if (!isDesktopRuntime()) return;
    const t = useTimerStore.getState();
    const p = useProductivityStore.getState();
    const timerTargetEpochMs =
      t.status === 'running' && t.settings.mode === 'pomodoro' && t.remainingSec > 0
        ? Date.now() + t.remainingSec * 1000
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
      })),
    });
    void broadcastPetSnapshot(buildCurrentPetSnapshot());
  }, [buildCurrentPetSnapshot]);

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
      if (state.settings.companionPack !== prev.settings.companionPack) {
        syncSchedulerAndPet();
      }
    });
    return () => {
      unsubTimer();
      unsubProd();
      unsubSpace();
    };
  }, [syncSchedulerAndPet]);

  // Listen to Q-Pet commands (start/pause/break/next-focus/switch-pack/dismiss-alert)
  useEffect(() => {
    if (!isDesktopRuntime()) return;
    return subscribePetCommands((cmd) => {
      const t = useTimerStore.getState();
      if (cmd.action === 'toggle-timer') {
        if (t.status === 'running') {
          t.pauseTimer();
        } else if (t.status === 'paused') {
          t.resumeTimer();
        } else if (t.settings.mode === 'passive') {
          t.setMode('pomodoro');
          useTimerStore.getState().startTimer();
        } else {
          t.startTimer();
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
    (scheduleId: string | undefined, title: string, timeOfDay?: string) => {
      const todayKey = toLocalDateKey();
      const prod = useProductivityStore.getState();
      if (scheduleId && typeof prod.markScheduleTriggeredToday === 'function') {
        void prod.markScheduleTriggeredToday(scheduleId, todayKey);
      }
      petAlertTitleRef.current = `日程提醒 · ${title}`;
      const timerSettings = useTimerStore.getState().settings;
      if (timerSettings.enableAmbientChime) {
        playGentleChime(timerSettings.reminderStyle);
      }
      const packId = useSpaceStore.getState().settings.companionPack ?? 'xiaoyu';
      const line =
        packId === 'eri'
          ? `${timeOfDay ? `${timeOfDay} 到了` : '时间到了'}。日程「${title}」，别错过节点。`
          : `${timeOfDay ? `已经 ${timeOfDay} 啦，` : ''}提醒你该处理日程「${title}」了哦。`;
      setCompanionWhisper({
        id: `schedule-${scheduleId ?? Date.now()}-${todayKey}`,
        tag: timeOfDay ? `日程 · ${timeOfDay}` : '日程提醒',
        text: line,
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
        triggerScheduleReminder(alarm.scheduleId, alarm.title, alarm.timeOfDay);
      } else if (alarm.kind === 'timer') {
        useTimerStore.getState().tick();
        void broadcastPetSnapshot(buildCurrentPetSnapshot());
      }
    });
  }, [triggerScheduleReminder, buildCurrentPetSnapshot]);

  // Web browser fallback: check due schedules every 15 seconds when not running inside Tauri
  useEffect(() => {
    if (isDesktopRuntime()) return;
    const checkSchedules = () => {
      const prod = useProductivityStore.getState();
      if (!prod.loaded || !Array.isArray(prod.schedules) || prod.schedules.length === 0) return;
      const now = new Date();
      const todayKey = toLocalDateKey(now);
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayOfWeek = now.getDay(); // 0 Sun .. 6 Sat
      const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;

      for (const item of prod.schedules) {
        if (!item.enabled || item.timeOfDay !== hhmm) continue;
        if (item.lastTriggeredDate === todayKey) continue;
        if (item.completedDates?.includes(todayKey)) continue;
        if (item.repeat === 'once' && item.date && item.date !== todayKey) continue;
        if (item.repeat === 'weekdays' && !isWeekday) continue;
        triggerScheduleReminder(item.id, item.title, item.timeOfDay);
      }
    };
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
        const expGain = Math.max(15, Math.round(state.settings.pomodoroMinutes * 1.5));
        void grantBondExp(expGain, { isPomodoro: true });
        pluginHost.emit('timer:complete', {
          mode: 'pomodoro',
          phase: 'focus',
          durationSec: state.elapsedSec || state.settings.pomodoroMinutes * 60,
          todoTitle: activeTitle,
        });
      }
      if (
        state.settings.mode === 'stopwatch' &&
        !prev.goalTriggered &&
        state.goalTriggered
      ) {
        void grantBondExp(25, { isPomodoro: true });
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
    pushExternalWhisper,
    handleQuickToggleTimer,
    handleResolveAwayCheck,
  };
}
