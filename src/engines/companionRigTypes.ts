import type { RigHairstyleId } from '../types';

export type { RigHairstyleId };
export type RigPoseId = 'idle' | 'focus' | 'break' | 'doze';
export type RigExpressionId = 'calm' | 'happy' | 'sleepy' | 'surprised' | 'blush';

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
  /** Isolated writing hand + fountain pen animated over bodies.focusBase */
  focusPen?: string;
  /** Wrist/cuff pivot for gentle cursive pen-writing oscillation */
  focusPenPivot?: RigPoint;
  /** Isolated raised palm/fingers rendered after head-base in doze pose so cheek never clips palm */
  dozeHand?: string;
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
  params: RigParams;
  visibility: RigLayerVisibility;
}

export interface HairStyleAssets {
  id: RigHairstyleId;
  label: string;
  back: string;
  bangs: string;
  sideLeft: string;
  sideRight: string;
  backPivot: RigPoint;
  bangsPivot: RigPoint;
  sideLeftPivot: RigPoint;
  sideRightPivot: RigPoint;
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
  recommendedEdgeVoice?: string;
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
  };
  staticLayers: {
    roomDesk: string;
    /** Optional relit room-desk layer smoothly cross-faded when lampLit is true */
    roomDeskLit?: string;
    lampOn: string;
    lampOff: string;
    mugDesk: string;
  };
  bodies: Record<RigPoseId, string> & {
    /** Optional pen-free focus torso paired with foregroundArms.focusPen */
    focusBase?: string;
  };
  foregroundArms?: RigForegroundArms;
  head: {
    base: string;
    sclera: string;
    irises: string;
    eyeRim: string;
    eyeHalf: string;
    eyeClosed: string;
    eyeHappy: string;
    mouthMid: string;
    mouthHappy: string;
    mouthTalk: string;
    mouthSurprised: string;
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
