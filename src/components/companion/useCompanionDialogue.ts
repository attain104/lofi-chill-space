import { useCallback, useEffect, useRef, useState } from 'react';
import {
  pickBreakDialogue,
  pickContextualChat,
  type CompanionDialogue,
  type DialogueChoice,
} from '../../config/companionDialogues';
import { aiDialogueEngine, type AiDialogueTrigger } from '../../engines/aiDialogueEngine';
import type { RigExpressionId, RigMotionType } from '../../engines/companionRigTypes';
import { pluginHost } from '../../engines/pluginHost';
import { voiceEngine, type VoiceRuntimeState } from '../../engines/voiceEngine';
import { useBondStore, useProductivityStore, useSpaceStore } from '../../store';
import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  CompanionPackId,
  SpaceTheme,
  VoiceEmotion,
} from '../../types';

interface UseCompanionDialogueOptions {
  visible: boolean;
  packId?: CompanionPackId;
  isBreakActive: boolean;
  theme: SpaceTheme;
  presetId: AmbiencePresetId;
  sceneId: BuiltinBackgroundId;
  musicPlaying: boolean;
  weatherLabel?: string | null;
  whisperEvent: CompanionDialogue | null;
  onTriggerMotion: (type: RigMotionType) => void;
  onAiExpression?: (expression: RigExpressionId | null) => void;
  onBreakReply?: () => void;
}

