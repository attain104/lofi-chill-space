import { getRadialSprite, isRealCanvasContext } from '../../utils/canvasSprites';
import type {
  DeskPropSpec,
  HairStyleAssets,
  RigActiveBackend,
  RigLayerVisibility,
  RigManifest,
  RigParams,
  RigRenderMode,
} from '../companionRigTypes';
import type { TalkVowel } from './behaviorController';
import {
  computeTwoBoneArmKinematics,
  drawBendingHairLayer,
  renderBangsForeheadShadow,
  renderDynamicJawShadow,
  renderEyeMicroDetails,
  renderLampCharacterRim,
  type EnhancerScratchCache,
} from './canvasEnhancer';
import type { HairPhysicsOutput } from './hairPhysics';
import type { HairWaveChainOutput } from './hairWaveChain';
import { RIG_LAYER_BOUNDS } from './layerBounds';
import {
  DEFAULT_RIG_MOTION_ENVELOPE,
  hasRigAsset,
  resolveDeskPropState,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from './manifest';
import { clamp } from './mathAndSpring';
import type { WebGLRigRenderer } from './webgl/webglRigRenderer';

const CANDLE_GLOW_STOPS = [
  { offset: 0, color: 'rgba(255, 224, 150, 0.42)' },
  { offset: 0.45, color: 'rgba(255, 176, 86, 0.18)' },
  { offset: 1, color: 'rgba(255, 160, 72, 0)' },
] as const;

const PULSE_RED_STOPS = [
  { offset: 0, color: 'rgba(255, 68, 68, 0.65)' },
  { offset: 0.5, color: 'rgba(255, 52, 52, 0.22)' },
  { offset: 1, color: 'rgba(255, 52, 52, 0)' },
] as const;

const PROP_STEAM_STOPS = [
  { offset: 0, color: 'rgba(255, 250, 244, 1)' },
  { offset: 1, color: 'rgba(255, 250, 244, 0)' },
] as const;

const MUSIC_NOTE_STOPS = [
  { offset: 0, color: 'rgba(255, 236, 196, 1)' },
  { offset: 1, color: 'rgba(255, 236, 196, 0)' },
] as const;

const SAND_MOUND_STOPS = [
  { offset: 0, color: 'rgba(246, 241, 230, 0.42)' },
  { offset: 0.65, color: 'rgba(218, 211, 196, 0.18)' },
  { offset: 1, color: 'rgba(218, 211, 196, 0)' },
] as const;

const PROP_SHADOW_STOPS = [
  { offset: 0, color: 'rgba(20, 14, 10, 0.24)' },
  { offset: 0.65, color: 'rgba(20, 14, 10, 0.1)' },
  { offset: 1, color: 'rgba(20, 14, 10, 0)' },
] as const;

const PROP_HOVER_STOPS = [
  { offset: 0, color: 'rgba(255, 240, 206, 0.18)' },
  { offset: 1, color: 'rgba(255, 240, 206, 0)' },
] as const;

const CHEEK_BLUSH_STOPS = [
  { offset: 0, color: 'rgba(244, 128, 122, 1)' },
  { offset: 0.6, color: 'rgba(244, 138, 132, 0.42)' },
  { offset: 1, color: 'rgba(244, 138, 132, 0)' },
] as const;

const LENS_GLINT_STOPS = [
  { offset: 0, color: 'rgba(255, 252, 244, 1)' },
  { offset: 0.45, color: 'rgba(232, 242, 255, 0.45)' },
  { offset: 1, color: 'rgba(232, 242, 255, 0)' },
] as const;

export interface StaticBackdropCache {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  key: string;
  assetsRef: LoadedRigAssets | null;
}

export function createStaticBackdropCache(
  width: number,
  height: number,
): StaticBackdropCache | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;
  return { canvas, ctx, key: '', assetsRef: null };
}

/**
 * Exact horizontal back-edge outline of the static wooden desk in room-desk.webp (1344x756).
 * Back hair physically hangs behind the torso and behind the desk; clipping Layer C1 to y <= 642
 * in canvas space prevents long back-hair tips from bleeding onto the tabletop in focus/doze poses
 * or under head pitch, breathing, and wind sway transforms.
 */
export const DESK_BACK_EDGE_Y = 642;

export interface RenderRigHierarchyInput {
  ctx: CanvasRenderingContext2D;
  manifest: RigManifest;
  assets: LoadedRigAssets;
  state: CompanionRuntimeState;
  cur: RigParams;
  hairSpec: HairStyleAssets;
  hairPhysics: HairPhysicsOutput;
  hairWave?: HairWaveChainOutput;
  renderMode?: RigRenderMode;
  enhancerScratch?: EnhancerScratchCache | null;
  webglRig?: WebGLRigRenderer | null;
  talkVowel: TalkVowel;
  hopOffsetY: number;
  adjustGlassesWeight?: number;
  adjustGlassesArmWeight?: number;
  adjustGlassesArmLift?: number;
  adjustGlassesContact?: number;
  glassesLiftY?: number;
  glintProgress?: number;
  glintAlpha?: number;
  writingSpeakWeight?: number;
  time: number;
  lampFade: number;
  manualMode: boolean;
  vis: RigLayerVisibility;
  staticBackdrop?: StaticBackdropCache | null;
}

export interface RenderRigHierarchyResult {
  hasBreakBody: boolean;
  hasLitDesk: boolean;
  bodyBreathDelta: number;
  renderBackend: RigActiveBackend;
  meshVertices: number;
  drawCalls: number;
  fallbackActive: boolean;
}

type Affine2D = [number, number, number, number, number, number];

