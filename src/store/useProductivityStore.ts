import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createDedupedStorage } from './dedupedStorage';
import {
  creditTodoFocus,
  deleteDiary,
  deleteFocusLog,
  deleteMemo,
  deleteSchedule,
  deleteTodo,
  deleteTodos,
  listDiaries,
  listFocusLogs,
  listMemos,
  listSchedules,
  listTodos,
  resetTodoFocusInDb,
  upsertDiary,
  upsertFocusLog,
  upsertMemo,
  upsertSchedule,
  upsertTodo,
  updateTodoTitle,
} from '../db';
import { sessionTracker } from '../engines/sessionTracker';
import type {
  BuiltinBackgroundId,
  CompanionPackId,
  DiaryEntry,
  DiaryMood,
  FocusLogEntry,
  MemoNote,
  ScheduleItem,
  ScheduleRepeatRule,
  SessionTrackingMode,
  TodoItem,
} from '../types';
import { toLocalDateKey } from '../utils/date';

/** Flush accumulated focus seconds to IndexedDB once this many seconds are pending. */
const FOCUS_FLUSH_THRESHOLD_SEC = 15;
const MEMO_SAVE_DEBOUNCE_MS = 450;
const DIARY_SAVE_DEBOUNCE_MS = 450;
export const TODO_TITLE_MAX = 120;
export const MEMO_CONTENT_MAX = 4000;
export const DIARY_CONTENT_MAX = 6000;
export const SCHEDULE_TITLE_MAX = 80;
export const FOCUS_LOG_NOTE_MAX = 240;

const memoSaveTimers = new Map<string, number>();
const diarySaveTimers = new Map<string, number>();

export interface AddScheduleInput {
  title: string;
  timeOfDay: string;
  repeat: ScheduleRepeatRule;
  date?: string;
  remindWithVoice?: boolean;
  linkedTodoId?: string;
}

export interface AddFocusLogInput {
  durationSec: number;
  mode: SessionTrackingMode;
  note: string;
  date?: string;
  linkedTodoId?: string;
  linkedTodoTitle?: string;
  sceneId?: BuiltinBackgroundId;
  companionPack?: CompanionPackId;
}

interface ProductivityStoreState {
  loaded: boolean;
  todos: TodoItem[];
  memos: MemoNote[];
  diaries: DiaryEntry[];
  schedules: ScheduleItem[];
  focusLogs: FocusLogEntry[];
  activeTodoId: string | null;
  /** Seconds credited in memory but not yet persisted */
  pendingFocusSec: number;
  pendingTodoId: string | null;
  /** Per-round accumulated focus seconds by todo ID so pomodoro credit goes to the dominant task */
  roundFocusByTodo: Record<string, number>;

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
  resetRoundFocusTracking: () => void;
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

  addSchedule: (input: AddScheduleInput) => Promise<ScheduleItem | null>;
  updateSchedule: (
    id: string,
    patch: Partial<
      Pick<
        ScheduleItem,
        'title' | 'timeOfDay' | 'repeat' | 'date' | 'enabled' | 'remindWithVoice' | 'linkedTodoId'
      >
    >,
  ) => Promise<void>;
  toggleScheduleEnabled: (id: string) => Promise<void>;
  markScheduleDoneToday: (id: string, dateKey?: string) => Promise<void>;
  markScheduleTriggeredToday: (id: string, dateKey?: string) => Promise<void>;
  snoozeSchedule: (id: string, minutes?: number) => Promise<string | null>;
  removeSchedule: (id: string) => Promise<void>;

