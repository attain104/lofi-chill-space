import { LampDesk, Lightbulb, LightbulbOff, Sparkles, UserRound } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useSpaceStore } from '../../store';
import type { DeskLampMode } from '../../types';
import { SegmentedControl, TactileSwitch } from '../ui';

const LAMP_MODES: Array<{ value: DeskLampMode; icon: typeof Sparkles; hint: string }> = [
  { value: 'auto', icon: Sparkles, hint: '黄铜台灯：自动' },
  { value: 'on', icon: Lightbulb, hint: '黄铜台灯：常亮' },
  { value: 'off', icon: LightbulbOff, hint: '黄铜台灯：关闭' },
];

export function CompanionLampSection({ palette }: { palette: ThemePalette }) {
  void palette;
  const companionVisible = useSpaceStore((s) => s.settings.companionVisible);
  const deskLampMode = useSpaceStore((s) => s.settings.deskLampMode);
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <TactileSwitch
        label="书桌伙伴「小屿」在席"
        icon={UserRound}
        size="sm"
        checked={companionVisible}
        onChange={(v) => updateSettings({ companionVisible: v })}
      />

      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <LampDesk className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>黄铜台灯</span>
        </span>
        <SegmentedControl
          value={deskLampMode}
          onChange={(mode) => updateSettings({ deskLampMode: mode })}
          options={LAMP_MODES}
          variant="groove"
          size="xs"
          aria-label="黄铜台灯开关模式"
        />
      </div>
    </div>
  );
}
