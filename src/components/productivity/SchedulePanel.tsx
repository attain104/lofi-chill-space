import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { SCHEDULE_TITLE_MAX, useProductivityStore } from '../../store';
import type { ScheduleItem, ScheduleRepeatRule } from '../../types';
import { toLocalDateKey } from '../../utils/date';
import { Button, cn, IconButton, SegmentedControl } from '../ui';

const REPEAT_OPTIONS: Array<{ value: ScheduleRepeatRule; label: string }> = [
  { value: 'once', label: '仅一次' },
  { value: 'daily', label: '每天' },
  { value: 'weekdays', label: '工作日' },
];

const REPEAT_BADGE: Record<ScheduleRepeatRule, string> = {
  once: '仅一次',
  daily: '每天',
  weekdays: '工作日',
};

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

function getDefaultNextHalfHour(): string {
  const now = new Date();
  const next = new Date(now.getTime() + 30 * 60_000);
  const roundedMin = Math.ceil(next.getMinutes() / 5) * 5;
  next.setMinutes(roundedMin, 0, 0);
  return `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`;
}

function getTomorrowDateKey(now = new Date()): string {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return toLocalDateKey(next);
}

function isRelevantToday(item: ScheduleItem, todayKey: string, dayOfWeek: number): boolean {
  if (item.repeat === 'daily') return true;
  if (item.repeat === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  return !item.date || item.date === todayKey;
}

export function SchedulePanel({ palette }: { palette: ThemePalette }) {
  void palette;
  const schedules = useProductivityStore((s) => s.schedules);
  const addSchedule = useProductivityStore((s) => s.addSchedule);
  const updateSchedule = useProductivityStore((s) => s.updateSchedule);
  const toggleScheduleEnabled = useProductivityStore((s) => s.toggleScheduleEnabled);
  const markScheduleDoneToday = useProductivityStore((s) => s.markScheduleDoneToday);
  const removeSchedule = useProductivityStore((s) => s.removeSchedule);

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const dayOfWeek = now.getDay();
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const [title, setTitle] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<string>(getDefaultNextHalfHour);
  const [repeat, setRepeat] = useState<ScheduleRepeatRule>('daily');
  const [onceDate, setOnceDate] = useState<string>(todayKey);
  const [remindWithVoice, setRemindWithVoice] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('09:00');
  const [editRepeat, setEditRepeat] = useState<ScheduleRepeatRule>('daily');
  const [editDate, setEditDate] = useState(todayKey);
  const [editVoice, setEditVoice] = useState(true);

  const handleRepeatChange = (nextRepeat: ScheduleRepeatRule) => {
    setRepeat(nextRepeat);
    if (nextRepeat === 'once') {
      setOnceDate(timeOfDay <= currentHHMM ? getTomorrowDateKey(now) : todayKey);
    }
  };

  const handleTimeChange = (nextTime: string) => {
    const normalized = nextTime || '09:00';
    setTimeOfDay(normalized);
    if (repeat === 'once' && onceDate === todayKey && normalized <= currentHHMM) {
      setOnceDate(getTomorrowDateKey(now));
    }
  };

  const nextUpcoming = useMemo(() => {
    return (
      schedules.find((item) => {
        if (!item.enabled) return false;
        if (!isRelevantToday(item, todayKey, dayOfWeek)) return false;
        if (item.completedDates?.includes(todayKey)) return false;
        return item.timeOfDay >= currentHHMM;
      }) ?? null
    );
  }, [schedules, todayKey, dayOfWeek, currentHHMM]);

  const handleSubmit = () => {
    if (!title.trim()) return;
    const resolvedDate =
      repeat === 'once'
        ? onceDate || (timeOfDay <= currentHHMM ? getTomorrowDateKey(now) : todayKey)
        : undefined;
    void addSchedule({
      title,
      timeOfDay,
      repeat,
      date: resolvedDate,
      remindWithVoice,
    });
    setTitle('');
  };

  const startEditing = (item: ScheduleItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditTime(item.timeOfDay);
    setEditRepeat(item.repeat);
    setEditDate(item.date ?? todayKey);
    setEditVoice(item.remindWithVoice ?? true);
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim()) return;
    void updateSchedule(editingId, {
      title: editTitle.trim(),
      timeOfDay: editTime,
      repeat: editRepeat,
      date: editRepeat === 'once' ? editDate || todayKey : undefined,
      remindWithVoice: editVoice,
    });
    setEditingId(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Upcoming Reminder Banner */}
      <div
        className={cn(
          'rounded-ctl border px-3 py-2.5 text-[11px] transition-colors',
          nextUpcoming ? 'border-accent/65 bg-selected' : 'border-edge bg-bg/75',
        )}
      >
        <div className="flex items-center justify-between gap-2 text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            今日日程提醒
          </span>
          <span className="font-mono tabular-nums text-[10.5px]">
            {todayKey} · {WEEKDAY_NAMES[dayOfWeek]}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          {nextUpcoming ? (
            <>
              <span className="text-[12.5px] font-medium truncate text-ink">
                下一提醒：{nextUpcoming.title}
              </span>
              <span className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[10.5px] font-medium bg-accent text-accent-on">
                {nextUpcoming.timeOfDay}
              </span>
            </>
          ) : (
            <span className="text-[11px] text-muted">
              今日暂无待触发提醒 · 添加一条日程，到点轻声提示你
            </span>
          )}
        </div>
      </div>

      {/* Concise Add Schedule Form */}
      <div className="rounded-ctl border border-edge-strong bg-bg/75 p-3 space-y-2.5">
        <div className="flex items-center gap-2 border-b border-edge pb-2">
          <Plus className="w-3.5 h-3.5 shrink-0 text-muted" strokeWidth={1.75} />
          <input
            value={title}
            maxLength={SCHEDULE_TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="提醒内容（如：喝水拉伸 / 复盘今日笔记）"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted/70"
            aria-label="新日程提醒标题"
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            type="time"
            value={timeOfDay}
            onChange={(e) => handleTimeChange(e.target.value)}
            aria-label="提醒时间"
            className="rounded-ctl border border-edge bg-surface px-2 py-1 font-mono text-xs tabular-nums text-ink outline-none focus:border-accent"
          />

          <SegmentedControl
            value={repeat}
            onChange={handleRepeatChange}
            options={REPEAT_OPTIONS}
            variant="groove"
            size="xs"
            block
            aria-label="重复频次"
            className="flex-1 min-w-0"
          />
        </div>

        {repeat === 'once' && (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-muted">提醒日期</span>
            <input
              type="date"
              value={onceDate}
              min={todayKey}
              onChange={(e) => setOnceDate(e.target.value || todayKey)}
              aria-label="单次提醒日期"
              className="rounded-ctl border border-edge bg-surface px-2 py-0.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-accent"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setRemindWithVoice((v) => !v)}
            className={cn(
              'cs-tactile-press inline-flex items-center gap-1.5 rounded-ctl border px-2.5 py-1 text-[11px] transition-colors',
              remindWithVoice
                ? 'border-accent/65 bg-selected text-accent-ink'
                : 'border-edge bg-transparent text-muted hover:bg-hover',
            )}
            aria-pressed={remindWithVoice}
          >
            {remindWithVoice ? (
              <Volume2 className="w-3 h-3" strokeWidth={1.75} />
            ) : (
              <VolumeX className="w-3 h-3" strokeWidth={1.75} />
            )}
            <span>{remindWithVoice ? '到点语音播报' : '仅静默提示'}</span>
          </button>

          <Button
            variant="primary"
            size="xs"
            leading={Plus}
            disabled={!title.trim()}
            onClick={handleSubmit}
          >
            添加日程
          </Button>
        </div>
      </div>

      {/* Sorted Schedule List */}
      {schedules.length === 0 ? (
        <p className="py-5 text-center text-[11px] leading-relaxed text-muted">
          还没有定时日程。设一个喝水、远眺或阶段复盘时间，窗前同伴会按时提醒你。
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {schedules.map((item) => {
            const doneToday = Boolean(item.completedDates?.includes(todayKey));
            const isNext = nextUpcoming?.id === item.id;
            const relevant = isRelevantToday(item, todayKey, dayOfWeek);
            const isEditing = editingId === item.id;

            if (isEditing) {
              return (
                <li
                  key={item.id}
                  className="rounded-ctl border border-accent/70 bg-surface/80 p-2.5 space-y-2"
                >
                  <input
                    value={editTitle}
                    maxLength={SCHEDULE_TITLE_MAX}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        saveEdit();
                      } else if (e.key === 'Escape') {
                        setEditingId(null);
                      }
                    }}
                    aria-label="编辑日程标题"
                    className="w-full rounded-ctl border border-edge bg-bg px-2 py-1 text-xs text-ink outline-none focus:border-accent"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value || '09:00')}
                      aria-label="编辑提醒时间"
                      className="rounded-ctl border border-edge bg-bg px-2 py-0.5 font-mono text-[11px] tabular-nums text-ink outline-none focus:border-accent"
                    />
                    <SegmentedControl
                      value={editRepeat}
                      onChange={setEditRepeat}
                      options={REPEAT_OPTIONS}
                      variant="groove"
                      size="xs"
                      block
                      aria-label="编辑重复频次"
                      className="flex-1 min-w-0"
                    />
                  </div>
                  {editRepeat === 'once' && (
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="text-muted">日期</span>
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value || todayKey)}
                        aria-label="编辑单次日期"
                        className="rounded-ctl border border-edge bg-bg px-2 py-0.5 font-mono text-[11px] text-ink outline-none focus:border-accent"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEditVoice((v) => !v)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-ctl border px-2 py-0.5 text-[10.5px] transition-colors',
                        editVoice
                          ? 'border-accent/65 bg-selected text-accent-ink'
                          : 'border-edge text-muted',
                      )}
                    >
                      {editVoice ? (
                        <Volume2 className="w-3 h-3" strokeWidth={1.75} />
                      ) : (
                        <VolumeX className="w-3 h-3" strokeWidth={1.75} />
                      )}
                      <span>{editVoice ? '语音播报' : '静默提示'}</span>
                    </button>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="xs" leading={X} onClick={() => setEditingId(null)}>
                        取消
                      </Button>
                      <Button
                        variant="primary"
                        size="xs"
                        leading={Check}
                        disabled={!editTitle.trim()}
                        onClick={saveEdit}
                      >
                        保存
                      </Button>
                    </div>
                  </div>
                </li>
              );
            }

            return (
              <li
                key={item.id}
                className={cn(
                  'rounded-ctl border px-2.5 py-2 flex items-center gap-2 transition-colors',
                  isNext
                    ? 'border-accent/70 bg-selected'
                    : 'border-edge bg-bg/75',
                  (!item.enabled || doneToday) && 'opacity-65',
                )}
              >
                <button
                  type="button"
                  onClick={() => void markScheduleDoneToday(item.id, todayKey)}
                  title={doneToday ? '取消今日完成标记' : '标记今日已完成'}
                  aria-label={doneToday ? `取消完成 ${item.title}` : `完成 ${item.title}`}
                  className="shrink-0 text-muted hover:text-accent-ink transition-colors"
                >
                  {doneToday ? (
                    <CheckCircle2 className="w-4 h-4 text-accent-ink" strokeWidth={1.85} />
                  ) : (
                    <Circle className="w-4 h-4" strokeWidth={1.65} />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs font-medium tabular-nums text-accent-ink">
                      {item.timeOfDay}
                    </span>
                    <span
                      className={cn(
                        'text-[12.5px] truncate text-ink',
                        doneToday && 'line-through text-muted',
                      )}
                    >
                      {item.title}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                    <span className="rounded px-1.5 py-0.5 bg-groove">
                      {REPEAT_BADGE[item.repeat]}
                      {item.repeat === 'once' && item.date ? ` · ${item.date.slice(5)}` : ''}
                    </span>
                    {typeof item.snoozedUntilEpochMs === 'number' &&
                      item.snoozedUntilEpochMs > now.getTime() &&
                      !doneToday && (
                        <span className="rounded px-1.5 py-0.5 bg-selected text-accent-ink font-mono tabular-nums">
                          延后至{' '}
                          {`${String(new Date(item.snoozedUntilEpochMs).getHours()).padStart(2, '0')}:${String(
                            new Date(item.snoozedUntilEpochMs).getMinutes(),
                          ).padStart(2, '0')}`}
                        </span>
                      )}
                    {!relevant && <span>非今日日程</span>}
                    {item.remindWithVoice && (
                      <span className="inline-flex items-center gap-0.5 text-accent-ink">
                        <Volume2 className="w-2.5 h-2.5" strokeWidth={1.75} />
                        语音
                      </span>
                    )}
                    {doneToday && <span className="text-accent-ink">今日已完成</span>}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <IconButton
                    icon={Pencil}
                    label="编辑日程"
                    size="sm"
                    onClick={() => startEditing(item)}
                  />
                  <IconButton
                    icon={item.enabled ? Bell : BellOff}
                    label={item.enabled ? '暂停此提醒' : '启用此提醒'}
                    size="sm"
                    active={item.enabled}
                    onClick={() => void toggleScheduleEnabled(item.id)}
                  />
                  <IconButton
                    icon={Trash2}
                    label="删除日程"
                    size="sm"
                    onClick={() => void removeSchedule(item.id)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
