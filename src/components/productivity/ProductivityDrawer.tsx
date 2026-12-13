import { BookOpenText, ListTodo, StickyNote, X } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useProductivityStore } from '../../store';
import type { BuiltinBackgroundId } from '../../types';
import type { ProductivityTab } from '../../types/ui';
import { DiaryPanel } from './DiaryPanel';
import { MemoPanel } from './MemoPanel';
import { TodoPanel } from './TodoPanel';

export type { ProductivityTab };

export interface ProductivityDrawerProps {
  palette: ThemePalette;
  isIdle: boolean;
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
  isIdle,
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

  return (
    <aside
      role="complementary"
      aria-label="待办清单、随手便签与窗前日记"
      className={`cs-panel-enter cs-washi-card fixed top-16 right-4 sm:right-6 z-[25] flex w-[21.5rem] max-w-[calc(100vw-2rem)] flex-col rounded-2xl border backdrop-blur-xl transition-opacity duration-700 select-text ${
        isIdle ? 'opacity-0 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
      }`}
      style={{
        maxHeight: 'calc(100vh - 11.5rem)',
        backgroundColor: `${palette.surface}eb`,
        borderColor: palette.border,
        color: palette.ink,
      }}
    >
      {/* Header + 3 tabs */}
      <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div
          className="inline-flex rounded-lg border p-0.5 text-xs"
          style={{ borderColor: palette.border, backgroundColor: palette.bg }}
          role="tablist"
        >
          {(
            [
              { id: 'todos', label: '待办', icon: ListTodo, count: openCount },
              { id: 'memos', label: '便签', icon: StickyNote, count: memoCount },
              { id: 'diary', label: '日记', icon: BookOpenText, count: diaryCount },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(item.id)}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-serif tracking-wide transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? palette.surface : 'transparent',
                  color: active ? palette.ink : palette.muted,
                  boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: active ? palette.accent : undefined }}
                />
                <span>{item.label}</span>
                {item.count > 0 && (
                  <span className="font-mono text-[10px] tabular-nums opacity-70">{item.count}</span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg opacity-60 hover:opacity-100 hover:bg-black/5 transition-all"
          title="收起（Esc）"
          aria-label="收起抽屉"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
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
    </aside>
  );
}

export default ProductivityDrawer;
