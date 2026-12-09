import type { VoiceCacheEntry } from '../types';
import { db } from './database';

const MAX_CACHED_CLIPS = 150;

export async function getCachedVoiceClip(key: string): Promise<VoiceCacheEntry | undefined> {
  try {
    return await db.voiceCache.get(key);
  } catch {
    return undefined;
  }
}

export async function putCachedVoiceClip(key: string, mimeType: string, blob: Blob): Promise<void> {
  try {
    await db.voiceCache.put({
      key,
      mimeType,
      blob,
      createdAt: Date.now(),
    });
    const count = await db.voiceCache.count();
    if (count > MAX_CACHED_CLIPS) {
      const oldest = await db.voiceCache
        .orderBy('createdAt')
        .limit(count - MAX_CACHED_CLIPS)
        .primaryKeys();
      if (oldest.length > 0) {
        await db.voiceCache.bulkDelete(oldest as string[]);
      }
    }
  } catch {
    // Non-fatal cache write failure (e.g., private browsing quota)
  }
}

export async function clearVoiceCache(): Promise<void> {
  try {
    await db.voiceCache.clear();
  } catch {
    // ignore
  }
}

export async function countVoiceCache(): Promise<number> {
  try {
    return await db.voiceCache.count();
  } catch {
    return 0;
  }
}
