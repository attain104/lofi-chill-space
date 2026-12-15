import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Crosshair,
  Gift,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FOCUS_PROGRESSION_CONFIG,
  formatFocusHoursCompact,
  formatRemainingCountdown,
  getNextMilestoneProgress,
  getPost100hCycleInfo,
} from '../config/milestones';
import type { ThemePalette } from '../config/themes';
import { sessionTracker, type SessionSnapshot } from '../engines/sessionTracker';
import { useBondStore, useProductivityStore, useSpaceStore, useTimerStore } from '../store';
import type { ReminderStyle, TimerMode } from '../types';
import { TomatoHarvestRow, WatercolorTomatoIcon } from './TomatoIcons';
import { Button, IconButton, SegmentedControl, Select, Stepper, Surface } from './ui';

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

const MODE_OPTIONS: Array<{ value: TimerMode; label: string; desc: string }> = [
  { value: 'pomodoro', label: '番茄钟', desc: '专注倒计时与柔和休息循环（享 1.5× 里程碑加速）' },
  { value: 'stopwatch', label: '正计时', desc: '自由正向计时与可选陪伴目标（达成享 1.25× 加速）' },
  { value: 'passive', label: '静默陪伴', desc: '仅后台 30s 心跳无感记录陪伴时长（1.0× 基础累积）' },
];

const REMINDER_OPTIONS: Array<{
  value: ReminderStyle;
  label: string;
  icon: typeof Sparkles;
}> = [
  { value: 'gentle', label: '柔和呼吸光晕', icon: Sparkles },
  { value: 'strict', label: '弹窗休息提醒', icon: Bell },
];

