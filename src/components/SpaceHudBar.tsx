import {
  BookHeart,
  CalendarDays,
  Headphones,
  ListTodo,
  Maximize2,
  Minimize2,
  Music,
  Palette,
  Pin,
  PinOff,
  Timer,
  UserRound,
} from 'lucide-react';
import { SPACE_THEMES, type ThemePalette } from '../config/themes';
import type { SpaceTheme, TimerMode } from '../types';

interface SpaceHudBarProps {
  isIdle: boolean;
  theme: SpaceTheme;
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerLabel: string | null;
  ambienceActive: boolean;
  ambienceOpen?: boolean;
  timerOpen?: boolean;
  palette: ThemePalette;
  onQuickToggleAudio: () => void;
  onCycleTheme: () => void;
  onToggleAmbience: () => void;
  onToggleTimer: () => void;
  onOpenInsights: () => void;
  productivityOpen: boolean;
  openTodoCount: number;
  onToggleProductivity: () => void;
  companionVisible: boolean;
  onToggleCompanion: () => void;
  bondLevel: number;
  unreadStoryCount: number;
  onOpenStory: () => void;
  isDesktop?: boolean;
  windowPinned?: boolean;
  windowCompact?: boolean;
  onToggleWindowPin?: () => void;
  onToggleWindowCompact?: () => void;
}

export function SpaceHudBar({
  isIdle,
  theme,
  timerMode,
  timerStatus,
  timerLabel,
  ambienceActive,
  ambienceOpen = false,
  timerOpen = false,
  palette,
  onQuickToggleAudio,
  onCycleTheme,
  onToggleAmbience,
  onToggleTimer,
  onOpenInsights,
  productivityOpen,
  openTodoCount,
  onToggleProductivity,
  companionVisible,
  onToggleCompanion,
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

  const timerRunning = timerStatus === 'running';
  const timerHighlighted = timerMode !== 'passive' && timerStatus !== 'idle';
  const liveActive = timerRunning || ambienceActive;

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-3 px-5 py-4 transition-opacity duration-700 ${visibilityClass}`}
    >
      {/* Left: Editorial Co-working Studio Call-Sign Plaque */}
      <div
        className="cs-craft-dock inline-flex items-center gap-3 rounded-2xl border px-3.5 py-2 backdrop-blur-xl"
        style={{
          backgroundColor: `${palette.surface}e0`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        {/* Live Amber Beacon + Serif Title */}
        <div className="flex items-center gap-2.5">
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
            <div className="font-serif text-[13.5px] font-medium tracking-[0.06em]">
              协作通话连线中
            </div>
            <div
              className="hidden sm:block font-mono text-[9px] uppercase tracking-[0.16em] mt-0.5"
              style={{ color: palette.muted }}
            >
              {liveActive ? 'ON AIR · STUDIO ROOM' : 'STANDBY · QUIET ROOM'}
            </div>
          </div>
        </div>

        <span
          aria-hidden="true"
          className="h-5 w-px opacity-60"
          style={{ backgroundColor: palette.border }}
        />

        {/* Soundscape Quick Switch with Analog Equalizer Bars */}
        <button
          type="button"
          onClick={onQuickToggleAudio}
          className="cs-tactile-press inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-xs hover:bg-black/5"
          style={{
            color: ambienceActive ? palette.accent : palette.muted,
            backgroundColor: ambienceActive ? `${palette.accent}15` : 'transparent',
          }}
          title={ambienceActive ? '点击暂停环境音与 Lo-Fi' : '点击开启环境音与 Lo-Fi'}
        >
          {ambienceActive ? (
            <span aria-hidden="true" className="inline-flex items-end gap-[2px] h-3 w-3.5 justify-center">
              <span
                className="w-[2px] h-full rounded-full cs-eq-bar"
                style={{ backgroundColor: palette.accent, animationDelay: '0s' }}
              />
              <span
                className="w-[2px] h-full rounded-full cs-eq-bar"
                style={{ backgroundColor: palette.accent, animationDelay: '0.22s' }}
              />
              <span
                className="w-[2px] h-full rounded-full cs-eq-bar"
                style={{ backgroundColor: palette.accent, animationDelay: '0.45s' }}
              />
            </span>
          ) : (
            <Headphones className="w-3.5 h-3.5" />
          )}
          <span className="font-serif tracking-wide">
            {ambienceActive ? '声景播放中' : '开启声景'}
          </span>
        </button>

        {/* Companion Presence Toggle */}
        <button
          type="button"
          onClick={onToggleCompanion}
          className="cs-tactile-press inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs hover:bg-black/5"
          style={{
            color: companionVisible ? palette.ink : palette.muted,
            backgroundColor: companionVisible ? `${palette.accent}12` : 'transparent',
          }}
          title={companionVisible ? '暂时收起书桌伙伴小屿' : '请小屿回到书桌前'}
          aria-pressed={companionVisible}
          aria-label={companionVisible ? '隐藏桌面伙伴小屿' : '显示桌面伙伴小屿'}
        >
          <UserRound
            className="w-3.5 h-3.5"
            style={{ color: companionVisible ? palette.accent : undefined }}
          />
          <span className="hidden xl:inline font-serif tracking-wide">
            {companionVisible ? '小屿在席' : '仅赏窗景'}
          </span>
        </button>
      </div>

      {/* Right: Sculpted Studio Keycap Dock */}
      <nav
        aria-label="空间工具栏"
        className="cs-craft-dock inline-flex items-center gap-1 rounded-2xl border p-1 backdrop-blur-xl"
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
          title="Lo-Fi 混音与窗外风景"
        >
          <Music className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden sm:inline font-serif tracking-wider">声景与窗外</span>
        </DockTab>

        <DockTab
          active={timerOpen || timerHighlighted}
          palette={palette}
          onClick={onToggleTimer}
          title="番茄钟与专注节律"
        >
          <Timer className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          {timerLabel ? (
            <span className="font-mono text-xs font-medium tabular-nums tracking-tight">
              {timerLabel}
            </span>
          ) : (
            <span className="hidden sm:inline font-serif tracking-wider">番茄钟</span>
          )}
        </DockTab>

        <DockTab
          active={false}
          palette={palette}
          onClick={onCycleTheme}
          title="切换室内光影色温"
        >
          <Palette className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden md:inline font-serif tracking-wider">
            {SPACE_THEMES[theme].label}
          </span>
        </DockTab>

        <span
          aria-hidden="true"
          className="h-4 w-px mx-0.5 opacity-55"
          style={{ backgroundColor: palette.border }}
        />

        <DockTab
          active={productivityOpen}
          palette={palette}
          onClick={onToggleProductivity}
          title="待办清单与随手便签"
          ariaPressed={productivityOpen}
        >
          <ListTodo className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden lg:inline font-serif tracking-wider">待办与便签</span>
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
          className="cs-tactile-press relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12.5px]"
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
            className="font-serif italic text-[11px] font-medium px-1"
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
          title="陪伴打卡日历与成就陈列馆"
        >
          <CalendarDays className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          <span className="hidden xl:inline font-serif tracking-wider">日历与成就</span>
        </DockTab>

        {isDesktop && (
          <>
            <span
              aria-hidden="true"
              className="h-4 w-px mx-0.5 opacity-55"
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
      className="cs-tactile-press relative inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[12.5px] hover:bg-black/5"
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
