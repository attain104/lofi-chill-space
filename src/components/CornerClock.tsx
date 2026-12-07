import { useEffect, useState } from 'react';
import { Clock, Crosshair, Pause, Play, SlidersHorizontal } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import type { CornerPosition, TimerMode } from '../types';

interface CornerClockProps {
  position: CornerPosition;
  visible: boolean;
  isIdle: boolean;
  palette: ThemePalette;
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerPhase: 'focus' | 'break';
  timerProgressRatio: number;
  standbyLabel: string;
  activeTimerLabel: string | null;
  focusTaskTitle?: string | null;
  onQuickToggleTimer?: () => void;
  onOpenTimerPanel?: () => void;
  onOpenFocusTask?: () => void;
}

function formatClockTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

const POSITION_CLASSES: Record<CornerPosition, string> = {
  'top-left': 'top-16 left-6',
  'top-right': 'top-16 right-6',
  'bottom-left': 'bottom-6 left-6',
  'bottom-right': 'bottom-6 right-6',
};

export function CornerClock({
  position,
  visible,
  isIdle,
  palette,
  timerMode,
  timerStatus,
  timerPhase,
  timerProgressRatio,
  standbyLabel,
  activeTimerLabel,
  focusTaskTitle,
  onQuickToggleTimer,
  onOpenTimerPanel,
  onOpenFocusTask,
}: CornerClockProps) {
  const [timeText, setTimeText] = useState(() => formatClockTime(new Date()));

  useEffect(() => {
    if (!visible && !activeTimerLabel) return;

    const update = () => setTimeText(formatClockTime(new Date()));
    update();

    const intervalId = window.setInterval(update, 10_000);
    return () => window.clearInterval(intervalId);
  }, [visible, activeTimerLabel]);

  const showActiveTimerBadge =
    timerMode !== 'passive' && (activeTimerLabel !== null || timerStatus === 'idle');

  if (!visible && !showActiveTimerBadge) return null;

  const ringRadius = 13;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedTimerRatio = Math.min(1, Math.max(0, timerProgressRatio));
  const strokeDashoffset = ringCircumference * (1 - clampedTimerRatio);

  const displayTimer = activeTimerLabel ?? standbyLabel;
  const statusText =
    timerStatus === 'paused'
      ? '已暂停'
      : timerMode === 'pomodoro'
        ? timerStatus === 'running'
          ? timerPhase === 'focus'
            ? '并肩专注中'
            : '小憩放松中'
          : '番茄钟待命'
        : timerStatus === 'running'
          ? '正计时陪伴中'
          : '正计时待命';

  return (
    <aside
      aria-label="角落时钟与番茄钟"
      className={`fixed z-20 select-none flex flex-col gap-2.5 transition-opacity duration-700 ${
        position.includes('right') ? 'items-end' : 'items-start'
      } ${POSITION_CLASSES[position]}`}
    >
      {showActiveTimerBadge && focusTaskTitle && (
        <button
          type="button"
          onClick={onOpenFocusTask}
          className={`inline-flex max-w-[15rem] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] backdrop-blur-md shadow-sm transition-opacity duration-700 ${
            isIdle ? 'opacity-55 hover:opacity-95' : 'opacity-90 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}d8`,
            borderColor: palette.border,
            color: palette.ink,
          }}
          title={`当前专注任务：${focusTaskTitle}`}
        >
          <Crosshair className="w-3 h-3 shrink-0" style={{ color: palette.accent }} />
          <span className="truncate">{focusTaskTitle}</span>
        </button>
      )}

      {showActiveTimerBadge && (
        <div
          className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 backdrop-blur-xl shadow-md transition-all duration-500 ${
            isIdle
              ? timerStatus === 'running'
                ? 'opacity-80 hover:opacity-100'
                : 'opacity-55 hover:opacity-100'
              : 'opacity-95 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}eb`,
            borderColor: timerStatus === 'running' ? palette.accent : palette.border,
            color: palette.ink,
          }}
        >
          <button
            type="button"
            onClick={onQuickToggleTimer}
            className="relative flex items-center justify-center w-9 h-9 rounded-full shrink-0 hover:scale-105 transition-transform"
            title={
              timerStatus === 'running'
                ? '暂停专注'
                : timerStatus === 'paused'
                  ? '继续专注'
                  : '开始专注计时'
            }
          >
            <svg className="w-9 h-9 -rotate-90" viewBox="0 0 36 36">
              <circle
                cx="18"
                cy="18"
                r={ringRadius}
                fill="none"
                stroke={palette.border}
                strokeWidth="3"
              />
              <circle
                cx="18"
                cy="18"
                r={ringRadius}
                fill="none"
                stroke={palette.accent}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center">
              {timerStatus === 'running' ? (
                <Pause className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              ) : (
                <Play className="w-3.5 h-3.5 ml-0.5" style={{ color: palette.accent }} />
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={onQuickToggleTimer}
            className="flex flex-col text-left leading-tight"
            title="点击快速开始 / 暂停"
          >
            <span className="font-mono text-base font-semibold tabular-nums tracking-tight">
              {displayTimer}
            </span>
            <span className="text-[11px] mt-0.5" style={{ color: palette.muted }}>
              {statusText}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenTimerPanel}
            className="p-1.5 rounded-lg opacity-55 hover:opacity-100 hover:bg-black/5 transition-all"
            title="调整番茄钟 / 计时模式"
            aria-label="打开计时设置"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      )}

      {visible && (
        <div
          className={`group inline-flex items-center gap-2 rounded-full border px-3 py-1 backdrop-blur-md font-mono text-xs tracking-wider tabular-nums shadow-sm transition-opacity duration-700 ${
            isIdle ? 'opacity-55 hover:opacity-95' : 'opacity-85 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}d8`,
            borderColor: palette.border,
            color: palette.ink,
          }}
        >
          <Clock className="w-3.5 h-3.5" style={{ color: palette.muted }} />
          <span className="font-medium">{timeText}</span>
        </div>
      )}
    </aside>
  );
}
