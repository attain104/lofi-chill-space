import { memo, useEffect, useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { buildMusicPlaylist } from '../config/lofiTracks';
import type { ThemePalette } from '../config/themes';
import { audioEngine, type MusicProgressSnapshot } from '../engines/audioEngine';
import { useAmbienceStore } from '../store';
import type { CornerPosition } from '../types';
import { isAppHidden, subscribeVisibility } from '../utils/visibility';
import { MarqueeText } from './MarqueeText';
import { DeskObjectPlate } from './ui';

interface MiniMusicPlayerProps {
  palette: ThemePalette;
  clockPosition: CornerPosition;
  onOpenPlaylist: () => void;
}

function formatTrackTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function VinylOrb({ playing }: { playing: boolean }) {
  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <svg
        viewBox="0 0 40 40"
        className="w-full h-full cs-vinyl-spin"
        data-paused={playing ? undefined : 'true'}
        aria-hidden="true"
      >
        <circle
          cx="20"
          cy="20"
          r="19"
          fill="#1b1816"
          stroke="rgb(var(--cs-ink) / 0.16)"
          strokeWidth="0.9"
        />
        <circle
          cx="20"
          cy="20"
          r="15.2"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.08"
          strokeWidth="0.7"
        />
        <circle
          cx="20"
          cy="20"
          r="12"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.09"
          strokeWidth="0.7"
        />
        <path
          d="M8.5 14 A13.8 13.8 0 0 1 26 7.4"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.18"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle
          cx="20"
          cy="20"
          r="6.6"
          fill={playing ? 'rgb(var(--cs-accent))' : 'rgb(var(--cs-muted) / 0.7)'}
        />
        <circle
          cx="20"
          cy="20"
          r="4.8"
          fill="none"
          stroke="#fff8eb"
          strokeOpacity="0.32"
          strokeWidth="0.55"
        />
        <circle cx="20" cy="20" r="1.6" fill="#1b1816" />
      </svg>

      {/* Subtle hover play/pause affordance */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full opacity-0 group-hover/orb:opacity-100 transition-opacity bg-ink/25 text-surface"
      >
        {playing ? (
          <Pause className="w-3.5 h-3.5" strokeWidth={2} />
        ) : (
          <Play className="w-3.5 h-3.5 ml-0.5" strokeWidth={2} />
        )}
      </span>
    </div>
  );
}

export const MiniMusicPlayer = memo(function MiniMusicPlayer({
  palette,
  clockPosition,
  onOpenPlaylist,
}: MiniMusicPlayerProps) {
  void palette;
  const settings = useAmbienceStore((s) => s.settings);
  const customMusicTracks = useAmbienceStore((s) => s.customMusicTracks);
  const toggleMusicPlaying = useAmbienceStore((s) => s.toggleMusicPlaying);

  const [progress, setProgress] = useState<MusicProgressSnapshot>(() =>
    audioEngine.getMusicProgress(),
  );

  useEffect(() => {
    const applySnapshot = (next: MusicProgressSnapshot) => {
      if (isAppHidden()) return;
      setProgress((prev) => {
        if (
          Math.floor(prev.currentSec) === Math.floor(next.currentSec) &&
          prev.durationSec === next.durationSec
        ) {
          return prev;
        }
        return next;
      });
    };

    const unsubProgress = audioEngine.subscribeMusicProgress(applySnapshot);
    const unsubVis = subscribeVisibility((vis) => {
      if (!vis.hidden) {
        setProgress(audioEngine.getMusicProgress());
      }
    });
    return () => {
      unsubProgress();
      unsubVis();
    };
  }, []);

  const playlist = useMemo(
    () => buildMusicPlaylist(customMusicTracks),
    [customMusicTracks],
  );
  const activeTrack =
    playlist.find((t) => t.id === settings.musicTrackId) ?? playlist[0] ?? null;

  if (!activeTrack) return null;

  const isMusicPlaying = settings.musicPlaying && Boolean(activeTrack);
  const durationSec = progress.durationSec ?? activeTrack.durationSec ?? 0;
  const progressRatio =
    durationSec > 0 ? Math.min(1, Math.max(0, progress.currentSec / durationSec)) : 0;

  const side: 'left' | 'right' = clockPosition === 'bottom-left' ? 'right' : 'left';
  const metaText = `${formatTrackTime(progress.currentSec)} / ${
    durationSec > 0 ? formatTrackTime(durationSec) : '--:--'
  }`;

  return (
    <DeskObjectPlate
      side={side}
      ariaLabel="Lo-Fi 音乐播放器"
      orb={<VinylOrb playing={isMusicPlaying} />}
      onOrbClick={toggleMusicPlaying}
      orbLabel={isMusicPlaying ? '暂停音乐' : '播放音乐'}
      title={
        <MarqueeText
          text={activeTrack.title}
          className="font-serif text-[13px] font-medium text-ink"
        />
      }
      meta={metaText}
      onBodyClick={onOpenPlaylist}
      bodyLabel={`${activeTrack.title} · 打开 Lo-Fi 歌单`}
      progress={progressRatio}
    />
  );
});
