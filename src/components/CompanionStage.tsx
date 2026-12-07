import { useCallback, useEffect, useRef, useState } from 'react';
import { Coffee, MessageCircle, RefreshCw, X } from 'lucide-react';
import {
  COMPANION_NAME,
  pickBreakDialogue,
  pickContextualChat,
  type CompanionDialogue,
  type DialogueChoice,
} from '../config/companionDialogues';
import type { ThemePalette } from '../config/themes';
import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  DeskLampMode,
  SpaceTheme,
  TimerMode,
} from '../types';

type VisualPose = 'focus' | 'break' | 'doze';

const POSE_ART: Record<VisualPose, string> = {
  focus: '/art/companion/desk-focus.webp',
  break: '/art/companion/desk-break.webp',
  doze: '/art/companion/desk-doze.webp',
};

interface CompanionStageProps {
  visible: boolean;
  palette: ThemePalette;
  theme: SpaceTheme;
  presetId: AmbiencePresetId;
  sceneId: BuiltinBackgroundId;
  deskLampMode: DeskLampMode;
  musicPlaying: boolean;
  isIdle: boolean;
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerPhase: 'focus' | 'break';
  /** External ephemeral dialogue (e.g., focus start or To-Do completion) */
  whisperEvent: CompanionDialogue | null;
  onToggleLamp: (nextLit: boolean) => void;
  onBreakReply?: () => void;
}

function resolveLampLit(
  mode: DeskLampMode,
  theme: SpaceTheme,
  sceneId: BuiltinBackgroundId,
): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  const hour = new Date().getHours();
  return (
    theme === 'dusk' ||
    theme === 'night' ||
    sceneId === 'starlit-horizon' ||
    sceneId === 'hearth-cabin' ||
    hour >= 19 ||
    hour < 6
  );
}

