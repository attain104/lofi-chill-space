import {
  BellRing,
  Coffee,
  Maximize2,
  NotebookPen,
  Pause,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playGentleChime } from '../engines/chime';
import type { CompanionPackId, PetSizePreset, SpaceTheme } from '../types';
import type {
  PetCommandPayload,
  PetStateSnapshot,
  SchedulerAlarmPayload,
} from '../types/ui';
import {
  emitPetCommand,
  isDesktopRuntime,
  notifyPetWindowReady,
  startCurrentWindowDragging,
  subscribePetStateSync,
  subscribeSchedulerAlarms,
} from '../utils/desktopWindow';

type PetPose = 'idle' | 'focus' | 'break' | 'alert' | 'sleep' | 'cheer' | 'glasses';

const SPACE_SETTINGS_STORAGE_KEY = 'chillspace-space-settings';
const DRAG_THRESHOLD_PX = 5;
const SINGLE_CLICK_DELAY_MS = 220;
const INTERACTION_POSE_DURATION_MS = 2400;

const XIAOYU_GREETINGS = [
  '小屿在桌角陪着你呢 ☕',
  '一步一步慢慢来，很棒啦 ✨',
  '累了就伸个懒腰再继续～',
];

const ERI_GREETINGS = [
  '进度稳住，别被分心带走。',
  '推一下眼镜，继续推进下一段。',
  '窗外节奏正好，保持手感。',
];

const PET_SIZE_MAP: Record<PetSizePreset, { width: number; height: number }> = {
  sm: { width: 184, height: 212 },
  md: { width: 224, height: 256 },
  lg: { width: 268, height: 304 },
};

function isValidTheme(value: unknown): value is SpaceTheme {
  return value === 'paper' || value === 'sage' || value === 'dusk' || value === 'night';
}

function readStoredTheme(): SpaceTheme {
  if (typeof window === 'undefined') return 'dusk';
  try {
    const params = new URLSearchParams(window.location.search);
    const queryTheme = params.get('theme');
    if (isValidTheme(queryTheme)) return queryTheme;

    const raw = window.localStorage.getItem(SPACE_SETTINGS_STORAGE_KEY);
    if (!raw) return 'dusk';
    const parsed = JSON.parse(raw) as { state?: { settings?: { theme?: unknown } } };
    const stored = parsed?.state?.settings?.theme;
    return isValidTheme(stored) ? stored : 'dusk';
  } catch {
    return 'dusk';
  }
}

