import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  BookMarked,
  CalendarDays,
  Languages,
  ListTodo,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Palette,
  PictureInPicture2,
  Pin,
  PinOff,
  Settings2,
  Timer,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { getRigManifest } from '../engines/companionRigEngine';
import type { WeatherSnapshot } from '../engines/weatherThemeEngine';
import { useSpaceStore } from '../store';
import { cn, IconButton, Surface } from './ui';

interface SpaceHudBarProps {
  isCompact: boolean;
  ambientPlaying: boolean;
  musicPlaying: boolean;
  timerRunning: boolean;
  ambienceOpen?: boolean;
  settingsOpen?: boolean;
  insightsOpen?: boolean;
  storyOpen?: boolean;
  timerOpen?: boolean;
  translateOpen?: boolean;
  rigDebugOpen?: boolean;
  weather?: WeatherSnapshot | null;
  weatherLoading?: boolean;
  weatherBadge?: string | null;
  palette: ThemePalette;
  onQuickToggleAudio: () => void;
  onToggleAmbience: () => void;
  onToggleSettings: () => void;
  onOpenInsights: () => void;
  onOpenTimerPanel?: () => void;
  onToggleTranslate?: () => void;
  onToggleRigDebug?: () => void;
  productivityOpen: boolean;
  openTodoCount: number;
  onToggleProductivity: () => void;
  bondLevel: number;
  unreadStoryCount: number;
  onOpenStory: () => void;
  isDesktop?: boolean;
  windowPinned?: boolean;
  windowCompact?: boolean;
  onToggleWindowPin?: () => void;
  onToggleWindowCompact?: () => void;
  onEnterPetMode?: () => void;
}

const Divider = () => <span aria-hidden className="mx-1 h-3.5 w-px bg-ink/[0.08] shrink-0" />;

