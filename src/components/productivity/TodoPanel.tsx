import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Crosshair, Plus, RotateCcw } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { TODO_TITLE_MAX, useProductivityStore } from '../../store';
import { formatFocusDuration } from '../../utils/date';
import { WatercolorTomatoIcon } from '../TomatoIcons';
import { TodoRow } from './TodoRow';

export function TodoPanel({ palette }: { palette: ThemePalette }) {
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
