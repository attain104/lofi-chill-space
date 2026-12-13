import type {
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigLayerVisibility,
  RigManifest,
  RigParams,
  RigPoseId,
} from './companionRigTypes';
import { DEFAULT_LAYER_VISIBILITY, DEFAULT_RIG_PARAMS } from './companionRigTypes';

export const XIAOYU_RIG_MANIFEST: RigManifest = {
  width: 1344,
  height: 756,
  pivots: {
    torso: { x: 671, y: 658 },
    neck: { x: 671, y: 362 },
    headCenter: { x: 671, y: 266 },
    leftEye: { x: 631, y: 267 },
    rightEye: { x: 712, y: 267 },
    mouth: { x: 671, y: 325 },
    cheekLeft: { x: 620, y: 297 },
    cheekRight: { x: 722, y: 297 },
    lampBulb: { x: 300, y: 463 },
    mugDeskRim: { x: 972, y: 622 },
    mugBreakRim: { x: 672, y: 576 },
  },
  eyeSocketRadii: {
    rx: 20,
    ry: 15,
    maxGazeX: 5.2,
    maxGazeY: 2.6,
  },
  staticLayers: {
    roomDesk: '/art/rig/room-desk.webp',
    lampOn: '/art/rig/lamp-on.webp',
    lampOff: '/art/rig/lamp-off.webp',
    mugDesk: '/art/rig/mug-desk.webp',
  },
  bodies: {
    idle: '/art/rig/body-idle.webp',
    focus: '/art/rig/body-focus.webp',
    break: '/art/rig/body-break.webp',
    doze: '/art/rig/body-doze.webp',
  },
  head: {
    base: '/art/rig/head-base.webp',
    sclera: '/art/rig/head-sclera.webp',
    irises: '/art/rig/eyes-irises.webp',
    eyeRim: '/art/rig/head-eye-rim.webp',
    eyeHalf: '/art/rig/patch-eye-half.webp',
    eyeClosed: '/art/rig/patch-eye-closed.webp',
    eyeHappy: '/art/rig/patch-eye-happy.webp',
    mouthMid: '/art/rig/patch-mouth-mid.webp',
    mouthHappy: '/art/rig/patch-mouth-happy.webp',
    mouthTalk: '/art/rig/patch-mouth-talk.webp',
    mouthSurprised: '/art/rig/patch-mouth-surprised.webp',
  },
  hairstyles: {
    bun: {
      id: 'bun',
      label: '经典丸子头',
      back: '/art/rig/hair-bun-back.webp',
      bangs: '/art/rig/hair-bun-bangs.webp',
      sideLeft: '/art/rig/hair-bun-side-l.webp',
      sideRight: '/art/rig/hair-bun-side-r.webp',
      backPivot: { x: 671, y: 156 },
      bangsPivot: { x: 671, y: 158 },
      sideLeftPivot: { x: 598, y: 222 },
      sideRightPivot: { x: 744, y: 222 },
      springStiffness: 68,
      springDamping: 8.8,
      swayScale: 1.0,
    },
    long: {
      id: 'long',
      label: '温柔披肩长发',
      back: '/art/rig/hair-long-back.webp',
      bangs: '/art/rig/hair-long-bangs.webp',
      sideLeft: '/art/rig/hair-long-side-l.webp',
      sideRight: '/art/rig/hair-long-side-r.webp',
      backPivot: { x: 671, y: 185 },
      bangsPivot: { x: 671, y: 158 },
      sideLeftPivot: { x: 595, y: 224 },
      sideRightPivot: { x: 747, y: 224 },
      springStiffness: 40,
      springDamping: 6.2,
      swayScale: 1.35,
    },
  },
  accessories: {
    glasses: '/art/rig/acc-glasses.webp',
  },
};

class Spring1D {
  value = 0;
  velocity = 0;

  step(target: number, stiffness: number, damping: number, dt: number): number {
    const accel = (target - this.value) * stiffness - this.velocity * damping;
    this.velocity += accel * dt;
    this.value += this.velocity * dt;
    return this.value;
  }
}

export interface CompanionRuntimeState {
  pose: RigPoseId;
  expression: RigExpressionId;
  hairstyle: RigHairstyleId;
  glassesOn: boolean;
  lampLit: boolean;
  musicPlaying: boolean;
  speaking: boolean;
  /** Instantaneous Web Audio speech RMS amplitude (0..1) when AI voice plays, or null */
  speechLevel?: number | null;
  /** Normalized pointer position (-1..+1 relative to viewport center) */
  pointerX: number;
  pointerY: number;
  pointerActive: boolean;
  /** Temporary excitement/reaction impulse (e.g., clicked character or completed To-Do) */
  reactionBoost: number;
  /** True when OS/browser requests reduced motion (softens sway without freezing the rig) */
  reducedMotion?: boolean;
  debug: RigDebugOverrides | null;
}

export interface LoadedRigAssets {
  images: Map<string, HTMLImageElement>;
  ready: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Asymmetric natural human breathing curve (inhale 42%, soft exhale 58%) */
function naturalBreathWave(phase: number): number {
  const u = ((phase % 1) + 1) % 1;
  if (u < 0.42) {
    const t = u / 0.42;
    return 0.5 - 0.5 * Math.cos(t * Math.PI);
  }
  const t = (u - 0.42) / 0.58;
  return 0.5 + 0.5 * Math.cos(t * Math.PI);
}

export function collectManifestUrls(manifest: RigManifest): string[] {
  const urls = new Set<string>([
    manifest.staticLayers.roomDesk,
    manifest.staticLayers.lampOn,
    manifest.staticLayers.lampOff,
    manifest.staticLayers.mugDesk,
    manifest.bodies.idle,
    manifest.bodies.focus,
    manifest.bodies.break,
    manifest.bodies.doze,
    manifest.head.base,
    manifest.head.sclera,
    manifest.head.irises,
    manifest.head.eyeRim,
    manifest.head.eyeHalf,
    manifest.head.eyeClosed,
    manifest.head.eyeHappy,
    manifest.head.mouthMid,
    manifest.head.mouthHappy,
    manifest.head.mouthTalk,
    manifest.head.mouthSurprised,
    manifest.accessories.glasses,
  ]);

  for (const hair of Object.values(manifest.hairstyles)) {
    urls.add(hair.back);
    urls.add(hair.bangs);
    urls.add(hair.sideLeft);
    urls.add(hair.sideRight);
  }
  return Array.from(urls);
}

export async function preloadRigAssets(
  manifest: RigManifest = XIAOYU_RIG_MANIFEST,
): Promise<LoadedRigAssets> {
  const urls = collectManifestUrls(manifest);
  const images = new Map<string, HTMLImageElement>();

  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            images.set(url, img);
            resolve();
          };
          img.onerror = () => {
            // Gracefully tolerate missing optional variant assets during progressive loading
            resolve();
          };
          img.src = url;
        }),
    ),
  );

  const coreReady =
    images.has(manifest.staticLayers.roomDesk) && images.has(manifest.head.base);
  return { images, ready: coreReady };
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

