import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  creditTodoFocus,
  deleteMemo,
  deleteTodo,
  deleteTodos,
  listMemos,
  listTodos,
  upsertMemo,
  upsertTodo,
} from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import type { MemoNote, TodoItem } from '../types';

/** Flush accumulated focus seconds to IndexedDB once this many seconds are pending. */
const FOCUS_FLUSH_THRESHOLD_SEC = 15;
const MEMO_SAVE_DEBOUNCE_MS = 450;
export const TODO_TITLE_MAX = 120;
export const MEMO_CONTENT_MAX = 4000;

const memoSaveTimers = new Map<string, number>();

interface ProductivityStoreState {
  loaded: boolean;
  todos: TodoItem[];
  memos: MemoNote[];
  activeTodoId: string | null;
  /** Seconds credited in memory but not yet persisted */
  pendingFocusSec: number;
  pendingTodoId: string | null;

  load: () => Promise<void>;

  addTodo: (title: string) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  renameTodo: (id: string, title: string) => Promise<void>;
  removeTodo: (id: string) => Promise<void>;
  clearCompleted: () => Promise<void>;
  setActiveTodo: (id: string | null) => Promise<void>;

  creditFocus: (sec?: number) => void;
  creditPomodoro: () => Promise<void>;
  flushFocus: () => Promise<void>;

  addMemo: (content?: string) => string;
  updateMemo: (id: string, content: string) => void;
  toggleMemoPin: (id: string) => void;
  removeMemo: (id: string) => Promise<void>;
  flushMemos: () => Promise<void>;
}

