import { useCallback, useEffect, useRef, useState } from 'react';
import {
  pickBreakDialogue,
  pickContextualChat,
  pickMemoryEchoDialogue,
  type CompanionDialogue,
  type DialogueChoice,
} from '../../config/companionDialogues';
import type { AiDialogueTrigger } from '../../engines/aiDialogueEngine';
import type { RigExpressionId, RigMotionType } from '../../engines/companionRigTypes';
import { pluginHost } from '../../engines/pluginHost';
import {
  voiceEngine,
  type BubbleClipRef,
  type VoiceRuntimeState,
} from '../../engines/voiceEngine';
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
  todayPomodoros?: number;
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
  todayPomodoros = 0,
  weatherLabel = null,
  whisperEvent,
  onTriggerMotion,
  onAiExpression,
  onBreakReply,
}: UseCompanionDialogueOptions) {
  const [activeBubble, setActiveBubble] = useState<CompanionDialogue | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [replyChoiceIdx, setReplyChoiceIdx] = useState<number | null>(null);
  const [bubbleSticky, setBubbleSticky] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());

  const voiceSettings = useSpaceStore((s) => s.settings.voice);
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;

  const aiSettings = useSpaceStore((s) => s.settings.ai);
  const aiSettingsRef = useRef(aiSettings);
  aiSettingsRef.current = aiSettings;

  const lastTopicIdRef = useRef<string | null>(null);
  const lastHandledWhisperIdRef = useRef<string | null>(null);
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

  const cancelPendingAi = useCallback(() => {
    aiRequestSeqRef.current += 1;
    setAiThinking(false);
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
        voiceMode?: 'default' | 'force' | 'silent';
        emotion?: VoiceEmotion;
        dialogueClip?: BubbleClipRef;
      },
    ) => {
      const vs = voiceSettingsRef.current;
      const shouldUseVoice =
        options.voiceMode === 'silent'
          ? false
          : Boolean(options.force) ||
            (vs.enabled &&
              vs.provider !== 'off' &&
              (vs.autoSpeakBubbles || options.voiceMode === 'force'));
      const resolvedEmotion: VoiceEmotion =
        options.emotion ?? (packId === 'eri' ? 'cool' : 'warm');

      pluginHost.emit('companion:speak', {
        packId,
        text,
        emotion: resolvedEmotion,
      });

      clearSpeakTimer();

      const effectiveSettings =
        options.force && vs.provider === 'off'
          ? { ...vs, enabled: true, provider: 'offline-pack' as const }
          : vs;
      const canPlayOfflineOrOnline =
        effectiveSettings.provider !== 'offline-pack' || Boolean(options.dialogueClip);

      if (shouldUseVoice && canPlayOfflineOrOnline) {
        if (!options.sticky) {
          clearAutoHide();
          // Long safety cap (60s) prevents multi-sentence streaming speech from hiding mid-sentence;
          // onEnd still closes the bubble cleanly 2.8s after speech finishes.
          bubbleAutoHideRef.current = window.setTimeout(() => {
            setActiveBubble(null);
            setReplyText(null);
            onAiExpression?.(null);
          }, Math.max(options.autoHideMs, 60_000));
        }

        void voiceEngine
          .speak(text, effectiveSettings, {
            force: Boolean(options.force || options.voiceMode === 'force'),
            packId,
            emotion: resolvedEmotion,
            dialogueClip: options.dialogueClip,
            allowBrowserFallback: effectiveSettings.provider === 'browser',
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
            // If playback was skipped (missing offline clip) or blocked, still animate lips softly
            // and restore normal auto-hide duration instead of waiting for the 60s safety cap.
            if (!res.ok) {
              pulseSpeaking(Math.min(3400, Math.max(1600, text.length * 65)));
              if (!options.sticky) {
                clearAutoHide();
                bubbleAutoHideRef.current = window.setTimeout(() => {
                  setActiveBubble(null);
                  setReplyText(null);
                  onAiExpression?.(null);
                }, options.autoHideMs);
              }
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

  const resolveBuiltInDialogueClip = useCallback(
    (
      dialogue: Pick<CompanionDialogue, 'id' | 'audioClipId'>,
      replyChoiceIndex?: number,
    ): BubbleClipRef | undefined => {
      const explicitClipId = dialogue.audioClipId?.trim();
      if (explicitClipId) {
        return {
          packId: packId === 'eri' ? 'eri' : 'xiaoyu',
          dialogueId: explicitClipId,
          ...(typeof replyChoiceIndex === 'number' ? { replyChoiceIndex } : {}),
        };
      }
      const dialogueId = dialogue.id;
      // Only built-in static desk dialogues / break prompts / memory echoes have offline Route D clips
      if (
        !dialogueId ||
        dialogueId.startsWith('ai-') ||
        dialogueId.startsWith('prop-') ||
        dialogueId.startsWith('plugin-') ||
        dialogueId.startsWith('snooze-') ||
        dialogueId.startsWith('focus-') ||
        dialogueId.startsWith('eri-focus-') ||
        dialogueId.startsWith('todo-') ||
        dialogueId.startsWith('eri-todo-') ||
        dialogueId.startsWith('return-') ||
        dialogueId.startsWith('xy-return-') ||
        dialogueId.startsWith('eri-return-') ||
        dialogueId.startsWith('schedule-')
      ) {
        return undefined;
      }
      return {
        packId: packId === 'eri' ? 'eri' : 'xiaoyu',
        dialogueId,
        ...(typeof replyChoiceIndex === 'number' ? { replyChoiceIndex } : {}),
      };
    },
    [packId],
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
      setReplyChoiceIdx(null);
      setBubbleSticky(sticky);
      speakBubbleLine(dialogue.text, {
        sticky,
        autoHideMs,
        voiceMode: dialogue.voiceMode,
        emotion,
        dialogueClip: resolveBuiltInDialogueClip(dialogue),
      });
    },
    [clearAutoHide, speakBubbleLine, resolveBuiltInDialogueClip],
  );

  const tryAiDialogue = useCallback(
    async (
      trigger: AiDialogueTrigger,
      fallback: (reason?: string) => CompanionDialogue,
      sticky: boolean,
      autoHideMs: number,
      userMessage?: string,
    ) => {
      const ai = aiSettingsRef.current;
      const shouldUseAi =
        Boolean(ai?.enabled) &&
        (Boolean(userMessage) ||
          trigger === 'chat' ||
          (trigger === 'break' && ai?.autoTriggerOnBreak !== false) ||
          (trigger === 'focus-complete' && ai?.autoTriggerOnFocusComplete !== false));

      if (!shouldUseAi) {
        onAiExpression?.(null);
        showBubble(fallback(), sticky, autoHideMs);
        return;
      }

      const seq = ++aiRequestSeqRef.current;
      setAiThinking(true);
      const prod = useProductivityStore.getState();
      const bond = useBondStore.getState().progress;
      const activeTodoTitle = prod.activeTodoId
        ? (prod.todos.find((t) => t.id === prod.activeTodoId)?.title ?? null)
        : null;

      try {
        const { aiDialogueEngine, classifyAiRequestError } = await import(
          '../../engines/aiDialogueEngine'
        );
        const res = await aiDialogueEngine.generateDialogue(
          {
            packId,
            trigger,
            localHour: new Date().getHours(),
            theme,
            sceneId,
            weatherLabel,
            activeTodoTitle,
            todayPomodoros,
            bondLevel: bond.bondLevel,
            ...(userMessage ? { userMessage } : {}),
          },
          ai,
        );

        if (seq !== aiRequestSeqRef.current) return;

        if (res.ok) {
          onAiExpression?.(res.dialogue.expression);
          onTriggerMotion(res.dialogue.motion);
          const aiBubble: CompanionDialogue = {
            id: `ai-${Date.now()}`,
            tag:
              res.dialogue.tag ||
              (trigger === 'break'
                ? '小憩随聊'
                : trigger === 'focus-complete'
                  ? '本轮收获'
                  : 'AI 伴学'),
            text: res.dialogue.text,
            // Respect ai.speakReplies (defaults to false -> silent text-only unless user clicks speaker)
            voiceMode: ai?.speakReplies === true ? 'default' : 'silent',
          };
          showBubble(aiBubble, sticky, autoHideMs, res.dialogue.voiceEmotion);
          return;
        }

        onAiExpression?.(null);
        const classified = classifyAiRequestError(res.fallbackReason);
        const fallbackBubble = fallback(classified.message);
        if (userMessage) {
          showBubble(
            {
              ...fallbackBubble,
              fallbackHint: classified.message,
              needsAiConfig: classified.needsAiConfig,
            },
            sticky,
            autoHideMs,
          );
        } else {
          showBubble(fallbackBubble, sticky, autoHideMs);
        }
      } finally {
        if (seq === aiRequestSeqRef.current) {
          setAiThinking(false);
        }
      }
    },
    [packId, theme, sceneId, weatherLabel, todayPomodoros, onAiExpression, onTriggerMotion, showBubble],
  );

  // Immediately clear timers, stop voice, and reset bubble when companion becomes hidden
  useEffect(() => {
    if (!visible) {
      cancelPendingAi();
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
      setSpeaking(false);
      setActiveBubble(null);
      setReplyText(null);
      setReplyChoiceIdx(null);
      onAiExpression?.(null);
      lastHandledWhisperIdRef.current = null;
      prevBreakActiveRef.current = false;
      rewardedThisBreakRef.current = false;
    }
  }, [visible, cancelPendingAi, clearAutoHide, clearSpeakTimer, onAiExpression]);

  // Reset active bubble cleanly when switching companion persona
  const prevPackRef = useRef<CompanionPackId>(packId);
  useEffect(() => {
    if (prevPackRef.current !== packId) {
      prevPackRef.current = packId;
      cancelPendingAi();
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
      setSpeaking(false);
      setActiveBubble(null);
      setReplyText(null);
      setReplyChoiceIdx(null);
      onAiExpression?.(null);
      lastTopicIdRef.current = null;
      lastHandledWhisperIdRef.current = null;
    }
  }, [packId, cancelPendingAi, clearAutoHide, clearSpeakTimer, onAiExpression]);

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
      cancelPendingAi();
      clearAutoHide();
      setActiveBubble(null);
      setReplyText(null);
      setReplyChoiceIdx(null);
      onAiExpression?.(null);
    }
  }, [visible, isBreakActive, packId, tryAiDialogue, cancelPendingAi, clearAutoHide, onTriggerMotion, onAiExpression]);

  // Surface external whisper events (focus start / focus complete / To-Do completed / prop click / schedule)
  // Guard by whisperEvent.id so theme/scene/weather/pomodoro changes never replay an already-consumed whisper.
  useEffect(() => {
    if (!visible || !whisperEvent) return;
    if (lastHandledWhisperIdRef.current === whisperEvent.id) return;
    lastHandledWhisperIdRef.current = whisperEvent.id;
    if (
      whisperEvent.triggerKind === 'focus-complete' &&
      aiSettingsRef.current?.enabled &&
      aiSettingsRef.current?.autoTriggerOnFocusComplete !== false
    ) {
      void tryAiDialogue('focus-complete', () => whisperEvent, false, 7000);
      onTriggerMotion('nod');
      return;
    }
    // Invalidate any stale in-flight AI reply so it never overwrites a fresh schedule reminder or prop whisper
    cancelPendingAi();
    onAiExpression?.(null);
    const isSchedule = Boolean(whisperEvent.scheduleId);
    showBubble(whisperEvent, isSchedule, isSchedule ? 20_000 : 5600);
    onTriggerMotion('nod');
  }, [visible, whisperEvent, showBubble, tryAiDialogue, cancelPendingAi, onTriggerMotion, onAiExpression]);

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
      () => {
        if (Math.random() < 0.3) {
          const echo = pickMemoryEchoDialogue({
            packId,
            storyChoices: useBondStore.getState().progress.storyChoices,
            sceneId,
            excludeId: lastTopicIdRef.current,
          });
          if (echo) return echo;
        }
        return pickContextualChat({
          theme,
          presetId,
          sceneId,
          musicPlaying,
          packId,
          excludeId: lastTopicIdRef.current,
        });
      },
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
      const choiceIdx = activeBubble?.choices?.findIndex((c) => c.label === choice.label) ?? -1;
      setReplyText(choice.reply);
      setReplyChoiceIdx(choiceIdx >= 0 ? choiceIdx : null);
      onTriggerMotion('nod');
      if (isBreakActive && !rewardedThisBreakRef.current) {
        rewardedThisBreakRef.current = true;
        onBreakReply?.();
      }
      clearAutoHide();
      speakBubbleLine(choice.reply, {
        sticky: false,
        autoHideMs: 6500,
        dialogueClip:
          activeBubble && choiceIdx >= 0
            ? resolveBuiltInDialogueClip(activeBubble, choiceIdx)
            : undefined,
      });
    },
    [
      activeBubble,
      handleOpenChat,
      onTriggerMotion,
      isBreakActive,
      onBreakReply,
      clearAutoHide,
      speakBubbleLine,
      resolveBuiltInDialogueClip,
    ],
  );

  const handleSendUserMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;
      void tryAiDialogue(
        'chat',
        () => ({
          id: `ai-fallback-${Date.now()}`,
          tag: '离线回落',
          text:
            packId === 'eri'
              ? '刚才连线有点波动，稍后再试一次，或者检查一下设置里的中转站地址和 Key。'
              : '信号好像微微抖了一下，等会再聊或者去设置里检查一下 AI 接口配置哦。',
          voiceMode: 'silent',
        }),
        true,
        16_000,
        text,
      );
    },
    [packId, tryAiDialogue],
  );

  const handleToggleSpeak = useCallback(() => {
    if (!activeBubble) return;
    const line = replyText ?? activeBubble.text;
    if (voiceRuntime.speaking || voiceRuntime.loading) {
      voiceEngine.stop();
      setSpeaking(false);
    } else {
      const clip = resolveBuiltInDialogueClip(
        activeBubble,
        replyText !== null && replyChoiceIdx !== null ? replyChoiceIdx : undefined,
      );
      speakBubbleLine(line, {
        sticky: bubbleSticky,
        autoHideMs: 12_000,
        force: true,
        dialogueClip: clip,
      });
    }
  }, [
    activeBubble,
    replyText,
    replyChoiceIdx,
    voiceRuntime.speaking,
    voiceRuntime.loading,
    resolveBuiltInDialogueClip,
    speakBubbleLine,
    bubbleSticky,
  ]);

  const handleCloseBubble = useCallback(() => {
    cancelPendingAi();
    clearAutoHide();
    voiceEngine.stop();
    setSpeaking(false);
    setActiveBubble(null);
    setReplyText(null);
    setReplyChoiceIdx(null);
    onAiExpression?.(null);
  }, [cancelPendingAi, clearAutoHide, onAiExpression]);

  return {
    activeBubble,
    replyText,
    bubbleSticky,
    speaking,
    aiThinking,
    voiceRuntime,
    handleOpenChat,
    handleChooseReply,
    handleSendUserMessage,
    handleToggleSpeak,
    handleCloseBubble,
  };
}
