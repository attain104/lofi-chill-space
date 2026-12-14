import { ArrowDownLeft, ArrowDownRight, Clock } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useSpaceStore } from '../../store';
import type { CornerPosition } from '../../types';
import { AnalogSlider, SegmentedControl } from '../ui';

const CLOCK_POSITIONS: Array<{
  value: CornerPosition;
  icon: typeof ArrowDownLeft;
  hint: string;
}> = [
  { value: 'bottom-left', icon: ArrowDownLeft, hint: '时钟在左下角' },
  { value: 'bottom-right', icon: ArrowDownRight, hint: '时钟在右下角' },
];

export function ClockIdleSection({ palette }: { palette: ThemePalette }) {
  void palette;
  const clockPosition = useSpaceStore((s) => s.settings.clockPosition);
  const idleFadeSeconds = useSpaceStore((s) => s.settings.idleFadeSeconds);
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Clock className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>时钟卡片位置</span>
        </span>
        <SegmentedControl
          value={clockPosition}
          onChange={(pos) => updateSettings({ clockPosition: pos })}
          options={CLOCK_POSITIONS}
          variant="groove"
          size="xs"
          aria-label="时钟卡片位置"
        />
      </div>

      <AnalogSlider
        label="静默自动淡出（0 为常显）"
        min={0}
        max={20}
        step={2}
        value={idleFadeSeconds}
        format={(v) => (v > 0 ? `${v} 秒` : '常显')}
        onChange={(v) => updateSettings({ idleFadeSeconds: v })}
      />
    </div>
  );
}
