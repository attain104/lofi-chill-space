import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  usePanelNavigation,
  type PanelNavigationResult,
} from './usePanelNavigation';

describe('usePanelNavigation', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  function mountNav(isCompactLayout = false, onOpenInsightsRefresh = vi.fn()) {
    let current!: PanelNavigationResult;
    let compact = isCompactLayout;

    function Harness({ compactLayout }: { compactLayout: boolean }) {
      current = usePanelNavigation({
        isCompactLayout: compactLayout,
        onOpenInsightsRefresh,
      });
      return null;
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(createElement(Harness, { compactLayout: compact }));
    });

    return {
      get: () => current,
      setCompact: (next: boolean) => {
        compact = next;
        act(() => {
          root.render(createElement(Harness, { compactLayout: compact }));
        });
      },
      unmount: () => {
        act(() => {
          root.unmount();
        });
      },
    };
  }

  it('enforces mutually exclusive overlay panels and toggles ambience tabs cleanly', () => {
    const onRefresh = vi.fn();
    const nav = mountNav(false, onRefresh);

    act(() => nav.get().handleToggleAmbience());
    expect(nav.get().ambienceOpen).toBe(true);
    expect(nav.get().ambienceTab).toBe('ambient');

    // Switching to music tab keeps ambience open on the new tab
    act(() => nav.get().handleOpenPlaylist());
    expect(nav.get().ambienceOpen).toBe(true);
    expect(nav.get().ambienceTab).toBe('music');

    // Clicking the same tab toggles it closed
    act(() => nav.get().handleOpenPlaylist());
    expect(nav.get().ambienceOpen).toBe(false);

    // Opening settings closes productivity drawer so right-side panels never overlap
    act(() => nav.get().handleToggleProductivity());
    expect(nav.get().productivityOpen).toBe(true);

    act(() => nav.get().handleToggleSettings());
    expect(nav.get().productivityOpen).toBe(false);
    expect(nav.get().settingsOpen).toBe(true);

    // Toggling productivity back open closes settings cleanly
    act(() => nav.get().handleToggleProductivity());
    expect(nav.get().settingsOpen).toBe(false);
    expect(nav.get().productivityOpen).toBe(true);

    // Opening insights closes productivity drawer and triggers refresh
    act(() => nav.get().handleOpenInsights());
    expect(nav.get().productivityOpen).toBe(false);
    expect(nav.get().settingsOpen).toBe(false);
    expect(nav.get().insightsOpen).toBe(true);
    expect(onRefresh).toHaveBeenCalledTimes(1);

    // Jumping from insights to a diary date closes insights and opens diary tab
    act(() => nav.get().handleOpenDiaryDate('2026-05-12'));
    expect(nav.get().insightsOpen).toBe(false);
    expect(nav.get().productivityOpen).toBe(true);
    expect(nav.get().productivityTab).toBe('diary');
    expect(nav.get().diaryDate).toBe('2026-05-12');

    nav.unmount();
  });

  it('closes drawer and heavy modals automatically when entering compact layout', () => {
    const nav = mountNav(false);

    act(() => {
      nav.get().handleReadStoryChapter('ch-2');
    });
    expect(nav.get().storyOpen).toBe(true);
    expect(nav.get().storyChapterId).toBe('ch-2');

    nav.setCompact(true);
    expect(nav.get().productivityOpen).toBe(false);
    expect(nav.get().storyOpen).toBe(false);
    expect(nav.get().insightsOpen).toBe(false);
    expect(nav.get().settingsOpen).toBe(false);

    nav.unmount();
  });

  it('handles global Escape stack: blurs active input first, then closes active overlay or drawer', () => {
    const nav = mountNav(false);

    act(() => {
      nav.get().handleOpenTimerPanel();
    });
    expect(nav.get().timerOpen).toBe(true);

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    expect(document.activeElement).toBe(input);

    // 1st Escape: blurs input without closing panels
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(document.activeElement).not.toBe(input);
    expect(nav.get().timerOpen).toBe(true);

    // 2nd Escape: closes overlay panel
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(nav.get().timerOpen).toBe(false);

    // Re-open productivity drawer and close it with Escape
    act(() => {
      nav.get().handleToggleProductivity();
    });
    expect(nav.get().productivityOpen).toBe(true);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(nav.get().productivityOpen).toBe(false);

    nav.unmount();
  });
});
