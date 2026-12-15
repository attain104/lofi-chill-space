import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeTableMock<T extends Record<string, unknown>>(keyField = 'id') {
  let rows: T[] = [];
  return {
    reset: () => {
      rows = [];
    },
    getRows: () => rows,
    count: vi.fn(async () => rows.length),
    toArray: vi.fn(async () => [...rows]),
    get: vi.fn(async (key: unknown) => rows.find((r) => r[keyField] === key) ?? rows[0]),
    clear: vi.fn(async () => {
      rows = [];
    }),
    bulkPut: vi.fn(async (items: T[]) => {
      rows = [...items];
    }),
    put: vi.fn(async (item: T) => {
      const key = item[keyField];
      const idx = rows.findIndex((r) => r[keyField] === key);
      if (idx >= 0) {
        rows[idx] = item;
      } else {
        rows.push(item);
      }
      return key;
    }),
    delete: vi.fn(async (key: unknown) => {
      rows = rows.filter((r) => r[keyField] !== key);
    }),
    bulkDelete: vi.fn(async (keys: unknown[]) => {
      const keySet = new Set(keys);
      rows = rows.filter((r) => !keySet.has(r[keyField]));
    }),
    update: vi.fn(async (key: unknown, changes: Partial<T>) => {
      const idx = rows.findIndex((r) => r[keyField] === key);
      if (idx >= 0) {
        rows[idx] = { ...rows[idx]!, ...changes };
        return 1;
      }
      return 0;
    }),
    where: vi.fn((field: string) => ({
      equals: (val: unknown) => ({
        modify: vi.fn(async (fn: (row: T) => void) => {
          let count = 0;
          for (const row of rows) {
            if (row[field] === val) {
              fn(row);
              count += 1;
            }
          }
          return count;
        }),
      }),
    })),
    orderBy: vi.fn(() => ({
      toArray: vi.fn(async () => [...rows]),
      reverse: () => ({
        toArray: vi.fn(async () => [...rows].reverse()),
      }),
    })),
  };
}

const dbTables = vi.hoisted(() => ({
  sessions: makeTableMock('sessionId'),
  todos: makeTableMock('id'),
  memos: makeTableMock('id'),
  diaries: makeTableMock('date'),
  achievements: makeTableMock('id'),
  companion: makeTableMock('id'),
  schedules: makeTableMock('id'),
  focusLogs: makeTableMock('id'),
  saveSnapshots: makeTableMock('id'),
}));

vi.mock('../db/database', () => ({
  db: {
    ...dbTables,
    transaction: vi.fn(async (_mode: string, _tables: unknown[], cb: () => Promise<void>) => cb()),
  },
}));

import { exportLocalBackup } from '../db';
import {
  classifyAiRequestError,
  isLocalLlmEndpoint,
  requestRawChatCompletion,
} from '../engines/aiDialogueEngine';
import {
  CompanionRigEngine,
  ERI_RIG_MANIFEST,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../engines/companionRigEngine';
import { translateStudyText } from '../engines/plugins/quickTranslatePlugin';
import { restoreBackupPayloadSafely } from '../hooks/saveService';
import { findDueWebSchedules } from '../hooks/useTimerOrchestrator';
import { PetApp } from '../pet/PetApp';
import { useProductivityStore } from '../store/useProductivityStore';
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_SPACE_SETTINGS,
  DEFAULT_VOICE_SETTINGS,
  useSpaceStore,
} from '../store/useSpaceStore';
import type { AiDialogueSettings, ScheduleItem } from '../types';

