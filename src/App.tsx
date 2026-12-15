import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AchievementToast } from './components/AchievementToast';
import { AmbienceLayer } from './components/AmbienceLayer';
import { BondLevelToast } from './components/BondLevelToast';
import { CompanionStage } from './components/companion/CompanionStage';
import { CornerClock } from './components/CornerClock';
import { MiniMusicPlayer } from './components/MiniMusicPlayer';
import { ReminderOverlay } from './components/ReminderOverlay';
import { SpaceHudBar } from './components/SpaceHudBar';
import { TimerPopover } from './components/TimerPopover';
import { ToastHost } from './components/ui';
import { listAllSessions } from './db';
import { attachGlobalPluginBridge, pluginHost } from './engines/pluginHost';
import { voiceEngine } from './engines/voiceEngine';
import { useAppBootstrap } from './hooks/useAppBootstrap';
import { useAudioSync } from './hooks/useAudioSync';
import { useDesktopWindowSync } from './hooks/useDesktopWindowSync';
import { useIdleState } from './hooks/useIdleState';
import { useInsightsSync } from './hooks/useInsightsSync';
import { usePanelNavigation } from './hooks/usePanelNavigation';
import { useTimerOrchestrator } from './hooks/useTimerOrchestrator';
import { useWeatherThemeSync } from './hooks/useWeatherThemeSync';
import {
  useAmbienceStore,
  useBondStore,
  useProductivityStore,
  useSpaceStore,
  useTimerStore,
} from './store';

const LazyProductivityDrawer = lazy(
  () => import('./components/productivity/ProductivityDrawer'),
);
const LazyAmbiencePopover = lazy(() => import('./components/ambience/AmbiencePopover'));
const LazySpaceSettingsPopover = lazy(
  () => import('./components/settings/SpaceSettingsPopover'),
);
const LazyInsightsModal = lazy(() => import('./components/InsightsModal'));
const LazyStoryModal = lazy(() => import('./components/StoryModal'));

function readInitialRigDebugFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('rigDebug') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const spaceSettings = useSpaceStore((s) => s.settings);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);

  const timerMode = useTimerStore((s) => s.settings.mode);
  const timerStatus = useTimerStore((s) => s.status);
  const timerPhase = useTimerStore((s) => s.phase);

  const ambienceSettings = useAmbienceStore((s) => s.settings);
  const toggleAllAudio = useAmbienceStore((s) => s.toggleAllAudio);

  const loadProductivity = useProductivityStore((s) => s.load);
  const diaries = useProductivityStore((s) => s.diaries);
  const activeTodoTitle = useProductivityStore((s) =>
    s.activeTodoId ? (s.todos.find((t) => t.id === s.activeTodoId)?.title ?? null) : null,
  );
  const openTodoCount = useProductivityStore((s) =>
    s.todos.reduce((n, t) => n + (t.completed ? 0 : 1), 0),
  );

  const bondProgress = useBondStore((s) => s.progress);
  const loadBond = useBondStore((s) => s.load);
  const grantBondExp = useBondStore((s) => s.grantExp);
  const levelUpQueue = useBondStore((s) => s.levelUpQueue);
  const dismissLevelUp = useBondStore((s) => s.dismissLevelUp);

  const [rigDebugOpen, setRigDebugOpen] = useState<boolean>(readInitialRigDebugFlag);

  const { loading, error } = useAppBootstrap();
  const {
    palette,
    weather,
    weatherLoading,
    weatherError,
    weatherBadge,
    syncWeatherAtmosphere,
  } = useWeatherThemeSync();
  useAudioSync();
  const { companionWhisper, pushExternalWhisper, handleQuickToggleTimer, handleResolveAwayCheck } =
    useTimerOrchestrator();
  const {
    analytics,
    achievements,
    todayPomodoros,
    toastQueue,
    dismissAchievementToast,
    refreshInsights,
  } = useInsightsSync(loading);
  const {
    isDesktop,
    isCompactLayout,
    windowPinned,
    windowCompact,
    handleToggleWindowPin,
    handleToggleWindowCompact,
    handleEnterPetMode,
  } = useDesktopWindowSync();

  const handleInsightsRefresh = useCallback(() => {
    void refreshInsights();
  }, [refreshInsights]);

  const nav = usePanelNavigation({
    isCompactLayout,
    onOpenInsightsRefresh: handleInsightsRefresh,
  });

  const handleToggleRigDebug = useCallback(() => {
    setRigDebugOpen((prev) => {
      if (!prev) nav.closeAllPanels();
      return !prev;
    });
  }, [nav]);

  const unreadStoryCount = useMemo(() => {
    const read = new Set(bondProgress.readChapters ?? []);
    const allUnlocked = new Set([
      ...bondProgress.unlockedChapters,
      ...(bondProgress.unlockedHiddenChapters ?? []),
    ]);
    let count = 0;
    for (const id of allUnlocked) {
      if (!read.has(id)) count += 1;
    }
    return count;
  }, [bondProgress.unlockedChapters, bondProgress.unlockedHiddenChapters, bondProgress.readChapters]);

  const hasAnyPanelOpen = nav.hasOverlayOpen || nav.productivityOpen || rigDebugOpen;
  const effectiveIdleSeconds =
    spaceSettings.idleFadeSeconds > 0 && isCompactLayout
      ? Math.min(spaceSettings.idleFadeSeconds, 3.5)
      : spaceSettings.idleFadeSeconds;
  const isIdle = useIdleState(
    effectiveIdleSeconds,
    hasAnyPanelOpen || spaceSettings.idleFadeSeconds <= 0,
  );

  const prevThemeRef = useRef(spaceSettings.theme);
  useEffect(() => {
    const root = document.documentElement;
    const themeChanged = prevThemeRef.current !== spaceSettings.theme;
    prevThemeRef.current = spaceSettings.theme;
    if (themeChanged) {
      root.classList.add('cs-theme-switching');
    }
    root.dataset.theme = spaceSettings.theme;
    root.dataset.compact = String(isCompactLayout);
    if (themeChanged) {
      void root.offsetHeight;
      const rafId = window.requestAnimationFrame(() => {
        root.classList.remove('cs-theme-switching');
      });
      return () => {
        window.cancelAnimationFrame(rafId);
        root.classList.remove('cs-theme-switching');
      };
    }
  }, [spaceSettings.theme, isCompactLayout]);

  useEffect(() => {
    document.documentElement.dataset.idle = String(isIdle);
  }, [isIdle]);

  // Attach forward-compatible Plugin Host bridge & scene-change events
  useEffect(() => {
    attachGlobalPluginBridge();
    pluginHost.setActionBridge({
      getContext: () => {
        const s = useSpaceStore.getState().settings;
        const a = useAmbienceStore.getState().settings;
        const t = useTimerStore.getState();
        const p = useProductivityStore.getState();
        const b = useBondStore.getState().progress;
        const todoTitle = p.activeTodoId
          ? (p.todos.find((item) => item.id === p.activeTodoId)?.title ?? null)
          : null;
        return {
          companionPack: s.companionPack ?? 'xiaoyu',
          sceneId: a.builtinImageId,
          timerMode: t.settings.mode,
          timerStatus: t.status,
          timerPhase: t.phase,
          remainingSec: t.remainingSec,
          elapsedSec: t.elapsedSec,
          activeTodoTitle: todoTitle,
          todayFocusSec: analytics?.todayDurationSec ?? 0,
          bondLevel: b.bondLevel,
        };
      },
      pushBubble: ({ tag, text }) => {
        pushExternalWhisper({
          id: `plugin-${Date.now()}`,
          tag: tag || '扩展插件',
          text,
        });
      },
      speak: async (text, emotion) => {
        const s = useSpaceStore.getState().settings;
        await voiceEngine.speak(text, s.voice, {
          force: true,
          packId: s.companionPack ?? 'xiaoyu',
          emotion,
        });
      },
      addTodo: async (title) => {
        await useProductivityStore.getState().addTodo(title);
      },
      addSchedule: async (item) => {
        await useProductivityStore.getState().addSchedule(item);
      },
    });
  }, [analytics?.todayDurationSec, pushExternalWhisper]);

  useEffect(() => {
    pluginHost.emit('scene:change', { sceneId: ambienceSettings.builtinImageId });
  }, [ambienceSettings.builtinImageId]);

  const handleToggleLamp = useCallback(
    (nextLit: boolean) => {
      updateSpaceSettings({ deskLampMode: nextLit ? 'on' : 'off' });
    },
    [updateSpaceSettings],
  );

  const handleBreakReply = useCallback(() => {
    void grantBondExp(5);
  }, [grantBondExp]);

  const handleRefreshWeather = useCallback(
    (city: string) => {
      void syncWeatherAtmosphere(city, true);
    },
    [syncWeatherAtmosphere],
  );

  const handleDataRestored = useCallback(async () => {
    const sessions = await listAllSessions();
    await Promise.all([loadProductivity(), loadBond(sessions)]);
    await refreshInsights();
  }, [loadProductivity, loadBond, refreshInsights]);

  // Silently warm up frequently used panels during idle time after first paint (never RigDebugPanel)
  useEffect(() => {
    if (loading || error) return;
    const prefetch = () => {
      void import('./components/productivity/ProductivityDrawer');
      void import('./components/ambience/AmbiencePopover');
    };
    let idleId: number | null = null;
    const timerId = window.setTimeout(() => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(prefetch, { timeout: 2000 });
      } else {
        prefetch();
      }
    }, 2000);
    return () => {
      window.clearTimeout(timerId);
      const win = window as Window & {
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, [loading, error]);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center text-sm font-sans bg-bg text-muted">
        正在连线窗前自习空间…
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen w-full flex items-center justify-center p-6 text-sm font-sans bg-bg text-ink">
        {error}
      </div>
    );
  }

  const activeLevelUp = levelUpQueue[0] ?? null;
  const activeAchievement = toastQueue[0] ?? null;
  const hasNoticeToast = Boolean(activeLevelUp || activeAchievement);

  return (
    <div className="relative h-screen w-full overflow-hidden select-none bg-bg">
      {/* Full-bleed Window & Companion Stage */}
      <AmbienceLayer settings={ambienceSettings} palette={palette} />

      <CompanionStage
        visible={spaceSettings.companionVisible}
        palette={palette}
        theme={spaceSettings.theme}
        presetId={ambienceSettings.presetId}
        sceneId={ambienceSettings.builtinImageId}
        deskLampMode={spaceSettings.deskLampMode}
        musicPlaying={ambienceSettings.musicPlaying}
        isIdle={isIdle}
        timerMode={timerMode}
        timerStatus={timerStatus}
        timerPhase={timerPhase}
        whisperEvent={companionWhisper}
        weatherLabel={weather ? `${weather.conditionLabel} ${weather.temperatureC}°` : null}
        debugOpen={rigDebugOpen}
        onDebugOpenChange={setRigDebugOpen}
        onToggleLamp={handleToggleLamp}
        onBreakReply={handleBreakReply}
      />

      <SpaceHudBar
        isCompact={isCompactLayout}
        ambientPlaying={ambienceSettings.ambientPlaying}
        musicPlaying={ambienceSettings.musicPlaying}
        timerRunning={timerStatus === 'running'}
        ambienceOpen={nav.ambienceOpen}
        settingsOpen={nav.settingsOpen}
        insightsOpen={nav.insightsOpen}
        storyOpen={nav.storyOpen}
        timerOpen={nav.timerOpen}
        rigDebugOpen={rigDebugOpen}
        weather={weather}
        weatherLoading={weatherLoading}
        weatherBadge={weatherBadge}
        palette={palette}
        onQuickToggleAudio={toggleAllAudio}
        onToggleAmbience={nav.handleToggleAmbience}
        onToggleSettings={nav.handleToggleSettings}
        onOpenInsights={nav.handleOpenInsights}
        onOpenTimerPanel={nav.handleOpenTimerPanel}
        onToggleRigDebug={handleToggleRigDebug}
        productivityOpen={nav.productivityOpen}
        openTodoCount={openTodoCount}
        onToggleProductivity={nav.handleToggleProductivity}
        bondLevel={bondProgress.bondLevel}
        unreadStoryCount={unreadStoryCount}
        onOpenStory={nav.handleOpenStory}
        isDesktop={isDesktop}
        windowPinned={windowPinned}
        windowCompact={windowCompact}
        onToggleWindowPin={handleToggleWindowPin}
        onToggleWindowCompact={handleToggleWindowCompact}
        onEnterPetMode={handleEnterPetMode}
      />

      {/* Symmetric Desk Object Plates (auto-adapt to 56px desktop / 44px circular compact) */}
      <MiniMusicPlayer
        palette={palette}
        clockPosition={spaceSettings.clockPosition}
        onOpenPlaylist={nav.handleOpenPlaylist}
      />

      <CornerClock
        position={spaceSettings.clockPosition}
        visible={spaceSettings.clockVisible}
        palette={palette}
        focusTaskTitle={timerMode !== 'passive' ? activeTodoTitle : null}
        todayPomodoros={todayPomodoros}
        onQuickToggleTimer={handleQuickToggleTimer}
        onOpenTimerPanel={nav.handleOpenTimerPanel}
        onOpenFocusTask={nav.handleOpenFocusTask}
      />

      {nav.productivityOpen && (
        <Suspense fallback={null}>
          <LazyProductivityDrawer
            palette={palette}
            tab={nav.productivityTab}
            diaryDate={nav.diaryDate}
            todayFocusSec={analytics?.todayDurationSec ?? 0}
            activeSceneId={ambienceSettings.builtinImageId}
            weatherLabel={weather ? `${weather.conditionLabel} ${weather.temperatureC}°` : null}
            onTabChange={nav.setProductivityTab}
            onDiaryDateChange={nav.setDiaryDate}
            onClose={nav.handleCloseProductivity}
          />
        </Suspense>
      )}

      {nav.ambienceOpen && (
        <Suspense fallback={null}>
          <LazyAmbiencePopover
            palette={palette}
            initialTab={nav.ambienceTab}
            onClose={nav.handleCloseAmbience}
          />
        </Suspense>
      )}

      {nav.settingsOpen && (
        <Suspense fallback={null}>
          <LazySpaceSettingsPopover
            palette={palette}
            weather={weather}
            weatherLoading={weatherLoading}
            weatherError={weatherError}
            isDesktop={isDesktop}
            onEnterPetMode={() => {
              nav.handleCloseSettings();
              void handleEnterPetMode();
            }}
            onRefreshWeather={handleRefreshWeather}
            onDataRestored={handleDataRestored}
            onClose={nav.handleCloseSettings}
          />
        </Suspense>
      )}

      {nav.timerOpen && (
        <TimerPopover
          palette={palette}
          todayPomodoros={todayPomodoros}
          onClose={nav.handleCloseTimerPanel}
        />
      )}

      {nav.insightsOpen && analytics && (
        <Suspense fallback={null}>
          <LazyInsightsModal
            analytics={analytics}
            achievements={achievements}
            diaries={diaries}
            palette={palette}
            onOpenDiaryDate={nav.handleOpenDiaryDate}
            onClose={nav.handleCloseInsights}
          />
        </Suspense>
      )}

      {nav.storyOpen && (
        <Suspense fallback={null}>
          <LazyStoryModal
            palette={palette}
            initialChapterId={nav.storyChapterId}
            onClose={nav.handleCloseStory}
          />
        </Suspense>
      )}

      {/* Top-Center Notice Lane (max 2 stacked toasts: Bond Level + Achievement) */}
      {hasNoticeToast && (
        <ToastHost lane="notice">
          <BondLevelToast
            notice={activeLevelUp}
            palette={palette}
            onReadChapter={nav.handleReadStoryChapter}
            onDismiss={dismissLevelUp}
          />
          <AchievementToast
            achievement={activeAchievement}
            palette={palette}
            onDismiss={dismissAchievementToast}
          />
        </ToastHost>
      )}

      <ReminderOverlay palette={palette} onResolveAwayCheck={handleResolveAwayCheck} />
    </div>
  );
}
