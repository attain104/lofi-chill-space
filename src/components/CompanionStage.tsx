import { useCallback, useEffect, useRef, useState } from 'react';
import { Coffee, Feather, RefreshCw, X } from 'lucide-react';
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

const BLINK_ART: Partial<Record<VisualPose, string>> = {
  focus: '/art/companion/desk-focus-blink.webp',
  break: '/art/companion/desk-break-blink.webp',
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

interface SteamPuff {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  r: number;
  driftPhase: number;
  driftAmp: number;
}

interface LampMote {
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

function CompanionDeskFxCanvas({
  pose,
  lampLit,
}: {
  pose: VisualPose;
  lampLit: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poseRef = useRef<VisualPose>(pose);
  const lampRef = useRef<boolean>(lampLit);
  poseRef.current = pose;
  lampRef.current = lampLit;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let w = 480;
    let h = 268;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      w = rect.width;
      h = rect.height;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);

    const puffs: SteamPuff[] = [];
    let spawnAcc = 0;

    // 14 golden dust motes lazily floating inside the brass lamp light cone
    const motes: LampMote[] = Array.from({ length: 14 }, () => ({
      nx: 0.21 + Math.random() * 0.22,
      ny: 0.52 + Math.random() * 0.34,
      vx: (Math.random() - 0.5) * 0.006,
      vy: -0.004 - Math.random() * 0.006,
      r: 0.9 + Math.random() * 1.3,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let tick = 0;

    const frame = () => {
      const dt = 0.016;
      tick += dt;
      ctx.clearRect(0, 0, w, h);

      // 1) Curling hot tea steam rising from exact mug rim
      spawnAcc += dt;
      if (spawnAcc >= 0.42) {
        spawnAcc = 0;
        const isBrk = poseRef.current === 'break';
        const anchorX = w * (isBrk ? 0.502 : 0.696) + (Math.random() - 0.5) * (w * 0.016);
        const anchorY = h * (isBrk ? 0.585 : 0.795);
        puffs.push({
          x: anchorX,
          y: anchorY,
          age: 0,
          maxAge: 2.8 + Math.random() * 1.1,
          r: Math.max(3, w * 0.009),
          driftPhase: Math.random() * Math.PI * 2,
          driftAmp: w * (0.006 + Math.random() * 0.006),
        });
      }

      for (let i = puffs.length - 1; i >= 0; i--) {
        const pf = puffs[i];
        if (!pf) continue;
        pf.age += dt;
        if (pf.age >= pf.maxAge) {
          puffs.splice(i, 1);
          continue;
        }
        const t = pf.age / pf.maxAge;
        const rise = t * (h * 0.16);
        const cx = pf.x + Math.sin(t * 4.5 + pf.driftPhase) * pf.driftAmp * (0.5 + t);
        const cy = pf.y - rise;
        const rad = pf.r * (1 + t * 2.4);
        const alpha = Math.sin(t * Math.PI) * 0.24;

        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, `rgba(255, 250, 242, ${alpha})`);
        grad.addColorStop(0.55, `rgba(248, 242, 232, ${alpha * 0.45})`);
        grad.addColorStop(1, 'rgba(248, 242, 232, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2) Warm golden dust motes floating in the lamp cone when lit
      if (lampRef.current) {
        for (const m of motes) {
          m.nx += m.vx * dt + Math.sin(tick * 0.9 + m.phase) * 0.00018;
          m.ny += m.vy * dt;
          if (m.ny < 0.48 || m.nx < 0.19 || m.nx > 0.45) {
            m.nx = 0.22 + Math.random() * 0.2;
            m.ny = 0.84 + Math.random() * 0.04;
          }
          // Distance fade from cone center (0.31, 0.68)
          const dx = (m.nx - 0.31) / 0.13;
          const dy = (m.ny - 0.68) / 0.19;
          const coneMask = Math.max(0, 1 - Math.hypot(dx, dy));
          const pulse = 0.55 + 0.45 * Math.sin(tick * 2.1 + m.phase);
          const alpha = coneMask * pulse * 0.62;
          if (alpha <= 0.02) continue;

          const mx = m.nx * w;
          const my = m.ny * h;
          ctx.fillStyle = `rgba(255, 230, 168, ${alpha})`;
          ctx.beginPath();
          ctx.arc(mx, my, m.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
    />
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
  const [isBlinking, setIsBlinking] = useState(false);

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

  // Natural randomized human eye blinking (with occasional double-blink)
  useEffect(() => {
    if (!visible || pose === 'doze') {
      setIsBlinking(false);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let cancelled = false;
    const timers = new Set<number>();

    const scheduleNextBlink = () => {
      const delay = 2800 + Math.random() * 3400;
      const t1 = window.setTimeout(() => {
        if (cancelled) return;
        setIsBlinking(true);
        const closeDur = 125 + Math.random() * 35;
        const t2 = window.setTimeout(() => {
          if (cancelled) return;
          setIsBlinking(false);

          // 24% chance of natural double-blink
          if (Math.random() < 0.24) {
            const t3 = window.setTimeout(() => {
              if (cancelled) return;
              setIsBlinking(true);
              const t4 = window.setTimeout(() => {
                if (cancelled) return;
                setIsBlinking(false);
                scheduleNextBlink();
              }, 120);
              timers.add(t4);
            }, 105);
            timers.add(t3);
          } else {
            scheduleNextBlink();
          }
        }, closeDur);
        timers.add(t2);
      }, delay);
      timers.add(t1);
    };

    scheduleNextBlink();

    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [visible, pose]);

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
        ? 'brightness(0.9) saturate(0.96) drop-shadow(0 10px 26px rgba(0,0,0,0.48))'
        : 'brightness(0.76) saturate(0.88) drop-shadow(0 10px 26px rgba(0,0,0,0.52))'
      : theme === 'dusk'
        ? lampLit
          ? 'brightness(0.97) drop-shadow(0 8px 22px rgba(0,0,0,0.36))'
          : 'brightness(0.86) drop-shadow(0 8px 22px rgba(0,0,0,0.42))'
        : 'drop-shadow(0 8px 20px rgba(35,28,22,0.22))';

  return (
    <section
      aria-label="窗前陪伴舞台"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 z-[10] pointer-events-none flex flex-col items-center w-[min(62vw,480px)] lg:w-[min(64vw,690px)]"
    >
      {/* Handwritten Stationery Dialogue Bubble */}
      {activeBubble && (
        <div
          role="status"
          aria-live="polite"
          className="cs-panel-enter cs-washi-card pointer-events-auto relative mb-[-3.2rem] sm:mb-[-4.2rem] z-20 w-full max-w-[21.5rem] rounded-2xl border px-4 py-3.5 text-xs shadow-2xl backdrop-blur-xl"
          style={{
            backgroundColor: `${palette.surface}f0`,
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
        {/* Warm Desk Lamp Radial Light Halo with soft candle breathe */}
        <div
          aria-hidden="true"
          className={`absolute left-[11%] top-[26%] w-[44%] h-[68%] rounded-full pointer-events-none transition-opacity duration-700 ${
            lampLit ? 'opacity-100 cs-lamp-flicker' : 'opacity-0'
          }`}
          style={{
            background:
              'radial-gradient(circle at 44% 52%, rgba(255, 224, 152, 0.46) 0%, rgba(242, 180, 92, 0.18) 45%, transparent 72%)',
            mixBlendMode: 'screen',
          }}
        />

        {/* Subtle music floating notes when Lo-Fi plays */}
        {musicPlaying && (
          <div aria-hidden="true" className="pointer-events-none z-10">
            <span
              className="cs-note-float font-serif absolute left-[63%] top-[21%] text-sm"
              style={{ color: palette.accent, animationDelay: '0s' }}
            >
              ♪
            </span>
            <span
              className="cs-note-float font-serif absolute left-[66.5%] top-[26%] text-xs"
              style={{ color: palette.accent, animationDelay: '1.9s' }}
            >
              ♫
            </span>
          </div>
        )}

        {/* Crossfading Studio Ghibli Poses + Real Eye Blinking + Musical Sway */}
        <div
          className={`relative w-full h-full ${
            musicPlaying && pose !== 'doze' ? 'cs-companion-sway' : 'cs-breathe'
          }`}
          style={{ filter: companionFilter, transition: 'filter 500ms ease' }}
        >
          {(['focus', 'break', 'doze'] as VisualPose[]).map((key) => {
            const active = key === pose;
            const blinkSrc = BLINK_ART[key];
            return (
              <div
                key={key}
                className={`absolute inset-0 transition-opacity duration-500 ${
                  active ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <img
                  src={POSE_ART[key]}
                  alt={active ? '书桌前的陪伴伙伴小屿' : ''}
                  aria-hidden={!active}
                  draggable={false}
                  className="absolute inset-0 w-full h-full object-contain object-bottom"
                />
                {blinkSrc && (
                  <img
                    src={blinkSrc}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className={`absolute inset-0 w-full h-full object-contain object-bottom transition-opacity duration-75 ${
                      active && isBlinking ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Live Curling Tea Steam & Golden Lamp Dust Motes */}
        <CompanionDeskFxCanvas pose={pose} lampLit={lampLit} />

        {/* Interactive Hit Regions */}
        <button
          type="button"
          onClick={() => onToggleLamp(!lampLit)}
          title={lampLit ? '点击关闭台灯' : '点击打开台灯'}
          aria-label={lampLit ? '关闭书桌台灯' : '打开书桌台灯'}
          className="pointer-events-auto z-20 absolute left-[18%] top-[44%] w-[16%] h-[42%] rounded-2xl cursor-pointer bg-transparent hover:bg-amber-200/5 transition-colors focus:outline-none"
        />

        <button
          type="button"
          onClick={handleOpenChat}
          title="和小屿聊两句"
          aria-label="和小屿聊两句"
          className="pointer-events-auto z-20 absolute left-[36%] top-[22%] w-[28%] h-[61%] rounded-3xl cursor-pointer bg-transparent focus:outline-none"
        />

        <button
          type="button"
          onClick={handleOpenChat}
          title="翻一页笔记"
          aria-label="翻一页笔记"
          className="pointer-events-auto z-20 absolute left-[38%] top-[83%] w-[24%] h-[11%] rounded-xl cursor-pointer bg-transparent focus:outline-none"
        />
      </div>
    </section>
  );
}
