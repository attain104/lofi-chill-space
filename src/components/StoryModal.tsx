import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookHeart,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Lock,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALL_STORY_CHAPTERS,
  computeBondLevel,
  ERI_STORY_CHAPTERS,
  getStoryChapterById,
  HIDDEN_STORY_CHAPTERS,
  XIAOYU_STORY_CHAPTERS,
  type StoryChapter,
  type StoryChoiceOption,
  type StoryLine,
  type StoryMood,
  type StorySpeaker,
} from '../config/companionStory';
import {
  describeMilestoneRewards,
  formatFocusHoursCompact,
  formatRemainingCountdown,
  getHiddenMilestoneById,
  getMilestoneById,
  getNextMilestoneProgress,
  getPost100hCycleInfo,
  MILESTONE_TRACK,
} from '../config/milestones';
import type { ThemePalette } from '../config/themes';
import { voiceEngine, type VoiceRuntimeState } from '../engines/voiceEngine';
import { useBondStore, useSpaceStore, useTimerStore } from '../store';
import type {
  BuiltinBackgroundId,
  CompanionPackId,
  CompanionProgress,
  VoiceEmotion,
} from '../types';
import { Button, cn, IconButton, SegmentedControl, Surface } from './ui';

interface StoryModalProps {
  palette: ThemePalette;
  initialChapterId?: string | null;
  onClose: () => void;
}

type StoryRouteTab = 'xiaoyu' | 'eri' | 'hidden';

const SCENE_BANNER_PATHS: Record<Exclude<BuiltinBackgroundId, 'none'>, string> = {
  'window-rain': '/art/scenes/window-rain.webp',
  'misty-hills': '/art/scenes/misty-hills.webp',
  'bamboo-courtyard': '/art/scenes/bamboo-courtyard.webp',
  'starlit-horizon': '/art/scenes/starlit-horizon.webp',
  'sakura-dusk': '/art/scenes/sakura-dusk.webp',
  'hearth-cabin': '/art/scenes/hearth-cabin.webp',
  'urban-neon-rain': '/art/scenes/urban-neon-rain.webp',
  'cinema-dusk-rooftop': '/art/scenes/cinema-dusk-rooftop.webp',
  'dawn-metro-bay': '/art/scenes/dawn-metro-bay.webp',
  'midnight-snow-tower': '/art/scenes/midnight-snow-tower.webp',
  'summer-fireworks-town': '/art/scenes/summer-fireworks-town.webp',
  'autumn-maple-rain': '/art/scenes/autumn-maple-rain.webp',
  'blue-hour-harbor': '/art/scenes/blue-hour-harbor.webp',
  'midnight-film-skyline': '/art/scenes/midnight-film-skyline.webp',
  'dawn-cloud-sea': '/art/scenes/dawn-cloud-sea.webp',
};

function isChapterUnlocked(ch: StoryChapter, progress: CompanionProgress): boolean {
  if (progress.unlockedChapters.includes(ch.id)) return true;
  if (ch.isHidden && (progress.unlockedHiddenChapters ?? []).includes(ch.id)) return true;
  if (ch.milestoneId && (progress.unlockedMilestones ?? []).includes(ch.milestoneId)) return true;
  if (ch.unlockLevel !== undefined && progress.bondLevel >= ch.unlockLevel) return true;
  return false;
}

function resolveChapterRoute(ch: StoryChapter | null, activePack: string): StoryRouteTab {
  if (ch) {
    if (ch.isHidden) return 'hidden';
    if (ch.packId === 'eri') return 'eri';
    return 'xiaoyu';
  }
  return activePack === 'eri' ? 'eri' : 'xiaoyu';
}

function getChapterLockLabel(ch: StoryChapter): string {
  if (ch.isHidden) {
    const hiddenSpec = getHiddenMilestoneById(ch.milestoneId);
    return hiddenSpec ? `隐藏 · ${hiddenSpec.shortBadge}` : '隐藏触发';
  }
  const milestoneSpec = getMilestoneById(ch.milestoneId);
  if (milestoneSpec) {
    return `${milestoneSpec.hoursLabel} 解锁`;
  }
  if (ch.unlockLevel !== undefined) {
    return `Lv.${ch.unlockLevel} 解锁`;
  }
  return '待解锁';
}

