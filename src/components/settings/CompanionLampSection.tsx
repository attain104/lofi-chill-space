import { LampDesk, UserRound } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useSpaceStore } from '../../store';
import type { DeskLampMode } from '../../types';

const LAMP_MODES: Array<{ id: DeskLampMode; label: string }> = [
  { id: 'auto', label: '自动' },
  { id: 'on', label: '常亮' },
  { id: 'off', label: '关闭' },
];

export function CompanionLampSection({ palette }: { palette: ThemePalette }) {
  const companionVisible = useSpaceStore((s) => s.settings.companionVisible);
  const deskLampMode = useSpaceStore((s) => s.settings.deskLampMode);
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
      <label className="flex items-center justify-between cursor-pointer text-xs">
        <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
          <UserRound className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          书桌伙伴「小屿」在席
        </span>
        <input
          type="checkbox"
          checked={companionVisible}
          onChange={(e) => updateSettings({ companionVisible: e.target.checked })}
          className="rounded cursor-pointer"
          style={{ accentColor: palette.accent }}
        />
      </label>

      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5" style={{ color: palette.muted }}>
          <LampDesk className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          黄铜台灯
        </span>
        <div className="inline-flex gap-1">
          {LAMP_MODES.map((m) => {
            const active = deskLampMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateSettings({ deskLampMode: m.id })}
                className="rounded-md border px-2 py-0.5 text-[11px]"
                style={{
                  borderColor: active ? palette.accent : palette.border,
                  backgroundColor: active ? palette.bg : 'transparent',
                }}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