  addFocusLog: (input: AddFocusLogInput) => Promise<FocusLogEntry | null>;
  removeFocusLog: (id: string) => Promise<void>;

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

export function sortSchedules(schedules: ScheduleItem[]): ScheduleItem[] {
  return [...schedules].sort((a, b) => {
    const timeCmp = a.timeOfDay.localeCompare(b.timeOfDay);
    if (timeCmp !== 0) return timeCmp;
    return a.createdAt - b.createdAt;
  });
}

export function sortFocusLogs(logs: FocusLogEntry[]): FocusLogEntry[] {
  return [...logs].sort((a, b) => b.createdAt - a.createdAt);
}

function normalizeTimeOfDay(raw: string): string {
  const match = raw.trim().match(/^(\d{1,2}):(\d{1,2})$/);
  if (!match) return '09:00';
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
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
      schedules: [],
      focusLogs: [],
      activeTodoId: null,
      pendingFocusSec: 0,
      pendingTodoId: null,
      roundFocusByTodo: {},

      load: async () => {
        const [todos, memos, diaries, schedules, focusLogs] = await Promise.all([
          listTodos(),
          listMemos(),
          listDiaries(),
          listSchedules(),
          listFocusLogs(),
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
          schedules: sortSchedules(schedules),
          focusLogs: sortFocusLogs(focusLogs),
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
        if (typeof updateTodoTitle === 'function') {
          await updateTodoTitle(id, title);
        } else {
          await get().flushFocus();
          await upsertTodo(updated);
        }
      },

      removeTodo: async (id) => {
        if (get().pendingTodoId === id) {
          set({ pendingFocusSec: 0, pendingTodoId: null });
        }
        if (get().activeTodoId === id) {
          await get().setActiveTodo(null);
        }
        set((s) => {
          const nextRound = { ...s.roundFocusByTodo };
          delete nextRound[id];
          return {
            todos: s.todos.filter((t) => t.id !== id),
            roundFocusByTodo: nextRound,
          };
        });
        await deleteTodo(id);
      },

      resetTodoFocus: async (id) => {
        if (get().pendingTodoId === id) {
          set({ pendingFocusSec: 0, pendingTodoId: null });
        }
        set((s) => {
          const nextRound = { ...s.roundFocusByTodo };
          delete nextRound[id];
          return {
            todos: s.todos.map((t) => (t.id === id ? { ...t, focusSec: 0, pomodoros: 0 } : t)),
            roundFocusByTodo: nextRound,
          };
        });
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
          roundFocusByTodo: {
            ...s.roundFocusByTodo,
            [activeTodoId]: (s.roundFocusByTodo[activeTodoId] ?? 0) + sec,
          },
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
          roundFocusByTodo:
            activeTodoId in s.roundFocusByTodo
              ? {
                  ...s.roundFocusByTodo,
                  [activeTodoId]: Math.max(0, (s.roundFocusByTodo[activeTodoId] ?? 0) + deltaSec),
                }
              : s.roundFocusByTodo,
          todos: s.todos.map((t) =>
            t.id === activeTodoId
              ? { ...t, focusSec: Math.max(0, t.focusSec + deltaSec) }
              : t,
          ),
        }));
        await creditTodoFocus(activeTodoId, deltaSec);
      },

      creditPomodoro: async () => {
        const { activeTodoId, roundFocusByTodo, todos } = get();
        // Credit the completed tomato to whichever open task received the most focus time this round
        let winnerTodoId: string | null = null;
        let maxSec = 0;
        for (const [todoId, sec] of Object.entries(roundFocusByTodo)) {
          if (sec <= maxSec) continue;
          if (todos.some((t) => t.id === todoId && !t.completed)) {
            maxSec = sec;
            winnerTodoId = todoId;
          }
        }
        const targetTodoId =
          winnerTodoId ??
          (activeTodoId && todos.some((t) => t.id === activeTodoId && !t.completed)
            ? activeTodoId
            : activeTodoId);
        set({ roundFocusByTodo: {} });
        if (!targetTodoId) return;
        set((s) => ({
          todos: s.todos.map((t) =>
            t.id === targetTodoId ? { ...t, pomodoros: (t.pomodoros ?? 0) + 1 } : t,
          ),
        }));
        await creditTodoFocus(targetTodoId, 0, 1);
      },