export function TimerPopover({ palette, todayPomodoros = 0, onClose }: TimerPopoverProps) {
  void palette;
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
  const creditFocus = useProductivityStore((s) => s.creditFocus);
  const openTodos = useMemo(() => todos.filter((t) => !t.completed), [todos]);

  const bondProgress = useBondStore((s) => s.progress);
  const gentleNoNumber = useSpaceStore((s) => s.settings.gentleNoNumberMode ?? false);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<TimerMode | null>(null);

  const milestoneNext = useMemo(
    () =>
      getNextMilestoneProgress(
        bondProgress.verifiedFocusSec ?? 0,
        bondProgress.unlockedMilestones ?? [],
        settings.pomodoroMinutes,
      ),
    [bondProgress.verifiedFocusSec, bondProgress.unlockedMilestones, settings.pomodoroMinutes],
  );
  const post100h = useMemo(
    () => getPost100hCycleInfo(bondProgress.verifiedFocusSec ?? 0),
    [bondProgress.verifiedFocusSec],
  );

  const isTimerActiveLock = status === 'running' || status === 'paused';

  const handleRequestModeChange = (nextMode: TimerMode) => {
    if (nextMode === settings.mode) return;
    if (status === 'running' && elapsedSec >= 5) {
      setPendingModeSwitch(nextMode);
      return;
    }
    setPendingModeSwitch(null);
    setMode(nextMode);
  };

  const todoOptions = useMemo(
    () => [
      {
        value: '',
        label: openTodos.length > 0 ? '不绑定任务' : '暂无待办（在右上角「待办与日程」中添加）',
      },
      ...openTodos.map((t) => ({ value: t.id, label: t.title })),
    ],
    [openTodos],
  );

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
      <Surface
        level="dialog"
        role="dialog"
        aria-label="番茄钟与专注节律"
        className="cs-panel-enter fixed bottom-20 right-4 sm:right-6 z-40 w-[21rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-8rem)] overflow-y-auto p-5"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            {settings.mode === 'pomodoro' ? (
              <WatercolorTomatoIcon state="ripe" size={19} />
            ) : (
              <Timer className="w-4 h-4 text-accent-ink" strokeWidth={1.75} />
            )}
            <h2 className="font-serif text-[15px] font-medium tracking-wider text-ink">
              番茄钟与陪伴节律
            </h2>
          </div>
          <IconButton
            icon={settings.enableAmbientChime ? Volume2 : VolumeX}
            label={settings.enableAmbientChime ? '已开启轻音钵声提示' : '已静音提示'}
            size="sm"
            active={settings.enableAmbientChime}
            onClick={() => updateSettings({ enableAmbientChime: !settings.enableAmbientChime })}
          />
        </div>

        <SegmentedControl
          value={settings.mode}
          onChange={handleRequestModeChange}
          options={MODE_OPTIONS.map((m) => ({ value: m.value, label: m.label }))}
          variant="groove"
          size="md"
          block
          aria-label="计时模式"
          className="mb-2.5"
        />

        {pendingModeSwitch && (
          <div className="mb-3 rounded-ctl border border-accent/60 bg-selected p-2.5 space-y-2 text-[11px]">
            <p className="text-ink leading-relaxed">
              当前已运行 {formatMMSS(elapsedSec)}，切换至「
              {MODE_OPTIONS.find((m) => m.value === pendingModeSwitch)?.label}
              」将结束本轮计时。确定切换吗？
            </p>
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setPendingModeSwitch(null)}
              >
                继续当前
              </Button>
              <Button
                variant="primary"
                size="xs"
                onClick={() => {
                  const target = pendingModeSwitch;
                  setPendingModeSwitch(null);
                  setMode(target);
                }}
              >
                确认切换
              </Button>
            </div>
          </div>
        )}

        <p className="text-[11px] mb-4 text-muted">
          {MODE_OPTIONS.find((m) => m.value === settings.mode)?.desc}
        </p>

        {settings.mode !== 'passive' && (
          <Select
            label="专注于"
            leading={Crosshair}
            value={activeTodoId ?? ''}
            options={todoOptions}
            onChange={(val) => void setActiveTodo(val || null)}
            className="mb-3"
          />
        )}

        {settings.mode !== 'passive' && (
          <div className="rounded-ctl border border-edge bg-bg/75 p-3.5 mb-3.5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[11px] text-muted">
                  {settings.mode === 'pomodoro'
                    ? phase === 'focus'
                      ? '并肩专注阶段'
                      : '小憩放松阶段'
                    : '正向计时'}
                </div>
                <div className="font-serif text-[26px] font-medium tabular-nums tracking-tight mt-0.5 text-ink">
                  {formatMMSS(displaySec)}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {status === 'idle' || status === 'completed' ? (
                  <Button variant="primary" size="sm" leading={Play} onClick={startTimer}>
                    开始
                  </Button>
                ) : status === 'running' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    leading={Pause}
                    onClick={() => {
                      const credited = pauseTimer();
                      if (credited > 0) creditFocus(credited);
                    }}
                  >
                    暂停
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" leading={Play} onClick={resumeTimer}>
                    继续
                  </Button>
                )}

                {status !== 'idle' && (
                  <IconButton
                    icon={RotateCcw}
                    label="重置计时"
                    size="sm"
                    onClick={resetTimer}
                  />
                )}
              </div>
            </div>

            {settings.mode === 'pomodoro' ? (
              <div className="space-y-1.5 pt-2.5 border-t border-edge text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] text-muted">专注时长</span>
                    <Stepper
                      value={settings.pomodoroMinutes}
                      min={1}
                      max={120}
                      step={1}
                      unit="分"
                      label="专注时长"
                      disabled={isTimerActiveLock}
                      onChange={(v) => updateSettings({ pomodoroMinutes: v })}
                      className="w-full justify-between"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] text-muted">休息时长</span>
                    <Stepper
                      value={settings.breakMinutes}
                      min={1}
                      max={45}
                      step={1}
                      unit="分"
                      label="休息时长"
                      disabled={isTimerActiveLock}
                      onChange={(v) => updateSettings({ breakMinutes: v })}
                      className="w-full justify-between"
                    />
                  </div>
                </div>
                {isTimerActiveLock && (
                  <p className="text-[10px] text-muted">
                    本轮计时进行中已锁定当前时长，重置后可调整。
                  </p>
                )}
              </div>
            ) : (
              <div className="pt-2.5 border-t border-edge text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted">目标提示（0 为不提醒）</span>
                  <Stepper
                    value={settings.stopwatchGoalMinutes}
                    min={0}
                    max={180}
                    step={1}
                    unit="分"
                    label="目标提示时长"
                    disabled={isTimerActiveLock}
                    onChange={(v) => updateSettings({ stopwatchGoalMinutes: v })}
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[10.5px] text-muted">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-accent-ink" strokeWidth={1.75} />
                  <span>已启用休眠与长时间挂机保护，防止后台误记超长时长</span>
                </div>
              </div>
            )}

            <div className="mt-3 pt-2.5 border-t border-edge">
              <div className="text-[11px] mb-1.5 text-muted">到达提醒方式</div>
              <SegmentedControl
                value={settings.reminderStyle}
                onChange={(v) => updateSettings({ reminderStyle: v })}
                options={REMINDER_OPTIONS}
                variant="groove"
                size="sm"
                block
                aria-label="到达提醒方式"
              />
            </div>
          </div>
        )}

        {/* Next Milestone Unlock Preview */}
        <div className="rounded-ctl border border-edge bg-bg/75 p-3 mb-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <Gift className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
              {post100h.reached100h ? post100h.title : '下一解锁预告'}
            </span>
            <span className="font-mono text-[10.5px] tabular-nums text-accent-ink">
              {milestoneNext.next
                ? `${milestoneNext.next.hoursLabel} · ${milestoneNext.next.title}`
                : `${post100h.nextTargetHours}h 余韵纪念`}
            </span>
          </div>

          <div className="h-1.5 rounded-full overflow-hidden bg-line/65">
            <div
              className="h-full rounded-full transition-all duration-500 bg-accent"
              // keep: dynamic — next milestone progress width
              style={{
                width: `${Math.max(
                  4,
                  Math.round(
                    (post100h.reached100h ? post100h.ratio : milestoneNext.ratio) * 100,
                  ),
                )}%`,
              }}
            />
          </div>

          {milestoneNext.next ? (
            <>
              {gentleNoNumber ? (
                <div className="text-[11px] text-ink leading-snug">
                  正在安静靠近「{milestoneNext.next.title}」，享受当下的窗前时光就好。
                </div>
              ) : (
                <div className="text-[11px] text-ink leading-snug">
                  距离解锁「{milestoneNext.next.title}」还差{' '}
                  <span className="font-mono font-medium tabular-nums text-accent-ink">
                    {formatRemainingCountdown(milestoneNext.remainingSec)}
                  </span>
                  {' / 约 '}
                  <span className="font-mono font-medium tabular-nums text-accent-ink">
                    {milestoneNext.remainingPomodoros} 颗番茄
                  </span>
                </div>
              )}

              {milestoneNext.rewardPreview.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {milestoneNext.rewardPreview.slice(0, 3).map((chip) => (
                    <span
                      key={chip}
                      className="rounded-full border border-edge px-2 py-0.5 text-[10px] bg-surface/80 text-muted"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              )}

              <p className="text-[10px] leading-relaxed text-muted">
                {gentleNoNumber
                  ? '伴着轻柔番茄节律前行，新窗景与剧情会悄然来到书桌边。'
                  : `完成完整番茄钟享 ${FOCUS_PROGRESSION_CONFIG.pomodoroMultiplier}× 进度加速，比后台静默挂机更高效推进解锁。`}
              </p>
            </>
          ) : (
            <p className="text-[11px] text-muted">
              {gentleNoNumber
                ? `已走完百时主线，正在续写「${post100h.title}」的窗前日常。`
                : `已达成 100h 里程碑（累计 ${formatFocusHoursCompact(bondProgress.verifiedFocusSec ?? 0)}），距 ${post100h.nextTargetHours}h 余韵节点还差 ${formatRemainingCountdown(post100h.remainingSec)}。`}
            </p>
          )}
        </div>

        <div className="pt-3 border-t border-edge text-[11px] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-muted">今日收获番茄</span>
            <div className="inline-flex items-center gap-1.5">
              <TomatoHarvestRow
                count={todayPomodoros}
                maxVisible={5}
                size={14}
                showEmptyPlaceholder
                mutedColor="rgb(var(--cs-muted))"
              />
              <span className="font-mono tabular-nums text-ink">{todayPomodoros} 颗</span>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">本轮连线陪伴时长</span>
            <span className="font-mono tabular-nums text-ink">
              {activeSession ? formatMMSS(activeSession.durationSec) : '00:00'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted">30s 自动存档次数</span>
            <span className="font-mono tabular-nums text-ink">{sessionSnap.totalHeartbeats}</span>
          </div>
        </div>
      </Surface>
    </>
  );
}

export default TimerPopover;
