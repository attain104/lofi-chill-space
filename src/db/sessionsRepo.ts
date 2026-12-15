import { db } from './database';
import type { FocusSession } from '../types';

export async function upsertSession(session: FocusSession): Promise<void> {
  await db.sessions.put(session);
}

export async function deleteSession(sessionId: string): Promise<void> {
  await db.sessions.delete(sessionId);
}

export async function getSession(sessionId: string): Promise<FocusSession | undefined> {
  return db.sessions.get(sessionId);
}

export async function listSessionsByDateRange(
  startDate: string,
  endDate: string,
): Promise<FocusSession[]> {
  return db.sessions.where('date').between(startDate, endDate, true, true).toArray();
}

export async function listRecentSessions(limit = 30): Promise<FocusSession[]> {
  return db.sessions.orderBy('startTime').reverse().limit(limit).toArray();
}

export async function listAllSessions(): Promise<FocusSession[]> {
  return db.sessions.orderBy('startTime').reverse().toArray();
}
