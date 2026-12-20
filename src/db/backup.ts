import { db } from './database';
import type {
  AchievementRecord,
  AmbienceSettings,
  CompanionProgress,
  DiaryEntry,
  FocusLogEntry,
  FocusSession,
  MemoNote,
  SaveSnapshotSummary,
  ScheduleItem,
  SpaceSettings,
  TimerSettings,
  TodoItem,
} from '../types';

export const BACKUP_APP_ID = 'lofi-chill-space';
export const BACKUP_APP_VERSION = '0.7.3';
export const BACKUP_SCHEMA_VERSION = 2;

export interface ChillSpaceBackupPreferences {
  spaceSettings?: Partial<SpaceSettings>;
  timerSettings?: Partial<TimerSettings>;
  ambienceSettings?: Partial<AmbienceSettings>;
  activeTodoId?: string | null;
}

export interface ChillSpaceBackupPayload {
  app: typeof BACKUP_APP_ID;
  appVersion?: string;
  schemaVersion: number;
  exportedAt: number;
  checksum?: string;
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
  preferences?: ChillSpaceBackupPreferences;
}

export interface BackupImportSummary extends SaveSnapshotSummary {}

export interface LocalDataCounts {
  sessionsCount: number;
  todosCount: number;
  memosCount: number;
  diariesCount: number;
  schedulesCount: number;
  focusLogsCount: number;
}

/**
 * Strips local-only IndexedDB Blob asset IDs from AmbienceSettings so restoring on
 * another machine (or after clearing assets) never leaves dangling wallpaper/audio pointers.
 */
export function sanitizeAmbienceSettingsForPortableSave(
  settings?: Partial<AmbienceSettings>,
): Partial<AmbienceSettings> | undefined {
  if (!settings || typeof settings !== 'object') return undefined;
  const isBuiltinTrack =
    typeof settings.musicTrackId === 'string' && settings.musicTrackId.startsWith('builtin:');

  const sanitizedMemories: AmbienceSettings['sceneSoundMemories'] = settings.sceneSoundMemories
    ? Object.fromEntries(
        Object.entries(settings.sceneSoundMemories)
          .filter(([, mem]) => Boolean(mem && typeof mem === 'object'))
          .map(([sceneKey, mem]) => [
            sceneKey,
            {
              ...mem!,
              musicTrackId:
                typeof mem!.musicTrackId === 'string' && mem!.musicTrackId.startsWith('builtin:')
                  ? mem!.musicTrackId
                  : null,
            },
          ]),
      )
    : undefined;

  return {
    ...settings,
    customImageAssetId: null,
    customAmbientAssetId: null,
    customMusicAssetId: null,
    musicTrackId: isBuiltinTrack ? settings.musicTrackId : null,
    ...(sanitizedMemories ? { sceneSoundMemories: sanitizedMemories } : {}),
  };
}

/**
 * Strips sensitive API keys from SpaceSettings before writing to any save slot or JSON export.
 */
export function sanitizeSpaceSettingsForPortableSave(
  settings?: Partial<SpaceSettings>,
): Partial<SpaceSettings> | undefined {
  if (!settings || typeof settings !== 'object') return undefined;
  const { rigRenderMode, ...rest } = settings;
  const validRigRenderMode =
    rigRenderMode === 'classic' ||
    rigRenderMode === 'canvas-enhanced' ||
    rigRenderMode === 'webgl-mesh'
      ? rigRenderMode
      : undefined;
  return {
    ...rest,
    ...(validRigRenderMode ? { rigRenderMode: validRigRenderMode } : {}),
    voice: settings.voice ? { ...settings.voice, customApiKey: '' } : undefined,
    ai: settings.ai ? { ...settings.ai, apiKey: '' } : undefined,
  };
}

/**
 * Deterministic 64-bit dual-lane FNV-1a checksum over structured payload data + preferences.
 * Detects file truncation, bit-rot, or accidental corruption without external crypto deps.
 */
