import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  CloudRain,
  Disc3,
  Flame,
  Image as ImageIcon,
  ListOrdered,
  Lock,
  Music,
  Pause,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Trees,
  Upload,
  Volume2,
  Wind,
} from 'lucide-react';
import { SCENE_UNLOCK_LEVELS } from '../config/companionStory';
import { buildMusicPlaylist } from '../config/lofiTracks';
import type { ThemePalette } from '../config/themes';
import { deleteAmbienceAsset, listAmbienceAssetMetas, saveAmbienceAsset } from '../db';
import { audioEngine, type MusicProgressSnapshot } from '../engines/audioEngine';
import { useAmbienceStore, useBondStore } from '../store';
import type {
  AmbienceAssetMeta,
  AmbiencePresetId,
  BuiltinBackgroundId,
  MusicRepeatMode,
} from '../types';
import type { AmbienceTab } from '../types/ui';
import { MarqueeText } from './MarqueeText';

export type { AmbienceTab };

interface AmbiencePopoverProps {
  palette: ThemePalette;
  initialTab?: AmbienceTab;
  onClose: () => void;
}

const PRESETS: Array<{ id: AmbiencePresetId; label: string; icon: typeof CloudRain | null }> = [
  { id: 'none', label: '安静', icon: null },
  { id: 'rain', label: '细雨', icon: CloudRain },
  { id: 'forest', label: '林风', icon: Trees },
  { id: 'fireplace', label: '壁炉', icon: Flame },
  { id: 'night-wind', label: '夜风', icon: Wind },
];

const BUILTIN_BACKGROUNDS: Array<{
  id: BuiltinBackgroundId;
  label: string;
  thumb?: string;
}> = [
  { id: 'none', label: '纯色静室' },
  { id: 'window-rain', label: '窗畔细雨', thumb: '/art/scenes/window-rain.webp' },
  { id: 'misty-hills', label: '薄雾远山', thumb: '/art/scenes/misty-hills.webp' },
  { id: 'bamboo-courtyard', label: '静竹庭院', thumb: '/art/scenes/bamboo-courtyard.webp' },
  { id: 'starlit-horizon', label: '暮夜星野', thumb: '/art/scenes/starlit-horizon.webp' },
  { id: 'sakura-dusk', label: '樱吹暮色', thumb: '/art/scenes/sakura-dusk.webp' },
  { id: 'hearth-cabin', label: '冬夜暖炉', thumb: '/art/scenes/hearth-cabin.webp' },
];

