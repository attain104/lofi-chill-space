import { beforeEach, describe, expect, it, vi } from 'vitest';

function makeTableMock<T>() {
  let rows: T[] = [];
  return {
    reset: () => {
      rows = [];
    },
    getRows: () => rows,
    toArray: vi.fn(async () => [...rows]),
    get: vi.fn(async () => rows[0]),
    clear: vi.fn(async () => {
      rows = [];
    }),
    bulkPut: vi.fn(async (items: T[]) => {
      rows = [...items];
    }),
    put: vi.fn(async (item: T) => {
      rows = [item];
    }),
  };
}

const dbTables = vi.hoisted(() => ({
  sessions: makeTableMock(),
  todos: makeTableMock(),
  memos: makeTableMock(),
  diaries: makeTableMock(),
  achievements: makeTableMock(),
  companion: makeTableMock(),
}));

vi.mock('./database', () => ({
  db: {
    ...dbTables,
    transaction: vi.fn(async (_mode: string, _tables: unknown[], cb: () => Promise<void>) => cb()),
  },
}));

import type { AmbienceSettings, SpaceSettings } from '../types';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  exportLocalBackup,
  importLocalBackup,
  parseAndValidateBackup,
  sanitizeAmbienceSettingsForPortableSave,
} from './backup';

