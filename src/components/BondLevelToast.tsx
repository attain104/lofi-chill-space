import { useEffect } from 'react';
import { BookOpen, Sparkles, X } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import type { BondLevelUpNotice } from '../store';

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
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(onDismiss, 9000);
    return () => window.clearTimeout(id);
  }, [notice, onDismiss]);

  if (!notice) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="cs-panel-enter fixed top-20 left-6 z-40 w-80 max-w-[calc(100vw-3rem)] rounded-2xl border p-4 shadow-xl backdrop-blur-xl flex items-start gap-3"
      style={{
        backgroundColor: `${palette.surface}f5`,
        borderColor: palette.accent,
        color: palette.ink,
      }}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: `${palette.accent}22` }}
      >
        <Sparkles className="w-5 h-5" style={{ color: palette.accent }} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="text-[11px] font-medium" style={{ color: palette.accent }}>
          羁绊升级 · Lv.{notice.level} {notice.title}
        </div>
        <p className="text-xs mt-1 leading-relaxed" style={{ color: palette.muted }}>
          已解锁：{notice.rewardLabel}
        </p>

        {notice.unlockedChapterId && (
          <button
            type="button"
            onClick={() => {
              const id = notice.unlockedChapterId;
              onDismiss();
              onReadChapter(id);
            }}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: palette.accent }}
          >
            <BookOpen className="w-3 h-3" />
            立即阅读新故事
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onDismiss}
        className="p-1 opacity-55 hover:opacity-100 shrink-0"
        aria-label="关闭羁绊升级通知"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </aside>
  );
}
