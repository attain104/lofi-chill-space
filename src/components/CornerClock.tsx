import { memo, useEffect, useState } from 'react';
import { Clock, Crosshair, Pause, Play, SlidersHorizontal } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { useCornerTimerReadout } from '../hooks/useCornerTimerReadout';
import type { CornerPosition } from '../types';
import { TomatoHarvestRow, WatercolorTomatoIcon } from './TomatoIcons';

interface CornerClockProps {
  position: CornerPosition;
  visible: boolean;
  isIdle: boolean;
  compact?: boolean;
  palette: ThemePalette;
  focusTaskTitle?: string | null;
  todayPomodoros?: number;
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

export const CornerClock = memo(function CornerClock({
  position,
  visible,
  isIdle,
  compact = false,
  palette,
  focusTaskTitle,
  todayPomodoros = 0,
  onQuickToggleTimer,
  onOpenTimerPanel,
  onOpenFocusTask,
}: CornerClockProps) {
  const {
    timerMode,
    timerStatus,
    timerPhase,
    standbyLabel,
    activeTimerLabel,
    timerProgressRatio,
  } = useCornerTimerReadout();

  const [clockInfo, setClockInfo] = useState(() => formatClockInfo(new Date()));
  const hasActiveTimer = activeTimerLabel !== null;

  useEffect(() => {
    if (!visible && !hasActiveTimer) return;

    const update = () => {
      const next = formatClockInfo(new Date());
      setClockInfo((prev) =>
        prev.hhmm === next.hhmm && prev.period === next.period ? prev : next,
      );
    };
    update();

    const intervalId = window.setInterval(update, 10_000);
    return () => window.clearInterval(intervalId);
  }, [visible, hasActiveTimer]);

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

  const tomatoProgressState =
    timerMode === 'pomodoro' && timerPhase === 'focus' && timerStatus !== 'idle'
      ? 'growing'
      : 'ripe';

  // Compact mini-window card (pairs cleanly beside compact MiniMusicPlayer with zero overlap)
  if (compact) {
    return (
      <aside
        aria-label="番茄钟快捷挂件"
        className={`pointer-events-auto shrink-0 select-none transition-opacity duration-500 ${
          isIdle
            ? timerStatus === 'running'
              ? 'opacity-85 hover:opacity-100'
              : 'opacity-65 hover:opacity-100'
            : 'opacity-95 hover:opacity-100'
        }`}
      >
        {showActiveTimerBadge ? (
          <div
            className="cs-washi-card flex items-center gap-2 rounded-xl border px-2.5 py-1.5 backdrop-blur-xl"
            style={{
              backgroundColor: `${palette.surface}ee`,
              borderColor: timerStatus === 'running' ? `${palette.accent}aa` : palette.border,
              color: palette.ink,
            }}
          >
            <button
              type="button"
              onClick={onQuickToggleTimer}
              className="cs-tactile-press relative flex items-center justify-center w-7 h-7 rounded-full shrink-0"
              title={
                timerStatus === 'running'
                  ? '暂停专注'
                  : timerStatus === 'paused'
                    ? '继续专注'
                    : '开始专注计时'
              }
            >
              <svg className="w-7 h-7 -rotate-90" viewBox="0 0 40 40">
                <circle
                  cx="20"
                  cy="20"
                  r={ringRadius}
                  fill="none"
                  stroke={palette.border}
                  strokeWidth="3"
                />
                <circle
                  cx="20"
                  cy="20"
                  r={ringRadius}
                  fill="none"
                  stroke={timerMode === 'pomodoro' ? '#C85B45' : palette.accent}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-500"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center">
                {timerStatus === 'running' ? (
                  <Pause className="w-3 h-3" style={{ color: palette.accent }} />
                ) : (
                  <Play className="w-3 h-3 ml-0.5" style={{ color: palette.accent }} />
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onQuickToggleTimer}
              className="inline-flex items-center gap-1 leading-none whitespace-nowrap"
              title="点击开始 / 暂停"
            >
              {timerMode === 'pomodoro' && (
                <WatercolorTomatoIcon
                  state={tomatoProgressState}
                  progress={clampedTimerRatio}
                  size={15}
                />
              )}
              <span className="font-serif text-[16px] font-medium tabular-nums tracking-tight">
                {timerLeft}
                {timerRight && (
                  <>
                    <span className={timerStatus === 'running' ? 'cs-colon-pulse' : ''}>:</span>
                    {timerRight}
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTimerPanel}
              className="cs-tactile-press p-1 rounded-md opacity-60 hover:opacity-100 hover:bg-black/5"
              title="调整番茄钟"
              aria-label="打开计时设置"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenTimerPanel}
            className="cs-washi-card inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 backdrop-blur-xl text-xs whitespace-nowrap"
            style={{
              backgroundColor: `${palette.surface}e4`,
              borderColor: palette.border,
              color: palette.ink,
            }}
            title="打开番茄钟设置"
          >
            <WatercolorTomatoIcon state="ripe" size={14} />
            <span className="font-serif text-sm tabular-nums">{clockInfo.hhmm}</span>
          </button>
        )}
      </aside>
    );
  }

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
                stroke={timerMode === 'pomodoro' ? '#C85B45' : palette.accent}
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

          {/* Editorial Chronometer Numerals + Watercolor Tomato Element */}
          <button
            type="button"
            onClick={onQuickToggleTimer}
            className="flex flex-col text-left leading-none"
            title="点击快速开始 / 暂停"
          >
            <div className="flex items-center gap-1.5">
              {timerMode === 'pomodoro' && (
                <WatercolorTomatoIcon
                  state={tomatoProgressState}
                  progress={clampedTimerRatio}
                  size={18}
                  className="shrink-0"
                />
              )}
              <span className="font-serif text-[21px] font-medium tabular-nums tracking-tight">
                {timerLeft}
                {timerRight && (
                  <>
                    <span className={timerStatus === 'running' ? 'cs-colon-pulse' : ''}>:</span>
                    {timerRight}
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[11px] font-serif tracking-wide" style={{ color: palette.muted }}>
                {statusText}
                {visible && (
                  <span className="font-mono text-[10px] ml-1.5 opacity-80">
                    · {clockInfo.hhmm} {clockInfo.period}
                  </span>
                )}
              </span>
              {timerMode === 'pomodoro' && todayPomodoros > 0 && (
                <TomatoHarvestRow
                  count={todayPomodoros}
                  maxVisible={4}
                  size={12}
                  mutedColor={palette.muted}
                />
              )}
            </div>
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
            <button
              type="button"
              onClick={onOpenTimerPanel}
              className="p-1 rounded-md opacity-60 hover:opacity-100 hover:bg-black/5"
              title="切换回番茄钟 / 正计时"
              aria-label="打开计时设置"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      )}
    </aside>
  );
});
