import { useCallback, useEffect, useRef, useState } from 'react';
import {
  pickBreakDialogue,
  pickContextualChat,
  type CompanionDialogue,
  type DialogueChoice,
} from '../../config/companionDialogues';
import { voiceEngine, type VoiceRuntimeState } from '../../engines/voiceEngine';
import { useSpaceStore } from '../../store';
import type { AmbiencePresetId, BuiltinBackgroundId, SpaceTheme } from '../../types';

interface UseCompanionDialogueOptions {
  visible: boolean;
  isBreakActive: boolean;
  theme: SpaceTheme;
  presetId: AmbiencePresetId;
  sceneId: BuiltinBackgroundId;
  musicPlaying: boolean;
  whisperEvent: CompanionDialogue | null;
  onTriggerMotion: (type: 'nod' | 'tilt' | 'hop' | 'breeze') => void;
  onBreakReply?: () => void;
}

export function useCompanionDialogue({
  visible,
  isBreakActive,
  theme,
  presetId,
  sceneId,
  musicPlaying,
  whisperEvent,
  onTriggerMotion,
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

  const lastTopicIdRef = useRef<string | null>(null);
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
    (text: string, options: { sticky: boolean; autoHideMs: number; force?: boolean }) => {
      const vs = voiceSettingsRef.current;
      const shouldUseVoice =
        Boolean(options.force) || (vs.enabled && vs.autoSpeakBubbles && vs.provider !== 'off');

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
          }, Math.max(options.autoHideMs, 14_000));
        }

        void voiceEngine
          .speak(text, effectiveSettings, {
            force: options.force,
            allowBrowserFallback: true,
            onStart: () => setSpeaking(true),
            onEnd: () => {
              setSpeaking(false);
              if (!options.sticky) {
                clearAutoHide();
                bubbleAutoHideRef.current = window.setTimeout(() => {
                  setActiveBubble(null);
                  setReplyText(null);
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
        }, options.autoHideMs);
      }
    },
    [clearAutoHide, clearSpeakTimer, pulseSpeaking],
  );

  const showBubble = useCallback(
    (dialogue: CompanionDialogue, sticky: boolean, autoHideMs = 6000) => {
      clearAutoHide();
      lastTopicIdRef.current = dialogue.id;
      setActiveBubble(dialogue);
      setReplyText(null);
      setBubbleSticky(sticky);
      speakBubbleLine(dialogue.text, { sticky, autoHideMs });
    },
    [clearAutoHide, speakBubbleLine],
  );

  // Immediately clear timers, stop voice, and reset bubble when companion becomes hidden
  useEffect(() => {
    if (!visible) {
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
      setSpeaking(false);
      setActiveBubble(null);
      setReplyText(null);
      prevBreakActiveRef.current = false;
      rewardedThisBreakRef.current = false;
    }
  }, [visible, clearAutoHide, clearSpeakTimer]);

  // Automatically pop a warm break dialogue when entering Pomodoro break phase
  useEffect(() => {
    if (!visible) return;
    const wasBreak = prevBreakActiveRef.current;
    prevBreakActiveRef.current = isBreakActive;

    if (!wasBreak && isBreakActive) {
      rewardedThisBreakRef.current = false;
      const topic = pickBreakDialogue(lastTopicIdRef.current);
      showBubble(topic, true);
      onTriggerMotion('nod');
    } else if (wasBreak && !isBreakActive) {
      rewardedThisBreakRef.current = false;
      clearAutoHide();
      setActiveBubble(null);
      setReplyText(null);
    }
  }, [visible, isBreakActive, showBubble, clearAutoHide, onTriggerMotion]);

  // Surface external whisper events (focus start / To-Do completed)
  useEffect(() => {
    if (!visible || !whisperEvent) return;
    showBubble(whisperEvent, false, 4800);
    onTriggerMotion('nod');
  }, [visible, whisperEvent, showBubble, onTriggerMotion]);

  useEffect(() => {
    return () => {
      clearAutoHide();
      clearSpeakTimer();
      voiceEngine.stop();
    };
  }, [clearAutoHide, clearSpeakTimer]);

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
    clearAutoHide();
    voiceEngine.stop();
    setSpeaking(false);
    setActiveBubble(null);
    setReplyText(null);
  }, [clearAutoHide]);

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
