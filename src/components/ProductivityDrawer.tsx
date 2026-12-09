import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  BookOpenText,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  ListTodo,
  NotebookPen,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import {
  DIARY_CONTENT_MAX,
  MEMO_CONTENT_MAX,
  TODO_TITLE_MAX,
  useProductivityStore,
} from '../store';
import type { BuiltinBackgroundId, DiaryMood, MemoNote, TodoItem } from '../types';
import { WatercolorTomatoIcon } from './TomatoIcons';

export type ProductivityTab = 'todos' | 'memos' | 'diary';

interface ProductivityDrawerProps {
  palette: ThemePalette;
  isIdle: boolean;
  tab: ProductivityTab;
  diaryDate: string;
  todayFocusSec?: number;
  activeSceneId?: BuiltinBackgroundId;
  weatherLabel?: string | null;
  onTabChange: (tab: ProductivityTab) => void;
  onDiaryDateChange: (date: string) => void;
  onClose: () => void;
}

export const DIARY_MOOD_META: Record<DiaryMood, { label: string; glyph: string }> = {
  calm: { label: '宁静', glyph: '☁' },
  focused: { label: '心流', glyph: '✦' },
  warm: { label: '温暖', glyph: '☀' },
  inspired: { label: '灵感', glyph: '✧' },
  tired: { label: '微倦', glyph: '☾' },
};

const SCENE_NAME_MAP: Record<BuiltinBackgroundId, string> = {
  none: '纯色静室',
  'window-rain': '窗畔细雨',
  'misty-hills': '薄雾远山',
  'bamboo-courtyard': '静竹庭院',
  'starlit-horizon': '暮夜星野',
  'sakura-dusk': '樱吹暮色',
  'hearth-cabin': '冬夜暖炉',
};

export function toLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

export function formatFocusDuration(sec: number): string {
  if (sec <= 0) return '0 分';
  const totalMin = Math.floor(sec / 60);
  if (totalMin < 1) return '<1 分';
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return hours > 0 ? `${hours} 时 ${String(mins).padStart(2, '0')} 分` : `${mins} 分`;
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  const d = new Date(ts);
  const now = new Date();
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.toDateString() === now.toDateString()) return `今天 ${hhmm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hhmm}`;
}

