import { AlertCircle, Coffee, Play, Square, X } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { useTimerStore, type AwayCheckAction } from '../store';
import { WatercolorTomatoIcon } from './TomatoIcons';
import { Button, IconButton, Surface, ToastHost } from './ui';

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
  void palette;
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
        <Surface
          level="dialog"
          className="cs-panel-enter w-full max-w-md p-5 sm:p-6 border-accent/45"
        >
          <div className="flex items-center gap-2 text-xs mb-2 text-accent-ink">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span className="tracking-widest uppercase">正计时挂机保护</span>
          </div>
          <h3 className="font-serif text-lg font-medium mb-2 text-ink">{title}</h3>
          <p className="text-xs sm:text-sm leading-relaxed mb-5 text-muted">{desc}</p>

          <div className="flex flex-col gap-2">
            <Button
              variant="primary"
              size="md"
              block
              leading={Square}
              onClick={() => handleResolveAway('trim-and-stop')}
            >
              {awayCheck.reason === 'sleep-jump'
                ? '忘记关了 · 不计入休眠段并停止'
                : awayCheck.suggestedTrimSec > 0
                  ? '忘记关了 · 剔除挂机段并停止'
                  : '先到这里 · 结束本次正计时'}
            </Button>

            {(awayCheck.pendingDeltaSec > 0 || awayCheck.suggestedTrimSec > 0) && (
              <Button
                variant="outline"
                size="md"
                block
                leading={Play}
                onClick={() => handleResolveAway('discard-and-resume')}
              >
                剔除离开这段，继续正计时
              </Button>
            )}

            <Button
              variant="ghost"
              size="md"
              block
              onClick={() => handleResolveAway('keep-and-resume')}
              className="text-muted"
            >
              我一直在离线专注 · 保留全部时长并继续
            </Button>
          </div>
        </Surface>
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
            boxShadow: 'inset 0 0 64px 8px rgb(var(--cs-accent) / 0.27)',
          }}
        />

        <ToastHost lane="reminder">
          <Surface
            as="aside"
            level="capsule"
            role="status"
            aria-live="polite"
            className="cs-toast-enter pointer-events-auto flex items-center gap-2.5 h-11 [[data-compact='true']_&]:h-9 px-3.5 text-xs border-accent/45"
          >
            {isPomodoroHarvest ? (
              <WatercolorTomatoIcon state="ripe" size={20} className="shrink-0" />
            ) : (
              <span className="w-2 h-2 rounded-full shrink-0 animate-pulse bg-accent" />
            )}
            <div className="truncate max-w-[210px] sm:max-w-[320px]">
              <span className="font-serif font-medium text-ink">{reminder.title}</span>
              <span className="hidden sm:inline ml-2 text-muted">{reminder.subtitle}</span>
            </div>

            {isPomodoroHarvest && (
              <Button
                variant="primary"
                size="xs"
                leading={Coffee}
                onClick={startBreak}
                className="shrink-0 rounded-full"
              >
                小憩
              </Button>
            )}

            {mode === 'pomodoro' && reminder.phase === 'break' && (
              <Button
                variant="primary"
                size="xs"
                leading={Play}
                onClick={startNextFocus}
                className="shrink-0 rounded-full"
              >
                下一轮
              </Button>
            )}

            <IconButton
              icon={X}
              label="收起提醒"
              size="sm"
              onClick={dismissReminder}
              className="shrink-0"
            />
          </Surface>
        </ToastHost>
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
      <Surface level="dialog" className="cs-panel-enter w-full max-w-sm p-6">
        <div className="flex items-center gap-2 mb-2">
          {isPomodoroHarvest && <WatercolorTomatoIcon state="ripe" size={24} />}
          <span className="text-xs uppercase tracking-widest text-accent-ink">
            {isPomodoroHarvest ? '番茄收获' : '时光节点'}
          </span>
        </div>
        <h3 className="font-serif text-xl font-medium mb-2 text-ink">{reminder.title}</h3>
        <p className="text-sm leading-relaxed mb-6 text-muted">{reminder.subtitle}</p>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="md" onClick={dismissReminder}>
            留在窗前
          </Button>

          {isPomodoroHarvest && (
            <Button variant="primary" size="md" leading={Coffee} onClick={startBreak}>
              开始小憩
            </Button>
          )}

          {mode === 'pomodoro' && reminder.phase === 'break' && (
            <Button variant="primary" size="md" leading={Play} onClick={startNextFocus}>
              开始下一轮
            </Button>
          )}
        </div>
      </Surface>
    </div>
  );
}
