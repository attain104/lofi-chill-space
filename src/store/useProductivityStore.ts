import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  creditTodoFocus,
  deleteDiary,
  deleteMemo,
  deleteTodo,
  deleteTodos,
  listDiaries,
  listMemos,
  listTodos,
  resetTodoFocusInDb,
  upsertDiary,
  upsertMemo,
  upsertTodo,
} from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import type { BuiltinBackgroundId, DiaryEntry, DiaryMood, MemoNote, TodoItem } from '../types';

/** Flush accumulated focus seconds to IndexedDB once this many seconds are pending. */
const FOCUS_FLUSH_THRESHOLD_SEC = 15;
const MEMO_SAVE_DEBOUNCE_MS = 450;
const DIARY_SAVE_DEBOUNCE_MS = 450;
export const TODO_TITLE_MAX = 120;
export const MEMO_CONTENT_MAX = 4000;
export const DIARY_CONTENT_MAX = 6000;

const memoSaveTimers = new Map<string, number>();
const diarySaveTimers = new Map<string, number>();

interface ProductivityStoreState {
  loaded: boolean;
  todos: TodoItem[];
  memos: MemoNote[];
  diaries: DiaryEntry[];
  activeTodoId: string | null;
  /** Seconds credited in memory but not yet persisted */
  pendingFocusSec: number;
  pendingTodoId: string | null;

  load: () => Promise<void>;

  addTodo: (title: string) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  renameTodo: (id: string, title: string) => Promise<void>;
  removeTodo: (id: string) => Promise<void>;
  resetTodoFocus: (id: string) => Promise<void>;
  clearCompleted: () => Promise<void>;
  setActiveTodo: (id: string | null) => Promise<void>;

  creditFocus: (sec?: number) => void;
  adjustActiveTodoFocus: (deltaSec: number) => Promise<void>;
  creditPomodoro: () => Promise<void>;
  flushFocus: () => Promise<void>;

  addMemo: (content?: string) => string;
  updateMemo: (id: string, content: string) => void;
  toggleMemoPin: (id: string) => void;
  removeMemo: (id: string) => Promise<void>;
  flushMemos: () => Promise<void>;

  saveDiary: (
    date: string,
    patch: {
      mood?: DiaryMood;
      content?: string;
      focusSecSnapshot?: number;
      sceneId?: BuiltinBackgroundId;
      weatherLabel?: string;
    },
    immediate?: boolean,
  ) => void;
  removeDiary: (date: string) => Promise<void>;
  flushDiaries: () => Promise<void>;
  cancelPendingBuffers: () => void;
}

export function sortMemos(memos: MemoNote[]): MemoNote[] {
  return [...memos].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function sortDiaries(diaries: DiaryEntry[]): DiaryEntry[] {
  return [...diaries].sort((a, b) => b.date.localeCompare(a.date));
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

function scheduleDiarySave(entry: DiaryEntry): void {
  const prev = diarySaveTimers.get(entry.date);
  if (prev !== undefined) window.clearTimeout(prev);
  const timerId = window.setTimeout(() => {
    diarySaveTimers.delete(entry.date);
    void upsertDiary(entry);
  }, DIARY_SAVE_DEBOUNCE_MS);
  diarySaveTimers.set(entry.date, timerId);
}

export const useProductivityStore = create<ProductivityStoreState>()(
  persist(
    (set, get) => ({
      loaded: false,
      todos: [],
      memos: [],
      diaries: [],
      activeTodoId: null,
      pendingFocusSec: 0,
      pendingTodoId: null,

      load: async () => {
        const [todos, memos, diaries] = await Promise.all([
          listTodos(),
          listMemos(),
          listDiaries(),
        ]);
        const { activeTodoId } = get();
        const activeStillValid =
          activeTodoId !== null && todos.some((t) => t.id === activeTodoId && !t.completed);
        const nextActive = activeStillValid ? activeTodoId : null;
        sessionTracker.setLinkedTodoId(nextActive);
        set({
          todos,
          memos: sortMemos(memos),
          diaries: sortDiaries(diaries),
          activeTodoId: nextActive,
          loaded: true,
        });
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

      resetTodoFocus: async (id) => {
        if (get().pendingTodoId === id) {
          set({ pendingFocusSec: 0, pendingTodoId: null });
        }
        set((s) => ({
          todos: s.todos.map((t) => (t.id === id ? { ...t, focusSec: 0, pomodoros: 0 } : t)),
        }));
        await resetTodoFocusInDb(id);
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

      adjustActiveTodoFocus: async (deltaSec) => {
        const { activeTodoId } = get();
        if (!activeTodoId || deltaSec === 0) return;
        await get().flushFocus();
        set((s) => ({
          todos: s.todos.map((t) =>
            t.id === activeTodoId
              ? { ...t, focusSec: Math.max(0, t.focusSec + deltaSec) }
              : t,
          ),
        }));
        await creditTodoFocus(activeTodoId, deltaSec);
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

      saveDiary: (date, patch, immediate = false) => {
        const now = Date.now();
        const existing = get().diaries.find((d) => d.date === date);
        const next: DiaryEntry = {
          date,
          mood: patch.mood ?? existing?.mood ?? 'calm',
          content: (patch.content ?? existing?.content ?? '').slice(0, DIARY_CONTENT_MAX),
          focusSecSnapshot: patch.focusSecSnapshot ?? existing?.focusSecSnapshot,
          sceneId: patch.sceneId ?? existing?.sceneId,
          weatherLabel: patch.weatherLabel ?? existing?.weatherLabel,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };

        set((s) => {
          const rest = s.diaries.filter((d) => d.date !== date);
          return { diaries: sortDiaries([next, ...rest]) };
        });

        if (immediate) {
          const prev = diarySaveTimers.get(date);
          if (prev !== undefined) {
            window.clearTimeout(prev);
            diarySaveTimers.delete(date);
          }
          void upsertDiary(next);
        } else {
          scheduleDiarySave(next);
        }
      },

      removeDiary: async (date) => {
        const prev = diarySaveTimers.get(date);
        if (prev !== undefined) {
          window.clearTimeout(prev);
          diarySaveTimers.delete(date);
        }
        set((s) => ({ diaries: s.diaries.filter((d) => d.date !== date) }));
        await deleteDiary(date);
      },

      flushDiaries: async () => {
        const pendingDates = [...diarySaveTimers.keys()];
        for (const date of pendingDates) {
          const timerId = diarySaveTimers.get(date);
          if (timerId !== undefined) window.clearTimeout(timerId);
          diarySaveTimers.delete(date);
        }
        const { diaries } = get();
        await Promise.all(
          pendingDates
            .map((date) => diaries.find((d) => d.date === date))
            .filter((d): d is DiaryEntry => Boolean(d))
            .map((d) => upsertDiary(d)),
        );
      },

      cancelPendingBuffers: () => {
        for (const timerId of memoSaveTimers.values()) {
          window.clearTimeout(timerId);
        }
        memoSaveTimers.clear();
        for (const timerId of diarySaveTimers.values()) {
          window.clearTimeout(timerId);
        }
        diarySaveTimers.clear();
        set({ pendingFocusSec: 0, pendingTodoId: null });
      },
    }),
    {
      name: 'chillspace-productivity',
      partialize: (state) => ({ activeTodoId: state.activeTodoId }),
    },
  ),
);
