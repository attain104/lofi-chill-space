import { useEffect, useRef } from 'react';
import { Pin, PinOff, Trash2 } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { MEMO_CONTENT_MAX, useProductivityStore } from '../../store';
import type { MemoNote } from '../../types';
import { formatRelativeTime } from '../../utils/date';
import { Button, cn, IconButton } from '../ui';

export function MemoCard({
  memo,
  palette,
  autoFocus,
}: {
  memo: MemoNote;
  palette: ThemePalette;
  autoFocus: boolean;
}) {
  void palette;
  const updateMemo = useProductivityStore((s) => s.updateMemo);
  const toggleMemoPin = useProductivityStore((s) => s.toggleMemoPin);
  const removeMemo = useProductivityStore((s) => s.removeMemo);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [memo.content]);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  return (
    <div
      className={cn(
        'group rounded-ctl border px-3 pt-2.5 pb-2 bg-bg/75 transition-colors',
        memo.pinned ? 'border-accent' : 'border-edge',
      )}
    >
      <textarea
        ref={textareaRef}
        value={memo.content}
        maxLength={MEMO_CONTENT_MAX}
        onChange={(e) => updateMemo(memo.id, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
        }}
        rows={2}
        placeholder="写点什么…"
        className="block w-full resize-none bg-transparent text-[13px] leading-relaxed text-ink outline-none placeholder:text-muted/70"
        aria-label="便签内容"
      />
      <div className="mt-1 flex items-center justify-between">
        <span className="text-[10px] text-muted">{formatRelativeTime(memo.updatedAt)}</span>
        <div className="flex items-center gap-0.5">
          <IconButton
            icon={memo.pinned ? PinOff : Pin}
            label={memo.pinned ? '取消置顶' : '置顶'}
            size="sm"
            active={memo.pinned}
            onClick={() => toggleMemoPin(memo.id)}
            className={cn(
              'h-6 w-6 transition-opacity',
              memo.pinned
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
            )}
          />
          <Button
            variant="danger"
            size="xs"
            leading={Trash2}
            onClick={() => void removeMemo(memo.id)}
            aria-label="删除便签"
            title="删除便签"
            className="px-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
          />
        </div>
      </div>
    </div>
  );
}
