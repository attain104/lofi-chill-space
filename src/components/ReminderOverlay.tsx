import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Coffee, NotebookPen, Play, Sparkles, Square, X } from 'lucide-react';
import {
  computeRoundSettlement,
  formatRemainingCountdown,
} from '../config/milestones';
import type { ThemePalette } from '../config/themes';
import {
  FOCUS_LOG_NOTE_MAX,
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
  type AwayCheckAction,
} from '../store';
import { WatercolorTomatoIcon } from './TomatoIcons';
import { Button, IconButton, Surface, ToastHost } from './ui';

interface ReminderOverlayProps {
  palette: ThemePalette;
  autoFocusNote?: boolean;
  onAutoFocusNoteHandled?: () => void;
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

function formatCompactMinutes(sec: number): string {
  const mins = sec / 60;
  if (Number.isInteger(mins)) return `${mins}m`;
  return `${mins.toFixed(1)}m`;
}

export function ReminderOverlay({
  palette,
  autoFocusNote = false,
  onAutoFocusNoteHandled,
  onResolveAwayCheck,
}: ReminderOverlayProps) {
  void palette;
  const reminder = useTimerStore((s) => s.activeReminder);
  const awayCheck = useTimerStore((s) => s.awayCheck);
  const mode = useTimerStore((s) => s.settings.mode);
  const pomodoroMinutes = useTimerStore((s) => s.settings.pomodoroMinutes);
  const plannedDurationSec = useTimerStore((s) => s.plannedDurationSec);
  const elapsedSec = useTimerStore((s) => s.elapsedSec);
  const startBreak = useTimerStore((s) => s.startBreak);
  const startNextFocus = useTimerStore((s) => s.startNextFocus);
  const dismissReminder = useTimerStore((s) => s.dismissReminder);
  const resolveAwayCheckStore = useTimerStore((s) => s.resolveAwayCheck);

  const addFocusLog = useProductivityStore((s) => s.addFocusLog);
  const activeTodoId = useProductivityStore((s) => s.activeTodoId);
  const activeTodoTitle = useProductivityStore((s) =>
    s.activeTodoId ? (s.todos.find((t) => t.id === s.activeTodoId)?.title ?? undefined) : undefined,
  );
  const activeSceneId = useAmbienceStore((s) => s.settings.builtinImageId);
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const gentleNoNumber = useSpaceStore((s) => s.settings.gentleNoNumberMode ?? false);
  const bondProgress = useBondStore((s) => s.progress);

  const [quickNote, setQuickNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const savedLockRef = useRef(false);
  const quickNoteInputRef = useRef<HTMLInputElement | null>(null);

  const reminderKey = reminder ? `${reminder.style}-${reminder.phase}-${reminder.title}` : null;
  const actualRoundSec = Math.max(
    60,
    plannedDurationSec > 0 ? plannedDurationSec : elapsedSec > 0 ? elapsedSec : pomodoroMinutes * 60,
  );

  const settlement = useMemo(() => {
    if (!reminder || mode !== 'pomodoro' || reminder.phase !== 'focus') return null;
    return computeRoundSettlement({
      mode: 'pomodoro',
      actualSec: actualRoundSec,
      verifiedFocusSecAfter: bondProgress.verifiedFocusSec ?? 0,
      unlockedMilestones: bondProgress.unlockedMilestones ?? [],
      pomodoroMinutes,
    });
  }, [
    reminder,
    mode,
    actualRoundSec,
    bondProgress.verifiedFocusSec,
    bondProgress.unlockedMilestones,
    pomodoroMinutes,
  ]);

  useEffect(() => {
    setQuickNote('');
    setNoteSaved(false);
    savedLockRef.current = false;
  }, [reminderKey]);

  // Allow Q-Pet "记一句" button to jump focus directly into the quick-note field
  useEffect(() => {
    const focusInput = () => {
      window.setTimeout(() => {
        quickNoteInputRef.current?.focus();
      }, 60);
    };
    if (autoFocusNote) {
      focusInput();
      onAutoFocusNoteHandled?.();
    }
    window.addEventListener('chillspace:focus-note', focusInput);
    return () => window.removeEventListener('chillspace:focus-note', focusInput);
  }, [autoFocusNote, onAutoFocusNoteHandled]);

  const persistQuickNoteIfNeeded = () => {
    const trimmed = quickNote.trim();
    if (!trimmed || savedLockRef.current) return;
    savedLockRef.current = true;
    setNoteSaved(true);
    void addFocusLog({
      durationSec: actualRoundSec,
      mode: 'pomodoro',
      note: trimmed,
      linkedTodoId: activeTodoId ?? undefined,
      linkedTodoTitle: activeTodoTitle,
      sceneId: activeSceneId,
      companionPack,
    });
  };

  // Allow Escape to dismiss gentle/strict reminder overlays (awayCheck requires explicit resolution)
  useEffect(() => {
    if (!reminder || awayCheck) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        const trimmed = quickNote.trim();
        if (trimmed && !savedLockRef.current) {
          savedLockRef.current = true;
          setNoteSaved(true);
          void addFocusLog({
            durationSec: actualRoundSec,
            mode: 'pomodoro',
            note: trimmed,
            linkedTodoId: activeTodoId ?? undefined,
            linkedTodoTitle: activeTodoTitle,
            sceneId: activeSceneId,
            companionPack,
          });
        }
        dismissReminder();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    reminder,
    awayCheck,
    quickNote,
    actualRoundSec,
    activeTodoId,
    activeTodoTitle,
    activeSceneId,
    companionPack,
    addFocusLog,
    dismissReminder,
  ]);

  const handleStartBreak = () => {
    persistQuickNoteIfNeeded();
    startBreak();
  };

  const handleStartNextFocus = () => {
    persistQuickNoteIfNeeded();
    startNextFocus();
  };

  const handleDismissReminder = () => {
    persistQuickNoteIfNeeded();
    dismissReminder();
  };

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
            className="cs-toast-enter pointer-events-auto flex flex-col gap-2 px-3.5 py-2.5 text-xs border-accent/45 max-w-[min(92vw,30rem)]"
          >
            <div className="flex items-center gap-2.5">
              {isPomodoroHarvest ? (
                <WatercolorTomatoIcon state="ripe" size={20} className="shrink-0" />
              ) : (
                <span className="w-2 h-2 rounded-full shrink-0 animate-pulse bg-accent" />
              )}
              <div className="truncate flex-1 min-w-0">
                <span className="font-serif font-medium text-ink">{reminder.title}</span>
                <span className="hidden sm:inline ml-2 text-muted">{reminder.subtitle}</span>
              </div>

              {isPomodoroHarvest && (
                <Button
                  variant="primary"
                  size="xs"
                  leading={Coffee}
                  onClick={handleStartBreak}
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
                  onClick={handleStartNextFocus}
                  className="shrink-0 rounded-full"
                >
                  下一轮
                </Button>
              )}

              <IconButton
                icon={X}
                label="收起提醒"
                size="sm"
                onClick={handleDismissReminder}
                className="shrink-0"
              />
            </div>

            {isPomodoroHarvest && settlement && (
              <div className="flex items-center gap-1.5 rounded-ctl border border-accent/35 bg-selected/65 px-2.5 py-1 text-[10.5px] text-ink">
                <Sparkles className="w-3 h-3 shrink-0 text-accent-ink" strokeWidth={1.75} />
                <span className="truncate">
                  {gentleNoNumber
                    ? settlement.nextMilestoneTitle
                      ? `已将本轮专注记入陪伴册，距离「${settlement.nextMilestoneTitle}」又近了一步`
                      : '已将本轮专注记入百时余韵，感谢安静相伴'
                    : settlement.nextMilestoneTitle
                      ? `本轮 ${formatCompactMinutes(settlement.actualSec)} + 1.5× 加成 ${formatCompactMinutes(settlement.bonusSec)} → 距「${settlement.nextMilestoneTitle}」还差 ${formatRemainingCountdown(settlement.remainingSecAfter)}`
                      : `本轮 ${formatCompactMinutes(settlement.actualSec)} + 1.5× 加成 ${formatCompactMinutes(settlement.bonusSec)} 已入账`}
                </span>
              </div>
            )}

            {isPomodoroHarvest && (
              <div className="flex items-center gap-2 rounded-ctl border border-edge bg-bg/75 px-2.5 py-1.5">
                <NotebookPen className="w-3.5 h-3.5 shrink-0 text-accent-ink" strokeWidth={1.75} />
                <input
                  ref={quickNoteInputRef}
                  value={quickNote}
                  maxLength={FOCUS_LOG_NOTE_MAX}
                  disabled={noteSaved}
                  onChange={(e) => setQuickNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      persistQuickNoteIfNeeded();
                    }
                  }}
                  placeholder="这一轮推进了什么？（选填，回车或点击保存）"
                  className="min-w-0 flex-1 bg-transparent text-[11.5px] text-ink outline-none placeholder:text-muted/70 disabled:opacity-70"
                  aria-label="本轮番茄专注一句话小结"
                />
                {noteSaved ? (
                  <span className="inline-flex items-center gap-0.5 text-[10.5px] text-accent-ink shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2} />
                    已记录
                  </span>
                ) : (
                  <Button
                    variant="tonal"
                    size="xs"
                    disabled={!quickNote.trim()}
                    onClick={persistQuickNoteIfNeeded}
                    className="shrink-0"
                  >
                    保存
                  </Button>
                )}
              </div>
            )}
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
        <p className="text-sm leading-relaxed mb-4 text-muted">{reminder.subtitle}</p>

