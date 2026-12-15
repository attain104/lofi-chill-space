import { memo, useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { useCornerTimerReadout } from '../hooks/useCornerTimerReadout';
import type { CornerPosition } from '../types';
import { isAppHidden, subscribeVisibility } from '../utils/visibility';
import { DeskObjectPlate } from './ui';

interface CornerClockProps {
  position: CornerPosition;
  visible: boolean;
  palette: ThemePalette;
  focusTaskTitle?: string | null;
  todayPomodoros?: number;
  onQuickToggleTimer?: () => void;
  onOpenTimerPanel?: () => void;
  onOpenFocusTask?: () => void;
}

interface ClockSnapshot {
  hhmm: string;
  period: string;
  hourDeg: number;
  minDeg: number;
  secDeg: number;
}

function readClockSnapshot(date: Date): ClockSnapshot {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  const hours = String(h).padStart(2, '0');
  const minutes = String(m).padStart(2, '0');
  const period =
    h < 5
      ? '深夜'
      : h < 9
        ? '晨光'
        : h < 12
          ? '上午'
          : h < 14
            ? '正午'
            : h < 18
              ? '午后'
              : h < 21
                ? '暮色'
                : '夜阑';
  return {
    hhmm: `${hours}:${minutes}`,
    period,
    hourDeg: ((h % 12) + m / 60) * 30,
    minDeg: (m + s / 60) * 6,
    secDeg: s * 6,
  };
}

const DIAL_TICKS = Array.from({ length: 12 }, (_, i) => i * 30);

function WatchDialOrb({
  clock,
  showProgressArc,
  progressRatio,
  timerRunning,
  canQuickToggle,
}: {
  clock: ClockSnapshot;
  showProgressArc: boolean;
  progressRatio: number;
  timerRunning: boolean;
  canQuickToggle: boolean;
}) {
  const r = 18.2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, progressRatio)));

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
        {/* Soft recessed dial face */}
        <circle
          cx="20"
          cy="20"
          r="18.2"
          fill="rgb(var(--cs-bg) / 0.55)"
          stroke="rgb(var(--cs-ink) / 0.14)"
          strokeWidth="0.85"
        />

        {/* Timer outer accent arc */}
        {showProgressArc && progressRatio > 0 && (
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke="rgb(var(--cs-accent))"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 20 20)"
            className="transition-all duration-500"
          />
        )}

        {/* 12 dial ticks (ink / 0.25) */}
        {DIAL_TICKS.map((deg) => (
          <line
            key={deg}
            x1="20"
            y1="3.8"
            x2="20"
            y2={deg % 90 === 0 ? '6.2' : '5.2'}
            stroke="rgb(var(--cs-ink) / 0.25)"
            strokeWidth={deg % 90 === 0 ? '1.1' : '0.8'}
            strokeLinecap="round"
            transform={`rotate(${deg} 20 20)`}
          />
        ))}

        {/* Hour hand (ink) */}
        <line
          x1="20"
          y1="20"
          x2="20"
          y2="11.5"
          stroke="rgb(var(--cs-ink))"
          strokeWidth="1.65"
          strokeLinecap="round"
          transform={`rotate(${clock.hourDeg} 20 20)`}
        />

        {/* Minute hand (ink) */}
        <line
          x1="20"
          y1="20"
          x2="20"
          y2="7.8"
          stroke="rgb(var(--cs-ink))"
          strokeWidth="1.15"
          strokeLinecap="round"
          transform={`rotate(${clock.minDeg} 20 20)`}
        />

        {/* Second hand (0.75px accent) */}
        <line
          x1="20"
          y1="22.8"
          x2="20"
          y2="6.8"
          stroke="rgb(var(--cs-accent))"
          strokeWidth="0.75"
          strokeLinecap="round"
          transform={`rotate(${clock.secDeg} 20 20)`}
        />

        {/* Center jewel pin */}
        <circle cx="20" cy="20" r="1.4" fill="rgb(var(--cs-ink))" />
        <circle cx="20" cy="20" r="0.6" fill="rgb(var(--cs-accent))" />
      </svg>

      {/* Subtle hover Play/Pause affordance for quick timer toggle */}
      {canQuickToggle && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full opacity-0 group-hover/orb:opacity-100 transition-opacity bg-surface/85 text-ink"
        >
          {timerRunning ? (
            <Pause className="w-3.5 h-3.5" strokeWidth={1.75} />
          ) : (
            <Play className="w-3.5 h-3.5 ml-0.5" strokeWidth={1.75} />
          )}
        </span>
      )}
    </div>
  );
}

