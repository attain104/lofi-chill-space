import { db } from './database';
import type { TodoItem } from '../types';

export async function listTodos(): Promise<TodoItem[]> {
  return db.todos.orderBy('createdAt').toArray();
}

export async function upsertTodo(todo: TodoItem): Promise<void> {
  await db.todos.put(todo);
}

export async function deleteTodo(id: string): Promise<void> {
  await db.todos.delete(id);
}

export async function deleteTodos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.todos.bulkDelete(ids);
}

/**
 * Atomically credits focus seconds / pomodoro rounds to a To-Do item.
 */
export async function creditTodoFocus(
  id: string,
  focusSec: number,
  pomodoros = 0,
): Promise<void> {
  if (focusSec <= 0 && pomodoros <= 0) return;
  await db.todos
    .where('id')
    .equals(id)
    .modify((todo) => {
      todo.focusSec = (todo.focusSec ?? 0) + Math.max(0, focusSec);
      todo.pomodoros = (todo.pomodoros ?? 0) + Math.max(0, pomodoros);
    });
}