interface DustMote {
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

/**
 * High-framerate 2.5D Live2D-style parametric renderer & secondary spring physics simulator.
 * All layers share the exact 1344x756 coordinate space (0px registration drift).
 */
export class CompanionRigEngine {
  private readonly manifest: RigManifest;
  private time = 0;

  // Smoothed active parameter values
  private cur: RigParams = { ...DEFAULT_RIG_PARAMS };

  // Secondary spring-damper physics states for hair & body inertia
  private bangsSpringX = new Spring1D();
  private bangsSpringRot = new Spring1D();
  private sideLSpringRot = new Spring1D();
  private sideRSpringRot = new Spring1D();
  private backHairSpringX = new Spring1D();
  private backHairSpringRot = new Spring1D();

  // Previous head values for velocity-coupled inertial swing
  private prevHeadX = 0;
  private prevHeadZ = 0;
  private prevBodyX = 0;

  // Autonomous blink state machine
  private blinkTimer = 2.8;
  private blinkPhase = 0; // >0 while actively blinking
  private blinkDuration = 0.16;
  private pendingDoubleBlink = false;

  // Occasional autonomous glance-up & calm notebook gaze shifts during focus mode
  private focusGlanceTimer = 18;
  private focusGlanceRemaining = 0;
  private focusGazeTimer = 2.6;
  private focusGazeX = -0.22;
  private focusGazeY = 0.64;

  // Organic living attention state machine for relaxed idle / break poses
  private idleActionTimer = 2.4;
  private idleHeadX = 0;
  private idleHeadY = 0;
  private idleHeadZ = 0;
  private idleGazeX = 0;
  private idleGazeY = 0;

  // Pointer activity detector so mouse follow smoothly hands back to organic idle life
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerIdleAge = 10;

  // Intermittent natural window breeze gusts (visible sway followed by calm stillness)
  private breezeCooldown = 3.2;
  private breezeGustAge = 0;
  private breezeGustDuration = 0;
  private breezeGustDir = 1;
  private breezeGustStrength = 0;

  // Atmospheric desk particles in rig coordinate space (1344x756)
  private steamPuffs: SteamPuff[] = [];
  private steamSpawnAcc = 0;
  private dustMotes: DustMote[];

  // Natural multi-vowel speech lip-sync state machine (zero alpha ghosting!)
  private talkVowel: 'closed' | 'mid' | 'e' | 'a' | 'o' = 'closed';
  private talkStepTimer = 0;
  private talkBurstRemaining = 0;
  private wasTalking = false;
  private smoothedSpeechLevel = 0;
  private audioLipHoldTimer = 0;
  private audioMidAlt = false;

  // One-shot reaction impulses (nod, hop, head-tilt)
  private motionType: 'none' | 'nod' | 'tilt' | 'hop' | 'breeze' = 'none';
  private motionAge = 0;
  private motionDuration = 0;