        {isPomodoroHarvest && settlement && (
          <div className="mb-3 rounded-ctl border border-accent/35 bg-selected/65 px-3 py-2 text-[11px] leading-relaxed text-ink">
            <div className="flex items-center gap-1.5 text-accent-ink font-medium mb-0.5">
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>本轮专注结算</span>
            </div>
            {gentleNoNumber ? (
              <p className="text-muted">
                {settlement.nextMilestoneTitle
                  ? `这一段专注已经妥善收好，下一幕「${settlement.nextMilestoneTitle}」正静静靠近。`
                  : '这一段安静的时光已续写进百时余韵。'}
              </p>
            ) : (
              <p className="font-mono text-[10.5px] tabular-nums text-ink">
                专注 {formatCompactMinutes(settlement.actualSec)} + 番茄 {settlement.multiplier}× 加成{' '}
                {formatCompactMinutes(settlement.bonusSec)} = 有效{' '}
                {formatCompactMinutes(settlement.totalCreditedSec)}
                {settlement.nextMilestoneTitle
                  ? ` · 距 ${settlement.nextMilestoneHoursLabel ?? ''}「${settlement.nextMilestoneTitle}」还差 ${formatRemainingCountdown(settlement.remainingSecAfter)}`
                  : ''}
              </p>
            )}
          </div>
        )}

