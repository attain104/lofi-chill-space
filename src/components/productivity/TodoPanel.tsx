import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Crosshair, Plus, RotateCcw } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { TODO_TITLE_MAX, useProductivityStore } from '../../store';
import { formatFocusDuration } from '../../utils/date';
import { WatercolorTomatoIcon } from '../TomatoIcons';
import { Button, cn } from '../ui';
import { TodoRow } from './TodoRow';

export function TodoPanel({ palette }: { palette: ThemePalette }) {
  const todos = useProductivityStore((s) => s.todos);
  const activeTodoId = useProductivityStore((s) => s.activeTodoId);
  const addTodo = useProductivityStore((s) => s.addTodo);
  const clearCompleted = useProductivityStore((s) => s.clearCompleted);
  const resetTodoFocus = useProductivityStore((s) => s.resetTodoFocus);

  const [draft, setDraft] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [autoBindNotice, setAutoBindNotice] = useState(false);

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
    const willAutoBind = activeTodoId === null;
    void addTodo(draft);
    setDraft('');
    if (willAutoBind) {
      setAutoBindNotice(true);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className={cn(
          'rounded-ctl border px-3 py-2.5 text-[11px] transition-colors',
          activeTodo ? 'border-accent bg-selected' : 'border-edge bg-bg/75',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-muted">
            <Crosshair className="w-3 h-3 text-accent-ink" strokeWidth={1.75} />
            当前专注任务
          </div>
          {activeTodo && (activeTodo.focusSec > 0 || (activeTodo.pomodoros ?? 0) > 0) && (
            <Button
              variant="danger"
              size="xs"
              leading={RotateCcw}
              onClick={() => void resetTodoFocus(activeTodo.id)}
              title="若曾因挂机误记超长时长，可点击归零此任务累计时长"
            >
              归零时长
            </Button>
          )}
        </div>
        <div
          className={cn(
            'mt-1 leading-snug',
            activeTodo ? 'text-[13px] truncate text-ink font-medium' : 'text-[11px] text-muted',
          )}
        >
          {activeTodo ? activeTodo.title : '未绑定 · 点击任务右侧准星，计时时长将记入该任务'}
        </div>
        {activeTodo && (
          <div className="mt-1 inline-flex items-center gap-1.5 font-mono tabular-nums text-muted">
            <span>已专注 {formatFocusDuration(activeTodo.focusSec)}</span>
            {(activeTodo.pomodoros ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5">
                · <WatercolorTomatoIcon state="ripe" size={13} /> × {activeTodo.pomodoros}
              </span>
            )}
          </div>
        )}
        {autoBindNotice && activeTodo && (
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-accent-ink">
            <span>已自动绑定至专注钟（点任务右侧准星可随时取消或切换）</span>
            <button
              type="button"
              onClick={() => setAutoBindNotice(false)}
              className="shrink-0 text-muted hover:text-ink transition-colors"
            >
              知道了
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-ctl border border-edge-strong bg-bg/75 px-3 py-2">
        <Plus className="w-3.5 h-3.5 shrink-0 text-muted" strokeWidth={1.75} />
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
          className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted/70"
          aria-label="新待办标题"
        />
      </div>

      {openTodos.length === 0 ? (
        <p className="py-4 text-center text-[11px] leading-relaxed text-muted">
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
        <div className="border-t border-edge pt-2">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="xs"
              leading={showCompleted ? ChevronDown : ChevronRight}
              onClick={() => setShowCompleted((v) => !v)}
              className="text-muted px-1"
            >
              已完成 {doneTodos.length}
            </Button>
            {showCompleted && (
              <Button
                variant="danger"
                size="xs"
                onClick={() => void clearCompleted()}
              >
                清空已完成
              </Button>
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
