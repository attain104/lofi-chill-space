import { useState } from 'react';
import { Lock, Sparkles, Trash2, Upload } from 'lucide-react';
import { SCENE_UNLOCK_LEVELS } from '../../config/companionStory';
import { getSceneUnlockRequirement } from '../../config/milestones';
import type { ThemePalette } from '../../config/themes';
import { useBondStore } from '../../store';
import type { AmbienceAssetMeta, AmbienceSettings, BuiltinBackgroundId } from '../../types';
import { AnalogSlider, Button, cn, TactileSwitch } from '../ui';

interface SceneOption {
  id: BuiltinBackgroundId;
  label: string;
  thumb?: string;
}

const PASTORAL_BACKGROUNDS: SceneOption[] = [
  { id: 'none', label: '纯色静室' },
  { id: 'window-rain', label: '窗畔细雨', thumb: '/art/scenes/window-rain.webp' },
  { id: 'misty-hills', label: '薄雾远山', thumb: '/art/scenes/misty-hills.webp' },
  { id: 'bamboo-courtyard', label: '静竹庭院', thumb: '/art/scenes/bamboo-courtyard.webp' },
  { id: 'starlit-horizon', label: '暮夜星野', thumb: '/art/scenes/starlit-horizon.webp' },
  { id: 'sakura-dusk', label: '樱吹暮色', thumb: '/art/scenes/sakura-dusk.webp' },
  { id: 'hearth-cabin', label: '冬夜暖炉', thumb: '/art/scenes/hearth-cabin.webp' },
  {
    id: 'summer-fireworks-town',
    label: '夏夜花火',
    thumb: '/art/scenes/summer-fireworks-town.webp',
  },
  {
    id: 'autumn-maple-rain',
    label: '初秋枫雨',
    thumb: '/art/scenes/autumn-maple-rain.webp',
  },
];

const URBAN_BACKGROUNDS: SceneOption[] = [
  { id: 'urban-neon-rain', label: '霓虹雨夜', thumb: '/art/scenes/urban-neon-rain.webp' },
  { id: 'cinema-dusk-rooftop', label: '天台暮幕', thumb: '/art/scenes/cinema-dusk-rooftop.webp' },
  { id: 'dawn-metro-bay', label: '海湾晨轨', thumb: '/art/scenes/dawn-metro-bay.webp' },
  { id: 'midnight-snow-tower', label: '雪夜都会', thumb: '/art/scenes/midnight-snow-tower.webp' },
  { id: 'blue-hour-harbor', label: '蓝调港湾', thumb: '/art/scenes/blue-hour-harbor.webp' },
  {
    id: 'midnight-film-skyline',
    label: '午夜影院',
    thumb: '/art/scenes/midnight-film-skyline.webp',
  },
];

const HIDDEN_SPECIAL_BACKGROUNDS: SceneOption[] = [
  { id: 'dawn-cloud-sea', label: '黎明云海', thumb: '/art/scenes/dawn-cloud-sea.webp' },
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
  const unlockedScenes = useBondStore((s) => s.progress.unlockedScenes);
  const unlockedMilestones = useBondStore((s) => s.progress.unlockedMilestones ?? []);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const activeBuiltin = settings.builtinImageId;
  const hasVisualBg = Boolean(settings.customImageAssetId) || activeBuiltin !== 'none';

  const isSceneLocked = (sceneId: BuiltinBackgroundId): boolean => {
    const req = getSceneUnlockRequirement(sceneId);
    const legacyLevel = SCENE_UNLOCK_LEVELS[sceneId];
    if (!req && legacyLevel === undefined) return false;
    if (unlockedScenes.includes(sceneId)) return false;
    if (req && unlockedMilestones.includes(req.milestoneId)) return false;
    if (legacyLevel !== undefined && bondLevel >= legacyLevel) return false;
    return true;
  };

  const renderSceneGrid = (items: SceneOption[]) => (
    <div className="grid grid-cols-4 gap-1.5">
      {items.map((bg) => {
        const req = getSceneUnlockRequirement(bg.id);
        const legacyLevel = SCENE_UNLOCK_LEVELS[bg.id];
        const locked = isSceneLocked(bg.id);
        const selected = !settings.customImageAssetId && activeBuiltin === bg.id;
        const shortBadge = req
          ? req.shortBadge
          : legacyLevel !== undefined
            ? `Lv.${legacyLevel}`
            : '';
        const lockTitle = req
          ? `${bg.label} · ${req.unlockHint}`
          : legacyLevel !== undefined
            ? `${bg.label} · 羁绊 Lv.${legacyLevel} 解锁`
            : bg.label;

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
            title={locked ? lockTitle : bg.label}
          >
            <div
              className={cn(
                'relative w-full h-10 rounded-ctl border overflow-hidden flex items-center justify-center transition-all bg-bg',
                selected ? 'border-accent ring-1 ring-accent/70' : 'border-edge',
                locked && 'opacity-60',
              )}
            >
              {bg.thumb && !brokenThumbs[bg.id] ? (
                <img
                  src={bg.thumb}
                  alt={bg.label}
                  onError={() =>
                    setBrokenThumbs((prev) => (prev[bg.id] ? prev : { ...prev, [bg.id]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="opacity-50 text-muted text-[9.5px]">
                  {bg.id === 'none' ? '纯' : bg.label.slice(0, 2)}
                </span>
              )}
              {locked && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[9px] font-mono text-white gap-0.5 px-1">
                  <Lock className="w-2.5 h-2.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{shortBadge}</span>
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
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted">田园书房 · 水粉窗景</span>
        <Button variant="outline" size="xs" leading={Upload} onClick={onUploadImage}>
          自定义壁纸
        </Button>
      </div>

      {renderSceneGrid(PASTORAL_BACKGROUNDS)}

      <div className="space-y-1.5 pt-2 border-t border-edge">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">现代都市 · 电影窗景</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-selected text-accent-ink">
            绘里推荐
          </span>
        </div>
        {renderSceneGrid(URBAN_BACKGROUNDS)}
      </div>

      <div className="space-y-1.5 pt-2 border-t border-edge">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <Sparkles className="w-3 h-3 text-accent-ink" strokeWidth={1.75} />
            隐藏限定 · 晨曦秘境
          </span>
          <span className="text-[10px] text-muted">21 天打卡解锁</span>
        </div>
        {renderSceneGrid(HIDDEN_SPECIAL_BACKGROUNDS)}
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
