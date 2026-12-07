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
import { CompanionDeskSvg, type CompanionPose } from './CompanionDeskSvg';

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
  const [pageTurning, setPageTurning] = useState(false);
  const [activeBubble, setActiveBubble] = useState<CompanionDialogue | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [bubbleSticky, setBubbleSticky] = useState(false);

  const lastTopicIdRef = useRef<string | null>(null);
  const prevBreakActiveRef = useRef(false);
  const rewardedThisBreakRef = useRef(false);
  const pageTurnTimeoutRef = useRef<number | null>(null);
  const bubbleAutoHideRef = useRef<number | null>(null);

  const isBreakActive =
    timerMode === 'pomodoro' &&
    timerPhase === 'break' &&
    (timerStatus === 'running' || timerStatus === 'paused');

  const isDoze = isIdle && timerStatus !== 'running' && !isBreakActive;

  const pose: CompanionPose = isBreakActive
    ? 'break'
    : isDoze
      ? 'doze'
      : pageTurning
        ? 'page_turn'
        : 'focus';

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

  // Trigger page turn briefly
  const triggerPageTurn = useCallback(() => {
    if (isBreakActive || isDoze) return;
    if (pageTurnTimeoutRef.current !== null) {
      window.clearTimeout(pageTurnTimeoutRef.current);
    }
    setPageTurning(true);
    pageTurnTimeoutRef.current = window.setTimeout(() => {
      setPageTurning(false);
      pageTurnTimeoutRef.current = null;
    }, 3200);
  }, [isBreakActive, isDoze]);

  // Ambient periodic page turning every ~52s during focus
  useEffect(() => {
    if (!visible || isBreakActive || isDoze) return;
    const id = window.setInterval(() => {
      triggerPageTurn();
    }, 52_000);
    return () => window.clearInterval(id);
  }, [visible, isBreakActive, isDoze, triggerPageTurn]);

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
      if (pageTurnTimeoutRef.current !== null) {
        window.clearTimeout(pageTurnTimeoutRef.current);
      }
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
      // "换个话题聊聊"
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

  return (
    <section
      aria-label="窗前陪伴舞台"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 z-[10] pointer-events-none flex flex-col items-center w-[min(82vw,340px)] lg:w-[min(86vw,460px)]"
    >
      {/* Light Dialogue Bubble (Break topics, chats & whispers) */}
      {activeBubble && (
        <div
          role="status"
          aria-live="polite"
          className="cs-panel-enter pointer-events-auto relative mb-[-14px] w-full max-w-[20.5rem] rounded-2xl border px-4 py-3 text-xs shadow-lg backdrop-blur-xl"
          style={{
            backgroundColor: `${palette.surface}f0`,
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

      {/* Layered Character + Desk Stage */}
      <div className="w-full max-h-[44vh] flex items-end justify-center">
        <CompanionDeskSvg
          pose={pose}
          lampLit={lampLit}
          musicPlaying={musicPlaying}
          palette={palette}
          onCompanionClick={handleOpenChat}
          onLampClick={() => onToggleLamp(!lampLit)}
          onNotebookClick={() => {
            triggerPageTurn();
            handleOpenChat();
          }}
        />
      </div>
    </section>
  );
}
