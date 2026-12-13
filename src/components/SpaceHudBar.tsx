import { memo } from 'react';
import {
  BookHeart,
  CalendarDays,
  CloudSun,
  Headphones,
  ListTodo,
  Maximize2,
  Minimize2,
  Music,
  Pin,
  PinOff,
  SlidersHorizontal,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';

interface SpaceHudBarProps {
  isIdle: boolean;
  isCompact: boolean;
  ambientPlaying: boolean;
  musicPlaying: boolean;
  timerRunning: boolean;
  ambienceOpen?: boolean;
  settingsOpen?: boolean;
  weatherBadge?: string | null;
  palette: ThemePalette;
  onQuickToggleAudio: () => void;
  onToggleAmbience: () => void;
  onToggleSettings: () => void;
  onOpenInsights: () => void;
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
}

export const SpaceHudBar = memo(function SpaceHudBar({
  isIdle,
  isCompact,
  ambientPlaying,
  musicPlaying,
  timerRunning,
  ambienceOpen = false,
  settingsOpen = false,
  weatherBadge = null,
  palette,
  onQuickToggleAudio,
  onToggleAmbience,
  onToggleSettings,
  onOpenInsights,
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
}: SpaceHudBarProps) {
  const visibilityClass = isIdle
    ? 'opacity-0 pointer-events-none hover:opacity-100 hover:pointer-events-auto'
    : 'opacity-95 hover:opacity-100';

  const anyAudioActive = ambientPlaying || musicPlaying;
  const liveActive = timerRunning || anyAudioActive;

  const audioStatusLabel =
    ambientPlaying && musicPlaying
      ? '双轨播放中'
      : musicPlaying
        ? '音乐播放中'
        : ambientPlaying
          ? '自然声景中'
          : '开启声景';

  // Mini / corner companion viewport: keep top chrome ultra-clean (never wraps or overflows)
  if (isCompact) {
    return (
      <header
        className={`fixed top-2.5 right-3 z-20 flex items-center transition-opacity duration-500 ${visibilityClass}`}
      >
        <div
          className="cs-craft-dock inline-flex items-center gap-0.5 rounded-xl border p-1 backdrop-blur-xl"
          style={{
            backgroundColor: `${palette.surface}e4`,
            borderColor: palette.border,
            color: palette.ink,
          }}
        >
          <button
            type="button"
            onClick={onQuickToggleAudio}
            className="cs-tactile-press inline-flex items-center justify-center w-7 h-7 rounded-lg hover:bg-black/5"
            style={{
              color: anyAudioActive ? palette.accent : palette.muted,
              backgroundColor: anyAudioActive ? `${palette.accent}16` : 'transparent',
            }}
            title={anyAudioActive ? '暂停全部声音' : '恢复声景与音乐'}
            aria-label={anyAudioActive ? '暂停全部声音' : '恢复声景与音乐'}
          >
            {anyAudioActive ? (
              <AudioEqBars accent={palette.accent} />
            ) : (
              <Headphones className="w-3.5 h-3.5" />
            )}
          </button>

          {!isDesktop && (
            <button
              type="button"
              onClick={onToggleSettings}
              className="cs-tactile-press inline-flex items-center justify-center w-7 h-7 rounded-lg hover:bg-black/5"
              style={{ color: settingsOpen ? palette.accent : palette.muted }}
              title="空间设置"
              aria-label="空间设置"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          )}

          {isDesktop && (
            <>
              <button
                type="button"
                onClick={() => onToggleWindowPin?.()}
                className="cs-tactile-press inline-flex items-center justify-center w-7 h-7 rounded-lg hover:bg-black/5"
                style={{
                  color: windowPinned ? palette.accent : palette.muted,
                  backgroundColor: windowPinned ? `${palette.accent}18` : 'transparent',
                }}
                title={windowPinned ? '取消窗口置顶' : '窗口置顶'}
                aria-label={windowPinned ? '取消窗口置顶' : '窗口置顶'}
                aria-pressed={windowPinned}
              >
                {windowPinned ? (
                  <PinOff className="w-3.5 h-3.5" />
                ) : (
                  <Pin className="w-3.5 h-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => onToggleWindowCompact?.()}
                className="cs-tactile-press inline-flex items-center justify-center w-7 h-7 rounded-lg hover:bg-black/5"
                style={{ color: palette.accent }}
                title="恢复标准视窗"
                aria-label="恢复标准视窗"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </header>
    );
  }

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-3 px-5 py-4 transition-opacity duration-700 ${visibilityClass}`}
    >
      {/* Left: Editorial Co-working Studio Call-Sign Plaque */}
      <div
        className="cs-craft-dock inline-flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 backdrop-blur-xl shrink-0 whitespace-nowrap"
        style={{
          backgroundColor: `${palette.surface}e0`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        {/* Live Amber Beacon + Serif Title */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
            {liveActive && (
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-55"
                style={{ backgroundColor: palette.accent }}
              />
            )}
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{
                backgroundColor: liveActive ? palette.accent : palette.muted,
              }}
            />
          </span>
          <div className="leading-none">
            <div className="font-serif text-[13.5px] font-medium tracking-[0.06em] whitespace-nowrap">
              协作通话连线中
            </div>
            <div
              className="hidden md:block font-mono text-[9px] uppercase tracking-[0.16em] mt-0.5 whitespace-nowrap"
              style={{ color: palette.muted }}
            >
              {liveActive ? 'ON AIR · STUDIO ROOM' : 'STANDBY · QUIET ROOM'}
            </div>
          </div>
        </div>

        <span
          aria-hidden="true"
          className="h-5 w-px opacity-60 shrink-0"
          style={{ backgroundColor: palette.border }}
        />

        {/* Global Audio Mute / Resume Quick Switch */}
        <button
          type="button"
          onClick={onQuickToggleAudio}
          className="cs-tactile-press inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-xs hover:bg-black/5 whitespace-nowrap shrink-0"
          style={{
            color: anyAudioActive ? palette.accent : palette.muted,
            backgroundColor: anyAudioActive ? `${palette.accent}15` : 'transparent',
          }}
          title={anyAudioActive ? '点击一键静音全部音轨' : '点击恢复声景与音乐'}
        >
          {anyAudioActive ? (
            <AudioEqBars accent={palette.accent} />
          ) : (
            <Headphones className="w-3.5 h-3.5" />
          )}
          <span className="font-serif tracking-wide whitespace-nowrap">{audioStatusLabel}</span>
        </button>

        {weatherBadge && (
          <>
            <span
              aria-hidden="true"
              className="hidden xl:block h-4 w-px opacity-50 shrink-0"
              style={{ backgroundColor: palette.border }}
            />
            <button
              type="button"
              onClick={onToggleSettings}
              className="hidden xl:inline-flex items-center gap-1 rounded-xl px-2 py-1 text-[11px] hover:bg-black/5 whitespace-nowrap shrink-0"
              style={{ color: palette.muted }}
              title="天气自动色温联动中 · 点击调整"
            >
              <CloudSun className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              <span>{weatherBadge}</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Streamlined Studio Keycap Dock (no redundant timer/theme clutter) */}
      <nav
        aria-label="空间工具栏"
        className="cs-craft-dock inline-flex items-center gap-1 rounded-2xl border p-1 backdrop-blur-xl shrink-0 whitespace-nowrap"
        style={{
          backgroundColor: `${palette.surface}e0`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <DockTab
          active={ambienceOpen}
          palette={palette}
          onClick={onToggleAmbience}
          title="自然声景、Lo-Fi 歌单与窗外风景"
        >
          <Music className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden md:inline font-serif tracking-wider whitespace-nowrap">
            声景与窗外
          </span>
        </DockTab>

        <DockTab
          active={productivityOpen}
          palette={palette}
          onClick={onToggleProductivity}
          title="待办清单、随手便签与窗前日记"
          ariaPressed={productivityOpen}
        >
          <ListTodo className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden lg:inline font-serif tracking-wider whitespace-nowrap">
            待办与日记
          </span>
          {openTodoCount > 0 && (
            <span
              className="font-mono text-[10px] tabular-nums rounded-md px-1.5 leading-4"
              style={{ backgroundColor: `${palette.accent}28`, color: palette.ink }}
            >
              {openTodoCount}
            </span>
          )}
        </DockTab>

        {/* Wax-Seal Bookmark Tab for Bond & Story */}
        <button
          type="button"
          onClick={onOpenStory}
          className="cs-tactile-press relative inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[12.5px] whitespace-nowrap shrink-0"
          style={{
            backgroundColor: `${palette.accent}1c`,
            borderColor: unreadStoryCount > 0 ? palette.accent : `${palette.accent}55`,
            color: palette.ink,
          }}
          title="羁绊等级与 Lo-Fi 故事章节"
        >
          <BookHeart className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden lg:inline font-serif tracking-wider">羁绊故事</span>
          <span
            className="font-serif italic text-[11px] font-medium px-0.5"
            style={{ color: palette.accent }}
          >
            Lv.{bondLevel}
          </span>
          {unreadStoryCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2"
              style={{
                backgroundColor: palette.accent,
                boxShadow: `0 0 8px ${palette.accent}`,
              }}
              aria-label={`${unreadStoryCount} 话未读故事`}
            />
          )}
        </button>

        <DockTab
          active={false}
          palette={palette}
          onClick={onOpenInsights}
          title="陪伴打卡日历、番茄收获与成就陈列馆"
        >
          <CalendarDays className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden xl:inline font-serif tracking-wider whitespace-nowrap">
            日历与成就
          </span>
        </DockTab>

        <span
          aria-hidden="true"
          className="h-4 w-px mx-0.5 opacity-55 shrink-0"
          style={{ backgroundColor: palette.border }}
        />

        <DockTab
          active={settingsOpen}
          palette={palette}
          onClick={onToggleSettings}
          title="主题色温、时间/天气自动切换与空间偏好"
          ariaPressed={settingsOpen}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden xl:inline font-serif tracking-wider whitespace-nowrap">设置</span>
        </DockTab>

        {isDesktop && (
          <>
            <span
              aria-hidden="true"
              className="h-4 w-px mx-0.5 opacity-55 shrink-0"
              style={{ backgroundColor: palette.border }}
            />
            <DockTab
              active={windowPinned}
              palette={palette}
              onClick={() => onToggleWindowPin?.()}
              title={windowPinned ? '取消窗口置顶' : '窗口置顶'}
              ariaPressed={windowPinned}
            >
              {windowPinned ? (
                <PinOff className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              ) : (
                <Pin className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              )}
            </DockTab>
            <DockTab
              active={windowCompact}
              palette={palette}
              onClick={() => onToggleWindowCompact?.()}
              title={windowCompact ? '恢复标准视窗' : '切换角落小窗伴学'}
              ariaPressed={windowCompact}
            >
              {windowCompact ? (
                <Maximize2 className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              ) : (
                <Minimize2 className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              )}
            </DockTab>
          </>
        )}
      </nav>
    </header>
  );
});

function AudioEqBars({ accent }: { accent: string }) {
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[2px] h-3 w-3.5 justify-center">
      <span
        className="w-[2px] h-full rounded-full cs-eq-bar"
        style={{ backgroundColor: accent, animationDelay: '0s' }}
      />
      <span
        className="w-[2px] h-full rounded-full cs-eq-bar"
        style={{ backgroundColor: accent, animationDelay: '0.22s' }}
      />
      <span
        className="w-[2px] h-full rounded-full cs-eq-bar"
        style={{ backgroundColor: accent, animationDelay: '0.45s' }}
      />
    </span>
  );
}

function DockTab({
  active,
  palette,
  onClick,
  title,
  ariaPressed,
  children,
}: {
  active: boolean;
  palette: ThemePalette;
  onClick: () => void;
  title: string;
  ariaPressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={ariaPressed}
      className="cs-tactile-press relative inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12.5px] hover:bg-black/5 whitespace-nowrap shrink-0"
      style={{
        backgroundColor: active ? `${palette.accent}1f` : 'transparent',
        boxShadow: active ? `inset 0 0 0 1px ${palette.accent}66` : undefined,
      }}
    >
      {children}
      {active && (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-3.5 h-[2px] rounded-full"
          style={{ backgroundColor: palette.accent }}
        />
      )}
    </button>
  );
}
