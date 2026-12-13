import { Clock } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useSpaceStore } from '../../store';
import type { CornerPosition } from '../../types';

const CLOCK_POSITIONS: Array<{ id: CornerPosition; label: string }> = [
  { id: 'bottom-right', label: '右下角' },
  { id: 'bottom-left', label: '左下角' },
];

export function ClockIdleSection({ palette }: { palette: ThemePalette }) {
  const clockPosition = useSpaceStore((s) => s.settings.clockPosition);
  const idleFadeSeconds = useSpaceStore((s) => s.settings.idleFadeSeconds);
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
          <Clock className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          时钟卡片位置
        </span>
        <div className="inline-flex gap-1">
          {CLOCK_POSITIONS.map((pos) => {
            const active = clockPosition === pos.id;
            return (
              <button
                key={pos.id}
                type="button"
                onClick={() => updateSettings({ clockPosition: pos.id })}
                className="rounded-md border px-2 py-0.5 text-[11px]"
                style={{
                  borderColor: active ? palette.accent : palette.border,
                  backgroundColor: active ? palette.bg : 'transparent',
                }}
              >
                {pos.label}
              </button>
            );
          })}
        </div>
      </div>

      <label className="block">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span style={{ color: palette.muted }}>静默自动淡出（0 为常显）</span>
          <span className="font-mono tabular-nums">
            {idleFadeSeconds > 0 ? `${idleFadeSeconds} 秒` : '常显'}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={20}
          step={2}
          value={idleFadeSeconds}
          onChange={(e) => updateSettings({ idleFadeSeconds: Number(e.target.value) })}
          className="cs-range w-full"
        />
      </label>
    </div>
  );
}
