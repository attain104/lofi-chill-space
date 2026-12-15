import { db } from './database';
import type {
  AchievementRecord,
  CompanionProgress,
  DiaryEntry,
  FocusLogEntry,
  FocusSession,
  MemoNote,
  ScheduleItem,
  SpaceSettings,
  TimerSettings,
  TodoItem,
} from '../types';

export const BACKUP_APP_ID = 'lofi-chill-space';
export const BACKUP_SCHEMA_VERSION = 1;

export interface ChillSpaceBackupPayload {
  app: typeof BACKUP_APP_ID;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: number;
  data: {
    sessions: FocusSession[];
    todos: TodoItem[];
    memos: MemoNote[];
    diaries: DiaryEntry[];
    achievements: AchievementRecord[];
    companion: CompanionProgress | null;
    schedules?: ScheduleItem[];
    focusLogs?: FocusLogEntry[];
  };
  preferences?: {
    spaceSettings?: Partial<SpaceSettings>;
    timerSettings?: Partial<TimerSettings>;
  };
}

export interface BackupImportSummary {
  sessionsCount: number;
  todosCount: number;
  memosCount: number;
  diariesCount: number;
  schedulesCount?: number;
  focusLogsCount?: number;
  bondLevel: number | null;
}

export interface LocalDataCounts {
  sessionsCount: number;
  todosCount: number;
  memosCount: number;
  diariesCount: number;
  schedulesCount: number;
  focusLogsCount: number;
}

export async function getLocalDataCounts(): Promise<LocalDataCounts> {
  const [sessionsCount, todosCount, memosCount, diariesCount, schedulesCount, focusLogsCount] =
    await Promise.all([
      db.sessions.count(),
      db.todos.count(),
      db.memos.count(),
      db.diaries.count(),
      db.schedules ? db.schedules.count() : Promise.resolve(0),
      db.focusLogs ? db.focusLogs.count() : Promise.resolve(0),
    ]);
  return {
    sessionsCount,
    todosCount,
    memosCount,
    diariesCount,
    schedulesCount,
    focusLogsCount,
  };
}

export async function exportLocalBackup(preferences?: {
  spaceSettings?: SpaceSettings;
  timerSettings?: TimerSettings;
}): Promise<ChillSpaceBackupPayload> {
  const [sessions, todos, memos, diaries, achievements, companion, schedules, focusLogs] =
    await Promise.all([
      db.sessions.toArray(),
      db.todos.toArray(),
      db.memos.toArray(),
      db.diaries.toArray(),
      db.achievements.toArray(),
      db.companion.get('default'),
      db.schedules ? db.schedules.toArray() : Promise.resolve([]),
      db.focusLogs ? db.focusLogs.toArray() : Promise.resolve([]),
    ]);

  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    data: {
      sessions,
      todos,
      memos,
      diaries,
      achievements,
      companion: companion ?? null,
      schedules,
      focusLogs,
    },
    preferences: preferences
      ? {
          spaceSettings: preferences.spaceSettings
            ? {
                ...preferences.spaceSettings,
                // Never export private TTS or AI API keys into plain-text backup JSON
                voice: preferences.spaceSettings.voice
                  ? { ...preferences.spaceSettings.voice, customApiKey: '' }
                  : undefined,
                ai: preferences.spaceSettings.ai
                  ? { ...preferences.spaceSettings.ai, apiKey: '' }
                  : undefined,
              }
            : undefined,
          timerSettings: preferences.timerSettings,
        }
      : undefined,
  };
}

