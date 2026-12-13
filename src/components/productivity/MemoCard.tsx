import { useEffect, useRef } from 'react';
import { Pin, PinOff, Trash2 } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { MEMO_CONTENT_MAX, useProductivityStore } from '../../store';
import type { MemoNote } from '../../types';
import { formatRelativeTime } from '../../utils/date';

export function MemoCard({
  memo,
  palette,
  autoFocus,
}: {
  memo: MemoNote;
  palette: ThemePalette;
  autoFocus: boolean;
}) {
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
      className="group rounded-xl border px-3 pt-2.5 pb-2"
      style={{
        borderColor: memo.pinned ? palette.accent : palette.border,
        backgroundColor: palette.bg,
      }}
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
        className="block w-full resize-none bg-transparent text-[13px] leading-relaxed outline-none placeholder:opacity-50"
        style={{ color: palette.ink }}
        aria-label="便签内容"
      />
      <div className="mt-1 flex items-center justify-between">
        <span className="text-[10px]" style={{ color: palette.muted }}>
          {formatRelativeTime(memo.updatedAt)}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => toggleMemoPin(memo.id)}
            className={`rounded p-1 hover:bg-black/5 transition-opacity ${
              memo.pinned
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
            title={memo.pinned ? '取消置顶' : '置顶'}
            aria-label={memo.pinned ? '取消置顶' : '置顶'}
            style={{ color: memo.pinned ? palette.accent : palette.muted }}
          >
            {memo.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => void removeMemo(memo.id)}
            className="rounded p-1 hover:bg-black/5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
            title="删除便签"
            aria-label="删除便签"
            style={{ color: palette.muted }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
