import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const tauriMocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  listen: vi.fn(),
  setAlwaysOnTop: vi.fn(),
  isAlwaysOnTop: vi.fn(),
  isMaximized: vi.fn(),
  unmaximize: vi.fn(),
  setSize: vi.fn(),
  startDragging: vi.fn(),
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: tauriMocks.invoke,
}));

vi.mock('@tauri-apps/api/event', () => ({
  listen: tauriMocks.listen,
}));

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    setAlwaysOnTop: tauriMocks.setAlwaysOnTop,
    isAlwaysOnTop: tauriMocks.isAlwaysOnTop,
    isMaximized: tauriMocks.isMaximized,
    unmaximize: tauriMocks.unmaximize,
    setSize: tauriMocks.setSize,
    startDragging: tauriMocks.startDragging,
  }),
}));

import type { PetCommandPayload, PetStateSnapshot, SchedulerAlarmPayload } from '../types/ui';
import {
  broadcastPetSnapshot,
  COMPACT_WINDOW_SIZE,
  emitPetCommand,
  enterDesktopPetMode,
  exitDesktopPetMode,
  getDesktopCloseBehavior,
  getNativeSavesDirInfo,
  getWindowAlwaysOnTop,
  isDesktopRuntime,
  listNativeSaveSnapshots,
  openNativeSavesFolder,
  PET_COMMAND_EVENT,
  PET_REQUEST_SYNC_EVENT,
  PET_STATE_SYNC_EVENT,
  pickNativeSavesDir,
  readNativeSaveSnapshot,
  SCHEDULER_ALARM_EVENT,
  setCompactWindowMode,
  setDesktopCloseBehavior,
  setDesktopPetSize,
  setNativeCustomSavesDir,
  setWindowAlwaysOnTop,
  showDesktopPetContextMenu,
  STANDARD_WINDOW_SIZE,
  startCurrentWindowDragging,
  subscribePetCommands,
  subscribePetStateSync,
  subscribePetSyncRequests,
  subscribeSchedulerAlarms,
  subscribeWindowAlwaysOnTop,
  syncDesktopScheduler,
  WINDOW_PIN_CHANGED_EVENT,
  writeNativeSaveSnapshot,
  type DesktopSchedulerSyncPayload,
} from './desktopWindow';

const SAMPLE_SNAPSHOT: PetStateSnapshot = {
  packId: 'xiaoyu',
  characterName: '小屿',
  timerMode: 'pomodoro',
  timerStatus: 'running',
  timerPhase: 'focus',
  remainingSec: 1200,
  elapsedSec: 300,
  pomodoroTotalSec: 1500,
  activeTodoTitle: '写完桌宠交互',
  bubbleText: null,
  alertTitle: null,
  nextMilestoneLabel: '10h 窗前旅伴',
  todayPomodoros: 3,
};

const SAMPLE_SCHEDULER_PAYLOAD: DesktopSchedulerSyncPayload = {
  timerTargetEpochMs: 1765770000000,
  timerPhase: 'focus',
  timerTitle: '专注完成',
  schedules: [
    {
      id: 'sched-1',
      title: '喝水休息',
      timeOfDay: '15:00',
      date: null,
      repeat: 'daily',
      enabled: true,
      remindWithVoice: true,
      lastTriggeredDate: null,
    },
  ],
};