      resetRoundFocusTracking: () => {
        set({ roundFocusByTodo: {} });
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

      addSchedule: async (input) => {
        const title = input.title.trim().slice(0, SCHEDULE_TITLE_MAX);
        if (!title) return null;
        const now = Date.now();
        const item: ScheduleItem = {
          id: crypto.randomUUID(),
          title,
          timeOfDay: normalizeTimeOfDay(input.timeOfDay),
          date: input.repeat === 'once' ? (input.date ?? toLocalDateKey()) : input.date,
          repeat: input.repeat,
          enabled: true,
          completedDates: [],
          remindWithVoice: input.remindWithVoice ?? true,
          linkedTodoId: input.linkedTodoId,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ schedules: sortSchedules([...s.schedules, item]) }));
        await upsertSchedule(item);
        return item;
      },

      updateSchedule: async (id, patch) => {
        const target = get().schedules.find((item) => item.id === id);
        if (!target) return;
        const nextTitle =
          patch.title !== undefined
            ? patch.title.trim().slice(0, SCHEDULE_TITLE_MAX) || target.title
            : target.title;
        const nextRepeat = patch.repeat ?? target.repeat;
        const nextTime =
          patch.timeOfDay !== undefined
            ? normalizeTimeOfDay(patch.timeOfDay)
            : target.timeOfDay;
        const nextDate =
          nextRepeat === 'once'
            ? (patch.date ?? target.date ?? toLocalDateKey())
            : patch.date;
        const scheduleTimeChanged = nextTime !== target.timeOfDay || nextDate !== target.date;
        const updated: ScheduleItem = {
          ...target,
          ...patch,
          title: nextTitle,
          timeOfDay: nextTime,
          date: nextDate,
          ...(scheduleTimeChanged
            ? { lastTriggeredDate: undefined, snoozedUntilEpochMs: undefined }
            : {}),
          updatedAt: Date.now(),
        };
        set((s) => ({
          schedules: sortSchedules(s.schedules.map((item) => (item.id === id ? updated : item))),
        }));
        await upsertSchedule(updated);
      },

      toggleScheduleEnabled: async (id) => {
        const target = get().schedules.find((item) => item.id === id);
        if (!target) return;
        const updated: ScheduleItem = {
          ...target,
          enabled: !target.enabled,
          updatedAt: Date.now(),
        };
        set((s) => ({
          schedules: sortSchedules(s.schedules.map((item) => (item.id === id ? updated : item))),
        }));
        await upsertSchedule(updated);
      },

      markScheduleDoneToday: async (id, dateKey = toLocalDateKey()) => {
        const target = get().schedules.find((item) => item.id === id);
        if (!target) return;
        const prevDates = target.completedDates ?? [];
        const exists = prevDates.includes(dateKey);
        const completedDates = exists
          ? prevDates.filter((d) => d !== dateKey)
          : [...prevDates, dateKey];
        const updated: ScheduleItem = {
          ...target,
          completedDates,
          ...(!exists ? { snoozedUntilEpochMs: undefined } : {}),
          updatedAt: Date.now(),
        };
        set((s) => ({
          schedules: sortSchedules(s.schedules.map((item) => (item.id === id ? updated : item))),
        }));
        await upsertSchedule(updated);
      },

      markScheduleTriggeredToday: async (id, dateKey = toLocalDateKey()) => {
        const target = get().schedules.find((item) => item.id === id);
        if (!target) return;
        if (target.lastTriggeredDate === dateKey && target.snoozedUntilEpochMs === undefined) {
          return;
        }
        const updated: ScheduleItem = {
          ...target,
          lastTriggeredDate: dateKey,
          snoozedUntilEpochMs: undefined,
          updatedAt: Date.now(),
        };
        set((s) => ({
          schedules: sortSchedules(s.schedules.map((item) => (item.id === id ? updated : item))),
        }));
        await upsertSchedule(updated);
      },

      snoozeSchedule: async (id, minutes = 5) => {
        const target = get().schedules.find((item) => item.id === id);
        if (!target) return null;
        const snoozeEpochMs = Date.now() + Math.max(1, minutes) * 60_000;
        const snoozeDate = new Date(snoozeEpochMs);
        const hhmm = `${String(snoozeDate.getHours()).padStart(2, '0')}:${String(snoozeDate.getMinutes()).padStart(2, '0')}`;
        // Store a temporary one-shot snooze deadline so recurring daily/weekdays timeOfDay never drifts
        const updated: ScheduleItem = {
          ...target,
          snoozedUntilEpochMs: snoozeEpochMs,
          enabled: true,
          updatedAt: Date.now(),
        };
        set((s) => ({
          schedules: sortSchedules(s.schedules.map((item) => (item.id === id ? updated : item))),
        }));
        await upsertSchedule(updated);
        return hhmm;
      },

      removeSchedule: async (id) => {
        set((s) => ({ schedules: s.schedules.filter((item) => item.id !== id) }));
        await deleteSchedule(id);
      },

      addFocusLog: async (input) => {
        const note = input.note.trim().slice(0, FOCUS_LOG_NOTE_MAX);
        const durationSec =
          Number.isFinite(input.durationSec) && input.durationSec > 0
            ? Math.round(input.durationSec)
            : 0;
        if (!note && durationSec <= 0) return null;
        const now = Date.now();
        const entry: FocusLogEntry = {
          id: crypto.randomUUID(),
          date: input.date ?? toLocalDateKey(new Date(now)),
          createdAt: now,
          durationSec,
          mode: input.mode,
          note,
          linkedTodoId: input.linkedTodoId,
          linkedTodoTitle: input.linkedTodoTitle,
          sceneId: input.sceneId,
          companionPack: input.companionPack,
        };
        set((s) => ({ focusLogs: sortFocusLogs([entry, ...s.focusLogs]) }));
        await upsertFocusLog(entry);
        return entry;
      },

      removeFocusLog: async (id) => {
        set((s) => ({ focusLogs: s.focusLogs.filter((entry) => entry.id !== id) }));
        await deleteFocusLog(id);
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
        set({ pendingFocusSec: 0, pendingTodoId: null, roundFocusByTodo: {} });
      },
    }),
    {
      name: 'chillspace-productivity',
      storage: createDedupedStorage(),
      partialize: (state) => ({ activeTodoId: state.activeTodoId }),
    },
  ),
);
