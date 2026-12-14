import type {
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigManifest,
  RigPoseId,
} from '../companionRigTypes';

export const XIAOYU_RIG_MANIFEST: RigManifest & {
  hairstyles: Record<RigHairstyleId, import('../companionRigTypes').HairStyleAssets>;
} = {
  id: 'xiaoyu',
  label: '窗前书房 · 小屿',
  characterName: '小屿',
  focusPoseLabel: '专注写字',
  glassesLabel: '金丝眼镜',
  lampLabel: '黄铜台灯',
  recommendedEdgeVoice: 'zh-CN-XiaoyiNeural',
  width: 1344,
  height: 756,
  deskBackEdgeY: 642,
  hitRegions: {
    lamp: { minX: 150, maxX: 368, minY: 360, maxY: 705 },
    companion: { minX: 460, maxX: 885, minY: 85, maxY: 665 },
    notebook: { minX: 310, maxX: 615, minY: 640, maxY: 748 },
    mug: { minX: 915, maxX: 1050, minY: 600, maxY: 725 },
  },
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
    roomDeskLit: '/art/rig/room-desk-lit.webp',
    lampOn: '/art/rig/lamp-on.webp',
    lampOff: '/art/rig/lamp-off.webp',
    mugDesk: '/art/rig/mug-desk.webp',
  },
  bodies: {
    idle: '/art/rig/body-idle.webp',
    focus: '/art/rig/body-focus.webp',
    focusBase: '/art/rig/body-focus-base.webp',
    break: '/art/rig/body-break.webp',
    doze: '/art/rig/body-doze.webp',
  },
  foregroundArms: {
    focusPen: '/art/rig/arm-focus-pen.webp',
    focusPenPivot: { x: 515, y: 625 },
    dozeHand: '/art/rig/hand-doze-front.webp',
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

export const ERI_RIG_MANIFEST: RigManifest = {
  id: 'eri',
  label: '都市窗台 · 绘里',
  characterName: '绘里',
  focusPoseLabel: '专注码字',
  glassesLabel: '细框眼镜',
  lampLabel: '蘑菇台灯',
  recommendedEdgeVoice: 'zh-CN-XiaoxiaoNeural',
  width: 1344,
  height: 756,
  deskBackEdgeY: 622,
  hitRegions: {
    lamp: { minX: 1090, maxX: 1275, minY: 475, maxY: 685 },
    companion: { minX: 430, maxX: 905, minY: 85, maxY: 650 },
    notebook: { minX: 480, maxX: 860, minY: 645, maxY: 740 },
    mug: { minX: 935, maxX: 1065, minY: 595, maxY: 710 },
  },
  pivots: {
    torso: { x: 672, y: 630 },
    neck: { x: 672, y: 332 },
    headCenter: { x: 672, y: 236 },
    leftEye: { x: 635, y: 238 },
    rightEye: { x: 708, y: 238 },
    mouth: { x: 672, y: 300 },
    cheekLeft: { x: 622, y: 270 },
    cheekRight: { x: 722, y: 270 },
    lampBulb: { x: 1184, y: 558 },
    mugDeskRim: { x: 992, y: 612 },
    mugBreakRim: { x: 672, y: 545 },
  },
  eyeSocketRadii: {
    rx: 19,
    ry: 11,
    maxGazeX: 4.5,
    maxGazeY: 1.9,
  },
  staticLayers: {
    roomDesk: '/art/packs/eri/room-desk.webp',
    roomDeskLit: '/art/packs/eri/room-desk-lit.webp',
    lampOn: '/art/packs/eri/lamp-on.webp',
    lampOff: '/art/packs/eri/lamp-off.webp',
    mugDesk: '/art/packs/eri/mug-desk.webp',
  },
  bodies: {
    idle: '/art/packs/eri/body-idle.webp',
    focus: '/art/packs/eri/body-focus.webp',
    focusBase: '/art/packs/eri/body-focus-base.webp',
    break: '/art/packs/eri/body-break.webp',
    doze: '/art/packs/eri/body-doze.webp',
  },
  foregroundArms: {
    focusPen: '/art/packs/eri/arm-focus-pen.webp',
    focusPenPivot: { x: 528, y: 638 },
    dozeHand: '/art/packs/eri/hand-doze-front.webp',
  },
  head: {
    base: '/art/packs/eri/head-base.webp',
    sclera: '/art/packs/eri/head-sclera.webp',
    irises: '/art/packs/eri/eyes-irises.webp',
    eyeRim: '/art/packs/eri/head-eye-rim.webp',
    eyeHalf: '/art/packs/eri/patch-eye-half.webp',
    eyeClosed: '/art/packs/eri/patch-eye-closed.webp',
    eyeHappy: '/art/packs/eri/patch-eye-happy.webp',
    mouthMid: '/art/packs/eri/patch-mouth-mid.webp',
    mouthHappy: '/art/packs/eri/patch-mouth-happy.webp',
    mouthTalk: '/art/packs/eri/patch-mouth-talk.webp',
    mouthSurprised: '/art/packs/eri/patch-mouth-surprised.webp',
  },
  hairstyles: {
    bun: {
      id: 'bun',
      label: '漫画碎短发',
      back: '/art/packs/eri/hair-short-back.webp',
      bangs: '/art/packs/eri/hair-short-bangs.webp',
      sideLeft: '/art/packs/eri/hair-short-side-l.webp',
      sideRight: '/art/packs/eri/hair-short-side-r.webp',
      backPivot: { x: 672, y: 150 },
      bangsPivot: { x: 672, y: 145 },
      sideLeftPivot: { x: 598, y: 200 },
      sideRightPivot: { x: 746, y: 200 },
      springStiffness: 72,
      springDamping: 9.2,
      swayScale: 0.68,
    },
  },
  accessories: {
    glasses: '/art/packs/eri/acc-glasses.webp',
  },
};

export const RIG_PACKS: Record<string, RigManifest> = {
  xiaoyu: XIAOYU_RIG_MANIFEST,
  eri: ERI_RIG_MANIFEST,
};

export function listRigPacks(): RigManifest[] {
  return Object.values(RIG_PACKS);
}

export function getRigManifest(packId?: string): RigManifest {
  if (packId && RIG_PACKS[packId]) {
    return RIG_PACKS[packId];
  }
  return XIAOYU_RIG_MANIFEST;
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

  if (manifest.staticLayers.roomDeskLit) {
    urls.add(manifest.staticLayers.roomDeskLit);
  }
  if (manifest.bodies.focusBase) {
    urls.add(manifest.bodies.focusBase);
  }
  if (manifest.foregroundArms?.focusPen) {
    urls.add(manifest.foregroundArms.focusPen);
  }
  if (manifest.foregroundArms?.dozeHand) {
    urls.add(manifest.foregroundArms.dozeHand);
  }

  for (const hair of Object.values(manifest.hairstyles)) {
    if (!hair) continue;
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
