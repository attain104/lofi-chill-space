import { useMemo, useState } from 'react';
import { Award, BookOpenText, CalendarDays, Clock3, Lock, Sparkles, X } from 'lucide-react';
import { DIARY_MOOD_META } from '../config/diaryMeta';
import {
  describeMilestoneRewards,
  formatRemainingCountdown,
  getNextMilestoneProgress,
  HIDDEN_MILESTONES,
  MILESTONE_TRACK,
} from '../config/milestones';
import type { ThemePalette } from '../config/themes';
import type { EvaluatedAchievement } from '../engines/achievementEngine';
import {
  formatCountHuman,
  formatDurationHuman,
  type FocusAnalytics,
} from '../engines/analyticsEngine';
import { useBondStore, useProductivityStore, useTimerStore } from '../store';
import type { DiaryEntry } from '../types';
import { toLocalDateKey } from '../utils/date';
import { renderBadgeIcon } from './AchievementToast';
import { TomatoHarvestRow, WatercolorTomatoIcon } from './TomatoIcons';
import { Button, cn, IconButton, SegmentedControl, Surface } from './ui';

interface InsightsModalProps {
  analytics: FocusAnalytics;
  achievements: EvaluatedAchievement[];
  diaries: DiaryEntry[];
  palette: ThemePalette;
  onOpenDiaryDate: (date: string) => void;
  onClose: () => void;
}

function formatAchievementProgress(item: EvaluatedAchievement): string {
  if (item.unitLabel === '秒') {
    if (item.target >= 36_000) {
      const curHrs = (item.progress / 3600).toFixed(1);
      const tgtHrs = Math.round(item.target / 3600);
      return `${curHrs} / ${tgtHrs} 小时`;
    }
    const curMin = Math.floor(item.progress / 60);
    const tgtMin = Math.floor(item.target / 60);
    return `${formatCountHuman(curMin)} / ${formatCountHuman(tgtMin)} 分钟`;
  }
  return `${formatCountHuman(item.progress)} / ${formatCountHuman(item.target)} ${item.unitLabel}`;
}

