import { Lock, Trash2, Upload } from 'lucide-react';
import { SCENE_UNLOCK_LEVELS } from '../../config/companionStory';
import type { ThemePalette } from '../../config/themes';
import type { AmbienceAssetMeta, AmbienceSettings, BuiltinBackgroundId } from '../../types';
import { AnalogSlider, Button, cn, TactileSwitch } from '../ui';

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
  void palette;
  const activeBuiltin = settings.builtinImageId;
  const hasVisualBg = Boolean(settings.customImageAssetId) || activeBuiltin !== 'none';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted">手绘水粉窗外风景</span>
        <Button variant="outline" size="xs" leading={Upload} onClick={onUploadImage}>
          自定义壁纸
        </Button>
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
                className={cn(
                  'relative w-full h-10 rounded-ctl border overflow-hidden flex items-center justify-center transition-all bg-bg',
                  selected ? 'border-accent ring-1 ring-accent/70' : 'border-edge',
                  locked && 'opacity-55',
                )}
              >
                {bg.thumb ? (
                  <img src={bg.thumb} alt={bg.label} className="w-full h-full object-cover" />
                ) : (
                  <span className="opacity-45 text-muted">纯</span>
                )}
                {locked && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[9px] font-mono text-white gap-0.5">
                    <Lock className="w-2.5 h-2.5" strokeWidth={1.75} />
                    Lv.{reqLevel}
                  </span>
                )}
              </div>
              <span
                className={cn(
                  'truncate max-w-full',
                  selected ? 'text-accent-ink font-medium' : 'text-muted',
                )}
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
                className={cn(
                  'flex items-center justify-between gap-1 rounded-ctl border px-2.5 py-1 text-[11px] transition-colors',
                  selected ? 'border-accent bg-selected text-ink' : 'border-edge text-ink/85',
                )}
              >
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ customImageAssetId: img.id })}
                  className="flex-1 text-left truncate py-0.5"
                >
                  自定义：{img.name}
                </button>
                <Button
                  variant="danger"
                  size="xs"
                  leading={Trash2}
                  onClick={() => onDeleteAsset(img)}
                  aria-label="移除壁纸"
                  title="移除壁纸"
                  className="px-1.5 shrink-0"
                />
              </div>
            );
          })}
        </div>
      )}

      {hasVisualBg && (
        <div className="space-y-3 pt-3 border-t border-edge">
          <AnalogSlider
            label="窗景亮度浓度"
            min={0.15}
            max={1}
            step={0.05}
            value={settings.backgroundOpacity}
            format={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => onUpdateSettings({ backgroundOpacity: v })}
          />

          <AnalogSlider
            label="景深柔焦模糊"
            min={0}
            max={24}
            step={2}
            value={settings.backgroundBlur}
            format={(v) => `${v}px`}
            onChange={(v) => onUpdateSettings({ backgroundBlur: v })}
          />

          <div className="pt-1">
            <TactileSwitch
              label="视差跟随与点击粒子涟漪"
              size="sm"
              checked={settings.interactiveBackground}
              onChange={(v) => onUpdateSettings({ interactiveBackground: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
