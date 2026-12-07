import { db } from './database';
import type { CompanionProgress } from '../types';

export async function getCompanionProgress(): Promise<CompanionProgress | undefined> {
  return db.companion.get('default');
}

export async function saveCompanionProgress(progress: CompanionProgress): Promise<void> {
  await db.companion.put(progress);
}
