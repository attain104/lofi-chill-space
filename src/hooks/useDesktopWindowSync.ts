import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSpaceStore } from '../store';
import type { CloseBehavior, PetSizePreset } from '../types';
import {
  enterDesktopPetMode,
  getWindowAlwaysOnTop,
  isCurrentWindowVisible,
  isDesktopRuntime,
  setCompactWindowMode,
  setDesktopCloseBehavior,
  setDesktopPetSize,
  setWindowAlwaysOnTop,
  subscribeMainWindowVisibility,
  subscribeWindowAlwaysOnTop,
} from '../utils/desktopWindow';
import { setDesktopWindowHidden } from '../utils/visibility';
import { useCompactViewport } from './useCompactViewport';

export interface DesktopWindowSyncResult {
  isDesktop: boolean;
  isCompactLayout: boolean;
  windowPinned: boolean;
  windowCompact: boolean;
  handleToggleWindowPin: () => void;
  handleToggleWindowCompact: () => void;
  handleEnterPetMode: () => void;
  syncCloseBehavior: (mode: CloseBehavior) => void;
  syncPetSize: (preset: PetSizePreset) => void;
}

export function useDesktopWindowSync(): DesktopWindowSyncResult {
  const [windowPinned, setWindowPinned] = useState(false);

  const closeBehavior = useSpaceStore((s) => s.settings.closeBehavior ?? 'pet');
  const petSize = useSpaceStore((s) => s.settings.petSize ?? 'md');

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

  // Suspend main WebView2 canvas/CSS/timer rendering when hidden to Q-Pet or Tray
  useEffect(() => {
    if (!isDesktop || typeof subscribeMainWindowVisibility !== 'function') return;
    let active = true;
    const unsubscribe = subscribeMainWindowVisibility((visible) => {
      if (active) setDesktopWindowHidden(!visible);
    });
    if (typeof isCurrentWindowVisible === 'function') {
      void isCurrentWindowVisible().then((visible) => {
        if (active) setDesktopWindowHidden(!visible);
      });
    }
    return () => {
      active = false;
      unsubscribe();
      setDesktopWindowHidden(false);
    };
  }, [isDesktop]);

  // Keep Rust close-behavior & Q-pet size synchronized with persisted SpaceSettings
  useEffect(() => {
    if (!isDesktop) return;
    void setDesktopCloseBehavior(closeBehavior);
  }, [isDesktop, closeBehavior]);

  useEffect(() => {
    if (!isDesktop) return;
    void setDesktopPetSize(petSize);
  }, [isDesktop, petSize]);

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

  const handleEnterPetMode = useCallback(() => {
    if (!isDesktop) return;
    void enterDesktopPetMode();
  }, [isDesktop]);

  const syncCloseBehavior = useCallback(
    (mode: CloseBehavior) => {
      if (!isDesktop) return;
      void setDesktopCloseBehavior(mode);
    },
    [isDesktop],
  );

  const syncPetSize = useCallback(
    (preset: PetSizePreset) => {
      if (!isDesktop) return;
      void setDesktopPetSize(preset);
    },
    [isDesktop],
  );

  return {
    isDesktop,
    isCompactLayout,
    windowPinned,
    windowCompact,
    handleToggleWindowPin,
    handleToggleWindowCompact,
    handleEnterPetMode,
    syncCloseBehavior,
    syncPetSize,
  };
}
