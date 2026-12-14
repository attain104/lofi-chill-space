import { BookOpen, Sparkles } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import type { BondLevelUpNotice } from '../store';
import { Button, Toast, useTimedToastDismiss } from './ui';

interface BondLevelToastProps {
  notice: BondLevelUpNotice | null;
  palette: ThemePalette;
  onReadChapter: (chapterId?: string) => void;
  onDismiss: () => void;
}

export function BondLevelToast({
  notice,
  palette,
  onReadChapter,
  onDismiss,
}: BondLevelToastProps) {
  void palette;
  const { exiting, triggerDismiss, pause, resume } = useTimedToastDismiss(
    notice ? `${notice.level}-${notice.title}` : null,
    onDismiss,
    4500,
  );

  if (!notice) return null;

  return (
    <Toast
      ribbon
      title={`羁绊 Lv.${notice.level} · ${notice.title}`}
      description={`已解锁：${notice.rewardLabel}`}
      exiting={exiting}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onDismiss={triggerDismiss}
      dismissLabel="关闭羁绊升级通知"
      icon={
        <span
          aria-hidden
          className="w-7 h-7 rounded-full flex items-center justify-center bg-selected text-accent-ink"
        >
          <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
        </span>
      }
      action={
        notice.unlockedChapterId ? (
          <Button
            variant="tonal"
            size="xs"
            leading={BookOpen}
            onClick={() => {
              const id = notice.unlockedChapterId;
              onDismiss();
              onReadChapter(id);
            }}
            className="rounded-full"
          >
            阅读
          </Button>
        ) : undefined
      }
    />
  );
}