export function InsightsModal({
  analytics,
  achievements,
  diaries,
  palette,
  onOpenDiaryDate,
  onClose,
}: InsightsModalProps) {
  void palette;
  const [tab, setTab] = useState<'dashboard' | 'achievements'>('dashboard');
  const [selectedDate, setSelectedDate] = useState<string>(() => toLocalDateKey());

  const bondProgress = useBondStore((s) => s.progress);
  const focusLogs = useProductivityStore((s) => s.focusLogs);
  const pomodoroMinutes = useTimerStore((s) => s.settings.pomodoroMinutes);

  const effectiveFocusSec = Math.max(
    analytics.totalDurationSec,
    bondProgress.verifiedFocusSec ?? 0,
  );
  const unlockedMilestoneSet = useMemo(
    () => new Set(bondProgress.unlockedMilestones ?? ['m-00h']),
    [bondProgress.unlockedMilestones],
  );
  const unlockedMainCount = useMemo(
    () =>
      MILESTONE_TRACK.filter(
        (m) => unlockedMilestoneSet.has(m.id) || effectiveFocusSec >= m.thresholdSec,
      ).length,
    [unlockedMilestoneSet, effectiveFocusSec],
  );
  const unlockedHiddenCount = useMemo(
    () => HIDDEN_MILESTONES.filter((h) => unlockedMilestoneSet.has(h.id)).length,
    [unlockedMilestoneSet],
  );
  const milestoneNext = useMemo(
    () => getNextMilestoneProgress(effectiveFocusSec, unlockedMilestoneSet, pomodoroMinutes),
    [effectiveFocusSec, unlockedMilestoneSet, pomodoroMinutes],
  );
  const overall100hRatio = Math.min(1, effectiveFocusSec / 360_000);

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
  const recentFocusLogs = useMemo(() => focusLogs.slice(0, 6), [focusLogs]);

  const tabOptions = useMemo(
    () => [
      { value: 'dashboard' as const, label: '陪伴日历与足迹', icon: CalendarDays },
      {
        value: 'achievements' as const,
        label: '成就陈列馆',
        icon: Award,
        badge: `${unlockedCount}/${achievements.length}`,
      },
    ],
    [unlockedCount, achievements.length],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="陪伴足迹日历与成就陈列馆"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/45 backdrop-blur-sm"
    >
      <Surface
        level="dialog"
        className="cs-panel-enter w-full max-w-4xl h-[84vh] flex flex-col overflow-hidden"
      >
        <header className="flex items-center justify-between px-5 pt-2.5 border-b border-edge">
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={tabOptions}
            variant="tabs"
            aria-label="足迹与成就切换"
            className="border-b-0"
          />

          <IconButton
            icon={X}
            label="关闭面板"
            size="sm"
            onClick={onClose}
            className="mb-1.5"
          />
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {tab === 'dashboard' ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <KpiCard
                  label="今日共度时光"
                  value={formatDurationHuman(analytics.todayDurationSec)}
                  sub={`累计 ${formatDurationHuman(analytics.totalDurationSec)}`}
                />
                <KpiCard
                  label={`${analytics.monthLabel}陪伴`}
                  value={`${analytics.monthlyActiveDays} / ${analytics.monthlyDaysInMonth} 天`}
                  sub={`累计点亮 ${formatCountHuman(analytics.activeDaysAllTime)} 天 · 日记 ${formatCountHuman(diaries.length)} 篇`}
                />
                <div className="rounded-card border border-edge bg-bg/75 p-3.5 min-w-0">
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>番茄收获篮</span>
                    <WatercolorTomatoIcon state="ripe" size={14} />
                  </div>
                  <div className="text-lg font-medium font-mono tabular-nums mt-1 truncate text-ink">
                    {formatCountHuman(analytics.completedGoalsCount)} 颗
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    <TomatoHarvestRow
                      count={todayGoals}
                      maxVisible={5}
                      size={12}
                      showEmptyPlaceholder
                      mutedColor="rgb(var(--cs-muted))"
                    />
                    <span className="text-[10px] truncate text-muted">今日 {todayGoals} 颗</span>
                  </div>
                </div>
                <KpiCard
                  label="已解锁成就"
                  value={`${unlockedCount} / ${achievements.length}`}
                  sub={`里程碑 ${unlockedMainCount}/${MILESTONE_TRACK.length} · 隐藏 ${unlockedHiddenCount}/${HIDDEN_MILESTONES.length}`}
                />
              </div>

              {/* 0h -> 100h Milestone Progression Overview */}
              <section className="rounded-card border border-edge bg-bg/75 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Sparkles className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
                    <span className="font-medium text-ink">100h 里程碑进度总览</span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] bg-selected text-accent-ink font-mono tabular-nums">
                      有效专注 {formatDurationHuman(effectiveFocusSec)}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted">
                    {milestoneNext.next
                      ? `下一目标 ${milestoneNext.next.hoursLabel}「${milestoneNext.next.title}」· 还差 ${formatRemainingCountdown(milestoneNext.remainingSec)}`
                      : '已达成 100h 全部主线里程碑'}
                  </span>
                </div>

                <div className="h-2 rounded-full overflow-hidden bg-line/65">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-accent"
                    // keep: dynamic — 0h to 100h cumulative progress width
                    style={{ width: `${Math.max(2, Math.round(overall100hRatio * 100))}%` }}
                  />
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {MILESTONE_TRACK.map((m) => {
                    const reached =
                      unlockedMilestoneSet.has(m.id) || effectiveFocusSec >= m.thresholdSec;
                    const summary = describeMilestoneRewards(m.rewards).join(' / ');
                    return (
                      <div
                        key={m.id}
                        className={cn(
                          'shrink-0 min-w-[3.4rem] rounded-ctl border px-2 py-1 text-center text-[10px]',
                          reached
                            ? 'border-accent/70 bg-selected text-ink font-medium'
                            : 'border-edge bg-transparent text-muted opacity-65',
                        )}
                        title={`${m.hoursLabel} ${m.title}${summary ? `：${summary}` : ''}`}
                      >
                        <div className="font-mono tabular-nums">{m.hoursLabel}</div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="rounded-card border border-edge bg-bg/75 p-4">
                  <div className="flex items-center justify-between text-xs mb-3">
                    <span className="font-medium text-ink">近 14 日专注陪伴趋势</span>
                    <span className="text-muted">温和积累</span>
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
                            className={cn(
                              'w-full rounded-t-md transition-all',
                              pt.totalSec > 0 ? 'bg-accent/85' : 'bg-line/45',
                            )}
                            // keep: dynamic — data-driven bar height
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-[9px] font-mono text-muted">
                            {pt.label.split('/')[1]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-card border border-edge bg-bg/75 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2.5">
                      <span className="font-medium text-ink">{analytics.monthLabel} 打卡与日记</span>
                      <span className="text-[11px] text-muted">点击日期回看或补写日记</span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="grid grid-cols-7 gap-1.5 mb-1 text-center text-[10px] text-muted"
                    >
                      {['日', '一', '二', '三', '四', '五', '六'].map((wd) => (
                        <span key={wd}>{wd}</span>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {(() => {
                        const firstDate = analytics.monthCells[0]?.date;
                        if (!firstDate) return null;
                        const [y, m, d] = firstDate.split('-').map(Number);
                        const leadingBlanks =
                          y && m && d ? new Date(y, m - 1, d).getDay() : 0;
                        return Array.from({ length: leadingBlanks }, (_, idx) => (
                          <div key={`blank-${idx}`} className="h-7" aria-hidden="true" />
                        ));
                      })()}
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
                            className={cn(
                              'relative h-7 rounded-md border flex items-center justify-center text-[10px] font-mono transition-transform hover:scale-105',
                              cell.active
                                ? 'bg-accent border-accent text-accent-on'
                                : 'bg-transparent border-edge text-muted hover:bg-hover',
                              isSelected && 'border-ink ring-1 ring-accent',
                            )}
                            // keep: dynamic — heatmap intensity opacity
                            style={{
                              opacity: cell.active ? intensity : isSelected ? 0.95 : 0.65,
                            }}
                            title={`${cell.date}: ${formatDurationHuman(cell.totalSec)}${hasDiary ? ' · 有窗前日记' : ''}`}
                          >
                            {cell.dayOfMonth}
                            {hasDiary && (
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full',
                                  cell.active ? 'bg-accent-on' : 'bg-accent',
                                )}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Day Diary Preview & Quick Jump */}
                  <div className="rounded-ctl border border-edge bg-surface/80 px-3 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono font-medium text-ink">{selectedDate}</span>
                        {selectedCell && selectedCell.totalSec > 0 && (
                          <span className="text-muted">
                            专注 {formatDurationHuman(selectedCell.totalSec)}
                          </span>
                        )}
                        {selectedDiary && (
                          <span className="text-accent-ink">
                            {DIARY_MOOD_META[selectedDiary.mood].glyph}{' '}
                            {DIARY_MOOD_META[selectedDiary.mood].label}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] truncate mt-0.5 text-muted">
                        {selectedDiary?.content.trim()
                          ? selectedDiary.content.trim()
                          : '这一天还没有留下窗前日记，点右侧即可记录。'}
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      size="xs"
                      leading={BookOpenText}
                      onClick={() => onOpenDiaryDate(selectedDate)}
                      className="shrink-0"
                    >
                      {selectedDiary ? '查看记录' : '写记录'}
                    </Button>
                  </div>
                </section>
              </div>

              {/* Recent Focus Logs Summary */}
              {recentFocusLogs.length > 0 && (
                <section className="rounded-card border border-edge bg-bg/75 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                      <Clock3 className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
                      近期专注流水速记
                    </span>
                    <span className="text-[11px] text-muted">共 {formatCountHuman(focusLogs.length)} 条</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {recentFocusLogs.map((log) => (
                      <button
                        key={log.id}
                        type="button"
                        onClick={() => onOpenDiaryDate(log.date)}
                        className="text-left rounded-ctl border border-edge bg-surface/75 px-3 py-2 hover:bg-hover transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted">
                          <span className="font-mono tabular-nums">{log.date}</span>
                          {log.durationSec > 0 && (
                            <span className="font-mono tabular-nums text-accent-ink">
                              {formatDurationHuman(log.durationSec)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink truncate">
                          {log.note || '完成一轮专注推进'}
                        </p>
                        {log.linkedTodoTitle && (
                          <div className="text-[10px] truncate text-muted">
                            #{log.linkedTodoTitle}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-card border border-edge bg-bg/75 p-4">
                <div className="text-xs font-medium mb-3 text-ink">各窗外风景陪伴时长</div>
                {analytics.sceneStats.length === 0 ? (
                  <p className="text-xs text-muted">
                    暂无会话时长记录，开启番茄钟或静静停留片刻即会自动存档。
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {analytics.sceneStats.map((sc) => {
                      const pct = Math.max(4, Math.round((sc.totalSec / maxSceneSec) * 100));
                      return (
                        <div key={sc.sceneId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-ink">{sc.sceneLabel}</span>
                            <span className="font-mono text-[11px] text-muted">
                              {formatDurationHuman(sc.totalSec)} · {formatCountHuman(sc.sessionsCount)} 次
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full overflow-hidden bg-line/65">
                            <div
                              className="h-full rounded-full bg-accent"
                              // keep: dynamic — data-driven progress width
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section>
                <div className="text-xs font-medium mb-2.5 text-ink">近期陪伴连线记录</div>
                {analytics.recentSessions.length === 0 ? (
                  <p className="text-xs text-muted">
                    暂无已存档记录，持续连线 30 秒后心跳会自动保存。
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {analytics.recentSessions.map((s) => (
                      <div
                        key={s.sessionId}
                        className="rounded-ctl border border-edge bg-bg/75 p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium truncate text-ink">{s.sceneLabel}</span>
                          <span className="font-mono text-[10px] text-muted">{s.date}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                          <span>时长 {formatDurationHuman(s.durationSec)}</span>
                          <span>暂停 {s.interruptions} 次</span>
                          {s.completedGoal && (
                            <span className="inline-flex items-center gap-0.5 text-accent-ink">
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
                const pct = Math.min(100, Math.round((item.progress / Math.max(1, item.target)) * 100));

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'rounded-card border p-4 flex items-start gap-3.5 transition-colors bg-bg/75',
                      item.unlocked ? 'border-accent/70 opacity-100' : 'border-edge opacity-80',
                    )}
                  >
                    <div
                      className={cn(
                        'w-11 h-11 rounded-ctl flex items-center justify-center shrink-0 border',
                        item.unlocked
                          ? 'border-accent/70 bg-selected text-accent-ink'
                          : 'border-edge bg-surface/75 text-muted',
                      )}
                    >
                      {isHiddenLocked ? (
                        <Lock className="w-4 h-4 text-muted" strokeWidth={1.75} />
                      ) : (
                        renderBadgeIcon(item.badgeKey, 'w-5 h-5')
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-medium truncate text-ink">
                          {isHiddenLocked ? '隐藏彩蛋成就' : item.title}
                        </h3>
                        {item.unlocked && item.unlockedAt && (
                          <span className="text-[10px] font-mono shrink-0 text-accent-ink">
                            {new Date(item.unlockedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <p className="text-xs mt-1 leading-relaxed text-muted">
                        {isHiddenLocked
                          ? '在特定时段或专注状态下悄然解锁。'
                          : item.description}
                      </p>

                      {!isHiddenLocked && (
                        <div className="mt-2.5 space-y-1">
                          <div className="h-1.5 rounded-full overflow-hidden bg-line/65">
                            <div
                              className="h-full rounded-full transition-all bg-accent"
                              // keep: dynamic — achievement progress width
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-muted">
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
      </Surface>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-card border border-edge bg-bg/75 p-3.5 min-w-0">
      <div className="text-[11px] truncate text-muted">{label}</div>
      <div
        className="text-base sm:text-lg font-medium font-mono tabular-nums mt-1 truncate text-ink"
        title={value}
      >
        {value}
      </div>
      <div className="text-[10px] mt-1 truncate text-muted" title={sub}>
        {sub}
      </div>
    </div>
  );
}

export default InsightsModal;
