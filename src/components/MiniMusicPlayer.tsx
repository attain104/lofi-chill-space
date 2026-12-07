import { useEffect, useMemo, useState } from 'react';
import {
  Disc3,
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
  clockPosition: CornerPosition;
  onOpenPlaylist: () => void;
}

const REPEAT_META: Record<MusicRepeatMode, { label: string; icon: typeof ListOrdered }> = {
  list: { label: '列表循环', icon: ListOrdered },
  single: { label: '单曲循环', icon: Repeat1 },
  shuffle: { label: '随机播放', icon: Shuffle },
};

export function MiniMusicPlayer({
  palette,
  isIdle,
  clockPosition,
  onOpenPlaylist,
}: MiniMusicPlayerProps) {
  const settings = useAmbienceStore((s) => s.settings);
  const customMusicTracks = useAmbienceStore((s) => s.customMusicTracks);
  const toggleMusicPlayPause = useAmbienceStore((s) => s.toggleMusicPlayPause);
  const nextMusicTrack = useAmbienceStore((s) => s.nextMusicTrack);
  const prevMusicTrack = useAmbienceStore((s) => s.prevMusicTrack);
  const cycleMusicRepeatMode = useAmbienceStore((s) => s.cycleMusicRepeatMode);

  const [progress, setProgress] = useState<MusicProgressSnapshot>(() =>
    audioEngine.getMusicProgress(),
  );

  useEffect(() => {
    return audioEngine.subscribeMusicProgress(setProgress);
  }, []);

  const playlist = useMemo(
    () => buildMusicPlaylist(customMusicTracks),
    [customMusicTracks],
  );
  const activeTrack =
    playlist.find((t) => t.id === settings.musicTrackId) ?? playlist[0] ?? null;

  const isMusicPlaying = settings.isPlaying && !settings.musicPaused && Boolean(activeTrack);
  const repeatMeta = REPEAT_META[settings.musicRepeatMode];
  const RepeatIcon = repeatMeta.icon;

  const progressRatio =
    progress.durationSec && progress.durationSec > 0
      ? Math.min(1, Math.max(0, progress.currentSec / progress.durationSec))
      : 0;

  // Place opposite to CornerClock when CornerClock sits at bottom-left
  const positionClass =
    clockPosition === 'bottom-left' ? 'bottom-6 right-6' : 'bottom-6 left-6';

  const visibilityClass = isIdle
    ? 'opacity-0 pointer-events-none hover:opacity-100 hover:pointer-events-auto'
    : 'opacity-95 hover:opacity-100';

  if (!activeTrack) return null;

  return (
    <aside
      aria-label="Lo-Fi 音乐播放器"
      className={`fixed z-20 ${positionClass} select-none transition-opacity duration-700 ${visibilityClass}`}
    >
      <div
        className="relative overflow-hidden flex items-center gap-2.5 rounded-2xl border px-3 py-2 backdrop-blur-xl shadow-md max-w-[19rem]"
        style={{
          backgroundColor: `${palette.surface}e6`,
          borderColor: isMusicPlaying ? palette.accent : palette.border,
          color: palette.ink,
        }}
      >
        <button
          type="button"
          onClick={onOpenPlaylist}
          className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-transform hover:scale-105"
          style={{ borderColor: palette.border, backgroundColor: palette.bg }}
          title="打开 Lo-Fi 歌单与声景设置"
          aria-label="打开 Lo-Fi 歌单"
        >
          <Disc3
            className={`h-4 w-4 ${isMusicPlaying ? 'cs-spin-slow' : ''}`}
            style={{ color: palette.accent }}
          />
        </button>

        <button
          type="button"
          onClick={onOpenPlaylist}
          className="min-w-0 w-28 sm:w-32 text-left leading-tight hover:opacity-85 transition-opacity"
          title={`${activeTrack.title} · 点击展开歌单`}
        >
          <MarqueeText
            text={activeTrack.title}
            className="text-xs font-medium tracking-wide"
          />
          <div className="text-[10px] truncate mt-0.5" style={{ color: palette.muted }}>
            {isMusicPlaying ? 'Lo-Fi 伴奏中' : 'Lo-Fi 已暂停'} · {repeatMeta.label}
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={prevMusicTrack}
            className="p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5 transition-all"
            title="上一首"
            aria-label="上一首"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleMusicPlayPause}
            className="flex h-7 w-7 items-center justify-center rounded-full text-white transition-opacity hover:opacity-90"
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
            className="p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5 transition-all"
            title="下一首"
            aria-label="下一首"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={cycleMusicRepeatMode}
            className="p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5 transition-all"
            title={`切换循环模式（当前：${repeatMeta.label}）`}
            aria-label={`循环模式：${repeatMeta.label}`}
            style={{ color: settings.musicRepeatMode === 'list' ? undefined : palette.accent }}
          >
            <RepeatIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Subtle progress hairline along bottom edge */}
        <div
          className="absolute bottom-0 left-0 right-0 h-[2px] pointer-events-none"
          style={{ backgroundColor: `${palette.border}66` }}
        >
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressRatio * 100}%`,
              backgroundColor: palette.accent,
            }}
          />
        </div>
      </div>
    </aside>
  );
}
