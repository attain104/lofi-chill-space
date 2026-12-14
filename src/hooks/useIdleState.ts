import { useEffect, useState } from 'react';

/**
 * Tracks whether the user has been idle for `idleSeconds`.
 * While `lockedActive` is true (e.g., an auxiliary popover is open), the HUD stays awake.
 */
export function useIdleState(idleSeconds: number, lockedActive = false): boolean {
  const [isIdle, setIsIdle] = useState(false);

  useEffect(() => {
    if (lockedActive) {
      setIsIdle(false);
      return;
    }

    const delayMs = Math.max(1, idleSeconds) * 1000;
    let timerId = window.setTimeout(() => setIsIdle(true), delayMs);

    const wakeUp = () => {
      setIsIdle(false);
      window.clearTimeout(timerId);
      timerId = window.setTimeout(() => setIsIdle(true), delayMs);
    };

    const events: Array<keyof WindowEventMap> = [
      'pointermove',
      'mousemove',
      'pointerdown',
      'mousedown',
      'keydown',
      'wheel',
      'touchstart',
    ];

    for (const evt of events) {
      window.addEventListener(evt, wakeUp, { passive: true });
    }

    return () => {
      window.clearTimeout(timerId);
      for (const evt of events) {
        window.removeEventListener(evt, wakeUp);
      }
    };
  }, [idleSeconds, lockedActive]);

  return lockedActive ? false : isIdle;
}
