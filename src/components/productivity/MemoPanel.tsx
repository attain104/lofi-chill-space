import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useProductivityStore } from '../../store';
import { MemoCard } from './MemoCard';

export function MemoPanel({ palette }: { palette: ThemePalette }) {
  const memos = useProductivityStore((s) => s.memos);
  const addMemo = useProductivityStore((s) => s.addMemo);
  const [focusId, setFocusId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={() => setFocusId(addMemo())}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-dashed py-2 text-xs transition-colors hover:bg-black/5"
        style={{ borderColor: palette.border, color: palette.muted }}
      >
        <NotebookPen className="h-3.5 w-3.5" style={{ color: palette.accent }} />
        新便签
      </button>

      {memos.length === 0 ? (
        <p className="py-4 text-center text-[11px] leading-relaxed" style={{ color: palette.muted }}>
          灵感、草稿、琐事，都可以先放在这里。
          <br />
          内容会实时保存在本地。
        </p>
      ) : (
        memos.map((memo) => (
          <MemoCard
            key={memo.id}
            memo={memo}
            palette={palette}
            autoFocus={memo.id === focusId}
          />
        ))
      )}
    </div>
  );
}