function readDemoConfig(): {
  isDemo: boolean;
  packId: CompanionPackId;
  stateParam: string | null;
  sizePreset: PetSizePreset | null;
} {
  if (typeof window === 'undefined') {
    return { isDemo: false, packId: 'xiaoyu', stateParam: null, sizePreset: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const isDemo = params.get('demo') === '1';
    const packParam = params.get('pack');
    const packId: CompanionPackId = packParam === 'eri' ? 'eri' : 'xiaoyu';
    const stateParam = params.get('state');
    const sizeParam = params.get('size');
    const sizePreset: PetSizePreset | null =
      sizeParam === 'sm' || sizeParam === 'md' || sizeParam === 'lg' ? sizeParam : null;
    return { isDemo, packId, stateParam, sizePreset };
  } catch {
    return { isDemo: false, packId: 'xiaoyu', stateParam: null, sizePreset: null };
  }
}

function createInitialSnapshot(
  isDemo: boolean,
  demoPack: CompanionPackId,
  demoState: string | null,
): PetStateSnapshot {
  const characterName = demoPack === 'eri' ? '绘里' : '小屿';
  if (!isDemo) {
    return {
      packId: 'xiaoyu',
      characterName: '小屿',
      timerMode: 'pomodoro',
      timerStatus: 'idle',
      timerPhase: 'focus',
      remainingSec: 25 * 60,
      elapsedSec: 0,
      pomodoroTotalSec: 25 * 60,
      activeTodoTitle: null,
      bubbleText: null,
      alertTitle: null,
      nextMilestoneLabel: null,
      todayPomodoros: 0,
    };
  }

  if (demoState === 'completed') {
    return {
      packId: demoPack,
      characterName,
      timerMode: 'pomodoro',
      timerStatus: 'completed',
      timerPhase: 'focus',
      remainingSec: 0,
      elapsedSec: 25 * 60,
      pomodoroTotalSec: 25 * 60,
      activeTodoTitle: '打磨 Q 版桌宠动效',
      bubbleText: null,
      alertTitle: '本轮 25 分钟专注完成！',
      nextMilestoneLabel: '10h 窗前旅伴',
      todayPomodoros: 3,
    };
  }

  if (demoState === 'break') {
    return {
      packId: demoPack,
      characterName,
      timerMode: 'pomodoro',
      timerStatus: 'running',
      timerPhase: 'break',
      remainingSec: 4 * 60 + 15,
      elapsedSec: 45,
      pomodoroTotalSec: 5 * 60,
      activeTodoTitle: '泡杯热茶喘口气',
      bubbleText: null,
      alertTitle: null,
      nextMilestoneLabel: '10h 窗前旅伴',
      todayPomodoros: 2,
    };
  }

  if (demoState === 'paused') {
    return {
      packId: demoPack,
      characterName,
      timerMode: 'pomodoro',
      timerStatus: 'paused',
      timerPhase: 'focus',
      remainingSec: 16 * 60 + 8,
      elapsedSec: 8 * 60 + 52,
      pomodoroTotalSec: 25 * 60,
      activeTodoTitle: '整理阅读笔记',
      bubbleText: null,
      alertTitle: null,
      nextMilestoneLabel: '10h 窗前旅伴',
      todayPomodoros: 1,
    };
  }

  return {
    packId: demoPack,
    characterName,
    timerMode: 'pomodoro',
    timerStatus: 'running',
    timerPhase: 'focus',
    remainingSec: 18 * 60 + 42,
    elapsedSec: 6 * 60 + 18,
    pomodoroTotalSec: 25 * 60,
    activeTodoTitle: '阅读 Lo-Fi 设计稿',
    bubbleText: null,
    alertTitle: null,
    nextMilestoneLabel: '10h 窗前旅伴',
    todayPomodoros: 2,
  };
}

export function formatPetDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '00:00';
  }
  const safe = Math.floor(totalSeconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

function formatCurrentClock(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function computeProgressRatio(snapshot: PetStateSnapshot): number {
  if (snapshot.timerMode === 'pomodoro') {
    if (snapshot.timerStatus === 'completed') return 1;
    const total =
      Number.isFinite(snapshot.pomodoroTotalSec) && snapshot.pomodoroTotalSec > 0
        ? snapshot.pomodoroTotalSec
        : 25 * 60;
    const rem =
      Number.isFinite(snapshot.remainingSec) && snapshot.remainingSec > 0
        ? snapshot.remainingSec
        : 0;
    const done = Math.max(0, total - rem);
    return Math.max(0, Math.min(1, done / total));
  }
  if (snapshot.timerMode === 'stopwatch') {
    if (!Number.isFinite(snapshot.elapsedSec) || snapshot.elapsedSec <= 0) return 0;
    return Math.max(0.04, (snapshot.elapsedSec % 3600) / 3600);
  }
  return 0.16;
}

interface FallbackChibiProps {
  packId: CompanionPackId;
  pose: PetPose;
}

function FallbackChibiSvg({ packId, pose }: FallbackChibiProps) {
  const isEri = packId === 'eri';
  const hairMain = isEri ? '#2b3242' : '#533b2e';
  const hairShade = isEri ? '#1f2533' : '#3d2a20';
  const outfit = isEri ? '#404e68' : '#b8885c';
  const outfitAccent = isEri ? '#8fa7c9' : '#ecd9bd';
  const isSleeping = pose === 'sleep';
  const isCheering = pose === 'cheer';
  const isAlert = pose === 'alert';
  const showGlasses = isEri && (pose === 'glasses' || pose === 'focus');

  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full select-none pointer-events-none"
      role="img"
      aria-label={isEri ? '绘里 Q 版桌宠' : '小屿 Q 版桌宠'}
    >
      {/* Back hair silhouette */}
      {isEri ? (
        <path
          d="M27 56 C25 30, 42 18, 60 18 C78 18, 95 30, 93 56 C94 74, 88 86, 80 88 L40 88 C32 86, 26 74, 27 56 Z"
          fill={hairShade}
        />
      ) : (
        <>
          <circle cx="84" cy="24" r="12" fill={hairMain} />
          <circle cx="84" cy="24" r="6" fill={outfitAccent} opacity="0.7" />
          <path
            d="M26 55 C26 28, 42 18, 60 18 C78 18, 94 28, 94 55 C94 70, 86 82, 78 86 L42 86 C34 82, 26 70, 26 55 Z"
            fill={hairShade}
          />
        </>
      )}

      {/* Body & sweater */}
      <path
        d="M36 92 C36 80, 46 74, 60 74 C74 74, 84 80, 84 92 L88 110 C78 114, 42 114, 32 110 Z"
        fill={outfit}
      />
      <path d="M51 76 L60 85 L69 76" fill="none" stroke={outfitAccent} strokeWidth="3.2" strokeLinecap="round" />

      {/* Head */}
      <ellipse cx="60" cy="54" rx="26" ry="24" fill="#fbe8d8" />

      {/* Cheek blush */}
      <ellipse cx="44" cy="60" rx="4.5" ry="2.6" fill="#eb9f97" opacity="0.55" />
      <ellipse cx="76" cy="60" rx="4.5" ry="2.6" fill="#eb9f97" opacity="0.55" />

      {/* Eyes */}
      {isSleeping ? (
        <>
          <path d="M44 54 Q49 58 54 54" fill="none" stroke={hairShade} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M66 54 Q71 58 76 54" fill="none" stroke={hairShade} strokeWidth="2.4" strokeLinecap="round" />
        </>
      ) : isCheering ? (
        <>
          <path d="M44 55 Q49 49 54 55" fill="none" stroke={hairShade} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M66 55 Q71 49 76 55" fill="none" stroke={hairShade} strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="49" cy="53" r="3.4" fill={hairShade} />
          <circle cx="71" cy="53" r="3.4" fill={hairShade} />
          <circle cx="47.8" cy="51.7" r="1.15" fill="#fffaf4" />
          <circle cx="69.8" cy="51.7" r="1.15" fill="#fffaf4" />
        </>
      )}

      {/* Eri glasses */}
      {showGlasses && (
        <g stroke="#d8b488" strokeWidth="1.9" fill="none">
          <rect x="41" y="47.5" width="15" height="11" rx="4" />
          <rect x="64" y="47.5" width="15" height="11" rx="4" />
          <line x1="56" y1="53" x2="64" y2="53" />
        </g>
      )}

      {/* Mouth */}
      {isAlert ? (
        <circle cx="60" cy="64" r="2.7" fill="#c77266" />
      ) : isCheering ? (
        <path d="M55 62 Q60 68 65 62" fill="none" stroke="#b5665a" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <path d="M56 63 Q60 66 64 63" fill="none" stroke="#b5665a" strokeWidth="2" strokeLinecap="round" />
      )}

      {/* Front bangs */}
      <path
        d="M32 50 C33 27, 46 19, 60 19 C74 19, 87 27, 88 50 C82 40, 74 37, 68 42 C64 35, 56 35, 51 42 C45 36, 37 40, 32 50 Z"
        fill={hairMain}
      />

      {/* Pose prop badge */}
      {pose === 'focus' && (
        <g transform="translate(82 78)">
          <rect x="0" y="0" width="18" height="14" rx="3" fill={outfitAccent} />
          <line x1="4" y1="5" x2="14" y2="5" stroke={hairShade} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="4" y1="9" x2="11" y2="9" stroke={hairShade} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {pose === 'break' && (
        <g transform="translate(83 78)">
          <rect x="0" y="3" width="14" height="12" rx="3" fill={outfitAccent} />
          <path d="M14 6 C18 6, 18 12, 14 12" fill="none" stroke={outfitAccent} strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}

interface ContextMenuState {
  x: number;
  y: number;
}

export function PetApp() {
  const demoConfig = useMemo(() => readDemoConfig(), []);
  const isDesktop = useMemo(() => isDesktopRuntime(), []);

  const [theme, setTheme] = useState<SpaceTheme>(() => readStoredTheme());
  const [snapshot, setSnapshot] = useState<PetStateSnapshot>(() =>
    createInitialSnapshot(demoConfig.isDemo, demoConfig.packId, demoConfig.stateParam),
  );
  const [activeAlarm, setActiveAlarm] = useState<SchedulerAlarmPayload | null>(() => {
    if (demoConfig.isDemo && demoConfig.stateParam === 'alert') {
      return {
        kind: 'schedule',
        scheduleId: 'demo-alert',
        title: '喝水伸懒腰，休息两分钟',
        timeOfDay: '15:00',
        remindWithVoice: true,
        firedAt: Date.now(),
      };
    }
    return null;
  });
  const [interactionPose, setInteractionPose] = useState<PetPose | null>(null);
  const [clickBubble, setClickBubble] = useState<string | null>(null);
  const [imgStage, setImgStage] = useState<'pose' | 'idle' | 'fallback'>('pose');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [clockText, setClockText] = useState<string>(() => formatCurrentClock());

  const greetingIndexRef = useRef(0);
  const clickTimerRef = useRef<number | null>(null);
  const interactionTimerRef = useRef<number | null>(null);
  const lastAlarmKeyRef = useRef<string | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dragged: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  // Apply active theme to <html> so semantic --cs-* tokens match main window
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Listen to storage theme updates from main window
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === SPACE_SETTINGS_STORAGE_KEY || event.key === null) {
        setTheme(readStoredTheme());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Keep passive clock updated
  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(formatCurrentClock());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to Tauri state snapshots & background scheduler alarms
  useEffect(() => {
    if (!isDesktop) return;

    const unsubState = subscribePetStateSync((nextSnapshot) => {
      setSnapshot((prev) => {
        if (prev.timerStatus === 'running' && nextSnapshot.timerStatus === 'completed') {
          playGentleChime('gentle');
        }
        return nextSnapshot;
      });
    });

    const unsubAlarm = subscribeSchedulerAlarms((alarm) => {
      const dedupKey = `${alarm.kind}:${alarm.scheduleId ?? 'timer'}:${alarm.firedAt}`;
      if (lastAlarmKeyRef.current === dedupKey) return;
      lastAlarmKeyRef.current = dedupKey;
      setActiveAlarm(alarm);
      playGentleChime('gentle');
    });

    // Notify Rust backend that listeners are attached so cached snapshot & queued alarms flush immediately
    void notifyPetWindowReady();

    return () => {
      unsubState();
      unsubAlarm();
    };
  }, [isDesktop]);

  // Live countdown ticker in ?demo=1 preview mode
  useEffect(() => {
    if (!demoConfig.isDemo || snapshot.timerStatus !== 'running') return;
    const id = window.setInterval(() => {
      setSnapshot((prev) => {
        if (prev.timerStatus !== 'running') return prev;
        if (prev.timerMode === 'pomodoro') {
          const nextRemaining = Math.max(0, prev.remainingSec - 1);
          if (nextRemaining === 0) {
            playGentleChime('gentle');
            return {
              ...prev,
              remainingSec: 0,
              elapsedSec: prev.elapsedSec + 1,
              timerStatus: 'completed',
              alertTitle:
                prev.timerPhase === 'focus' ? '本轮专注完成啦！' : '休息结束，准备下一轮',
            };
          }
          return {
            ...prev,
            remainingSec: nextRemaining,
            elapsedSec: prev.elapsedSec + 1,
          };
        }
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [demoConfig.isDemo, snapshot.timerStatus]);

  // Close context menu on Escape or outside pointerdown
  useEffect(() => {
    if (!contextMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    const onPointerDown = () => {
      setContextMenu(null);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [contextMenu]);

  // Clear pending timers on unmount
  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current);
      if (interactionTimerRef.current !== null) window.clearTimeout(interactionTimerRef.current);
    };
  }, []);

  const packId = snapshot.packId || 'xiaoyu';

  const activePose: PetPose = useMemo(() => {
    if (interactionPose) return interactionPose;
    if (activeAlarm) return 'alert';
    if (snapshot.timerStatus === 'completed') {
      return packId === 'xiaoyu' ? 'cheer' : 'alert';
    }
    if (snapshot.alertTitle) return 'alert';
    if (
      snapshot.timerPhase === 'break' &&
      (snapshot.timerStatus === 'running' || snapshot.timerStatus === 'paused')
    ) {
      return 'break';
    }
    if (snapshot.timerStatus === 'running') return 'focus';
    if (snapshot.timerStatus === 'paused') return 'sleep';
    return 'idle';
  }, [
    interactionPose,
    activeAlarm,
    snapshot.alertTitle,
    snapshot.timerStatus,
    snapshot.timerPhase,
    packId,
  ]);

  // Reset image fallback stage whenever character or pose changes
  useEffect(() => {
    setImgStage('pose');
  }, [packId, activePose]);

  const sendCommand = useCallback(
    (command: PetCommandPayload) => {
      setContextMenu(null);
      if (isDesktop) {
        if (
          command.action === 'dismiss-alert' ||
          command.action === 'start-break' ||
          command.action === 'next-focus' ||
          command.action === 'open-main' ||
          command.action === 'toggle-timer'
        ) {
          setActiveAlarm(null);
        }
        void emitPetCommand(command);
        return;
      }

      // Interactive local state transitions for ?demo=1 browser preview
      if (command.action === 'dismiss-alert') {
        setActiveAlarm(null);
        setSnapshot((prev) => ({ ...prev, alertTitle: null }));
        return;
      }
      if (command.action === 'toggle-timer') {
        setSnapshot((prev) => {
          if (prev.timerStatus === 'running') {
            return { ...prev, timerStatus: 'paused' };
          }
          if (prev.timerStatus === 'completed') {
            return {
              ...prev,
              timerStatus: 'running',
              timerPhase: 'focus',
              remainingSec: prev.pomodoroTotalSec,
              alertTitle: null,
            };
          }
          return { ...prev, timerStatus: 'running', alertTitle: null };
        });
        return;
      }
      if (command.action === 'start-break') {
        setActiveAlarm(null);
        setSnapshot((prev) => ({
          ...prev,
          timerStatus: 'running',
          timerPhase: 'break',
          remainingSec: 5 * 60,
          pomodoroTotalSec: 5 * 60,
          alertTitle: null,
        }));
        return;
      }
      if (command.action === 'next-focus') {
        setActiveAlarm(null);
        setSnapshot((prev) => ({
          ...prev,
          timerStatus: 'running',
          timerPhase: 'focus',
          remainingSec: 25 * 60,
          pomodoroTotalSec: 25 * 60,
          alertTitle: null,
        }));
        return;
      }
      if (command.action === 'switch-pack') {
        setSnapshot((prev) => {
          const nextPack: CompanionPackId = prev.packId === 'eri' ? 'xiaoyu' : 'eri';
          return {
            ...prev,
            packId: nextPack,
            characterName: nextPack === 'eri' ? '绘里' : '小屿',
          };
        });
        return;
      }
      if (command.action === 'open-main') {
        setClickBubble('桌面端将展开完整窗前空间');
        if (interactionTimerRef.current !== null) window.clearTimeout(interactionTimerRef.current);
        interactionTimerRef.current = window.setTimeout(() => setClickBubble(null), 1800);
        return;
      }
      if (command.action === 'quit') {
        setClickBubble('桌面端将退出 Chill Space');
        if (interactionTimerRef.current !== null) window.clearTimeout(interactionTimerRef.current);
        interactionTimerRef.current = window.setTimeout(() => setClickBubble(null), 1800);
      }
    },
    [isDesktop],
  );

  const triggerSingleClickReaction = useCallback(() => {
    const isEri = packId === 'eri';
    const nextPose: PetPose = isEri ? 'glasses' : 'cheer';
    const pool = isEri ? ERI_GREETINGS : XIAOYU_GREETINGS;
    const line = pool[greetingIndexRef.current % pool.length] ?? pool[0] ?? '';
    greetingIndexRef.current += 1;

    setInteractionPose(nextPose);
    setClickBubble(line);
    if (interactionTimerRef.current !== null) {
      window.clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = window.setTimeout(() => {
      setInteractionPose(null);
      setClickBubble(null);
    }, INTERACTION_POSE_DURATION_MS);
  }, [packId]);

  const handleSpritePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    setContextMenu(null);
    suppressNextClickRef.current = false;
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragged: false,
    };
  }, []);

  const handleSpritePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId || drag.dragged) return;
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (distance >= DRAG_THRESHOLD_PX) {
      drag.dragged = true;
      suppressNextClickRef.current = true;
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      void startCurrentWindowDragging();
    }
  }, []);

  const clearDragState = useCallback(() => {
    dragStateRef.current = null;
  }, []);

  const handleSpriteClick = useCallback(() => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null;
      triggerSingleClickReaction();
    }, SINGLE_CLICK_DELAY_MS);
  }, [triggerSingleClickReaction]);

  const handleSpriteDoubleClick = useCallback(() => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    sendCommand({ action: 'open-main' });
  }, [sendCommand]);

  const handleContextMenu = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const maxX = Math.max(8, window.innerWidth - 148);
    const maxY = Math.max(8, window.innerHeight - 134);
    setContextMenu({
      x: Math.min(Math.max(8, event.clientX), maxX),
      y: Math.min(Math.max(8, event.clientY), maxY),
    });
  }, []);

  const stopInteractiveEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  const hasAlert = Boolean(
    activeAlarm || snapshot.alertTitle || snapshot.timerStatus === 'completed',
  );
  const alertHeading =
    activeAlarm?.title ??
    snapshot.alertTitle ??
    (snapshot.timerStatus === 'completed'
      ? snapshot.timerPhase === 'focus'
        ? '本轮专注完成！'
        : '休息结束啦'
      : null);
  const passiveBubble = !hasAlert ? (clickBubble ?? snapshot.bubbleText) : null;

  const progressRatio = computeProgressRatio(snapshot);
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);
  const ringStrokeColor = hasAlert
    ? 'rgb(var(--cs-warn))'
    : snapshot.timerPhase === 'break'
      ? 'rgb(var(--cs-ok))'
      : 'rgb(var(--cs-accent))';

  const statusDotClass = hasAlert
    ? 'bg-warn cs-status-pulse'
    : snapshot.timerStatus === 'running'
      ? snapshot.timerPhase === 'break'
        ? 'bg-ok cs-status-pulse'
        : 'bg-accent cs-status-pulse'
      : 'bg-muted/60';

  const timeDisplay =
    snapshot.timerMode === 'pomodoro'
      ? formatPetDuration(snapshot.remainingSec)
      : snapshot.timerMode === 'stopwatch'
        ? formatPetDuration(snapshot.elapsedSec)
        : snapshot.elapsedSec > 0
          ? formatPetDuration(snapshot.elapsedSec)
          : clockText;

  const phaseTag =
    snapshot.timerStatus === 'completed'
      ? '完成'
      : snapshot.timerPhase === 'break'
        ? '休息'
        : snapshot.timerStatus === 'running'
          ? '专注'
          : snapshot.timerStatus === 'paused'
            ? '暂停'
            : snapshot.characterName || (packId === 'eri' ? '绘里' : '小屿');

  const spriteAnimClass =
    activePose === 'alert'
      ? 'cs-pet-anim-alert'
      : activePose === 'cheer'
        ? 'cs-pet-anim-cheer'
        : activePose === 'sleep'
          ? 'cs-pet-anim-sleep'
          : 'cs-pet-anim-breathe';

  const imageUrl =
    imgStage === 'pose'
      ? `/art/pet/${packId}/${activePose}.webp`
      : `/art/pet/${packId}/idle.webp`;

  const handleImageError = useCallback(() => {
    setImgStage((current) => {
      if (current === 'pose' && activePose !== 'idle') {
        return 'idle';
      }
      return 'fallback';
    });
  }, [activePose]);

  const demoDimensions =
    demoConfig.isDemo && !isDesktop && demoConfig.sizePreset
      ? PET_SIZE_MAP[demoConfig.sizePreset]
      : null;

  const petContent = (
    <div
      className="cs-pet-stage relative h-full w-full flex flex-col items-center justify-end px-2 pb-1.5 pt-1 bg-transparent font-sans text-ink"
      data-dock-visible={contextMenu || hasAlert ? 'true' : 'false'}
      onContextMenu={handleContextMenu}
    >
      {/* Floating Alert or Greeting Speech Bubble */}
      <div className="w-full min-h-[34px] flex items-end justify-center mb-0.5 pointer-events-none">
        {hasAlert && alertHeading ? (
          <div
            className="cs-surface cs-pet-bubble cs-pet-bubble--alert pointer-events-auto max-w-full px-2.5 py-1.5 rounded-dock flex flex-col gap-1"
            onPointerDown={stopInteractiveEvent}
            onClick={stopInteractiveEvent}
            onDoubleClick={stopInteractiveEvent}
          >
            <div className="flex items-start gap-1.5 min-w-0">
              <BellRing className="w-3.5 h-3.5 text-warn shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 text-[11px] leading-[1.3] font-medium text-ink line-clamp-2">
                {activeAlarm?.timeOfDay ? (
                  <span className="font-mono text-warn mr-1">{activeAlarm.timeOfDay}</span>
                ) : null}
                <span>{alertHeading}</span>
              </div>
              <button
                type="button"
                aria-label="关闭提醒"
                title="关闭提醒"
                onClick={() => sendCommand({ action: 'dismiss-alert' })}
                className="w-4 h-4 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-hover transition-colors shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            {snapshot.timerStatus === 'completed' && (
              <div className="flex items-center justify-end gap-1">
                {snapshot.timerPhase === 'focus' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => sendCommand({ action: 'open-main', payload: 'focus-note' })}
                      className="cs-btn cs-btn--outline !h-5 !px-2 !text-[10.5px] !rounded-full"
                    >
                      <NotebookPen className="!w-3 !h-3" />
                      <span>记一句</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => sendCommand({ action: 'start-break' })}
                      className="cs-btn cs-btn--primary !h-5 !px-2 !text-[10.5px] !rounded-full"
                    >
                      <Coffee className="!w-3 !h-3" />
                      <span>去休息</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendCommand({ action: 'next-focus' })}
                    className="cs-btn cs-btn--primary !h-5 !px-2 !text-[10.5px] !rounded-full"
                  >
                    <RotateCcw className="!w-3 !h-3" />
                    <span>下一轮</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : passiveBubble ? (
          <div className="cs-surface cs-pet-bubble max-w-full px-2.5 py-1 rounded-full text-[11px] leading-tight text-ink truncate">
            {passiveBubble}
          </div>
        ) : null}
      </div>

      {/* Chibi Figure + Circular Progress Ring (Draggable, Click, Double-Click) */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`${snapshot.characterName || '伴学角色'} 桌宠，单击互动，双击回到主窗口，拖动可移动位置`}
        title="拖动移动位置 · 单击互动 · 双击展开主窗口 · 右键更多"
        onPointerDown={handleSpritePointerDown}
        onPointerMove={handleSpritePointerMove}
        onPointerUp={clearDragState}
        onPointerCancel={clearDragState}
        onClick={handleSpriteClick}
        onDoubleClick={handleSpriteDoubleClick}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            triggerSingleClickReaction();
          }
        }}
        className="relative flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline-none"
        style={{
          width: 'clamp(96px, 52vh, 152px)',
          height: 'clamp(96px, 52vh, 152px)',
        }}
      >
        {/* SVG Circular Progress Halo */}
        <svg
          viewBox="0 0 108 108"
          className="absolute inset-0 h-full w-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="54"
            cy="54"
            r={ringRadius}
            fill="rgb(var(--cs-surface) / 0.36)"
            stroke="rgb(var(--cs-ink) / 0.14)"
            strokeWidth="3.2"
          />
          <circle
            cx="54"
            cy="54"
            r={ringRadius}
            fill="none"
            stroke={ringStrokeColor}
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringDashOffset}
            transform="rotate(-90 54 54)"
            className="cs-pet-ring-arc"
          />
        </svg>

        {/* Character Q-Version Transparent WebP Sprite (with SVG fallback) */}
        <div
          className={`cs-pet-sprite-wrap ${spriteAnimClass} relative z-10 h-[86%] w-[86%] flex items-center justify-center`}
        >
          {imgStage !== 'fallback' ? (
            <img
              src={imageUrl}
              alt={`${snapshot.characterName} (${activePose})`}
              draggable={false}
              onError={handleImageError}
              className="h-full w-full object-contain pointer-events-none select-none"
            />
          ) : (
            <FallbackChibiSvg packId={packId} pose={activePose} />
          )}
        </div>

        {/* Hover Compact Action Dock */}
        <div
          className="cs-pet-dock cs-surface cs-surface--capsule absolute -bottom-1 left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 px-1 py-0.5"
          onPointerDown={stopInteractiveEvent}
          onClick={stopInteractiveEvent}
          onDoubleClick={stopInteractiveEvent}
        >
          <button
            type="button"
            aria-label={snapshot.timerStatus === 'running' ? '暂停计时' : '开始计时'}
            title={snapshot.timerStatus === 'running' ? '暂停计时' : '开始计时'}
            onClick={() => sendCommand({ action: 'toggle-timer' })}
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
              snapshot.timerStatus === 'running'
                ? 'bg-accent text-accent-on'
                : 'text-ink hover:bg-hover active:bg-press'
            }`}
          >
            {snapshot.timerStatus === 'running' ? (
              <Pause className="w-3 h-3" />
            ) : (
              <Play className="w-3 h-3 translate-x-[0.5px]" />
            )}
          </button>

          {snapshot.timerStatus === 'completed' && (
            <button
              type="button"
              aria-label={snapshot.timerPhase === 'focus' ? '开始休息' : '下一轮专注'}
              title={snapshot.timerPhase === 'focus' ? '开始休息' : '下一轮专注'}
              onClick={() =>
                sendCommand({
                  action: snapshot.timerPhase === 'focus' ? 'start-break' : 'next-focus',
                })
              }
              className="w-6 h-6 rounded-full flex items-center justify-center text-accent-ink hover:bg-hover active:bg-press transition-colors"
            >
              {snapshot.timerPhase === 'focus' ? (
                <Coffee className="w-3 h-3" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
            </button>
          )}

          <button
            type="button"
            aria-label="切换陪伴角色"
            title="切换 小屿 ↔ 绘里"
            onClick={() => sendCommand({ action: 'switch-pack' })}
            className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-hover active:bg-press transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
          </button>

          <button
            type="button"
            aria-label="回到完整窗前空间"
            title="回到完整窗前空间"
            onClick={() => sendCommand({ action: 'open-main' })}
            className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-hover active:bg-press transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Ultra-readable Countdown / Elapsed Time Pill */}
      <div
        data-tauri-drag-region
        onDoubleClick={handleSpriteDoubleClick}
        className="cs-surface cs-surface--capsule mt-1.5 px-2.5 h-6 max-w-full flex items-center justify-center gap-1.5 cursor-grab active:cursor-grabbing"
        title={[
          snapshot.activeTodoTitle ?? `${snapshot.characterName} · 窗前陪伴`,
          snapshot.todayPomodoros > 0 ? `今日已完成 ${snapshot.todayPomodoros} 颗番茄` : null,
          snapshot.nextMilestoneLabel,
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDotClass}`} />
        <span className="font-mono text-[12px] font-semibold leading-none tabular-nums whitespace-nowrap text-ink">
          {timeDisplay}
        </span>
        <span className="text-[10.5px] leading-none text-muted whitespace-nowrap truncate max-w-[52px]">
          {phaseTag}
        </span>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          role="menu"
          className="cs-surface cs-surface--dock fixed z-50 w-44 p-1 flex flex-col gap-0.5 text-[12px]"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onPointerDown={stopInteractiveEvent}
          onClick={stopInteractiveEvent}
          onDoubleClick={stopInteractiveEvent}
        >
          {(snapshot.nextMilestoneLabel || snapshot.todayPomodoros > 0) && (
            <div className="px-2 py-1 text-[10px] leading-snug text-muted border-b border-edge mb-0.5">
              {snapshot.todayPomodoros > 0 && (
                <div className="text-ink font-medium">今日收获番茄 × {snapshot.todayPomodoros}</div>
              )}
              {snapshot.nextMilestoneLabel && (
                <div className="truncate">{snapshot.nextMilestoneLabel}</div>
              )}
            </div>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => sendCommand({ action: 'toggle-timer' })}
            className="w-full h-7 px-2 rounded-ctl flex items-center gap-2 text-left text-ink hover:bg-hover active:bg-press transition-colors"
          >
            {snapshot.timerStatus === 'running' ? (
              <Pause className="w-3.5 h-3.5 text-muted" />
            ) : (
              <Play className="w-3.5 h-3.5 text-muted" />
            )}
            <span>{snapshot.timerStatus === 'running' ? '暂停计时' : '开始专注'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => sendCommand({ action: 'switch-pack' })}
            className="w-full h-7 px-2 rounded-ctl flex items-center gap-2 text-left text-ink hover:bg-hover active:bg-press transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-muted" />
            <span>切换 小屿 / 绘里</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => sendCommand({ action: 'open-main' })}
            className="w-full h-7 px-2 rounded-ctl flex items-center gap-2 text-left text-ink hover:bg-hover active:bg-press transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5 text-muted" />
            <span>展开主窗口</span>
          </button>

          <div className="my-0.5 border-t border-edge" />

          <button
            type="button"
            role="menuitem"
            onClick={() => sendCommand({ action: 'quit' })}
            className="w-full h-7 px-2 rounded-ctl flex items-center gap-2 text-left text-danger hover:bg-hover active:bg-press transition-colors"
          >
            <Power className="w-3.5 h-3.5" />
            <span>退出应用</span>
          </button>
        </div>
      )}
    </div>
  );

  if (demoDimensions) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-bg/60">
        <div
          className="relative border border-dashed border-edge-strong rounded-card overflow-hidden"
          style={{ width: `${demoDimensions.width}px`, height: `${demoDimensions.height}px` }}
        >
          {petContent}
        </div>
      </div>
    );
  }

  return petContent;
}
