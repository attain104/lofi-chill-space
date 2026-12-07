import { db } from './database';
import type { MemoNote } from '../types';

export async function listMemos(): Promise<MemoNote[]> {
  return db.memos.orderBy('updatedAt').reverse().toArray();
}

export async function upsertMemo(memo: MemoNote): Promise<void> {
  await db.memos.put(memo);
}

export async function deleteMemo(id: string): Promise<void> {
  await db.memos.delete(id);
}
