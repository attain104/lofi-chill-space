import {
  DEFAULT_RIG_PARAMS,
  type RigBehaviorProfile,
  type RigMotionType,
  type RigParams,
} from '../companionRigTypes';
import {
  DEFAULT_WARM_BEHAVIOR_PROFILE,
  type CompanionRuntimeState,
} from './manifest';
import { clamp, lerp, naturalBreathWave, smoothstep } from './mathAndSpring';

export type TalkVowel = 'closed' | 'mid' | 'e' | 'a' | 'o';

export interface BehaviorStepOutput {
  params: RigParams;
  talkVowel: TalkVowel;
  hopOffsetY: number;
  extraBreeze: number;
  adjustGlassesWeight: number;
  adjustGlassesArmWeight: number;
  adjustGlassesArmLift: number;
  adjustGlassesContact: number;
  glassesLiftY: number;
  glintProgress: number;
  glintAlpha: number;
  writingSpeakWeight: number;
  isBlinking: boolean;
  activeMotion: 'none' | RigMotionType;
}

export class RigBehaviorController {
  private readonly profile: RigBehaviorProfile;

  // Smoothed active parameter values
  private cur: RigParams;

  // Continuous accumulated breathing phase (zero phase jump when switching poses)
  private breathPhase = 0;

  // Smoothed speaking attenuation for the foreground writing/typing hand
  private writingSpeakWeight = 1;

  // Autonomous blink state machine
  private blinkTimer = 2.8;
  private blinkPhase = 0; // >0 while actively blinking
  private blinkDuration = 0.17;
  private pendingDoubleBlink = false;
  private inDoubleBlink = false;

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
  private pointerVelX = 0;
  private pointerVelY = 0;
  private pointerIdleAge = 10;

  // Natural micro-saccades so idle eyes feel genuinely alive without shifting head
  private microSaccadeTimer = 1.6;
  private microSaccadeX = 0;
  private microSaccadeY = 0;

  // Pose transition tracker for crisp settling when entering doze or switching stances
  private lastPose: CompanionRuntimeState['pose'] | null = null;
  private poseSettleRemaining = 0;

  // Natural multi-vowel speech lip-sync state machine (zero alpha ghosting!)
  private talkVowel: TalkVowel = 'closed';
  private talkStepTimer = 0;
  private talkBurstRemaining = 0;
  private wasTalking = false;
  private smoothedSpeechLevel = 0;
  private audioLipHoldTimer = 0;
  private audioMidAlt = false;

  // One-shot reaction impulses & adjust_glasses arbitration
  private motionType: 'none' | RigMotionType = 'none';
  private motionAge = 0;
  private motionDuration = 0;
  private adjustGlassesMode: 'pending' | 'active' | 'fallback-nod' = 'pending';
  private adjustGlassesAborted = false;
  private adjustGlassesAbortFade = 1;

  constructor(profile: RigBehaviorProfile = DEFAULT_WARM_BEHAVIOR_PROFILE) {
    this.profile = profile;
    this.cur = {
      ...DEFAULT_RIG_PARAMS,
      blush: profile.idleBlush,
    };
  }

  triggerMotion(type: RigMotionType) {
    // Cool/rational personas suppress playful hops in favor of a calm subtle nod
    const effectiveType: RigMotionType =
      type === 'hop' && !this.profile.allowHop ? 'subtle_nod' : type;
    // Prevent redundant spam-restarting the exact same adjust_glasses gesture during its active raise/contact phase
    if (
      effectiveType === 'adjust_glasses' &&
      this.motionType === 'adjust_glasses' &&
      !this.adjustGlassesAborted &&
      this.motionAge < this.motionDuration * 0.72
    ) {
      return;
    }
    this.motionType = effectiveType;
    this.motionAge = 0;
    this.adjustGlassesMode = 'pending';
    this.adjustGlassesAborted = false;
    this.adjustGlassesAbortFade = 1;
    switch (effectiveType) {
      case 'nod':
        this.motionDuration = 0.95;
        break;
      case 'subtle_nod':
        this.motionDuration = 0.78;
        break;
      case 'tilt':
        this.motionDuration = 1.4;
        break;
      case 'glance_away':
        this.motionDuration = 1.55;
        break;
      case 'adjust_glasses':
        this.motionDuration = 1.35;
        break;
      case 'hop':
        this.motionDuration = 0.65;
        break;
      case 'breeze':
        this.motionDuration = 2.2;
        break;
    }
  }

