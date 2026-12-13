import { CloudRain, Flame, Pause, Play, Trash2, Trees, Upload, Volume2, Wind } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import type { AmbienceAssetMeta, AmbiencePresetId, AmbienceSettings } from '../../types';

const PRESETS: Array<{ id: AmbiencePresetId; label: string; icon: typeof CloudRain | null }> = [
  { id: 'none', label: '安静', icon: null },
  { id: 'rain', label: '细雨', icon: CloudRain },
  { id: 'forest', label: '林风', icon: Trees },
  { id: 'fireplace', label: '壁炉', icon: Flame },
  { id: 'night-wind', label: '夜风', icon: Wind },
];

interface AmbientSoundTabProps {
  settings: AmbienceSettings;
  ambientAssets: AmbienceAssetMeta[];
  palette: ThemePalette;
  onToggleAmbientPlaying: () => void;
  onUpdateSettings: (partial: Partial<AmbienceSettings>) => void;
  onSelectPreset: (id: AmbiencePresetId) => void;
  onUploadAmbient: () => void;
  onDeleteAsset: (asset: AmbienceAssetMeta) => void;
}

export function AmbientSoundTab({
  settings,
  ambientAssets,
  palette,
  onToggleAmbientPlaying,
  onUpdateSettings,
  onSelectPreset,
  onUploadAmbient,
  onDeleteAsset,
}: AmbientSoundTabProps) {
  return (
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
            onClick={onToggleAmbientPlaying}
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
            onChange={(e) => onUpdateSettings({ ambientVolume: Number(e.target.value) })}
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
                  onUpdateSettings({ customAmbientAssetId: null });
                  onSelectPreset(p.id);
                  if (p.id !== 'none') {
                    onUpdateSettings({ ambientPlaying: true });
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
            onClick={onUploadAmbient}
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
                      onUpdateSettings({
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
                    onClick={() => onDeleteAsset(asset)}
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
  );
}
