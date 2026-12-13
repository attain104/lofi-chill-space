import { useMemo, useState } from 'react';
import { Award, BookOpenText, CalendarDays, Lock, X } from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import type { EvaluatedAchievement } from '../engines/achievementEngine';
import type { FocusAnalytics } from '../engines/analyticsEngine';
import type { DiaryEntry } from '../types';
import { DIARY_MOOD_META } from '../config/diaryMeta';
import { toLocalDateKey } from '../utils/date';
import { renderBadgeIcon } from './AchievementToast';
import { TomatoHarvestRow, WatercolorTomatoIcon } from './TomatoIcons';

interface InsightsModalProps {
  analytics: FocusAnalytics;
  achievements: EvaluatedAchievement[];
  diaries: DiaryEntry[];
  palette: ThemePalette;
  onOpenDiaryDate: (date: string) => void;
  onClose: () => void;
}

function formatDurationHuman(totalSec: number): string {
  if (totalSec < 60) return `${totalSec} 秒`;
  const mins = Math.floor(totalSec / 60);
  if (mins < 60) return `${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
}

function formatAchievementProgress(item: EvaluatedAchievement): string {
  if (item.unitLabel === '秒') {
    const curMin = Math.floor(item.progress / 60);
    const tgtMin = Math.floor(item.target / 60);
    return `${curMin} / ${tgtMin} 分钟`;
  }
  return `${item.progress} / ${item.target} ${item.unitLabel}`;
}

export function InsightsModal({
  analytics,
  achievements,
  diaries,
  palette,
  onOpenDiaryDate,
  onClose,
}: InsightsModalProps) {
  const [tab, setTab] = useState<'dashboard' | 'achievements'>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateKey());

  const diaryMap = useMemo(() => {
    const m = new Map<string, DiaryEntry>();
    for (const d of diaries) m.set(d.date, d);
    return m;
  }, [diaries]);

  const maxDailySec = Math.max(60, ...analytics.dailySeries.map((d) => d.totalSec));
  const maxSceneSec = Math.max(60, ...analytics.sceneStats.map((s) => s.totalSec));
  const unlockedCount = achievements.filter((a) => a.unlocked).length;

  const todayGoals =
    analytics.dailySeries[analytics.dailySeries.length - 1]?.completedGoals ?? 0;
  const selectedCell = analytics.monthCells.find((c) => c.date === selectedDate) ?? null;
  const selectedDiary = diaryMap.get(selectedDate) ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="陪伴足迹日历与成就陈列馆"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-sm"
    >
      <div
        className="cs-panel-enter cs-washi-card w-full max-w-4xl h-[84vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <header
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: palette.border }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border transition-colors"
              style={{
                borderColor: tab === 'dashboard' ? palette.accent : palette.border,
                backgroundColor: tab === 'dashboard' ? palette.bg : 'transparent',
              }}
            >
              <CalendarDays className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              陪伴日历与足迹
            </button>
            <button
              type="button"
              onClick={() => setTab('achievements')}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium border transition-colors"
              style={{
                borderColor: tab === 'achievements' ? palette.accent : palette.border,
                backgroundColor: tab === 'achievements' ? palette.bg : 'transparent',
              }}
            >
              <Award className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              成就陈列馆
              <span className="font-mono text-[11px]" style={{ color: palette.muted }}>
                {unlockedCount}/{achievements.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-65 hover:opacity-100"
            aria-label="关闭面板"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {tab === 'dashboard' ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KpiCard
                  label="今日共度时光"
                  value={formatDurationHuman(analytics.todayDurationSec)}
                  sub={`累计 ${formatDurationHuman(analytics.totalDurationSec)}`}
                  palette={palette}
                />
                <KpiCard
                  label={`${analytics.monthLabel}陪伴`}
                  value={`${analytics.monthlyActiveDays} / ${analytics.monthlyDaysInMonth} 天`}
                  sub={`累计点亮 ${analytics.activeDaysAllTime} 天 · 日记 ${diaries.length} 篇`}
                  palette={palette}
                />
                <div
                  className="rounded-2xl border p-3.5"
                  style={{ borderColor: palette.border, backgroundColor: palette.bg }}
                >
                  <div className="flex items-center justify-between text-[11px]" style={{ color: palette.muted }}>
                    <span>番茄收获篮</span>
                    <WatercolorTomatoIcon state="ripe" size={14} />
                  </div>
                  <div className="text-lg font-medium font-mono tabular-nums mt-1">
                    {analytics.completedGoalsCount} 颗
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <TomatoHarvestRow
                      count={todayGoals}
                      maxVisible={5}
                      size={12}
                      showEmptyPlaceholder
                      mutedColor={palette.muted}
                    />
                    <span className="text-[10px] truncate" style={{ color: palette.muted }}>
                      今日 {todayGoals} 颗
                    </span>
                  </div>
                </div>
                <KpiCard
                  label="已解锁成就"
                  value={`${unlockedCount} / ${achievements.length}`}
                  sub="专注时长驱动里程碑"
                  palette={palette}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section
                  className="rounded-2xl border p-4"
                  style={{ borderColor: palette.border, backgroundColor: palette.bg }}
                >
                  <div className="flex items-center justify-between text-xs mb-3">
                    <span className="font-medium">近 14 日专注陪伴趋势</span>
                    <span style={{ color: palette.muted }}>温和积累</span>
                  </div>
                  <div className="h-28 flex items-end gap-1.5">
                    {analytics.dailySeries.map((pt) => {
                      const heightPct =
                        pt.totalSec > 0
                          ? Math.max(10, Math.round((pt.totalSec / maxDailySec) * 100))
                          : 4;
                      return (
                        <div
                          key={pt.date}
                          className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                          title={`${pt.date}: ${formatDurationHuman(pt.totalSec)}`}
                        >
                          <div
                            className="w-full rounded-t-md transition-all"
                            style={{
                              height: `${heightPct}%`,
                              backgroundColor:
                                pt.totalSec > 0 ? palette.accent : `${palette.border}`,
                              opacity: pt.totalSec > 0 ? 0.85 : 0.45,
                            }}
                          />
                          <span className="text-[9px] font-mono" style={{ color: palette.muted }}>
                            {pt.label.split('/')[1]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section
                  className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                  style={{ borderColor: palette.border, backgroundColor: palette.bg }}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs mb-3">
                      <span className="font-medium">{analytics.monthLabel} 打卡与日记</span>
                      <span className="text-[11px]" style={{ color: palette.muted }}>
                        点击日期回看或补写日记
                      </span>
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {analytics.monthCells.map((cell) => {
                        const hasDiary = diaryMap.has(cell.date);
                        const isSelected = cell.date === selectedDate;
                        const intensity = cell.active
                          ? cell.totalSec >= 1800
                            ? 0.95
                            : cell.totalSec >= 600
                              ? 0.65
                              : 0.38
                          : 0;
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            onClick={() => setSelectedDate(cell.date)}
                            className="relative h-7 rounded-md border flex items-center justify-center text-[10px] font-mono transition-transform hover:scale-105"
                            style={{
                              borderColor: isSelected
                                ? palette.ink
                                : cell.active
                                  ? palette.accent
                                  : palette.border,
                              backgroundColor: cell.active ? palette.accent : 'transparent',
                              opacity: cell.active ? intensity : isSelected ? 0.95 : 0.6,
                              color: cell.active ? '#ffffff' : palette.muted,
                              boxShadow: isSelected ? `0 0 0 1px ${palette.accent}` : undefined,
                            }}
                            title={`${cell.date}: ${formatDurationHuman(cell.totalSec)}${hasDiary ? ' · 有窗前日记' : ''}`}
                          >
                            {cell.dayOfMonth}
                            {hasDiary && (
                              <span
                                aria-hidden="true"
                                className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full"
                                style={{
                                  backgroundColor: cell.active ? '#fff8eb' : palette.accent,
                                }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Day Diary Preview & Quick Jump */}
                  <div
                    className="rounded-xl border px-3 py-2.5 flex items-center justify-between gap-3"
                    style={{ borderColor: palette.border, backgroundColor: palette.surface }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono font-medium">{selectedDate}</span>
                        {selectedCell && selectedCell.totalSec > 0 && (
                          <span style={{ color: palette.muted }}>
                            专注 {formatDurationHuman(selectedCell.totalSec)}
                          </span>
                        )}
                        {selectedDiary && (
                          <span style={{ color: palette.accent }}>
                            {DIARY_MOOD_META[selectedDiary.mood].glyph}{' '}
                            {DIARY_MOOD_META[selectedDiary.mood].label}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] truncate mt-0.5" style={{ color: palette.muted }}>
                        {selectedDiary?.content.trim()
                          ? selectedDiary.content.trim()
                          : '这一天还没有留下窗前日记，点右侧即可记录。'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenDiaryDate(selectedDate)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
                      style={{ backgroundColor: palette.accent }}
                    >
                      <BookOpenText className="w-3 h-3" />
                      {selectedDiary ? '查看日记' : '写日记'}
                    </button>
                  </div>
                </section>
              </div>

              <section
                className="rounded-2xl border p-4"
                style={{ borderColor: palette.border, backgroundColor: palette.bg }}
              >
                <div className="text-xs font-medium mb-3">各窗外风景陪伴时长</div>
                {analytics.sceneStats.length === 0 ? (
                  <p className="text-xs" style={{ color: palette.muted }}>
                    暂无会话时长记录，开启番茄钟或静静停留片刻即会自动存档。
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {analytics.sceneStats.map((sc) => {
                      const pct = Math.max(4, Math.round((sc.totalSec / maxSceneSec) * 100));
                      return (
                        <div key={sc.sceneId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span>{sc.sceneLabel}</span>
                            <span className="font-mono text-[11px]" style={{ color: palette.muted }}>
                              {formatDurationHuman(sc.totalSec)} · {sc.sessionsCount} 次
                            </span>
                          </div>
                          <div
                            className="h-1.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: palette.border }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: palette.accent }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section>
                <div className="text-xs font-medium mb-2.5">近期陪伴连线记录</div>
                {analytics.recentSessions.length === 0 ? (
                  <p className="text-xs" style={{ color: palette.muted }}>
                    暂无已存档记录，持续连线 30 秒后心跳会自动保存。
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {analytics.recentSessions.map((s) => (
                      <div
                        key={s.sessionId}
                        className="rounded-xl border p-3 text-xs space-y-1.5"
                        style={{ borderColor: palette.border, backgroundColor: palette.bg }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{s.sceneLabel}</span>
                          <span className="font-mono text-[10px]" style={{ color: palette.muted }}>
                            {s.date}
                          </span>
                        </div>
                        <div
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
                          style={{ color: palette.muted }}
                        >
                          <span>时长 {formatDurationHuman(s.durationSec)}</span>
                          <span>暂停 {s.interruptions} 次</span>
                          {s.completedGoal && (
                            <span
                              className="inline-flex items-center gap-0.5"
                              style={{ color: palette.accent }}
                            >
                              <WatercolorTomatoIcon state="ripe" size={12} />
                              达成目标
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {achievements.map((item) => {
                const isHiddenLocked = item.hidden && !item.unlocked;
                const pct = Math.min(100, Math.round((item.progress / item.target) * 100));

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border p-4 flex items-start gap-3.5 transition-colors"
                    style={{
                      borderColor: item.unlocked ? palette.accent : palette.border,
                      backgroundColor: palette.bg,
                      opacity: item.unlocked ? 1 : 0.78,
                    }}
                  >
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
                      style={{
                        borderColor: item.unlocked ? palette.accent : palette.border,
                        backgroundColor: item.unlocked ? `${palette.accent}1f` : palette.surface,
                      }}
                    >
                      {isHiddenLocked ? (
                        <Lock className="w-4 h-4" style={{ color: palette.muted }} />
                      ) : (
                        renderBadgeIcon(
                          item.badgeKey,
                          'w-5 h-5',
                          item.unlocked ? palette.accent : palette.muted,
                        )
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-medium truncate">
                          {isHiddenLocked ? '隐藏彩蛋成就' : item.title}
                        </h3>
                        {item.unlocked && item.unlockedAt && (
                          <span
                            className="text-[10px] font-mono shrink-0"
                            style={{ color: palette.accent }}
                          >
                            {new Date(item.unlockedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <p className="text-xs mt-1 leading-relaxed" style={{ color: palette.muted }}>
                        {isHiddenLocked
                          ? '在特定时段或专注状态下悄然解锁。'
                          : item.description}
                      </p>

                      {!isHiddenLocked && (
                        <div className="mt-2.5 space-y-1">
                          <div
                            className="h-1.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: palette.border }}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: palette.accent,
                              }}
                            />
                          </div>
                          <div
                            className="flex items-center justify-between text-[10px] font-mono"
                            style={{ color: palette.muted }}
                          >
                            <span>{item.unlocked ? '已达成' : '推进中'}</span>
                            <span>{formatAchievementProgress(item)}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  palette,
}: {
  label: string;
  value: string;
  sub: string;
  palette: ThemePalette;
}) {
  return (
    <div
      className="rounded-2xl border p-3.5"
      style={{ borderColor: palette.border, backgroundColor: palette.bg }}
    >
      <div className="text-[11px]" style={{ color: palette.muted }}>
        {label}
      </div>
      <div className="text-lg font-medium font-mono tabular-nums mt-1">{value}</div>
      <div className="text-[10px] mt-1 truncate" style={{ color: palette.muted }}>
        {sub}
      </div>
    </div>
  );
}

export default InsightsModal;