export function computeBackupChecksum(payload: {
  data: ChillSpaceBackupPayload['data'];
  preferences?: ChillSpaceBackupPreferences;
}): string {
  const canonical = JSON.stringify({
    data: {
      sessions: payload.data.sessions,
      todos: payload.data.todos,
      memos: payload.data.memos,
      diaries: payload.data.diaries,
      achievements: payload.data.achievements,
      companion: payload.data.companion,
      schedules: payload.data.schedules ?? [],
      focusLogs: payload.data.focusLogs ?? [],
    },
    preferences: payload.preferences ?? null,
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x84222325;
  for (let i = 0; i < canonical.length; i += 1) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code ^ ((i & 0xff) << 8);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `fnv64:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function summarizeBackupPayload(payload: ChillSpaceBackupPayload): SaveSnapshotSummary {
  return {
    sessionsCount: payload.data.sessions.length,
    todosCount: payload.data.todos.length,
    memosCount: payload.data.memos.length,
    diariesCount: payload.data.diaries.length,
    schedulesCount: (payload.data.schedules ?? []).length,
    focusLogsCount: (payload.data.focusLogs ?? []).length,
    bondLevel: payload.data.companion?.bondLevel ?? null,
  };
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
  ambienceSettings?: AmbienceSettings;
  activeTodoId?: string | null;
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

  const data: ChillSpaceBackupPayload['data'] = {
    sessions,
    todos,
    memos,
    diaries,
    achievements,
    companion: companion ?? null,
    schedules,
    focusLogs,
  };

  const sanitizedPreferences: ChillSpaceBackupPreferences | undefined = preferences
    ? {
        spaceSettings: sanitizeSpaceSettingsForPortableSave(preferences.spaceSettings),
        timerSettings: preferences.timerSettings,
        ambienceSettings: sanitizeAmbienceSettingsForPortableSave(preferences.ambienceSettings),
        ...(preferences.activeTodoId !== undefined
          ? { activeTodoId: preferences.activeTodoId }
          : {}),
      }
    : undefined;

  const checksum = computeBackupChecksum({ data, preferences: sanitizedPreferences });

  return {
    app: BACKUP_APP_ID,
    appVersion: BACKUP_APP_VERSION,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    checksum,
    data,
    preferences: sanitizedPreferences,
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

  const normalizedData: ChillSpaceBackupPayload['data'] = {
    sessions,
    todos,
    memos,
    diaries,
    achievements,
    companion,
    schedules,
    focusLogs,
  };

  const resolvedSchemaVersion = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;
  const hasChecksumString = typeof obj.checksum === 'string' && obj.checksum.trim().length > 0;

  // Schema v2 strictly requires a valid integrity checksum; legacy v1 backups without checksum remain accepted
  if (resolvedSchemaVersion >= 2 && !hasChecksumString) {
    throw new Error('Schema v2 存档缺少完整性校验和，文件可能已损坏，已中止导入');
  }
  if (obj.checksum !== undefined && !hasChecksumString) {
    throw new Error('存档校验和格式无效，已中止导入以保护本地数据');
  }
  if (hasChecksumString) {
    const expected = computeBackupChecksum({
      data: normalizedData,
      preferences: obj.preferences,
    });
    if (obj.checksum!.trim() !== expected) {
      throw new Error('存档校验和不一致，文件可能已损坏或被截断，已中止导入以保护本地数据');
    }
  }

  const sanitizedPreferences: ChillSpaceBackupPreferences | undefined = obj.preferences
    ? {
        ...obj.preferences,
        spaceSettings: sanitizeSpaceSettingsForPortableSave(obj.preferences.spaceSettings),
        ambienceSettings: sanitizeAmbienceSettingsForPortableSave(
          obj.preferences.ambienceSettings,
        ),
      }
    : undefined;

  return {
    app: BACKUP_APP_ID,
    appVersion: typeof obj.appVersion === 'string' ? obj.appVersion : undefined,
    schemaVersion: resolvedSchemaVersion,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    checksum: hasChecksumString
      ? obj.checksum!.trim()
      : computeBackupChecksum({ data: normalizedData, preferences: sanitizedPreferences }),
    data: normalizedData,
    preferences: sanitizedPreferences,
  };
}

/**
 * Restores all structured user data atomically inside a Dexie transaction.
 * Preserves local custom audio/wallpaper Blobs (`ambienceAssets`) and rolling `saveSnapshots`.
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