        {isPomodoroHarvest && (
          <div className="mb-5 space-y-1.5">
            <div className="flex items-center gap-2 rounded-ctl border border-edge bg-bg/75 px-3 py-2">
              <NotebookPen className="w-3.5 h-3.5 shrink-0 text-accent-ink" strokeWidth={1.75} />
              <input
                ref={quickNoteInputRef}
                value={quickNote}
                maxLength={FOCUS_LOG_NOTE_MAX}
                disabled={noteSaved}
                onChange={(e) => setQuickNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    persistQuickNoteIfNeeded();
                  }
                }}
                placeholder="这一轮推进了什么？（选填，回车或点击保存）"
                className="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-muted/70 disabled:opacity-70"
                aria-label="本轮番茄专注一句话小结"
              />
              {noteSaved ? (
                <span className="inline-flex items-center gap-0.5 text-[11px] text-accent-ink shrink-0">
                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                  已保存
                </span>
              ) : (
                <Button
                  variant="tonal"
                  size="xs"
                  disabled={!quickNote.trim()}
                  onClick={persistQuickNoteIfNeeded}
                  className="shrink-0"
                >
                  保存
                </Button>
              )}
            </div>
            <p className="text-[10.5px] text-muted">
              {noteSaved
                ? '已收录至「效率抽屉 → 记录 → 今日专注流水」。'
                : '直接点击下方按钮也会自动保存已输入的文字。'}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="md" onClick={handleDismissReminder}>
            留在窗前
          </Button>

          {isPomodoroHarvest && (
            <Button variant="primary" size="md" leading={Coffee} onClick={handleStartBreak}>
              开始小憩
            </Button>
          )}

          {mode === 'pomodoro' && reminder.phase === 'break' && (
            <Button variant="primary" size="md" leading={Play} onClick={handleStartNextFocus}>
              开始下一轮
            </Button>
          )}
        </div>
      </Surface>
    </div>
  );
}

export default ReminderOverlay;
