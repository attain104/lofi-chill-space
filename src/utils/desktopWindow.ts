import { invoke } from '@tauri-apps/api/core';
import { LogicalSize } from '@tauri-apps/api/dpi';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { CloseBehavior, PetSizePreset } from '../types';
import type {
  PetCommandPayload,
  PetStateSnapshot,
  SchedulerAlarmPayload,
} from '../types/ui';

export const WINDOW_PIN_CHANGED_EVENT = 'window-pin-changed';
export const PET_STATE_SYNC_EVENT = 'pet-state-sync';
export const PET_COMMAND_EVENT = 'pet-command';
export const SCHEDULER_ALARM_EVENT = 'scheduler-alarm';

export interface DesktopScheduledItemSync {
  id: string;
  title: string;
  timeOfDay: string;
  date?: string | null;
  repeat: 'once' | 'daily' | 'weekdays';
  enabled: boolean;
  remindWithVoice?: boolean;
  lastTriggeredDate?: string | null;
  completedDate?: string | null;
}

export interface DesktopSchedulerSyncPayload {
  timerTargetEpochMs: number | null;
  timerPhase: 'focus' | 'break' | null;
  timerTitle: string | null;
  schedules: DesktopScheduledItemSync[];
}

export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const pendingListenerRegistrations = new Set<Promise<boolean>>();

function subscribeDesktopEvent<T>(
  eventName: string,
  handler: (payload: T) => void,
): () => void {
  if (!isDesktopRuntime()) return () => {};

  let disposed = false;
  let unlistenFn: (() => void) | null = null;

  const regPromise: Promise<boolean> = listen<T>(eventName, (event) => {
    if (!disposed) {
      handler(event.payload);
    }
  })
    .then((unlisten) => {
      if (disposed) {
        unlisten();
      } else {
        unlistenFn = unlisten;
      }
      return true;
    })
    .catch(() => false)
    .finally(() => {
      pendingListenerRegistrations.delete(regPromise);
    });

  pendingListenerRegistrations.add(regPromise);

  return () => {
    disposed = true;
    if (unlistenFn) {
      unlistenFn();
      unlistenFn = null;
    }
  };
}

export async function getWindowAlwaysOnTop(): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    return await invoke<boolean>('get_always_on_top');
  } catch {
    try {
      return await getCurrentWindow().isAlwaysOnTop();
    } catch {
      return false;
    }
  }
}

export async function setWindowAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<boolean>('set_always_on_top', { pinned });
    return true;
  } catch {
    try {
      await getCurrentWindow().setAlwaysOnTop(pinned);
      return true;
    } catch {
      return false;
    }
  }
}

export function subscribeWindowAlwaysOnTop(
  listener: (pinned: boolean) => void,
): () => void {
  return subscribeDesktopEvent<boolean>(WINDOW_PIN_CHANGED_EVENT, (payload) => {
    listener(Boolean(payload));
  });
}

export const COMPACT_WINDOW_SIZE = { width: 480, height: 360 } as const;
export const STANDARD_WINDOW_SIZE = { width: 1200, height: 760 } as const;

export async function setCompactWindowMode(compact: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    const win = getCurrentWindow();
    // On Windows, calling setSize() while the window is maximized fails or leaves
    // the OS maximized state stuck. Exit maximize first so both compact/restore work cleanly.
    try {
      if (typeof win.isMaximized === 'function' && (await win.isMaximized())) {
        await win.unmaximize();
      }
    } catch {
      // Proceed to setSize if maximize query is unavailable
    }
    const target = compact
      ? new LogicalSize(COMPACT_WINDOW_SIZE.width, COMPACT_WINDOW_SIZE.height)
      : new LogicalSize(STANDARD_WINDOW_SIZE.width, STANDARD_WINDOW_SIZE.height);
    await win.setSize(target);
    return true;
  } catch {
    return false;
  }
}

export async function getDesktopCloseBehavior(): Promise<CloseBehavior> {
  if (!isDesktopRuntime()) return 'pet';
  try {
    const value = await invoke<string>('get_close_behavior');
    if (value === 'pet' || value === 'tray' || value === 'exit') {
      return value;
    }
    return 'pet';
  } catch {
    return 'pet';
  }
}

export async function setDesktopCloseBehavior(mode: CloseBehavior): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<string>('set_close_behavior', { mode });
    return true;
  } catch {
    return false;
  }
}

export async function enterDesktopPetMode(): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<void>('enter_pet_mode');
    return true;
  } catch {
    return false;
  }
}

export async function exitDesktopPetMode(): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<void>('exit_pet_mode');
    return true;
  } catch {
    return false;
  }
}

export async function setDesktopPetSize(preset: PetSizePreset): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<string>('set_pet_size', { preset });
    return true;
  } catch {
    return false;
  }
}

export async function broadcastPetSnapshot(snapshot: PetStateSnapshot): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<void>('broadcast_pet_snapshot', { snapshot });
    return true;
  } catch {
    return false;
  }
}

export async function emitPetCommand(command: PetCommandPayload): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<void>('emit_pet_command', { command });
    return true;
  } catch {
    return false;
  }
}

export async function notifyPetWindowReady(): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    // Wait until all async Tauri listen() registrations succeed before Rust drains queued alarms
    if (pendingListenerRegistrations.size > 0) {
      const results = await Promise.all(Array.from(pendingListenerRegistrations));
      if (results.some((ok) => !ok)) {
        return false;
      }
    }
    await invoke<void>('pet_window_ready');
    return true;
  } catch {
    return false;
  }
}

export async function syncDesktopScheduler(
  payload: DesktopSchedulerSyncPayload,
): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await invoke<void>('sync_scheduler_state', { payload });
    return true;
  } catch {
    return false;
  }
}

export async function startCurrentWindowDragging(): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await getCurrentWindow().startDragging();
    return true;
  } catch {
    return false;
  }
}

export function subscribePetStateSync(
  handler: (snapshot: PetStateSnapshot) => void,
): () => void {
  return subscribeDesktopEvent<PetStateSnapshot>(PET_STATE_SYNC_EVENT, handler);
}

export function subscribePetCommands(
  handler: (command: PetCommandPayload) => void,
): () => void {
  return subscribeDesktopEvent<PetCommandPayload>(PET_COMMAND_EVENT, handler);
}

export function subscribeSchedulerAlarms(
  handler: (alarm: SchedulerAlarmPayload) => void,
): () => void {
  return subscribeDesktopEvent<SchedulerAlarmPayload>(SCHEDULER_ALARM_EVENT, handler);
}