export function sortMemos(memos: MemoNote[]): MemoNote[] {
  return [...memos].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

function scheduleMemoSave(memo: MemoNote): void {
  const prev = memoSaveTimers.get(memo.id);
  if (prev !== undefined) window.clearTimeout(prev);
  const timerId = window.setTimeout(() => {
    memoSaveTimers.delete(memo.id);
    void upsertMemo(memo);
  }, MEMO_SAVE_DEBOUNCE_MS);
  memoSaveTimers.set(memo.id, timerId);
}

export const useProductivityStore = create<ProductivityStoreState>()(
  persist(
    (set, get) => ({
      loaded: false,
      todos: [],
      memos: [],
      activeTodoId: null,
      pendingFocusSec: 0,
      pendingTodoId: null,

      load: async () => {
        const [todos, memos] = await Promise.all([listTodos(), listMemos()]);
        const { activeTodoId } = get();
        const activeStillValid =
          activeTodoId !== null && todos.some((t) => t.id === activeTodoId && !t.completed);
        const nextActive = activeStillValid ? activeTodoId : null;
        sessionTracker.setLinkedTodoId(nextActive);
        set({ todos, memos: sortMemos(memos), activeTodoId: nextActive, loaded: true });
      },

      addTodo: async (rawTitle) => {
        const title = rawTitle.trim().slice(0, TODO_TITLE_MAX);
        if (!title) return;
        const todo: TodoItem = {
          id: crypto.randomUUID(),
          title,
          completed: false,
          focusSec: 0,
          pomodoros: 0,
          createdAt: Date.now(),
        };
        set((s) => ({ todos: [...s.todos, todo] }));
        await upsertTodo(todo);
        // Auto-focus the first task when nothing is selected yet
        if (get().activeTodoId === null) {
          await get().setActiveTodo(todo.id);
        }
      },

      toggleTodo: async (id) => {
        const target = get().todos.find((t) => t.id === id);
        if (!target) return;
        await get().flushFocus();

        const fresh = get().todos.find((t) => t.id === id) ?? target;
        const completed = !fresh.completed;
        const updated: TodoItem = {
          ...fresh,
          completed,
          completedAt: completed ? Date.now() : undefined,
        };
        set((s) => ({ todos: s.todos.map((t) => (t.id === id ? updated : t)) }));
        await upsertTodo(updated);

        if (completed && get().activeTodoId === id) {
          await get().setActiveTodo(null);
        }
      },

      renameTodo: async (id, rawTitle) => {
        const title = rawTitle.trim().slice(0, TODO_TITLE_MAX);
        const target = get().todos.find((t) => t.id === id);
        if (!target || !title || title === target.title) return;
        const updated: TodoItem = { ...target, title };
        set((s) => ({ todos: s.todos.map((t) => (t.id === id ? updated : t)) }));
        await upsertTodo(updated);
      },

      removeTodo: async (id) => {
        if (get().pendingTodoId === id) {
          set({ pendingFocusSec: 0, pendingTodoId: null });
        }
        if (get().activeTodoId === id) {
          await get().setActiveTodo(null);
        }
        set((s) => ({ todos: s.todos.filter((t) => t.id !== id) }));
        await deleteTodo(id);
      },

      clearCompleted: async () => {
        const ids = get()
          .todos.filter((t) => t.completed)
          .map((t) => t.id);
        if (ids.length === 0) return;
        set((s) => ({ todos: s.todos.filter((t) => !t.completed) }));
        await deleteTodos(ids);
      },

      setActiveTodo: async (id) => {
        if (get().activeTodoId === id) return;
        await get().flushFocus();
        sessionTracker.setLinkedTodoId(id);
        set({ activeTodoId: id });
      },

      creditFocus: (sec = 1) => {
        const { activeTodoId, pendingTodoId, pendingFocusSec } = get();
        if (!activeTodoId || sec <= 0) return;

        // Active task switched without a flush: start a fresh pending bucket
        const nextPending = pendingTodoId === activeTodoId ? pendingFocusSec + sec : sec;
        if (pendingTodoId && pendingTodoId !== activeTodoId && pendingFocusSec > 0) {
          void creditTodoFocus(pendingTodoId, pendingFocusSec);
        }

        set((s) => ({
          pendingTodoId: activeTodoId,
          pendingFocusSec: nextPending,
          todos: s.todos.map((t) =>
            t.id === activeTodoId ? { ...t, focusSec: t.focusSec + sec } : t,
          ),
        }));

        if (nextPending >= FOCUS_FLUSH_THRESHOLD_SEC) {
          void get().flushFocus();
        }
      },

      creditPomodoro: async () => {
        const { activeTodoId } = get();
        if (!activeTodoId) return;
        set((s) => ({
          todos: s.todos.map((t) =>
            t.id === activeTodoId ? { ...t, pomodoros: (t.pomodoros ?? 0) + 1 } : t,
          ),
        }));
        await creditTodoFocus(activeTodoId, 0, 1);
      },

      flushFocus: async () => {
        const { pendingTodoId, pendingFocusSec } = get();
        if (!pendingTodoId || pendingFocusSec <= 0) return;
        set({ pendingFocusSec: 0, pendingTodoId: null });
        await creditTodoFocus(pendingTodoId, pendingFocusSec);
      },

      addMemo: (content = '') => {
        const now = Date.now();
        const memo: MemoNote = {
          id: crypto.randomUUID(),
          content: content.slice(0, MEMO_CONTENT_MAX),
          pinned: false,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ memos: sortMemos([memo, ...s.memos]) }));
        void upsertMemo(memo);
        return memo.id;
      },

      updateMemo: (id, rawContent) => {
        const target = get().memos.find((m) => m.id === id);
        if (!target) return;
        const content = rawContent.slice(0, MEMO_CONTENT_MAX);
        if (content === target.content) return;
        const updated: MemoNote = { ...target, content, updatedAt: Date.now() };
        // Keep list order stable while typing; re-sort happens on pin / reload
        set((s) => ({ memos: s.memos.map((m) => (m.id === id ? updated : m)) }));
        scheduleMemoSave(updated);
      },

      toggleMemoPin: (id) => {
        const target = get().memos.find((m) => m.id === id);
        if (!target) return;
        const updated: MemoNote = { ...target, pinned: !target.pinned };
        set((s) => ({ memos: sortMemos(s.memos.map((m) => (m.id === id ? updated : m))) }));
        scheduleMemoSave(updated);
      },

      removeMemo: async (id) => {
        const timerId = memoSaveTimers.get(id);
        if (timerId !== undefined) {
          window.clearTimeout(timerId);
          memoSaveTimers.delete(id);
        }
        set((s) => ({ memos: s.memos.filter((m) => m.id !== id) }));
        await deleteMemo(id);
      },

      flushMemos: async () => {
        const pendingIds = [...memoSaveTimers.keys()];
        for (const id of pendingIds) {
          const timerId = memoSaveTimers.get(id);
          if (timerId !== undefined) window.clearTimeout(timerId);
          memoSaveTimers.delete(id);
        }
        const { memos } = get();
        await Promise.all(
          pendingIds
            .map((id) => memos.find((m) => m.id === id))
            .filter((m): m is MemoNote => Boolean(m))
            .map((m) => upsertMemo(m)),
        );
      },
    }),
    {
      name: 'chillspace-productivity',
      partialize: (state) => ({ activeTodoId: state.activeTodoId }),
    },
  ),
);
