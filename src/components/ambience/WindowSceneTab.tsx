import { Lock, Trash2, Upload } from 'lucide-react';
import { SCENE_UNLOCK_LEVELS } from '../../config/companionStory';
import type { ThemePalette } from '../../config/themes';
import type { AmbienceAssetMeta, AmbienceSettings, BuiltinBackgroundId } from '../../types';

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

interface WindowSceneTabProps {
  settings: AmbienceSettings;
  bondLevel: number;
  imageAssets: AmbienceAssetMeta[];
  palette: ThemePalette;
  onUpdateSettings: (partial: Partial<AmbienceSettings>) => void;
  onUploadImage: () => void;
  onDeleteAsset: (asset: AmbienceAssetMeta) => void;
}

export function WindowSceneTab({
  settings,
  bondLevel,
  imageAssets,
  palette,
  onUpdateSettings,
  onUploadImage,
  onDeleteAsset,
}: WindowSceneTabProps) {
  const activeBuiltin = settings.builtinImageId;
  const hasVisualBg = Boolean(settings.customImageAssetId) || activeBuiltin !== 'none';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs" style={{ color: palette.muted }}>
          手绘水粉窗外风景
        </span>
        <button
          type="button"
          onClick={onUploadImage}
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
                onUpdateSettings({ builtinImageId: bg.id, customImageAssetId: null });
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
                  onClick={() => onUpdateSettings({ customImageAssetId: img.id })}
                  className="flex-1 text-left truncate"
                >
                  自定义：{img.name}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteAsset(img)}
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
                onUpdateSettings({ backgroundOpacity: Number(e.target.value) })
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
              onChange={(e) => onUpdateSettings({ backgroundBlur: Number(e.target.value) })}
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
                onUpdateSettings({ interactiveBackground: e.target.checked })
              }
              className="rounded cursor-pointer"
              style={{ accentColor: palette.accent }}
            />
          </label>
        </div>
      )}
    </div>
  );
}