export function AmbiencePopover({
  palette,
  initialTab = 'ambient',
  onClose,
}: AmbiencePopoverProps) {
  const settings = useAmbienceStore((s) => s.settings);
  const customMusicTracks = useAmbienceStore((s) => s.customMusicTracks);
  const bondLevel = useBondStore((s) => s.progress.bondLevel);
  const updateSettings = useAmbienceStore((s) => s.updateSettings);
  const setPreset = useAmbienceStore((s) => s.setPreset);
  const toggleAmbientPlaying = useAmbienceStore((s) => s.toggleAmbientPlaying);
  const toggleMusicPlaying = useAmbienceStore((s) => s.toggleMusicPlaying);
  const refreshMusicTracks = useAmbienceStore((s) => s.refreshMusicTracks);
  const selectMusicTrack = useAmbienceStore((s) => s.selectMusicTrack);
  const nextMusicTrack = useAmbienceStore((s) => s.nextMusicTrack);
  const prevMusicTrack = useAmbienceStore((s) => s.prevMusicTrack);
  const cycleMusicRepeatMode = useAmbienceStore((s) => s.cycleMusicRepeatMode);

  const [tab, setTab] = useState<AmbienceTab>(initialTab);
  const [assets, setAssets] = useState<AmbienceAssetMeta[]>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const ambientAudioInputRef = useRef<HTMLInputElement | null>(null);
  const musicAudioInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const refreshAssets = async () => {
    const metas = await listAmbienceAssetMetas();
    setAssets(metas);
    await refreshMusicTracks();
  };

  useEffect(() => {
    void refreshAssets();
  }, []);

  const handleUploadImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const id = crypto.randomUUID();
    await saveAmbienceAsset({
      id,
      kind: 'image',
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      sizeBytes: file.size,
      blob: file,
      createdAt: Date.now(),
    });
    updateSettings({ customImageAssetId: id });
    await refreshAssets();
    e.target.value = '';
  };

  const handleUploadAudio = async (
    e: ChangeEvent<HTMLInputElement>,
    track: 'ambient' | 'music',
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    let firstId: string | null = null;
    const baseTs = Date.now();
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file) continue;
      const id = crypto.randomUUID();
      if (!firstId) firstId = id;
      await saveAmbienceAsset({
        id,
        kind: 'audio',
        track,
        name: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        blob: file,
        createdAt: baseTs + i,
      });
    }

    await refreshAssets();
    if (firstId) {
      if (track === 'ambient') {
        updateSettings({ customAmbientAssetId: firstId, ambientPlaying: true });
      } else {
        selectMusicTrack(firstId, true);
      }
    }
    e.target.value = '';
  };

  const handleDeleteAsset = async (asset: AmbienceAssetMeta) => {
    await deleteAmbienceAsset(asset.id);
    if (settings.customImageAssetId === asset.id) {
      updateSettings({ customImageAssetId: null });
    }
    if (settings.customAmbientAssetId === asset.id) {
      updateSettings({ customAmbientAssetId: null });
    }
    await refreshAssets();
  };

  const imageAssets = assets.filter((a) => a.kind === 'image');
  const ambientAssets = assets.filter((a) => a.kind === 'audio' && a.track === 'ambient');
  const playlist = useMemo(
    () => buildMusicPlaylist(customMusicTracks),
    [customMusicTracks],
  );
  const activeBuiltin = settings.builtinImageId;
  const hasVisualBg = Boolean(settings.customImageAssetId) || activeBuiltin !== 'none';

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="声景、音乐与窗外风景"
        className="cs-panel-enter cs-washi-card fixed top-16 right-4 sm:right-6 z-40 w-[21.5rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-11rem)] flex flex-col rounded-2xl border backdrop-blur-xl overflow-hidden"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        {/* Clean 3-tab Switcher (Ambient / Music / Window Scene) */}
        <div className="px-4 pt-4 pb-3 border-b" style={{ borderColor: palette.border }}>
          <div
            className="grid grid-cols-3 rounded-xl border p-0.5 text-xs"
            style={{ borderColor: palette.border, backgroundColor: palette.bg }}
            role="tablist"
          >
            {(
              [
                {
                  id: 'ambient',
                  label: '自然声景',
                  icon: CloudRain,
                  live: settings.ambientPlaying,
                },
                {
                  id: 'music',
                  label: 'Lo-Fi 音乐',
                  icon: Music,
                  live: settings.musicPlaying,
                },
                {
                  id: 'scene',
                  label: '窗外风景',
                  icon: ImageIcon,
                  live: false,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className="relative inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-serif text-[11.5px] tracking-wide transition-colors"
                  style={{
                    backgroundColor: active ? palette.surface : 'transparent',
                    color: active ? palette.ink : palette.muted,
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  <Icon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: active || item.live ? palette.accent : undefined }}
                  />
                  <span>{item.label}</span>
                  {item.live && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: palette.accent }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={ambientAudioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            void handleUploadAudio(e, 'ambient');
          }}
        />
        <input
          ref={musicAudioInputRef}
          type="file"
          accept="audio/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleUploadAudio(e, 'music');
          }}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleUploadImage(e);
          }}
        />

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'ambient' && (
            <>
              {/* Independent Ambient Track Switch & Volume */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{ borderColor: palette.border, backgroundColor: palette.bg }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-serif text-[13px] font-medium">环境白噪音轨</div>
                    <div className="text-[10.5px] mt-0.5" style={{ color: palette.muted }}>
                      与音乐轨完全独立，可单独开关混音
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleAmbientPlaying}
                    className="cs-brass-btn inline-flex items-center gap-1 rounded-full px-3 py-1 font-serif text-xs font-medium text-white shrink-0"
                    style={{
                      backgroundColor: settings.ambientPlaying ? palette.accent : `${palette.muted}cc`,
                    }}
                  >
                    {settings.ambientPlaying ? (
                      <>
                        <Pause className="w-3 h-3" />
                        暂停声景
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" />
                        开启声景
                      </>
                    )}
                  </button>
                </div>

                <label className="block">
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="inline-flex items-center gap-1" style={{ color: palette.muted }}>
                      <Volume2 className="w-3 h-3" />
                      环境音音量
                      {settings.ambientPlaying && settings.ambientVolume === 0 && (
                        <span style={{ color: palette.accent }}>（已静音）</span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums">
                      {Math.round(settings.ambientVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.ambientVolume}
                    onChange={(e) => updateSettings({ ambientVolume: Number(e.target.value) })}
                    className="cs-range w-full"
                  />
                </label>
              </div>

              {/* Builtin Natural Presets */}
              <div>
                <div className="text-xs mb-2" style={{ color: palette.muted }}>
                  实时合成自然声
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {PRESETS.map((p) => {
                    const Icon = p.icon;
                    const active = !settings.customAmbientAssetId && settings.presetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          updateSettings({ customAmbientAssetId: null });
                          setPreset(p.id);
                          if (p.id !== 'none') {
                            updateSettings({ ambientPlaying: true });
                          }
                        }}
                        className="flex flex-col items-center justify-center gap-1 rounded-xl border py-2 px-1 text-[11px] transition-colors"
                        style={{
                          borderColor: active ? palette.accent : palette.border,
                          backgroundColor: active ? palette.bg : 'transparent',
                        }}
                      >
                        {Icon ? (
                          <Icon className="w-3.5 h-3.5" />
                        ) : (
                          <span className="text-xs leading-none">○</span>
                        )}
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Ambient Uploads */}
              <div className="pt-3 border-t space-y-2" style={{ borderColor: palette.border }}>
                <div className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: palette.muted }}>
                    自定义环境音频
                  </span>
                  <button
                    type="button"
                    onClick={() => ambientAudioInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] hover:bg-black/5 transition-colors"
                    style={{ borderColor: palette.border }}
                  >
                    <Upload className="w-3 h-3" />
                    导入环境音
                  </button>
                </div>

                {ambientAssets.length === 0 ? (
                  <p className="text-[11px]" style={{ color: palette.muted }}>
                    可导入雨声、咖啡馆或海浪等循环白噪音，替代上方合成音。
                  </p>
                ) : (
                  <div className="space-y-1">
                    {ambientAssets.map((asset) => {
                      const active = settings.customAmbientAssetId === asset.id;
                      return (
                        <div
                          key={asset.id}
                          className="flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-[11px]"
                          style={{
                            borderColor: active ? palette.accent : palette.border,
                            backgroundColor: active ? palette.bg : 'transparent',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings({
                                customAmbientAssetId: active ? null : asset.id,
                                ambientPlaying: true,
                              })
                            }
                            className="flex-1 text-left truncate"
                          >
                            {asset.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteAsset(asset)}
                            className="p-0.5 opacity-60 hover:opacity-100"
                            title="移除环境音"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'music' && (
            <LofiPlaylistSection
              playlist={playlist}
              customAssets={customMusicTracks}
              activeTrackId={settings.musicTrackId}
              musicPlaying={settings.musicPlaying}
              musicVolume={settings.musicVolume}
              repeatMode={settings.musicRepeatMode}
              palette={palette}
              onVolumeChange={(v) => updateSettings({ musicVolume: v })}
              onUpload={() => musicAudioInputRef.current?.click()}
              onSelect={(id) => selectMusicTrack(id, true)}
              onTogglePlayPause={toggleMusicPlaying}
              onPrev={prevMusicTrack}
              onNext={() => nextMusicTrack(false)}
              onCycleRepeat={cycleMusicRepeatMode}
              onDelete={(a) => {
                void handleDeleteAsset(a);
              }}
            />
          )}

          {tab === 'scene' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs" style={{ color: palette.muted }}>
                  手绘水粉窗外风景
                </span>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] hover:bg-black/5 transition-colors"
                  style={{ borderColor: palette.border }}
                >
                  <Upload className="w-3 h-3" />
                  自定义壁纸
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {BUILTIN_BACKGROUNDS.map((bg) => {
                  const reqLevel = SCENE_UNLOCK_LEVELS[bg.id] ?? 1;
                  const locked = bondLevel < reqLevel;
                  const selected = !settings.customImageAssetId && activeBuiltin === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        if (locked) return;
                        updateSettings({ builtinImageId: bg.id, customImageAssetId: null });
                      }}
                      className="group flex flex-col items-center gap-1 text-[10px] disabled:cursor-not-allowed"
                      title={locked ? `${bg.label} · 羁绊 Lv.${reqLevel} 解锁` : bg.label}
                    >
                      <div
                        className="relative w-full h-10 rounded-lg border overflow-hidden flex items-center justify-center transition-all"
                        style={{
                          borderColor: selected ? palette.accent : palette.border,
                          backgroundColor: palette.bg,
                          boxShadow: selected ? `0 0 0 1px ${palette.accent}` : undefined,
                          opacity: locked ? 0.55 : 1,
                        }}
                      >
                        {bg.thumb ? (
                          <img src={bg.thumb} alt={bg.label} className="w-full h-full object-cover" />
                        ) : (
                          <span className="opacity-45">纯</span>
                        )}
                        {locked && (
                          <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[9px] font-mono text-white gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            Lv.{reqLevel}
                          </span>
                        )}
                      </div>
                      <span
                        className="truncate max-w-full"
                        style={{ color: selected ? palette.accent : palette.muted }}
                      >
                        {bg.label.slice(0, 4)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {imageAssets.length > 0 && (
                <div className="space-y-1">
                  {imageAssets.map((img) => {
                    const selected = settings.customImageAssetId === img.id;
                    return (
                      <div
                        key={img.id}
                        className="flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1.5 text-[11px]"
                        style={{
                          borderColor: selected ? palette.accent : palette.border,
                          backgroundColor: selected ? palette.bg : 'transparent',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => updateSettings({ customImageAssetId: img.id })}
                          className="flex-1 text-left truncate"
                        >
                          自定义：{img.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAsset(img)}
                          className="p-0.5 opacity-60 hover:opacity-100"
                          title="移除壁纸"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {hasVisualBg && (
                <div
                  className="space-y-2.5 pt-3 border-t"
                  style={{ borderColor: palette.border }}
                >
                  <label className="block">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span style={{ color: palette.muted }}>窗景亮度浓度</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(settings.backgroundOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={settings.backgroundOpacity}
                      onChange={(e) =>
                        updateSettings({ backgroundOpacity: Number(e.target.value) })
                      }
                      className="cs-range w-full"
                    />
                  </label>

                  <label className="block">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span style={{ color: palette.muted }}>景深柔焦模糊</span>
                      <span className="font-mono tabular-nums">{settings.backgroundBlur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={2}
                      value={settings.backgroundBlur}
                      onChange={(e) => updateSettings({ backgroundBlur: Number(e.target.value) })}
                      className="cs-range w-full"
                    />
                  </label>

                  <label className="flex items-center justify-between pt-1 cursor-pointer">
                    <span className="text-[11px]" style={{ color: palette.muted }}>
                      视差跟随与点击粒子涟漪
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.interactiveBackground}
                      onChange={(e) =>
                        updateSettings({ interactiveBackground: e.target.checked })
                      }
                      className="rounded cursor-pointer"
                      style={{ accentColor: palette.accent }}
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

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

interface LofiPlaylistSectionProps {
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

function LofiPlaylistSection({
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
}: LofiPlaylistSectionProps) {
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
