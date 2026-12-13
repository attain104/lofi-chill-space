import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookHeart,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Loader2,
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

interface StoryModalProps {
  palette: ThemePalette;
  initialChapterId?: string | null;
  onClose: () => void;
}

export function StoryModal({ palette, initialChapterId = null, onClose }: StoryModalProps) {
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
      <div
        className="cs-panel-enter cs-washi-card w-full max-w-3xl max-h-[86vh] rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: palette.surface,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        {/* Header */}
        <header
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: palette.border }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {activeChapter ? (
              <button
                type="button"
                onClick={() => setActiveChapterId(null)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs hover:bg-black/5 transition-colors"
                style={{ borderColor: palette.border }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                章节目录
              </button>
            ) : (
              <BookHeart className="w-4 h-4 shrink-0" style={{ color: palette.accent }} />
            )}
            <h2 className="font-serif text-[15px] font-medium tracking-wider truncate">
              {activeChapter ? activeChapter.title : '羁绊与 Lo-Fi 故事集'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg opacity-65 hover:opacity-100"
            aria-label="关闭故事面板"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {activeChapter ? (
          <StoryChapterReader
            chapter={activeChapter}
            palette={palette}
            alreadyRead={readSet.has(activeChapter.id)}
            onComplete={() => void markChapterRead(activeChapter.id)}
            onBackToList={() => setActiveChapterId(null)}
          />
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Bond Progress Card */}
            <section
              className="rounded-2xl border p-4 space-y-3"
              style={{ borderColor: palette.border, backgroundColor: palette.bg }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-white"
                    style={{ backgroundColor: palette.accent }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Lv.{levelSpec.level} · {levelSpec.title}
                  </span>
                  <span className="text-xs font-mono tabular-nums" style={{ color: palette.muted }}>
                    羁绊经验 {progress.bondExp} EXP
                  </span>
                </div>

                <span className="text-xs" style={{ color: palette.muted }}>
                  已完成 {progress.completedPomodoros} 轮目标 · 每分钟陪伴 +1 EXP / 完成番茄 +15~38 EXP
                </span>
              </div>

              <div className="space-y-1.5">
                <div
                  className="h-2 rounded-full overflow-hidden"
                  style={{ backgroundColor: palette.border }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.round(expProgressRatio * 100)}%`,
                      backgroundColor: palette.accent,
                    }}
                  />
                </div>
                <div
                  className="flex items-center justify-between text-[11px]"
                  style={{ color: palette.muted }}
                >
                  <span>
                    {nextSpec
                      ? `距离 Lv.${nextSpec.level}「${nextSpec.title}」还需 ${Math.max(0, nextSpec.minExp - progress.bondExp)} EXP`
                      : '已达成最高羁绊等级，感谢长久相伴'}
                  </span>
                  {nextSpec && (
                    <span style={{ color: palette.accent }}>下级解锁：{nextSpec.rewardLabel}</span>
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
                      className="rounded-xl border px-2 py-1.5 text-center"
                      style={{
                        borderColor: reached ? palette.accent : palette.border,
                        backgroundColor: reached ? `${palette.accent}14` : 'transparent',
                        opacity: reached ? 1 : 0.65,
                      }}
                      title={`Lv.${lv.level} ${lv.title} (${lv.minExp} EXP): ${lv.rewardLabel}`}
                    >
                      <div className="font-mono text-[11px] font-medium">Lv.{lv.level}</div>
                      <div className="text-[10px] truncate mt-0.5" style={{ color: palette.muted }}>
                        {lv.title}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Chapters List */}
            <section className="space-y-2.5">
              <div className="text-xs font-medium" style={{ color: palette.muted }}>
                Lo-Fi 故事章节（共 {STORY_CHAPTERS.length} 话）
              </div>
              <div className="space-y-2.5">
                {STORY_CHAPTERS.map((ch) => {
                  const unlocked = progress.bondLevel >= ch.unlockLevel;
                  const isRead = readSet.has(ch.id);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-2xl border p-4 flex items-center justify-between gap-4 transition-colors"
                      style={{
                        borderColor: unlocked ? palette.border : `${palette.border}99`,
                        backgroundColor: palette.bg,
                        opacity: unlocked ? 1 : 0.7,
                      }}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{ch.title}</span>
                          {unlocked ? (
                            isRead ? (
                              <span
                                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px]"
                                style={{ backgroundColor: `${palette.border}77`, color: palette.muted }}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                已读
                              </span>
                            ) : (
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
                                style={{ backgroundColor: palette.accent }}
                              >
                                新解锁
                              </span>
                            )
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px]"
                              style={{ backgroundColor: `${palette.border}66`, color: palette.muted }}
                            >
                              <Lock className="w-3 h-3" />
                              Lv.{ch.unlockLevel} 解锁
                            </span>
                          )}
                        </div>
                        <p className="text-xs truncate" style={{ color: palette.muted }}>
                          {unlocked ? ch.subtitle : `达成 Lv.${ch.unlockLevel} 后开启这一段窗前故事`}
                        </p>
                        {ch.rewardText && (
                          <div className="text-[11px]" style={{ color: palette.accent }}>
                            附带奖励：{ch.rewardText}
                          </div>
                        )}
                      </div>

                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => handleOpenChapter(ch)}
                          className="shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
                          style={{ backgroundColor: palette.accent }}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          {isRead ? '重温' : '阅读'}
                        </button>
                      ) : (
                        <div
                          className="shrink-0 rounded-xl border px-3 py-2 text-xs"
                          style={{ borderColor: palette.border, color: palette.muted }}
                        >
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
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ADV Story Chapter Reader                                            */
/* ------------------------------------------------------------------ */

interface StoryChapterReaderProps {
  chapter: StoryChapter;
  palette: ThemePalette;
  alreadyRead: boolean;
  onComplete: () => void;
  onBackToList: () => void;
}

function StoryChapterReader({
  chapter,
  palette,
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
    // Inject choice replies right after the line that holds choices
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

  // Typewriter reveal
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

  // AI Voice narration with local cache + smooth Audio Ducking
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

  // Ensure AI speech & Audio Ducking always reset cleanly on unmount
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
  }, [isTyping, currentLine.text.length, waitingForChoice, isLastLine, onComplete, onBackToList, timeline.length]);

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
      <div
        className="relative rounded-2xl border p-5 flex flex-col justify-between min-h-[12.5rem] overflow-hidden"
        style={{
          borderColor: palette.border,
          backgroundColor: palette.bg,
        }}
      >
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
            background: `linear-gradient(110deg, ${palette.surface}e6 0%, ${palette.surface}99 55%, ${palette.surface}40 100%)`,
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
            <div className="text-[11px] font-mono font-medium" style={{ color: palette.accent }}>
              CHAPTER 0{chapter.order} · {moodLabel}
            </div>
            <div className="text-xs" style={{ color: palette.ink }}>
              {chapter.subtitle}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setNarrationEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] backdrop-blur-md transition-colors hover:bg-black/5"
            style={{
              backgroundColor: `${palette.surface}cc`,
              borderColor: narrationEnabled ? palette.accent : palette.border,
              color: narrationEnabled ? palette.accent : palette.ink,
            }}
            title="开启后将压低背景 Lo-Fi 音量并用 AI 语音朗读当前剧情"
          >
            {narrationEnabled && voiceRuntime.loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : narrationEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            {narrationEnabled
              ? voiceRuntime.loading
                ? '合成语音中...'
                : 'AI 朗读中'
              : 'AI 轻声朗读'}
          </button>
        </div>

        <div className="relative z-10 mt-8 flex items-center gap-3 text-[11px]" style={{ color: palette.muted }}>
          <span>进度 {lineIndex + 1} / {timeline.length}</span>
          {alreadyRead && <span>· 已完成初次阅读</span>}
        </div>
      </div>

      {/* Interactive Choices (when applicable) */}
      {waitingForChoice && currentLine.choices && (
        <div className="flex flex-wrap gap-2">
          {currentLine.choices.map((choice) => (
            <button
              key={choice.label}
              type="button"
              onClick={() => handlePickChoice(choice)}
              className="rounded-xl border px-4 py-2 text-xs font-medium transition-colors hover:bg-black/5"
              style={{
                borderColor: palette.accent,
                backgroundColor: `${palette.accent}16`,
                color: palette.ink,
              }}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}

      {/* ADV Dialogue Box */}
      <div
        onClick={handleAdvance}
        className="rounded-2xl border p-5 cursor-pointer transition-colors"
        style={{
          borderColor: currentLine.speaker === '小屿' ? palette.accent : palette.border,
          backgroundColor: palette.bg,
        }}
      >
        <div className="flex items-center justify-between mb-2">
          <span
            className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor:
                currentLine.speaker === '小屿' ? `${palette.accent}24` : `${palette.border}80`,
              color: currentLine.speaker === '小屿' ? palette.accent : palette.muted,
            }}
          >
            {currentLine.speaker}
          </span>
          <span className="text-[11px]" style={{ color: palette.muted }}>
            {isTyping ? '点击显示全文' : waitingForChoice ? '请选择回应' : isLastLine ? '点击完成本章' : '点击继续 →'}
          </span>
        </div>

        <p className="font-serif text-[15px] leading-[1.82] tracking-[0.02em] min-h-[3.8rem]">
          {visibleText}
        </p>

        <div className="mt-3 flex items-center justify-between pt-2 border-t" style={{ borderColor: palette.border }}>
          <button
            type="button"
            disabled={lineIndex === 0}
            onClick={(e) => {
              e.stopPropagation();
              setLineIndex((i) => Math.max(0, i - 1));
            }}
            className="text-xs disabled:opacity-35 hover:opacity-80"
            style={{ color: palette.muted }}
          >
            上一句
          </button>

          <button
            type="button"
            disabled={waitingForChoice}
            onClick={(e) => {
              e.stopPropagation();
              handleAdvance();
            }}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-medium text-white disabled:opacity-40"
            style={{ backgroundColor: palette.accent }}
          >
            {isTyping ? '跳过打字' : isLastLine ? '收起本章' : '下一句'}
            {!isLastLine && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
}

export default StoryModal;
