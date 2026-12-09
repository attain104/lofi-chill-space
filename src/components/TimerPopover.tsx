import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { sessionTracker, type SessionSnapshot } from '../engines/sessionTracker';
import { useProductivityStore, useTimerStore } from '../store';
import type { ReminderStyle, TimerMode } from '../types';
import { TomatoHarvestRow, WatercolorTomatoIcon } from './TomatoIcons';

interface TimerPopoverProps {
  palette: ThemePalette;
  todayPomodoros?: number;
  onClose: () => void;
}

function formatMMSS(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const MODE_OPTIONS: Array<{ id: TimerMode; label: string; desc: string }> = [
  { id: 'pomodoro', label: '番茄钟', desc: '专注倒计时与柔和休息循环' },
  { id: 'stopwatch', label: '正计时', desc: '自由正向计时与可选陪伴目标' },
  { id: 'passive', label: '静默陪伴', desc: '仅后台 30s 心跳无感记录陪伴时长' },
];

export function TimerPopover({ palette, todayPomodoros = 0, onClose }: TimerPopoverProps) {
  const settings = useTimerStore((s) => s.settings);
  const status = useTimerStore((s) => s.status);
  const phase = useTimerStore((s) => s.phase);
  const elapsedSec = useTimerStore((s) => s.elapsedSec);
  const remainingSec = useTimerStore((s) => s.remainingSec);

  const setMode = useTimerStore((s) => s.setMode);
  const updateSettings = useTimerStore((s) => s.updateSettings);
  const startTimer = useTimerStore((s) => s.startTimer);
  const pauseTimer = useTimerStore((s) => s.pauseTimer);
  const resumeTimer = useTimerStore((s) => s.resumeTimer);
  const resetTimer = useTimerStore((s) => s.resetTimer);

  const todos = useProductivityStore((s) => s.todos);
  const activeTodoId = useProductivityStore((s) => s.activeTodoId);
  const setActiveTodo = useProductivityStore((s) => s.setActiveTodo);
  const openTodos = useMemo(() => todos.filter((t) => !t.completed), [todos]);

  const [sessionSnap, setSessionSnap] = useState<SessionSnapshot>(() =>
    sessionTracker.getSnapshot(),
  );

  useEffect(() => {
    return sessionTracker.subscribe(setSessionSnap);
  }, []);

  const displaySec = settings.mode === 'pomodoro' ? remainingSec : elapsedSec;
  const activeSession = sessionSnap.activeSession;

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="番茄钟与专注节律"
        className="cs-panel-enter cs-washi-card fixed bottom-20 right-4 sm:right-6 z-40 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-8rem)] overflow-y-auto rounded-2xl border p-5 backdrop-blur-xl"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            {settings.mode === 'pomodoro' ? (
              <WatercolorTomatoIcon state="ripe" size={19} />
            ) : (
              <Timer className="w-4 h-4" style={{ color: palette.accent }} />
            )}
            <h2 className="font-serif text-[15px] font-medium tracking-wider">番茄钟与陪伴节律</h2>
          </div>
          <button
            type="button"
            onClick={() => updateSettings({ enableAmbientChime: !settings.enableAmbientChime })}
            className="p-1.5 rounded-lg opacity-70 hover:opacity-100 transition-opacity"
            title={settings.enableAmbientChime ? '已开启轻音钵声提示' : '已静音提示'}
          >
            {settings.enableAmbientChime ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mb-3">
          {MODE_OPTIONS.map((opt) => {
            const active = settings.mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className="rounded-lg py-1.5 text-xs border transition-colors"
                style={{
                  borderColor: active ? palette.accent : palette.border,
                  backgroundColor: active ? palette.bg : 'transparent',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] mb-4" style={{ color: palette.muted }}>
          {MODE_OPTIONS.find((m) => m.id === settings.mode)?.desc}
        </p>

        {settings.mode !== 'passive' && (
          <label
            className="flex items-center gap-2 rounded-xl border px-3 py-2 mb-3 text-xs"
            style={{
              borderColor: activeTodoId ? palette.accent : palette.border,
              backgroundColor: palette.bg,
            }}
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accent }} />
            <span className="shrink-0 text-[11px]" style={{ color: palette.muted }}>
              专注于
            </span>
            <select
              value={activeTodoId ?? ''}
              onChange={(e) => void setActiveTodo(e.target.value || null)}
              className="min-w-0 flex-1 truncate bg-transparent text-xs outline-none"
              style={{ color: palette.ink }}
              aria-label="选择当前专注任务"
            >
              <option value="" style={{ backgroundColor: palette.surface }}>
                {openTodos.length > 0 ? '不绑定任务' : '暂无待办（在「待办与便签」中添加）'}
              </option>
              {openTodos.map((t) => (
                <option key={t.id} value={t.id} style={{ backgroundColor: palette.surface }}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        )}

        {settings.mode !== 'passive' && (
          <div
            className="rounded-xl border p-3.5 mb-4"
            style={{ backgroundColor: palette.bg, borderColor: palette.border }}
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[11px]" style={{ color: palette.muted }}>
                  {settings.mode === 'pomodoro'
                    ? phase === 'focus'
                      ? '并肩专注阶段'
                      : '小憩放松阶段'
                    : '正向计时'}
                </div>
                <div className="font-serif text-[26px] font-medium tabular-nums tracking-tight mt-0.5">
                  {formatMMSS(displaySec)}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {status === 'idle' || status === 'completed' ? (
                  <button
                    type="button"
                    onClick={startTimer}
                    className="cs-brass-btn inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-serif text-xs font-medium text-white"
                    style={{ backgroundColor: palette.accent }}
                  >
                    <Play className="w-3.5 h-3.5" />
                    开始
                  </button>
                ) : status === 'running' ? (
                  <button
                    type="button"
                    onClick={pauseTimer}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs transition-colors"
                    style={{ borderColor: palette.border }}
                  >
                    <Pause className="w-3.5 h-3.5" />
                    暂停
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeTimer}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-white transition-opacity hover:opacity-90"
                    style={{ backgroundColor: palette.accent }}
                  >
                    <Play className="w-3.5 h-3.5" />
                    继续
                  </button>
                )}

                {status !== 'idle' && (
                  <button
                    type="button"
                    onClick={resetTimer}
                    className="p-1.5 rounded-lg border opacity-70 hover:opacity-100 transition-opacity"
                    style={{ borderColor: palette.border }}
                    title="重置计时"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {settings.mode === 'pomodoro' ? (
              <div
                className="grid grid-cols-2 gap-2 pt-2 border-t text-xs"
                style={{ borderColor: palette.border }}
              >
                <label className="flex flex-col gap-1">
                  <span className="text-[11px]" style={{ color: palette.muted }}>
                    专注（分钟）
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={settings.pomodoroMinutes}
                    onChange={(e) =>
                      updateSettings({
                        pomodoroMinutes: Math.min(120, Math.max(1, Number(e.target.value) || 25)),
                      })
                    }
                    className="rounded-md border px-2 py-1 text-xs bg-transparent font-mono"
                    style={{ borderColor: palette.border }}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px]" style={{ color: palette.muted }}>
                    休息（分钟）
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={45}
                    value={settings.breakMinutes}
                    onChange={(e) =>
                      updateSettings({
                        breakMinutes: Math.min(45, Math.max(1, Number(e.target.value) || 5)),
                      })
                    }
                    className="rounded-md border px-2 py-1 text-xs bg-transparent font-mono"
                    style={{ borderColor: palette.border }}
                  />
                </label>
              </div>
            ) : (
              <div className="pt-2 border-t text-xs space-y-2" style={{ borderColor: palette.border }}>
                <label className="flex items-center justify-between gap-2">
                  <span className="text-[11px]" style={{ color: palette.muted }}>
                    目标提示时长（0 为不提醒）
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={180}
                      value={settings.stopwatchGoalMinutes}
                      onChange={(e) =>
                        updateSettings({
                          stopwatchGoalMinutes: Math.min(
                            180,
                            Math.max(0, Number(e.target.value) || 0),
                          ),
                        })
                      }
                      className="w-16 rounded-md border px-2 py-1 text-xs bg-transparent font-mono text-right"
                      style={{ borderColor: palette.border }}
                    />
                    <span className="text-[11px]" style={{ color: palette.muted }}>
                      分
                    </span>
                  </div>
                </label>
                <div
                  className="flex items-center gap-1.5 text-[10.5px]"
                  style={{ color: palette.muted }}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: palette.accent }} />
                  <span>已启用休眠与长时间挂机保护，防止后台误记超长时长</span>
                </div>
              </div>
            )}

            <div className="mt-3 pt-2 border-t" style={{ borderColor: palette.border }}>
              <div className="text-[11px] mb-1.5" style={{ color: palette.muted }}>
                到达提醒方式
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'gentle', label: '柔和呼吸光晕', icon: Sparkles },
                    { id: 'strict', label: '弹窗休息提醒', icon: Bell },
                  ] as Array<{ id: ReminderStyle; label: string; icon: typeof Sparkles }>
                ).map((item) => {
                  const Icon = item.icon;
                  const active = settings.reminderStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => updateSettings({ reminderStyle: item.id })}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] border transition-colors"
                      style={{
                        borderColor: active ? palette.accent : palette.border,
                        backgroundColor: active ? palette.surface : 'transparent',
                      }}
                    >
                      <Icon className="w-3 h-3" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="pt-3 border-t text-[11px] space-y-1.5" style={{ borderColor: palette.border }}>
          <div className="flex items-center justify-between">
            <span style={{ color: palette.muted }}>今日收获番茄</span>
            <div className="inline-flex items-center gap-1.5">
              <TomatoHarvestRow
                count={todayPomodoros}
                maxVisible={5}
                size={14}
                showEmptyPlaceholder
                mutedColor={palette.muted}
              />
              <span className="font-mono tabular-nums">{todayPomodoros} 颗</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: palette.muted }}>本轮连线陪伴时长</span>
            <span className="font-mono tabular-nums">
              {activeSession ? formatMMSS(activeSession.durationSec) : '00:00'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: palette.muted }}>30s 自动存档次数</span>
            <span className="font-mono tabular-nums">{sessionSnap.totalHeartbeats}</span>
          </div>
        </div>
      </div>
    </>
  );
}
