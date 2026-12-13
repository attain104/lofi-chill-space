import { memo, useEffect, useMemo, useState } from 'react';
import {
  ListOrdered,
  Pause,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { buildMusicPlaylist } from '../config/lofiTracks';
import type { ThemePalette } from '../config/themes';
import { audioEngine, type MusicProgressSnapshot } from '../engines/audioEngine';
import { useAmbienceStore } from '../store';
import type { CornerPosition, MusicRepeatMode } from '../types';
import { MarqueeText } from './MarqueeText';

interface MiniMusicPlayerProps {
  palette: ThemePalette;
  isIdle: boolean;
  compact?: boolean;
  clockPosition: CornerPosition;
  onOpenPlaylist: () => void;
}

const REPEAT_META: Record<MusicRepeatMode, { label: string; icon: typeof ListOrdered }> = {
  list: { label: '列表循环', icon: ListOrdered },
  single: { label: '单曲循环', icon: Repeat1 },
  shuffle: { label: '随机播放', icon: Shuffle },
};

function VinylDiscIcon({
  spinning,
  accent,
  sizeClass = 'w-9 h-9',
}: {
  spinning: boolean;
  accent: string;
  sizeClass?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`${sizeClass} shrink-0 ${spinning ? 'cs-spin-slow' : ''}`}
      aria-hidden="true"
    >
      <circle cx="20" cy="20" r="18.5" fill="#1b1816" stroke={accent} strokeOpacity="0.45" strokeWidth="1" />
      <circle cx="20" cy="20" r="15" fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="0.7" />
      <circle cx="20" cy="20" r="11.8" fill="none" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="0.7" />
      <path
        d="M8 14 A14 14 0 0 1 26 7"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.18"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="7.2" fill={accent} />
      <circle cx="20" cy="20" r="5.4" fill="none" stroke="#fff8eb" strokeOpacity="0.4" strokeWidth="0.6" />
      <circle cx="20" cy="20" r="1.7" fill="#1b1816" />
    </svg>
  );
}

function MusicProgressBar({
  accent,
  border,
  compact,
  isMusicPlaying,
}: {
  accent: string;
  border: string;
  compact: boolean;
  isMusicPlaying: boolean;
}) {
  const [progress, setProgress] = useState<MusicProgressSnapshot>(() =>
    audioEngine.getMusicProgress(),
  );

  useEffect(() => {
    return audioEngine.subscribeMusicProgress(setProgress);
  }, []);

  const progressRatio =
    progress.durationSec && progress.durationSec > 0
      ? Math.min(1, Math.max(0, progress.currentSec / progress.durationSec))
      : 0;

  return (
    <div
      className={`absolute bottom-0 left-0 right-0 ${
        compact ? 'h-[2px]' : 'h-[2.5px]'
      } pointer-events-none`}
      style={{ backgroundColor: `${border}55` }}
    >
      <div
        className="h-full transition-all duration-300"
        style={{
          width: `${progressRatio * 100}%`,
          backgroundColor: accent,
          boxShadow: !compact && isMusicPlaying ? `0 0 8px ${accent}` : undefined,
        }}
      />
    </div>
  );
}