export function ProductivityDrawer({
  palette,
  isIdle,
  tab,
  diaryDate,
  todayFocusSec = 0,
  activeSceneId = 'window-rain',
  weatherLabel = null,
  onTabChange,
  onDiaryDateChange,
  onClose,
}: ProductivityDrawerProps) {
  const todos = useProductivityStore((s) => s.todos);
  const memos = useProductivityStore((s) => s.memos);
  const diaries = useProductivityStore((s) => s.diaries);

  const openCount = useMemo(() => todos.filter((t) => !t.completed).length, [todos]);

  return (
    <aside
      role="complementary"
      aria-label="待办清单、随手便签与窗前日记"
      className={`cs-panel-enter cs-washi-card fixed top-16 right-4 sm:right-6 z-[25] flex w-[21.5rem] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border backdrop-blur-xl transition-opacity duration-700 select-text ${
        isIdle ? 'opacity-0 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
      }`}
      style={{
        maxHeight: 'calc(100vh - 11.5rem)',
        backgroundColor: `${palette.surface}eb`,
        borderColor: palette.border,
        color: palette.ink,
      }}
    >
      {/* Header + 3 tabs */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div
          className="inline-flex rounded-lg border p-0.5 text-xs"
          style={{ borderColor: palette.border, backgroundColor: palette.bg }}
          role="tablist"
        >
          {(
            [
              { id: 'todos', label: '待办', icon: ListTodo, count: openCount },
              { id: 'memos', label: '便签', icon: StickyNote, count: memos.length },
              { id: 'diary', label: '日记', icon: BookOpenText, count: diaries.length },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(item.id)}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-serif tracking-wide transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? palette.surface : 'transparent',
                  color: active ? palette.ink : palette.muted,
                  boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: active ? palette.accent : undefined }}
                />
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span className="font-mono text-[10px] tabular-nums opacity-70">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/5 transition-all"
          title="收起（Esc）"
          aria-label="收起抽屉"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {tab === 'todos' ? (
          <TodoPanel palette={palette} />
        ) : tab === 'memos' ? (
          <MemoPanel palette={palette} />
        ) : (
          <DiaryPanel
            palette={palette}
            dateKey={diaryDate}
            todayFocusSec={todayFocusSec}
            activeSceneId={activeSceneId}
            weatherLabel={weatherLabel}
            onDateChange={onDiaryDateChange}
          />
        )}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* To-Do                                                               */
/* ------------------------------------------------------------------ */

function TodoPanel({ palette }: { palette: ThemePalette }) {
  const todos = useProductivityStore((s) => s.todos);
  const activeTodoId = useProductivityStore((s) => s.activeTodoId);
  const addTodo = useProductivityStore((s) => s.addTodo);
  const clearCompleted = useProductivityStore((s) => s.clearCompleted);
  const resetTodoFocus = useProductivityStore((s) => s.resetTodoFocus);

  const [draft, setDraft] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  const openTodos = useMemo(() => todos.filter((t) => !t.completed), [todos]);
  const doneTodos = useMemo(
    () =>
      todos
        .filter((t) => t.completed)
        .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)),
    [todos],
  );
  const activeTodo = openTodos.find((t) => t.id === activeTodoId) ?? null;

  const submit = () => {
    if (!draft.trim()) return;
    void addTodo(draft);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className="rounded-xl border px-3 py-2.5 text-[11px]"
        style={{
          borderColor: activeTodo ? palette.accent : palette.border,
          backgroundColor: activeTodo ? `${palette.accent}14` : palette.bg,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" style={{ color: palette.muted }}>
            <Crosshair className="w-3 h-3" style={{ color: palette.accent }} />
            当前专注任务
          </div>
          {activeTodo && (activeTodo.focusSec > 0 || (activeTodo.pomodoros ?? 0) > 0) && (
            <button
              type="button"
              onClick={() => void resetTodoFocus(activeTodo.id)}
              className="inline-flex items-center gap-0.5 text-[10px] opacity-65 hover:opacity-100 transition-opacity"
              style={{ color: palette.muted }}
              title="若曾因挂机误记超长时长，可点击归零此任务累计时长"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              归零时长
            </button>
          )}
        </div>
        <div
          className={`mt-1 leading-snug ${activeTodo ? 'text-[13px] truncate' : 'text-[11px]'}`}
          style={{ color: activeTodo ? palette.ink : palette.muted }}
        >
          {activeTodo ? activeTodo.title : '未绑定 · 点击任务右侧准星，计时时长将记入该任务'}
        </div>
        {activeTodo && (
          <div
            className="mt-1 inline-flex items-center gap-1.5 font-mono tabular-nums"
            style={{ color: palette.muted }}
          >
            <span>已专注 {formatFocusDuration(activeTodo.focusSec)}</span>
            {(activeTodo.pomodoros ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5">
                · <WatercolorTomatoIcon state="ripe" size={13} /> × {activeTodo.pomodoros}
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className="flex items-center gap-2 rounded-xl border px-3 py-2"
        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
      >
        <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: palette.muted }} />
        <input
          value={draft}
          maxLength={TODO_TITLE_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="添加今日待办，回车保存"
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:opacity-50"
          style={{ color: palette.ink }}
          aria-label="新待办标题"
        />
      </div>

      {openTodos.length === 0 ? (
        <p className="py-4 text-center text-[11px] leading-relaxed" style={{ color: palette.muted }}>
          {doneTodos.length > 0
            ? '今日待办全部完成，泡杯茶，听会儿雨吧。'
            : '还没有待办。写下一件小事，从这里开始。'}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {openTodos.map((todo) => (
            <TodoRow
              key={todo.id}
              todo={todo}
              active={todo.id === activeTodoId}
              palette={palette}
            />
          ))}
        </ul>
      )}

      {doneTodos.length > 0 && (
        <div className="border-t pt-2" style={{ borderColor: palette.border }}>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowCompleted((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] hover:opacity-80"
              style={{ color: palette.muted }}
            >
              {showCompleted ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              已完成 {doneTodos.length}
            </button>
            {showCompleted && (
              <button
                type="button"
                onClick={() => void clearCompleted()}
                className="text-[11px] hover:opacity-80"
                style={{ color: palette.muted }}
              >
                清空已完成
              </button>
            )}
          </div>
          {showCompleted && (
            <ul className="mt-1.5 flex flex-col gap-1">
              {doneTodos.map((todo) => (
                <TodoRow key={todo.id} todo={todo} active={false} palette={palette} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function TodoRow({
  todo,
  active,
  palette,
}: {
  todo: TodoItem;
  active: boolean;
  palette: ThemePalette;
}) {
  const toggleTodo = useProductivityStore((s) => s.toggleTodo);
  const renameTodo = useProductivityStore((s) => s.renameTodo);
  const removeTodo = useProductivityStore((s) => s.removeTodo);
  const resetTodoFocus = useProductivityStore((s) => s.resetTodoFocus);
  const setActiveTodo = useProductivityStore((s) => s.setActiveTodo);

  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(todo.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    void renameTodo(todo.id, editValue);
  };

  const onEditKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setEditValue(todo.title);
      setEditing(false);
    }
  };

  const pomodoros = todo.pomodoros ?? 0;

  return (
    <li
      className="group flex items-start gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-black/5"
      style={{ backgroundColor: active ? `${palette.accent}12` : undefined }}
    >
      <button
        type="button"
        onClick={() => void toggleTodo(todo.id)}
        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors"
        style={{
          borderColor: todo.completed ? palette.accent : palette.muted,
          backgroundColor: todo.completed ? palette.accent : 'transparent',
        }}
        aria-label={todo.completed ? '标记为未完成' : '标记为完成'}
      >
        {todo.completed && <Check className="h-3 w-3" style={{ color: palette.surface }} />}
      </button>

      <div className="min-w-0 flex-1">
        {editing ? (
          <input
            ref={inputRef}
            value={editValue}
            maxLength={TODO_TITLE_MAX}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={commit}
            onKeyDown={onEditKey}
            className="w-full rounded border bg-transparent px-1 text-[13px] outline-none"
            style={{ borderColor: palette.accent, color: palette.ink }}
            aria-label="编辑待办标题"
          />
        ) : (
          <button
            type="button"
            onDoubleClick={() => {
              if (todo.completed) return;
              setEditValue(todo.title);
              setEditing(true);
            }}
            className={`block w-full text-left text-[13px] leading-snug break-words ${
              todo.completed ? 'line-through opacity-50' : ''
            }`}
            title={todo.completed ? undefined : '双击编辑'}
          >
            {todo.title}
          </button>
        )}
        {(todo.focusSec >= 60 || pomodoros > 0) && (
          <div
            className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] tabular-nums"
            style={{ color: palette.muted }}
          >
            <span>{formatFocusDuration(todo.focusSec)}</span>
            {pomodoros > 0 && (
              <span className="inline-flex items-center gap-0.5">
                · <WatercolorTomatoIcon state="ripe" size={12} /> × {pomodoros}
              </span>
            )}
          </div>
        )}
      </div>

      <div
        className={`flex shrink-0 items-center gap-0.5 transition-opacity ${
          active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
        }`}
      >
        {!todo.completed && (
          <button
            type="button"
            onClick={() => void setActiveTodo(active ? null : todo.id)}
            className="rounded p-1 hover:bg-black/5"
            title={active ? '取消绑定专注' : '设为当前专注任务'}
            aria-label={active ? '取消绑定专注' : '设为当前专注任务'}
            style={{ color: active ? palette.accent : palette.muted }}
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
        )}
        {(todo.focusSec > 0 || pomodoros > 0) && (
          <button
            type="button"
            onClick={() => void resetTodoFocus(todo.id)}
            className="rounded p-1 hover:bg-black/5"
            title="归零此任务专注时长"
            aria-label="归零此任务专注时长"
            style={{ color: palette.muted }}
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void removeTodo(todo.id)}
          className="rounded p-1 hover:bg-black/5"
          title="删除"
          aria-label="删除待办"
          style={{ color: palette.muted }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Memo                                                                */
/* ------------------------------------------------------------------ */

function MemoPanel({ palette }: { palette: ThemePalette }) {
  const memos = useProductivityStore((s) => s.memos);
  const addMemo = useProductivityStore((s) => s.addMemo);
  const [focusId, setFocusId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={() => setFocusId(addMemo())}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed py-2 text-xs transition-colors hover:bg-black/5"
        style={{ borderColor: palette.border, color: palette.muted }}
      >
        <NotebookPen className="h-3.5 w-3.5" style={{ color: palette.accent }} />
        新便签
      </button>

      {memos.length === 0 ? (
        <p className="py-4 text-center text-[11px] leading-relaxed" style={{ color: palette.muted }}>
          灵感、草稿、琐事，都可以先放在这里。
          <br />
          内容会实时保存在本地。
        </p>
      ) : (
        memos.map((memo) => (
          <MemoCard
            key={memo.id}
            memo={memo}
            palette={palette}
            autoFocus={memo.id === focusId}
          />
        ))
      )}
    </div>
  );
}

function MemoCard({
  memo,
  palette,
  autoFocus,
}: {
  memo: MemoNote;
  palette: ThemePalette;
  autoFocus: boolean;
}) {
  const updateMemo = useProductivityStore((s) => s.updateMemo);
  const toggleMemoPin = useProductivityStore((s) => s.toggleMemoPin);
  const removeMemo = useProductivityStore((s) => s.removeMemo);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [memo.content]);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  return (
    <div
      className="group rounded-xl border px-3 pt-2.5 pb-2"
      style={{
        borderColor: memo.pinned ? palette.accent : palette.border,
        backgroundColor: palette.bg,
      }}
    >
      <textarea
        ref={textareaRef}
        value={memo.content}
        maxLength={MEMO_CONTENT_MAX}
        onChange={(e) => updateMemo(memo.id, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
        }}
        rows={2}
        placeholder="写点什么…"
        className="block w-full resize-none bg-transparent text-[13px] leading-relaxed outline-none placeholder:opacity-50"
        style={{ color: palette.ink }}
        aria-label="便签内容"
      />
      <div className="mt-1 flex items-center justify-between">
        <span className="text-[10px]" style={{ color: palette.muted }}>
          {formatRelativeTime(memo.updatedAt)}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => toggleMemoPin(memo.id)}
            className={`rounded p-1 hover:bg-black/5 transition-opacity ${
              memo.pinned
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
            title={memo.pinned ? '取消置顶' : '置顶'}
            aria-label={memo.pinned ? '取消置顶' : '置顶'}
            style={{ color: memo.pinned ? palette.accent : palette.muted }}
          >
            {memo.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void removeMemo(memo.id)}
            className="rounded p-1 hover:bg-black/5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
            title="删除便签"
            aria-label="删除便签"
            style={{ color: palette.muted }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Diary                                                               */
/* ------------------------------------------------------------------ */

function DiaryPanel({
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
  const diaries = useProductivityStore((s) => s.diaries);
  const saveDiary = useProductivityStore((s) => s.saveDiary);
  const removeDiary = useProductivityStore((s) => s.removeDiary);

  const todayKey = toLocalDateKey();
  const isToday = dateKey === todayKey;
  const entry = diaries.find((d) => d.date === dateKey);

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

  return (
    <div className="flex flex-col gap-3">
      {/* Date Navigation Strip */}
      <div
        className="flex items-center justify-between rounded-xl border px-2 py-1.5"
        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
      >
        <button
          type="button"
          onClick={() => onDateChange(shiftDateKey(dateKey, -1))}
          className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5"
          title="前一天"
          aria-label="前一天"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-mono font-medium tabular-nums">{dateKey}</span>
          {isToday ? (
            <span
              className="rounded px-1.5 py-0.5 text-[10px]"
              style={{ backgroundColor: `${palette.accent}22`, color: palette.accent }}
            >
              今天
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onDateChange(todayKey)}
              className="rounded px-1.5 py-0.5 text-[10px] hover:opacity-80"
              style={{ backgroundColor: `${palette.accent}18`, color: palette.accent }}
            >
              回到今天
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={dateKey >= todayKey}
          onClick={() => onDateChange(shiftDateKey(dateKey, 1))}
          className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 disabled:opacity-25 disabled:cursor-not-allowed"
          title="后一天"
          aria-label="后一天"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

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
              className="flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-[10.5px] transition-colors"
              style={{
                borderColor: active ? palette.accent : palette.border,
                backgroundColor: active ? `${palette.accent}18` : 'transparent',
                color: active ? palette.ink : palette.muted,
              }}
            >
              <span className="text-xs leading-none">{meta.glyph}</span>
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Stationery Journal Editor Card */}
      <div
        className="rounded-xl border p-3 space-y-2"
        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-1 text-[10px] pb-1.5 border-b"
          style={{ borderColor: palette.border, color: palette.muted }}
        >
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
          rows={6}
          placeholder="写下今天窗前的点滴、完成的进度，或是此刻的心情…"
          className="block w-full resize-y bg-transparent font-serif text-[13px] leading-[1.8] tracking-[0.015em] outline-none placeholder:opacity-50"
          style={{ color: palette.ink }}
          aria-label="当日窗前日记"
        />

        <div className="flex items-center justify-between text-[10px]" style={{ color: palette.muted }}>
          <span>
            {entry ? `已保存 · ${formatRelativeTime(entry.updatedAt)}` : '输入即自动保存在本地'}
          </span>
          {entry && (
            <button
              type="button"
              onClick={() => void removeDiary(dateKey)}
              className="inline-flex items-center gap-0.5 opacity-65 hover:opacity-100"
              title="删除该日日记"
            >
              <Trash2 className="w-3 h-3" />
              删除
            </button>
          )}
        </div>
      </div>

      {/* Recent Diary Entries Archive */}
      {diaries.length > 0 && (
        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.muted }}>
            过往窗前日记（共 {diaries.length} 篇）
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
            {diaries.slice(0, 14).map((d) => {
              const active = d.date === dateKey;
              const moodInfo = DIARY_MOOD_META[d.mood] ?? DIARY_MOOD_META.calm;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => onDateChange(d.date)}
                  className="w-full text-left rounded-lg border px-2.5 py-1.5 transition-colors hover:bg-black/5"
                  style={{
                    borderColor: active ? palette.accent : palette.border,
                    backgroundColor: active ? `${palette.accent}14` : 'transparent',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-mono tabular-nums">{d.date}</span>
                    <span style={{ color: palette.accent }}>
                      {moodInfo.glyph} {moodInfo.label}
                    </span>
                  </div>
                  <p className="text-[11.5px] truncate mt-0.5" style={{ color: palette.muted }}>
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
