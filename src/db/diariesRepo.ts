import { db } from './database';
import type { DiaryEntry } from '../types';

export async function listDiaries(): Promise<DiaryEntry[]> {
  return db.diaries.orderBy('date').reverse().toArray();
}

export async function getDiary(date: string): Promise<DiaryEntry | undefined> {
  return db.diaries.get(date);
}

export async function upsertDiary(entry: DiaryEntry): Promise<void> {
  await db.diaries.put(entry);
}

export async function deleteDiary(date: string): Promise<void> {
  await db.diaries.delete(date);
}
