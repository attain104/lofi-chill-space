import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const tauriMocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  listen: vi.fn(),
  setAlwaysOnTop: vi.fn(),
  isAlwaysOnTop: vi.fn(),
  setSize: vi.fn(),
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
    setSize: tauriMocks.setSize,
  }),
}));

import {
  getWindowAlwaysOnTop,
  isDesktopRuntime,
  setWindowAlwaysOnTop,
  subscribeWindowAlwaysOnTop,
  WINDOW_PIN_CHANGED_EVENT,
} from './desktopWindow';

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

    const listener = vi.fn();
    const unsub = subscribeWindowAlwaysOnTop(listener);
    unsub();

    expect(tauriMocks.invoke).not.toHaveBeenCalled();
    expect(tauriMocks.listen).not.toHaveBeenCalled();
  });

  it('invokes Rust pin commands and subscribes to tray pin events in desktop runtime', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    tauriMocks.invoke.mockResolvedValueOnce(true).mockResolvedValueOnce(true);

    let eventHandler: ((event: { payload: boolean }) => void) | undefined;
    const unlistenMock = vi.fn();
    tauriMocks.listen.mockImplementation(async (_name: string, cb: (event: { payload: boolean }) => void) => {
      eventHandler = cb;
      return unlistenMock;
    });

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
});
