import {
  BookHeart,
  CalendarDays,
  Headphones,
  ListTodo,
  Music,
  Palette,
  Radio,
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
}

export function SpaceHudBar({
  isIdle,
  theme,
  timerMode,
  timerStatus,
  timerLabel,
  ambienceActive,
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
}: SpaceHudBarProps) {
  const visibilityClass = isIdle
    ? 'opacity-0 pointer-events-none hover:opacity-100 hover:pointer-events-auto'
    : 'opacity-95 hover:opacity-100';

  const timerRunning = timerStatus === 'running';
  const timerHighlighted = timerMode !== 'passive' && timerStatus !== 'idle';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-3 px-5 py-4 transition-opacity duration-700 ${visibilityClass}`}
    >
      {/* Left: "Co-working Call" status pill inspired by Chill with You: Lo-Fi Story */}
      <div
        className="inline-flex items-center gap-2.5 rounded-full border px-4 py-2 text-[13px] backdrop-blur-xl shadow-sm"
        style={{
          backgroundColor: `${palette.surface}d8`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <Radio
          className={`w-4 h-4 shrink-0 ${timerRunning || ambienceActive ? 'animate-pulse' : ''}`}
          style={{ color: palette.accent }}
        />
        <span className="font-medium tracking-wide">协作通话连线中</span>
        <span className="opacity-40">·</span>
        <button
          type="button"
          onClick={onQuickToggleAudio}
          className="inline-flex items-center gap-1.5 text-xs hover:opacity-85 transition-opacity"
          style={{ color: ambienceActive ? palette.accent : palette.muted }}
          title={ambienceActive ? '点击暂停环境音与 Lo-Fi' : '点击开启环境音与 Lo-Fi'}
        >
          <Headphones className="w-3.5 h-3.5" />
          <span>{ambienceActive ? '声景播放中' : '点击开启声景'}</span>
        </button>
        <span className="opacity-40">·</span>
        <button
          type="button"
          onClick={onToggleCompanion}
          className="inline-flex items-center gap-1 text-xs hover:opacity-85 transition-opacity"
          style={{ color: companionVisible ? palette.ink : palette.muted }}
          title={companionVisible ? '暂时收起书桌伙伴小屿' : '请小屿回到书桌前'}
          aria-pressed={companionVisible}
          aria-label={companionVisible ? '隐藏桌面伙伴小屿' : '显示桌面伙伴小屿'}
        >
          <UserRound
            className="w-3.5 h-3.5"
            style={{ color: companionVisible ? palette.accent : undefined }}
          />
          <span className="hidden xl:inline">{companionVisible ? '小屿在席' : '仅赏窗景'}</span>
        </button>
      </div>

      {/* Right: Edge HUD controls */}
      <div className="flex items-center gap-2">
        <div
          className="inline-flex items-center rounded-full border backdrop-blur-xl shadow-sm overflow-hidden divide-x"
          style={{
            backgroundColor: `${palette.surface}d8`,
            borderColor: timerHighlighted ? palette.accent : palette.border,
            color: palette.ink,
          }}
        >
          <button
            type="button"
            onClick={onToggleAmbience}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] transition-colors hover:bg-black/5"
            style={{ borderColor: palette.border }}
            title="Lo-Fi 混音与窗外风景"
          >
            <Music className="w-4 h-4" style={{ color: palette.accent }} />
            <span className="hidden sm:inline">声景与窗外</span>
          </button>

          <button
            type="button"
            onClick={onToggleTimer}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] transition-colors hover:bg-black/5"
            style={{
              borderColor: palette.border,
              backgroundColor: timerHighlighted ? `${palette.accent}18` : 'transparent',
            }}
            title="番茄钟与专注节律"
          >
            <Timer className="w-4 h-4" style={{ color: palette.accent }} />
            {timerLabel ? (
              <span className="font-mono text-xs font-medium tabular-nums">{timerLabel}</span>
            ) : (
              <span className="hidden sm:inline">番茄钟</span>
            )}
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] transition-colors hover:bg-black/5"
            style={{ borderColor: palette.border }}
            title="切换室内光影色温"
          >
            <Palette className="w-4 h-4" style={{ color: palette.accent }} />
            <span className="hidden md:inline">{SPACE_THEMES[theme].label}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleProductivity}
          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] backdrop-blur-xl shadow-sm transition-all hover:shadow"
          style={{
            backgroundColor: productivityOpen ? `${palette.accent}22` : `${palette.surface}d8`,
            borderColor: productivityOpen ? palette.accent : palette.border,
            color: palette.ink,
          }}
          title="待办清单与随手便签"
          aria-pressed={productivityOpen}
        >
          <ListTodo className="w-4 h-4" style={{ color: palette.accent }} />
          <span className="hidden lg:inline">待办与便签</span>
          {openTodoCount > 0 && (
            <span
              className="font-mono text-[10px] tabular-nums rounded-full px-1.5 leading-4"
              style={{ backgroundColor: `${palette.accent}2a`, color: palette.ink }}
            >
              {openTodoCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenStory}
          className="relative inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] backdrop-blur-xl shadow-sm transition-all hover:shadow"
          style={{
            backgroundColor: `${palette.surface}d8`,
            borderColor: unreadStoryCount > 0 ? palette.accent : palette.border,
            color: palette.ink,
          }}
          title="羁绊等级与 Lo-Fi 故事章节"
        >
          <BookHeart className="w-4 h-4" style={{ color: palette.accent }} />
          <span className="hidden lg:inline">羁绊故事</span>
          <span
            className="font-mono text-[10px] tabular-nums rounded-full px-1.5 leading-4"
            style={{ backgroundColor: `${palette.accent}24`, color: palette.ink }}
          >
            Lv.{bondLevel}
          </span>
          {unreadStoryCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: palette.accent }}
              aria-label={`${unreadStoryCount} 话未读故事`}
            />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenInsights}
          className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[13px] backdrop-blur-xl shadow-sm transition-all hover:shadow"
          style={{
            backgroundColor: `${palette.surface}d8`,
            borderColor: palette.border,
            color: palette.ink,
          }}
          title="陪伴打卡日历与成就陈列馆"
        >
          <CalendarDays className="w-4 h-4" style={{ color: palette.accent }} />
          <span className="hidden lg:inline">日历与成就</span>
        </button>
      </div>
    </header>
  );
}
