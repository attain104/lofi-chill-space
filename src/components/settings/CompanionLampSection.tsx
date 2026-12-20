import {
  LampDesk,
  Layers,
  Lightbulb,
  LightbulbOff,
  Palette,
  Sparkles,
  UserRound,
} from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import {
  getRigManifest,
  listRigPacks,
  resolveCompanionPackScene,
} from '../../engines/companionRigEngine';
import { RIG_RENDER_MODE_OPTIONS } from '../../engines/rig/externalModelProtocol';
import { useAmbienceStore, useBondStore, useSpaceStore } from '../../store';
import type { DeskLampMode, RigRenderMode } from '../../types';
import { SegmentedControl, TactileSwitch } from '../ui';

export function CompanionLampSection({ palette }: { palette: ThemePalette }) {
  void palette;
  const companionVisible = useSpaceStore((s) => s.settings.companionVisible);
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const hairstyle = useSpaceStore((s) => s.settings.companionHairstyle);
  const glasses = useSpaceStore((s) => s.settings.companionGlasses);
  const deskLampMode = useSpaceStore((s) => s.settings.deskLampMode);
  const rigRenderMode: RigRenderMode = useSpaceStore((s) => s.settings.rigRenderMode ?? 'classic');
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  const packs = listRigPacks();
  const activePack = getRigManifest(companionPack);
  const lampName = activePack.lampLabel ?? '黄铜台灯';
  const lampModes: Array<{ value: DeskLampMode; label: string; icon: typeof Sparkles; hint: string }> = [
    { value: 'auto', label: '自动', icon: Sparkles, hint: `${lampName}：自动` },
    { value: 'on', label: '常亮', icon: Lightbulb, hint: `${lampName}：常亮` },
    { value: 'off', label: '关闭', icon: LightbulbOff, hint: `${lampName}：关闭` },
  ];

  const handleSelectPack = (nextPackId: string) => {
    updateSettings({
      companionPack: nextPackId,
    });
    const amb = useAmbienceStore.getState();
    if (!amb.settings.customImageAssetId) {
      const unlocked = useBondStore.getState().progress.unlockedScenes;
      const recommendedScene = resolveCompanionPackScene(
        amb.settings.builtinImageId,
        nextPackId,
        unlocked,
      );
      if (recommendedScene) {
        amb.updateSettings({ builtinImageId: recommendedScene });
      }
    }
  };

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <TactileSwitch
        label={`书桌伙伴「${activePack.characterName}」在席`}
        icon={UserRound}
        size="sm"
        checked={companionVisible}
        onChange={(v) => updateSettings({ companionVisible: v })}
      />

      {packs.length > 1 && (
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
            <Palette className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            <span>陪伴主题</span>
          </span>
          <SegmentedControl
            value={activePack.id}
            onChange={handleSelectPack}
            options={packs.map((p) => ({ value: p.id, label: p.characterName, hint: p.label }))}
            variant="groove"
            size="xs"
            aria-label="切换书桌陪伴主题"
          />
        </div>
      )}

      {companionVisible && activePack.hairstyles.bun && activePack.hairstyles.long && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted">发型</span>
          <SegmentedControl
            value={hairstyle}
            options={[
              { value: 'bun', label: '丸子头' },
              { value: 'long', label: '长发' },
            ]}
            onChange={(value) => updateSettings({ companionHairstyle: value })}
            variant="groove"
            size="xs"
            aria-label="发型"
          />
        </div>
      )}

      {companionVisible && activePack.accessories.glasses && (
        <TactileSwitch
          label="佩戴眼镜"
          size="sm"
          checked={glasses}
          onChange={(value) => updateSettings({ companionGlasses: value })}
        />
      )}

      {companionVisible && (
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
            <Layers className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            <span>人物引擎</span>
          </span>
          <SegmentedControl
            value={rigRenderMode}
            onChange={(mode) => updateSettings({ rigRenderMode: mode })}
            options={RIG_RENDER_MODE_OPTIONS.map((opt) => ({
              value: opt.id,
              label: opt.shortLabel,
              hint: opt.description,
            }))}
            variant="groove"
            size="xs"
            aria-label="人物模型渲染引擎"
          />
        </div>
      )}

      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <LampDesk className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>{lampName}</span>
        </span>
        <SegmentedControl
          value={deskLampMode}
          onChange={(mode) => updateSettings({ deskLampMode: mode })}
          options={lampModes}
          variant="groove"
          size="xs"
          aria-label={`${lampName}开关模式`}
        />
      </div>
    </div>
  );
}
