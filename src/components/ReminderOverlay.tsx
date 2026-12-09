import { AlertCircle, Coffee, Play, Square, X } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { useTimerStore, type AwayCheckAction } from '../store';
import { WatercolorTomatoIcon } from './TomatoIcons';

interface ReminderOverlayProps {
  palette: ThemePalette;
  onResolveAwayCheck?: (action: AwayCheckAction) => void;
}

function formatAwaySpan(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${Math.max(1, mins)} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
}

export function ReminderOverlay({ palette, onResolveAwayCheck }: ReminderOverlayProps) {
  const reminder = useTimerStore((s) => s.activeReminder);
  const awayCheck = useTimerStore((s) => s.awayCheck);
  const mode = useTimerStore((s) => s.settings.mode);
  const startBreak = useTimerStore((s) => s.startBreak);
  const startNextFocus = useTimerStore((s) => s.startNextFocus);
  const dismissReminder = useTimerStore((s) => s.dismissReminder);
  const resolveAwayCheckStore = useTimerStore((s) => s.resolveAwayCheck);

  const handleResolveAway = (action: AwayCheckAction) => {
    if (onResolveAwayCheck) {
      onResolveAwayCheck(action);
    } else {
      resolveAwayCheckStore(action);
    }
  };

  // Priority 1: Stopwatch sleep / idle-away verification guard
  if (awayCheck) {
    const title =
      awayCheck.reason === 'sleep-jump'
        ? '欢迎回来，刚刚离开了一阵吗？'
        : awayCheck.reason === 'idle-away'
          ? '还在窗前专注吗？'
          : '已连续正计时超过 4 小时';

    const desc =
      awayCheck.reason === 'sleep-jump'
        ? `检测到电脑休眠或切离约 ${formatAwaySpan(awayCheck.pendingDeltaSec)}，已为你自动暂停正计时以防误记时长。`
        : awayCheck.reason === 'idle-away'
          ? `正计时已无操作运行约 ${formatAwaySpan(awayCheck.suggestedTrimSec)}，已为你自动暂停确认，避免后台挂机拉高记录。`
          : `本轮正计时已累计 ${formatAwaySpan(awayCheck.countedElapsedSec)}，先歇一口气吧，或确认是否需要继续计时。`;

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-sm"
      >
        <div
          className="cs-panel-enter cs-washi-card w-full max-w-md rounded-2xl border p-5 sm:p-6 shadow-2xl"
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.accent,
            color: palette.ink,
          }}
        >
          <div className="flex items-center gap-2 text-xs mb-2" style={{ color: palette.accent }}>
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="tracking-widest uppercase">正计时挂机保护</span>
          </div>
          <h3 className="font-serif text-lg font-medium mb-2">{title}</h3>
          <p className="text-xs sm:text-sm leading-relaxed mb-5" style={{ color: palette.muted }}>
            {desc}
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleResolveAway('trim-and-stop')}
              className="cs-brass-btn w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium text-white"
              style={{ backgroundColor: palette.accent }}
            >
              <Square className="w-3.5 h-3.5" />
              {awayCheck.reason === 'sleep-jump'
                ? '忘记关了 · 不计入休眠段并停止'
                : awayCheck.suggestedTrimSec > 0
                  ? '忘记关了 · 剔除挂机段并停止'
                  : '先到这里 · 结束本次正计时'}
            </button>

            {(awayCheck.pendingDeltaSec > 0 || awayCheck.suggestedTrimSec > 0) && (
              <button
                type="button"
                onClick={() => handleResolveAway('discard-and-resume')}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-xs transition-colors hover:bg-black/5"
                style={{ borderColor: palette.border }}
              >
                <Play className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                剔除离开这段，继续正计时
              </button>
            )}

            <button
              type="button"
              onClick={() => handleResolveAway('keep-and-resume')}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-xs transition-colors hover:bg-black/5"
              style={{ borderColor: palette.border, color: palette.muted }}
            >
              我一直在离线专注 · 保留全部时长并继续
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!reminder) return null;

  const isPomodoroHarvest = mode === 'pomodoro' && reminder.phase === 'focus';

  if (reminder.style === 'gentle') {
    return (
      <>
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 pointer-events-none animate-pulse"
          style={{
            boxShadow: `inset 0 0 64px 8px ${palette.accent}44`,
          }}
        />

        <aside
          role="status"
          aria-live="polite"
          className="cs-panel-enter fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-full border px-4 py-2 text-xs shadow-lg backdrop-blur-md max-w-[92vw]"
          style={{
            backgroundColor: `${palette.surface}f2`,
            borderColor: palette.accent,
            color: palette.ink,
          }}
        >
          {isPomodoroHarvest ? (
            <WatercolorTomatoIcon state="ripe" size={20} className="shrink-0" />
          ) : (
            <span
              className="w-2 h-2 rounded-full shrink-0 animate-pulse"
              style={{ backgroundColor: palette.accent }}
            />
          )}
          <div className="truncate">
            <span className="font-serif font-medium">{reminder.title}</span>
            <span className="hidden sm:inline ml-2" style={{ color: palette.muted }}>
              {reminder.subtitle}
            </span>
          </div>

          {isPomodoroHarvest && (
            <button
              type="button"
              onClick={startBreak}
              className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-white"
              style={{ backgroundColor: palette.accent }}
            >
              <Coffee className="w-3 h-3" />
              小憩
            </button>
          )}

          {mode === 'pomodoro' && reminder.phase === 'break' && (
            <button
              type="button"
              onClick={startNextFocus}
              className="shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] text-white"
              style={{ backgroundColor: palette.accent }}
            >
              <Play className="w-3 h-3" />
              下一轮
            </button>
          )}

          <button
            type="button"
            onClick={dismissReminder}
            className="p-1 opacity-60 hover:opacity-100 transition-opacity shrink-0"
            aria-label="收起提醒"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </aside>
      </>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={reminder.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/35 backdrop-blur-sm"
    >
      <div
        className="cs-panel-enter cs-washi-card w-full max-w-sm rounded-2xl border p-6 shadow-2xl"
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          {isPomodoroHarvest && <WatercolorTomatoIcon state="ripe" size={24} />}
          <span className="text-xs uppercase tracking-widest" style={{ color: palette.accent }}>
            {isPomodoroHarvest ? '番茄收获' : '时光节点'}
          </span>
        </div>
        <h3 className="font-serif text-xl font-medium mb-2">{reminder.title}</h3>
        <p className="text-sm leading-relaxed mb-6" style={{ color: palette.muted }}>
          {reminder.subtitle}
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={dismissReminder}
            className="rounded-xl border px-3.5 py-2 text-xs transition-colors"
            style={{ borderColor: palette.border }}
          >
            留在窗前
          </button>

          {isPomodoroHarvest && (
            <button
              type="button"
              onClick={startBreak}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: palette.accent }}
            >
              <Coffee className="w-3.5 h-3.5" />
              开始小憩
            </button>
          )}

          {mode === 'pomodoro' && reminder.phase === 'break' && (
            <button
              type="button"
              onClick={startNextFocus}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium text-white"
              style={{ backgroundColor: palette.accent }}
            >
              <Play className="w-3.5 h-3.5" />
              开始下一轮
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
