import { useEffect } from 'react';
import {
  Award,
  Clock,
  Coffee,
  Compass,
  Feather,
  Flame,
  Moon,
  Sparkles,
  X,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import type { AchievementDefinition, EvaluatedAchievement } from '../engines/achievementEngine';

interface AchievementToastProps {
  achievement: EvaluatedAchievement | null;
  palette: ThemePalette;
  onDismiss: () => void;
}

export function renderBadgeIcon(
  badgeKey: AchievementDefinition['badgeKey'],
  className: string,
  color?: string,
) {
  const style = color ? { color } : undefined;
  switch (badgeKey) {
    case 'coffee':
      return <Coffee className={className} style={style} />;
    case 'clock':
      return <Clock className={className} style={style} />;
    case 'flame':
      return <Flame className={className} style={style} />;
    case 'sparkles':
      return <Sparkles className={className} style={style} />;
    case 'compass':
      return <Compass className={className} style={style} />;
    case 'moon':
      return <Moon className={className} style={style} />;
    case 'feather':
      return <Feather className={className} style={style} />;
    default:
      return <Award className={className} style={style} />;
  }
}

export function AchievementToast({ achievement, palette, onDismiss }: AchievementToastProps) {
  useEffect(() => {
    if (!achievement) return;
    const id = window.setTimeout(onDismiss, 5500);
    return () => window.clearTimeout(id);
  }, [achievement, onDismiss]);

  if (!achievement) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="cs-washi-card fixed bottom-24 left-6 z-40 w-72 rounded-2xl border p-3.5 backdrop-blur-md flex items-start gap-3 transition-all duration-500"
      style={{
        backgroundColor: `${palette.surface}f2`,
        borderColor: palette.accent,
        color: palette.ink,
      }}
    >
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${palette.accent}1f` }}
      >
        {renderBadgeIcon(achievement.badgeKey, 'w-4 h-4', palette.accent)}
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-wider" style={{ color: palette.accent }}>
          成就解锁{achievement.hidden ? ' · 隐藏彩蛋' : ''}
        </div>
        <div className="text-xs font-medium mt-0.5 truncate">{achievement.title}</div>
        <p className="text-[11px] mt-0.5 line-clamp-2" style={{ color: palette.muted }}>
          {achievement.description}
        </p>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        className="p-1 opacity-55 hover:opacity-100 shrink-0"
        aria-label="关闭成就通知"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </aside>
  );
}
