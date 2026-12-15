import { db } from './database';
import type { ScheduleItem } from '../types';

export async function listSchedules(): Promise<ScheduleItem[]> {
  return db.schedules.orderBy('timeOfDay').toArray();
}

export async function upsertSchedule(item: ScheduleItem): Promise<void> {
  await db.schedules.put(item);
}

export async function deleteSchedule(id: string): Promise<void> {
  await db.schedules.delete(id);
}
