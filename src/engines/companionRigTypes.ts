import type { BuiltinBackgroundId, RigHairstyleId, RigRenderMode } from '../types';

export type { RigHairstyleId, RigRenderMode };
export type RigActiveBackend = 'canvas-2d-classic' | 'canvas-2d-enhanced' | 'webgl2-mesh' | 'webgl1-mesh';

export interface RigRenderStats {
  requestedMode: RigRenderMode;
  renderBackend: RigActiveBackend;
  meshVertices: number;
  drawCalls: number;
  fallbackActive: boolean;
}
export type RigPoseId = 'idle' | 'focus' | 'break' | 'doze';
export type RigExpressionId =
  | 'calm'
  | 'happy'
  | 'sleepy'
  | 'surprised'
  | 'blush'
  | 'cool'
  | 'think'
  | 'smirk';
export type RigMotionType =
  | 'nod'
  | 'tilt'
  | 'hop'
  | 'breeze'
  | 'subtle_nod'
  | 'glance_away'
  | 'adjust_glasses';

export interface RigMotionEnvelope {
  maxHeadShiftX: number;
  maxHeadShiftY: number;
  /** Multiplier applied when headY < 0 (looking upward) to keep jaw seated on neck */
  headPitchUpScale?: number;
  maxHeadRotRad: number;
  maxHeadSkewX: number;
  /** Optional combined lateral shift ceiling at head/jaw level (translation + rotation + skew) */
  maxJawCompositeShiftX?: number;
  maxBodyShiftX?: number;
  maxBodyRotRad?: number;
  /** Fraction of head shift carried by foreground doze palm to prevent chin clipping */
  dozeHandHeadFollowX?: number;
  dozeHandHeadFollowY?: number;
  /** Wrist pivot for subtle wrist-anchored doze palm tilt so wrist never detaches from sleeve */
  dozeHandPivot?: RigPoint;
}

export interface RigBehaviorProfile {
  archetype: 'warm' | 'cool-rational';
  idleBlush: number;
  speakingBlush: number;
  happyBlush: number;
  blushMax: number;
  reactionBlushScale: number;
  allowHop: boolean;
  pointerHeadScale: number;
  pointerTiltScale: number;
  idleTiltScale: number;
  musicSwayScale: number;
  defaultChatExpression: RigExpressionId;
  defaultReplyExpression: RigExpressionId;
  defaultBreakExpression: RigExpressionId;
  defaultOpenChatMotion: RigMotionType;
  defaultReplyMotion: RigMotionType;
  defaultCheerMotion: RigMotionType;
}

export interface DeskPropSpec {
  id: string;
  label: string;
  description: string;
  layer: 'behind-body' | 'front-desk';
  hitRect: RigHitRect;
  /** Optional draw bounding box on 1344x756 logical canvas (defaults to hitRect when omitted) */
  drawRect?: RigHitRect;
  defaultState: string;
  stateOrder: string[];
  /** Maps state key -> transparent RGBA WebP path (gracefully skipped if file not yet loaded) */
  stateAssets: Record<string, string>;
  stateLabels?: Record<string, string>;
  /** Optional milestone ID required to unlock this interactive prop (undefined = unlocked by default) */
  unlockMilestoneId?: string;
  /** Optional reaction lines spoken/shown when switching into a state */
  interactionLines?: Record<string, string[]>;
  motionOnClick?: RigMotionType;
  expressionOnClick?: RigExpressionId;
  ambientEffect?:
    | 'steam'
    | 'pulse-red'
    | 'candle-glow'
    | 'music-notes'
    | 'hourglass-sand'
    | 'flip-clock'
    | 'none';
  effectPivot?: RigPoint;
}

export interface PetSpriteSet {
  idle: string;
  focus: string;
  break: string;
  alert: string;
  sleep: string;
  cheer?: string;
  glasses?: string;
}

export interface RigPoint {
  x: number;
  y: number;
}

