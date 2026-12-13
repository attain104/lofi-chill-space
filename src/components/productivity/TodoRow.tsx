import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, Crosshair, RotateCcw, Trash2 } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { TODO_TITLE_MAX, useProductivityStore } from '../../store';
import type { TodoItem } from '../../types';
import { formatFocusDuration } from '../../utils/date';
import { WatercolorTomatoIcon } from '../TomatoIcons';

export function TodoRow({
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
