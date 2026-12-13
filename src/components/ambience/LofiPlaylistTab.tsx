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
import { useBondStore } from '../../store';
import type { AmbienceAssetMeta, MusicRepeatMode } from '../../types';
import { MarqueeText } from '../MarqueeText';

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
  const bondLevel = useBondStore((s) => s.progress.bondLevel);
  const [progress, setProgress] = useState<MusicProgressSnapshot>(() =>
    audioEngine.getMusicProgress(),
  );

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
        <div
          className="rounded-xl border p-3.5 space-y-2.5"
          style={{ backgroundColor: palette.bg, borderColor: palette.border }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border"
              style={{ borderColor: palette.border, backgroundColor: palette.surface }}
            >
              <Disc3
                className={`w-4 h-4 ${musicActive ? 'cs-spin-slow' : ''}`}
                style={{ color: palette.accent }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <MarqueeText
                text={activeTrack.title}
                className="font-serif text-[13px] font-medium tracking-wide"
              />
              <div className="text-[10px] truncate mt-0.5" style={{ color: palette.muted }}>
                {activeTrack.subtitle}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={1}
              disabled={duration <= 0}
              value={duration > 0 ? Math.min(duration, progress.currentSec) : 0}
              onChange={(e) => audioEngine.seekMusic(Number(e.target.value))}
              className="cs-range w-full"
              aria-label="播放进度"
            />
            <div
              className="flex items-center justify-between font-mono text-[10px] tabular-nums"
              style={{ color: palette.muted }}
            >
              <span>{formatTrackTime(progress.currentSec)}</span>
              <span>{duration > 0 ? formatTrackTime(duration) : '--:--'}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onCycleRepeat}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] hover:bg-black/5 transition-colors"
              style={{ color: repeatMode === 'list' ? palette.muted : palette.accent }}
              title={`切换播放模式（当前：${repeatInfo.label}）`}
            >
              <RepeatIcon className="w-3.5 h-3.5" />
              <span>{repeatInfo.label}</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrev}
                className="p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5 transition-all"
                title="上一首"
                aria-label="上一首"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlayPause}
                className="cs-brass-btn flex h-7 w-7 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: palette.accent }}
                title={musicActive ? '暂停音乐' : '播放音乐'}
                aria-label={musicActive ? '暂停音乐' : '播放音乐'}
              >
                {musicActive ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                className="p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/5 transition-all"
                title="下一首"
                aria-label="下一首"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <label className="block pt-2 border-t" style={{ borderColor: palette.border }}>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="inline-flex items-center gap-1" style={{ color: palette.muted }}>
                <Volume2 className="w-3 h-3" />
                音乐音量
                {musicActive && musicVolume === 0 && (
                  <span style={{ color: palette.accent }}>（已静音）</span>
                )}
              </span>
              <span className="font-mono tabular-nums">{Math.round(musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVolume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="cs-range w-full"
            />
          </label>
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: palette.muted }}>
          歌单队列（{playlist.length} 首）
        </span>
        <button
          type="button"
          onClick={onUpload}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] hover:bg-black/5 transition-colors"
          style={{ borderColor: palette.border }}
        >
          <Upload className="w-3 h-3" />
          导入本地音乐
        </button>
      </div>

      <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
        {playlist.map((track) => {
          const locked = Boolean(track.unlockLevel && bondLevel < track.unlockLevel);
          const active = track.id === activeTrack?.id;
          const customMeta =
            track.kind === 'custom'
              ? customAssets.find((a) => a.id === track.assetId)
              : undefined;
          return (
            <div
              key={track.id}
              className="flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors"
              style={{
                borderColor: active ? palette.accent : palette.border,
                backgroundColor: active ? palette.bg : 'transparent',
                opacity: locked ? 0.58 : 1,
              }}
            >
              <button
                type="button"
                disabled={locked}
                onClick={() => {
                  if (!locked) onSelect(track.id);
                }}
                className="flex-1 min-w-0 flex items-center gap-2 text-left disabled:cursor-not-allowed"
                title={locked ? `羁绊 Lv.${track.unlockLevel} 解锁` : track.title}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: active ? palette.accent : `${palette.muted}55`,
                  }}
                />
                <span className="truncate flex-1">{track.title}</span>
                <span
                  className="inline-flex items-center gap-0.5 text-[10px] shrink-0 px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: `${palette.border}66`,
                    color: palette.muted,
                  }}
                >
                  {locked ? (
                    <>
                      <Lock className="w-2.5 h-2.5" />
                      Lv.{track.unlockLevel}
                    </>
                  ) : track.kind === 'builtin' ? (
                    '内置'
                  ) : (
                    '本地'
                  )}
                </span>
              </button>
              {customMeta && (
                <button
                  type="button"
                  onClick={() => onDelete(customMeta)}
                  className="p-0.5 opacity-55 hover:opacity-100 shrink-0"
                  title="移除本地曲目"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
