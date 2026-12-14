import { useEffect, useState } from 'react';

export const COMPACT_MEDIA_QUERY = '(max-width: 640px), (max-height: 460px)';

function readCompactMatch(mq: MediaQueryList | null): boolean | null {
  if (typeof window === 'undefined') return false;
  // Ignore zero-dimension minimized frames on Windows WebView2 so minimizing
  // a desktop window never spuriously switches into compact mode or closes panels.
  if (window.innerWidth === 0 || window.innerHeight === 0) {
    return null;
  }
  return mq ? mq.matches : window.innerWidth <= 640 || window.innerHeight <= 460;
}

/**
 * Detects when the window is in a small/corner companion viewport
 * so HUD controls automatically switch to the clutter-free mini layout.
 */
export function useCompactViewport(): boolean {
  const [compact, setCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const mq = window.matchMedia ? window.matchMedia(COMPACT_MEDIA_QUERY) : null;
    return readCompactMatch(mq) ?? false;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia ? window.matchMedia(COMPACT_MEDIA_QUERY) : null;
    const sync = () => {
      const next = readCompactMatch(mq);
      if (next !== null) setCompact(next);
    };
    sync();
    mq?.addEventListener('change', sync);
    window.addEventListener('resize', sync);
    return () => {
      mq?.removeEventListener('change', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);

  return compact;
}
