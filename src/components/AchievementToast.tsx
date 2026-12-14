import {
  Award,
  Clock,
  Coffee,
  Compass,
  Feather,
  Flame,
  Moon,
  Sparkles,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import type { AchievementDefinition, EvaluatedAchievement } from '../engines/achievementEngine';
import { Toast, useTimedToastDismiss } from './ui';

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
      return <Coffee className={className} style={style} strokeWidth={1.75} />;
    case 'clock':
      return <Clock className={className} style={style} strokeWidth={1.75} />;
    case 'flame':
      return <Flame className={className} style={style} strokeWidth={1.75} />;
    case 'sparkles':
      return <Sparkles className={className} style={style} strokeWidth={1.75} />;
    case 'compass':
      return <Compass className={className} style={style} strokeWidth={1.75} />;
    case 'moon':
      return <Moon className={className} style={style} strokeWidth={1.75} />;
    case 'feather':
      return <Feather className={className} style={style} strokeWidth={1.75} />;
    default:
      return <Award className={className} style={style} strokeWidth={1.75} />;
  }
}

export function AchievementToast({ achievement, palette, onDismiss }: AchievementToastProps) {
  void palette;
  const { exiting, triggerDismiss, pause, resume } = useTimedToastDismiss(
    achievement?.id ?? null,
    onDismiss,
    4500,
  );

  if (!achievement) return null;

  return (
    <Toast
      title={achievement.title}
      description={`成就解锁${achievement.hidden ? ' · 彩蛋' : ''} · ${achievement.description}`}
      exiting={exiting}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onDismiss={triggerDismiss}
      dismissLabel="关闭成就通知"
      icon={
        <span
          aria-hidden
          className="w-7 h-7 rounded-full flex items-center justify-center bg-accent text-accent-on shadow-cs-1 ring-1 ring-inset ring-accent-on/30"
        >
          {renderBadgeIcon(achievement.badgeKey, 'w-3.5 h-3.5')}
        </span>
      }
    />
  );
}
