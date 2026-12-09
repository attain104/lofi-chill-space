import Dexie, { type EntityTable } from 'dexie';
import type {
  AchievementRecord,
  AmbienceAsset,
  CompanionProgress,
  DiaryEntry,
  FocusSession,
  MemoNote,
  TodoItem,
  VoiceCacheEntry,
} from '../types';

export class ChillSpaceDatabase extends Dexie {
  sessions!: EntityTable<FocusSession, 'sessionId'>;
  ambienceAssets!: EntityTable<AmbienceAsset, 'id'>;
  achievements!: EntityTable<AchievementRecord, 'id'>;
  todos!: EntityTable<TodoItem, 'id'>;
  memos!: EntityTable<MemoNote, 'id'>;
  companion!: EntityTable<CompanionProgress, 'id'>;
  diaries!: EntityTable<DiaryEntry, 'date'>;
  voiceCache!: EntityTable<VoiceCacheEntry, 'key'>;

  constructor() {
    super('ChillSpaceDB');

    this.version(1).stores({
      sessions: 'sessionId, date, startTime, endTime, trackingMode',
      ambienceAssets: 'id, kind, track, createdAt',
      achievements: 'id, unlockedAt',
      todos: 'id, completed, createdAt',
      memos: 'id, pinned, updatedAt',
      companion: 'id',
    });

    this.version(2).stores({
      sessions: 'sessionId, date, startTime, endTime, trackingMode',
      ambienceAssets: 'id, kind, track, createdAt',
      achievements: 'id, unlockedAt',
      todos: 'id, completed, createdAt',
      memos: 'id, pinned, updatedAt',
      companion: 'id',
      diaries: 'date, mood, updatedAt',
    });

    this.version(3).stores({
      sessions: 'sessionId, date, startTime, endTime, trackingMode',
      ambienceAssets: 'id, kind, track, createdAt',
      achievements: 'id, unlockedAt',
      todos: 'id, completed, createdAt',
      memos: 'id, pinned, updatedAt',
      companion: 'id',
      diaries: 'date, mood, updatedAt',
      voiceCache: 'key, createdAt',
    });
  }
}

export const db = new ChillSpaceDatabase();
