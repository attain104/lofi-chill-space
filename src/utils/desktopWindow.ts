import { invoke } from '@tauri-apps/api/core';
import { LogicalSize } from '@tauri-apps/api/dpi';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';

export const WINDOW_PIN_CHANGED_EVENT = 'window-pin-changed';

export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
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
  if (!isDesktopRuntime()) return () => {};

  let disposed = false;
  let unlistenFn: (() => void) | null = null;

  void listen<boolean>(WINDOW_PIN_CHANGED_EVENT, (event) => {
    if (!disposed) {
      listener(Boolean(event.payload));
    }
  })
    .then((unlisten) => {
      if (disposed) {
        unlisten();
      } else {
        unlistenFn = unlisten;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    if (unlistenFn) {
      unlistenFn();
      unlistenFn = null;
    }
  };
}

export async function setCompactWindowMode(compact: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    const win = getCurrentWindow();
    const target = compact ? new LogicalSize(480, 360) : new LogicalSize(1200, 760);
    await win.setSize(target);
    return true;
  } catch {
    return false;
  }
}