describe('desktopWindow', () => {
  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    Object.values(tauriMocks).forEach((fn) => fn.mockReset());
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('safely degrades in pure web runtime', async () => {
    expect(isDesktopRuntime()).toBe(false);
    expect(await getWindowAlwaysOnTop()).toBe(false);
    expect(await setWindowAlwaysOnTop(true)).toBe(false);
    expect(await getDesktopCloseBehavior()).toBe('pet');
    expect(await setDesktopCloseBehavior('tray')).toBe(false);
    expect(await enterDesktopPetMode()).toBe(false);
    expect(await exitDesktopPetMode()).toBe(false);
    expect(await setDesktopPetSize('lg')).toBe(false);
    expect(await broadcastPetSnapshot(SAMPLE_SNAPSHOT)).toBe(false);
    expect(await emitPetCommand({ action: 'toggle-timer' })).toBe(false);
    expect(await syncDesktopScheduler(SAMPLE_SCHEDULER_PAYLOAD)).toBe(false);
    expect(await startCurrentWindowDragging()).toBe(false);
    expect(await writeNativeSaveSnapshot('latest.json', '{}')).toBeNull();
    expect(await listNativeSaveSnapshots()).toEqual([]);
    expect(await readNativeSaveSnapshot('latest.json')).toBeNull();
    expect(await openNativeSavesFolder()).toBeNull();
    expect(await getNativeSavesDirInfo()).toBeNull();
    expect((await setNativeCustomSavesDir('D:\\Saves')).ok).toBe(false);
    expect((await pickNativeSavesDir()).ok).toBe(false);

    const listener = vi.fn();
    subscribeWindowAlwaysOnTop(listener)();
    subscribePetStateSync(listener)();
    subscribePetCommands(listener)();
    subscribeSchedulerAlarms(listener)();

    expect(tauriMocks.invoke).not.toHaveBeenCalled();
    expect(tauriMocks.listen).not.toHaveBeenCalled();
    expect(tauriMocks.startDragging).not.toHaveBeenCalled();
  });

  it('invokes Rust pin commands and subscribes to tray pin events in desktop runtime', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    tauriMocks.invoke.mockResolvedValueOnce(true).mockResolvedValueOnce(true);

    let eventHandler: ((event: { payload: boolean }) => void) | undefined;
    const unlistenMock = vi.fn();
    tauriMocks.listen.mockImplementation(
      async (_name: string, cb: (event: { payload: boolean }) => void) => {
        eventHandler = cb;
        return unlistenMock;
      },
    );

    expect(isDesktopRuntime()).toBe(true);
    expect(await getWindowAlwaysOnTop()).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('get_always_on_top');

    expect(await setWindowAlwaysOnTop(true)).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('set_always_on_top', { pinned: true });

    const onPinChange = vi.fn();
    const unsub = subscribeWindowAlwaysOnTop(onPinChange);
    await Promise.resolve();

    expect(tauriMocks.listen).toHaveBeenCalledWith(
      WINDOW_PIN_CHANGED_EVENT,
      expect.any(Function),
    );
    eventHandler?.({ payload: false });
    expect(onPinChange).toHaveBeenCalledWith(false);

    unsub();
    expect(unlistenMock).toHaveBeenCalledTimes(1);
  });

  it('unmaximizes before resizing when toggling compact/standard window mode from a maximized state', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const callOrder: string[] = [];
    tauriMocks.isMaximized.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    tauriMocks.unmaximize.mockImplementation(async () => {
      callOrder.push('unmaximize');
    });
    tauriMocks.setSize.mockImplementation(async (size: { width: number; height: number }) => {
      callOrder.push(`setSize:${size.width}x${size.height}`);
    });

    expect(await setCompactWindowMode(true)).toBe(true);
    expect(callOrder).toEqual([
      'unmaximize',
      `setSize:${COMPACT_WINDOW_SIZE.width}x${COMPACT_WINDOW_SIZE.height}`,
    ]);

    callOrder.length = 0;
    expect(await setCompactWindowMode(false)).toBe(true);
    expect(callOrder).toEqual([
      `setSize:${STANDARD_WINDOW_SIZE.width}x${STANDARD_WINDOW_SIZE.height}`,
    ]);
  });

  it('invokes Q-pet and background scheduler Rust commands in desktop runtime', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    tauriMocks.invoke.mockResolvedValue('tray');
    tauriMocks.startDragging.mockResolvedValue(undefined);

    expect(await getDesktopCloseBehavior()).toBe('tray');
    expect(tauriMocks.invoke).toHaveBeenCalledWith('get_close_behavior');

    expect(await setDesktopCloseBehavior('exit')).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('set_close_behavior', { mode: 'exit' });

    expect(await enterDesktopPetMode()).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('enter_pet_mode');

    expect(await exitDesktopPetMode()).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('exit_pet_mode');

    expect(await setDesktopPetSize('sm')).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('set_pet_size', { preset: 'sm' });

    expect(await showDesktopPetContextMenu({ timerRunning: true, packId: 'eri' })).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('show_pet_context_menu', {
      timerRunning: true,
      packId: 'eri',
    });

    expect(await broadcastPetSnapshot(SAMPLE_SNAPSHOT)).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('broadcast_pet_snapshot', {
      snapshot: SAMPLE_SNAPSHOT,
    });

    const command: PetCommandPayload = { action: 'switch-pack', payload: 'eri' };
    expect(await emitPetCommand(command)).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('emit_pet_command', { command });

    expect(await syncDesktopScheduler(SAMPLE_SCHEDULER_PAYLOAD)).toBe(true);
    expect(tauriMocks.invoke).toHaveBeenCalledWith('sync_scheduler_state', {
      payload: SAMPLE_SCHEDULER_PAYLOAD,
    });

    expect(await startCurrentWindowDragging()).toBe(true);
    expect(tauriMocks.startDragging).toHaveBeenCalledTimes(1);

    tauriMocks.invoke
      .mockResolvedValueOnce({ filename: 'manual-1.json', sizeBytes: 120, modifiedAtMs: 12345 })
      .mockResolvedValueOnce([{ filename: 'latest.json', sizeBytes: 120, modifiedAtMs: 12345 }])
      .mockResolvedValueOnce('{"app":"lofi-chill-space"}')
      .mockResolvedValueOnce('C:\\Users\\test\\AppData\\Roaming\\com.lofichillspace.app\\saves');

    expect(await writeNativeSaveSnapshot('manual-1.json', '{}', true)).toEqual({
      filename: 'manual-1.json',
      sizeBytes: 120,
      modifiedAtMs: 12345,
    });
    expect(await listNativeSaveSnapshots()).toHaveLength(1);
    expect(await readNativeSaveSnapshot('latest.json')).toBe('{"app":"lofi-chill-space"}');
    expect(await openNativeSavesFolder()).toContain('saves');

    tauriMocks.invoke
      .mockResolvedValueOnce({
        currentDir: 'D:\\Sync\\ChillSpace',
        defaultDir: 'C:\\AppData\\saves',
        isCustom: true,
      })
      .mockResolvedValueOnce('D:\\Sync\\ChillSpace')
      .mockResolvedValueOnce({
        currentDir: 'D:\\Sync\\ChillSpace',
        defaultDir: 'C:\\AppData\\saves',
        isCustom: true,
      });

    expect(await getNativeSavesDirInfo()).toEqual({
      currentDir: 'D:\\Sync\\ChillSpace',
      defaultDir: 'C:\\AppData\\saves',
      isCustom: true,
    });
    expect(await pickNativeSavesDir()).toEqual({ ok: true, path: 'D:\\Sync\\ChillSpace' });
    expect(await setNativeCustomSavesDir('D:\\Sync\\ChillSpace')).toEqual({
      ok: true,
      info: {
        currentDir: 'D:\\Sync\\ChillSpace',
        defaultDir: 'C:\\AppData\\saves',
        isCustom: true,
      },
    });
  });

  it('subscribes to pet snapshot, pet command, and scheduler alarm events cleanly', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const handlers = new Map<string, (event: { payload: unknown }) => void>();
    const unlistenMocks: ReturnType<typeof vi.fn>[] = [];

    tauriMocks.listen.mockImplementation(
      async (name: string, cb: (event: { payload: unknown }) => void) => {
        handlers.set(name, cb);
        const unlisten = vi.fn();
        unlistenMocks.push(unlisten);
        return unlisten;
      },
    );

    const onSnapshot = vi.fn();
    const onCommand = vi.fn();
    const onAlarm = vi.fn();
    const onSyncRequest = vi.fn();

    const unsubSnapshot = subscribePetStateSync(onSnapshot);
    const unsubCommand = subscribePetCommands(onCommand);
    const unsubAlarm = subscribeSchedulerAlarms(onAlarm);
    const unsubSyncRequest = subscribePetSyncRequests(onSyncRequest);
    await Promise.resolve();

    handlers.get(PET_STATE_SYNC_EVENT)?.({ payload: SAMPLE_SNAPSHOT });
    expect(onSnapshot).toHaveBeenCalledWith(SAMPLE_SNAPSHOT);

    handlers.get(PET_REQUEST_SYNC_EVENT)?.({ payload: null });
    expect(onSyncRequest).toHaveBeenCalledTimes(1);

    const cmd: PetCommandPayload = { action: 'toggle-timer' };
    handlers.get(PET_COMMAND_EVENT)?.({ payload: cmd });
    expect(onCommand).toHaveBeenCalledWith(cmd);

    const alarm: SchedulerAlarmPayload = {
      kind: 'schedule',
      scheduleId: 'sched-1',
      title: '喝水休息',
      timeOfDay: '15:00',
      remindWithVoice: true,
      firedAt: 1765770000000,
    };
    handlers.get(SCHEDULER_ALARM_EVENT)?.({ payload: alarm });
    expect(onAlarm).toHaveBeenCalledWith(alarm);

    unsubSnapshot();
    unsubCommand();
    unsubAlarm();
    unsubSyncRequest();
    expect(unlistenMocks).toHaveLength(4);
    for (const fn of unlistenMocks) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
  });
});
