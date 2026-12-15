import { useEffect, useState } from 'react';
import {
  Disc3,
  ListOrdered,
  Lock,
  Pause,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { buildMusicPlaylist } from '../../config/lofiTracks';
import type { ThemePalette } from '../../config/themes';
import { audioEngine, type MusicProgressSnapshot } from '../../engines/audioEngine';
import { isMusicTrackUnlocked, useBondStore } from '../../store';
import type { AmbienceAssetMeta, MusicRepeatMode } from '../../types';
import { MarqueeText } from '../MarqueeText';
import { AnalogSlider, Button, cn, IconButton } from '../ui';

function formatTrackTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const REPEAT_LABELS: Record<MusicRepeatMode, { label: string; icon: typeof ListOrdered }> = {
  list: { label: '列表循环', icon: ListOrdered },
  single: { label: '单曲循环', icon: Repeat1 },
  shuffle: { label: '随机播放', icon: Shuffle },
};

export interface LofiPlaylistTabProps {
  playlist: ReturnType<typeof buildMusicPlaylist>;
  customAssets: AmbienceAssetMeta[];
  activeTrackId: string | null;
  musicPlaying: boolean;
  musicVolume: number;
  repeatMode: MusicRepeatMode;
  palette: ThemePalette;
  onVolumeChange: (v: number) => void;
  onUpload: () => void;
  onSelect: (id: string) => void;
  onTogglePlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onCycleRepeat: () => void;
  onDelete: (asset: AmbienceAssetMeta) => void;
}

export function LofiPlaylistTab({
  playlist,
  customAssets,
  activeTrackId,
  musicPlaying,
  musicVolume,
  repeatMode,
  palette,
  onVolumeChange,
  onUpload,
  onSelect,
  onTogglePlayPause,
  onPrev,
  onNext,
  onCycleRepeat,
  onDelete,
}: LofiPlaylistTabProps) {
  void palette;
  const bondProgress = useBondStore((s) => s.progress);
  const [progress, setProgress] = useState<MusicProgressSnapshot>(() =>
    audioEngine.getMusicProgress(),
  );
  const customMusicMb = (
    customAssets.reduce((sum, a) => sum + (a.sizeBytes ?? 0), 0) /
    (1024 * 1024)
  ).toFixed(1);

  useEffect(() => {
    return audioEngine.subscribeMusicProgress(setProgress);
  }, []);

  const activeTrack =
    playlist.find((t) => t.id === activeTrackId) ?? playlist[0] ?? null;
  const musicActive = musicPlaying && Boolean(activeTrack);
  const repeatInfo = REPEAT_LABELS[repeatMode];
  const RepeatIcon = repeatInfo.icon;
  const duration = progress.durationSec ?? activeTrack?.durationSec ?? 0;

  return (
    <div className="space-y-3">
      {/* Independent Music Deck + Volume */}
      {activeTrack && (
        <div className="rounded-ctl border border-edge bg-bg/75 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-edge bg-surface/80">
              <Disc3
                className={cn('w-4 h-4 text-accent-ink', musicActive && 'cs-spin-slow')}
                strokeWidth={1.75}
              />
            </div>
            <div className="min-w-0 flex-1">
              <MarqueeText
                text={activeTrack.title}
                className="font-serif text-[13px] font-medium tracking-wide text-ink"
              />
              <div className="text-[10px] truncate mt-0.5 text-muted">{activeTrack.subtitle}</div>
            </div>
          </div>

          <div className="space-y-1">
            <AnalogSlider
              hideLabel
              label="播放进度"
              min={0}
              max={duration > 0 ? duration : 100}
              step={1}
              ticks={0}
              disabled={duration <= 0}
              value={duration > 0 ? Math.min(duration, progress.currentSec) : 0}
              onChange={(v) => audioEngine.seekMusic(v)}
            />
            <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-muted">
              <span>{formatTrackTime(progress.currentSec)}</span>
              <span>{duration > 0 ? formatTrackTime(duration) : '--:--'}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <Button
              variant={repeatMode === 'list' ? 'ghost' : 'tonal'}
              size="xs"
              leading={RepeatIcon}
              onClick={onCycleRepeat}
              title={`切换播放模式（当前：${repeatInfo.label}）`}
            >
              {repeatInfo.label}
            </Button>

            <div className="flex items-center gap-1">
              <IconButton icon={SkipBack} label="上一首" size="sm" onClick={onPrev} />
              <Button
                variant="primary"
                size="sm"
                onClick={onTogglePlayPause}
                title={musicActive ? '暂停音乐' : '播放音乐'}
                aria-label={musicActive ? '暂停音乐' : '播放音乐'}
                className="w-8 h-8 px-0 rounded-full"
              >
                {musicActive ? (
                  <Pause className="w-3.5 h-3.5" aria-hidden />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" aria-hidden />
                )}
              </Button>
              <IconButton icon={SkipForward} label="下一首" size="sm" onClick={onNext} />
            </div>
          </div>

          <div className="pt-2 border-t border-edge">
            <AnalogSlider
              label="音乐音量"
              icon={Volume2}
              min={0}
              max={1}
              step={0.05}
              value={musicVolume}
              format={(v) => `${Math.round(v * 100)}%`}
              statusHint={
                musicActive && musicVolume === 0 ? (
                  <span className="text-accent-ink">（已静音）</span>
                ) : undefined
              }
              onChange={onVolumeChange}
            />
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted">
          歌单队列（{playlist.length} 首
          {customAssets.length > 0 ? ` · 本地 ${customMusicMb} MB` : ''}）
        </span>
        <Button variant="outline" size="xs" leading={Upload} onClick={onUpload}>
          导入本地音乐
        </Button>
      </div>

      <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
        {playlist.map((track) => {
          const locked = !isMusicTrackUnlocked(track, bondProgress);
          const lockBadge = track.unlockLabel ?? (track.unlockLevel ? `Lv.${track.unlockLevel}` : '待解锁');
          const active = track.id === activeTrack?.id;
          const customMeta =
            track.kind === 'custom'
              ? customAssets.find((a) => a.id === track.assetId)
              : undefined;
          return (
            <div
              key={track.id}
              className={cn(
                'flex items-center justify-between gap-1.5 rounded-ctl border px-2.5 py-1.5 text-[11px] transition-colors',
                active
                  ? 'border-accent bg-selected text-ink'
                  : 'border-edge bg-transparent text-ink/85 hover:bg-hover',
                locked && 'opacity-55',
              )}
            >
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  if (!locked) onSelect(track.id);
                }}
                className="flex-1 min-w-0 flex items-center gap-2 text-left disabled:cursor-not-allowed"
                title={locked ? `累计专注 ${lockBadge} 解锁` : track.title}
              >
                <span
                  className={cn(
                    'w-1.5 h-1.5 rounded-full shrink-0',
                    active ? 'bg-accent' : 'bg-muted/40',
                  )}
                />
                <span className="truncate flex-1">{track.title}</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] shrink-0 px-1.5 py-0.5 rounded bg-groove text-muted">
                  {locked ? (
                    <>
                      <Lock className="w-2.5 h-2.5" strokeWidth={1.75} />
                      {lockBadge}
                    </>
                  ) : track.kind === 'builtin' ? (
                    '内置'
                  ) : (
                    '本地'
                  )}
                </span>
              </button>
              {customMeta && (
                <Button
                  variant="danger"
                  size="xs"
                  leading={Trash2}
                  onClick={() => onDelete(customMeta)}
                  aria-label="移除本地曲目"
                  title="移除本地曲目"
                  className="px-1.5 shrink-0"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