export const SpaceHudBar = memo(function SpaceHudBar({
  isCompact,
  ambientPlaying,
  musicPlaying,
  timerRunning,
  ambienceOpen = false,
  settingsOpen = false,
  insightsOpen = false,
  storyOpen = false,
  timerOpen = false,
  translateOpen = false,
  rigDebugOpen = false,
  weather = null,
  weatherLoading = false,
  weatherBadge = null,
  palette,
  onQuickToggleAudio,
  onToggleAmbience,
  onToggleSettings,
  onOpenInsights,
  onOpenTimerPanel,
  onToggleTranslate,
  onToggleRigDebug,
  productivityOpen,
  openTodoCount,
  onToggleProductivity,
  bondLevel,
  unreadStoryCount,
  onOpenStory,
  isDesktop = false,
  windowPinned = false,
  windowCompact = false,
  onToggleWindowPin,
  onToggleWindowCompact,
  onEnterPetMode,
}: SpaceHudBarProps) {
  void palette;
  const [overflowOpen, setOverflowOpen] = useState(false);
  const overflowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isCompact) setOverflowOpen(false);
  }, [isCompact]);

  useEffect(() => {
    if (!overflowOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverflowOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [overflowOpen]);

  const anyAudioActive = ambientPlaying || musicPlaying;
  const liveActive = timerRunning || anyAudioActive;

  const statusDotClass = weatherLoading
    ? 'bg-warn cs-status-pulse'
    : liveActive
      ? 'bg-ok'
      : 'bg-ok/70';

  const developerMode = useSpaceStore((s) => Boolean(s.settings.developerMode));
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const companionName = getRigManifest(companionPack).characterName;

  const statusLabel = weatherLoading
    ? `${companionName} 同步中`
    : liveActive
      ? `${companionName} 陪伴中`
      : `${companionName} 在线`;

  const parsedWeather = weatherBadge
    ? {
        condition: weather?.conditionLabel ?? weatherBadge.split(' ')[1] ?? weatherBadge,
        temp:
          weather !== null
            ? `${weather.temperatureC}°`
            : (weatherBadge.split(' ').slice(-1)[0] ?? ''),
      }
    : null;

  // Compact mini-window mode: left compact status dot (expands text on hover) + right unified [声景][待办][计时] ┆ [⋯]
  if (isCompact) {
    return (
      <header className="fixed top-[var(--cs-gap-edge)] left-[var(--cs-gap-edge)] right-[var(--cs-gap-edge)] z-[35] pointer-events-none flex items-center justify-between gap-2">
        {/* Compact Desk Plaque: dot only, expands serif status label on hover */}
        <Surface
          level="dock"
          className="cs-idle-hide group/plaque pointer-events-auto inline-flex items-center h-[34px] px-2.5 gap-0 hover:gap-2 transition-all duration-200 cursor-default"
          style={{ '--cs-idle-shift': '-4px' } as CSSProperties}
          title={statusLabel}
        >
          <span
            aria-hidden
            className={cn('w-1.5 h-1.5 rounded-full shrink-0', statusDotClass)}
          />
          <span className="max-w-0 overflow-hidden opacity-0 group-hover/plaque:max-w-[96px] group-hover/plaque:opacity-100 transition-all duration-200 font-serif text-[12px] text-ink/[0.86] whitespace-nowrap">
            {statusLabel}
          </span>
        </Surface>

        {/* Compact Merged Keycap Dock: [声景][待办][计时] ┆ [⋯] */}
        <div ref={overflowRef} className="relative pointer-events-auto">
          <Surface
            as="nav"
            level="dock"
            aria-label="空间工具栏"
            className="cs-idle-hide flex items-center gap-0.5 p-[3px]"
            style={{ '--cs-idle-shift': '-4px' } as CSSProperties}
          >
            <IconButton
              icon={Waves}
              label="声景与窗外"
              active={ambienceOpen}
              onClick={() => {
                setOverflowOpen(false);
                onToggleAmbience();
              }}
            />
            <IconButton
              icon={ListTodo}
              label="待办与日记"
              active={productivityOpen}
              badge={openTodoCount}
              onClick={() => {
                setOverflowOpen(false);
                onToggleProductivity();
              }}
            />
            <IconButton
              icon={Timer}
              label="番茄钟与节律"
              active={timerOpen}
              onClick={() => {
                setOverflowOpen(false);
                onOpenTimerPanel?.();
              }}
            />
            <Divider />
            <IconButton
              icon={MoreHorizontal}
              label="更多功能"
              active={overflowOpen || storyOpen || insightsOpen || settingsOpen || rigDebugOpen}
              badge={unreadStoryCount > 0}
              onClick={() => setOverflowOpen((v) => !v)}
            />
          </Surface>

          {overflowOpen && (
            <Surface
              level="dialog"
              role="menu"
              aria-label="更多空间功能"
              className="cs-panel-enter absolute right-0 top-[calc(100%+6px)] z-40 w-44 p-1.5 space-y-0.5"
            >
              <OverflowMenuItem
                icon={anyAudioActive ? Volume2 : VolumeX}
                label={anyAudioActive ? '暂停全部声音' : '恢复声景与音乐'}
                onClick={() => {
                  onQuickToggleAudio();
                  setOverflowOpen(false);
                }}
              />
              <OverflowMenuItem
                icon={BookMarked}
                label={`羁绊故事 · Lv.${bondLevel}`}
                badge={unreadStoryCount > 0}
                active={storyOpen}
                onClick={() => {
                  setOverflowOpen(false);
                  onOpenStory();
                }}
              />
              <OverflowMenuItem
                icon={CalendarDays}
                label="日历与成就"
                active={insightsOpen}
                onClick={() => {
                  setOverflowOpen(false);
                  onOpenInsights();
                }}
              />
              <OverflowMenuItem
                icon={Settings2}
                label="空间设置"
                active={settingsOpen}
                onClick={() => {
                  setOverflowOpen(false);
                  onToggleSettings();
                }}
              />
              {onToggleTranslate && (
                <OverflowMenuItem
                  icon={Languages}
                  label="窗边译词 (Alt+D)"
                  active={translateOpen}
                  onClick={() => {
                    setOverflowOpen(false);
                    onToggleTranslate();
                  }}
                />
              )}
              {(developerMode || rigDebugOpen) && (
                <OverflowMenuItem
                  icon={Palette}
                  label="2.5D 调参 · 装扮"
                  active={rigDebugOpen}
                  onClick={() => {
                    setOverflowOpen(false);
                    onToggleRigDebug?.();
                  }}
                />
              )}
              {isDesktop && (
                <>
                  <div className="my-1 h-px bg-ink/[0.08]" aria-hidden />
                  <OverflowMenuItem
                    icon={windowPinned ? PinOff : Pin}
                    label={windowPinned ? '取消窗口置顶' : '窗口置顶'}
                    active={windowPinned}
                    onClick={() => {
                      onToggleWindowPin?.();
                      setOverflowOpen(false);
                    }}
                  />
                  <OverflowMenuItem
                    icon={Maximize2}
                    label="恢复标准视窗"
                    onClick={() => {
                      onToggleWindowCompact?.();
                      setOverflowOpen(false);
                    }}
                  />
                  {onEnterPetMode && (
                    <OverflowMenuItem
                      icon={PictureInPicture2}
                      label="缩成 Q 版桌宠"
                      onClick={() => {
                        onEnterPetMode();
                        setOverflowOpen(false);
                      }}
                    />
                  )}
                </>
              )}
            </Surface>
          )}
        </div>
      </header>
    );
  }

  return (
    <header className="fixed top-[var(--cs-gap-edge)] left-[var(--cs-gap-edge)] right-[var(--cs-gap-edge)] z-[35] pointer-events-none flex items-center justify-between gap-3">
      {/* Left: Editorial Studio Desk Plaque (height 40px, rounded-dock 14px) */}
      <Surface
        level="dock"
        className="cs-idle-hide pointer-events-auto inline-flex items-center h-10 px-3 gap-2 shrink-0 whitespace-nowrap"
        style={{ '--cs-idle-shift': '-4px' } as CSSProperties}
      >
        <div className="inline-flex items-center gap-2 shrink-0">
          <span
            aria-hidden
            className={cn('w-1.5 h-1.5 rounded-full shrink-0', statusDotClass)}
          />
          <span className="font-serif text-[12.5px] font-medium tracking-[0.04em] text-ink/[0.86] whitespace-nowrap">
            {statusLabel}
          </span>
        </div>

        <span aria-hidden className="h-3.5 w-px bg-ink/[0.08] shrink-0" />

        <IconButton
          icon={anyAudioActive ? Volume2 : VolumeX}
          label={anyAudioActive ? '暂停全部声音' : '恢复声景与音乐'}
          size="sm"
          onClick={onQuickToggleAudio}
          className={!anyAudioActive ? 'text-muted' : undefined}
        />

        {parsedWeather && (
          <>
            <span aria-hidden className="hidden lg:block h-3.5 w-px bg-ink/[0.08] shrink-0" />
            <button
              type="button"
              onClick={onToggleSettings}
              className="hidden lg:inline-flex items-center gap-1.5 h-7 px-1.5 rounded-ctl hover:bg-hover transition-colors whitespace-nowrap shrink-0"
              title="天气自动色温联动中 · 点击调整"
            >
              <span className="font-serif text-[12.5px] text-ink/[0.86]">
                {parsedWeather.condition}
              </span>
              <span aria-hidden className="h-3 w-px bg-ink/[0.12]" />
              <span className="font-mono text-[11px] tabular-nums text-muted">
                {parsedWeather.temp}
              </span>
            </button>
          </>
        )}
      </Surface>

      {/* Right: Sculpted Keycap Dock (SPEC §3.2 & §4.8 — accent strictly on active panel only) */}
      <Surface
        as="nav"
        level="dock"
        aria-label="空间工具栏"
        className="cs-idle-hide pointer-events-auto flex items-center gap-0.5 h-10 p-1 shrink-0 whitespace-nowrap"
        style={{ '--cs-idle-shift': '-4px' } as CSSProperties}
      >
        <IconButton
          icon={Waves}
          label="声景与窗外"
          active={ambienceOpen}
          onClick={onToggleAmbience}
        />
        <IconButton
          icon={ListTodo}
          label="待办与日记"
          active={productivityOpen}
          badge={openTodoCount}
          onClick={onToggleProductivity}
        />
        <Divider />
        <IconButton
          icon={BookMarked}
          label={
            unreadStoryCount > 0
              ? `羁绊故事 · Lv.${bondLevel}（${unreadStoryCount} 话未读）`
              : `羁绊故事 · Lv.${bondLevel}`
          }
          ribbon={unreadStoryCount > 0}
          active={storyOpen}
          onClick={onOpenStory}
        />
        <IconButton
          icon={CalendarDays}
          label="日历与成就"
          active={insightsOpen}
          onClick={onOpenInsights}
        />
        {onToggleTranslate && (
          <IconButton
            icon={Languages}
            label="窗边译词卡片 (Alt+D)"
            active={translateOpen}
            onClick={onToggleTranslate}
          />
        )}
        <Divider />
        <IconButton
          icon={Settings2}
          label="空间设置"
          active={settingsOpen}
          onClick={onToggleSettings}
        />
        {(developerMode || rigDebugOpen) && (
          <IconButton
            icon={Palette}
            label="2.5D 调参 · 装扮"
            active={rigDebugOpen}
            onClick={() => onToggleRigDebug?.()}
          />
        )}

        {isDesktop && (
          <>
            <span className="w-1.5" aria-hidden />
            <IconButton
              icon={windowPinned ? PinOff : Pin}
              label={windowPinned ? '取消窗口置顶' : '窗口置顶'}
              size="sm"
              active={windowPinned}
              className="opacity-80"
              onClick={() => onToggleWindowPin?.()}
            />
            <IconButton
              icon={windowCompact ? Maximize2 : Minimize2}
              label={windowCompact ? '恢复标准视窗' : '切换角落小窗伴学'}
              size="sm"
              active={windowCompact}
              className="opacity-80"
              onClick={() => onToggleWindowCompact?.()}
            />
            {onEnterPetMode && (
              <IconButton
                icon={PictureInPicture2}
                label="缩成 Q 版桌宠伴学"
                size="sm"
                className="opacity-80"
                onClick={onEnterPetMode}
              />
            )}
          </>
        )}
      </Surface>
    </header>
  );
});

function OverflowMenuItem({
  icon: Icon,
  label,
  active = false,
  badge = false,
  onClick,
}: {
  icon: typeof Waves;
  label: string;
  active?: boolean;
  badge?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        'w-full flex items-center justify-between gap-2 h-8 px-2.5 rounded-ctl text-xs transition-colors',
        active ? 'bg-selected text-accent-ink font-medium' : 'text-ink/85 hover:bg-hover hover:text-ink',
      )}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="font-serif truncate">{label}</span>
      </span>
      {badge && <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden />}
    </button>
  );
}