function mulAffine(m1: Affine2D, m2: Affine2D): Affine2D {
  const [a1, b1, c1, d1, e1, f1] = m1;
  const [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

function invertAffine(m: Affine2D): Affine2D | null {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-10) return null;
  const inv = 1 / det;
  return [d * inv, -b * inv, -c * inv, a * inv, (c * f - d * e) * inv, (b * e - a * f) * inv];
}

function applyAffinePoint(m: Affine2D, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

export function getActiveDeskProps(
  manifest: RigManifest,
  state: Pick<CompanionRuntimeState, 'unlockedDeskPropIds'>,
): DeskPropSpec[] {
  const props = manifest.deskProps;
  if (!props || props.length === 0) return [];
  const unlocked = state.unlockedDeskPropIds;
  if (!unlocked) {
    return props.filter((p) => !p.unlockMilestoneId);
  }
  const unlockedSet = unlocked instanceof Set ? unlocked : new Set(unlocked);
  return props.filter((p) => unlockedSet.has(p.id));
}

let cachedFlipClockMinute = -1;
let cachedFlipClockHH = '00';
let cachedFlipClockMM = '00';

function readCachedFlipClockDigits(): { hh: string; mm: string } {
  const minuteBucket = Math.floor(Date.now() / 60_000);
  if (minuteBucket !== cachedFlipClockMinute) {
    const d = new Date();
    cachedFlipClockMinute = minuteBucket;
    cachedFlipClockHH = String(d.getHours()).padStart(2, '0');
    cachedFlipClockMM = String(d.getMinutes()).padStart(2, '0');
  }
  return { hh: cachedFlipClockHH, mm: cachedFlipClockMM };
}

function renderDeskPropAmbientEffect(
  ctx: CanvasRenderingContext2D,
  prop: DeskPropSpec,
  stateKey: string,
  state: CompanionRuntimeState,
  time: number,
  useSprites: boolean,
  nowMs: number,
  bounds?: { dx: number; dy: number; renderW: number; renderH: number },
  suppressFlow = false,
) {
  const effect = prop.ambientEffect;
  if (!effect || effect === 'none') return;

  const rect = prop.drawRect ?? prop.hitRect;
  const pivot = prop.effectPivot ?? {
    x: (rect.minX + rect.maxX) * 0.5,
    y: rect.minY + (rect.maxY - rect.minY) * 0.22,
  };
  const motionScale = state.reducedMotion ? 0.35 : 1;

  if (effect === 'candle-glow') {
    if (stateKey === 'off') return;
    const flicker =
      1 +
      (Math.sin(time * 5.2) * 0.08 + Math.sin(time * 8.7 + 1.1) * 0.05) * motionScale;
    const radius = 58 * flicker;
    const sprite = useSprites ? getRadialSprite('rig-candle-glow', 128, CANDLE_GLOW_STOPS) : null;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (sprite) {
      ctx.globalAlpha = Math.min(1, flicker);
      ctx.drawImage(sprite, pivot.x - radius, pivot.y - radius, radius * 2, radius * 2);
    } else {
      const grad = ctx.createRadialGradient(pivot.x, pivot.y, 2, pivot.x, pivot.y, radius);
      grad.addColorStop(0, `rgba(255, 224, 150, ${0.42 * flicker})`);
      grad.addColorStop(0.45, `rgba(255, 176, 86, ${0.18 * flicker})`);
      grad.addColorStop(1, 'rgba(255, 160, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (effect === 'pulse-red') {
    if (stateKey !== 'active' && stateKey !== 'on') return;
    const pulse = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(time * 3.8 * (state.reducedMotion ? 0.5 : 1)));
    const sprite = useSprites ? getRadialSprite('rig-pulse-red', 48, PULSE_RED_STOPS) : null;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (sprite) {
      ctx.globalAlpha = pulse;
      ctx.drawImage(sprite, pivot.x - 16, pivot.y - 16, 32, 32);
    } else {
      const halo = ctx.createRadialGradient(pivot.x, pivot.y, 1, pivot.x, pivot.y, 16);
      halo.addColorStop(0, `rgba(255, 68, 68, ${0.65 * pulse})`);
      halo.addColorStop(0.5, `rgba(255, 52, 52, ${0.22 * pulse})`);
      halo.addColorStop(1, 'rgba(255, 52, 52, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle = `rgba(255, 76, 76, ${0.55 + 0.45 * pulse})`;
    ctx.beginPath();
    ctx.arc(pivot.x, pivot.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (effect === 'steam') {
    if (stateKey === 'off') return;
    const sprite = useSprites ? getRadialSprite('rig-prop-steam', 48, PROP_STEAM_STOPS) : null;
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 0.34 + i / 3) % 1;
      const cx = pivot.x + Math.sin(t * Math.PI * 2 + i * 1.9) * 7 * motionScale;
      const cy = pivot.y - t * 44;
      const rad = 6 + t * 11;
      const alpha = Math.sin(t * Math.PI) * 0.16;
      if (sprite) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, cx - rad, cy - rad, rad * 2, rad * 2);
      } else {
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, `rgba(255, 250, 244, ${alpha})`);
        grad.addColorStop(1, 'rgba(255, 250, 244, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (effect === 'music-notes') {
    const isPlayingProp =
      stateKey === 'on' ||
      stateKey === 'active' ||
      (prop.stateOrder.length <= 1 && state.musicPlaying);
    if (!isPlayingProp) return;
    const sprite = useSprites ? getRadialSprite('rig-music-note', 32, MUSIC_NOTE_STOPS) : null;
    ctx.save();
    for (let i = 0; i < 2; i += 1) {
      const t = (time * 0.38 + i * 0.5) % 1;
      const cx = pivot.x + Math.sin(t * Math.PI * 2 + i * 2.1) * 9 * motionScale;
      const cy = pivot.y - 8 - t * 34;
      const alpha = Math.sin(t * Math.PI) * 0.45;
      const r = (3.2 + t * 2.6) * 2.2;
      if (sprite) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, cx - r, cy - r, r * 2, r * 2);
      } else {
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, `rgba(255, 236, 196, ${alpha})`);
        grad.addColorStop(1, 'rgba(255, 236, 196, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  if (effect === 'flip-clock') {
    if (typeof ctx.fillText !== 'function') return;
    const dx = bounds?.dx ?? rect.minX;
    const dy = bounds?.dy ?? rect.minY;
    const renderW = bounds?.renderW ?? Math.max(1, rect.maxX - rect.minX);
    const renderH = bounds?.renderH ?? Math.max(1, rect.maxY - rect.minY);
    const { hh, mm } = readCachedFlipClockDigits();
    const fontSize = Math.max(10, Math.round(renderH * 0.245));
    const cards: Array<{ cx: number; cy: number; text: string }> = [
      { cx: dx + renderW * 0.416, cy: dy + renderH * 0.562, text: hh },
      { cx: dx + renderW * 0.744, cy: dy + renderH * 0.478, text: mm },
    ];
    ctx.save();
    ctx.font = `700 ${fontSize}px ui-monospace, "JetBrains Mono", "SFMono-Regular", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const card of cards) {
      ctx.save();
      ctx.translate(card.cx, card.cy);
      ctx.transform(1, -0.188, 0.04, 1, 0, 0);
      ctx.fillStyle = 'rgba(29, 32, 38, 0.9)';
      ctx.fillText(card.text, 0, 0.5);
      // Mechanical split-flap center hinge hairline
      ctx.fillStyle = 'rgba(248, 245, 238, 0.65)';
      ctx.fillRect(-renderW * 0.105, -0.5, renderW * 0.21, 1.1);
      ctx.fillStyle = 'rgba(30, 33, 39, 0.34)';
      ctx.fillRect(-renderW * 0.105, 0.4, renderW * 0.21, 0.75);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (effect === 'hourglass-sand') {
    if (suppressFlow) return;
    const dx = bounds?.dx ?? rect.minX;
    const dy = bounds?.dy ?? rect.minY;
    const renderW = bounds?.renderW ?? Math.max(1, rect.maxX - rect.minX);
    const renderH = bounds?.renderH ?? Math.max(1, rect.maxY - rect.minY);
    const cx = dx + renderW * 0.5;
    const neckY = dy + renderH * 0.495;
    const lowerFloorY = dy + renderH * 0.81;

    // Derive gentle progress: tie to active Pomodoro progress when focusing,
    // or run a calm 36s continuous ambient sand cycle otherwise (restarts cleanly on click-flip).
    const flipAtMs = state.propFlipAtMs?.[prop.id] ?? 0;
    const sinceFlipSec = flipAtMs > 0 ? Math.max(0, (nowMs - flipAtMs) / 1000) : null;
    let flowProgress: number;
    if (
      typeof state.timerProgress === 'number' &&
      Number.isFinite(state.timerProgress) &&
      (sinceFlipSec === null || sinceFlipSec > 18)
    ) {
      flowProgress = Math.min(0.95, Math.max(0.06, state.timerProgress));
    } else {
      const cycleSec = sinceFlipSec !== null ? sinceFlipSec : time;
      const rawPhase = (cycleSec % 36) / 36;
      // Smooth continuous fill with soft ease near full/empty
      flowProgress = 0.08 + 0.84 * (0.5 - 0.5 * Math.cos(rawPhase * Math.PI));
    }

    const grainSpeed = (state.pose === 'focus' ? 2.5 : 1.75) * (state.reducedMotion ? 0.42 : 1);
    const moundPeakY = lowerFloorY - renderH * (0.05 + flowProgress * 0.095);
    const streamLen = Math.max(4, moundPeakY - neckY);
    const upperSurfaceY = dy + renderH * (0.31 + flowProgress * 0.095);

    ctx.save();

    // 1) Subtle sinking shimmer along the upper bulb sand surface
    const upperRx = renderW * (0.19 - flowProgress * 0.075);
    if (upperRx > 1.5) {
      const rimPulse = 0.22 + 0.12 * Math.sin(time * 2.4);
      ctx.fillStyle = `rgba(244, 238, 224, ${rimPulse})`;
      ctx.beginPath();
      ctx.ellipse(cx, upperSurfaceY, upperRx, Math.max(1.2, renderH * 0.016), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2) Continuous translucent fine sand filament from neck to lower mound peak
    const streamW = Math.max(1.1, renderW * 0.022);
    const streamAlpha = 0.46 + 0.14 * Math.sin(time * 7.5 * (state.reducedMotion ? 0.4 : 1));
    ctx.fillStyle = `rgba(232, 224, 206, ${streamAlpha})`;
    ctx.fillRect(cx - streamW * 0.5, neckY, streamW, streamLen);

    // 3) Animated falling micro-grains streaming downward through the pinch
    const grainCount = 7;
    ctx.fillStyle = '#faf5e8';
    for (let i = 0; i < grainCount; i += 1) {
      const phase = (time * grainSpeed + i / grainCount) % 1;
      const gy = neckY + phase * streamLen;
      const gx =
        cx + Math.sin(phase * Math.PI * 3 + i * 2.3) * (renderW * 0.014) * motionScale;
      const alpha = Math.sin(phase * Math.PI) * 0.88;
      const r = 0.85 + (i % 2) * 0.35;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(gx, gy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4) Soft rising pale-silver sand mound accent & landing micro-sparkle at apex
    const moundRx = renderW * (0.12 + flowProgress * 0.085);
    const moundRy = renderH * (0.026 + flowProgress * 0.032);
    const moundSprite = useSprites ? getRadialSprite('rig-sand-mound', 64, SAND_MOUND_STOPS) : null;
    if (moundSprite) {
      ctx.drawImage(
        moundSprite,
        cx - moundRx,
        moundPeakY + moundRy * 0.5 - moundRy,
        moundRx * 2,
        moundRy * 2,
      );
    } else {
      const moundGrad = ctx.createRadialGradient(
        cx,
        moundPeakY + moundRy * 0.3,
        0.5,
        cx,
        moundPeakY + moundRy * 0.5,
        Math.max(4, moundRx),
      );
      moundGrad.addColorStop(0, 'rgba(246, 241, 230, 0.42)');
      moundGrad.addColorStop(0.65, 'rgba(218, 211, 196, 0.18)');
      moundGrad.addColorStop(1, 'rgba(218, 211, 196, 0)');
      ctx.fillStyle = moundGrad;
      ctx.beginPath();
      ctx.ellipse(cx, moundPeakY + moundRy * 0.5, moundRx, moundRy, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3 tiny bouncing grains at the impact tip
    ctx.fillStyle = '#fffaee';
    for (let j = 0; j < 3; j += 1) {
      const bouncePhase = (time * 3.1 * (state.reducedMotion ? 0.4 : 1) + j * 0.33) % 1;
      const dir = j === 0 ? -1 : j === 1 ? 1 : 0.35;
      const bx = cx + dir * bouncePhase * renderW * 0.055;
      const by = moundPeakY - Math.sin(bouncePhase * Math.PI) * 2.2 + bouncePhase * 2.6;
      const bAlpha = (1 - bouncePhase) * 0.72;
      ctx.globalAlpha = bAlpha;
      ctx.beginPath();
      ctx.arc(bx, by, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 5) Gentle periodic glass specular sheen gliding along the curved glass bulb
    const glintCycle = (time * 0.22) % 1;
    if (glintCycle < 0.28) {
      const u = glintCycle / 0.28;
      const gAlpha = Math.sin(u * Math.PI) * 0.28 * motionScale;
      const gy = dy + renderH * (0.24 + u * 0.54);
      const gx = dx + renderW * 0.34;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(gx, gy);
      ctx.rotate(-0.28);
      ctx.fillStyle = `rgba(245, 252, 255, ${gAlpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, renderW * 0.032, renderH * 0.065, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
}

function renderDeskPropsLayer(
  ctx: CanvasRenderingContext2D,
  manifest: RigManifest,
  assets: LoadedRigAssets,
  state: CompanionRuntimeState,
  time: number,
  layer: 'behind-body' | 'front-desk',
  useSprites: boolean,
  nowMs: number,
) {
  const props = manifest.deskProps;
  if (!props || props.length === 0) return;
  const unlocked = state.unlockedDeskPropIds;
  const unlockedSet =
    unlocked instanceof Set ? unlocked : unlocked ? new Set(unlocked) : null;
  const shadowSprite = useSprites ? getRadialSprite('rig-prop-shadow', 64, PROP_SHADOW_STOPS) : null;
  const hoverSprite = useSprites ? getRadialSprite('rig-prop-hover', 64, PROP_HOVER_STOPS) : null;

  for (let i = 0; i < props.length; i += 1) {
    const prop = props[i];
    if (!prop || prop.layer !== layer) continue;
    const isUnlocked = unlockedSet ? unlockedSet.has(prop.id) : !prop.unlockMilestoneId;
    if (!isUnlocked) continue;
    const stateKey = resolveDeskPropState(prop, manifest.id, state.deskPropStates);
    const assetUrl = prop.stateAssets[stateKey] ?? prop.stateAssets[prop.defaultState];
    if (!assetUrl) continue;
    const img = assets.images.get(assetUrl);
    if (!img) continue;

    const rect = prop.drawRect ?? prop.hitRect;
    const dw = Math.max(1, rect.maxX - rect.minX);
    const dh = Math.max(1, rect.maxY - rect.minY);
    let dx = rect.minX;
    let dy = rect.minY;
    let renderW = dw;
    let renderH = dh;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      const fit = Math.min(dw / img.naturalWidth, dh / img.naturalHeight);
      renderW = img.naturalWidth * fit;
      renderH = img.naturalHeight * fit;
      dx = rect.minX + (dw - renderW) * 0.5;
      dy = rect.maxY - renderH;
    }

    const cx = dx + renderW * 0.5;
    const baseY = dy + renderH - 2;

    // Grounded soft contact shadow
    const shadowRx = Math.max(10, renderW * 0.42);
    const shadowRy = Math.max(4, renderH * 0.085);
    if (shadowSprite) {
      ctx.drawImage(shadowSprite, cx - shadowRx, baseY - shadowRy, shadowRx * 2, shadowRy * 2);
    } else {
      ctx.save();
      const shadowGrad = ctx.createRadialGradient(cx, baseY, 1, cx, baseY, shadowRx);
      shadowGrad.addColorStop(0, 'rgba(20, 14, 10, 0.24)');
      shadowGrad.addColorStop(0.65, 'rgba(20, 14, 10, 0.1)');
      shadowGrad.addColorStop(1, 'rgba(20, 14, 10, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, baseY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle hover highlight halo
    if (state.hoveredPropId === prop.id) {
      const hoverR = Math.max(renderW, renderH) * 0.62;
      const midY = dy + renderH * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (hoverSprite) {
        ctx.drawImage(hoverSprite, cx - hoverR, midY - hoverR, hoverR * 2, hoverR * 2);
      } else {
        const hoverGrad = ctx.createRadialGradient(cx, midY, 4, cx, midY, hoverR);
        hoverGrad.addColorStop(0, 'rgba(255, 240, 206, 0.18)');
        hoverGrad.addColorStop(1, 'rgba(255, 240, 206, 0)');
        ctx.fillStyle = hoverGrad;
        ctx.beginPath();
        ctx.arc(cx, midY, hoverR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Check optional one-shot 180° physical flip animation (click-flip OR smooth auto-flip at end of 36s ambient cycle)
    const FLIP_DURATION_SEC = 0.65;
    let flipProgress = -1;
    if (prop.ambientEffect === 'hourglass-sand') {
      const flipAtMs = state.propFlipAtMs?.[prop.id] ?? 0;
      const flipElapsedSec = flipAtMs > 0 ? (nowMs - flipAtMs) / 1000 : -1;
      if (flipElapsedSec >= 0 && flipElapsedSec < FLIP_DURATION_SEC) {
        flipProgress = flipElapsedSec / FLIP_DURATION_SEC;
      } else {
        const hasActiveTimer =
          typeof state.timerProgress === 'number' &&
          Number.isFinite(state.timerProgress) &&
          (flipElapsedSec < 0 || flipElapsedSec > 18);
        if (!hasActiveTimer) {
          const cycleSec = flipElapsedSec >= 0 ? flipElapsedSec : time;
          const phaseSec = cycleSec % 36;
          if (phaseSec >= 36 - FLIP_DURATION_SEC) {
            flipProgress = (phaseSec - (36 - FLIP_DURATION_SEC)) / FLIP_DURATION_SEC;
          }
        }
      }
    }
    const isFlipping = flipProgress >= 0 && flipProgress < 1;

    if (isFlipping) {
      const u = flipProgress;
      const eased = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const liftY = -Math.sin(u * Math.PI) * (state.reducedMotion ? 3.5 : 10);
      const midY = dy + renderH * 0.5;
      ctx.save();
      ctx.translate(cx, midY + liftY);
      ctx.rotate(eased * Math.PI);
      ctx.drawImage(img, -renderW * 0.5, -renderH * 0.5, renderW, renderH);
      ctx.restore();
    } else {
      ctx.drawImage(img, dx, dy, renderW, renderH);
    }

    renderDeskPropAmbientEffect(
      ctx,
      prop,
      stateKey,
      state,
      time,
      useSprites,
      nowMs,
      { dx, dy, renderW, renderH },
      isFlipping,
    );
  }
}

/**
 * Renders the layered 2.5D rig hierarchy with 0px facial feature locking,
 * desk-anchored torso breathing, per-character motion envelopes, optional relit desk cross-fade,
 * animated writing hand, coupled foreground doze palm, and interactive desk props.
 */
export function renderRigHierarchy({
  ctx,
  manifest,
  assets,
  state,
  cur,
  hairSpec,
  hairPhysics,
  hairWave,
  renderMode = 'classic',
  enhancerScratch = null,
  webglRig = null,
  talkVowel,
  hopOffsetY,
  adjustGlassesWeight = 0,
  adjustGlassesArmWeight = 0,
  adjustGlassesArmLift = 0,
  adjustGlassesContact = 0,
  glassesLiftY = 0,
  glintProgress = 0,
  glintAlpha = 0,
  writingSpeakWeight = 1,
  time,
  lampFade,
  manualMode,
  vis,
  staticBackdrop = null,
}: RenderRigHierarchyInput): RenderRigHierarchyResult {
  const { bangsSwayX, bangsSwayRot, sideLRot, sideRRot, backHairX, backHairRot } = hairPhysics;
  const W = manifest.width;
  const H = manifest.height;
  const deskBackEdgeY = manifest.deskBackEdgeY ?? DESK_BACK_EDGE_Y;
  const useSprites = isRealCanvasContext(ctx);
  const hasAnyFlip = Boolean(state.propFlipAtMs && Object.keys(state.propFlipAtMs).length > 0);
  const nowMs = hasAnyFlip ? Date.now() : 0;
  ctx.clearRect(0, 0, W, H);

  let canvas2DDrawCalls = 0;

  const drawImgTo = (targetCtx: CanvasRenderingContext2D, url: string, alpha = 1) => {
    if (alpha <= 0.005) return;
    const trimmedBitmap = assets.bitmaps?.get(url);
    const img = assets.images.get(url);
    if (!trimmedBitmap && !img) return;

    const blit = () => {
      canvas2DDrawCalls += 1;
      if (trimmedBitmap) {
        targetCtx.drawImage(
          trimmedBitmap.bitmap,
          trimmedBitmap.x,
          trimmedBitmap.y,
          trimmedBitmap.w,
          trimmedBitmap.h,
        );
        return;
      }
      if (!img) return;
      const bound = RIG_LAYER_BOUNDS[url];
      if (bound && img.naturalWidth === W && img.naturalHeight === H) {
        targetCtx.drawImage(
          img,
          bound.x,
          bound.y,
          bound.w,
          bound.h,
          bound.x,
          bound.y,
          bound.w,
          bound.h,
        );
      } else {
        targetCtx.drawImage(img, 0, 0, W, H);
      }
    };

    if (alpha < 0.995) {
      const prev = targetCtx.globalAlpha;
      targetCtx.globalAlpha = prev * alpha;
      blit();
      targetCtx.globalAlpha = prev;
    } else {
      blit();
    }
  };

  const drawImg = (url: string, alpha = 1) => drawImgTo(ctx, url, alpha);

  // ---- LAYER A + static LAYER B: Room desk, relit desk, lamp & desk mug ----
  const litDeskUrl = manifest.staticLayers.roomDeskLit;
  const hasLitDesk = Boolean(litDeskUrl && hasRigAsset(assets, litDeskUrl));
  const hasBreakBody = hasRigAsset(assets, manifest.bodies.break);
  const showDeskMug = vis.mugDesk && !(state.pose === 'break' && hasBreakBody);

  if (useSprites && staticBackdrop) {
    const quantizedLampFade = hasLitDesk && lampFade > 0.005 ? Math.round(clamp(lampFade, 0, 1) * 200) : 0;
    const cacheKey = `${manifest.id}|${W}x${H}|${vis.roomDesk ? 1 : 0}|${vis.lamp ? 1 : 0}|${showDeskMug ? 1 : 0}|${state.lampLit ? 1 : 0}|${quantizedLampFade}`;
    if (staticBackdrop.assetsRef !== assets || staticBackdrop.key !== cacheKey) {
      const bctx = staticBackdrop.ctx;
      bctx.clearRect(0, 0, W, H);
      if (vis.roomDesk) {
        drawImgTo(bctx, manifest.staticLayers.roomDesk);
        if (hasLitDesk && litDeskUrl && lampFade > 0.005) {
          drawImgTo(bctx, litDeskUrl, clamp(lampFade, 0, 1));
        }
      }
      if (vis.lamp) {
        drawImgTo(bctx, state.lampLit ? manifest.staticLayers.lampOn : manifest.staticLayers.lampOff);
      }
      if (showDeskMug) {
        drawImgTo(bctx, manifest.staticLayers.mugDesk);
      }
      staticBackdrop.assetsRef = assets;
      staticBackdrop.key = cacheKey;
    }
    ctx.drawImage(staticBackdrop.canvas, 0, 0);
  } else {
    if (vis.roomDesk) {
      drawImg(manifest.staticLayers.roomDesk);
      if (hasLitDesk && litDeskUrl && lampFade > 0.005) {
        drawImg(litDeskUrl, clamp(lampFade, 0, 1));
      }
    }
    if (vis.lamp) {
      const lampUrl = state.lampLit
        ? manifest.staticLayers.lampOn
        : manifest.staticLayers.lampOff;
      drawImg(lampUrl);
    }
    if (showDeskMug) {
      drawImg(manifest.staticLayers.mugDesk);
    }
  }
  if (vis.roomDesk) {
    renderDeskPropsLayer(ctx, manifest, assets, state, time, 'behind-body', useSprites, nowMs);
  }

  // ---- LAYER C: Hierarchical 2.5D Rig (anchored cleanly at desk contact!) ----
  const { pivots } = manifest;
  const envelope = manifest.motionEnvelope ?? DEFAULT_RIG_MOTION_ENVELOPE;
  const maxHeadShiftX = envelope.maxHeadShiftX;
  const maxHeadShiftY = envelope.maxHeadShiftY;
  const headPitchUpScale = envelope.headPitchUpScale ?? 1.0;
  const maxHeadRotRad = envelope.maxHeadRotRad;
  const maxHeadSkewX = envelope.maxHeadSkewX;
  const maxBodyShiftX = envelope.maxBodyShiftX ?? 7.5;
  const maxBodyRotRad = envelope.maxBodyRotRad ?? 0.036;
  const dozeHandFollowX = envelope.dozeHandHeadFollowX ?? 0;
  const dozeHandFollowY = envelope.dozeHandHeadFollowY ?? 0;

  const breathDelta = cur.breath - 0.5; // -0.5 .. +0.5
  // Keep elbows, forearms & desk contact edge pinned at 0px vertical lift;
  // breathing expands the chest gently and visibly upward from the desk anchor only.
  const breathScaleAmp =
    (state.pose === 'focus' ? 0.0085 : state.pose === 'doze' ? 0.0125 : 0.0115) *
    (state.reducedMotion ? 0.6 : 1);
  const bodyShiftX = cur.bodyX * maxBodyShiftX;
  // Elbows & forearms stay 100% anchored to the wooden desk (never lift body off desk!)
  const bodyShiftY = 0;
  const bodyRotRad = cur.bodyZ * maxBodyRotRad;
  // Subtle joyful chest lift during seated hop without detaching elbows from tabletop
  const hopChestLift = hopOffsetY < 0 ? Math.min(0.009, (-hopOffsetY / 3.2) * 0.008) : 0;
  const bodyScaleY = 1 + breathDelta * breathScaleAmp + hopChestLift;
  const bodyScaleX = 1 - breathDelta * (breathScaleAmp * 0.28);
  const invBodyScaleX = 1 / bodyScaleX;
  const invBodyScaleY = 1 / bodyScaleY;

  // Head local transform relative to neck pivot (respecting character-safe motionEnvelope)
  const headShiftX = cur.headX * maxHeadShiftX;
  const rawHeadShiftY = cur.headY * maxHeadShiftY;
  const headShiftY =
    (rawHeadShiftY < 0 ? rawHeadShiftY * headPitchUpScale : rawHeadShiftY) + hopOffsetY * 0.45;
  let headRotRad = cur.headZ * maxHeadRotRad;
  // Subtle 2.5D foreshortening proportional to the character's lateral/vertical envelope
  const foreshortenXScale = clamp(maxHeadShiftX / 8.5, 0.4, 1);
  const foreshortenYScale = clamp(maxHeadShiftY / 7.8, 0.4, 1);
  const headScaleX = 1 - Math.abs(cur.headX) * 0.036 * foreshortenXScale;
  const headScaleY = 1 - Math.abs(cur.headY) * 0.026 * foreshortenYScale;
  let headSkewX = -cur.headX * maxHeadSkewX;

  // Enforce composite jaw/head lateral shift ceiling when configured (prevents combined shift + rot + skew over-travel)
  if (envelope.maxJawCompositeShiftX && envelope.maxJawCompositeShiftX > 0) {
    const leverY = Math.max(24, pivots.neck.y - pivots.headCenter.y);
    const rotLat = Math.sin(headRotRad) * leverY;
    const skewLat = -headSkewX * leverY;
    const combinedLat = Math.abs(headShiftX + rotLat + skewLat);
    if (combinedLat > envelope.maxJawCompositeShiftX) {
      const budget = Math.max(0.5, envelope.maxJawCompositeShiftX - Math.abs(headShiftX));
      const angLat = Math.abs(rotLat + skewLat);
      if (angLat > budget) {
        const damp = budget / angLat;
        headRotRad *= damp;
        headSkewX *= damp;
      }
    }
  }

  // Exact local Head matrix inside Body space (shared by body-space hair occlusion & adjust_glasses IK!)
  const cosH = Math.cos(headRotRad);
  const sinH = Math.sin(headRotRad);
  const headLocalMat: Affine2D = mulAffine(
    mulAffine(
      mulAffine(
        [invBodyScaleX, 0, 0, invBodyScaleY, pivots.neck.x + headShiftX, pivots.neck.y + headShiftY],
        [cosH, sinH, -sinH, cosH, 0, 0],
      ),
      [headScaleX, 0, headSkewX, headScaleY, 0, 0],
    ),
    [1, 0, 0, 1, -pivots.neck.x, -pivots.neck.y],
  );

  // Track B (WebGL2/WebGL1 GPU Subdivided Mesh) renders Layer C onto a transparent offscreen WebGL canvas
  // and composites it cleanly between Behind-Body Props and Front-Desk Props + Lamp Atmosphere.
  let activeBackend: RigActiveBackend = 'canvas-2d-classic';
  let meshVertices = 0;
  let webglDrawCalls = 0;
  let fallbackActive = false;
  let renderedViaWebGL = false;

  if (renderMode === 'webgl-mesh') {
    if (webglRig && webglRig.isAvailable()) {
      const glCanvas = webglRig.renderCharacter({
        manifest,
        assets,
        state,
        cur,
        hairSpec,
        hairPhysics,
        hairWave,
        talkVowel,
        hopOffsetY,
        adjustGlassesWeight,
        adjustGlassesArmWeight,
        adjustGlassesArmLift,
        adjustGlassesContact,
        glassesLiftY,
        glintProgress,
        glintAlpha,
        writingSpeakWeight,
        time,
        lampFade,
        manualMode,
        vis,
      });
      if (glCanvas) {
        ctx.drawImage(glCanvas, 0, 0, W, H);
        const glStats = webglRig.getStats();
        activeBackend = glStats.backend === 'webgl1' ? 'webgl1-mesh' : 'webgl2-mesh';
        meshVertices = glStats.vertexCount;
        webglDrawCalls = glStats.drawCalls;
        renderedViaWebGL = true;
      } else {
        fallbackActive = true;
      }
    } else {
      fallbackActive = true;
    }
  }

  const useCanvasEnhanced =
    !renderedViaWebGL && (renderMode === 'canvas-enhanced' || fallbackActive);
  if (!renderedViaWebGL) {
    activeBackend = useCanvasEnhanced ? 'canvas-2d-enhanced' : 'canvas-2d-classic';
  }
  const hairStripCount = state.lowPower ? 4 : 6;
  const drawEnhancedHair = (
    url: string,
    pivot: { x: number; y: number },
    strandWave: HairWaveChainOutput['back'] | undefined,
    fallbackRot: number,
    options?: {
      strips?: number;
      crownLockRatio?: number;
      softFadeStartY?: number;
      softFadeEndY?: number;
      rootRotScale?: number;
    },
  ) => {
    if (!useCanvasEnhanced) {
      drawImg(url);
      return;
    }
    const rootRotScale = options?.rootRotScale ?? 1;
    const stripsDrawn = drawBendingHairLayer({
      ctx,
      img: assets.images.get(url),
      trimmedBitmap: assets.bitmaps?.get(url),
      bound: RIG_LAYER_BOUNDS[url],
      canvasW: W,
      canvasH: H,
      pivot,
      wave: {
        rootRot: (strandWave ? strandWave.rootRot : fallbackRot) * rootRotScale,
        midBend: strandWave ? strandWave.midBend : 0,
        tipLag: strandWave ? strandWave.tipLag : 0,
        wavePhase: strandWave ? strandWave.wavePhase : time * 1.4,
        waveAmp: strandWave ? strandWave.waveAmp : 0,
        strips: options?.strips ?? hairStripCount,
        crownLockRatio: options?.crownLockRatio,
        softFadeStartY: options?.softFadeStartY,
        softFadeEndY: options?.softFadeEndY,
      },
      alpha: 1,
      scratchCanvas: enhancerScratch,
    });
    canvas2DDrawCalls += stripsDrawn;
  };

  if (!renderedViaWebGL) {
  // C1) Back Hair (behind torso & head — moves opposite in 2.5D depth parallax!)
  // Clipped in untransformed canvas space above the static wooden desk edge when the room desk is visible.
  if (vis.hairBack) {
    ctx.save();
    if (vis.roomDesk) {
      ctx.beginPath();
      ctx.rect(0, 0, W, deskBackEdgeY);
      ctx.clip();
    }

    // Inherit the exact Body -> Neck -> BackHair bone hierarchy inside the desk occlusion clip
    ctx.translate(pivots.torso.x + bodyShiftX, pivots.torso.y + bodyShiftY);
    ctx.rotate(bodyRotRad);
    ctx.scale(bodyScaleX, bodyScaleY);
    ctx.translate(-pivots.torso.x, -pivots.torso.y);

    ctx.translate(pivots.neck.x + headShiftX, pivots.neck.y + headShiftY);
    ctx.scale(invBodyScaleX, invBodyScaleY);
    ctx.rotate(headRotRad);
    ctx.transform(headScaleX, 0, headSkewX, headScaleY, 0, 0);
    ctx.translate(-pivots.neck.x, -pivots.neck.y);

    const bp = hairSpec.backPivot;
    // Track A locks crown tightly to the skull and lets lower hair strips bend smoothly;
    // Classic retains legacy gentle root-anchored parallax.
    const backParallaxX = useCanvasEnhanced
      ? -cur.headX * 1.0
      : -cur.headX * 2.4 + backHairX * 0.16;
    const backParallaxY = useCanvasEnhanced ? -cur.headY * 0.4 : -cur.headY * 0.9;
    const backShearX = useCanvasEnhanced
      ? clamp(backHairX * 0.004, -0.024, 0.024)
      : clamp(backHairX * 0.0085, -0.055, 0.055);
    ctx.translate(bp.x + backParallaxX, bp.y + backParallaxY);
    ctx.rotate(useCanvasEnhanced ? backHairRot * 0.2 : backHairRot * 0.68);
    ctx.transform(1, 0, backShearX, 1, 0, 0);
    ctx.translate(-bp.x, -bp.y);
    drawEnhancedHair(hairSpec.back, bp, hairWave?.back, backHairRot * 0.2, {
      crownLockRatio: hairSpec.id === 'long' ? 0.24 : 0.45,
      rootRotScale: 0,
      softFadeStartY: vis.roomDesk ? deskBackEdgeY - 24 : undefined,
      softFadeEndY: vis.roomDesk ? deskBackEdgeY : undefined,
    });
    ctx.restore();
  }

  ctx.save();
  // Apply Body bone transform around desk contact anchor (so elbows stay grounded!)
  ctx.translate(pivots.torso.x + bodyShiftX, pivots.torso.y + bodyShiftY);
  ctx.rotate(bodyRotRad);
  ctx.scale(bodyScaleX, bodyScaleY);
  ctx.translate(-pivots.torso.x, -pivots.torso.y);

  // C2) Upper Body + Pose Arms (Idle / Adjust-Glasses Split Idle / Focus Writing / Break Mug / Doze)
  // NOTE: Never apply whole-body sine jitter for writingMotion — body-*.webp includes the neck,
  // shoulders, and both arms, so translating it detaches the neck from the head and looks robotic.
  // When focusBase + foregroundArms.focusPen are both available, animate ONLY the isolated writing hand!
  const focusBaseUrl = manifest.bodies.focusBase;
  const focusPenUrl = manifest.foregroundArms?.focusPen;
  const useAnimatedFocusPen =
    state.pose === 'focus' &&
    Boolean(
      focusBaseUrl &&
        focusPenUrl &&
        hasRigAsset(assets, focusBaseUrl) &&
        hasRigAsset(assets, focusPenUrl),
    );

  // Full raised-arm adjust_glasses uses clean split body-idle-base + arm-idle-right + arm-adjust-glasses
  // so body-idle's resting forearm NEVER coexists with the raised arm (zero 3rd-arm bug!).
  const idleBaseUrl = manifest.bodies.idleBase;
  const idleRightArmUrl = manifest.foregroundArms?.idleRightArm;
  const adjustGlassesArmUrl = manifest.foregroundArms?.adjustGlasses;
  const effectiveAdjustArmWeight = adjustGlassesArmWeight;
  const useFullAdjustGlassesArm =
    vis.body &&
    state.pose === 'idle' &&
    state.glassesOn &&
    vis.glasses &&
    (effectiveAdjustArmWeight > 0.005 || adjustGlassesWeight > 0.005) &&
    Boolean(
      idleBaseUrl &&
        adjustGlassesArmUrl &&
        hasRigAsset(assets, idleBaseUrl) &&
        hasRigAsset(assets, adjustGlassesArmUrl),
    );
  const adjustElbow = manifest.foregroundArms?.adjustGlassesPivot ?? { x: 488, y: 610 };

  if (vis.body) {
    if (useFullAdjustGlassesArm && idleBaseUrl) {
      drawImg(idleBaseUrl);
      // Smoothly lift the resting right forearm upward (CCW, never down into desk!) before raised arm enters
      const restArmAlpha = clamp(1 - adjustGlassesWeight * 1.15, 0, 1);
      if (restArmAlpha > 0.005 && idleRightArmUrl && hasRigAsset(assets, idleRightArmUrl)) {
        const restLiftRot = -(1 - restArmAlpha) * 0.14;
        ctx.save();
        ctx.translate(adjustElbow.x, adjustElbow.y);
        ctx.rotate(restLiftRot);
        ctx.translate(-adjustElbow.x, -adjustElbow.y);
        drawImg(idleRightArmUrl, restArmAlpha);
        ctx.restore();
      }
    } else if (useAnimatedFocusPen && focusBaseUrl && focusPenUrl) {
      drawImg(focusBaseUrl);

      // Natural cursive handwriting cadence (~4.6s gentle stroke bursts separated by brief 1.4s think pauses)
      const cycle = time % 6.0;
      const burstEnv =
        cycle < 0.4
          ? cycle / 0.4
          : cycle < 4.3
            ? 1
            : cycle < 4.8
              ? (4.8 - cycle) / 0.5
              : 0;
      const baseWriteWeight = manualMode
        ? clamp(cur.writingMotion, 0, 1)
        : writingSpeakWeight * burstEnv;
      const writeWeight = baseWriteWeight * (state.reducedMotion ? 0.45 : 1);

      const penPivot = manifest.foregroundArms?.focusPenPivot ?? { x: 515, y: 625 };
      const penDx = (Math.sin(time * 2.4) * 1.15 + Math.sin(time * 5.1) * 0.72) * writeWeight;
      const penDy = (Math.cos(time * 4.7) * 0.62 + Math.sin(time * 2.1) * 0.32) * writeWeight;
      const penRot = Math.sin(time * 3.8 + 0.6) * 0.013 * writeWeight;

      ctx.save();
      ctx.translate(penPivot.x + penDx, penPivot.y + penDy);
      ctx.rotate(penRot);
      ctx.translate(-penPivot.x, -penPivot.y);
      drawImg(focusPenUrl);
      ctx.restore();
    } else {
      const requestedBodyUrl = manifest.bodies[state.pose];
      const bodyUrl =
        requestedBodyUrl && hasRigAsset(assets, requestedBodyUrl)
          ? requestedBodyUrl
          : manifest.bodies.idle;
      drawImg(bodyUrl);
    }
  }

  // Track A: dynamic soft jaw/chin shadow cast onto neck & collar before Head bone
  if (useCanvasEnhanced && vis.body && vis.headBase) {
    renderDynamicJawShadow(ctx, manifest, cur, breathDelta, useSprites);
    canvas2DDrawCalls += 1;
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
    hasRigAsset(assets, manifest.head.sclera) &&
    hasRigAsset(assets, manifest.head.irises);

  if (vis.headBase) {
    drawImg(hasGazeSplit && vis.eyesPupils ? manifest.head.sclera : manifest.head.base);
  }

  // 0px-locked facial feature group (MUST stay at exact 0px offset relative to head-sclera so
  // eye sockets, eye-rim masks, blink patches, and mouth patches NEVER drift or double-up when turning!)
  // True 2.5D depth parallax is carried by backHair (-8px), head skew, glasses (+2.5px), sideLocks (+7.8px), and bangs (+9px).
  ctx.save();

  // Determine opaque replacement eye state BEFORE drawing irises/eyeRim so closed or
  // happy-crescent eyes never bleed shifted irises or outer eyelash tips underneath!
  // Guard BOTH eyeClosed & eyeHappy with hasRigAsset so a missing texture never leaves empty sclera sockets.
  const avgEyeOpen = (cur.eyeOpenL + cur.eyeOpenR) * 0.5;
  const eyeClosedActive =
    vis.faceOverlay && avgEyeOpen < 0.24 && hasRigAsset(assets, manifest.head.eyeClosed);
  const eyeHappyActive =
    vis.faceOverlay &&
    !eyeClosedActive &&
    state.expression === 'happy' &&
    (!manualMode || avgEyeOpen >= 0.72) &&
    hasRigAsset(assets, manifest.head.eyeHappy);
  const eyeHalfActive =
    vis.faceOverlay &&
    !eyeClosedActive &&
    !eyeHappyActive &&
    avgEyeOpen < 0.72 &&
    hasRigAsset(assets, manifest.head.eyeHalf);
  const suppressOpenEyeStack = eyeClosedActive || eyeHappyActive;

  // Real 60fps Live2D 3-layer eye stack: clean sclera -> shifted full iris -> exact hand-drawn eye-rim mask
  // (half / cool / think patches now feature carved transparent eye-slit apertures, so live gaze tracks in ALL expressions!)
  if (vis.eyesPupils && hasGazeSplit && !suppressOpenEyeStack) {
    const { rx, ry, maxGazeX, maxGazeY } = manifest.eyeSocketRadii;
    const clipOffsetY = manifest.eyeSocketRadii.clipOffsetY ?? 4;
    const gx = cur.gazeX * maxGazeX;
    const gy = cur.gazeY * maxGazeY;
    const hasEyeRim = hasRigAsset(assets, manifest.head.eyeRim);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(pivots.leftEye.x, pivots.leftEye.y + clipOffsetY, rx, ry, 0, 0, Math.PI * 2);
    ctx.ellipse(pivots.rightEye.x, pivots.rightEye.y + clipOffsetY, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(gx, gy);
    drawImg(manifest.head.irises);
    ctx.restore();

    // Overlay exact almond eyelashes & lower-eyelid rim ON TOP of moved irises (zero spillover!)
    if (hasEyeRim) {
      drawImg(manifest.head.eyeRim);
    }

    // Track A: continuous upper-eyelid descent shade + dual-layer lamp-reactive iris catchlights
    if (useCanvasEnhanced) {
      renderEyeMicroDetails(
        ctx,
        manifest,
        cur,
        lampFade,
        eyeClosedActive,
        eyeHappyActive,
        useSprites,
      );
      canvas2DDrawCalls += 1;
    }
  }

  // Procedural soft rosy cheek blush (scales smoothly with blush param)
  if (cur.blush > 0.02) {
    const bAlpha = cur.blush * 0.34;
    const blushSprite = useSprites ? getRadialSprite('rig-cheek-blush', 64, CHEEK_BLUSH_STOPS) : null;
    if (blushSprite) {
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * bAlpha;
      ctx.drawImage(blushSprite, pivots.cheekLeft.x - 28, pivots.cheekLeft.y - 18, 56, 36);
      ctx.drawImage(blushSprite, pivots.cheekRight.x - 28, pivots.cheekRight.y - 18, 56, 36);
      ctx.globalAlpha = prevAlpha;
    } else {
      for (let i = 0; i < 2; i += 1) {
        const pt = i === 0 ? pivots.cheekLeft : pivots.cheekRight;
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
  }

  // Coordinate-locked expression eye & mouth patches (0px registration, 100% opaque — zero ghosting!)
  if (vis.faceOverlay) {
    if (eyeClosedActive) {
      drawImg(manifest.head.eyeClosed, 1);
    } else if (eyeHappyActive) {
      drawImg(manifest.head.eyeHappy, 1);
    } else if (eyeHalfActive) {
      drawImg(manifest.head.eyeHalf, 1);
    } else if (state.expression === 'cool') {
      if (manifest.head.eyeCool && hasRigAsset(assets, manifest.head.eyeCool)) {
        drawImg(manifest.head.eyeCool, 1);
      } else if (hasRigAsset(assets, manifest.head.eyeHalf)) {
        // Aperture eyelid patch renders cleanly at full opacity with live iris gaze (zero translucent ghosting!)
        drawImg(manifest.head.eyeHalf, 1);
      }
    } else if (state.expression === 'think') {
      if (manifest.head.eyeThink && hasRigAsset(assets, manifest.head.eyeThink)) {
        drawImg(manifest.head.eyeThink, 1);
      }
    } else if (state.expression === 'smirk') {
      if (manifest.head.eyeCool && hasRigAsset(assets, manifest.head.eyeCool)) {
        drawImg(manifest.head.eyeCool, 1);
      }
    }

    // Crisp 100%-opaque mouth overlay (ZERO translucent double-lip ghosting!)
    // While autonomously asleep in doze pose, keep mouth serenely closed instead of grinning/gasping.
    const asleepClosedMouth = !manualMode && state.pose === 'doze';
    const hasLiveSpeechAudio = typeof state.speechLevel === 'number';
    const activelyTalking =
      (!manualMode && !asleepClosedMouth && (state.speaking || hasLiveSpeechAudio)) ||
      Boolean(manualMode && state.debug?.autoTalk);
    if (activelyTalking) {
      if (talkVowel === 'a' && hasRigAsset(assets, manifest.head.mouthTalk)) {
        drawImg(manifest.head.mouthTalk, 1);
      } else if (talkVowel === 'e' && hasRigAsset(assets, manifest.head.mouthHappy)) {
        drawImg(manifest.head.mouthHappy, 1);
      } else if (talkVowel === 'o' && hasRigAsset(assets, manifest.head.mouthSurprised)) {
        drawImg(manifest.head.mouthSurprised, 1);
      } else if (talkVowel === 'mid' && hasRigAsset(assets, manifest.head.mouthMid)) {
        drawImg(manifest.head.mouthMid, 1);
      }
      // 'closed' shows the clean gentle smile on head-base directly
    } else if (asleepClosedMouth) {
      // Keep calm closed sleeping expression on head-base
    } else if (state.expression === 'surprised' && hasRigAsset(assets, manifest.head.mouthSurprised)) {
      drawImg(manifest.head.mouthSurprised, 1);
    } else if (manualMode && !state.debug?.autoTalk && cur.mouthOpen > 0.14) {
      // Manual debug slider steps cleanly across 4 crisp opaque shapes
      if (cur.mouthOpen >= 0.72 && hasRigAsset(assets, manifest.head.mouthTalk)) {
        drawImg(manifest.head.mouthTalk, 1);
      } else if (cur.mouthOpen >= 0.42 && hasRigAsset(assets, manifest.head.mouthHappy)) {
        drawImg(manifest.head.mouthHappy, 1);
      } else if (hasRigAsset(assets, manifest.head.mouthMid)) {
        drawImg(manifest.head.mouthMid, 1);
      }
    } else if (state.expression === 'happy' && hasRigAsset(assets, manifest.head.mouthHappy)) {
      drawImg(manifest.head.mouthHappy, 1);
    } else if (
      state.expression === 'smirk' &&
      manifest.head.mouthSmirk &&
      hasRigAsset(assets, manifest.head.mouthSmirk)
    ) {
      drawImg(manifest.head.mouthSmirk, 1);
    } else if (
      state.expression === 'think' &&
      manifest.head.mouthFlat &&
      hasRigAsset(assets, manifest.head.mouthFlat)
    ) {
      drawImg(manifest.head.mouthFlat, 1);
    }
  }

  // Track A: soft cast-shadow of bangs onto forehead skin (grounds bangs so they never float like a wig)
  if (useCanvasEnhanced && vis.headBase && vis.hairFront) {
    renderBangsForeheadShadow(ctx, manifest, bangsSwayX, lampFade, useSprites);
    canvas2DDrawCalls += 1;
  }

  // Optional glasses (0px-locked to nose bridge & ears; smoothly lifts by glassesLiftY during adjust_glasses push!)
  if (vis.glasses && state.glassesOn) {
    const hasGlassesLift = Math.abs(glassesLiftY) > 0.001;
    if (hasGlassesLift) {
      ctx.save();
      ctx.translate(0, glassesLiftY);
    }
    drawImg(manifest.accessories.glasses);

    // Monotonic crisp diagonal anime lens-glint sweep during adjust_glasses (never stalls or reverses!)
    const effectiveGlintAlpha =
      glintAlpha > 0.005
        ? glintAlpha
        : adjustGlassesWeight > 0.02 && glintProgress === 0 && !useFullAdjustGlassesArm
          ? clamp(adjustGlassesWeight, 0, 1) * (state.reducedMotion ? 0.22 : 0.42)
          : 0;
    if (effectiveGlintAlpha > 0.005) {
      const lensRx = manifest.eyeSocketRadii.lensClipRx ?? 24;
      const lensRy = manifest.eyeSocketRadii.lensClipRy ?? 17;
      const lensOffY = manifest.eyeSocketRadii.lensClipOffsetY ?? 3;
      const sweep = (glintProgress * 2 - 1) * (lensRx + 14);
      const glintSprite = useSprites ? getRadialSprite('rig-lens-glint', 48, LENS_GLINT_STOPS) : null;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 2; i += 1) {
        const eyePt = i === 0 ? pivots.leftEye : pivots.rightEye;
        const lensCy = eyePt.y + lensOffY;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(eyePt.x, lensCy, lensRx, lensRy, 0, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(eyePt.x + sweep, lensCy);
        ctx.rotate(-0.46);
        if (glintSprite) {
          ctx.globalAlpha = effectiveGlintAlpha;
          ctx.drawImage(glintSprite, -14, -lensRy * 1.6, 28, lensRy * 3.2);
        } else {
          const g = ctx.createRadialGradient(0, 0, 1, 0, 0, lensRy * 1.4);
          g.addColorStop(0, `rgba(255, 252, 244, ${effectiveGlintAlpha})`);
          g.addColorStop(0.45, `rgba(232, 242, 255, ${effectiveGlintAlpha * 0.45})`);
          g.addColorStop(1, 'rgba(232, 242, 255, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(-16, -lensRy * 1.6, 32, lensRy * 3.2);
        }
        ctx.restore();
      }
      ctx.restore();
    }
    if (hasGlassesLift) {
      ctx.restore();
    }
  }

  ctx.restore(); // end feature parallax

  // C4) Front Hair & Optional Independent Spring-Physics Side Locks (root-anchored shear!)
  if (vis.hairFront) {
    // In Track A, crown stays welded 0px to the skull while strip-bend moves only lower tips;
    // Classic retains legacy gentle root-anchored parallax.
    const frontShiftX = useCanvasEnhanced ? 0 : cur.headX * 1.4 + bangsSwayX * 0.12;
    const frontShiftY = useCanvasEnhanced ? 0 : cur.headY * 0.65;
    const sideShearX = useCanvasEnhanced ? 0 : clamp(bangsSwayX * 0.006, -0.035, 0.035);
    const bangsShearX = useCanvasEnhanced ? 0 : clamp(bangsSwayX * 0.0095, -0.052, 0.052);

    // Left dangling side lock: in doze pose, clip cleanly in BODY space at manifest.dozeSideHairClipY
    // so BOTH bun AND long side locks tuck behind the raised wrist/forearm without drifting with head turns!
    if (hairSpec.sideLeft && hairSpec.sideLeftPivot) {
      ctx.save();
      if (state.pose === 'doze' && typeof manifest.dozeSideHairClipY === 'number') {
        const invHead = invertAffine(headLocalMat);
        if (invHead) {
          ctx.transform(invHead[0], invHead[1], invHead[2], invHead[3], invHead[4], invHead[5]);
          ctx.beginPath();
          ctx.rect(0, 0, W, manifest.dozeSideHairClipY);
          ctx.clip();
          ctx.transform(
            headLocalMat[0],
            headLocalMat[1],
            headLocalMat[2],
            headLocalMat[3],
            headLocalMat[4],
            headLocalMat[5],
          );
        } else {
          ctx.beginPath();
          ctx.rect(0, 0, W, manifest.dozeSideHairClipY);
          ctx.clip();
        }
      }
      const sl = hairSpec.sideLeftPivot;
      ctx.translate(sl.x + frontShiftX, sl.y + frontShiftY);
      ctx.rotate(useCanvasEnhanced ? sideLRot * 0.16 : sideLRot * 0.72);
      ctx.transform(1, 0, sideShearX, 1, 0, 0);
      ctx.translate(-sl.x, -sl.y);
      drawEnhancedHair(hairSpec.sideLeft, sl, hairWave?.sideLeft, sideLRot * 0.16, {
        crownLockRatio: 0.18,
        rootRotScale: 0,
        softFadeStartY:
          state.pose === 'doze' && typeof manifest.dozeSideHairClipY === 'number'
            ? manifest.dozeSideHairClipY - 22
            : undefined,
        softFadeEndY:
          state.pose === 'doze' && typeof manifest.dozeSideHairClipY === 'number'
            ? manifest.dozeSideHairClipY
            : undefined,
      });
      ctx.restore();
    }

    // Right dangling side lock (optional per hairstyle)
    if (hairSpec.sideRight && hairSpec.sideRightPivot) {
      ctx.save();
      const sr = hairSpec.sideRightPivot;
      ctx.translate(sr.x + frontShiftX, sr.y + frontShiftY);
      ctx.rotate(useCanvasEnhanced ? sideRRot * 0.16 : sideRRot * 0.72);
      ctx.transform(1, 0, sideShearX, 1, 0, 0);
      ctx.translate(-sr.x, -sr.y);
      drawEnhancedHair(hairSpec.sideRight, sr, hairWave?.sideRight, sideRRot * 0.16, {
        crownLockRatio: 0.18,
        rootRotScale: 0,
      });
      ctx.restore();
    }

    // Front wispy bangs (top crown stays fused to skull while lower bangs tips sway gracefully)
    ctx.save();
    const bgp = hairSpec.bangsPivot;
    ctx.translate(bgp.x + frontShiftX, bgp.y + frontShiftY);
    ctx.rotate(useCanvasEnhanced ? 0 : bangsSwayRot * 0.72);
    ctx.transform(1, 0, bangsShearX, 1, 0, 0);
    ctx.translate(-bgp.x, -bgp.y);
    drawEnhancedHair(hairSpec.bangs, bgp, hairWave?.bangs, 0, {
      strips: 6,
      crownLockRatio: manifest.id === 'eri' ? 0.36 : 0.44,
      rootRotScale: 0,
    });
    ctx.restore();
  }

  // Track A: subtle warm directional desk-lamp rim glow on lamp-facing cheek/hair silhouette
  if (useCanvasEnhanced && vis.headBase) {
    renderLampCharacterRim(ctx, manifest, lampFade, cur, useSprites);
    if (lampFade > 0.02) canvas2DDrawCalls += 1;
  }

  ctx.restore(); // end Head bone

  // C5) Foreground doze chin-rest palm (wrist-anchored micro-tilt, 0px wrist translation so seam never detaches!)
  const dozeHandUrl = manifest.foregroundArms?.dozeHand;
  if (vis.body && state.pose === 'doze' && dozeHandUrl && hasRigAsset(assets, dozeHandUrl)) {
    const dozePivot = envelope.dozeHandPivot;
    const wristTilt = clamp(headRotRad * 0.2, -0.024, 0.024);
    if (dozeHandFollowX !== 0 || dozeHandFollowY !== 0 || (dozePivot && Math.abs(wristTilt) > 0.0005)) {
      ctx.save();
      ctx.translate(headShiftX * dozeHandFollowX, headShiftY * dozeHandFollowY);
      if (dozePivot && Math.abs(wristTilt) > 0.0005) {
        ctx.translate(dozePivot.x, dozePivot.y);
        ctx.rotate(wristTilt);
        ctx.translate(-dozePivot.x, -dozePivot.y);
      }
      drawImg(dozeHandUrl);
      ctx.restore();
    } else {
      drawImg(dozeHandUrl);
    }
  }

  // C5.5) Foreground raised adjust_glasses arm (anchored 0px at elbow in BODY bone, rendered AFTER Head + Glasses + Bangs!)
  // Fingertips dynamically track the nose-bridge anchor in Body space during contact while keeping the elbow grounded.
  if (useFullAdjustGlassesArm && effectiveAdjustArmWeight > 0.005 && adjustGlassesArmUrl) {
    const bridgeAnchor = manifest.foregroundArms?.glassesBridgeAnchor ?? { x: 662, y: 242 };
    const tipAnchor = manifest.foregroundArms?.adjustGlassesTipAnchor ?? { x: 656, y: 244 };
    const bridgeInBody = applyAffinePoint(headLocalMat, bridgeAnchor.x, bridgeAnchor.y + glassesLiftY);

    ctx.save();
    if (useCanvasEnhanced) {
      const armIk = computeTwoBoneArmKinematics(
        adjustElbow,
        tipAnchor,
        bridgeInBody,
        adjustGlassesArmLift,
        adjustGlassesContact,
      );
      ctx.translate(adjustElbow.x + armIk.elbowShiftX, adjustElbow.y + armIk.elbowShiftY);
      ctx.rotate(armIk.rotRad);
      ctx.translate(-adjustElbow.x, -adjustElbow.y);
      ctx.translate(armIk.tipDx * 0.25, armIk.tipDy * 0.25);
    } else {
      const tipDx = clamp((bridgeInBody.x - tipAnchor.x) * adjustGlassesContact, -5, 5);
      const tipDy = clamp((bridgeInBody.y - tipAnchor.y) * adjustGlassesContact, -5, 5);
      const swingRad = -(1 - adjustGlassesArmLift) * 0.2;
      ctx.translate(adjustElbow.x + tipDx, adjustElbow.y + tipDy);
      ctx.rotate(swingRad);
      ctx.translate(-adjustElbow.x, -adjustElbow.y);
    }
    drawImg(adjustGlassesArmUrl, clamp(effectiveAdjustArmWeight, 0, 1));
    ctx.restore();
  }

  ctx.restore(); // end Body bone
  } // end !renderedViaWebGL

  // ---- LAYER C6: Front-desk interactive props resting on the wooden tabletop ----
  if (vis.roomDesk) {
    renderDeskPropsLayer(ctx, manifest, assets, state, time, 'front-desk', useSprites, nowMs);
  }

  // Optional live visual calibration guides in RigDebugPanel (zero overhead when disabled)
  if (manualMode && state.debug?.showGuides && typeof ctx.stroke === 'function') {
    const clipOffY = manifest.eyeSocketRadii.clipOffsetY ?? 4;
    ctx.save();
    ctx.lineWidth = 1.25;
    // Desk back edge reference line
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.beginPath();
    ctx.rect(0, deskBackEdgeY, W, 0.5);
    ctx.stroke();

    // Eye socket clip ellipses (in transformed head space)
    ctx.save();
    ctx.translate(pivots.torso.x + bodyShiftX, pivots.torso.y + bodyShiftY);
    ctx.rotate(bodyRotRad);
    ctx.scale(bodyScaleX, bodyScaleY);
    ctx.translate(-pivots.torso.x, -pivots.torso.y);
    ctx.transform(
      headLocalMat[0],
      headLocalMat[1],
      headLocalMat[2],
      headLocalMat[3],
      headLocalMat[4],
      headLocalMat[5],
    );
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
    ctx.beginPath();
    ctx.ellipse(
      pivots.leftEye.x,
      pivots.leftEye.y + clipOffY,
      manifest.eyeSocketRadii.rx,
      manifest.eyeSocketRadii.ry,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(
      pivots.rightEye.x,
      pivots.rightEye.y + clipOffY,
      manifest.eyeSocketRadii.rx,
      manifest.eyeSocketRadii.ry,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();

    // Key bone pivots
    const pivotPoints = [
      { pt: pivots.torso, color: '#34d399' },
      { pt: pivots.neck, color: '#f43f5e' },
      ...(manifest.foregroundArms?.adjustGlassesPivot
        ? [{ pt: manifest.foregroundArms.adjustGlassesPivot, color: '#a78bfa' }]
        : []),
    ];
    for (const { pt, color } of pivotPoints) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    hasBreakBody,
    hasLitDesk,
    bodyBreathDelta: breathDelta,
    renderBackend: activeBackend,
    meshVertices,
    drawCalls: renderedViaWebGL ? webglDrawCalls : canvas2DDrawCalls,
    fallbackActive,
  };
}