function getChapterLockHint(ch: StoryChapter): string {
  if (ch.unlockHint) return ch.unlockHint;
  if (ch.isHidden) {
    return getHiddenMilestoneById(ch.milestoneId)?.hint ?? '在特定专注仪式或时段中悄然触发。';
  }
  const milestoneSpec = getMilestoneById(ch.milestoneId);
  if (milestoneSpec) {
    return `累计有效专注满 ${milestoneSpec.hoursLabel}（${milestoneSpec.title}）后开启本章`;
  }
  if (ch.unlockLevel !== undefined) {
    return `达成羁绊 Lv.${ch.unlockLevel} 后开启这一段窗前故事`;
  }
  return '继续专注陪伴即可解锁本章';
}

export function StoryModal({ palette, initialChapterId = null, onClose }: StoryModalProps) {
  void palette;
  const progress = useBondStore((s) => s.progress);
  const markChapterRead = useBondStore((s) => s.markChapterRead);
  const recordStoryChoice = useBondStore((s) => s.recordStoryChoice);
  const activePack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const spoilerShield = useSpaceStore((s) => s.settings.storySpoilerShield ?? false);
  const gentleNoNumber = useSpaceStore((s) => s.settings.gentleNoNumberMode ?? false);
  const updateSpaceSettings = useSpaceStore((s) => s.updateSettings);
  const pomodoroMinutes = useTimerStore((s) => s.settings.pomodoroMinutes);

  const [activeChapterId, setActiveChapterId] = useState<string | null>(initialChapterId);
  const [routeTab, setRouteTab] = useState<StoryRouteTab>(() =>
    resolveChapterRoute(getStoryChapterById(initialChapterId), activePack),
  );

  useEffect(() => {
    setActiveChapterId(initialChapterId);
    if (initialChapterId) {
      setRouteTab(resolveChapterRoute(getStoryChapterById(initialChapterId), activePack));
    }
  }, [initialChapterId, activePack]);

  // Escape hygiene: return from chapter reader to list, or close modal when on list
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (activeChapterId) {
        setActiveChapterId(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeChapterId, onClose]);

  const activeChapter = useMemo(() => getStoryChapterById(activeChapterId), [activeChapterId]);

  const levelSpec = computeBondLevel(progress.bondExp);
  const effectiveLevel = Math.max(progress.bondLevel, levelSpec.level);
  const post100h = useMemo(
    () => getPost100hCycleInfo(progress.verifiedFocusSec ?? 0),
    [progress.verifiedFocusSec],
  );
  const readSet = useMemo(() => new Set(progress.readChapters ?? []), [progress.readChapters]);
  const unlockedMilestoneSet = useMemo(
    () => new Set(progress.unlockedMilestones ?? ['m-00h']),
    [progress.unlockedMilestones],
  );

  const milestoneNext = useMemo(
    () =>
      getNextMilestoneProgress(
        progress.verifiedFocusSec ?? 0,
        progress.unlockedMilestones ?? [],
        pomodoroMinutes,
      ),
    [progress.verifiedFocusSec, progress.unlockedMilestones, pomodoroMinutes],
  );

  const xiaoyuUnlockedCount = useMemo(
    () => XIAOYU_STORY_CHAPTERS.filter((ch) => isChapterUnlocked(ch, progress)).length,
    [progress],
  );
  const eriUnlockedCount = useMemo(
    () => ERI_STORY_CHAPTERS.filter((ch) => isChapterUnlocked(ch, progress)).length,
    [progress],
  );
  const hiddenUnlockedCount = useMemo(
    () => HIDDEN_STORY_CHAPTERS.filter((ch) => isChapterUnlocked(ch, progress)).length,
    [progress],
  );

  const routeOptions = useMemo(
    () => [
      {
        value: 'xiaoyu' as const,
        label: '小屿线',
        badge: `${xiaoyuUnlockedCount}/${XIAOYU_STORY_CHAPTERS.length}`,
      },
      {
        value: 'eri' as const,
        label: '绘里线',
        badge: `${eriUnlockedCount}/${ERI_STORY_CHAPTERS.length}`,
      },
      {
        value: 'hidden' as const,
        label: '隐藏短篇',
        badge: `${hiddenUnlockedCount}/${HIDDEN_STORY_CHAPTERS.length}`,
      },
    ],
    [xiaoyuUnlockedCount, eriUnlockedCount, hiddenUnlockedCount],
  );

  const routeChapters = useMemo(() => {
    if (routeTab === 'eri') return ERI_STORY_CHAPTERS;
    if (routeTab === 'hidden') return HIDDEN_STORY_CHAPTERS;
    return XIAOYU_STORY_CHAPTERS;
  }, [routeTab]);

  const featuredUnreadId = useMemo(
    () =>
      routeChapters.find((ch) => isChapterUnlocked(ch, progress) && !readSet.has(ch.id))?.id ??
      null,
    [routeChapters, progress, readSet],
  );

  const handleOpenChapter = (ch: StoryChapter) => {
    if (!isChapterUnlocked(ch, progress)) return;
    setActiveChapterId(ch.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="里程碑路线与双线 Lo-Fi 故事集"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-sm"
    >
      <Surface
        level="dialog"
        className="cs-panel-enter w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="flex items-center justify-between px-5 py-3.5 border-b border-edge">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeChapter ? (
              <Button
                variant="outline"
                size="xs"
                leading={ArrowLeft}
                onClick={() => setActiveChapterId(null)}
              >
                章节目录
              </Button>
            ) : (
              <BookHeart className="w-4 h-4 shrink-0 text-accent-ink" strokeWidth={1.75} />
            )}
            <h2 className="font-serif text-[15px] font-medium tracking-wider truncate text-ink">
              {activeChapter
                ? activeChapter.title
                : `双线故事集与百时里程碑（共 ${ALL_STORY_CHAPTERS.length} 话）`}
            </h2>
          </div>

          <IconButton icon={X} label="关闭故事面板" size="sm" onClick={onClose} />
        </header>

        {activeChapter ? (
          <StoryChapterReader
            chapter={activeChapter}
            alreadyRead={readSet.has(activeChapter.id)}
            savedChoices={progress.storyChoices?.[activeChapter.id] ?? {}}
            onPickChoice={(lineIdx, choiceIdx) =>
              void recordStoryChoice(activeChapter.id, lineIdx, choiceIdx)
            }
            onComplete={() => void markChapterRead(activeChapter.id)}
            onBackToList={() => setActiveChapterId(null)}
          />
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* 0h -> 100h Milestone Roadmap Card */}
            <section className="rounded-card border border-edge bg-bg/75 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium bg-accent text-accent-on">
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                    {post100h.reached100h
                      ? post100h.title
                      : `${milestoneNext.current.hoursLabel} · ${milestoneNext.current.rewards.badgeTitle ?? milestoneNext.current.title}`}
                  </span>
                  {!gentleNoNumber && (
                    <>
                      <span className="rounded-full border border-edge px-2.5 py-0.5 text-[11px] font-mono tabular-nums text-ink bg-surface/80">
                        有效专注 {formatFocusHoursCompact(progress.verifiedFocusSec ?? 0)}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-muted">
                        Lv.{effectiveLevel} · {progress.bondExp} EXP
                      </span>
                    </>
                  )}
                </div>

                <span className="text-[11px] text-muted">
                  {gentleNoNumber
                    ? '番茄钟可更温和高效地推进窗前记忆'
                    : `已完成 ${progress.completedPomodoros} 轮目标 · 番茄钟享 1.5× 里程碑加速`}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="h-2 rounded-full overflow-hidden bg-line/65">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-accent"
                    // keep: dynamic — next milestone progress width
                    style={{
                      width: `${Math.max(
                        3,
                        Math.round(
                          (post100h.reached100h ? post100h.ratio : milestoneNext.ratio) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                  <span>
                    {milestoneNext.next
                      ? gentleNoNumber
                        ? `正在前往「${milestoneNext.next.title}」，按自己的步调慢慢推进就好`
                        : `距离 ${milestoneNext.next.hoursLabel}「${milestoneNext.next.title}」还差 ${formatRemainingCountdown(milestoneNext.remainingSec)}（约 ${milestoneNext.remainingPomodoros} 颗番茄）`
                      : gentleNoNumber
                        ? `已走完百时主线，正在书写「${post100h.title}」的窗前日常`
                        : `已达成 100h 全程里程碑 · 距 ${post100h.nextTargetHours}h（${post100h.title}）还差 ${formatRemainingCountdown(post100h.remainingSec)}`}
                  </span>
                  {milestoneNext.rewardPreview.length > 0 && !spoilerShield && (
                    <span className="text-accent-ink">
                      下阶解锁：{milestoneNext.rewardPreview.slice(0, 2).join(' · ')}
                    </span>
                  )}
                </div>
              </div>

              {/* 11-Node 0h -> 100h Visual Roadmap Strip */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 pt-0.5">
                {MILESTONE_TRACK.map((m) => {
                  const reached =
                    unlockedMilestoneSet.has(m.id) ||
                    (progress.verifiedFocusSec ?? 0) >= m.thresholdSec;
                  const isNext = milestoneNext.next?.id === m.id;
                  const rewardSummary = describeMilestoneRewards(m.rewards).join(' / ');
                  return (
                    <div
                      key={m.id}
                      className={cn(
                        'shrink-0 min-w-[3.7rem] rounded-ctl border px-2 py-1.5 text-center transition-colors',
                        reached
                          ? 'border-accent/70 bg-selected opacity-100'
                          : isNext
                            ? 'border-accent/45 bg-surface/90 opacity-95'
                            : 'border-edge bg-transparent opacity-60',
                      )}
                      title={`${m.hoursLabel} ${m.title}${rewardSummary ? `：${rewardSummary}` : ''}`}
                    >
                      <div className="font-mono text-[11px] font-medium text-ink">
                        {m.hoursLabel}
                      </div>
                      <div className="text-[9.5px] truncate mt-0.5 text-muted">
                        {m.title.slice(0, 4)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Dual-Line + Hidden Route Switcher */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SegmentedControl
                  value={routeTab}
                  onChange={setRouteTab}
                  options={routeOptions}
                  variant="groove"
                  size="sm"
                  aria-label="选择故事路线"
                />
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted">
                    {routeTab === 'xiaoyu'
                      ? '田园暖灯 · 四季书房长线（10 话）'
                      : routeTab === 'eri'
                        ? '都市电影 · 冷静剪辑长线（10 话）'
                        : '专注仪式触发 · 特别收录（4 话）'}
                  </span>
                  <Button
                    variant={spoilerShield ? 'tonal' : 'ghost'}
                    size="xs"
                    leading={spoilerShield ? EyeOff : Eye}
                    onClick={() => updateSpaceSettings({ storySpoilerShield: !spoilerShield })}
                    title="开启后将遮蔽未解锁章节的标题、CG 标记与奖励剧透"
                  >
                    {spoilerShield ? '防剧透中' : '防剧透'}
                  </Button>
                </div>
              </div>

              <div className="space-y-2.5">
                {routeChapters.map((ch) => {
                  const unlocked = isChapterUnlocked(ch, progress);
                  const isRead = readSet.has(ch.id);
                  const isFeatured = ch.id === featuredUnreadId;
                  const hideSpoilers = spoilerShield && !unlocked;
                  const displayTitle = hideSpoilers
                    ? ch.isHidden
                      ? `隐藏短篇 ${ch.order - 100} · 尚未揭晓的记忆`
                      : `第 ${ch.order} 话 · 尚未揭晓的窗前篇章`
                    : ch.title;
                  return (
                    <div
                      key={ch.id}
                      className={cn(
                        'rounded-card border p-4 flex items-center justify-between gap-4 transition-colors bg-bg/75',
                        unlocked ? 'border-edge opacity-100' : 'border-edge/70 opacity-75',
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink">{displayTitle}</span>
                          {ch.cgImage && !hideSpoilers && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-accent/45 px-2 py-0.5 text-[10px] bg-selected text-accent-ink">
                              <ImageIcon className="w-2.5 h-2.5" strokeWidth={1.75} />
                              含专属 CG
                            </span>
                          )}
                          {unlocked ? (
                            isRead ? (
                              <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] bg-groove text-muted">
                                <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} />
                                已读
                              </span>
                            ) : (
                              <span className="rounded-full px-2 py-0.5 text-[10px] font-medium bg-accent text-accent-on">
                                新解锁
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] bg-groove text-muted">
                              <Lock className="w-3 h-3" strokeWidth={1.75} />
                              {getChapterLockLabel(ch)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-muted">
                          {unlocked ? ch.subtitle : getChapterLockHint(ch)}
                        </p>
                        {ch.rewardText && (
                          <div className="text-[11px] text-accent-ink">
                            附带奖励：{hideSpoilers ? '解锁后揭晓' : ch.rewardText}
                          </div>
                        )}
                      </div>

                      {unlocked ? (
                        <Button
                          variant={isFeatured ? 'primary' : isRead ? 'outline' : 'tonal'}
                          size="sm"
                          leading={BookOpen}
                          onClick={() => handleOpenChapter(ch)}
                          className="shrink-0"
                        >
                          {isRead ? '重温' : '阅读'}
                        </Button>
                      ) : (
                        <div className="shrink-0 rounded-ctl border border-edge px-3 py-1.5 text-xs text-muted">
                          未解锁
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </Surface>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ADV Story Chapter Reader                                            */
/* ------------------------------------------------------------------ */

interface StoryChapterReaderProps {
  chapter: StoryChapter;
  alreadyRead: boolean;
  savedChoices: Record<number, number>;
  onPickChoice: (baseLineIdx: number, choiceIdx: number) => void;
  onComplete: () => void;
  onBackToList: () => void;
}

interface TimelineNode {
  line: StoryLine;
  baseLineIdx: number;
  isReply: boolean;
  choiceIdx?: number;
  replyIdx?: number;
}

const MOOD_LABELS: Record<StoryMood, string> = {
  tea: '捧茶轻聊',
  smile: '温柔微笑',
  calm: '窗边沉思',
  cool: '从容对视',
  think: '静静思索',
  night: '深夜守灯',
};

function getSpeakerBadgeStyle(speaker: StorySpeaker): string {
  if (speaker === '小屿' || speaker === '绘里') {
    return 'bg-selected text-accent-ink';
  }
  return 'bg-groove text-muted';
}

function mapStoryMoodToEmotion(mood?: StoryMood): VoiceEmotion {
  if (mood === 'smile' || mood === 'tea') return 'warm';
  if (mood === 'cool') return 'cool';
  if (mood === 'night') return 'whisper';
  return 'calm';
}

function isInteractiveFocusedElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (el as HTMLElement).isContentEditable === true;
}

function StoryChapterReader({
  chapter,
  alreadyRead,
  savedChoices,
  onPickChoice,
  onComplete,
  onBackToList,
}: StoryChapterReaderProps) {
  const voiceSettings = useSpaceStore((s) => s.settings.voice);
  const [lineIndex, setLineIndex] = useState(0);
  const [pickedChoices, setPickedChoices] = useState<Record<number, number>>({});
  const [revealedChars, setRevealedChars] = useState(0);
  const [cgFailed, setCgFailed] = useState(false);
  const [narrationEnabled, setNarrationEnabled] = useState(
    () => voiceSettings.enabled && voiceSettings.provider !== 'off',
  );
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());
  const [narrationSettled, setNarrationSettled] = useState(false);

  useEffect(() => {
    setLineIndex(0);
    setPickedChoices({});
    setRevealedChars(0);
    setCgFailed(false);
    setHistoryOpen(false);
  }, [chapter.id]);

  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  const timeline = useMemo<TimelineNode[]>(() => {
    const out: TimelineNode[] = [];
    chapter.lines.forEach((line, baseLineIdx) => {
      out.push({ line, baseLineIdx, isReply: false });
      const chosenIdx = pickedChoices[baseLineIdx];
      if (chosenIdx !== undefined && line.choices?.[chosenIdx]) {
        line.choices[chosenIdx]!.replyLines.forEach((reply, replyIdx) => {
          out.push({ line: reply, baseLineIdx, isReply: true, choiceIdx: chosenIdx, replyIdx });
        });
      }
    });
    return out;
  }, [chapter.lines, pickedChoices]);

  const currentNode = timeline[lineIndex] ?? timeline[timeline.length - 1]!;
  const currentLine = currentNode.line;
  const isTyping = revealedChars < currentLine.text.length;
  const isLastLine = lineIndex >= timeline.length - 1;
  const waitingForChoice =
    !isTyping &&
    !currentNode.isReply &&
    Boolean(currentLine.choices && currentLine.choices.length > 0) &&
    pickedChoices[currentNode.baseLineIdx] === undefined;

  const effectiveVoiceProvider =
    voiceSettings.provider === 'off' ? ('offline-pack' as const) : voiceSettings.provider;
  const skipOfflineNarratorVoice =
    effectiveVoiceProvider === 'offline-pack' && currentLine.speaker === '旁白';

  useEffect(() => {
    setRevealedChars(0);
    setNarrationSettled(false);
  }, [lineIndex, chapter.id]);

  useEffect(() => {
    if (revealedChars >= currentLine.text.length) return;
    const id = window.setTimeout(() => {
      setRevealedChars((c) => Math.min(currentLine.text.length, c + 2));
    }, 24);
    return () => window.clearTimeout(id);
  }, [revealedChars, currentLine.text]);

  useEffect(() => {
    if (!narrationEnabled || skipOfflineNarratorVoice) {
      voiceEngine.stop();
      setNarrationSettled(true);
      return;
    }

    let cancelled = false;
    setNarrationSettled(false);

    const speakerPackId: CompanionPackId =
      currentLine.speaker === '绘里'
        ? 'eri'
        : currentLine.speaker === '小屿'
          ? 'xiaoyu'
          : chapter.packId === 'eri'
            ? 'eri'
            : 'xiaoyu';

    const effectiveVoice = {
      ...voiceSettings,
      enabled: true,
      provider: effectiveVoiceProvider,
      rate:
        currentLine.speaker === '旁白'
          ? Math.max(0.75, Number((voiceSettings.rate - 0.03).toFixed(2)))
          : voiceSettings.rate,
    };

    const storyClip = {
      packId: chapter.packId === 'eri' ? ('eri' as const) : ('xiaoyu' as const),
      chapterId: chapter.id,
      lineIndex: currentNode.baseLineIdx,
      ...(currentNode.isReply &&
      typeof currentNode.choiceIdx === 'number' &&
      typeof currentNode.replyIdx === 'number'
        ? { choiceIndex: currentNode.choiceIdx, replyIndex: currentNode.replyIdx }
        : {}),
    };

    void voiceEngine
      .speak(currentLine.text, effectiveVoice, {
        force: true,
        allowBrowserFallback: effectiveVoice.provider === 'browser',
        packId: speakerPackId,
        emotion: mapStoryMoodToEmotion(currentLine.mood),
        storyClip,
      })
      .finally(() => {
        if (!cancelled) {
          setNarrationSettled(true);
        }
      });

    return () => {
      cancelled = true;
      voiceEngine.stop();
    };
  }, [
    narrationEnabled,
    skipOfflineNarratorVoice,
    effectiveVoiceProvider,
    currentLine.text,
    currentLine.speaker,
    currentLine.mood,
    currentNode.baseLineIdx,
    currentNode.isReply,
    currentNode.choiceIdx,
    currentNode.replyIdx,
    chapter.id,
    chapter.packId,
    voiceSettings,
  ]);

  useEffect(() => {
    return () => {
      voiceEngine.stop();
    };
  }, []);

  const handleAdvance = useCallback(() => {
    if (isTyping) {
      setRevealedChars(currentLine.text.length);
      return;
    }
    if (waitingForChoice) return;
    if (isLastLine) {
      onComplete();
      onBackToList();
      return;
    }
    setLineIndex((i) => Math.min(timeline.length - 1, i + 1));
  }, [
    isTyping,
    currentLine.text.length,
    waitingForChoice,
    isLastLine,
    onComplete,
    onBackToList,
    timeline.length,
  ]);

  // Auto-advance once typing & optional narration both settle cleanly
  useEffect(() => {
    if (!autoAdvance || isTyping || waitingForChoice || isLastLine || historyOpen) return;
    if (narrationEnabled && (!narrationSettled || voiceRuntime.speaking || voiceRuntime.loading)) {
      return;
    }
    const delayMs = narrationEnabled && !skipOfflineNarratorVoice ? 1100 : 2500;
    const id = window.setTimeout(() => {
      setLineIndex((i) => Math.min(timeline.length - 1, i + 1));
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [
    autoAdvance,
    isTyping,
    waitingForChoice,
    isLastLine,
    historyOpen,
    narrationEnabled,
    narrationSettled,
    skipOfflineNarratorVoice,
    voiceRuntime.speaking,
    voiceRuntime.loading,
    timeline.length,
    lineIndex,
  ]);

  const handlePickChoice = (choice: StoryChoiceOption, choiceIdx: number) => {
    void choice;
    setPickedChoices((prev) => ({
      ...prev,
      [currentNode.baseLineIdx]: choiceIdx,
    }));
    onPickChoice(currentNode.baseLineIdx, choiceIdx);
    setLineIndex((i) => i + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && historyOpen) {
        e.preventDefault();
        setHistoryOpen(false);
        return;
      }
      if (historyOpen) return;
      if (isInteractiveFocusedElement(document.activeElement)) return;
      if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleAdvance();
      } else if (e.key === 'ArrowLeft' && lineIndex > 0) {
        e.preventDefault();
        setLineIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAdvance, lineIndex, historyOpen]);

  const visibleText = currentLine.text.slice(0, revealedChars);
  const moodLabel = MOOD_LABELS[currentLine.mood ?? 'calm'] ?? '窗边沉思';

  const sceneKey = chapter.sceneBg && chapter.sceneBg !== 'none' ? chapter.sceneBg : 'window-rain';
  const chapterBg = SCENE_BANNER_PATHS[sceneKey] ?? '/art/scenes/window-rain.webp';

  const showCg = Boolean(chapter.cgImage) && !cgFailed;
  const xiaoyuPortraitSrc =
    currentLine.mood === 'tea' || currentLine.mood === 'smile'
      ? '/art/companion/desk-break.webp'
      : '/art/companion/desk-focus.webp';
  const eriPortraitSrc =
    currentLine.mood === 'tea' || currentLine.mood === 'smile'
      ? '/art/pet/eri/break.webp'
      : currentLine.mood === 'cool' || currentLine.mood === 'think'
        ? '/art/pet/eri/glasses.webp'
        : '/art/pet/eri/focus.webp';

  const chapterCode = chapter.isHidden
    ? `HIDDEN · ${String(chapter.order - 100).padStart(2, '0')}`
    : `${chapter.packId === 'eri' ? 'ERI' : 'XIAOYU'} · CH.${String(chapter.order).padStart(2, '0')}`;

  const readerToolbar = (
    <div className="flex items-center gap-1.5">
      <Button
        variant={historyOpen ? 'tonal' : 'outline'}
        size="xs"
        leading={History}
        onClick={() => setHistoryOpen((v) => !v)}
        className="rounded-full bg-surface/90 backdrop-blur-md"
        title="查看本章已读对话历史"
      >
        回看
      </Button>
      <Button
        variant={autoAdvance ? 'tonal' : 'outline'}
        size="xs"
        leading={Play}
        onClick={() => setAutoAdvance((v) => !v)}
        className="rounded-full bg-surface/90 backdrop-blur-md"
        title="开启后将在每句显示/朗读完毕后自动翻页"
      >
        {autoAdvance ? '自动中' : '自动'}
      </Button>
      <Button
        variant={narrationEnabled ? 'tonal' : 'outline'}
        size="xs"
        leading={narrationEnabled ? Volume2 : VolumeX}
        loading={narrationEnabled && voiceRuntime.loading}
        onClick={() => setNarrationEnabled((v) => !v)}
        className="rounded-full bg-surface/90 backdrop-blur-md"
        title={
          effectiveVoiceProvider === 'offline-pack'
            ? '内置离线语音已覆盖全部角色对白，旁白行保持静默阅读'
            : '开启后将压低背景 Lo-Fi 音量并用 AI 语音朗读当前剧情'
        }
      >
        {narrationEnabled
          ? voiceRuntime.loading
            ? '合成中...'
            : skipOfflineNarratorVoice
              ? '旁白静默'
              : effectiveVoiceProvider === 'offline-pack'
                ? '角色配音中'
                : 'AI 朗读中'
          : effectiveVoiceProvider === 'offline-pack'
            ? '开启角色配音'
            : 'AI 轻声朗读'}
      </Button>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col justify-between p-5 gap-4 overflow-y-auto">
      {/* CG Artwork Showcase OR Atmospheric ADV Stage Banner */}
      {showCg && chapter.cgImage ? (
        <div className="relative rounded-card border border-accent/55 bg-bg overflow-hidden">
          <div className="relative aspect-[16/9] max-h-[20rem] w-full overflow-hidden bg-bg">
            <img
              src={chapter.cgImage}
              alt={chapter.title}
              onError={() => setCgFailed(true)}
              className="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-20"
              style={{
                background:
                  'linear-gradient(180deg, transparent 0%, rgb(var(--cs-surface) / 0.88) 100%)',
              }}
            />
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-edge bg-surface/90 px-2.5 py-1 text-[10.5px] font-mono font-medium text-accent-ink backdrop-blur-md">
                <ImageIcon className="w-3 h-3" strokeWidth={1.75} />
                {chapterCode} · 纪念 CG
              </span>
              {readerToolbar}
            </div>

            <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="truncate text-ink font-medium">{chapter.subtitle}</span>
              <span className="shrink-0 font-mono text-muted">
                {lineIndex + 1} / {timeline.length}
                {alreadyRead ? ' · 已读' : ''}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative rounded-card border border-edge bg-bg p-5 flex flex-col justify-between min-h-[12.5rem] overflow-hidden">
          <img
            src={chapterBg}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(110deg, rgb(var(--cs-surface) / 0.9) 0%, rgb(var(--cs-surface) / 0.62) 55%, rgb(var(--cs-surface) / 0.25) 100%)',
            }}
          />
          {currentLine.speaker === '小屿' && (
            <img
              src={xiaoyuPortraitSrc}
              alt="小屿"
              className="pointer-events-none hidden sm:block absolute right-2 bottom-0 h-[118%] w-auto object-contain object-bottom opacity-95 drop-shadow-md"
            />
          )}
          {currentLine.speaker === '绘里' && (
            <img
              src={eriPortraitSrc}
              alt="绘里"
              className="pointer-events-none hidden sm:block absolute right-4 bottom-0 h-[96%] w-auto object-contain object-bottom opacity-95 drop-shadow-md"
            />
          )}

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 max-w-md">
              <div className="text-[11px] font-mono font-medium text-accent-ink">
                {chapterCode} · {moodLabel}
              </div>
              <div className="text-xs text-ink">{chapter.subtitle}</div>
            </div>
            {readerToolbar}
          </div>

          <div className="relative z-10 mt-8 flex items-center gap-3 text-[11px] text-muted">
            <span>
              进度 {lineIndex + 1} / {timeline.length}
            </span>
            {alreadyRead && <span>· 已完成初次阅读</span>}
          </div>
        </div>
      )}

      {/* Dialogue History Drawer */}
      {historyOpen && (
        <div className="rounded-card border border-edge bg-surface/95 p-3.5 space-y-2 max-h-48 overflow-y-auto">
          <div className="flex items-center justify-between text-[11px] text-muted pb-1 border-b border-edge">
            <span>本章对话回看（共 {lineIndex + 1} 句）</span>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-accent-ink hover:underline"
            >
              收起
            </button>
          </div>
          {timeline.slice(0, lineIndex + 1).map((node, idx) => (
            <div key={`${node.baseLineIdx}-${idx}`} className="text-xs leading-relaxed">
              <span
                className={cn(
                  'inline-block rounded-full px-2 py-0.5 text-[10px] mr-1.5 font-medium',
                  getSpeakerBadgeStyle(node.line.speaker),
                )}
              >
                {node.line.speaker}
              </span>
              <span className="text-ink/90">{node.line.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Choices (when applicable) */}
      {waitingForChoice && currentLine.choices && (
        <div className="flex flex-wrap gap-2">
          {currentLine.choices.map((choice, idx) => {
            const wasPreviouslyPicked = savedChoices[currentNode.baseLineIdx] === idx;
            return (
              <Button
                key={choice.label}
                variant={wasPreviouslyPicked ? 'primary' : 'tonal'}
                size="sm"
                onClick={() => handlePickChoice(choice, idx)}
              >
                {choice.label}
                {wasPreviouslyPicked && (
                  <span className="ml-1 text-[10px] opacity-80">（曾选）</span>
                )}
              </Button>
            );
          })}
        </div>
      )}

      {/* ADV Dialogue Box */}
      <div
        onClick={handleAdvance}
        className={cn(
          'rounded-card border p-5 cursor-pointer transition-colors bg-bg/75',
          currentLine.speaker !== '旁白' ? 'border-accent/65' : 'border-edge',
        )}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                getSpeakerBadgeStyle(currentLine.speaker),
              )}
            >
              {currentLine.speaker}
            </span>
            {currentLine.speaker !== '旁白' && (
              <span className="text-[10.5px] text-muted">{moodLabel}</span>
            )}
          </div>
          <span className="text-[11px] text-muted">
            {isTyping
              ? '点击显示全文'
              : waitingForChoice
                ? '请选择回应'
                : isLastLine
                  ? '点击完成本章'
                  : '点击继续 →'}
          </span>
        </div>

        <p className="font-serif text-[15px] leading-[1.82] tracking-[0.02em] min-h-[3.8rem] text-ink">
          {visibleText}
        </p>

        <div className="mt-3 flex items-center justify-between pt-2 border-t border-edge">
          <Button
            variant="ghost"
            size="xs"
            disabled={lineIndex === 0}
            onClick={(e) => {
              e.stopPropagation();
              setLineIndex((i) => Math.max(0, i - 1));
            }}
          >
            上一句
          </Button>

          <Button
            variant="primary"
            size="xs"
            trailing={!isLastLine ? ChevronRight : undefined}
            disabled={waitingForChoice}
            onClick={(e) => {
              e.stopPropagation();
              handleAdvance();
            }}
          >
            {isTyping ? '跳过打字' : isLastLine ? '收起本章' : '下一句'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default StoryModal;
