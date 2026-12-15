import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const desktopMocks = vi.hoisted(() => ({
  isDesktopRuntime: vi.fn(() => true),
  getWindowAlwaysOnTop: vi.fn(async () => false),
  setWindowAlwaysOnTop: vi.fn(async () => true),
  isCurrentWindowVisible: vi.fn(async () => true),
  subscribeWindowAlwaysOnTop: vi.fn(() => () => {}),
  subscribeMainWindowVisibility: vi.fn(() => () => {}),
  setCompactWindowMode: vi.fn(async () => true),
  setDesktopCloseBehavior: vi.fn(async () => true),
  enterDesktopPetMode: vi.fn(async () => true),
  setDesktopPetSize: vi.fn(async () => true),
}));

vi.mock('../utils/desktopWindow', () => desktopMocks);

import {
  useDesktopWindowSync,
  type DesktopWindowSyncResult,
} from './useDesktopWindowSync';

function createViewportController(initialWidth: number, initialHeight: number) {
  let width = initialWidth;
  let height = initialHeight;
  const mqListeners = new Set<(e: MediaQueryListEvent) => void>();

  const applyDimensions = (w: number, h: number) => {
    width = w;
    height = h;
    Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: h, configurable: true });
  };

  applyDimensions(initialWidth, initialHeight);

  const mq: MediaQueryList = {
    get matches() {
      return width <= 640 || height <= 460;
    },
    media: '(max-width: 640px), (max-height: 460px)',
    onchange: null,
    addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') {
        mqListeners.add(listener as (e: MediaQueryListEvent) => void);
      }
    },
    removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') {
        mqListeners.delete(listener as (e: MediaQueryListEvent) => void);
      }
    },
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => true,
  };

  Object.defineProperty(window, 'matchMedia', {
    value: vi.fn().mockReturnValue(mq),
    writable: true,
    configurable: true,
  });

  return {
    resize(w: number, h: number, emitMediaChange = true) {
      const prevMatches = mq.matches;
      applyDimensions(w, h);
      const nextMatches = mq.matches;
      if (emitMediaChange && nextMatches !== prevMatches) {
        const evt = { matches: nextMatches, media: mq.media } as MediaQueryListEvent;
        for (const fn of mqListeners) fn(evt);
      }
      window.dispatchEvent(new Event('resize'));
    },
  };
}

describe('useDesktopWindowSync', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    desktopMocks.isDesktopRuntime.mockReturnValue(true);
    desktopMocks.getWindowAlwaysOnTop.mockResolvedValue(false);
    desktopMocks.setWindowAlwaysOnTop.mockResolvedValue(true);
    desktopMocks.isCurrentWindowVisible.mockResolvedValue(true);
    desktopMocks.subscribeWindowAlwaysOnTop.mockReturnValue(() => {});
    desktopMocks.subscribeMainWindowVisibility.mockReturnValue(() => {});
    desktopMocks.setCompactWindowMode.mockResolvedValue(true);
    desktopMocks.setDesktopCloseBehavior.mockResolvedValue(true);
    desktopMocks.enterDesktopPetMode.mockResolvedValue(true);
    desktopMocks.setDesktopPetSize.mockResolvedValue(true);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    Reflect.deleteProperty(window, 'matchMedia');
    vi.restoreAllMocks();
  });

  function mountHook() {
    let current!: DesktopWindowSyncResult;
    function Harness() {
      current = useDesktopWindowSync();
      return null;
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
      root.render(createElement(Harness));
    });
    return {
      get: () => current,
      unmount: () => {
        act(() => {
          root.unmount();
        });
      },
    };
  }

  it('exits compact layout identically whether expanded via OS maximize or via in-app restore button', () => {
    const viewport = createViewportController(1200, 760);
    const hook = mountHook();

    expect(hook.get().isCompactLayout).toBe(false);
    expect(hook.get().windowCompact).toBe(false);

    // 1) User clicks in-app "切换角落小窗伴学" -> Tauri resizes window to 480x360
    act(() => {
      hook.get().handleToggleWindowCompact();
    });
    expect(desktopMocks.setCompactWindowMode).toHaveBeenLastCalledWith(true);

    act(() => {
      viewport.resize(480, 360);
    });
    expect(hook.get().isCompactLayout).toBe(true);
    expect(hook.get().windowCompact).toBe(true);

    // 2) User enlarges via OS titlebar Maximize button (1920x1080) instead of in-app button
    act(() => {
      viewport.resize(1920, 1080);
    });
    expect(hook.get().isCompactLayout).toBe(false);
    expect(hook.get().windowCompact).toBe(false);

    // 3) Clicking compact toggle from the maximized window enters compact mode again
    act(() => {
      hook.get().handleToggleWindowCompact();
    });
    expect(desktopMocks.setCompactWindowMode).toHaveBeenLastCalledWith(true);

    hook.unmount();
  });

  it('restores to standard window when manually dragged small and user clicks restore', () => {
    const viewport = createViewportController(1200, 760);
    const hook = mountHook();

    // Manually drag window smaller than compact threshold
    act(() => {
      viewport.resize(520, 400);
    });
    expect(hook.get().isCompactLayout).toBe(true);
    expect(hook.get().windowCompact).toBe(true);

    // Clicking "恢复标准视窗" requests compact=false (standard 1200x760)
    act(() => {
      hook.get().handleToggleWindowCompact();
    });
    expect(desktopMocks.setCompactWindowMode).toHaveBeenLastCalledWith(false);

    hook.unmount();
  });

  it('ignores 0x0 minimized window frames so minimizing never triggers compact layout', () => {
    const viewport = createViewportController(1200, 760);
    const hook = mountHook();
    expect(hook.get().isCompactLayout).toBe(false);

    // Simulate Windows WebView2 reporting 0x0 while minimized
    act(() => {
      viewport.resize(0, 0);
    });
    expect(hook.get().isCompactLayout).toBe(false);
    expect(hook.get().windowCompact).toBe(false);

    hook.unmount();
  });

  it('syncs close behavior, pet size, and triggers desktop Q-pet mode', () => {
    createViewportController(1200, 760);
    const hook = mountHook();

    expect(desktopMocks.setDesktopCloseBehavior).toHaveBeenCalledWith('pet');
    expect(desktopMocks.setDesktopPetSize).toHaveBeenCalledWith('md');

    act(() => {
      hook.get().syncCloseBehavior('tray');
      hook.get().syncPetSize('lg');
      hook.get().handleEnterPetMode();
    });

    expect(desktopMocks.setDesktopCloseBehavior).toHaveBeenLastCalledWith('tray');
    expect(desktopMocks.setDesktopPetSize).toHaveBeenLastCalledWith('lg');
    expect(desktopMocks.enterDesktopPetMode).toHaveBeenCalledTimes(1);

    hook.unmount();
  });

  it('no-ops desktop pet actions safely in web runtime', () => {
    desktopMocks.isDesktopRuntime.mockReturnValue(false);
    createViewportController(1200, 760);
    const hook = mountHook();

    act(() => {
      hook.get().syncCloseBehavior('exit');
      hook.get().syncPetSize('sm');
      hook.get().handleEnterPetMode();
    });

    expect(desktopMocks.setDesktopCloseBehavior).not.toHaveBeenCalled();
    expect(desktopMocks.setDesktopPetSize).not.toHaveBeenCalled();
    expect(desktopMocks.enterDesktopPetMode).not.toHaveBeenCalled();

    hook.unmount();
  });
});