export function CompanionStage({
  visible,
  palette,
  theme,
  presetId,
  sceneId,
  deskLampMode,
  musicPlaying,
  isIdle,
  timerMode,
  timerStatus,
  timerPhase,
  whisperEvent,
  onToggleLamp,
  onBreakReply,
}: CompanionStageProps) {
  const [activeBubble, setActiveBubble] = useState<CompanionDialogue | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [bubbleSticky, setBubbleSticky] = useState(false);

  const lastTopicIdRef = useRef<string | null>(null);
  const prevBreakActiveRef = useRef(false);
  const rewardedThisBreakRef = useRef(false);
  const bubbleAutoHideRef = useRef<number | null>(null);

  const isBreakActive =
    timerMode === 'pomodoro' &&
    timerPhase === 'break' &&
    (timerStatus === 'running' || timerStatus === 'paused');

  const isDoze = isIdle && timerStatus !== 'running' && !isBreakActive;
  const pose: VisualPose = isBreakActive ? 'break' : isDoze ? 'doze' : 'focus';
  const lampLit = resolveLampLit(deskLampMode, theme, sceneId);

  const clearAutoHide = useCallback(() => {
    if (bubbleAutoHideRef.current !== null) {
      window.clearTimeout(bubbleAutoHideRef.current);
      bubbleAutoHideRef.current = null;
    }
  }, []);

  const showBubble = useCallback(
    (dialogue: CompanionDialogue, sticky: boolean, autoHideMs = 6000) => {
      clearAutoHide();
      lastTopicIdRef.current = dialogue.id;
      setActiveBubble(dialogue);
      setReplyText(null);
      setBubbleSticky(sticky);
      if (!sticky) {
        bubbleAutoHideRef.current = window.setTimeout(() => {
          setActiveBubble(null);
          setReplyText(null);
        }, autoHideMs);
      }
    },
    [clearAutoHide],
  );

  // Automatically pop a warm break dialogue when entering Pomodoro break phase
  useEffect(() => {
    if (!visible) return;
    const wasBreak = prevBreakActiveRef.current;
    prevBreakActiveRef.current = isBreakActive;

    if (!wasBreak && isBreakActive) {
      rewardedThisBreakRef.current = false;
      const topic = pickBreakDialogue(lastTopicIdRef.current);
      showBubble(topic, true);
    } else if (wasBreak && !isBreakActive) {
      rewardedThisBreakRef.current = false;
      clearAutoHide();
      setActiveBubble(null);
      setReplyText(null);
    }
  }, [visible, isBreakActive, showBubble, clearAutoHide]);

  // Surface external whisper events (focus start / To-Do completed)
  useEffect(() => {
    if (!visible || !whisperEvent) return;
    showBubble(whisperEvent, false, 4800);
  }, [visible, whisperEvent, showBubble]);

  useEffect(() => {
    return () => {
      clearAutoHide();
    };
  }, [clearAutoHide]);

  const handleOpenChat = useCallback(() => {
    if (isBreakActive) {
      const next = pickBreakDialogue(lastTopicIdRef.current);
      showBubble(next, true);
      return;
    }
    const topic = pickContextualChat({
      theme,
      presetId,
      sceneId,
      musicPlaying,
      excludeId: lastTopicIdRef.current,
    });
    showBubble(topic, false, 12_000);
  }, [isBreakActive, theme, presetId, sceneId, musicPlaying, showBubble]);

  const handleChooseReply = (choice: DialogueChoice) => {
    if (!choice.reply) {
      handleOpenChat();
      return;
    }
    setReplyText(choice.reply);
    if (isBreakActive && !rewardedThisBreakRef.current) {
      rewardedThisBreakRef.current = true;
      onBreakReply?.();
    }
    clearAutoHide();
    bubbleAutoHideRef.current = window.setTimeout(() => {
      setActiveBubble(null);
      setReplyText(null);
    }, 6500);
  };

  if (!visible) return null;

  const companionFilter =
    theme === 'night'
      ? lampLit
        ? 'brightness(0.88) saturate(0.95) drop-shadow(0 8px 24px rgba(0,0,0,0.45))'
        : 'brightness(0.76) saturate(0.88) drop-shadow(0 8px 24px rgba(0,0,0,0.5))'
      : theme === 'dusk'
        ? lampLit
          ? 'brightness(0.96) drop-shadow(0 8px 22px rgba(0,0,0,0.35))'
          : 'brightness(0.86) drop-shadow(0 8px 22px rgba(0,0,0,0.4))'
        : 'drop-shadow(0 6px 18px rgba(35,28,22,0.2))';

  return (
    <section
      aria-label="窗前陪伴舞台"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 z-[10] pointer-events-none flex flex-col items-center w-[min(62vw,480px)] lg:w-[min(64vw,690px)]"
    >
      {/* Light Dialogue Bubble (Break topics, chats & whispers) */}
      {activeBubble && (
        <div
          role="status"
          aria-live="polite"
          className="cs-panel-enter pointer-events-auto relative mb-[-3.2rem] sm:mb-[-4.2rem] z-20 w-full max-w-[20.5rem] rounded-2xl border px-4 py-3 text-xs shadow-xl backdrop-blur-xl"
          style={{
            backgroundColor: `${palette.surface}f2`,
            borderColor: isBreakActive ? palette.accent : palette.border,
            color: palette.ink,
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium">
              {isBreakActive ? (
                <Coffee className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              ) : (
                <MessageCircle className="w-3.5 h-3.5" style={{ color: palette.accent }} />
              )}
              <span>{COMPANION_NAME}</span>
              <span className="opacity-40">·</span>
              <span style={{ color: palette.muted }}>{activeBubble.tag}</span>
            </div>

            <div className="flex items-center gap-0.5">
              {(bubbleSticky || !activeBubble.choices) && (
                <button
                  type="button"
                  onClick={handleOpenChat}
                  className="p-1 rounded-md opacity-60 hover:opacity-100 hover:bg-black/5 transition-all"
                  title="换个话题"
                  aria-label="换个话题"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  clearAutoHide();
                  setActiveBubble(null);
                  setReplyText(null);
                }}
                className="p-1 rounded-md opacity-60 hover:opacity-100 hover:bg-black/5 transition-all"
                title="收起对话"
                aria-label="收起对话"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          <p className="text-[12.5px] leading-relaxed">
            {replyText ?? activeBubble.text}
          </p>

          {!replyText && activeBubble.choices && activeBubble.choices.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {activeBubble.choices.map((choice) => (
                <button
                  key={choice.label}
                  type="button"
                  onClick={() => handleChooseReply(choice)}
                  className="rounded-full border px-2.5 py-1 text-[11px] transition-colors hover:bg-black/5"
                  style={{
                    borderColor: palette.accent,
                    color: palette.ink,
                    backgroundColor: `${palette.accent}14`,
                  }}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          )}

          {/* Subtle downward tail */}
          <div
            aria-hidden="true"
            className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 border-r border-b"
            style={{
              backgroundColor: palette.surface,
              borderColor: isBreakActive ? palette.accent : palette.border,
            }}
          />
        </div>
      )}

      {/* Ghibli Layered Desk + Companion Stage */}
      <div className="relative w-full aspect-[1024/571] max-h-[54vh] select-none">
        {/* Warm Desk Lamp Radial Light Halo */}
        <div
          aria-hidden="true"
          className="absolute left-[10%] top-[24%] w-[44%] h-[68%] rounded-full pointer-events-none transition-opacity duration-700"
          style={{
            opacity: lampLit ? 1 : 0,
            background:
              'radial-gradient(circle at 46% 52%, rgba(255, 224, 152, 0.42) 0%, rgba(240, 178, 92, 0.16) 44%, transparent 72%)',
            mixBlendMode: 'screen',
          }}
        />

        {/* Subtle music floating notes when Lo-Fi plays */}
        {musicPlaying && (
          <div aria-hidden="true" className="pointer-events-none">
            <span
              className="cs-note-float absolute left-[63%] top-[22%] text-sm font-medium"
              style={{ color: palette.accent, animationDelay: '0s' }}
            >
              ♪
            </span>
            <span
              className="cs-note-float absolute left-[66%] top-[27%] text-xs font-medium"
              style={{ color: palette.accent, animationDelay: '1.8s' }}
            >
              ♫
            </span>
          </div>
        )}

        {/* Crossfading Studio Ghibli Poses */}
        <div
          className="relative w-full h-full cs-breathe"
          style={{ filter: companionFilter, transition: 'filter 500ms ease' }}
        >
          {(['focus', 'break', 'doze'] as VisualPose[]).map((key) => (
            <img
              key={key}
              src={POSE_ART[key]}
              alt={key === pose ? '书桌前的陪伴伙伴小屿' : ''}
              aria-hidden={key !== pose}
              draggable={false}
              className={`absolute inset-0 w-full h-full object-contain object-bottom transition-opacity duration-500 ${
                key === pose ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}
        </div>

        {/* Interactive Hit Regions */}
        <button
          type="button"
          onClick={() => onToggleLamp(!lampLit)}
          title={lampLit ? '点击关闭台灯' : '点击打开台灯'}
          aria-label={lampLit ? '关闭书桌台灯' : '打开书桌台灯'}
          className="pointer-events-auto absolute left-[18%] top-[44%] w-[16%] h-[42%] rounded-2xl cursor-pointer bg-transparent hover:bg-amber-200/5 transition-colors focus:outline-none"
        />

        <button
          type="button"
          onClick={handleOpenChat}
          title="和小屿聊两句"
          aria-label="和小屿聊两句"
          className="pointer-events-auto absolute left-[36%] top-[22%] w-[28%] h-[61%] rounded-3xl cursor-pointer bg-transparent focus:outline-none"
        />

        <button
          type="button"
          onClick={handleOpenChat}
          title="翻一页笔记"
          aria-label="翻一页笔记"
          className="pointer-events-auto absolute left-[38%] top-[83%] w-[24%] h-[11%] rounded-xl cursor-pointer bg-transparent focus:outline-none"
        />
      </div>
    </section>
  );
}
