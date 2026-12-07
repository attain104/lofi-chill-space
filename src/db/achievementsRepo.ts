import { db } from './database';
import type { AchievementRecord } from '../types';

export async function listAchievementRecords(): Promise<AchievementRecord[]> {
  return db.achievements.toArray();
}

export async function upsertAchievementRecords(records: AchievementRecord[]): Promise<void> {
  if (records.length === 0) return;
  await db.achievements.bulkPut(records);
}
