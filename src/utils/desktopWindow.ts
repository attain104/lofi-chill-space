import { LogicalSize } from '@tauri-apps/api/dpi';
import { getCurrentWindow } from '@tauri-apps/api/window';

export function isDesktopRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function setWindowAlwaysOnTop(pinned: boolean): Promise<boolean> {
  if (!isDesktopRuntime()) return false;
  try {
    await getCurrentWindow().setAlwaysOnTop(pinned);
    return true;
  } catch {
    return false;
  }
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
