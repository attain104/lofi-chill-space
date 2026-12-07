import { Coffee, Play, X } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { useTimerStore } from '../store';

interface ReminderOverlayProps {
  palette: ThemePalette;
}

export function ReminderOverlay({ palette }: ReminderOverlayProps) {
  const reminder = useTimerStore((s) => s.activeReminder);
  const mode = useTimerStore((s) => s.settings.mode);
  const startBreak = useTimerStore((s) => s.startBreak);
  const startNextFocus = useTimerStore((s) => s.startNextFocus);
  const dismissReminder = useTimerStore((s) => s.dismissReminder);

  if (!reminder) return null;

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
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-full border px-4 py-2 text-xs shadow-lg backdrop-blur-md max-w-[92vw]"
          style={{
            backgroundColor: `${palette.surface}f2`,
            borderColor: palette.accent,
            color: palette.ink,
          }}
        >
          <span
            className="w-2 h-2 rounded-full shrink-0 animate-pulse"
            style={{ backgroundColor: palette.accent }}
          />
          <div className="truncate">
            <span className="font-medium">{reminder.title}</span>
            <span className="hidden sm:inline ml-2" style={{ color: palette.muted }}>
              {reminder.subtitle}
            </span>
          </div>

          {mode === 'pomodoro' && reminder.phase === 'focus' && (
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
        className="w-full max-w-sm rounded-2xl border p-6 shadow-2xl"
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <div className="text-xs uppercase tracking-widest mb-2" style={{ color: palette.accent }}>
          时光节点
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

          {mode === 'pomodoro' && reminder.phase === 'focus' && (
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