  getActiveMotion(): 'none' | RigMotionType {
    return this.motionType;
  }

  isBlinkingNow(): boolean {
    return this.blinkPhase > 0;
  }

  getSnapshotParams(): RigParams {
    return { ...this.cur };
  }

  private stepBlink(dt: number, state: CompanionRuntimeState, manualMode: boolean): number {
    if (state.pose === 'doze' || state.expression === 'sleepy') {
      this.blinkPhase = 0;
      this.pendingDoubleBlink = false;
      this.inDoubleBlink = false;
      return state.pose === 'doze' ? 0 : 0.46;
    }

    // Happy smiling eyes are already crescent-closed; never blink open into eyeHalf mid-smile
    if (!manualMode && state.expression === 'happy') {
      this.blinkPhase = 0;
      this.pendingDoubleBlink = false;
      this.inDoubleBlink = false;
      return 1;
    }

    if (this.blinkPhase > 0) {
      this.blinkPhase += dt;
      const u = this.blinkPhase / this.blinkDuration;
      if (u >= 1) {
        this.blinkPhase = 0;
        if (this.pendingDoubleBlink) {
          this.pendingDoubleBlink = false;
          this.inDoubleBlink = true;
          this.blinkTimer = 0.09;
        } else {
          this.inDoubleBlink = false;
          this.blinkTimer = 2.6 + Math.random() * 3.8;
        }
        return 1;
      }
      // Crisp anime blink: fast close (0..0.32), genuine closed hold (0.32..0.52), soft open (0.52..1)
      if (u < 0.32) {
        return 1 - smoothstep(0, 0.32, u);
      }
      if (u < 0.52) {
        return 0;
      }
      return smoothstep(0.52, 1, u);
    }

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkPhase = 0.001;
      this.blinkDuration = 0.16 + Math.random() * 0.05;
      // Never recursively chain a 3rd blink from a double blink
      this.pendingDoubleBlink = !this.inDoubleBlink && Math.random() < 0.22;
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

    let desired: TalkVowel;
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

  step(dt: number, time: number, state: CompanionRuntimeState): BehaviorStepOutput {
    const dbg = state.debug;
    const manualMode = Boolean(dbg?.enabled);

    // 1) Compute target parameters
    const target: RigParams = manualMode && dbg
      ? { ...dbg.params }
      : { ...DEFAULT_RIG_PARAMS };

    // Autonomous breathing (continuous phase accumulator — zero phase jump when changing poses)
    if (!manualMode || dbg?.autoBreath) {
      const cycleSec = state.pose === 'doze' ? 6.0 : state.pose === 'focus' ? 5.3 : 4.6;
      this.breathPhase = (this.breathPhase + dt / cycleSec) % 1;
      target.breath = naturalBreathWave(this.breathPhase);
    }

    // Autonomous blinking
    let activelyBlinking = false;
    if (!manualMode || dbg?.autoBlink) {
      const openVal = this.stepBlink(dt, state, manualMode);
      activelyBlinking = this.blinkPhase > 0;
      target.eyeOpenL = manualMode ? Math.min(target.eyeOpenL, openVal) : openVal;
      target.eyeOpenR = manualMode ? Math.min(target.eyeOpenR, openVal) : openVal;
    }

    // Smooth writing-hand pause when speaking so the pen/hand never snaps abruptly
    const targetWriteSpeak = state.speaking ? 0.22 : 1;
    this.writingSpeakWeight = lerp(
      this.writingSpeakWeight,
      targetWriteSpeak,
      1 - Math.exp(-8 * dt),
    );

    // Track pose switches so head settles rapidly into doze without lagging behind body-doze
    if (this.lastPose !== null && this.lastPose !== state.pose) {
      this.poseSettleRemaining = state.pose === 'doze' ? 0.35 : 0.22;
    }
    this.lastPose = state.pose;
    if (this.poseSettleRemaining > 0) {
      this.poseSettleRemaining = Math.max(0, this.poseSettleRemaining - dt);
    }

    // Track pointer motion age & velocity for crisp eye-lead 2.5D follow,
    // while a parked cursor gracefully hands control back to organic idle glances.
    const safeDt = Math.max(0.004, dt);
    if (state.pointerActive) {
      const dpx = state.pointerX - this.lastPointerX;
      const dpy = state.pointerY - this.lastPointerY;
      if (Math.abs(dpx) > 0.004 || Math.abs(dpy) > 0.004) {
        this.pointerIdleAge = 0;
        this.pointerVelX = lerp(this.pointerVelX, clamp(dpx / safeDt, -4, 4), 0.35);
        this.pointerVelY = lerp(this.pointerVelY, clamp(dpy / safeDt, -4, 4), 0.35);
        this.lastPointerX = state.pointerX;
        this.lastPointerY = state.pointerY;
      } else {
        this.pointerIdleAge += dt;
        const decay = Math.exp(-10 * dt);
        this.pointerVelX *= decay;
        this.pointerVelY *= decay;
      }
    } else {
      this.pointerIdleAge = Math.min(10, this.pointerIdleAge + dt * 2.5);
      const decay = Math.exp(-10 * dt);
      this.pointerVelX *= decay;
      this.pointerVelY *= decay;
    }

    const motionScale = state.reducedMotion ? 0.45 : 1;

    // Subtle physiological micro-saccades in idle / break (never moves head, disabled in focus/doze/manual)
    if (!manualMode && (state.pose === 'idle' || state.pose === 'break')) {
      this.microSaccadeTimer -= dt;
      if (this.microSaccadeTimer <= 0) {
        this.microSaccadeTimer = 1.45 + Math.random() * 1.85;
        this.microSaccadeX = (Math.random() - 0.5) * 0.11 * motionScale;
        this.microSaccadeY = (Math.random() - 0.5) * 0.065 * motionScale;
      }
    } else {
      this.microSaccadeX = 0;
      this.microSaccadeY = 0;
    }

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

      const profile = this.profile;
      const px = state.pointerActive ? clamp(state.pointerX, -1, 1) : 0;
      const py = state.pointerActive ? clamp(state.pointerY, -1, 1) : 0;
      const follow = state.pointerActive ? 1 - smoothstep(2.8, 5.6, this.pointerIdleAge) : 0;
      const ptrW = follow * (state.reducedMotion ? 0.55 : 1);
      const idleW = (1 - follow * 0.85) * motionScale;
      const ptrHeadScale = profile.pointerHeadScale;
      const ptrTiltScale = profile.pointerTiltScale;
      const idleTiltScale = profile.idleTiltScale;
      const idleHeadScale = Math.min(1, 0.25 + ptrHeadScale * 0.75);

      const subtleWanderX =
        (Math.sin(time * 0.34) * 0.065 + Math.sin(time * 0.59 + 1.4) * 0.035) * idleHeadScale;
      const subtleWanderY = Math.cos(time * 0.28) * 0.045 * idleHeadScale;

      if (state.pose === 'focus') {
        const glancingUp = this.focusGlanceRemaining > 0 || state.speaking;
        // Keep head & torso calm and rock-steady while writing; lift gently when glancing up or speaking
        target.headX = glancingUp ? px * 0.48 * ptrW * ptrHeadScale : -0.1 * idleHeadScale;
        target.headY = glancingUp ? -0.04 + py * 0.26 * ptrW * ptrHeadScale : 0.34;
        target.headZ = glancingUp
          ? px * 0.2 * ptrW * ptrTiltScale + 0.08 * idleTiltScale
          : -0.08 * idleTiltScale;
        target.bodyX = 0;
        target.bodyZ = glancingUp ? px * 0.08 * ptrW * ptrTiltScale : 0;
        target.gazeX = glancingUp ? px * 0.76 * ptrW : this.focusGazeX;
        target.gazeY = glancingUp ? py * 0.52 * ptrW : this.focusGazeY;
        target.breeze = 0.22 * motionScale;
        target.writingMotion = 0;
      } else if (state.pose === 'break') {
        target.headX = clamp(
          px * 0.68 * ptrW * ptrHeadScale +
            (this.idleHeadX * 0.9 * idleHeadScale + subtleWanderX) * idleW,
          -1,
          1,
        );
        target.headY = clamp(
          -0.04 +
            py * 0.45 * ptrW * ptrHeadScale +
            (this.idleHeadY * 0.85 * idleHeadScale + subtleWanderY) * idleW,
          -1,
          1,
        );
        target.headZ = clamp(
          px * 0.32 * ptrW * ptrTiltScale +
            (this.idleHeadZ + Math.sin(time * 0.36) * 0.055) * idleTiltScale * idleW,
          -1,
          1,
        );
        target.bodyX = 0;
        target.bodyZ = clamp(
          px * 0.14 * ptrW * ptrTiltScale + this.idleHeadX * 0.07 * idleTiltScale * idleW,
          -0.3,
          0.3,
        );
        const eyeLeadX = clamp(this.pointerVelX * 0.055, -0.16, 0.16) * ptrW;
        const eyeLeadY = clamp(this.pointerVelY * 0.04, -0.1, 0.1) * ptrW;
        target.gazeX = clamp(px * 0.88 * ptrW + eyeLeadX + this.idleGazeX * idleW + this.microSaccadeX, -1, 1);
        target.gazeY = clamp(py * 0.72 * ptrW + eyeLeadY + this.idleGazeY * idleW + this.microSaccadeY, -1, 1);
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
        target.headX = clamp(
          px * 0.74 * ptrW * ptrHeadScale +
            (this.idleHeadX * idleHeadScale + subtleWanderX) * idleW,
          -1,
          1,
        );
        target.headY = clamp(
          py * 0.5 * ptrW * ptrHeadScale +
            (this.idleHeadY * idleHeadScale + subtleWanderY) * idleW,
          -1,
          1,
        );
        target.headZ = clamp(
          px * 0.34 * ptrW * ptrTiltScale +
            (this.idleHeadZ + Math.sin(time * 0.34) * 0.05) * idleTiltScale * idleW,
          -1,
          1,
        );
        target.bodyX = 0;
        target.bodyZ = clamp(
          px * 0.16 * ptrW * ptrTiltScale + this.idleHeadX * 0.08 * idleTiltScale * idleW,
          -0.3,
          0.3,
        );
        const eyeLeadX = clamp(this.pointerVelX * 0.055, -0.16, 0.16) * ptrW;
        const eyeLeadY = clamp(this.pointerVelY * 0.04, -0.1, 0.1) * ptrW;
        target.gazeX = clamp(px * 0.92 * ptrW + eyeLeadX + this.idleGazeX * idleW + this.microSaccadeX, -1, 1);
        target.gazeY = clamp(py * 0.78 * ptrW + eyeLeadY + this.idleGazeY * idleW + this.microSaccadeY, -1, 1);
        target.breeze = 0.34 * motionScale;
        target.writingMotion = 0;
      }

      // Soft organic head-tilt warmth only while relaxing in idle/break with music
      // (never bob headY or rock/slide torso, and stay completely calm during focus/doze)
      if (state.musicPlaying && (state.pose === 'idle' || state.pose === 'break')) {
        const moodEnvelope = 0.45 + 0.55 * Math.sin(time * 0.21);
        target.headZ = clamp(
          target.headZ +
            Math.sin(time * 1.05) *
              0.065 *
              moodEnvelope *
              motionScale *
              profile.musicSwayScale,
          -1,
          1,
        );
      }

      // Expression blush strictly driven by character behaviorProfile
      let baseBlush: number;
      if (state.expression === 'blush') {
        baseBlush = Math.min(0.85, profile.blushMax);
      } else if (state.expression === 'happy') {
        baseBlush = profile.happyBlush;
      } else if (
        state.expression === 'cool' ||
        state.expression === 'think' ||
        state.expression === 'smirk'
      ) {
        baseBlush = 0;
      } else if (state.speaking) {
        baseBlush = profile.speakingBlush;
      } else {
        baseBlush = profile.idleBlush;
      }
      target.blush = clamp(
        baseBlush + state.reactionBoost * profile.reactionBlushScale,
        0,
        profile.blushMax,
      );

      // Suppress lip-sync while sleeping in doze pose so closed-eye character never flaps mouth
      if (state.pose === 'doze') {
        this.smoothedSpeechLevel = 0;
        target.mouthOpen = this.stepLipSync(dt, false);
      } else if (typeof state.speechLevel === 'number') {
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

    // One-shot motion impulses (pose-safe, desk-grounded, and reducedMotion-aware —
    // physical pose gates apply in BOTH autonomous and manual debug modes!)
    let hopOffsetY = 0;
    let extraBreeze = 0;
    let adjustGlassesWeight = 0;
    let adjustGlassesArmWeight = 0;
    let adjustGlassesArmLift = 0;
    let adjustGlassesContact = 0;
    let glassesLiftY = 0;
    let glintProgress = 0;
    let glintAlpha = 0;

    if (this.motionType !== 'none') {
      const isDozePose = state.pose === 'doze';
      const isFocusPose = state.pose === 'focus';
      const isBreakPose = state.pose === 'break';
      const glassesVisible = state.glassesOn && (dbg ? dbg.visibility.glasses : true);

      // Entering doze immediately cancels any pending one-shot motion so it never resurrects mid-way upon waking
      if (isDozePose) {
        this.motionType = 'none';
        this.motionAge = 0;
        this.adjustGlassesMode = 'pending';
        this.adjustGlassesAborted = false;
        this.adjustGlassesAbortFade = 1;
      } else {
        this.motionAge += dt;
        const u = clamp(this.motionAge / Math.max(0.01, this.motionDuration), 0, 1);
        const env = Math.sin(u * Math.PI);
        const env2 = env * env;
        const gScale = motionScale;

        if (this.motionType === 'nod') {
          // Smooth downward-only nod (never jerks the chin abruptly upward)
          const amp = isFocusPose ? 0.2 : 0.36;
          target.headY = clamp(target.headY + env2 * amp * gScale, -1, 1);
          target.headZ = clamp(target.headZ + 0.06 * env * gScale, -1, 1);
        } else if (this.motionType === 'subtle_nod') {
          // Understated downward-only acknowledgment (safe for crisp collars & cool personas)
          const amp = isFocusPose ? 0.18 : 0.32;
          target.headY = clamp(target.headY + env2 * amp * gScale, -1, 1);
          target.headZ = clamp(target.headZ + 0.035 * env * gScale, -1, 1);
          target.gazeY = clamp(target.gazeY + 0.1 * env * gScale, -1, 1);
        } else if (this.motionType === 'tilt' && !isFocusPose) {
          // Restrained warm head tilt without rocking elbows off the desk
          target.headZ = clamp(target.headZ + 0.38 * env2 * gScale, -1, 1);
          target.headX = clamp(target.headX + 0.14 * env2 * gScale, -1, 1);
        } else if (this.motionType === 'glance_away') {
          target.gazeX = clamp(target.gazeX + 0.72 * env * gScale, -1, 1);
          target.gazeY = clamp(target.gazeY - 0.1 * env * gScale, -1, 1);
          if (!isFocusPose) {
            target.headX = clamp(target.headX + 0.3 * env * gScale, -1, 1);
            target.headZ = clamp(target.headZ + 0.06 * env * gScale, -1, 1);
          }
        } else if (this.motionType === 'adjust_glasses') {
          // Lock mode on the first active frame so mid-motion toggles never snap between curves
          if (this.adjustGlassesMode === 'pending') {
            this.adjustGlassesMode =
              glassesVisible && !isFocusPose && !isBreakPose ? 'active' : 'fallback-nod';
          }
          if (this.adjustGlassesMode === 'active') {
            if (!glassesVisible || isFocusPose || isBreakPose) {
              this.adjustGlassesAborted = true;
            }
            if (this.adjustGlassesAborted) {
              this.adjustGlassesAbortFade = Math.max(0, this.adjustGlassesAbortFade - dt / 0.18);
            }
            const fade = this.adjustGlassesAbortFade;
            if (fade > 0.001) {
              adjustGlassesArmLift =
                smoothstep(0.11, 0.42, u) * (1 - smoothstep(0.7, 0.9, u)) * fade;
              adjustGlassesArmWeight =
                smoothstep(0.11, 0.2, u) * (1 - smoothstep(0.8, 0.89, u)) * fade;
              adjustGlassesContact =
                smoothstep(0.4, 0.5, u) * (1 - smoothstep(0.68, 0.76, u)) * fade;
              adjustGlassesWeight =
                smoothstep(0.04, 0.14, u) * (1 - smoothstep(0.86, 0.96, u)) * fade;
              glassesLiftY =
                -2.2 *
                smoothstep(0.46, 0.58, u) *
                (1 - smoothstep(0.64, 0.76, u)) *
                gScale *
                fade;
              // Strictly monotonic 0 -> 1 lens-glint sweep (never stalls or reverses!)
              if (u >= 0.52 && u <= 0.82) {
                glintProgress = clamp((u - 0.52) / 0.3, 0, 1);
                glintAlpha =
                  Math.sin(glintProgress * Math.PI) * (state.reducedMotion ? 0.24 : 0.48) * fade;
              }
              // Calm head stabilization while fingertips make contact with glasses bridge
              if (!manualMode && adjustGlassesContact > 0.01) {
                const damp = 1 - adjustGlassesContact * 0.55;
                target.headX *= damp;
                target.headZ *= damp;
              }
              target.headY = clamp(target.headY + 0.12 * adjustGlassesArmLift * gScale, -1, 1);
              target.headZ = clamp(target.headZ - 0.05 * adjustGlassesArmLift * gScale, -1, 1);
              target.gazeY = clamp(target.gazeY - 0.1 * adjustGlassesContact * gScale, -1, 1);
            } else {
              this.motionType = 'none';
            }
          } else {
            // Gracefully fall back to a calm subtle nod when glasses are off or hands are busy (focus/break)
            target.headY = clamp(target.headY + env2 * 0.24 * gScale, -1, 1);
            target.gazeY = clamp(target.gazeY + 0.08 * env * gScale, -1, 1);
          }
        } else if (this.motionType === 'hop' && this.profile.allowHop && !isFocusPose) {
          // Desk-grounded cheerful seated bounce (gentle head lift, elbows stay 100% pinned!)
          hopOffsetY = -Math.sin(u * Math.PI) * 3.2 * gScale;
          target.headY = clamp(target.headY - 0.12 * env2 * gScale, -1, 1);
        } else if (this.motionType === 'breeze') {
          extraBreeze = env * 1.35 * gScale;
        }

        if (u >= 1) {
          this.motionType = 'none';
          this.adjustGlassesMode = 'pending';
          this.adjustGlassesAborted = false;
          this.adjustGlassesAbortFade = 1;
        }
      }
    }

    // 2) Smooth parameter interpolation (eye-lead gaze faster than head; crisp settle entering doze)
    const smoothFast = 1 - Math.exp(-16 * dt);
    const smoothMed = 1 - Math.exp(-7.5 * dt);
    const smoothHead =
      !manualMode && state.pose === 'doze' && this.poseSettleRemaining > 0
        ? 1 - Math.exp(-14 * dt)
        : !manualMode && state.pose === 'focus'
          ? 1 - Math.exp(-3.4 * dt)
          : smoothMed;
    const smoothGaze =
      !manualMode && state.pose === 'focus' && this.focusGlanceRemaining <= 0 && !state.speaking
        ? 1 - Math.exp(-4.5 * dt)
        : smoothFast;
    this.cur.headX = lerp(this.cur.headX, target.headX, smoothHead);
    this.cur.headY = lerp(this.cur.headY, target.headY, smoothHead);
    this.cur.headZ = lerp(this.cur.headZ, target.headZ, smoothHead);
    // Assign eyeOpen directly during an active autonomous blink so 60Hz frames truly hit 0 (closed)
    if (activelyBlinking) {
      this.cur.eyeOpenL = target.eyeOpenL;
      this.cur.eyeOpenR = target.eyeOpenR;
    } else {
      this.cur.eyeOpenL = lerp(this.cur.eyeOpenL, target.eyeOpenL, smoothFast);
      this.cur.eyeOpenR = lerp(this.cur.eyeOpenR, target.eyeOpenR, smoothFast);
    }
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

    return {
      params: this.cur,
      talkVowel: this.talkVowel,
      hopOffsetY,
      extraBreeze,
      adjustGlassesWeight,
      adjustGlassesArmWeight,
      adjustGlassesArmLift,
      adjustGlassesContact,
      glassesLiftY,
      glintProgress,
      glintAlpha,
      writingSpeakWeight: this.writingSpeakWeight,
      isBlinking: activelyBlinking,
      activeMotion: this.motionType,
    };
  }
}
