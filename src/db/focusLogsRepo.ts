import { db } from './database';
import type { FocusLogEntry } from '../types';

export async function listFocusLogs(): Promise<FocusLogEntry[]> {
  const rows = await db.focusLogs.orderBy('createdAt').reverse().toArray();
  return rows;
}

export async function listFocusLogsByDate(date: string): Promise<FocusLogEntry[]> {
  const rows = await db.focusLogs.where('date').equals(date).toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function upsertFocusLog(entry: FocusLogEntry): Promise<void> {
  await db.focusLogs.put(entry);
}

export async function deleteFocusLog(id: string): Promise<void> {
  await db.focusLogs.delete(id);
}
