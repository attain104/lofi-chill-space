import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookHeart,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Lock,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BOND_LEVELS,
  computeBondLevel,
  getNextBondLevel,
  STORY_CHAPTERS,
  type StoryChapter,
  type StoryChoiceOption,
  type StoryLine,
} from '../config/companionStory';
import type { ThemePalette } from '../config/themes';
import { voiceEngine, type VoiceRuntimeState } from '../engines/voiceEngine';
import { useBondStore, useSpaceStore } from '../store';
import { Button, cn, IconButton, Surface } from './ui';

interface StoryModalProps {
  palette: ThemePalette;
  initialChapterId?: string | null;
  onClose: () => void;
}

export function StoryModal({ palette, initialChapterId = null, onClose }: StoryModalProps) {
  void palette;
  const progress = useBondStore((s) => s.progress);
  const markChapterRead = useBondStore((s) => s.markChapterRead);

  const [activeChapterId, setActiveChapterId] = useState<string | null>(initialChapterId);

  useEffect(() => {
    setActiveChapterId(initialChapterId);
  }, [initialChapterId]);

  const activeChapter = useMemo(
    () => STORY_CHAPTERS.find((c) => c.id === activeChapterId) ?? null,
    [activeChapterId],
  );

  const levelSpec = computeBondLevel(progress.bondExp);
  const nextSpec = getNextBondLevel(levelSpec.level);
  const readSet = useMemo(() => new Set(progress.readChapters ?? []), [progress.readChapters]);

  const featuredUnreadId = useMemo(
    () =>
      STORY_CHAPTERS.find(
        (ch) => progress.bondLevel >= ch.unlockLevel && !readSet.has(ch.id),
      )?.id ?? null,
    [progress.bondLevel, readSet],
  );

  const expProgressRatio = useMemo(() => {
    if (!nextSpec) return 1;
    const span = Math.max(1, nextSpec.minExp - levelSpec.minExp);
    return Math.min(1, Math.max(0, (progress.bondExp - levelSpec.minExp) / span));
  }, [progress.bondExp, levelSpec.minExp, nextSpec]);

  const handleOpenChapter = (ch: StoryChapter) => {
    if (progress.bondLevel < ch.unlockLevel) return;
    setActiveChapterId(ch.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="羁绊等级与 Lo-Fi 故事章节"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-sm"
    >
      <Surface
        level="dialog"
        className="cs-panel-enter w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden"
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
              {activeChapter ? activeChapter.title : '羁绊与 Lo-Fi 故事集'}
            </h2>
          </div>

          <IconButton icon={X} label="关闭故事面板" size="sm" onClick={onClose} />
        </header>

        {activeChapter ? (
          <StoryChapterReader
            chapter={activeChapter}
            alreadyRead={readSet.has(activeChapter.id)}
            onComplete={() => void markChapterRead(activeChapter.id)}
            onBackToList={() => setActiveChapterId(null)}
          />
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Bond Progress Card */}
            <section className="rounded-card border border-edge bg-bg/75 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium bg-accent text-accent-on">
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Lv.{levelSpec.level} · {levelSpec.title}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-muted">
                    羁绊经验 {progress.bondExp} EXP
                  </span>
                </div>

                <span className="text-xs text-muted">
                  已完成 {progress.completedPomodoros} 轮目标 · 每分钟陪伴 +1 EXP / 完成番茄 +15~38 EXP
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="h-2 rounded-full overflow-hidden bg-line/65">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-accent"
                    // keep: dynamic — EXP ratio bar width
                    style={{ width: `${Math.round(expProgressRatio * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>
                    {nextSpec
                      ? `距离 Lv.${nextSpec.level}「${nextSpec.title}」还需 ${Math.max(0, nextSpec.minExp - progress.bondExp)} EXP`
                      : '已达成最高羁绊等级，感谢长久相伴'}
                  </span>
                  {nextSpec && (
                    <span className="text-accent-ink">下级解锁：{nextSpec.rewardLabel}</span>
                  )}
                </div>
              </div>

              {/* Level Milestones Strip */}
              <div className="grid grid-cols-5 gap-1.5 pt-1">
                {BOND_LEVELS.map((lv) => {
                  const reached = levelSpec.level >= lv.level;
                  return (
                    <div
                      key={lv.level}
                      className={cn(
                        'rounded-ctl border px-2 py-1.5 text-center transition-colors',
                        reached
                          ? 'border-accent/70 bg-selected opacity-100'
                          : 'border-edge bg-transparent opacity-65',
                      )}
                      title={`Lv.${lv.level} ${lv.title} (${lv.minExp} EXP): ${lv.rewardLabel}`}
                    >
                      <div className="font-mono text-[11px] font-medium text-ink">
                        Lv.{lv.level}
                      </div>
                      <div className="text-[10px] truncate mt-0.5 text-muted">{lv.title}</div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Chapters List */}
            <section className="space-y-2.5">
              <div className="text-xs font-medium text-muted">
                Lo-Fi 故事章节（共 {STORY_CHAPTERS.length} 话）
              </div>
              <div className="space-y-2.5">
                {STORY_CHAPTERS.map((ch) => {
                  const unlocked = progress.bondLevel >= ch.unlockLevel;
                  const isRead = readSet.has(ch.id);
                  const isFeatured = ch.id === featuredUnreadId;
                  return (
                    <div
                      key={ch.id}
                      className={cn(
                        'rounded-card border p-4 flex items-center justify-between gap-4 transition-colors bg-bg/75',
                        unlocked ? 'border-edge opacity-100' : 'border-edge/70 opacity-70',
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink">{ch.title}</span>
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
                              Lv.{ch.unlockLevel} 解锁
                            </span>
                          )}
                        </div>
                        <p className="text-xs truncate text-muted">
                          {unlocked ? ch.subtitle : `达成 Lv.${ch.unlockLevel} 后开启这一段窗前故事`}
                        </p>
                        {ch.rewardText && (
                          <div className="text-[11px] text-accent-ink">
                            附带奖励：{ch.rewardText}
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
  onComplete: () => void;
  onBackToList: () => void;
}

function StoryChapterReader({
  chapter,
  alreadyRead,
  onComplete,
  onBackToList,
}: StoryChapterReaderProps) {
  const voiceSettings = useSpaceStore((s) => s.settings.voice);
  const [lineIndex, setLineIndex] = useState(0);
  const [injectedLines, setInjectedLines] = useState<StoryLine[]>([]);
  const [revealedChars, setRevealedChars] = useState(0);
  const [narrationEnabled, setNarrationEnabled] = useState(
    () => voiceSettings.enabled && voiceSettings.provider !== 'off',
  );
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());

  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  const timeline = useMemo(() => {
    if (injectedLines.length === 0) return chapter.lines;
    const choiceLineIdx = chapter.lines.findIndex((l) => Boolean(l.choices?.length));
    if (choiceLineIdx < 0) return chapter.lines;
    return [
      ...chapter.lines.slice(0, choiceLineIdx + 1),
      ...injectedLines,
      ...chapter.lines.slice(choiceLineIdx + 1),
    ];
  }, [chapter.lines, injectedLines]);

  const currentLine = timeline[lineIndex] ?? timeline[timeline.length - 1]!;
  const isTyping = revealedChars < currentLine.text.length;
  const isLastLine = lineIndex >= timeline.length - 1;
  const waitingForChoice =
    !isTyping &&
    Boolean(currentLine.choices && currentLine.choices.length > 0) &&
    injectedLines.length === 0;

  useEffect(() => {
    setRevealedChars(0);
  }, [lineIndex, chapter.id]);

  useEffect(() => {
    if (revealedChars >= currentLine.text.length) return;
    const id = window.setTimeout(() => {
      setRevealedChars((c) => Math.min(currentLine.text.length, c + 2));
    }, 24);
    return () => window.clearTimeout(id);
  }, [revealedChars, currentLine.text]);

  useEffect(() => {
    if (!narrationEnabled) {
      voiceEngine.stop();
      return;
    }

    const effectiveVoice = {
      ...voiceSettings,
      enabled: true,
      provider: voiceSettings.provider === 'off' ? ('edge' as const) : voiceSettings.provider,
      rate:
        currentLine.speaker === '旁白'
          ? Math.max(0.75, Number((voiceSettings.rate - 0.03).toFixed(2)))
          : voiceSettings.rate,
    };

    void voiceEngine.speak(currentLine.text, effectiveVoice, {
      force: true,
      allowBrowserFallback: true,
    });

    return () => {
      voiceEngine.stop();
    };
  }, [narrationEnabled, currentLine.text, currentLine.speaker, voiceSettings]);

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

  const handlePickChoice = (choice: StoryChoiceOption) => {
    setInjectedLines(choice.replyLines);
    setLineIndex((i) => i + 1);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [handleAdvance, lineIndex]);

  const visibleText = currentLine.text.slice(0, revealedChars);
  const moodLabel =
    currentLine.mood === 'tea'
      ? '捧茶轻聊'
      : currentLine.mood === 'smile'
        ? '温柔微笑'
        : '窗边沉思';

  const chapterBg =
    chapter.order === 1
      ? '/art/scenes/window-rain.webp'
      : chapter.order === 2
        ? '/art/scenes/sakura-dusk.webp'
        : chapter.order === 3
          ? '/art/scenes/starlit-horizon.webp'
          : chapter.order === 4
            ? '/art/scenes/hearth-cabin.webp'
            : '/art/scenes/misty-hills.webp';

  const portraitSrc =
    currentLine.mood === 'tea' || currentLine.mood === 'smile'
      ? '/art/companion/desk-break.webp'
      : '/art/companion/desk-focus.webp';

  return (
    <div className="flex-1 flex flex-col justify-between p-5 gap-4 overflow-y-auto">
      {/* Atmospheric ADV Stage Banner */}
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
              'linear-gradient(110deg, rgb(var(--cs-surface) / 0.9) 0%, rgb(var(--cs-surface) / 0.6) 55%, rgb(var(--cs-surface) / 0.25) 100%)',
          }}
        />
        {currentLine.speaker === '小屿' && (
          <img
            src={portraitSrc}
            alt="小屿"
            className="pointer-events-none hidden sm:block absolute right-2 bottom-0 h-[118%] w-auto object-contain object-bottom opacity-95 drop-shadow-md"
          />
        )}

        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="space-y-0.5 max-w-md">
            <div className="text-[11px] font-mono font-medium text-accent-ink">
              CHAPTER 0{chapter.order} · {moodLabel}
            </div>
            <div className="text-xs text-ink">{chapter.subtitle}</div>
          </div>

          <Button
            variant={narrationEnabled ? 'tonal' : 'outline'}
            size="xs"
            leading={narrationEnabled ? Volume2 : VolumeX}
            loading={narrationEnabled && voiceRuntime.loading}
            onClick={() => setNarrationEnabled((v) => !v)}
            className="rounded-full backdrop-blur-md"
            title="开启后将压低背景 Lo-Fi 音量并用 AI 语音朗读当前剧情"
          >
            {narrationEnabled
              ? voiceRuntime.loading
                ? '合成语音中...'
                : 'AI 朗读中'
              : 'AI 轻声朗读'}
          </Button>
        </div>

        <div className="relative z-10 mt-8 flex items-center gap-3 text-[11px] text-muted">
          <span>
            进度 {lineIndex + 1} / {timeline.length}
          </span>
          {alreadyRead && <span>· 已完成初次阅读</span>}
        </div>
      </div>

      {/* Interactive Choices (when applicable) */}
      {waitingForChoice && currentLine.choices && (
        <div className="flex flex-wrap gap-2">
          {currentLine.choices.map((choice) => (
            <Button
              key={choice.label}
              variant="tonal"
              size="sm"
              onClick={() => handlePickChoice(choice)}
            >
              {choice.label}
            </Button>
          ))}
        </div>
      )}

      {/* ADV Dialogue Box */}
      <div
        onClick={handleAdvance}
        className={cn(
          'rounded-card border p-5 cursor-pointer transition-colors bg-bg/75',
          currentLine.speaker === '小屿' ? 'border-accent/65' : 'border-edge',
        )}
      >
        <div className="flex items-center justify-between mb-2">
          <span
            className={cn(
              'inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium',
              currentLine.speaker === '小屿'
                ? 'bg-selected text-accent-ink'
                : 'bg-groove text-muted',
            )}
          >
            {currentLine.speaker}
          </span>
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