  constructor(manifest: RigManifest = XIAOYU_RIG_MANIFEST) {
    this.manifest = manifest;
    this.dustMotes = Array.from({ length: 16 }, () => ({
      nx: 0.14 + Math.random() * 0.24,
      ny: 0.44 + Math.random() * 0.42,
      vx: (Math.random() - 0.5) * 0.006,
      vy: -0.004 - Math.random() * 0.006,
      r: 1.2 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  triggerMotion(type: 'nod' | 'tilt' | 'hop' | 'breeze') {
    this.motionType = type;
    this.motionAge = 0;
    this.motionDuration =
      type === 'nod' ? 0.95 : type === 'tilt' ? 1.4 : type === 'hop' ? 0.65 : 2.2;
  }

  getSnapshotParams(): RigParams {
    return { ...this.cur };
  }

  private stepBlink(dt: number, state: CompanionRuntimeState): number {
    if (state.pose === 'doze' || state.expression === 'sleepy') {
      return state.pose === 'doze' ? 0 : 0.46;
    }

    if (this.blinkPhase > 0) {
      this.blinkPhase += dt;
      const u = this.blinkPhase / this.blinkDuration;
      if (u >= 1) {
        this.blinkPhase = 0;
        if (this.pendingDoubleBlink) {
          this.pendingDoubleBlink = false;
          this.blinkTimer = 0.09;
        } else {
          this.blinkTimer = 2.6 + Math.random() * 3.8;
        }
        return 1;
      }
      // Fast close (first 38%), soft open (remaining 62%)
      if (u < 0.38) {
        return 1 - u / 0.38;
      }
      return (u - 0.38) / 0.62;
    }

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkPhase = 0.001;
      this.blinkDuration = 0.15 + Math.random() * 0.05;
      this.pendingDoubleBlink = Math.random() < 0.22;
    }
    return 1;
  }

  /**
   * Real-time waveform-driven lip-sync driven by Web Audio AnalyserNode RMS level (0..1).
   * Uses fast attack + smooth release + ~65ms debounce so Xiaoyu's 100%-opaque mouth
   * patches track actual AI voice syllables naturally without 60Hz jitter or double-lip ghosting.
   */
  private stepAudioDrivenLipSync(dt: number, rawLevel: number): number {
    this.wasTalking = false;
    const clamped = clamp(rawLevel, 0, 1);
    const rate = clamped > this.smoothedSpeechLevel ? 24 : 13;
    this.smoothedSpeechLevel = lerp(this.smoothedSpeechLevel, clamped, 1 - Math.exp(-rate * dt));

    this.audioLipHoldTimer = Math.max(0, this.audioLipHoldTimer - dt);
    const lvl = this.smoothedSpeechLevel;

    let desired: 'closed' | 'mid' | 'e' | 'a' | 'o';
    if (lvl < 0.045) {
      desired = 'closed';
    } else if (lvl < 0.16) {
      desired = 'mid';
    } else if (lvl < 0.34) {
      desired = this.audioMidAlt ? 'o' : 'e';
    } else {
      desired = 'a';
    }

    if (desired !== this.talkVowel) {
      // Allow crisp closure on silence quickly; debounce active vowel flips (~65ms)
      const readyToSwitch =
        this.audioLipHoldTimer <= 0 ||
        (desired === 'closed' && this.audioLipHoldTimer < 0.025);
      if (readyToSwitch) {
        if ((desired === 'e' || desired === 'o') && this.talkVowel !== 'e' && this.talkVowel !== 'o') {
          this.audioMidAlt = !this.audioMidAlt;
          desired = this.audioMidAlt ? 'o' : 'e';
        }
        this.talkVowel = desired;
        this.audioLipHoldTimer = desired === 'closed' ? 0.045 : 0.065;
      }
    }

    switch (this.talkVowel) {
      case 'a':
        return 0.92;
      case 'e':
        return 0.62;
      case 'o':
        return 0.45;
      case 'mid':
        return 0.28;
      default:
        return 0;
    }
  }

  /**
   * Natural anime speech cadence: organic 2-5 syllable word bursts cycling across
   * opaque vowel shapes ('mid' / 'e' / 'a' / 'o') separated by short breath pauses.
   * Never uses translucent cross-fading over the closed line (prevents double-lip ghosting).
   */
  private stepLipSync(dt: number, active: boolean): number {
    if (!active) {
      this.wasTalking = false;
      this.talkVowel = 'closed';
      this.talkStepTimer = 0;
      this.talkBurstRemaining = 0;
      return 0;
    }

    if (!this.wasTalking) {
      this.wasTalking = true;
      this.talkBurstRemaining = 3 + Math.floor(Math.random() * 3);
      this.talkVowel = 'mid';
      this.talkStepTimer = 0.095;
    }

    this.talkStepTimer -= dt;
    if (this.talkStepTimer <= 0) {
      if (this.talkBurstRemaining <= 0) {
        // Brief natural breath pause between phrases
        this.talkVowel = 'closed';
        this.talkBurstRemaining = 2 + Math.floor(Math.random() * 4);
        this.talkStepTimer = 0.14 + Math.random() * 0.11;
      } else {
        this.talkBurstRemaining -= 1;
        // Alternate open vowel with softer closing/mid transition for crisp anime rhythm
        if (this.talkVowel === 'a' || this.talkVowel === 'e' || this.talkVowel === 'o') {
          this.talkVowel = Math.random() < 0.58 ? 'mid' : 'closed';
          this.talkStepTimer = 0.085 + Math.random() * 0.045;
        } else {
          const r = Math.random();
          this.talkVowel = r < 0.44 ? 'a' : r < 0.78 ? 'e' : 'o';
          this.talkStepTimer = 0.11 + Math.random() * 0.06;
        }
      }
    }

    switch (this.talkVowel) {
      case 'a':
        return 0.92;
      case 'e':
        return 0.62;
      case 'o':
        return 0.45;
      case 'mid':
        return 0.28;
      default:
        return 0;
    }
  }

  stepAndRender(
    ctx: CanvasRenderingContext2D,
    assets: LoadedRigAssets,
    state: CompanionRuntimeState,
    rawDt: number,
  ) {
    const dt = clamp(rawDt, 0.001, 0.05);
    this.time += dt;

    const dbg = state.debug;
    const manualMode = Boolean(dbg?.enabled);
    const vis: RigLayerVisibility = dbg?.visibility ?? DEFAULT_LAYER_VISIBILITY;

    // 1) Compute target parameters
    const target: RigParams = manualMode && dbg
      ? { ...dbg.params }
      : { ...DEFAULT_RIG_PARAMS };

    // Autonomous breathing (calm, clearly visible resting adult cadence)
    if (!manualMode || dbg?.autoBreath) {
      const cycleSec = state.pose === 'doze' ? 6.0 : state.pose === 'focus' ? 5.3 : 4.6;
      const breathVal = naturalBreathWave(this.time / cycleSec);
      target.breath = breathVal;
    }

    // Autonomous blinking
    if (!manualMode || dbg?.autoBlink) {
      const openVal = this.stepBlink(dt, state);
      target.eyeOpenL = manualMode ? Math.min(target.eyeOpenL, openVal) : openVal;
      target.eyeOpenR = manualMode ? Math.min(target.eyeOpenR, openVal) : openVal;
    }

    // Track pointer motion age so active cursor movement gets crisp 2.5D follow,
    // while a parked cursor gracefully hands control back to organic idle glances.
    if (state.pointerActive) {
      if (
        Math.abs(state.pointerX - this.lastPointerX) > 0.004 ||
        Math.abs(state.pointerY - this.lastPointerY) > 0.004
      ) {
        this.pointerIdleAge = 0;
        this.lastPointerX = state.pointerX;
        this.lastPointerY = state.pointerY;
      } else {
        this.pointerIdleAge += dt;
      }
    } else {
      this.pointerIdleAge = Math.min(10, this.pointerIdleAge + dt * 2.5);
    }

    const motionScale = state.reducedMotion ? 0.45 : 1;

    // Autonomous behavior when not manually locked
    if (!manualMode) {
      // Unhurried glance up & readable notebook gaze shifts in focus mode
      if (state.pose === 'focus') {
        if (this.focusGlanceRemaining > 0) {
          this.focusGlanceRemaining -= dt;
        } else {
          this.focusGlanceTimer -= dt;
          if (this.focusGlanceTimer <= 0) {
            this.focusGlanceRemaining = 2.6 + Math.random() * 1.2;
            this.focusGlanceTimer = 26 + Math.random() * 24;
          }
        }
        this.focusGazeTimer -= dt;
        if (this.focusGazeTimer <= 0) {
          this.focusGazeTimer = 2.4 + Math.random() * 2.8;
          this.focusGazeX = -0.52 + Math.random() * 0.7;
          this.focusGazeY = 0.54 + Math.random() * 0.24;
        }
      } else {
        this.focusGlanceRemaining = 0;
      }

      // Organic idle/break attention shifts (window glance, warm tilt, mug glance)
      if (state.pose === 'idle' || state.pose === 'break') {
        this.idleActionTimer -= dt;
        if (this.idleActionTimer <= 0) {
          this.idleActionTimer = 3.2 + Math.random() * 4.0;
          const pick = Math.random();
          if (pick < 0.3) {
            // Soft glance toward the window scenery
            const dir = Math.random() < 0.5 ? -1 : 1;
            this.idleHeadX = dir * (0.28 + Math.random() * 0.24);
            this.idleHeadY = -0.14 - Math.random() * 0.14;
            this.idleHeadZ = dir * (0.15 + Math.random() * 0.14);
            this.idleGazeX = dir * (0.48 + Math.random() * 0.32);
            this.idleGazeY = -0.22 - Math.random() * 0.18;
          } else if (pick < 0.58) {
            // Gentle curious head tilt toward the user
            const dir = Math.random() < 0.5 ? -1 : 1;
            this.idleHeadX = dir * (0.08 + Math.random() * 0.14);
            this.idleHeadY = -0.02 + (Math.random() - 0.5) * 0.12;
            this.idleHeadZ = dir * (0.24 + Math.random() * 0.18);
            this.idleGazeX = -dir * 0.14;
            this.idleGazeY = 0.04;
          } else if (pick < 0.8) {
            // Calm glance down toward desk / tea mug
            this.idleHeadX = 0.14 + Math.random() * 0.16;
            this.idleHeadY = 0.2 + Math.random() * 0.14;
            this.idleHeadZ = 0.1 + Math.random() * 0.1;
            this.idleGazeX = 0.26 + Math.random() * 0.2;
            this.idleGazeY = 0.42 + Math.random() * 0.18;
          } else {
            // Relaxed centered gaze back to you
            this.idleHeadX = (Math.random() - 0.5) * 0.14;
            this.idleHeadY = (Math.random() - 0.5) * 0.1;
            this.idleHeadZ = (Math.random() - 0.5) * 0.14;
            this.idleGazeX = (Math.random() - 0.5) * 0.2;
            this.idleGazeY = (Math.random() - 0.5) * 0.14;
          }
        }
      }

      const px = state.pointerActive ? clamp(state.pointerX, -1, 1) : 0;
      const py = state.pointerActive ? clamp(state.pointerY, -1, 1) : 0;
      const follow = state.pointerActive ? 1 - smoothstep(2.8, 5.6, this.pointerIdleAge) : 0;
      const ptrW = follow * (state.reducedMotion ? 0.55 : 1);
      const idleW = (1 - follow * 0.85) * motionScale;

      const subtleWanderX =
        Math.sin(this.time * 0.34) * 0.065 + Math.sin(this.time * 0.59 + 1.4) * 0.035;
      const subtleWanderY = Math.cos(this.time * 0.28) * 0.045;

      if (state.pose === 'focus') {
        const glancingUp = this.focusGlanceRemaining > 0 || state.speaking;
        // Keep head & torso calm and rock-steady while writing; lift gently when glancing up or speaking
        target.headX = glancingUp ? px * 0.48 * ptrW : -0.1;
        target.headY = glancingUp ? -0.04 + py * 0.26 * ptrW : 0.34;
        target.headZ = glancingUp ? px * 0.2 * ptrW + 0.08 : -0.08;
        target.bodyX = 0;
        target.bodyZ = glancingUp ? px * 0.08 * ptrW : 0;
        target.gazeX = glancingUp ? px * 0.76 * ptrW : this.focusGazeX;
        target.gazeY = glancingUp ? py * 0.52 * ptrW : this.focusGazeY;
        target.breeze = 0.22 * motionScale;
        target.writingMotion = 0;
      } else if (state.pose === 'break') {
        target.headX = clamp(px * 0.68 * ptrW + (this.idleHeadX * 0.9 + subtleWanderX) * idleW, -1, 1);
        target.headY = clamp(
          -0.04 + py * 0.45 * ptrW + (this.idleHeadY * 0.85 + subtleWanderY) * idleW,
          -1,
          1,
        );
        target.headZ = clamp(
          px * 0.32 * ptrW + (this.idleHeadZ + Math.sin(this.time * 0.36) * 0.055) * idleW,
          -1,
          1,
        );
        target.bodyX = 0;
        target.bodyZ = clamp(px * 0.14 * ptrW + this.idleHeadX * 0.07 * idleW, -0.3, 0.3);
        target.gazeX = clamp(px * 0.88 * ptrW + this.idleGazeX * idleW, -1, 1);
        target.gazeY = clamp(py * 0.72 * ptrW + this.idleGazeY * idleW, -1, 1);
        target.breeze = 0.32 * motionScale;
        target.writingMotion = 0;
      } else if (state.pose === 'doze') {
        // Keep cheek nestled snugly inside her raised right palm while breathing softly
        target.headX = -0.06;
        target.headY = 0.12;
        target.headZ = -0.15;
        target.bodyX = 0;
        target.bodyZ = 0;
        target.gazeX = 0;
        target.gazeY = 0.3;
        target.breeze = 0.14 * motionScale;
        target.writingMotion = 0;
      } else {
        // idle
        target.headX = clamp(px * 0.74 * ptrW + (this.idleHeadX + subtleWanderX) * idleW, -1, 1);
        target.headY = clamp(py * 0.5 * ptrW + (this.idleHeadY + subtleWanderY) * idleW, -1, 1);
        target.headZ = clamp(
          px * 0.34 * ptrW + (this.idleHeadZ + Math.sin(this.time * 0.34) * 0.05) * idleW,
          -1,
          1,
        );
        target.bodyX = 0;
        target.bodyZ = clamp(px * 0.16 * ptrW + this.idleHeadX * 0.08 * idleW, -0.3, 0.3);
        target.gazeX = clamp(px * 0.92 * ptrW + this.idleGazeX * idleW, -1, 1);
        target.gazeY = clamp(py * 0.78 * ptrW + this.idleGazeY * idleW, -1, 1);
        target.breeze = 0.34 * motionScale;
        target.writingMotion = 0;
      }

      // Soft organic head-tilt warmth only while relaxing in idle/break with music
      // (never bob headY or rock/slide torso, and stay completely calm during focus/doze)
      if (state.musicPlaying && (state.pose === 'idle' || state.pose === 'break')) {
        const moodEnvelope = 0.45 + 0.55 * Math.sin(this.time * 0.21);
        target.headZ = clamp(
          target.headZ + Math.sin(this.time * 1.05) * 0.065 * moodEnvelope * motionScale,
          -1,
          1,
        );
      }

      // Expression tinting
      target.blush =
        state.expression === 'blush'
          ? 0.85
          : state.expression === 'happy'
            ? 0.48
            : state.speaking
              ? 0.34
              : 0.14;
      target.blush = clamp(target.blush + state.reactionBoost * 0.5, 0, 1);

      // Real-time AI voice waveform lip-sync when audio plays; organic procedural cadence otherwise
      if (typeof state.speechLevel === 'number') {
        target.mouthOpen = this.stepAudioDrivenLipSync(dt, state.speechLevel);
      } else {
        this.smoothedSpeechLevel = 0;
        target.mouthOpen = this.stepLipSync(dt, state.speaking);
      }
    } else if (dbg) {
      // Optional mouse tracking & auto-talk while in Debug Viewer
      if (dbg.mouseTracking && state.pointerActive) {
        target.headX = clamp(target.headX + state.pointerX * 0.65, -1, 1);
        target.headY = clamp(target.headY + state.pointerY * 0.48, -1, 1);
        target.headZ = clamp(target.headZ + state.pointerX * 0.25, -1, 1);
        target.gazeX = clamp(target.gazeX + state.pointerX * 0.85, -1, 1);
        target.gazeY = clamp(target.gazeY + state.pointerY * 0.65, -1, 1);
      }
      if (dbg.autoTalk) {
        target.mouthOpen = this.stepLipSync(dt, true);
      } else {
        this.stepLipSync(dt, false);
      }
    }

    // One-shot motion impulses (nod / tilt / hop / breeze)
    let hopOffsetY = 0;
    let extraBreeze = 0;
    if (this.motionType !== 'none') {
      this.motionAge += dt;
      const u = clamp(this.motionAge / Math.max(0.01, this.motionDuration), 0, 1);
      const env = Math.sin(u * Math.PI);
      if (this.motionType === 'nod') {
        target.headY = clamp(target.headY + Math.sin(u * Math.PI * 2.2) * 0.65 * env, -1, 1);
        target.headZ = clamp(target.headZ + 0.16 * env, -1, 1);
      } else if (this.motionType === 'tilt') {
        target.headZ = clamp(target.headZ + 0.78 * env, -1, 1);
        target.headX = clamp(target.headX + 0.28 * env, -1, 1);
        target.bodyZ = clamp(target.bodyZ + 0.16 * env, -1, 1);
      } else if (this.motionType === 'hop') {
        hopOffsetY = -Math.abs(Math.sin(u * Math.PI * 2)) * 12 * (1 - u * 0.35);
      } else if (this.motionType === 'breeze') {
        extraBreeze = env * 1.35;
      }
      if (u >= 1) this.motionType = 'none';
    }

    // 2) Smooth parameter interpolation (unhurried transitions in focus mode)
    const smoothFast = 1 - Math.exp(-14 * dt);
    const smoothMed = 1 - Math.exp(-7.5 * dt);
    const smoothHead = !manualMode && state.pose === 'focus' ? 1 - Math.exp(-3.4 * dt) : smoothMed;
    const smoothGaze =
      !manualMode && state.pose === 'focus' && this.focusGlanceRemaining <= 0 && !state.speaking
        ? 1 - Math.exp(-4.5 * dt)
        : smoothFast;
    this.cur.headX = lerp(this.cur.headX, target.headX, smoothHead);
    this.cur.headY = lerp(this.cur.headY, target.headY, smoothHead);
    this.cur.headZ = lerp(this.cur.headZ, target.headZ, smoothHead);
    this.cur.eyeOpenL = lerp(this.cur.eyeOpenL, target.eyeOpenL, smoothFast);
    this.cur.eyeOpenR = lerp(this.cur.eyeOpenR, target.eyeOpenR, smoothFast);
    this.cur.gazeX = lerp(this.cur.gazeX, target.gazeX, smoothGaze);
    this.cur.gazeY = lerp(this.cur.gazeY, target.gazeY, smoothGaze);
    this.cur.mouthOpen = lerp(this.cur.mouthOpen, target.mouthOpen, smoothFast);
    this.cur.blush = lerp(this.cur.blush, target.blush, smoothMed);
    this.cur.bodyX = lerp(this.cur.bodyX, target.bodyX, smoothMed);
    this.cur.bodyZ = lerp(this.cur.bodyZ, target.bodyZ, smoothMed);
    this.cur.breath = target.breath;
    this.cur.hairPhysics = lerp(this.cur.hairPhysics, target.hairPhysics, smoothMed);
    this.cur.breeze = lerp(this.cur.breeze, target.breeze, smoothMed);
    this.cur.writingMotion = lerp(this.cur.writingMotion, target.writingMotion, smoothMed);

    // 3) Step secondary hair spring physics driven by head velocity + window breeze
    const requestedHair = this.manifest.hairstyles[state.hairstyle] ?? this.manifest.hairstyles.bun;
    const hairSpec = assets.images.has(requestedHair.back)
      ? requestedHair
      : this.manifest.hairstyles.bun;
    const headVelX = clamp((this.cur.headX - this.prevHeadX) / dt, -6, 6);
    const headVelZ = clamp((this.cur.headZ - this.prevHeadZ) / dt, -6, 6);
    const bodyVelX = clamp((this.cur.bodyX - this.prevBodyX) / dt, -4, 4);
    this.prevHeadX = this.cur.headX;
    this.prevHeadZ = this.cur.headZ;
    this.prevBodyX = this.cur.bodyX;

    // Intermittent natural window breeze gusts (smooth bell curve, calm stillness between gusts)
    let intermittentGust = 0;
    if (!manualMode && !state.reducedMotion) {
      if (this.breezeGustDuration > 0) {
        this.breezeGustAge += dt;
        const u = clamp(this.breezeGustAge / this.breezeGustDuration, 0, 1);
        const env = Math.pow(Math.sin(u * Math.PI), 1.35);
        intermittentGust = env * this.breezeGustStrength * this.breezeGustDir;
        if (u >= 1) {
          this.breezeGustDuration = 0;
          this.breezeCooldown = 4.2 + Math.random() * 5.2;
        }
      } else {
        this.breezeCooldown -= dt;
        if (this.breezeCooldown <= 0) {
          this.breezeGustAge = 0;
          this.breezeGustDuration = 2.2 + Math.random() * 1.6;
          this.breezeGustDir = Math.random() < 0.68 ? 1 : -1;
          this.breezeGustStrength = 0.55 + Math.random() * 0.45;
        }
      }
    }

    const physScale = this.cur.hairPhysics * hairSpec.swayScale;
    const breezeNow = this.cur.breeze + extraBreeze;
    const gustWaveA =
      (Math.sin(this.time * 1.15) * 0.55 + Math.sin(this.time * 2.1 + 0.8) * 0.45) * breezeNow;
    const gustWaveB =
      (Math.sin(this.time * 0.98 + 1.1) * 0.6 + Math.cos(this.time * 1.85) * 0.4) * breezeNow;
    const gustA = gustWaveA + intermittentGust * (0.45 + breezeNow * 1.4);
    const gustB = gustWaveB + intermittentGust * (0.4 + breezeNow * 1.55);

    const k = hairSpec.springStiffness;
    const c = hairSpec.springDamping;

    const bangsSwayX = clamp(
      this.bangsSpringX.step(
        (-headVelX * 2.4 - bodyVelX * 1.1 + gustA * 3.1) * physScale,
        k * 1.15,
        c * 1.0,
        dt,
      ),
      -5.5,
      5.5,
    );
    const bangsSwayRot = this.bangsSpringRot.step(
      (-headVelZ * 0.036 - this.cur.headZ * 0.044 + gustA * 0.028) * physScale,
      k * 1.05,
      c * 0.96,
      dt,
    );
    const sideLRot = this.sideLSpringRot.step(
      (-headVelX * 0.052 - headVelZ * 0.058 - this.cur.headZ * 0.072 + gustA * 0.068) * physScale,
      k * 0.84,
      c * 0.82,
      dt,
    );
    const sideRRot = this.sideRSpringRot.step(
      (-headVelX * 0.052 - headVelZ * 0.058 - this.cur.headZ * 0.072 + gustB * 0.068) * physScale,
      k * 0.8,
      c * 0.8,
      dt,
    );
    const backHairX = this.backHairSpringX.step(
      (-headVelX * 3.1 - bodyVelX * 1.6 + gustB * 4.8) * physScale,
      k * 0.7,
      c * 0.78,
      dt,
    );
    const backHairRot = this.backHairSpringRot.step(
      (-headVelZ * 0.04 - this.cur.headZ * 0.062 + gustB * 0.046) * physScale,
      k * 0.68,
      c * 0.76,
      dt,
    );

    // 4) Render to 1344x756 logical canvas coordinates
    const W = this.manifest.width;
    const H = this.manifest.height;
    ctx.clearRect(0, 0, W, H);

    const drawImg = (url: string, alpha = 1) => {
      const img = assets.images.get(url);
      if (!img || alpha <= 0.005) return;
      if (alpha < 0.995) {
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = prev * alpha;
        ctx.drawImage(img, 0, 0, W, H);
        ctx.globalAlpha = prev;
      } else {
        ctx.drawImage(img, 0, 0, W, H);
      }
    };

    // ---- LAYER A: Grounded static room, window frame, curtain, chair back, wooden desk ----
    if (vis.roomDesk) {
      drawImg(this.manifest.staticLayers.roomDesk);
    }

    // ---- LAYER B: Real ON/OFF brass lamp & clean steam-free desk mug ----
    if (vis.lamp) {
      const lampUrl = state.lampLit
        ? this.manifest.staticLayers.lampOn
        : this.manifest.staticLayers.lampOff;
      drawImg(lampUrl);
    }
    const hasBreakBody = assets.images.has(this.manifest.bodies.break);
    if (vis.mugDesk && !(state.pose === 'break' && hasBreakBody)) {
      drawImg(this.manifest.staticLayers.mugDesk);
    }

    // ---- LAYER C: Hierarchical 2.5D Xiaoyu Rig (anchored cleanly at desk contact!) ----
    const { pivots } = this.manifest;
    const breathDelta = this.cur.breath - 0.5; // -0.5 .. +0.5
    // Keep elbows, forearms & desk contact edge pinned at 0px vertical lift;
    // breathing expands the chest gently and visibly upward from the desk anchor only.
    const breathScaleAmp =
      (state.pose === 'focus' ? 0.0085 : state.pose === 'doze' ? 0.0125 : 0.0115) *
      (state.reducedMotion ? 0.6 : 1);
    const bodyShiftX = this.cur.bodyX * 7.5;
    const bodyShiftY = hopOffsetY * 0.65;
    const bodyRotRad = this.cur.bodyZ * 0.036; // ~±2.1° soft desk-grounded lean
    const bodyScaleY = 1 + breathDelta * breathScaleAmp;
    const bodyScaleX = 1 - breathDelta * (breathScaleAmp * 0.28);
    const invBodyScaleX = 1 / bodyScaleX;
    const invBodyScaleY = 1 / bodyScaleY;

    // Head local transform relative to neck pivot (rides shoulders cleanly without extra breath bob)
    const headShiftX = this.cur.headX * 8.5;
    const headShiftY = this.cur.headY * 7.8 + hopOffsetY * 0.35;
    const headRotRad = this.cur.headZ * 0.165; // ±9.5° expressive smooth tilt
    // Subtle 2.5D foreshortening when turning head left/right or pitching up/down
    const headScaleX = 1 - Math.abs(this.cur.headX) * 0.036;
    const headScaleY = 1 - Math.abs(this.cur.headY) * 0.026;
    const headSkewX = -this.cur.headX * 0.032;

    ctx.save();
    // Apply Body bone transform around desk contact anchor (so elbows stay grounded!)
    ctx.translate(pivots.torso.x + bodyShiftX, pivots.torso.y + bodyShiftY);
    ctx.rotate(bodyRotRad);
    ctx.scale(bodyScaleX, bodyScaleY);
    ctx.translate(-pivots.torso.x, -pivots.torso.y);

    // C1) Back Hair (behind torso & head — moves opposite in 2.5D depth parallax!)
    if (vis.hairBack) {
      ctx.save();
      ctx.translate(pivots.neck.x + headShiftX, pivots.neck.y + headShiftY);
      ctx.scale(invBodyScaleX, invBodyScaleY);
      ctx.rotate(headRotRad);
      ctx.translate(-pivots.neck.x, -pivots.neck.y);

      const bp = hairSpec.backPivot;
      const backParallaxX = -this.cur.headX * 9.5 + backHairX;
      const backParallaxY = -this.cur.headY * 6.5;
      ctx.translate(bp.x + backParallaxX, bp.y + backParallaxY);
      ctx.rotate(backHairRot);
      ctx.translate(-bp.x, -bp.y);
      drawImg(hairSpec.back);
      ctx.restore();
    }

    // C2) Upper Body + Pose Arms (Idle / Focus Writing / Break Mug / Doze, with graceful fallback to idle)
    // NOTE: Never apply whole-body sine jitter for writingMotion — body-*.webp includes the neck,
    // shoulders, and both arms, so translating it detaches the neck from the head and looks robotic.
    if (vis.body) {
      const requestedBodyUrl = this.manifest.bodies[state.pose];
      const bodyUrl =
        requestedBodyUrl && assets.images.has(requestedBodyUrl)
          ? requestedBodyUrl
          : this.manifest.bodies.idle;
      drawImg(bodyUrl);
    }

    // C3) Head Bone Subtree (Neck -> Head Base -> Eyes/Pupils -> Patches -> Bangs -> Side Hair -> Glasses)
    ctx.save();
    ctx.translate(pivots.neck.x + headShiftX, pivots.neck.y + headShiftY);
    // Cancel torso chest breathing scale so the skull/face/glasses keep crisp rigid proportions
    ctx.scale(invBodyScaleX, invBodyScaleY);
    ctx.rotate(headRotRad);
    ctx.transform(headScaleX, 0, headSkewX, headScaleY, 0, 0);
    ctx.translate(-pivots.neck.x, -pivots.neck.y);

    // Head base (clean scalp cap + face + ears)
    const hasGazeSplit =
      assets.images.has(this.manifest.head.sclera) &&
      assets.images.has(this.manifest.head.irises);

    if (vis.headBase) {
      drawImg(hasGazeSplit && vis.eyesPupils ? this.manifest.head.sclera : this.manifest.head.base);
    }

    // 0px-locked facial feature group (MUST stay at exact 0px offset relative to head-sclera so
    // eye sockets, eye-rim masks, blink patches, and mouth patches NEVER drift or double-up when turning!)
    // True 2.5D depth parallax is carried by backHair (-8px), head skew, glasses (+2.5px), sideLocks (+7.8px), and bangs (+9px).
    ctx.save();

    // Real 60fps Live2D 3-layer eye stack: clean sclera -> shifted full iris -> exact hand-drawn eye-rim mask
    if (vis.eyesPupils && hasGazeSplit) {
      const { rx, ry, maxGazeX, maxGazeY } = this.manifest.eyeSocketRadii;
      const gx = this.cur.gazeX * maxGazeX;
      const gy = this.cur.gazeY * maxGazeY;
      const hasEyeRim = assets.images.has(this.manifest.head.eyeRim);

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(pivots.leftEye.x, pivots.leftEye.y + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(pivots.rightEye.x, pivots.rightEye.y + 4, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.translate(gx, gy);
      drawImg(this.manifest.head.irises);
      ctx.restore();

      // Overlay exact almond eyelashes & lower-eyelid rim ON TOP of moved irises (zero spillover!)
      if (hasEyeRim) {
        drawImg(this.manifest.head.eyeRim);
      }
    }

    // Procedural soft rosy cheek blush (scales smoothly with blush param)
    if (this.cur.blush > 0.02) {
      const bAlpha = this.cur.blush * 0.34;
      for (const pt of [pivots.cheekLeft, pivots.cheekRight]) {
        const g = ctx.createRadialGradient(pt.x, pt.y, 2, pt.x, pt.y, 28);
        g.addColorStop(0, `rgba(244, 128, 122, ${bAlpha})`);
        g.addColorStop(0.6, `rgba(244, 138, 132, ${bAlpha * 0.42})`);
        g.addColorStop(1, 'rgba(244, 138, 132, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, 28, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Coordinate-locked expression eye & mouth patches (0px registration!)
    if (vis.faceOverlay) {
      const avgEyeOpen = (this.cur.eyeOpenL + this.cur.eyeOpenR) * 0.5;
      if (state.expression === 'happy' && avgEyeOpen > 0.35 && assets.images.has(this.manifest.head.eyeHappy)) {
        drawImg(this.manifest.head.eyeHappy, 1);
      } else if (avgEyeOpen < 0.24) {
        drawImg(this.manifest.head.eyeClosed, 1);
      } else if (avgEyeOpen < 0.72) {
        const halfWeight = 1 - Math.abs(avgEyeOpen - 0.48) / 0.26;
        drawImg(this.manifest.head.eyeHalf, clamp(halfWeight + 0.35, 0, 1));
        if (avgEyeOpen < 0.4) {
          drawImg(this.manifest.head.eyeClosed, clamp((0.4 - avgEyeOpen) / 0.16, 0, 1));
        }
      }

      // Crisp 100%-opaque mouth overlay (ZERO translucent double-lip ghosting!)
      const hasLiveSpeechAudio = typeof state.speechLevel === 'number';
      const activelyTalking =
        (!manualMode && (state.speaking || hasLiveSpeechAudio)) ||
        Boolean(manualMode && dbg?.autoTalk);
      if (activelyTalking) {
        if (this.talkVowel === 'a' && assets.images.has(this.manifest.head.mouthTalk)) {
          drawImg(this.manifest.head.mouthTalk, 1);
        } else if (this.talkVowel === 'e' && assets.images.has(this.manifest.head.mouthHappy)) {
          drawImg(this.manifest.head.mouthHappy, 1);
        } else if (this.talkVowel === 'o' && assets.images.has(this.manifest.head.mouthSurprised)) {
          drawImg(this.manifest.head.mouthSurprised, 1);
        } else if (this.talkVowel === 'mid' && assets.images.has(this.manifest.head.mouthMid)) {
          drawImg(this.manifest.head.mouthMid, 1);
        }
        // 'closed' shows the clean gentle smile on head-base directly
      } else if (state.expression === 'surprised' && assets.images.has(this.manifest.head.mouthSurprised)) {
        drawImg(this.manifest.head.mouthSurprised, 1);
      } else if (this.cur.mouthOpen > 0.14) {
        // Manual debug slider steps cleanly across 4 crisp opaque shapes
        if (this.cur.mouthOpen >= 0.72 && assets.images.has(this.manifest.head.mouthTalk)) {
          drawImg(this.manifest.head.mouthTalk, 1);
        } else if (this.cur.mouthOpen >= 0.42 && assets.images.has(this.manifest.head.mouthHappy)) {
          drawImg(this.manifest.head.mouthHappy, 1);
        } else if (assets.images.has(this.manifest.head.mouthMid)) {
          drawImg(this.manifest.head.mouthMid, 1);
        }
      } else if (state.expression === 'happy' && assets.images.has(this.manifest.head.mouthHappy)) {
        drawImg(this.manifest.head.mouthHappy, 1);
      }
    }

    // Optional gold round glasses (inherits full head + feature parallax!)
    if (vis.glasses && state.glassesOn) {
      ctx.save();
      ctx.translate(this.cur.headX * 3.0, this.cur.headY * 1.9);
      drawImg(this.manifest.accessories.glasses);
      ctx.restore();
    }

    ctx.restore(); // end feature parallax

    // C4) Front Hair & Independent Spring-Physics Side Locks (largest forward 2.5D parallax!)
    if (vis.hairFront) {
      // Left dangling side lock
      ctx.save();
      const sl = hairSpec.sideLeftPivot;
      ctx.translate(sl.x + this.cur.headX * 7.5 + bangsSwayX * 0.45, sl.y + this.cur.headY * 5.8);
      ctx.rotate(sideLRot);
      ctx.translate(-sl.x, -sl.y);
      drawImg(hairSpec.sideLeft);
      ctx.restore();

      // Right dangling side lock
      ctx.save();
      const sr = hairSpec.sideRightPivot;
      ctx.translate(sr.x + this.cur.headX * 7.5 + bangsSwayX * 0.45, sr.y + this.cur.headY * 5.8);
      ctx.rotate(sideRRot);
      ctx.translate(-sr.x, -sr.y);
      drawImg(hairSpec.sideRight);
      ctx.restore();

      // Front wispy bangs
      ctx.save();
      const bgp = hairSpec.bangsPivot;
      ctx.translate(bgp.x + this.cur.headX * 7.8 + bangsSwayX, bgp.y + this.cur.headY * 6.2);
      ctx.rotate(bangsSwayRot);
      ctx.translate(-bgp.x, -bgp.y);
      drawImg(hairSpec.bangs);
      ctx.restore();
    }

    ctx.restore(); // end Head bone
    ctx.restore(); // end Body bone

    // ---- LAYER D: Warm brass desk lamp light cone, subtle rim warmth & live tea steam ----
    this.renderDeskAtmosphere(ctx, state, dt, hasBreakBody);
  }

  private renderDeskAtmosphere(
    ctx: CanvasRenderingContext2D,
    state: CompanionRuntimeState,
    dt: number,
    hasBreakBody: boolean,
  ) {
    const W = this.manifest.width;
    const H = this.manifest.height;
    const { pivots } = this.manifest;

    // 1) Warm lamp radial glow & subtle golden bounce on desk/left shoulder when lit
    if (state.lampLit) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const pulse = 0.94 + Math.sin(this.time * 1.45) * 0.06;
      const lx = pivots.lampBulb.x;
      const ly = pivots.lampBulb.y;
      const lampGrad = ctx.createRadialGradient(lx, ly, 8, lx + 45, ly + 85, 360);
      lampGrad.addColorStop(0, `rgba(255, 232, 168, ${0.34 * pulse})`);
      lampGrad.addColorStop(0.38, `rgba(252, 198, 112, ${0.14 * pulse})`);
      lampGrad.addColorStop(1, 'rgba(252, 198, 112, 0)');
      ctx.fillStyle = lampGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      // Floating golden dust motes inside the brass lamp light cone
      for (const m of this.dustMotes) {
        m.nx += m.vx * dt + Math.sin(this.time * 0.85 + m.phase) * 0.00018;
        m.ny += m.vy * dt;
        if (m.ny < 0.42 || m.nx < 0.13 || m.nx > 0.39) {
          m.nx = 0.17 + Math.random() * 0.19;
          m.ny = 0.85 + Math.random() * 0.05;
        }
        const dx = (m.nx - 0.255) / 0.13;
        const dy = (m.ny - 0.65) / 0.21;
        const coneMask = Math.max(0, 1 - Math.hypot(dx, dy));
        const twinkle = 0.55 + 0.45 * Math.sin(this.time * 2.1 + m.phase);
        const alpha = coneMask * twinkle * 0.58;
        if (alpha <= 0.02) continue;
        ctx.fillStyle = `rgba(255, 234, 178, ${alpha})`;
        ctx.beginPath();
        ctx.arc(m.nx * W, m.ny * H, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2) Live curling hot tea steam rising cleanly from exact mug rim (desk OR hands in break!)
    this.steamSpawnAcc += dt;
    if (this.steamSpawnAcc >= 0.38) {
      this.steamSpawnAcc = 0;
      const rim =
        state.pose === 'break' && hasBreakBody ? pivots.mugBreakRim : pivots.mugDeskRim;
      this.steamPuffs.push({
        x: rim.x + (Math.random() - 0.5) * 18,
        y: rim.y,
        age: 0,
        maxAge: 2.9 + Math.random() * 1.1,
        r: 9 + Math.random() * 4,
        driftPhase: Math.random() * Math.PI * 2,
        driftAmp: 7 + Math.random() * 6,
      });
    }

    for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
      const pf = this.steamPuffs[i];
      if (!pf) continue;
      pf.age += dt;
      if (pf.age >= pf.maxAge) {
        this.steamPuffs.splice(i, 1);
        continue;
      }
      const t = pf.age / pf.maxAge;
      const rise = t * 115;
      const cx = pf.x + Math.sin(t * 4.4 + pf.driftPhase) * pf.driftAmp * (0.45 + t);
      const cy = pf.y - rise;
      const rad = pf.r * (1 + t * 2.5);
      const alpha = Math.sin(t * Math.PI) * 0.2;

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(255, 250, 244, ${alpha})`);
      grad.addColorStop(0.55, `rgba(248, 242, 234, ${alpha * 0.42})`);
      grad.addColorStop(1, 'rgba(248, 242, 234, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