export function parseAndValidateBackup(rawJson: string): ChillSpaceBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('备份文件结构无效');
  }

  const obj = parsed as Partial<ChillSpaceBackupPayload>;
  if (obj.app !== BACKUP_APP_ID) {
    throw new Error('这不是 Lo-Fi Chill Space 的备份文件');
  }

  if (
    obj.schemaVersion !== undefined &&
    (typeof obj.schemaVersion !== 'number' ||
      !Number.isFinite(obj.schemaVersion) ||
      obj.schemaVersion < 1 ||
      obj.schemaVersion > BACKUP_SCHEMA_VERSION)
  ) {
    throw new Error('不支持的备份文件版本，请升级应用后再导入');
  }

  const data = obj.data;
  if (!data || typeof data !== 'object') {
    throw new Error('备份文件缺少核心数据段');
  }

  const requiredTables: Array<keyof ChillSpaceBackupPayload['data']> = [
    'sessions',
    'todos',
    'memos',
    'diaries',
    'achievements',
  ];
  for (const key of requiredTables) {
    if (!Array.isArray(data[key])) {
      throw new Error(`备份文件结构不完整：缺少核心数据表「${key}」`);
    }
  }

  const isRecordWithStringKey = (item: unknown, key: string): boolean => {
    if (!item || typeof item !== 'object') return false;
    const val = (item as Record<string, unknown>)[key];
    return typeof val === 'string' && val.trim().length > 0;
  };

  const sessions = data.sessions as FocusSession[];
  const todos = data.todos as TodoItem[];
  const memos = data.memos as MemoNote[];
  const diaries = data.diaries as DiaryEntry[];
  const achievements = data.achievements as AchievementRecord[];
  if (
    !sessions.every((item) => isRecordWithStringKey(item, 'sessionId')) ||
    !todos.every((item) => isRecordWithStringKey(item, 'id')) ||
    !memos.every((item) => isRecordWithStringKey(item, 'id')) ||
    !diaries.every((item) => isRecordWithStringKey(item, 'date')) ||
    !achievements.every((item) => isRecordWithStringKey(item, 'id'))
  ) {
    throw new Error('备份文件包含损坏或缺少主键的记录，已中止导入以保护本地数据');
  }

  if (data.schedules !== undefined && !Array.isArray(data.schedules)) {
    throw new Error('备份文件中的日程数据格式无效');
  }
  if (data.focusLogs !== undefined && !Array.isArray(data.focusLogs)) {
    throw new Error('备份文件中的专注记录格式无效');
  }

  const schedules = Array.isArray(data.schedules) ? data.schedules : [];
  const focusLogs = Array.isArray(data.focusLogs) ? data.focusLogs : [];
  if (
    !schedules.every((item) => isRecordWithStringKey(item, 'id')) ||
    !focusLogs.every((item) => isRecordWithStringKey(item, 'id'))
  ) {
    throw new Error('备份文件中的日程或专注流水记录缺少主键，已中止导入');
  }

  const companion =
    data.companion && typeof data.companion === 'object' && data.companion.id === 'default'
      ? data.companion
      : null;

  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    data: {
      sessions,
      todos,
      memos,
      diaries,
      achievements,
      companion,
      schedules,
      focusLogs,
    },
    preferences: obj.preferences,
  };
}

/**
 * Restores all structured user data atomically inside a Dexie transaction.
 * Preserves local custom audio/wallpaper Blobs (`ambienceAssets`).
 */
export async function importLocalBackup(
  payload: ChillSpaceBackupPayload,
): Promise<BackupImportSummary> {
  const {
    sessions,
    todos,
    memos,
    diaries,
    achievements,
    companion,
    schedules = [],
    focusLogs = [],
  } = payload.data;

  const tables = [
    db.sessions,
    db.todos,
    db.memos,
    db.diaries,
    db.achievements,
    db.companion,
    ...(db.schedules ? [db.schedules] : []),
    ...(db.focusLogs ? [db.focusLogs] : []),
  ];

  await db.transaction('rw', tables, async () => {
    await Promise.all([
      db.sessions.clear(),
      db.todos.clear(),
      db.memos.clear(),
      db.diaries.clear(),
      db.achievements.clear(),
      db.companion.clear(),
      ...(db.schedules ? [db.schedules.clear()] : []),
      ...(db.focusLogs ? [db.focusLogs.clear()] : []),
    ]);

    if (sessions.length > 0) await db.sessions.bulkPut(sessions);
    if (todos.length > 0) await db.todos.bulkPut(todos);
    if (memos.length > 0) await db.memos.bulkPut(memos);
    if (diaries.length > 0) await db.diaries.bulkPut(diaries);
    if (achievements.length > 0) await db.achievements.bulkPut(achievements);
    if (companion) await db.companion.put(companion);
    if (db.schedules && schedules.length > 0) await db.schedules.bulkPut(schedules);
    if (db.focusLogs && focusLogs.length > 0) await db.focusLogs.bulkPut(focusLogs);
  });

  return {
    sessionsCount: sessions.length,
    todosCount: todos.length,
    memosCount: memos.length,
    diariesCount: diaries.length,
    schedulesCount: schedules.length,
    focusLogsCount: focusLogs.length,
    bondLevel: companion?.bondLevel ?? null,
  };
}
