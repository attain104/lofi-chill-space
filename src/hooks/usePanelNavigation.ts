import { useCallback, useEffect, useState } from 'react';
import type { AmbienceTab, ProductivityTab } from '../types/ui';
import { toLocalDateKey } from '../utils/date';

interface UsePanelNavigationOptions {
  isCompactLayout: boolean;
  onOpenInsightsRefresh: () => void;
}

export interface PanelNavigationResult {
  insightsOpen: boolean;
  storyOpen: boolean;
  storyChapterId: string | null;
  timerOpen: boolean;
  ambienceOpen: boolean;
  ambienceTab: AmbienceTab;
  settingsOpen: boolean;
  translateOpen: boolean;
  productivityOpen: boolean;
  productivityTab: ProductivityTab;
  diaryDate: string;
  hasOverlayOpen: boolean;
  setProductivityTab: (tab: ProductivityTab) => void;
  setDiaryDate: (date: string) => void;
  closeAllPanels: () => void;
  openAmbiencePanel: (tab: AmbienceTab) => void;
  handleToggleAmbience: () => void;
  handleOpenPlaylist: () => void;
  handleCloseAmbience: () => void;
  handleToggleSettings: () => void;
  handleCloseSettings: () => void;
  handleToggleTranslate: () => void;
  handleCloseTranslate: () => void;
  handleOpenInsights: () => void;
  handleCloseInsights: () => void;
  handleToggleProductivity: () => void;
  handleCloseProductivity: () => void;
  handleOpenFocusTask: () => void;
  handleOpenDiaryDate: (date: string) => void;
  handleOpenStory: () => void;
  handleReadStoryChapter: (chapterId?: string) => void;
  handleCloseStory: () => void;
  handleOpenTimerPanel: () => void;
  handleCloseTimerPanel: () => void;
}

export function usePanelNavigation({
  isCompactLayout,
  onOpenInsightsRefresh,
}: UsePanelNavigationOptions): PanelNavigationResult {
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyChapterId, setStoryChapterId] = useState<string | null>(null);
  const [timerOpen, setTimerOpen] = useState(false);
  const [ambienceOpen, setAmbienceOpen] = useState(false);
  const [ambienceTab, setAmbienceTab] = useState<AmbienceTab>('ambient');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [productivityOpen, setProductivityOpen] = useState(false);
  const [productivityTab, setProductivityTab] = useState<ProductivityTab>('todos');
  const [diaryDate, setDiaryDate] = useState<string>(() => toLocalDateKey());

  const hasOverlayOpen =
    insightsOpen || storyOpen || timerOpen || ambienceOpen || settingsOpen || translateOpen;

  const closeAllPanels = useCallback(() => {
    setInsightsOpen(false);
    setStoryOpen(false);
    setTimerOpen(false);
    setAmbienceOpen(false);
    setSettingsOpen(false);
    setTranslateOpen(false);
    setProductivityOpen(false);
  }, []);

  // When switching into compact mini-window, clear drawers/modals so the corner companion stays uncluttered
  useEffect(() => {
    if (isCompactLayout) {
      setProductivityOpen(false);
      setInsightsOpen(false);
      setStoryOpen(false);
      setSettingsOpen(false);
      setTranslateOpen(false);
    }
  }, [isCompactLayout]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement
      ) {
        activeEl.blur();
        return;
      }
      if (hasOverlayOpen) {
        closeAllPanels();
      } else {
        setProductivityOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeAllPanels, hasOverlayOpen]);

  const openAmbiencePanel = useCallback(
    (tab: AmbienceTab) => {
      const shouldOpen = !ambienceOpen || ambienceTab !== tab;
      closeAllPanels();
      setAmbienceTab(tab);
      setAmbienceOpen(shouldOpen);
    },
    [ambienceOpen, ambienceTab, closeAllPanels],
  );

  const handleToggleAmbience = useCallback(() => {
    openAmbiencePanel('ambient');
  }, [openAmbiencePanel]);

  const handleOpenPlaylist = useCallback(() => {
    openAmbiencePanel('music');
  }, [openAmbiencePanel]);

  const handleCloseAmbience = useCallback(() => {
    setAmbienceOpen(false);
  }, []);

  const handleToggleSettings = useCallback(() => {
    const next = !settingsOpen;
    closeAllPanels();
    setSettingsOpen(next);
  }, [settingsOpen, closeAllPanels]);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const handleToggleTranslate = useCallback(() => {
    const next = !translateOpen;
    closeAllPanels();
    setTranslateOpen(next);
  }, [translateOpen, closeAllPanels]);

  const handleCloseTranslate = useCallback(() => {
    setTranslateOpen(false);
  }, []);

  const handleOpenInsights = useCallback(() => {
    closeAllPanels();
    onOpenInsightsRefresh();
    setInsightsOpen(true);
  }, [closeAllPanels, onOpenInsightsRefresh]);

  const handleCloseInsights = useCallback(() => {
    setInsightsOpen(false);
  }, []);

  const handleToggleProductivity = useCallback(() => {
    const next = !productivityOpen;
    closeAllPanels();
    setProductivityOpen(next);
  }, [productivityOpen, closeAllPanels]);

  const handleCloseProductivity = useCallback(() => {
    setProductivityOpen(false);
  }, []);

  const handleOpenFocusTask = useCallback(() => {
    closeAllPanels();
    setProductivityTab('todos');
    setProductivityOpen(true);
  }, [closeAllPanels]);

  const handleOpenDiaryDate = useCallback((date: string) => {
    setInsightsOpen(false);
    setDiaryDate(date);
    setProductivityTab('diary');
    setProductivityOpen(true);
  }, []);

  const handleOpenStory = useCallback(() => {
    closeAllPanels();
    setStoryChapterId(null);
    setStoryOpen(true);
  }, [closeAllPanels]);

  const handleReadStoryChapter = useCallback(
    (chapterId?: string) => {
      closeAllPanels();
      setStoryChapterId(chapterId ?? null);
      setStoryOpen(true);
    },
    [closeAllPanels],
  );

  const handleCloseStory = useCallback(() => {
    setStoryOpen(false);
    setStoryChapterId(null);
  }, []);

  const handleOpenTimerPanel = useCallback(() => {
    closeAllPanels();
    setTimerOpen(true);
  }, [closeAllPanels]);

  const handleCloseTimerPanel = useCallback(() => {
    setTimerOpen(false);
  }, []);

  return {
    insightsOpen,
    storyOpen,
    storyChapterId,
    timerOpen,
    ambienceOpen,
    ambienceTab,
    settingsOpen,
    translateOpen,
    productivityOpen,
    productivityTab,
    diaryDate,
    hasOverlayOpen,
    setProductivityTab,
    setDiaryDate,
    closeAllPanels,
    openAmbiencePanel,
    handleToggleAmbience,
    handleOpenPlaylist,
    handleCloseAmbience,
    handleToggleSettings,
    handleCloseSettings,
    handleToggleTranslate,
    handleCloseTranslate,
    handleOpenInsights,
    handleCloseInsights,
    handleToggleProductivity,
    handleCloseProductivity,
    handleOpenFocusTask,
    handleOpenDiaryDate,
    handleOpenStory,
    handleReadStoryChapter,
    handleCloseStory,
    handleOpenTimerPanel,
    handleCloseTimerPanel,
  };
}
