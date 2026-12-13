import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { DIARY_MOOD_META, SCENE_NAME_MAP } from '../../config/diaryMeta';
import type { ThemePalette } from '../../config/themes';
import { DIARY_CONTENT_MAX, useProductivityStore } from '../../store';
import type { BuiltinBackgroundId, DiaryMood } from '../../types';
import {
  formatFocusDuration,
  formatRelativeTime,
  shiftDateKey,
  toLocalDateKey,
} from '../../utils/date';

export function DiaryPanel({
  palette,
  dateKey,
  todayFocusSec,
  activeSceneId,
  weatherLabel,
  onDateChange,
}: {
  palette: ThemePalette;
  dateKey: string;
  todayFocusSec: number;
  activeSceneId: BuiltinBackgroundId;
  weatherLabel: string | null;
  onDateChange: (date: string) => void;
}) {
  const diaries = useProductivityStore((s) => s.diaries);
  const saveDiary = useProductivityStore((s) => s.saveDiary);
  const removeDiary = useProductivityStore((s) => s.removeDiary);

  const todayKey = toLocalDateKey();
  const isToday = dateKey === todayKey;
  const entry = diaries.find((d) => d.date === dateKey);

  const mood: DiaryMood = entry?.mood ?? 'calm';
  const content = entry?.content ?? '';
  const displayFocusSec = isToday ? todayFocusSec : (entry?.focusSecSnapshot ?? 0);
  const displayScene = entry?.sceneId ?? activeSceneId;

  const handleMoodSelect = (nextMood: DiaryMood) => {
    saveDiary(
      dateKey,
      {
        mood: nextMood,
        content,
        focusSecSnapshot: displayFocusSec,
        sceneId: isToday ? activeSceneId : displayScene,
        weatherLabel: isToday ? (weatherLabel ?? undefined) : entry?.weatherLabel,
      },
      true,
    );
  };

  const handleContentChange = (nextContent: string) => {
    saveDiary(dateKey, {
      mood,
      content: nextContent,
      focusSecSnapshot: displayFocusSec,
      sceneId: isToday ? activeSceneId : displayScene,
      weatherLabel: isToday ? (weatherLabel ?? undefined) : entry?.weatherLabel,
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Date Navigation Strip */}
      <div
        className="flex items-center justify-between rounded-xl border px-2 py-1.5"
        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
      >
        <button
          type="button"
          onClick={() => onDateChange(shiftDateKey(dateKey, -1))}
          className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5"
          title="前一天"
          aria-label="前一天"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1.5 text-xs">
          <span className="font-mono font-medium tabular-nums">{dateKey}</span>
          {isToday ? (
            <span
              className="rounded px-1.5 py-0.5 text-[10px]"
              style={{ backgroundColor: `${palette.accent}22`, color: palette.accent }}
            >
              今天
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onDateChange(todayKey)}
              className="rounded px-1.5 py-0.5 text-[10px] hover:opacity-80"
              style={{ backgroundColor: `${palette.accent}18`, color: palette.accent }}
            >
              回到今天
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={dateKey >= todayKey}
          onClick={() => onDateChange(shiftDateKey(dateKey, 1))}
          className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 disabled:opacity-25 disabled:cursor-not-allowed"
          title="后一天"
          aria-label="后一天"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mood Selector */}
      <div className="grid grid-cols-5 gap-1">
        {(Object.keys(DIARY_MOOD_META) as DiaryMood[]).map((m) => {
          const meta = DIARY_MOOD_META[m];
          const active = mood === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => handleMoodSelect(m)}
              className="flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-[10.5px] transition-colors"
              style={{
                borderColor: active ? palette.accent : palette.border,
                backgroundColor: active ? `${palette.accent}18` : 'transparent',
                color: active ? palette.ink : palette.muted,
              }}
            >
              <span className="text-xs leading-none">{meta.glyph}</span>
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {/* Stationery Journal Editor Card */}
      <div
        className="rounded-xl border p-3 space-y-2"
        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-1 text-[10px] pb-1.5 border-b"
          style={{ borderColor: palette.border, color: palette.muted }}
        >
          <span>
            {SCENE_NAME_MAP[displayScene]}
            {(entry?.weatherLabel ?? (isToday ? weatherLabel : null))
              ? ` · ${entry?.weatherLabel ?? weatherLabel}`
              : ''}
          </span>
          {displayFocusSec > 0 && (
            <span className="font-mono tabular-nums">
              专注 {formatFocusDuration(displayFocusSec)}
            </span>
          )}
        </div>

        <textarea
          value={content}
          maxLength={DIARY_CONTENT_MAX}
          onChange={(e) => handleContentChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
          }}
          rows={6}
          placeholder="写下今天窗前的点滴、完成的进度，或是此刻的心情…"
          className="block w-full resize-y bg-transparent font-serif text-[13px] leading-[1.8] tracking-[0.015em] outline-none placeholder:opacity-50"
          style={{ color: palette.ink }}
          aria-label="当日窗前日记"
        />

        <div className="flex items-center justify-between text-[10px]" style={{ color: palette.muted }}>
          <span>
            {entry ? `已保存 · ${formatRelativeTime(entry.updatedAt)}` : '输入即自动保存在本地'}
          </span>
          {entry && (
            <button
              type="button"
              onClick={() => void removeDiary(dateKey)}
              className="inline-flex items-center gap-0.5 opacity-65 hover:opacity-100"
              title="删除该日日记"
            >
              <Trash2 className="w-3 h-3" />
              删除
            </button>
          )}
        </div>
      </div>

      {/* Recent Diary Entries Archive */}
      {diaries.length > 0 && (
        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: palette.border }}>
          <div className="text-[11px]" style={{ color: palette.muted }}>
            过往窗前日记（共 {diaries.length} 篇）
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
            {diaries.slice(0, 14).map((d) => {
              const active = d.date === dateKey;
              const moodInfo = DIARY_MOOD_META[d.mood] ?? DIARY_MOOD_META.calm;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => onDateChange(d.date)}
                  className="w-full text-left rounded-lg border px-2.5 py-1.5 transition-colors hover:bg-black/5"
                  style={{
                    borderColor: active ? palette.accent : palette.border,
                    backgroundColor: active ? `${palette.accent}14` : 'transparent',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="font-mono tabular-nums">{d.date}</span>
                    <span style={{ color: palette.accent }}>
                      {moodInfo.glyph} {moodInfo.label}
                    </span>
                  </div>
                  <p className="text-[11.5px] truncate mt-0.5" style={{ color: palette.muted }}>
                    {d.content.trim() || '（仅记录了当日心情）'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
