import {
  Bookmark,
  CloudRain,
  Flame,
  Pause,
  Play,
  Trash2,
  Trees,
  Upload,
  Volume2,
  Wind,
} from 'lucide-react';
import { MILESTONE_SCENE_LABELS } from '../../config/milestones';
import type { ThemePalette } from '../../config/themes';
import { useAmbienceStore } from '../../store';
import type { AmbienceAssetMeta, AmbiencePresetId, AmbienceSettings } from '../../types';
import { AnalogSlider, Button, cn } from '../ui';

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
  void palette;
  const saveSceneSoundMemory = useAmbienceStore((s) => s.saveSceneSoundMemory);
  const clearSceneSoundMemory = useAmbienceStore((s) => s.clearSceneSoundMemory);
  const sceneId = settings.builtinImageId;
  const hasSceneMemory = Boolean(
    sceneId && sceneId !== 'none' && settings.sceneSoundMemories?.[sceneId],
  );
  const totalAmbientBytes = ambientAssets.reduce((sum, a) => sum + (a.sizeBytes ?? 0), 0);
  const totalAmbientMb = (totalAmbientBytes / (1024 * 1024)).toFixed(1);

  return (
    <>
      {/* Independent Ambient Track Switch & Volume */}
      <div className="rounded-ctl border border-edge bg-bg/75 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-serif text-[13px] font-medium text-ink">环境白噪音轨</div>
            <div className="text-[10.5px] mt-0.5 text-muted">
              与音乐轨完全独立，可单独开关混音
            </div>
          </div>
          <Button
            variant={settings.ambientPlaying ? 'primary' : 'outline'}
            size="sm"
            leading={settings.ambientPlaying ? Pause : Play}
            onClick={onToggleAmbientPlaying}
            className="rounded-full shrink-0 font-serif"
          >
            {settings.ambientPlaying ? '暂停声景' : '开启声景'}
          </Button>
        </div>

        <AnalogSlider
          label="环境音音量"
          icon={Volume2}
          min={0}
          max={1}
          step={0.05}
          value={settings.ambientVolume}
          format={(v) => `${Math.round(v * 100)}%`}
          statusHint={
            settings.ambientPlaying && settings.ambientVolume === 0 ? (
              <span className="text-accent-ink">（已静音）</span>
            ) : undefined
          }
          onChange={(v) => onUpdateSettings({ ambientVolume: v })}
        />
      </div>

      {/* Builtin Natural Presets */}
      <div>
        <div className="text-xs mb-2 text-muted">实时合成自然声</div>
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
                className={cn(
                  'cs-tactile-press flex flex-col items-center justify-center gap-1 rounded-ctl border py-2 px-1 text-[11px] transition-colors',
                  active
                    ? 'border-accent bg-selected text-ink font-medium'
                    : 'border-edge bg-transparent text-muted hover:bg-hover hover:text-ink',
                )}
              >
                {Icon ? (
                  <Icon
                    className={cn('w-3.5 h-3.5', active && 'text-accent-ink')}
                    strokeWidth={1.75}
                  />
                ) : (
                  <span className="text-xs leading-none">○</span>
                )}
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Scene Soundscape Memory */}
      {sceneId && sceneId !== 'none' && (
        <div className="rounded-ctl border border-edge bg-bg/75 px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-[11px] font-medium text-ink truncate">
              <Bookmark className="w-3 h-3 text-accent-ink shrink-0" strokeWidth={1.75} />
              <span>窗景声场记忆 · {MILESTONE_SCENE_LABELS[sceneId] ?? sceneId}</span>
            </div>
            <div className="text-[10px] text-muted mt-0.5">
              {hasSceneMemory
                ? '下次切回此窗景时将自动恢复已保存的声音搭配'
                : '把当前自然声、音量与曲目与本窗景绑定'}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant={hasSceneMemory ? 'outline' : 'tonal'}
              size="xs"
              onClick={() => saveSceneSoundMemory(sceneId)}
            >
              {hasSceneMemory ? '更新' : '记住搭配'}
            </Button>
            {hasSceneMemory && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => clearSceneSoundMemory(sceneId)}
              >
                清除
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Custom Ambient Uploads */}
      <div className="pt-3 border-t border-edge space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">
            自定义环境音频
            {ambientAssets.length > 0 ? `（${totalAmbientMb} MB）` : ''}
          </span>
          <Button variant="outline" size="xs" leading={Upload} onClick={onUploadAmbient}>
            导入环境音
          </Button>
        </div>

        {ambientAssets.length === 0 ? (
          <p className="text-[11px] text-muted">
            可导入雨声、咖啡馆或海浪等循环白噪音，替代上方合成音。
          </p>
        ) : (
          <div className="space-y-1">
            {ambientAssets.map((asset) => {
              const active = settings.customAmbientAssetId === asset.id;
              return (
                <div
                  key={asset.id}
                  className={cn(
                    'flex items-center justify-between gap-1 rounded-ctl border px-2.5 py-1 text-[11px] transition-colors',
                    active ? 'border-accent bg-selected text-ink' : 'border-edge text-ink/85',
                  )}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        customAmbientAssetId: active ? null : asset.id,
                        ambientPlaying: true,
                      })
                    }
                    className="flex-1 text-left truncate py-0.5"
                  >
                    {asset.name}
                  </button>
                  <Button
                    variant="danger"
                    size="xs"
                    leading={Trash2}
                    onClick={() => onDeleteAsset(asset)}
                    aria-label="移除环境音"
                    title="移除环境音"
                    className="px-1.5 shrink-0"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