export const CornerClock = memo(function CornerClock({
  position,
  visible,
  palette,
  focusTaskTitle,
  todayPomodoros = 0,
  onQuickToggleTimer,
  onOpenTimerPanel,
  onOpenFocusTask,
}: CornerClockProps) {
  void palette;
  void todayPomodoros;
  void onOpenFocusTask;
  const {
    timerMode,
    timerStatus,
    timerPhase,
    standbyLabel,
    activeTimerLabel,
    timerProgressRatio,
  } = useCornerTimerReadout();

  const [clock, setClock] = useState<ClockSnapshot>(() => readClockSnapshot(new Date()));

  const showActiveTimerBadge =
    timerMode !== 'passive' && (activeTimerLabel !== null || timerStatus === 'idle');

  useEffect(() => {
    if (!visible && !showActiveTimerBadge) return;
    let timerId: number | null = null;

    const update = () => setClock(readClockSnapshot(new Date()));
    const startTicker = () => {
      if (timerId !== null) return;
      update();
      timerId = window.setInterval(update, 1000);
    };
    const stopTicker = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };

    if (!isAppHidden()) {
      startTicker();
    }

    const unsubVis = subscribeVisibility((vis) => {
      if (vis.hidden) {
        stopTicker();
      } else {
        startTicker();
      }
    });

    return () => {
      stopTicker();
      unsubVis();
    };
  }, [visible, showActiveTimerBadge]);

  if (!visible && !showActiveTimerBadge) return null;

  const side: 'left' | 'right' = position.includes('left') ? 'left' : 'right';
  const clampedRatio = Math.min(1, Math.max(0, timerProgressRatio));
  const displayTimer = activeTimerLabel ?? standbyLabel;

  const fallbackTitle =
    timerMode === 'pomodoro'
      ? timerStatus === 'running'
        ? timerPhase === 'focus'
          ? '并肩专注'
          : '小憩放松'
        : timerStatus === 'paused'
          ? '番茄已暂停'
          : '番茄钟待命'
      : timerMode === 'stopwatch'
        ? timerStatus === 'running'
          ? '正向计时'
          : timerStatus === 'paused'
            ? '计时已暂停'
            : '正计时待命'
        : `${clock.period} · 窗前`;

  const titleText = showActiveTimerBadge && focusTaskTitle ? focusTaskTitle : fallbackTitle;

  const metaText = showActiveTimerBadge
    ? timerStatus === 'paused'
      ? `已暂停 ${displayTimer}`
      : timerMode === 'pomodoro'
        ? `剩余 ${displayTimer}`
        : `已伴 ${displayTimer}`
    : `${clock.hhmm} · ${clock.period}`;

  return (
    <DeskObjectPlate
      side={side}
      ariaLabel="角落时钟与番茄钟"
      orb={
        <WatchDialOrb
          clock={clock}
          showProgressArc={showActiveTimerBadge}
          progressRatio={clampedRatio}
          timerRunning={timerStatus === 'running'}
          canQuickToggle={showActiveTimerBadge}
        />
      }
      onOrbClick={showActiveTimerBadge ? onQuickToggleTimer : onOpenTimerPanel}
      orbLabel={
        showActiveTimerBadge
          ? timerStatus === 'running'
            ? '暂停专注'
            : timerStatus === 'paused'
              ? '继续专注'
              : '开始专注计时'
          : '打开计时设置'
      }
      title={titleText}
      meta={metaText}
      onBodyClick={onOpenTimerPanel}
      bodyLabel="打开番茄钟与专注节律设置"
      progress={showActiveTimerBadge ? clampedRatio : undefined}
    />
  );
});