export const MiniMusicPlayer = memo(function MiniMusicPlayer({
  palette,
  isIdle,
  compact = false,
  clockPosition,
  onOpenPlaylist,
}: MiniMusicPlayerProps) {
  const settings = useAmbienceStore((s) => s.settings);
  const customMusicTracks = useAmbienceStore((s) => s.customMusicTracks);
  const toggleMusicPlaying = useAmbienceStore((s) => s.toggleMusicPlaying);
  const nextMusicTrack = useAmbienceStore((s) => s.nextMusicTrack);
  const prevMusicTrack = useAmbienceStore((s) => s.prevMusicTrack);
  const cycleMusicRepeatMode = useAmbienceStore((s) => s.cycleMusicRepeatMode);

  const playlist = useMemo(
    () => buildMusicPlaylist(customMusicTracks),
    [customMusicTracks],
  );
  const activeTrack =
    playlist.find((t) => t.id === settings.musicTrackId) ?? playlist[0] ?? null;

  const isMusicPlaying = settings.musicPlaying && Boolean(activeTrack);
  const repeatMeta = REPEAT_META[settings.musicRepeatMode];
  const RepeatIcon = repeatMeta.icon;

  if (!activeTrack) return null;

  // Compact mini-window card (participates in unified non-overlapping bottom flex dock)
  if (compact) {
    return (
      <aside
        aria-label="Lo-Fi 音乐播放器"
        className={`pointer-events-auto flex-1 min-w-0 select-none transition-opacity duration-500 ${
          isIdle ? 'opacity-70 hover:opacity-100' : 'opacity-95 hover:opacity-100'
        }`}
      >
        <div
          className="cs-washi-card relative overflow-hidden flex items-center gap-2 rounded-xl border px-2.5 py-1.5 backdrop-blur-xl"
          style={{
            backgroundColor: `${palette.surface}ea`,
            borderColor: isMusicPlaying ? `${palette.accent}99` : palette.border,
            color: palette.ink,
          }}
        >
          <button
            type="button"
            onClick={onOpenPlaylist}
            className="cs-tactile-press shrink-0 rounded-full"
            title="打开 Lo-Fi 歌单"
            aria-label="打开 Lo-Fi 歌单"
          >
            <VinylDiscIcon spinning={isMusicPlaying} accent={palette.accent} sizeClass="w-7 h-7" />
          </button>

          <button
            type="button"
            onClick={onOpenPlaylist}
            className="min-w-0 flex-1 text-left leading-tight hover:opacity-85"
            title={activeTrack.title}
          >
            <MarqueeText
              text={activeTrack.title}
              className="font-serif text-[11.5px] font-medium tracking-wide"
            />
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={prevMusicTrack}
              className="cs-tactile-press p-1 rounded-md opacity-75 hover:opacity-100 hover:bg-black/5"
              title="上一首"
              aria-label="上一首"
            >
              <SkipBack className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={toggleMusicPlaying}
              className="cs-brass-btn flex h-6 w-6 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: palette.accent }}
              title={isMusicPlaying ? '暂停音乐' : '播放音乐'}
              aria-label={isMusicPlaying ? '暂停音乐' : '播放音乐'}
            >
              {isMusicPlaying ? (
                <Pause className="w-3 h-3" />
              ) : (
                <Play className="w-3 h-3 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => nextMusicTrack(false)}
              className="cs-tactile-press p-1 rounded-md opacity-75 hover:opacity-100 hover:bg-black/5"
              title="下一首"
              aria-label="下一首"
            >
              <SkipForward className="w-3 h-3" />
            </button>
          </div>

          <MusicProgressBar
            accent={palette.accent}
            border={palette.border}
            compact
            isMusicPlaying={isMusicPlaying}
          />
        </div>
      </aside>
    );
  }

  const positionClass =
    clockPosition === 'bottom-left' ? 'bottom-6 right-6' : 'bottom-6 left-6';

  const visibilityClass = isIdle
    ? 'opacity-0 pointer-events-none hover:opacity-100 hover:pointer-events-auto'
    : 'opacity-95 hover:opacity-100';

  return (
    <aside
      aria-label="Lo-Fi 音乐播放器"
      className={`fixed z-20 ${positionClass} select-none transition-opacity duration-700 ${visibilityClass}`}
    >
      <div
        className="cs-washi-card relative overflow-hidden flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 backdrop-blur-xl max-w-[20.5rem]"
        style={{
          backgroundColor: `${palette.surface}e8`,
          borderColor: isMusicPlaying ? `${palette.accent}99` : palette.border,
          color: palette.ink,
        }}
      >
        <button
          type="button"
          onClick={onOpenPlaylist}
          className="cs-tactile-press relative flex items-center justify-center rounded-full hover:scale-105"
          title="打开 Lo-Fi 歌单与音乐设置"
          aria-label="打开 Lo-Fi 歌单"
        >
          <VinylDiscIcon spinning={isMusicPlaying} accent={palette.accent} />
        </button>

        <button
          type="button"
          onClick={onOpenPlaylist}
          className="min-w-0 w-28 sm:w-36 text-left leading-tight hover:opacity-85 transition-opacity"
          title={`${activeTrack.title} · 点击展开歌单`}
        >
          <div className="flex items-center gap-1.5 mb-0.5">
            {isMusicPlaying && (
              <span aria-hidden="true" className="inline-flex items-end gap-[1.5px] h-2.5 shrink-0">
                <span
                  className="w-[1.5px] h-full rounded-full cs-eq-bar"
                  style={{ backgroundColor: palette.accent, animationDelay: '0s' }}
                />
                <span
                  className="w-[1.5px] h-full rounded-full cs-eq-bar"
                  style={{ backgroundColor: palette.accent, animationDelay: '0.28s' }}
                />
                <span
                  className="w-[1.5px] h-full rounded-full cs-eq-bar"
                  style={{ backgroundColor: palette.accent, animationDelay: '0.52s' }}
                />
              </span>
            )}
            <span
              className="font-mono text-[9px] uppercase tracking-[0.14em] truncate"
              style={{ color: isMusicPlaying ? palette.accent : palette.muted }}
            >
              {isMusicPlaying ? 'ON DECK' : 'STANDBY'} · {repeatMeta.label}
            </span>
          </div>
          <MarqueeText
            text={activeTrack.title}
            className="font-serif text-[12.5px] font-medium tracking-wide leading-snug"
          />
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={prevMusicTrack}
            className="cs-tactile-press p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5"
            title="上一首"
            aria-label="上一首"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleMusicPlaying}
            className="cs-brass-btn flex h-7 w-7 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: palette.accent }}
            title={isMusicPlaying ? '暂停音乐' : '播放音乐'}
            aria-label={isMusicPlaying ? '暂停音乐' : '播放音乐'}
          >
            {isMusicPlaying ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => nextMusicTrack(false)}
            className="cs-tactile-press p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5"
            title="下一首"
            aria-label="下一首"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={cycleMusicRepeatMode}
            className="cs-tactile-press p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5"
            title={`切换循环模式（当前：${repeatMeta.label}）`}
            aria-label={`循环模式：${repeatMeta.label}`}
            style={{ color: settings.musicRepeatMode === 'list' ? undefined : palette.accent }}
          >
            <RepeatIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Warm glowing filament progress bar */}
        <MusicProgressBar
          accent={palette.accent}
          border={palette.border}
          compact={false}
          isMusicPlaying={isMusicPlaying}
        />
      </div>
    </aside>
  );
});
