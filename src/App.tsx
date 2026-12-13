import { lazy, Suspense, useCallback, useEffect, useMemo } from 'react';
import { AchievementToast } from './components/AchievementToast';
import { AmbienceLayer } from './components/AmbienceLayer';
import { BondLevelToast } from './components/BondLevelToast';
import { CompanionStage } from './components/companion/CompanionStage';
import { CornerClock } from './components/CornerClock';
import { MiniMusicPlayer } from './components/MiniMusicPlayer';
import { ReminderOverlay } from './components/ReminderOverlay';
import { SpaceHudBar } from './components/SpaceHudBar';
import { TimerPopover } from './components/TimerPopover';
import { listAllSessions } from './db';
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
  const { companionWhisper, handleQuickToggleTimer, handleResolveAwayCheck } =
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
  } = useDesktopWindowSync();

  const handleInsightsRefresh = useCallback(() => {
    void refreshInsights();
  }, [refreshInsights]);

  const nav = usePanelNavigation({
    isCompactLayout,
    onOpenInsightsRefresh: handleInsightsRefresh,
  });

  const unreadStoryCount = useMemo(() => {
    const read = new Set(bondProgress.readChapters ?? []);
    return bondProgress.unlockedChapters.filter((id) => !read.has(id)).length;
  }, [bondProgress.unlockedChapters, bondProgress.readChapters]);

  const isIdle = useIdleState(spaceSettings.idleFadeSeconds, nav.hasOverlayOpen);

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
      <div
        className="h-screen w-full flex items-center justify-center text-sm font-sans"
        style={{ backgroundColor: palette.bg, color: palette.muted }}
      >
        正在连线窗前自习空间…
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="h-screen w-full flex items-center justify-center p-6 text-sm font-sans"
        style={{ backgroundColor: palette.bg, color: palette.ink }}
      >
        {error}
      </div>
    );
  }

  const cornerClockElement = (
    <CornerClock
      position={spaceSettings.clockPosition}
      visible={spaceSettings.clockVisible}
      isIdle={isIdle}
      compact={isCompactLayout}
      palette={palette}
      focusTaskTitle={timerMode !== 'passive' ? activeTodoTitle : null}
      todayPomodoros={todayPomodoros}
      onQuickToggleTimer={handleQuickToggleTimer}
      onOpenTimerPanel={nav.handleOpenTimerPanel}
      onOpenFocusTask={nav.handleOpenFocusTask}
    />
  );

  const miniMusicElement = (
    <MiniMusicPlayer
      palette={palette}
      isIdle={isIdle}
      compact={isCompactLayout}
      clockPosition={spaceSettings.clockPosition}
      onOpenPlaylist={nav.handleOpenPlaylist}
    />
  );

  return (
    <div
      className="relative h-screen w-full overflow-hidden select-none"
      style={{ backgroundColor: palette.bg }}
    >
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
        onToggleLamp={handleToggleLamp}
        onBreakReply={handleBreakReply}
      />

      <SpaceHudBar
        isIdle={isIdle}
        isCompact={isCompactLayout}
        ambientPlaying={ambienceSettings.ambientPlaying}
        musicPlaying={ambienceSettings.musicPlaying}
        timerRunning={timerStatus === 'running'}
        ambienceOpen={nav.ambienceOpen}
        settingsOpen={nav.settingsOpen}
        weatherBadge={weatherBadge}
        palette={palette}
        onQuickToggleAudio={toggleAllAudio}
        onToggleAmbience={nav.handleToggleAmbience}
        onToggleSettings={nav.handleToggleSettings}
        onOpenInsights={nav.handleOpenInsights}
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
      />

      {/* Unified non-overlapping bottom companion bar in compact mini-window vs independent corners in full window */}
      {isCompactLayout ? (
        <div className="fixed bottom-3 left-3 right-3 z-20 pointer-events-none flex items-center justify-between gap-2">
          {miniMusicElement}
          {cornerClockElement}
        </div>
      ) : (
        <>
          {cornerClockElement}
          {miniMusicElement}
        </>
      )}

      {nav.productivityOpen && !isCompactLayout && (
        <Suspense fallback={null}>
          <LazyProductivityDrawer
            palette={palette}
            isIdle={isIdle}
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

      <BondLevelToast
        notice={levelUpQueue[0] ?? null}
        palette={palette}
        onReadChapter={nav.handleReadStoryChapter}
        onDismiss={dismissLevelUp}
      />

      <AchievementToast
        achievement={toastQueue[0] ?? null}
        palette={palette}
        onDismiss={dismissAchievementToast}
      />

      <ReminderOverlay palette={palette} onResolveAwayCheck={handleResolveAwayCheck} />
    </div>
  );
}
