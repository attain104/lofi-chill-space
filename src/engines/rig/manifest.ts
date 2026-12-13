import type {
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigManifest,
  RigPoseId,
} from '../companionRigTypes';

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