export interface RigHitRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface RigHitRegions {
  lamp: RigHitRect;
  companion: RigHitRect;
  notebook: RigHitRect;
  mug: RigHitRect;
}

export interface RigForegroundArms {
  /** Isolated resting right forearm + hand paired with bodies.idleBase during adjust_glasses transition */
  idleRightArm?: string;
  /** Isolated writing hand + fountain pen animated over bodies.focusBase */
  focusPen?: string;
  /** Wrist/cuff pivot for gentle cursive pen-writing oscillation */
  focusPenPivot?: RigPoint;
  /** Isolated raised palm/fingers rendered after head-base in doze pose so cheek never clips palm */
  dozeHand?: string;
  /** Optional glasses-adjusting foreground hand overlay for cool/rational reaction */
  adjustGlasses?: string;
  /** Elbow pivot (in logical 1344x756 body space) for smooth raised-arm adjust_glasses swing */
  adjustGlassesPivot?: RigPoint;
  /** Rest fingertip anchor on arm-adjust-glasses.webp (logical 1344x756) */
  adjustGlassesTipAnchor?: RigPoint;
  /** Target nose-bridge contact anchor on acc-glasses.webp (head-local 1344x756) */
  glassesBridgeAnchor?: RigPoint;
}

export interface RigParams {
  /** Head horizontal 2.5D yaw (-1 left .. +1 right) */
  headX: number;
  /** Head vertical 2.5D pitch (-1 up .. +1 down) */
  headY: number;
  /** Head roll tilt (-1 left .. +1 right) */
  headZ: number;
  /** Left eye openness (0 closed .. 1 open) */
  eyeOpenL: number;
  /** Right eye openness (0 closed .. 1 open) */
  eyeOpenR: number;
  /** Pupil horizontal gaze (-1 left .. +1 right) */
  gazeX: number;
  /** Pupil vertical gaze (-1 up .. +1 down) */
  gazeY: number;
  /** Mouth open amount (0 closed .. 1 talking open) */
  mouthOpen: number;
  /** Cheek blush intensity (0 .. 1) */
  blush: number;
  /** Upper-body horizontal shift (-1 .. +1) */
  bodyX: number;
  /** Upper-body subtle tilt (-1 .. +1) */
  bodyZ: number;
  /** Breathing phase displacement (0 .. 1) */
  breath: number;
  /** Hair secondary spring physics multiplier (0 .. 2) */
  hairPhysics: number;
  /** Gentle window breeze strength (0 .. 1) */
  breeze: number;
  /** Pen-writing micro-motion strength in focus pose (0 .. 1) */
  writingMotion: number;
}

export interface RigLayerVisibility {
  roomDesk: boolean;
  lamp: boolean;
  mugDesk: boolean;
  hairBack: boolean;
  body: boolean;
  headBase: boolean;
  eyesPupils: boolean;
  faceOverlay: boolean;
  hairFront: boolean;
  glasses: boolean;
}

export interface RigDebugOverrides {
  enabled: boolean;
  autoBlink: boolean;
  autoBreath: boolean;
  mouseTracking: boolean;
  autoTalk: boolean;
  /** Optional lightweight canvas guide overlay showing pivots, eye clips & desk edge */
  showGuides?: boolean;
  params: RigParams;
  visibility: RigLayerVisibility;
}

export interface HairStyleAssets {
  id: RigHairstyleId;
  label: string;
  back: string;
  bangs: string;
  sideLeft?: string;
  sideRight?: string;
  backPivot: RigPoint;
  bangsPivot: RigPoint;
  sideLeftPivot?: RigPoint;
  sideRightPivot?: RigPoint;
  /** Spring stiffness / damping tuned per hairstyle (long hair is softer & slower) */
  springStiffness: number;
  springDamping: number;
  swayScale: number;
}

