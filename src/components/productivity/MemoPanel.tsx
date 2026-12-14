import { useState } from 'react';
import { NotebookPen } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useProductivityStore } from '../../store';
import { Button } from '../ui';
import { MemoCard } from './MemoCard';

export function MemoPanel({ palette }: { palette: ThemePalette }) {
  const memos = useProductivityStore((s) => s.memos);
  const addMemo = useProductivityStore((s) => s.addMemo);
  const [focusId, setFocusId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-2.5">
      <Button
        variant="outline"
        size="sm"
        block
        leading={NotebookPen}
        onClick={() => setFocusId(addMemo())}
        className="border-dashed text-muted hover:text-ink"
      >
        新便签
      </Button>

      {memos.length === 0 ? (
        <p className="py-4 text-center text-[11px] leading-relaxed text-muted">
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