describe('v0.7.0 blind-test regression fixes', () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.values(dbTables).forEach((t) => t.reset());
    useSpaceStore.getState().resetSettings();
    useProductivityStore.setState({
      loaded: true,
      todos: [],
      memos: [],
      diaries: [],
      schedules: [],
      focusLogs: [],
      activeTodoId: null,
      pendingFocusSec: 0,
      pendingTodoId: null,
      roundFocusByTodo: {},
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('P1-01: clears local AI & custom TTS API keys on cross-origin redacted backup restore, while preserving same-origin keys', async () => {
    useSpaceStore.getState().updateAiSettings({
      endpoint: 'https://api.provider-a.example/v1/chat/completions',
      apiKey: 'sk-provider-a-secret',
      model: 'gpt-4.1-mini',
      enabled: true,
    });
    useSpaceStore.getState().updateVoiceSettings({
      provider: 'openai',
      customEndpoint: 'https://tts.provider-a.example/v1/audio/speech',
      customApiKey: 'sk-tts-a-secret',
    });

    // Same-origin redacted backup -> BOTH keys survive
    const sameOriginBackup = await exportLocalBackup({
      spaceSettings: {
        ...DEFAULT_SPACE_SETTINGS,
        ai: {
          ...DEFAULT_AI_SETTINGS,
          endpoint: 'https://api.provider-a.example/v1',
          apiKey: '',
          model: 'gpt-4.1-mini',
        },
        voice: {
          ...DEFAULT_VOICE_SETTINGS,
          provider: 'openai',
          customEndpoint: 'https://tts.provider-a.example/v1/audio/speech',
          customApiKey: '',
        },
      },
    });
    const sameRes = await restoreBackupPayloadSafely(sameOriginBackup, {
      skipPreRestoreSnapshot: true,
      onDataRestored: async () => {},
    });
    expect(sameRes.clearedCredentialKinds).toEqual([]);
    expect(useSpaceStore.getState().settings.ai?.apiKey).toBe('sk-provider-a-secret');
    expect(useSpaceStore.getState().settings.voice.customApiKey).toBe('sk-tts-a-secret');

    // Cross-origin redacted backup -> BOTH keys MUST be cleared so secrets never leak to provider B
    const crossOriginBackup = await exportLocalBackup({
      spaceSettings: {
        ...DEFAULT_SPACE_SETTINGS,
        ai: {
          ...DEFAULT_AI_SETTINGS,
          endpoint: 'https://api.provider-b.example/v1/chat/completions',
          apiKey: '',
          model: 'claude-sonnet-4-6',
        },
        voice: {
          ...DEFAULT_VOICE_SETTINGS,
          provider: 'openai',
          customEndpoint: 'https://tts.provider-b.example/v1/audio/speech',
          customApiKey: '',
        },
      },
    });
    const crossRes = await restoreBackupPayloadSafely(crossOriginBackup, {
      skipPreRestoreSnapshot: true,
      onDataRestored: async () => {},
    });
    expect(crossRes.clearedCredentialKinds).toEqual(['ai', 'voice']);
    expect(useSpaceStore.getState().settings.ai?.apiKey).toBe('');
    expect(useSpaceStore.getState().settings.voice.customApiKey).toBe('');
  });

  it('P1-02 & P1-03: snooze preserves recurring timeOfDay, fires via snoozedUntilEpochMs, and catches cross-midnight schedules', async () => {
    const created = await useProductivityStore.getState().addSchedule({
      title: '每日晨会',
      timeOfDay: '09:00',
      repeat: 'daily',
      remindWithVoice: true,
    });
    expect(created).not.toBeNull();
    const id = created!.id;

    // Mark triggered today, then snooze 5 minutes -> recurring timeOfDay stays '09:00'
    await useProductivityStore.getState().markScheduleTriggeredToday(id, '2026-12-15');
    const snoozeBase = new Date(2026, 11, 15, 9, 0, 10).getTime();
    vi.spyOn(Date, 'now').mockReturnValue(snoozeBase);
    const snoozeLabel = await useProductivityStore.getState().snoozeSchedule(id, 5);
    expect(snoozeLabel).toBe('09:05');

    const snoozedItem = useProductivityStore.getState().schedules.find((s) => s.id === id)!;
    expect(snoozedItem.timeOfDay).toBe('09:00');
    expect(snoozedItem.snoozedUntilEpochMs).toBe(snoozeBase + 5 * 60_000);

    // Snooze fires cleanly at 09:05:20 even though lastTriggeredDate is already today
    const dueSnooze = findDueWebSchedules(
      [snoozedItem],
      new Date(2026, 11, 15, 9, 5, 20).getTime(),
    );
    expect(dueSnooze).toHaveLength(1);
    expect(dueSnooze[0]?.isSnooze).toBe(true);
    expect(dueSnooze[0]?.displayTimeOfDay).toBe('09:05');

    // Cross-midnight catch-up: 23:59 daily schedule wakes at 00:00:45 next day
    const lateSchedule: ScheduleItem = {
      id: 'sched-late',
      title: '睡前整理',
      timeOfDay: '23:59',
      repeat: 'daily',
      enabled: true,
      createdAt: 1,
      updatedAt: 1,
    };
    const crossMidnightMatches = findDueWebSchedules(
      [lateSchedule],
      new Date(2026, 11, 16, 0, 0, 45).getTime(),
    );
    expect(crossMidnightMatches).toHaveLength(1);
    expect(crossMidnightMatches[0]?.triggerDateKey).toBe('2026-12-15');
  });

  it('P2-10: credits completed Pomodoro to the task with the longest focus time in that round', async () => {
    await useProductivityStore.getState().addTodo('主任务 A');
    await useProductivityStore.getState().addTodo('临时任务 B');
    const [todoA, todoB] = useProductivityStore.getState().todos;
    expect(todoA && todoB).toBeTruthy();

    await useProductivityStore.getState().setActiveTodo(todoA!.id);
    useProductivityStore.getState().creditFocus(1440);
    await useProductivityStore.getState().setActiveTodo(todoB!.id);
    useProductivityStore.getState().creditFocus(60);

    await useProductivityStore.getState().creditPomodoro();

    const updatedA = useProductivityStore.getState().todos.find((t) => t.id === todoA!.id)!;
    const updatedB = useProductivityStore.getState().todos.find((t) => t.id === todoB!.id)!;
    expect(updatedA.pomodoros).toBe(1);
    expect(updatedB.pomodoros ?? 0).toBe(0);
  });

  it('P2-11: explicitly clears activeTodoId when restoring a backup whose activeTodoId is null', async () => {
    await useProductivityStore.getState().addTodo('保留待办');
    const todoId = useProductivityStore.getState().todos[0]!.id;
    expect(useProductivityStore.getState().activeTodoId).toBe(todoId);

    const backupWithNullActive = await exportLocalBackup({
      spaceSettings: DEFAULT_SPACE_SETTINGS,
      activeTodoId: null,
    });

    // Local store still has todoId selected before restore
    expect(useProductivityStore.getState().activeTodoId).toBe(todoId);

    await restoreBackupPayloadSafely(backupWithNullActive, {
      skipPreRestoreSnapshot: true,
      onDataRestored: async () => {
        await useProductivityStore.getState().load();
      },
    });

    expect(useProductivityStore.getState().activeTodoId).toBeNull();
  });

  it('P2-01: quickTranslate rejects keyless cloud endpoints upfront, allows keyless localhost Ollama, and detects static HTML proxy fallback', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const cloudNoKey: AiDialogueSettings = {
      ...DEFAULT_AI_SETTINGS,
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      apiKey: '',
      model: 'deepseek-chat',
    };

    const res = await translateStudyText('serendipity', 'zh', cloudNoKey);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.needsAiConfig).toBe(true);
      expect(res.error).toContain('API Key');
    }
    expect(fetchSpy).not.toHaveBeenCalled();

    // Local Ollama endpoint is allowed without an API key
    expect(isLocalLlmEndpoint('http://127.0.0.1:11434/v1/chat/completions')).toBe(true);
    expect(isLocalLlmEndpoint('https://api.deepseek.com/v1/chat/completions')).toBe(false);

    // Static site returning HTML 200 on /__ai/chat produces a clean deployment message
    fetchSpy.mockResolvedValueOnce(
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );
    await expect(
      requestRawChatCompletion({
        endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
        model: 'qwen2.5:7b',
        messages: [{ role: 'user', content: 'hi' }],
        temperature: 0.2,
        maxTokens: 64,
        timeoutMs: 4000,
        jsonMode: true,
      }),
    ).rejects.toThrow('纯静态网页环境');

    const authClassified = classifyAiRequestError(
      'AI 接口返回 HTTP 401：{"error":{"message":"Authentication Fails"}}',
    );
    expect(authClassified.needsAiConfig).toBe(true);
    expect(authClassified.message).toContain('鉴权失败');
  });

  it('P2-02 & P2-07: keeps all desk props inside 16:10 safe zone [68, 1276] and renders Eri flip-clock safely', () => {
    for (const manifest of [XIAOYU_RIG_MANIFEST, ERI_RIG_MANIFEST]) {
      for (const prop of manifest.deskProps ?? []) {
        const rect = prop.drawRect ?? prop.hitRect;
        expect(rect.minX, `${manifest.id}:${prop.id}.drawRect.minX`).toBeGreaterThanOrEqual(68);
        expect(rect.maxX, `${manifest.id}:${prop.id}.drawRect.maxX`).toBeLessThanOrEqual(1276);
        expect(prop.hitRect.minX, `${manifest.id}:${prop.id}.hitRect.minX`).toBeGreaterThanOrEqual(68);
        expect(prop.hitRect.maxX, `${manifest.id}:${prop.id}.hitRect.maxX`).toBeLessThanOrEqual(1276);
      }
    }

    const eriClock = ERI_RIG_MANIFEST.deskProps?.find((p) => p.id === 'clock');
    expect(eriClock?.ambientEffect).toBe('flip-clock');

    // Renders safely even on headless mock canvas lacking fillText
    const assets: LoadedRigAssets = {
      images: new Map([
        [ERI_RIG_MANIFEST.staticLayers.roomDesk, { naturalWidth: 1344, naturalHeight: 756 } as HTMLImageElement],
        [ERI_RIG_MANIFEST.head.base, { naturalWidth: 1344, naturalHeight: 756 } as HTMLImageElement],
        [eriClock!.stateAssets.default!, { naturalWidth: 360, naturalHeight: 266 } as HTMLImageElement],
      ]),
      ready: true,
    };
    const mockCtx = {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      clearRect: () => {},
      fillRect: () => {},
      beginPath: () => {},
      rect: () => {},
      ellipse: () => {},
      arc: () => {},
      clip: () => {},
      fill: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      transform: () => {},
      drawImage: () => {},
    } as unknown as CanvasRenderingContext2D;

    const engine = new CompanionRigEngine(ERI_RIG_MANIFEST);
    expect(() =>
      engine.stepAndRender(
        mockCtx,
        assets,
        {
          pose: 'idle',
          expression: 'cool',
          hairstyle: 'bun',
          glassesOn: false,
          lampLit: false,
          musicPlaying: false,
          speaking: false,
          speechLevel: null,
          pointerX: 0,
          pointerY: 0,
          pointerActive: false,
          reactionBoost: 0,
          reducedMotion: false,
          debug: null,
        },
        0.016,
      ),
    ).not.toThrow();
  });

  it('P1-04 & P2-06: standalone Web PetApp syncs stored companionPack, has zero nested buttons, and ticks down when started', () => {
    vi.useFakeTimers();
    window.localStorage.setItem(
      'chillspace-space-settings',
      JSON.stringify({
        state: {
          settings: {
            theme: 'night',
            companionPack: 'eri',
          },
        },
        version: 0,
      }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(createElement(PetApp));
    });

    expect(container.textContent).toContain('绘里');
    expect(container.querySelectorAll('[role="button"] button')).toHaveLength(0);

    const startBtn = container.querySelector<HTMLButtonElement>('button[aria-label="开始计时"]');
    expect(startBtn).not.toBeNull();
    act(() => {
      startBtn!.click();
    });
    expect(container.textContent).toContain('25:00');
    expect(container.textContent).toContain('专注');

    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(container.textContent).toContain('24:57');

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
