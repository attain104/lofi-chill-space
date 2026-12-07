import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  CloudRain,
  Flame,
  Image as ImageIcon,
  Music,
  Pause,
  Play,
  Trash2,
  Trees,
  Upload,
  Wind,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import { deleteAmbienceAsset, listAmbienceAssetMetas, saveAmbienceAsset } from '../db';
import { useAmbienceStore } from '../store';
import type { AmbienceAssetMeta, AmbiencePresetId, BuiltinBackgroundId } from '../types';

interface AmbiencePopoverProps {
  palette: ThemePalette;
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
  { id: 'window-rain', label: '窗畔细雨', thumb: '/backgrounds/window-rain.svg' },
  { id: 'misty-hills', label: '薄雾远山', thumb: '/backgrounds/misty-hills.svg' },
  { id: 'bamboo-courtyard', label: '静竹庭院', thumb: '/backgrounds/bamboo-courtyard.svg' },
  { id: 'starlit-horizon', label: '暮夜星野', thumb: '/backgrounds/starlit-horizon.svg' },
];

export function AmbiencePopover({ palette, onClose }: AmbiencePopoverProps) {
  const settings = useAmbienceStore((s) => s.settings);
  const updateSettings = useAmbienceStore((s) => s.updateSettings);
  const setPreset = useAmbienceStore((s) => s.setPreset);
  const togglePlaying = useAmbienceStore((s) => s.togglePlaying);

  const [assets, setAssets] = useState<AmbienceAssetMeta[]>([]);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const ambientAudioInputRef = useRef<HTMLInputElement | null>(null);
  const musicAudioInputRef = useRef<HTMLInputElement | null>(null);

  const refreshAssets = async () => {
    const metas = await listAmbienceAssetMetas();
    setAssets(metas);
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
    const file = e.target.files?.[0];
    if (!file) return;
    const id = crypto.randomUUID();
    await saveAmbienceAsset({
      id,
      kind: 'audio',
      track,
      name: file.name,
      mimeType: file.type || 'audio/mpeg',
      sizeBytes: file.size,
      blob: file,
      createdAt: Date.now(),
    });
    if (track === 'ambient') {
      updateSettings({ customAmbientAssetId: id });
    } else {
      updateSettings({ customMusicAssetId: id });
    }
    await refreshAssets();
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
    if (settings.customMusicAssetId === asset.id) {
      updateSettings({ customMusicAssetId: null });
    }
    await refreshAssets();
  };

  const imageAssets = assets.filter((a) => a.kind === 'image');
  const ambientAssets = assets.filter((a) => a.kind === 'audio' && a.track === 'ambient');
  const musicAssets = assets.filter((a) => a.kind === 'audio' && a.track === 'music');
  const activeBuiltin = settings.builtinImageId;
  const hasVisualBg = Boolean(settings.customImageAssetId) || activeBuiltin !== 'none';

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="Lo-Fi 混音与窗外风景"
        className="cs-panel-enter fixed top-16 right-6 z-40 w-80 max-w-[calc(100vw-2rem)] max-h-[82vh] overflow-y-auto rounded-2xl border p-5 shadow-xl backdrop-blur-xl"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4" style={{ color: palette.accent }} />
            <h2 className="text-sm font-medium tracking-wide">Lo-Fi 声景与窗外</h2>
          </div>

          <button
            type="button"
            onClick={togglePlaying}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: palette.accent }}
          >
            {settings.isPlaying ? (
              <>
                <Pause className="w-3 h-3" />
                淡出暂停
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                淡入播放
              </>
            )}
          </button>
        </div>

        {/* 预设自然声景 */}
        <div className="mb-4">
          <div className="text-xs mb-2" style={{ color: palette.muted }}>
            窗外自然白噪音
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESETS.map((p) => {
              const Icon = p.icon;
              const active = settings.presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  className="flex flex-col items-center justify-center gap-1 rounded-xl border py-2 px-1 text-[11px] transition-colors"
                  style={{
                    borderColor: active ? palette.accent : palette.border,
                    backgroundColor: active ? palette.bg : 'transparent',
                  }}
                >
                  {Icon ? <Icon className="w-3.5 h-3.5" /> : <span className="text-xs leading-none">○</span>}
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 双音轨混音推子 */}
        <div className="space-y-3 mb-4 pt-3 border-t" style={{ borderColor: palette.border }}>
          <label className="block">
            <div className="flex items-center justify-between text-xs mb-1">
              <span style={{ color: palette.muted }}>环境音轨音量</span>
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
              className="w-full h-1.5 rounded-lg cursor-pointer"
              style={{ accentColor: palette.accent }}
            />
          </label>

          <label className="block">
            <div className="flex items-center justify-between text-xs mb-1">
              <span style={{ color: palette.muted }}>Lo-Fi 音乐轨音量</span>
              <span className="font-mono tabular-nums">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
              className="w-full h-1.5 rounded-lg cursor-pointer"
              style={{ accentColor: palette.accent }}
            />
          </label>
        </div>

        {/* 本地音频导入 */}
        <div className="space-y-3 mb-4 pt-3 border-t" style={{ borderColor: palette.border }}>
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
            className="hidden"
            onChange={(e) => {
              void handleUploadAudio(e, 'music');
            }}
          />

          <AudioAssetSection
            title="自定义环境音"
            emptyHint="未选中时使用上方合成自然音"
            assets={ambientAssets}
            selectedId={settings.customAmbientAssetId}
            palette={palette}
            onUpload={() => ambientAudioInputRef.current?.click()}
            onSelect={(id) => updateSettings({ customAmbientAssetId: id })}
            onDelete={(a) => {
              void handleDeleteAsset(a);
            }}
          />

          <AudioAssetSection
            title="本地 Lo-Fi 音乐曲目"
            emptyHint="导入本地 Lo-Fi 曲目循环伴奏"
            assets={musicAssets}
            selectedId={settings.customMusicAssetId}
            palette={palette}
            onUpload={() => musicAudioInputRef.current?.click()}
            onSelect={(id) => updateSettings({ customMusicAssetId: id })}
            onDelete={(a) => {
              void handleDeleteAsset(a);
            }}
          />
        </div>

        {/* 窗外风景切换 */}
        <div className="pt-3 border-t space-y-3" style={{ borderColor: palette.border }}>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleUploadImage(e);
            }}
          />

          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: palette.muted }}>
              <ImageIcon className="w-3.5 h-3.5" />
              窗外动态风景
            </span>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] transition-colors"
              style={{ borderColor: palette.border }}
            >
              <Upload className="w-3 h-3" />
              自定义壁纸
            </button>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {BUILTIN_BACKGROUNDS.map((bg) => {
              const selected = !settings.customImageAssetId && activeBuiltin === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() =>
                    updateSettings({ builtinImageId: bg.id, customImageAssetId: null })
                  }
                  className="group flex flex-col items-center gap-1 text-[10px]"
                  title={bg.label}
                >
                  <div
                    className="w-full h-9 rounded-lg border overflow-hidden flex items-center justify-center transition-all"
                    style={{
                      borderColor: selected ? palette.accent : palette.border,
                      backgroundColor: palette.bg,
                      boxShadow: selected ? `0 0 0 1px ${palette.accent}` : undefined,
                    }}
                  >
                    {bg.thumb ? (
                      <img src={bg.thumb} alt={bg.label} className="w-full h-full object-cover" />
                    ) : (
                      <span className="opacity-45">纯</span>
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
                      onClick={() => {
                        void handleDeleteAsset(img);
                      }}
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
            <div className="space-y-2 pt-1">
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
                  onChange={(e) => updateSettings({ backgroundOpacity: Number(e.target.value) })}
                  className="w-full h-1.5 rounded-lg cursor-pointer"
                  style={{ accentColor: palette.accent }}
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
                  className="w-full h-1.5 rounded-lg cursor-pointer"
                  style={{ accentColor: palette.accent }}
                />
              </label>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-[11px]" style={{ color: palette.muted }}>
                  视差跟随与点击粒子涟漪
                </span>
                <input
                  type="checkbox"
                  checked={settings.interactiveBackground}
                  onChange={(e) => updateSettings({ interactiveBackground: e.target.checked })}
                  className="rounded cursor-pointer"
                  style={{ accentColor: palette.accent }}
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

interface AudioAssetSectionProps {
  title: string;
  emptyHint: string;
  assets: AmbienceAssetMeta[];
  selectedId: string | null;
  palette: ThemePalette;
  onUpload: () => void;
  onSelect: (id: string | null) => void;
  onDelete: (asset: AmbienceAssetMeta) => void;
}

function AudioAssetSection({
  title,
  emptyHint,
  assets,
  selectedId,
  palette,
  onUpload,
  onSelect,
  onDelete,
}: AudioAssetSectionProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: palette.muted }}>
          {title}
        </span>
        <button
          type="button"
          onClick={onUpload}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]"
          style={{ borderColor: palette.border }}
        >
          <Upload className="w-3 h-3" />
          导入音频
        </button>
      </div>

      {assets.length === 0 ? (
        <p className="text-[11px]" style={{ color: palette.muted }}>
          {emptyHint}
        </p>
      ) : (
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="w-full text-left rounded-lg border px-2.5 py-1 text-[11px]"
            style={{ borderColor: selectedId === null ? palette.accent : palette.border }}
          >
            不使用自定义音频
          </button>
          {assets.map((asset) => {
            const active = selectedId === asset.id;
            return (
              <div
                key={asset.id}
                className="flex items-center justify-between gap-1 rounded-lg border px-2.5 py-1 text-[11px]"
                style={{
                  borderColor: active ? palette.accent : palette.border,
                  backgroundColor: active ? palette.bg : 'transparent',
                }}
              >
                <button
                  type="button"
                  onClick={() => onSelect(asset.id)}
                  className="flex-1 text-left truncate"
                >
                  {asset.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(asset)}
                  className="p-0.5 opacity-60 hover:opacity-100"
                  title="移除音频"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
