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

function formatClockInfo(date: Date): { hhmm: string; period: string } {
  const h = date.getHours();
  const hours = String(h).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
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
  return { hhmm: `${hours}:${minutes}`, period };
}

const POSITION_CLASSES: Record<CornerPosition, string> = {
  'top-left': 'top-16 left-6',
  'top-right': 'top-16 right-6',
  'bottom-left': 'bottom-6 left-6',
  'bottom-right': 'bottom-6 right-6',
};

const DIAL_TICKS = Array.from({ length: 12 }, (_, i) => i * 30);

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
  const [clockInfo, setClockInfo] = useState(() => formatClockInfo(new Date()));

  useEffect(() => {
    if (!visible && !activeTimerLabel) return;

    const update = () => setClockInfo(formatClockInfo(new Date()));
    update();

    const intervalId = window.setInterval(update, 10_000);
    return () => window.clearInterval(intervalId);
  }, [visible, activeTimerLabel]);

  const showActiveTimerBadge =
    timerMode !== 'passive' && (activeTimerLabel !== null || timerStatus === 'idle');

  if (!visible && !showActiveTimerBadge) return null;

  const ringRadius = 15;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedTimerRatio = Math.min(1, Math.max(0, timerProgressRatio));
  const strokeDashoffset = ringCircumference * (1 - clampedTimerRatio);

  const displayTimer = activeTimerLabel ?? standbyLabel;
  const [timerLeft, timerRight] = displayTimer.includes(':')
    ? (displayTimer.split(':') as [string, string])
    : [displayTimer, ''];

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
      className={`fixed z-20 select-none flex flex-col gap-2 transition-opacity duration-700 ${
        position.includes('right') ? 'items-end' : 'items-start'
      } ${POSITION_CLASSES[position]}`}
    >
      {/* Pinned Washi Bookmark Ribbon for Bound Focus Task */}
      {showActiveTimerBadge && focusTaskTitle && (
        <button
          type="button"
          onClick={onOpenFocusTask}
          className={`cs-washi-card cs-tactile-press inline-flex max-w-[15.5rem] items-center gap-2 rounded-xl border border-l-[3px] px-3 py-1.5 text-xs backdrop-blur-xl transition-opacity duration-700 ${
            isIdle ? 'opacity-55 hover:opacity-95' : 'opacity-95 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}e4`,
            borderColor: palette.border,
            borderLeftColor: palette.accent,
            color: palette.ink,
          }}
          title={`当前专注任务：${focusTaskTitle}`}
        >
          <Crosshair className="w-3 h-3 shrink-0" style={{ color: palette.accent }} />
          <span className="font-serif tracking-wide truncate">{focusTaskTitle}</span>
        </button>
      )}

      {showActiveTimerBadge ? (
        <div
          className={`cs-washi-card flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 backdrop-blur-xl transition-opacity duration-500 ${
            isIdle
              ? timerStatus === 'running'
                ? 'opacity-80 hover:opacity-100'
                : 'opacity-55 hover:opacity-100'
              : 'opacity-95 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}ec`,
            borderColor: timerStatus === 'running' ? `${palette.accent}aa` : palette.border,
            color: palette.ink,
          }}
        >
          {/* Brass Pocket-Watch Progress Dial */}
          <button
            type="button"
            onClick={onQuickToggleTimer}
            className="cs-tactile-press relative flex items-center justify-center w-10 h-10 rounded-full shrink-0 hover:scale-105"
            title={
              timerStatus === 'running'
                ? '暂停专注'
                : timerStatus === 'paused'
                  ? '继续专注'
                  : '开始专注计时'
            }
          >
            <svg className="w-10 h-10 -rotate-90" viewBox="0 0 40 40">
              {/* 12 delicate watchmaker bezel ticks */}
              {DIAL_TICKS.map((deg) => (
                <line
                  key={deg}
                  x1="20"
                  y1="1.8"
                  x2="20"
                  y2="3.6"
                  stroke={palette.muted}
                  strokeOpacity="0.45"
                  strokeWidth="1"
                  transform={`rotate(${deg} 20 20)`}
                />
              ))}
              <circle
                cx="20"
                cy="20"
                r={ringRadius}
                fill="none"
                stroke={palette.border}
                strokeWidth="2.4"
              />
              <circle
                cx="20"
                cy="20"
                r={ringRadius}
                fill="none"
                stroke={palette.accent}
                strokeWidth="2.6"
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

          {/* Editorial Chronometer Numerals + Poetic Time-of-Day */}
          <button
            type="button"
            onClick={onQuickToggleTimer}
            className="flex flex-col text-left leading-none"
            title="点击快速开始 / 暂停"
          >
            <span className="font-serif text-[21px] font-medium tabular-nums tracking-tight">
              {timerLeft}
              {timerRight && (
                <>
                  <span className={timerStatus === 'running' ? 'cs-colon-pulse' : ''}>:</span>
                  {timerRight}
                </>
              )}
            </span>
            <span className="text-[11px] font-serif tracking-wide mt-1" style={{ color: palette.muted }}>
              {statusText}
              {visible && (
                <span className="font-mono text-[10px] ml-1.5 opacity-80">
                  · {clockInfo.hhmm} {clockInfo.period}
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenTimerPanel}
            className="cs-tactile-press p-1.5 rounded-lg opacity-55 hover:opacity-100 hover:bg-black/5"
            title="调整番茄钟 / 计时模式"
            aria-label="打开计时设置"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      ) : (
        visible && (
          <div
            className={`cs-washi-card inline-flex items-center gap-2 rounded-2xl border px-3.5 py-1.5 backdrop-blur-xl text-xs shadow-sm transition-opacity duration-700 ${
              isIdle ? 'opacity-55 hover:opacity-95' : 'opacity-90 hover:opacity-100'
            }`}
            style={{
              backgroundColor: `${palette.surface}e0`,
              borderColor: palette.border,
              color: palette.ink,
            }}
          >
            <Clock className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            <span className="font-serif text-sm tabular-nums tracking-wider">{clockInfo.hhmm}</span>
            <span className="font-serif text-[11px]" style={{ color: palette.muted }}>
              {clockInfo.period}
            </span>
          </div>
        )
      )}
    </aside>
  );
}
