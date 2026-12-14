import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getWindowAlwaysOnTop,
  isDesktopRuntime,
  setCompactWindowMode,
  setWindowAlwaysOnTop,
  subscribeWindowAlwaysOnTop,
} from '../utils/desktopWindow';
import { useCompactViewport } from './useCompactViewport';

export interface DesktopWindowSyncResult {
  isDesktop: boolean;
  isCompactLayout: boolean;
  windowPinned: boolean;
  windowCompact: boolean;
  handleToggleWindowPin: () => void;
  handleToggleWindowCompact: () => void;
}

export function useDesktopWindowSync(): DesktopWindowSyncResult {
  const [windowPinned, setWindowPinned] = useState(false);

  const isDesktop = useMemo(() => isDesktopRuntime(), []);
  // Single source of truth: derive compact layout directly from the actual viewport size
  // so OS maximize / titlebar double-click / manual drag-resize and the in-app compact
  // toggle always stay 100% synchronized.
  const isCompactLayout = useCompactViewport();
  const windowCompact = isDesktop && isCompactLayout;

  // Sync desktop always-on-top state bidirectionally with Tauri tray menu
  useEffect(() => {
    if (!isDesktop) return;
    let active = true;
    void getWindowAlwaysOnTop().then((pinned) => {
      if (active) setWindowPinned(pinned);
    });
    const unsubscribe = subscribeWindowAlwaysOnTop((pinned) => {
      if (active) setWindowPinned(pinned);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [isDesktop]);

  const handleToggleWindowPin = useCallback(() => {
    const next = !windowPinned;
    setWindowPinned(next);
    void setWindowAlwaysOnTop(next).then((ok) => {
      if (!ok) setWindowPinned(!next);
    });
  }, [windowPinned]);

  const handleToggleWindowCompact = useCallback(() => {
    void setCompactWindowMode(!isCompactLayout);
  }, [isCompactLayout]);

  return {
    isDesktop,
    isCompactLayout,
    windowPinned,
    windowCompact,
    handleToggleWindowPin,
    handleToggleWindowCompact,
  };
}
