import { useMemo } from 'react';
import { BookOpenText, ListTodo, StickyNote, X } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useProductivityStore } from '../../store';
import type { BuiltinBackgroundId } from '../../types';
import type { ProductivityTab } from '../../types/ui';
import { IconButton, SegmentedControl, Surface } from '../ui';
import { DiaryPanel } from './DiaryPanel';
import { MemoPanel } from './MemoPanel';
import { TodoPanel } from './TodoPanel';

export type { ProductivityTab };

export interface ProductivityDrawerProps {
  palette: ThemePalette;
  tab: ProductivityTab;
  diaryDate: string;
  todayFocusSec?: number;
  activeSceneId?: BuiltinBackgroundId;
  weatherLabel?: string | null;
  onTabChange: (tab: ProductivityTab) => void;
  onDiaryDateChange: (date: string) => void;
  onClose: () => void;
}

export function ProductivityDrawer({
  palette,
  tab,
  diaryDate,
  todayFocusSec = 0,
  activeSceneId = 'window-rain',
  weatherLabel = null,
  onTabChange,
  onDiaryDateChange,
  onClose,
}: ProductivityDrawerProps) {
  const openCount = useProductivityStore((s) =>
    s.todos.reduce((n, t) => n + (t.completed ? 0 : 1), 0),
  );
  const memoCount = useProductivityStore((s) => s.memos.length);
  const diaryCount = useProductivityStore((s) => s.diaries.length);

  const tabOptions = useMemo(
    () => [
      { value: 'todos' as const, label: '待办', icon: ListTodo, badge: openCount > 0 ? openCount : undefined },
      { value: 'memos' as const, label: '便签', icon: StickyNote, badge: memoCount > 0 ? memoCount : undefined },
      { value: 'diary' as const, label: '日记', icon: BookOpenText, badge: diaryCount > 0 ? diaryCount : undefined },
    ],
    [openCount, memoCount, diaryCount],
  );

  return (
    <Surface
      as="aside"
      level="dialog"
      role="complementary"
      aria-label="待办清单、随手便签与窗前日记"
      className="cs-panel-enter fixed top-14 sm:top-16 right-[var(--cs-gap-edge)] z-[35] flex w-[21.5rem] max-w-[calc(100vw-20px)] flex-col select-text"
      style={{ maxHeight: 'calc(100vh - 8.5rem)' }}
    >
      {/* Header + 3 tabs */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3 border-b border-edge">
        <SegmentedControl
          value={tab}
          onChange={onTabChange}
          options={tabOptions}
          variant="groove"
          size="sm"
          block
          aria-label="生产力抽屉分类"
          className="flex-1 min-w-0"
        />

        <IconButton
          icon={X}
          label="收起抽屉"
          title="收起（Esc）"
          size="sm"
          onClick={onClose}
          className="shrink-0"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4">
        {tab === 'todos' ? (
          <TodoPanel palette={palette} />
        ) : tab === 'memos' ? (
          <MemoPanel palette={palette} />
        ) : (
          <DiaryPanel
            palette={palette}
            dateKey={diaryDate}
            todayFocusSec={todayFocusSec}
            activeSceneId={activeSceneId}
            weatherLabel={weatherLabel}
            onDateChange={onDiaryDateChange}
          />
        )}
      </div>
    </Surface>
  );
}

export default ProductivityDrawer;
