import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coffee,
  Feather,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import {
  COMPANION_NAME,
  pickBreakDialogue,
  pickContextualChat,
  type CompanionDialogue,
  type DialogueChoice,
} from '../config/companionDialogues';
import type { ThemePalette } from '../config/themes';
import {
  preloadRigAssets,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../engines/companionRigEngine';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type RigDebugOverrides,
  type RigExpressionId,
  type RigHairstyleId,
  type RigPoseId,
} from '../engines/companionRigTypes';
import { voiceEngine, type VoiceRuntimeState } from '../engines/voiceEngine';
import { useSpaceStore } from '../store';
import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  DeskLampMode,
  SpaceTheme,
  TimerMode,
} from '../types';
import { CompanionRigCanvas, type RigHitTarget } from './CompanionRigCanvas';
import { RigDebugPanel } from './RigDebugPanel';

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

function readInitialRigDebugFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('rigDebug') === '1';
  } catch {
    return false;
  }
}

const HAIR_STORAGE_KEY = 'lofi-space-xiaoyu-hair';
const GLASSES_STORAGE_KEY = 'lofi-space-xiaoyu-glasses';

export const CompanionStage = memo(function CompanionStage({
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
  const [assets, setAssets] = useState<LoadedRigAssets>({ images: new Map(), ready: false });
  const [activeBubble, setActiveBubble] = useState<CompanionDialogue | null>(null);
  const [replyText, setReplyText] = useState<string | null>(null);
  const [bubbleSticky, setBubbleSticky] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceRuntime, setVoiceRuntime] = useState<VoiceRuntimeState>(() => voiceEngine.getState());
  const voiceSettings = useSpaceStore((s) => s.settings.voice);
  const voiceSettingsRef = useRef(voiceSettings);
  voiceSettingsRef.current = voiceSettings;

  // Modular companion customization (persisted locally)
  const [hairstyle, setHairstyle] = useState<RigHairstyleId>(() => {
    try {
      const saved = window.localStorage.getItem(HAIR_STORAGE_KEY);
      return saved === 'long' ? 'long' : 'bun';
    } catch {
      return 'bun';
    }
  });
  const [glassesOn, setGlassesOn] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(GLASSES_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Live2D-style Rig Viewer debug drawer (open via ?rigDebug=1, Ctrl+Shift+L, or subtle pill)
  const [debugOpen, setDebugOpen] = useState<boolean>(readInitialRigDebugFlag);
  const [debugPoseOverride, setDebugPoseOverride] = useState<RigPoseId | null>(null);
  const [debugExprOverride, setDebugExprOverride] = useState<RigExpressionId | null>(null);
  const [debugOverrides, setDebugOverrides] = useState<RigDebugOverrides>(() => ({
    enabled: false,
    autoBlink: true,
    autoBreath: true,
    mouseTracking: true,
    autoTalk: false,
    params: { ...DEFAULT_RIG_PARAMS },
    visibility: { ...DEFAULT_LAYER_VISIBILITY, glasses: true },
  }));
  const [fps, setFps] = useState<number>(60);
  const [pendingMotion, setPendingMotion] = useState<{
    id: number;
    type: 'nod' | 'tilt' | 'hop' | 'breeze';
  } | null>(null);

  const lastTopicIdRef = useRef<string | null>(null);
  const prevBreakActiveRef = useRef(false);
  const rewardedThisBreakRef = useRef(false);
  const bubbleAutoHideRef = useRef<number | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const motionSeqRef = useRef<number>(1);

  // Subscribe to AI voice engine runtime status (loading / speaking)
  useEffect(() => voiceEngine.subscribe(setVoiceRuntime), []);

  // Preload all 0px-aligned RGBA WebP rig layers once
  useEffect(() => {
    let active = true;
    void preloadRigAssets(XIAOYU_RIG_MANIFEST).then((loaded) => {
      if (active) setAssets(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist hairstyle / glasses choices
  useEffect(() => {
    try {
      window.localStorage.setItem(HAIR_STORAGE_KEY, hairstyle);
      window.localStorage.setItem(GLASSES_STORAGE_KEY, glassesOn ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [hairstyle, glassesOn]);

  // Keyboard shortcut Ctrl+Shift+L toggles the Live2D-Style Rig Viewer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setDebugOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isBreakActive =
    timerMode === 'pomodoro' &&
    timerPhase === 'break' &&
    (timerStatus === 'running' || timerStatus === 'paused');

  const isDoze = isIdle && timerStatus !== 'running' && !isBreakActive;
  const isFocusRunning = timerStatus === 'running' && !isBreakActive;
  const autoPose: RigPoseId = isBreakActive
    ? 'break'
    : isDoze
      ? 'doze'
      : isFocusRunning
        ? 'focus'
        : 'idle';

  const activePose: RigPoseId = debugOpen && debugPoseOverride ? debugPoseOverride : autoPose;
  const lampLit = resolveLampLit(deskLampMode, theme, sceneId);

  const autoExpression: RigExpressionId = useMemo(() => {
    if (isDoze) return 'sleepy';
    if (replyText) return 'happy';
    if (activeBubble) return isBreakActive ? 'happy' : 'blush';
    if (isBreakActive) return 'happy';
    return 'calm';
  }, [isDoze, replyText, activeBubble, isBreakActive]);

  const activeExpression: RigExpressionId =
    debugOpen && debugExprOverride ? debugExprOverride : autoExpression;

  const loadedBodyPoses = useMemo(() => {
    const set = new Set<RigPoseId>();
    for (const [poseKey, url] of Object.entries(XIAOYU_RIG_MANIFEST.bodies) as Array<
      [RigPoseId, string]
    >) {
      if (assets.images.has(url)) set.add(poseKey);
    }
    return set;
  }, [assets]);

  const loadedHairstyles = useMemo(() => {
    const set = new Set<RigHairstyleId>();
    for (const [hairKey, spec] of Object.entries(XIAOYU_RIG_MANIFEST.hairstyles) as Array<
      [RigHairstyleId, (typeof XIAOYU_RIG_MANIFEST.hairstyles)[RigHairstyleId]]
    >) {
      if (assets.images.has(spec.back)) set.add(hairKey);
    }
    return set;
  }, [assets]);

  const pulseSpeaking = useCallback((durationMs = 2300) => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
    }
    setSpeaking(true);
    speakTimerRef.current = window.setTimeout(() => {
      setSpeaking(false);
      speakTimerRef.current = null;
    }, durationMs);
  }, []);

  const triggerMotion = useCallback((type: 'nod' | 'tilt' | 'hop' | 'breeze') => {
    motionSeqRef.current += 1;
    setPendingMotion({ id: motionSeqRef.current, type });
  }, []);

  const clearAutoHide = useCallback(() => {
    if (bubbleAutoHideRef.current !== null) {
      window.clearTimeout(bubbleAutoHideRef.current);
      bubbleAutoHideRef.current = null;
    }
  }, []);

  const speakBubbleLine = useCallback(
    (text: string, options: { sticky: boolean; autoHideMs: number; force?: boolean }) => {
      const vs = voiceSettingsRef.current;
      const shouldUseVoice =
        Boolean(options.force) || (vs.enabled && vs.autoSpeakBubbles && vs.provider !== 'off');

      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
        speakTimerRef.current = null;
      }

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
    [clearAutoHide, pulseSpeaking],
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

  // Automatically pop a warm break dialogue when entering Pomodoro break phase
  useEffect(() => {
    if (!visible) return;
    const wasBreak = prevBreakActiveRef.current;
    prevBreakActiveRef.current = isBreakActive;

    if (!wasBreak && isBreakActive) {
      rewardedThisBreakRef.current = false;
      const topic = pickBreakDialogue(lastTopicIdRef.current);
      showBubble(topic, true);
      triggerMotion('nod');
    } else if (wasBreak && !isBreakActive) {
      rewardedThisBreakRef.current = false;
      clearAutoHide();
      setActiveBubble(null);
      setReplyText(null);
    }
  }, [visible, isBreakActive, showBubble, clearAutoHide, triggerMotion]);

  // Surface external whisper events (focus start / To-Do completed)
  useEffect(() => {
    if (!visible || !whisperEvent) return;
    showBubble(whisperEvent, false, 4800);
    triggerMotion('nod');
  }, [visible, whisperEvent, showBubble, triggerMotion]);

  useEffect(() => {
    return () => {
      clearAutoHide();
      if (speakTimerRef.current !== null) {
        window.clearTimeout(speakTimerRef.current);
      }
      voiceEngine.stop();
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
    triggerMotion('nod');
    if (isBreakActive && !rewardedThisBreakRef.current) {
      rewardedThisBreakRef.current = true;
      onBreakReply?.();
    }
    clearAutoHide();
    speakBubbleLine(choice.reply, { sticky: false, autoHideMs: 6500 });
  };

  const handleHitTarget = useCallback(
    (target: RigHitTarget) => {
      if (target === 'lamp') {
        onToggleLamp(!lampLit);
      } else if (target === 'companion' || target === 'notebook' || target === 'mug') {
        handleOpenChat();
      }
    },
    [lampLit, onToggleLamp, handleOpenChat],
  );

  if (!visible) return null;

  const companionFilter =
    theme === 'night'
      ? lampLit
        ? 'brightness(0.92) saturate(0.96)'
        : 'brightness(0.74) saturate(0.86)'
      : theme === 'dusk'
        ? lampLit
          ? 'brightness(0.98)'
          : 'brightness(0.85)'
        : 'none';

  return (
    <>
      {/* Full-bleed grounded 16:9 study desk + 2.5D Live2D-style Xiaoyu */}
      <CompanionRigCanvas
        assets={assets}
        pose={activePose}
        expression={activeExpression}
        hairstyle={hairstyle}
        glassesOn={glassesOn}
        lampLit={lampLit}
        musicPlaying={musicPlaying}
        speaking={speaking}
        filterCss={companionFilter}
        debugOverrides={debugOpen ? debugOverrides : null}
        pendingMotion={pendingMotion}
        onHitTarget={handleHitTarget}
        onFpsUpdate={debugOpen ? setFps : undefined}
      />

      {/* Subtle music floating notes near Xiaoyu when Lo-Fi plays */}
      {musicPlaying && activePose !== 'doze' && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[12] pointer-events-none select-none overflow-hidden"
        >
          <span
            className="cs-note-float font-serif absolute left-[58.5%] top-[20%] text-base drop-shadow"
            style={{ color: palette.accent, animationDelay: '0s' }}
          >
            ♪
          </span>
          <span
            className="cs-note-float font-serif absolute left-[61.5%] top-[25%] text-xs drop-shadow"
            style={{ color: palette.accent, animationDelay: '1.9s' }}
          >
            ♫
          </span>
        </div>
      )}

      {/* Handwritten Stationery Dialogue Bubble floating cleanly beside Xiaoyu without covering her bun */}
      {activeBubble && (
        <section
          aria-label="小屿对话气泡"
          className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 md:top-[15%] md:left-[61.5%] md:translate-x-0 z-[25] pointer-events-none flex justify-center w-[min(90vw,21rem)]"
        >
          <div
            role="status"
            aria-live="polite"
            className="cs-panel-enter cs-washi-card pointer-events-auto relative w-full rounded-2xl border px-4 py-3.5 text-xs shadow-2xl backdrop-blur-xl"
            style={{
              backgroundColor: `${palette.surface}f2`,
              borderColor: isBreakActive ? palette.accent : palette.border,
              color: palette.ink,
            }}
          >
            <span
              aria-hidden="true"
              className="font-serif text-2xl leading-none select-none pointer-events-none absolute top-2.5 right-14 opacity-15"
              style={{ color: palette.accent }}
            >
              ❞
            </span>

            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="inline-flex items-center gap-1.5">
                {isBreakActive ? (
                  <Coffee className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                ) : (
                  <Feather className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                )}
                <span className="font-serif text-[13px] font-medium tracking-wider">
                  {COMPANION_NAME}
                </span>
                <span className="opacity-35">·</span>
                <span
                  className="text-[10.5px] tracking-widest uppercase px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: `${palette.accent}18`,
                    color: palette.accent,
                  }}
                >
                  {activeBubble.tag}
                </span>
              </div>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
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
                  }}
                  className="p-1 rounded-md transition-all hover:bg-black/5"
                  style={{
                    color:
                      voiceRuntime.speaking || voiceRuntime.loading
                        ? palette.accent
                        : palette.ink,
                    opacity: voiceRuntime.speaking || voiceRuntime.loading ? 1 : 0.6,
                  }}
                  title={
                    voiceRuntime.loading
                      ? '正在合成小屿语音...'
                      : voiceRuntime.speaking
                        ? '停止朗读'
                        : '让小屿朗读这句'
                  }
                  aria-label={voiceRuntime.speaking ? '停止朗读' : '朗读这句话'}
                >
                  {voiceRuntime.loading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                </button>
                {(bubbleSticky || !activeBubble.choices) && (
                  <button
                    type="button"
                    onClick={handleOpenChat}
                    className="p-1 rounded-md opacity-55 hover:opacity-100 hover:bg-black/5 transition-all"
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
                    voiceEngine.stop();
                    setSpeaking(false);
                    setActiveBubble(null);
                    setReplyText(null);
                  }}
                  className="p-1 rounded-md opacity-55 hover:opacity-100 hover:bg-black/5 transition-all"
                  title="收起对话"
                  aria-label="收起对话"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <p className="font-serif text-[13.5px] leading-[1.72] tracking-[0.02em]">
              {replyText ?? activeBubble.text}
            </p>

            {!replyText && activeBubble.choices && activeBubble.choices.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {activeBubble.choices.map((choice) => (
                  <button
                    key={choice.label}
                    type="button"
                    onClick={() => handleChooseReply(choice)}
                    className="cs-tactile-press rounded-full border px-3 py-1 font-serif text-[11.5px] tracking-wide transition-all hover:-translate-y-[1px]"
                    style={{
                      borderColor: `${palette.accent}88`,
                      color: palette.ink,
                      backgroundColor: `${palette.accent}16`,
                    }}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            )}

            {/* Speech tail pointing left toward Xiaoyu on desktop, downward on compact */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-6 -left-1.5 w-3 h-3 rotate-45 border-l border-b"
              style={{
                backgroundColor: palette.surface,
                borderColor: isBreakActive ? palette.accent : palette.border,
              }}
            />
            <div
              aria-hidden="true"
              className="md:hidden absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 border-r border-b"
              style={{
                backgroundColor: palette.surface,
                borderColor: isBreakActive ? palette.accent : palette.border,
              }}
            />
          </div>
        </section>
      )}

      {/* Discreet bottom-center pill to open the Live2D-Style Rig Viewer & accessory swap */}
      {!debugOpen && (
        <button
          type="button"
          onClick={() => setDebugOpen(true)}
          title="打开 2.5D 骨骼调参器 / 装扮切换 (Ctrl+Shift+L)"
          className={`hidden sm:inline-flex items-center gap-1.5 fixed bottom-3 left-1/2 -translate-x-1/2 z-[18] rounded-full border px-3 py-1 text-[11px] backdrop-blur-md transition-all duration-300 ${
            isIdle
              ? 'opacity-0 pointer-events-none hover:opacity-90'
              : 'opacity-45 hover:opacity-100'
          }`}
          style={{
            backgroundColor: `${palette.surface}cc`,
            borderColor: palette.border,
            color: palette.ink,
          }}
        >
          <SlidersHorizontal className="w-3 h-3" style={{ color: palette.accent }} />
          <span className="font-serif tracking-wide">2.5D 调参 · 装扮</span>
        </button>
      )}

      {/* Live2D-Style Rig Viewer Drawer */}
      {debugOpen && (
        <RigDebugPanel
          pose={activePose}
          expression={activeExpression}
          hairstyle={hairstyle}
          glassesOn={glassesOn}
          lampLit={lampLit}
          loadedBodyPoses={loadedBodyPoses}
          loadedHairstyles={loadedHairstyles}
          overrides={debugOverrides}
          fps={fps}
          onChangePose={(nextPose) => setDebugPoseOverride(nextPose)}
          onChangeExpression={(nextExpr) => setDebugExprOverride(nextExpr)}
          onChangeHairstyle={(nextHair) => setHairstyle(nextHair)}
          onToggleGlasses={() => {
            setGlassesOn((prev) => {
              const next = !prev;
              setDebugOverrides((ov) => ({
                ...ov,
                visibility: { ...ov.visibility, glasses: true },
              }));
              return next;
            });
          }}
          onToggleLamp={() => onToggleLamp(!lampLit)}
          onTriggerMotion={triggerMotion}
          onUpdateOverrides={setDebugOverrides}
          onClose={() => {
            setDebugPoseOverride(null);
            setDebugExprOverride(null);
            setDebugOverrides((ov) => ({ ...ov, enabled: false }));
            setDebugOpen(false);
          }}
        />
      )}
    </>
  );
});