describe('local JSON backup & restore', () => {
  beforeEach(() => {
    Object.values(dbTables).forEach((t) => t.reset());
  });

  it('rejects malformed JSON and foreign payloads', () => {
    expect(() => parseAndValidateBackup('{not-json')).toThrow('JSON');
    expect(() => parseAndValidateBackup(JSON.stringify({ app: 'other-app', data: {} }))).toThrow(
      'Lo-Fi Chill Space',
    );
  });

  it('exports, validates, and restores structured user tables round-trip', async () => {
    await dbTables.todos.bulkPut([
      { id: 't1', title: '完成周报', completed: false, focusSec: 600, createdAt: 1000 },
    ]);
    await dbTables.diaries.bulkPut([
      {
        date: '2026-05-15',
        mood: 'calm',
        content: '上海雨夜很安静',
        createdAt: 1000,
        updatedAt: 2000,
      },
    ]);
    await dbTables.companion.put({
      id: 'default',
      bondExp: 140,
      bondLevel: 3,
      completedPomodoros: 4,
      unlockedScenes: ['window-rain', 'sakura-dusk'],
      unlockedChapters: ['ch1-rain-window', 'ch2-sakura-tea', 'ch3-starlit-tape'],
      updatedAt: 2000,
    });

    const exported = await exportLocalBackup();
    expect(exported.app).toBe(BACKUP_APP_ID);
    expect(exported.data.todos).toHaveLength(1);
    expect(exported.data.diaries).toHaveLength(1);
    expect(exported.data.companion?.bondLevel).toBe(3);

    // Wipe tables and restore from serialized JSON
    Object.values(dbTables).forEach((t) => t.reset());
    const parsed = parseAndValidateBackup(JSON.stringify(exported));
    const summary = await importLocalBackup(parsed);

    expect(summary).toEqual({
      sessionsCount: 0,
      todosCount: 1,
      memosCount: 0,
      diariesCount: 1,
      schedulesCount: 0,
      focusLogsCount: 0,
      bondLevel: 3,
    });
    expect(dbTables.todos.getRows()).toHaveLength(1);
    expect(dbTables.diaries.getRows()).toHaveLength(1);
    expect(dbTables.companion.getRows()).toHaveLength(1);
  });

  it('preserves companion outfit fields in backup export while strictly redacting customApiKey', async () => {
    const spaceSettings: SpaceSettings = {
      theme: 'dusk',
      themeAutoMode: 'weather',
      weatherCity: '上海',
      autoSceneWithWeather: true,
      clockPosition: 'bottom-right',
      clockVisible: true,
      idleFadeSeconds: 6,
      companionVisible: true,
      companionHairstyle: 'long',
      companionGlasses: true,
      deskLampMode: 'auto',
      voice: {
        enabled: true,
        provider: 'openai',
        edgeVoice: 'zh-CN-XiaoyiNeural',
        rate: 0.98,
        autoSpeakBubbles: true,
        customEndpoint: 'https://api.example.com/v1/audio/speech',
        customApiKey: 'sk-secret',
        customModel: 'tts-1',
        customVoice: 'alloy',
        customBodyTemplate: '',
      },
    };
    const exported = await exportLocalBackup({ spaceSettings });

    expect(exported.preferences?.spaceSettings?.companionHairstyle).toBe('long');
    expect(exported.preferences?.spaceSettings?.companionGlasses).toBe(true);
    expect(exported.preferences?.spaceSettings?.voice?.customApiKey).toBe('');
  });

  it('generates verifiable Schema v2 checksum, rejects tampered files, and stays backward-compatible with v1', async () => {
    await dbTables.todos.bulkPut([
      { id: 't1', title: '校验测试任务', completed: false, focusSec: 120, createdAt: 1000 },
    ]);

    const ambienceSettings: AmbienceSettings = {
      presetId: 'rain',
      builtinImageId: 'window-rain',
      customImageAssetId: 'blob-local-img',
      customAmbientAssetId: 'blob-local-amb',
      customMusicAssetId: 'blob-local-music',
      musicTrackId: 'custom-track-123',
      musicRepeatMode: 'list',
      ambientPlaying: true,
      musicPlaying: false,
      ambientVolume: 0.7,
      musicVolume: 0.5,
      speechVolume: 0.9,
      duckingRatio: 0.4,
      backgroundOpacity: 1,
      backgroundBlur: 0,
      interactiveBackground: true,
    };

    const exported = await exportLocalBackup({
      ambienceSettings,
      activeTodoId: 't1',
    });

    expect(exported.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(exported.checksum).toMatch(/^fnv64:[0-9a-f]{16}$/);
    expect(exported.preferences?.ambienceSettings?.customImageAssetId).toBeNull();
    expect(exported.preferences?.ambienceSettings?.musicTrackId).toBeNull();
    expect(exported.preferences?.ambienceSettings?.builtinImageId).toBe('window-rain');
    expect(exported.preferences?.activeTodoId).toBe('t1');

    // Tampered payload with mismatched checksum must be rejected
    const tampered = {
      ...exported,
      data: {
        ...exported.data,
        todos: [{ id: 't1', title: '被篡改的任务', completed: true, focusSec: 999, createdAt: 1000 }],
      },
    };
    expect(() => parseAndValidateBackup(JSON.stringify(tampered))).toThrow('校验和');

    // Schema v2 payload missing checksum must be strictly rejected
    const missingChecksumV2 = { ...exported, checksum: '' };
    expect(() => parseAndValidateBackup(JSON.stringify(missingChecksumV2))).toThrow('校验和');

    // Built-in music tracks remain preserved during sanitization
    const builtinSanitized = sanitizeAmbienceSettingsForPortableSave({
      ...ambienceSettings,
      musicTrackId: 'builtin:warm-rhodes',
    });
    expect(builtinSanitized?.musicTrackId).toBe('builtin:warm-rhodes');

    // Legacy v1 JSON without checksum still imports cleanly
    const legacyV1 = {
      app: BACKUP_APP_ID,
      schemaVersion: 1,
      exportedAt: 1700000000000,
      data: {
        sessions: [],
        todos: [{ id: 'legacy-1', title: '旧版待办', completed: false, focusSec: 0, createdAt: 500 }],
        memos: [],
        diaries: [],
        achievements: [],
        companion: null,
      },
    };
    const parsedLegacy = parseAndValidateBackup(JSON.stringify(legacyV1));
    expect(parsedLegacy.data.todos).toHaveLength(1);
    expect(parsedLegacy.checksum).toMatch(/^fnv64:[0-9a-f]{16}$/);
  });
});
