import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3, Plus, Trash2 } from 'lucide-react';
import { DIARY_MOOD_META, SCENE_NAME_MAP } from '../../config/diaryMeta';
import type { ThemePalette } from '../../config/themes';
import {
  DIARY_CONTENT_MAX,
  FOCUS_LOG_NOTE_MAX,
  useProductivityStore,
  useSpaceStore,
} from '../../store';
import type { BuiltinBackgroundId, DiaryMood, SessionTrackingMode } from '../../types';
import {
  formatFocusDuration,
  formatRelativeTime,
  shiftDateKey,
  toLocalDateKey,
} from '../../utils/date';
import { Button, cn, IconButton } from '../ui';

const MODE_LABELS: Record<SessionTrackingMode, string> = {
  pomodoro: '番茄',
  stopwatch: '正计时',
  passive: '静默',
};

function formatHHMM(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function DiaryPanel({
  palette,
  dateKey,
  todayFocusSec,
  activeSceneId,
  weatherLabel,
  onDateChange,
}: {
  palette: ThemePalette;
  dateKey: string;
  todayFocusSec: number;
  activeSceneId: BuiltinBackgroundId;
  weatherLabel: string | null;
  onDateChange: (date: string) => void;
}) {
  void palette;
  const diaries = useProductivityStore((s) => s.diaries);
  const focusLogs = useProductivityStore((s) => s.focusLogs);
  const todos = useProductivityStore((s) => s.todos);
  const activeTodoId = useProductivityStore((s) => s.activeTodoId);
  const saveDiary = useProductivityStore((s) => s.saveDiary);
  const removeDiary = useProductivityStore((s) => s.removeDiary);
  const addFocusLog = useProductivityStore((s) => s.addFocusLog);
  const removeFocusLog = useProductivityStore((s) => s.removeFocusLog);
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');

  const [quickLogDraft, setQuickLogDraft] = useState('');

  const todayKey = toLocalDateKey();
  const isToday = dateKey === todayKey;
  const entry = diaries.find((d) => d.date === dateKey);

  const dayLogs = useMemo(
    () =>
      focusLogs
        .filter((log) => log.date === dateKey)
        .sort((a, b) => a.createdAt - b.createdAt),
    [focusLogs, dateKey],
  );

  const mood: DiaryMood = entry?.mood ?? 'calm';
  const content = entry?.content ?? '';
  const displayFocusSec = isToday ? todayFocusSec : (entry?.focusSecSnapshot ?? 0);
  const displayScene = entry?.sceneId ?? activeSceneId;

  const handleMoodSelect = (nextMood: DiaryMood) => {
    saveDiary(
      dateKey,
      {
        mood: nextMood,
        content,
        focusSecSnapshot: displayFocusSec,
        sceneId: isToday ? activeSceneId : displayScene,
        weatherLabel: isToday ? (weatherLabel ?? undefined) : entry?.weatherLabel,
      },
      true,
    );
  };

  const handleContentChange = (nextContent: string) => {
    saveDiary(dateKey, {
      mood,
      content: nextContent,
      focusSecSnapshot: displayFocusSec,
      sceneId: isToday ? activeSceneId : displayScene,
      weatherLabel: isToday ? (weatherLabel ?? undefined) : entry?.weatherLabel,
    });
  };

  const handleQuickLogSubmit = () => {
    const trimmed = quickLogDraft.trim();
    if (!trimmed) return;
    const activeTodo = activeTodoId ? todos.find((t) => t.id === activeTodoId) : undefined;
    void addFocusLog({
      date: dateKey,
      durationSec: 0,
      mode: 'pomodoro',
      note: trimmed,
      linkedTodoId: isToday ? activeTodo?.id : undefined,
      linkedTodoTitle: isToday ? activeTodo?.title : undefined,
      sceneId: isToday ? activeSceneId : displayScene,
      companionPack,
    });
    setQuickLogDraft('');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Date Navigation Strip */}
      <div className="flex items-center justify-between rounded-ctl border border-edge bg-bg/75 px-1.5 py-1">
        <IconButton
          icon={ChevronLeft}
          label="前一天"
          size="sm"
          onClick={() => onDateChange(shiftDateKey(dateKey, -1))}
        />

        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-mono font-medium tabular-nums text-ink">{dateKey}</span>
          {isToday ? (
            <span className="rounded px-1.5 py-0.5 text-[10px] bg-selected text-accent-ink">
              今天
            </span>
          ) : (
            <Button variant="tonal" size="xs" onClick={() => onDateChange(todayKey)}>
              回到今天
            </Button>
          )}
        </div>

        <IconButton
          icon={ChevronRight}
          label="后一天"
          size="sm"
          disabled={dateKey >= todayKey}
          onClick={() => onDateChange(shiftDateKey(dateKey, 1))}
        />
      </div>

      {/* Daily Focus Logs (今日专注流水) */}
      <section className="rounded-ctl border border-edge bg-bg/75 p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <Clock3 className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            {isToday ? '今日专注流水' : '当日专注流水'}
          </span>
          <span className="font-mono text-[10px] tabular-nums text-muted">
            {dayLogs.length > 0 ? `${dayLogs.length} 条记录` : '番茄收尾自动汇总'}
          </span>
        </div>

        {dayLogs.length > 0 ? (
          <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
            {dayLogs.map((log) => (
              <li
                key={log.id}
                className="group rounded-ctl border border-edge/80 bg-surface/75 px-2.5 py-1.5 flex items-start justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                    <span className="font-mono tabular-nums text-accent-ink">
                      {formatHHMM(log.createdAt)}
                    </span>
                    <span className="rounded px-1 py-0.25 bg-groove">
                      {MODE_LABELS[log.mode]}
                      {log.durationSec > 0 ? ` · ${formatFocusDuration(log.durationSec)}` : ''}
                    </span>
                    {log.linkedTodoTitle && (
                      <span className="truncate max-w-[120px] text-ink/80">
                        #{log.linkedTodoTitle}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] leading-snug text-ink break-words">
                    {log.note || '完成一轮专注推进'}
                  </p>
                </div>

                <IconButton
                  icon={Trash2}
                  label="删除该条流水"
                  size="sm"
                  onClick={() => void removeFocusLog(log.id)}
                  className="opacity-60 group-hover:opacity-100 shrink-0"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted">
            完成一轮番茄钟后随手写一句进度，会按时间顺序收纳在这里。
          </p>
        )}

        <div className="flex items-center gap-1.5 pt-1 border-t border-edge">
          <Plus className="w-3 h-3 shrink-0 text-muted" strokeWidth={1.75} />
          <input
            value={quickLogDraft}
            maxLength={FOCUS_LOG_NOTE_MAX}
            onChange={(e) => setQuickLogDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleQuickLogSubmit();
              }
            }}
            placeholder="随手记一条专注进展，回车收录"
            className="min-w-0 flex-1 bg-transparent text-[11.5px] text-ink outline-none placeholder:text-muted/70"
            aria-label="新增一条专注流水"
          />
          {quickLogDraft.trim() && (
            <Button variant="tonal" size="xs" onClick={handleQuickLogSubmit}>
              记下
            </Button>
          )}
        </div>
      </section>

      {/* Mood Selector */}
      <div className="grid grid-cols-5 gap-1">
        {(Object.keys(DIARY_MOOD_META) as DiaryMood[]).map((m) => {
          const meta = DIARY_MOOD_META[m];
          const active = mood === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => handleMoodSelect(m)}
              className={cn(
                'cs-tactile-press flex flex-col items-center gap-0.5 rounded-ctl border py-1.5 text-[10.5px] transition-colors',
                active
                  ? 'border-accent bg-selected text-ink font-medium'
                  : 'border-edge bg-transparent text-muted hover:bg-hover hover:text-ink',
              )}
            >
              <span className="text-xs leading-none">{meta.glyph}</span>
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Stationery Journal Editor Card */}
      <div className="rounded-ctl border border-edge bg-bg/75 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] pb-1.5 border-b border-edge text-muted">
          <span>
            {SCENE_NAME_MAP[displayScene]}
            {(entry?.weatherLabel ?? (isToday ? weatherLabel : null))
              ? ` · ${entry?.weatherLabel ?? weatherLabel}`
              : ''}
          </span>
          {displayFocusSec > 0 && (
            <span className="font-mono tabular-nums">
              专注 {formatFocusDuration(displayFocusSec)}
            </span>
          )}
        </div>

        <textarea
          value={content}
          maxLength={DIARY_CONTENT_MAX}
          onChange={(e) => handleContentChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
          }}
          rows={5}
          placeholder="写下今天窗前的点滴、完成的进度，或是此刻的心情…"
          className="block w-full resize-y bg-transparent font-serif text-[13px] leading-[1.8] tracking-[0.015em] text-ink outline-none placeholder:text-muted/70"
          aria-label="当日窗前日记"
        />

        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>
            {entry ? `已保存 · ${formatRelativeTime(entry.updatedAt)}` : '输入即自动保存在本地'}
          </span>
          {entry && (
            <Button
              variant="danger"
              size="xs"
              leading={Trash2}
              onClick={() => void removeDiary(dateKey)}
              title="删除该日日记"
            >
              删除
            </Button>
          )}
        </div>
      </div>

      {/* Recent Diary Entries Archive */}
      {diaries.length > 0 && (
        <div className="pt-2 border-t border-edge space-y-1.5">
          <div className="text-[11px] text-muted">过往窗前日记（共 {diaries.length} 篇）</div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
            {diaries.slice(0, 14).map((d) => {
              const active = d.date === dateKey;
              const moodInfo = DIARY_MOOD_META[d.mood] ?? DIARY_MOOD_META.calm;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => onDateChange(d.date)}
                  className={cn(
                    'w-full text-left rounded-ctl border px-2.5 py-1.5 transition-colors hover:bg-hover',
                    active ? 'border-accent bg-selected' : 'border-edge bg-transparent',
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-mono tabular-nums text-ink">{d.date}</span>
                    <span className="text-accent-ink">
                      {moodInfo.glyph} {moodInfo.label}
                    </span>
                  </div>
                  <p className="text-[11.5px] truncate mt-0.5 text-muted">
                    {d.content.trim() || '（仅记录了当日心情）'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