export function useCompanionDialogue({
  visible,
  packId = 'xiaoyu',
  isBreakActive,
  theme,
  presetId,
  sceneId,
  musicPlaying,
  weatherLabel = null,
  whisperEvent,
  onTriggerMotion,
  onAiExpression,
  onBreakReply,
}: UseCompanionDialogueOptions) {
  const [activeBubble, setActiveBubble] = useState<CompanionDialogue | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [bubbleSticky, setBubbleSticky] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());

  const voiceSettings = useSpaceStore((s) => s.settings.voice);
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;

  const aiSettings = useSpaceStore((s) => s.settings.ai);
  const aiSettingsRef = useRef(aiSettings);
  aiSettingsRef.current = aiSettings;

  const lastTopicIdRef = useRef<string | null>(null);
  const aiRequestSeqRef = useRef(0);
  const prevBreakActiveRef = useRef(false);
  const rewardedThisBreakRef = useRef(false);
  const bubbleAutoHideRef = useRef<number | null>(null);
  const speakTimerRef = useRef<number | null>(null);

  // Subscribe to AI voice engine runtime status (loading / speaking)
  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  const clearAutoHide = useCallback(() => {
    if (bubbleAutoHideRef.current !== null) {
      window.clearTimeout(bubbleAutoHideRef.current);
      bubbleAutoHideRef.current = null;
    }
  }, []);

  const clearSpeakTimer = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
  }, []);

  const pulseSpeaking = useCallback(
    (durationMs = 2300) => {
      clearSpeakTimer();
      setSpeaking(true);
      speakTimerRef.current = window.setTimeout(() => {
        setSpeaking(false);
        speakTimerRef.current = null;
      }, durationMs);
    },
    [clearSpeakTimer],
  );

  const speakBubbleLine = useCallback(
    (
      text: string,
      options: {
        sticky: boolean;
        autoHideMs: number;
        force?: boolean;
        emotion?: VoiceEmotion;
      },
    ) => {
      const vs = voiceSettingsRef.current;
      const shouldUseVoice =
        Boolean(options.force) || (vs.enabled && vs.autoSpeakBubbles && vs.provider !== 'off');
      const resolvedEmotion: VoiceEmotion =
        options.emotion ?? (packId === 'eri' ? 'cool' : 'warm');

      pluginHost.emit('companion:speak', {
        packId,
        text,
        emotion: resolvedEmotion,
      });

      clearSpeakTimer();

      if (shouldUseVoice) {
        const effectiveSettings =
          options.force && vs.provider === 'off'
            ? { ...vs, enabled: true, provider: 'edge' as const }
            : vs;

        if (!options.sticky) {
          clearAutoHide();
          bubbleAutoHideRef.current = window.setTimeout(() => {
            setActiveBubble(null);
            setReplyText(null);
            onAiExpression?.(null);
          }, Math.max(options.autoHideMs, 14_000));
        }

        void voiceEngine
          .speak(text, effectiveSettings, {
            force: options.force,
            packId,
            emotion: resolvedEmotion,
            allowBrowserFallback: true,
            onStart: () => setSpeaking(true),
            onEnd: () => {
              setSpeaking(false);
              if (!options.sticky) {
                clearAutoHide();
                bubbleAutoHideRef.current = window.setTimeout(() => {
                  setActiveBubble(null);
                  setReplyText(null);
                  onAiExpression?.(null);
                }, 2800);
              }
            },
          })
          .then((res) => {
            // If playback was blocked (e.g., before first click), still animate lips softly
            if (!res.ok && res.source !== 'skipped') {
              pulseSpeaking(Math.min(3400, Math.max(1600, text.length * 65)));
            }
          });
        return;
      }

      pulseSpeaking(Math.min(3400, Math.max(1600, text.length * 65)));
      if (!options.sticky) {
        bubbleAutoHideRef.current = window.setTimeout(() => {
          setActiveBubble(null);
          setReplyText(null);
          onAiExpression?.(null);
        }, options.autoHideMs);
      }
    },
    [clearAutoHide, clearSpeakTimer, pulseSpeaking, packId, onAiExpression],
  );

  const showBubble = useCallback(
    (
      dialogue: CompanionDialogue,
      sticky: boolean,
      autoHideMs = 6000,
      emotion?: VoiceEmotion,
    ) => {
      clearAutoHide();
      lastTopicIdRef.current = dialogue.id;
      setActiveBubble(dialogue);
      setReplyText(null);
      setBubbleSticky(sticky);
      speakBubbleLine(dialogue.text, { sticky, autoHideMs, emotion });
    },
    [clearAutoHide, speakBubbleLine],
  );

  const tryAiDialogue = useCallback(
    async (
      trigger: AiDialogueTrigger,
      fallback: () => CompanionDialogue,
      sticky: boolean,
      autoHideMs: number,
    ) => {
      const ai = aiSettingsRef.current;
      const shouldUseAi =
        Boolean(ai?.enabled) &&
        (trigger === 'chat' || (trigger === 'break' && ai?.autoTriggerOnBreak !== false));

      if (!shouldUseAi) {
        onAiExpression?.(null);
        showBubble(fallback(), sticky, autoHideMs);
        return;
      }

      const seq = ++aiRequestSeqRef.current;
      const prod = useProductivityStore.getState();
      const bond = useBondStore.getState().progress;
      const activeTodoTitle = prod.activeTodoId
        ? (prod.todos.find((t) => t.id === prod.activeTodoId)?.title ?? null)
        : null;

      const res = await aiDialogueEngine.generateDialogue(
        {
          packId,
          trigger,
          localHour: new Date().getHours(),
          theme,
          sceneId,
          weatherLabel,
          activeTodoTitle,
          todayPomodoros: bond.completedPomodoros,
          bondLevel: bond.bondLevel,
        },
        ai,
      );

      if (seq !== aiRequestSeqRef.current) return;

      if (res.ok) {
        onAiExpression?.(res.dialogue.expression);
        onTriggerMotion(res.dialogue.motion);
        const aiBubble: CompanionDialogue = {
          id: `ai-${Date.now()}`,
          tag: res.dialogue.tag || (trigger === 'break' ? '小憩随聊' : 'AI 伴学'),
          text: res.dialogue.text,
        };
        showBubble(aiBubble, sticky, autoHideMs, res.dialogue.voiceEmotion);
        return;
      }

      onAiExpression?.(null);
      showBubble(fallback(), sticky, autoHideMs);
    },
    [packId, theme, sceneId, weatherLabel, onAiExpression, onTriggerMotion, showBubble],
  );

  // Immediately clear timers, stop voice, and reset bubble when companion becomes hidden
  useEffect(() => {
    if (!visible) {
      aiRequestSeqRef.current += 1;
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
      setSpeaking(false);
      setActiveBubble(null);
      setReplyText(null);
      onAiExpression?.(null);
      prevBreakActiveRef.current = false;
      rewardedThisBreakRef.current = false;
    }
  }, [visible, clearAutoHide, clearSpeakTimer, onAiExpression]);

  // Reset active bubble cleanly when switching companion persona
  const prevPackRef = useRef<CompanionPackId>(packId);
  useEffect(() => {
    if (prevPackRef.current !== packId) {
      prevPackRef.current = packId;
      aiRequestSeqRef.current += 1;
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
      setSpeaking(false);
      setActiveBubble(null);
      setReplyText(null);
      onAiExpression?.(null);
      lastTopicIdRef.current = null;
    }
  }, [packId, clearAutoHide, clearSpeakTimer, onAiExpression]);

  // Automatically pop a warm break dialogue when entering Pomodoro break phase
  useEffect(() => {
    if (!visible) return;
    const wasBreak = prevBreakActiveRef.current;
    prevBreakActiveRef.current = isBreakActive;

    if (!wasBreak && isBreakActive) {
      rewardedThisBreakRef.current = false;
      void tryAiDialogue(
        'break',
        () => pickBreakDialogue(lastTopicIdRef.current, packId),
        true,
        12_000,
      );
      onTriggerMotion('nod');
    } else if (wasBreak && !isBreakActive) {
      rewardedThisBreakRef.current = false;
      clearAutoHide();
      setActiveBubble(null);
      setReplyText(null);
      onAiExpression?.(null);
    }
  }, [visible, isBreakActive, packId, tryAiDialogue, clearAutoHide, onTriggerMotion, onAiExpression]);

  // Surface external whisper events (focus start / To-Do completed / prop click / schedule)
  useEffect(() => {
    if (!visible || !whisperEvent) return;
    onAiExpression?.(null);
    showBubble(whisperEvent, false, 5200);
    onTriggerMotion('nod');
  }, [visible, whisperEvent, showBubble, onTriggerMotion, onAiExpression]);

  useEffect(() => {
    return () => {
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
    };
  }, [clearAutoHide, clearSpeakTimer]);

  const handleOpenChat = useCallback(() => {
    if (isBreakActive) {
      void tryAiDialogue(
        'break',
        () => pickBreakDialogue(lastTopicIdRef.current, packId),
        true,
        12_000,
      );
      return;
    }
    void tryAiDialogue(
      'chat',
      () =>
        pickContextualChat({
          theme,
          presetId,
          sceneId,
          musicPlaying,
          packId,
          excludeId: lastTopicIdRef.current,
        }),
      false,
      12_000,
    );
  }, [isBreakActive, theme, presetId, sceneId, musicPlaying, packId, tryAiDialogue]);

  const handleChooseReply = useCallback(
    (choice: DialogueChoice) => {
      if (!choice.reply) {
        handleOpenChat();
        return;
      }
      setReplyText(choice.reply);
      onTriggerMotion('nod');
      if (isBreakActive && !rewardedThisBreakRef.current) {
        rewardedThisBreakRef.current = true;
        onBreakReply?.();
      }
      clearAutoHide();
      speakBubbleLine(choice.reply, { sticky: false, autoHideMs: 6500 });
    },
    [handleOpenChat, onTriggerMotion, isBreakActive, onBreakReply, clearAutoHide, speakBubbleLine],
  );

  const handleToggleSpeak = useCallback(() => {
    if (!activeBubble) return;
    const line = replyText ?? activeBubble.text;
    if (voiceRuntime.speaking || voiceRuntime.loading) {
      voiceEngine.stop();
      setSpeaking(false);
    } else {
      speakBubbleLine(line, {
        sticky: bubbleSticky,
        autoHideMs: 12_000,
        force: true,
      });
    }
  }, [activeBubble, replyText, voiceRuntime.speaking, voiceRuntime.loading, speakBubbleLine, bubbleSticky]);

  const handleCloseBubble = useCallback(() => {
    aiRequestSeqRef.current += 1;
    clearAutoHide();
    voiceEngine.stop();
    setSpeaking(false);
    setActiveBubble(null);
    setReplyText(null);
    onAiExpression?.(null);
  }, [clearAutoHide, onAiExpression]);

  return {
    activeBubble,
    replyText,
    bubbleSticky,
    speaking,
    voiceRuntime,
    handleOpenChat,
    handleChooseReply,
    handleToggleSpeak,
    handleCloseBubble,
  };
}