export interface RigManifest {
  id: string;
  label: string;
  characterName: string;
  focusPoseLabel?: string;
  glassesLabel?: string;
  lampLabel?: string;
  recommendedScene?: BuiltinBackgroundId;
  width: number;
  height: number;
  /** Exact horizontal back-edge y of the wooden desk used to clip back hair cleanly behind the desk */
  deskBackEdgeY: number;
  /** Logical canvas hit boxes so different theme packs can position props independently */
  hitRegions?: RigHitRegions;
  pivots: {
    torso: RigPoint;
    neck: RigPoint;
    headCenter: RigPoint;
    leftEye: RigPoint;
    rightEye: RigPoint;
    mouth: RigPoint;
    cheekLeft: RigPoint;
    cheekRight: RigPoint;
    lampBulb: RigPoint;
    mugDeskRim: RigPoint;
    mugBreakRim: RigPoint;
  };
  eyeSocketRadii: {
    rx: number;
    ry: number;
    maxGazeX: number;
    maxGazeY: number;
    /** Vertical offset (px) applied to eye socket clip center relative to pivots.leftEye/rightEye (default 4) */
    clipOffsetY?: number;
    /** Optional glasses lens clip ellipse radii & vertical offset for adjust_glasses diagonal glint */
    lensClipRx?: number;
    lensClipRy?: number;
    lensClipOffsetY?: number;
  };
  /** Optional body-space horizontal clip Y for left side-hair in doze pose (tucks behind raised wrist/forearm) */
  dozeSideHairClipY?: number;
  staticLayers: {
    roomDesk: string;
    /** Optional relit room-desk layer smoothly cross-faded when lampLit is true */
    roomDeskLit?: string;
    lampOn: string;
    lampOff: string;
    mugDesk: string;
  };
  bodies: Record<RigPoseId, string> & {
    /** Optional idle torso with resting right forearm removed, paired with foregroundArms.idleRightArm / adjustGlasses */
    idleBase?: string;
    /** Optional pen-free focus torso paired with foregroundArms.focusPen */
    focusBase?: string;
  };
  foregroundArms?: RigForegroundArms;
  /** Character-specific safe bone transform envelope to prevent jaw/collar clipping */
  motionEnvelope?: RigMotionEnvelope;
  /** Character-specific autonomous motion, blush, and expression personality profile */
  behaviorProfile?: RigBehaviorProfile;
  /** Interactive desk props registered in 1344x756 logical canvas coordinates */
  deskProps?: DeskPropSpec[];
  /** Optional Q-version desktop pet sprite paths */
  petSprites?: PetSpriteSet;
  head: {
    base: string;
    sclera: string;
    irises: string;
    eyeRim: string;
    eyeHalf: string;
    eyeClosed: string;
    eyeHappy: string;
    eyeCool?: string;
    eyeThink?: string;
    mouthMid: string;
    mouthHappy: string;
    mouthTalk: string;
    mouthSurprised: string;
    mouthSmirk?: string;
    mouthFlat?: string;
  };
  hairstyles: Partial<Record<RigHairstyleId, HairStyleAssets>> & {
    bun: HairStyleAssets;
  };
  accessories: {
    glasses: string;
  };
}

export const DEFAULT_RIG_PARAMS: RigParams = {
  headX: 0,
  headY: 0,
  headZ: 0,
  eyeOpenL: 1,
  eyeOpenR: 1,
  gazeX: 0,
  gazeY: 0,
  mouthOpen: 0,
  blush: 0.14,
  bodyX: 0,
  bodyZ: 0,
  breath: 0.5,
  hairPhysics: 1.0,
  breeze: 0.32,
  writingMotion: 0,
};

export const DEFAULT_LAYER_VISIBILITY: RigLayerVisibility = {
  roomDesk: true,
  lamp: true,
  mugDesk: true,
  hairBack: true,
  body: true,
  headBase: true,
  eyesPupils: true,
  faceOverlay: true,
  hairFront: true,
  glasses: true,
};
