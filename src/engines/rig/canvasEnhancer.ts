import { getRadialSprite, isRealCanvasContext } from '../../utils/canvasSprites';
import type { RigManifest, RigParams, RigPoint } from '../companionRigTypes';
import type { RigLayerBound } from './layerBounds';
import type { TrimmedRigBitmap } from './manifest';
import { clamp, smoothstep } from './mathAndSpring';

const MAX_HAIR_STRIPS = 8;
const DEFAULT_HAIR_STRIPS = 6;
const HAIR_STRIP_OVERLAP_PX = 1.5;

const JAW_SHADOW_WARM_STOPS = [
  { offset: 0, color: 'rgba(74, 44, 34, 1)' },
  { offset: 0.52, color: 'rgba(74, 44, 34, 0.46)' },
  { offset: 1, color: 'rgba(74, 44, 34, 0)' },
] as const;

const JAW_SHADOW_COOL_STOPS = [
  { offset: 0, color: 'rgba(38, 42, 64, 1)' },
  { offset: 0.52, color: 'rgba(38, 42, 64, 0.44)' },
  { offset: 1, color: 'rgba(38, 42, 64, 0)' },
] as const;

const EYELID_SHADOW_WARM_STOPS = [
  { offset: 0, color: 'rgba(42, 28, 36, 1)' },
  { offset: 0.58, color: 'rgba(42, 28, 36, 0.48)' },
  { offset: 1, color: 'rgba(42, 28, 36, 0)' },
] as const;

const EYELID_SHADOW_COOL_STOPS = [
  { offset: 0, color: 'rgba(28, 30, 48, 1)' },
  { offset: 0.58, color: 'rgba(28, 30, 48, 0.46)' },
  { offset: 1, color: 'rgba(28, 30, 48, 0)' },
] as const;

const EYE_PRIMARY_CATCHLIGHT_STOPS = [
  { offset: 0, color: 'rgba(255, 254, 250, 1)' },
  { offset: 0.55, color: 'rgba(255, 252, 244, 0.65)' },
  { offset: 1, color: 'rgba(255, 252, 244, 0)' },
] as const;

const EYE_LAMP_CATCHLIGHT_STOPS = [
  { offset: 0, color: 'rgba(255, 234, 178, 1)' },
  { offset: 0.55, color: 'rgba(255, 206, 128, 0.52)' },
  { offset: 1, color: 'rgba(255, 192, 104, 0)' },
] as const;

const LAMP_CHAR_RIM_STOPS = [
  { offset: 0, color: 'rgba(255, 226, 166, 1)' },
  { offset: 0.45, color: 'rgba(255, 198, 118, 0.42)' },
  { offset: 1, color: 'rgba(255, 180, 96, 0)' },
] as const;

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export interface HairWaveStripParams {
  rootRot: number; // rad at root
  midBend: number; // rad secondary bend at mid-length
  tipLag: number; // px horizontal tip lag
  wavePhase: number; // radians continuous breeze ripple phase
  waveAmp: number; // px subtle wind wave amplitude
  strips?: number; // default 6
  /** Top fraction [0..0.75] of the hair layer welded 0px to the skull (prevents wig-cap sliding) */
  crownLockRatio?: number;
  /** Optional canvas-space or local-space vertical soft feather cutoff */
  softFadeStartY?: number;
  softFadeEndY?: number;
}

export interface HairWaveStripOffset {
  dx: number;
  bendRot: number;
}

export interface EnhancerScratchCache {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

export interface DrawBendingHairLayerInput {
  ctx: CanvasRenderingContext2D;
  img?: HTMLImageElement | null;
  trimmedBitmap?: TrimmedRigBitmap | null;
  bound?: RigLayerBound | null;
  canvasW: number;
  canvasH: number;
  pivot: RigPoint;
  wave: HairWaveStripParams;
  alpha?: number;
  scratchCanvas?: EnhancerScratchCache | null;
}

export interface TwoBoneArmKinematicsResult {
  rotRad: number;
  tipDx: number;
  tipDy: number;
  elbowShiftX: number;
  elbowShiftY: number;
}

/**
 * Lightweight reusable offscreen scratch canvas cache factory for pixel-smooth
 * `destination-in` soft feathering. Returns `null` safely in non-DOM/mock environments.
 */
export function createEnhancerScratchCache(
  width: number,
  height: number,
): EnhancerScratchCache | null {
  if (typeof document === 'undefined') return null;
  const safeW = Math.max(1, Math.round(finiteOr(width, 1)));
  const safeH = Math.max(1, Math.round(finiteOr(height, 1)));
  const canvas = document.createElement('canvas');
  canvas.width = safeW;
  canvas.height = safeH;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;
  return { canvas, ctx, width: safeW, height: safeH };
}

/**
 * Evaluates the exact horizontal displacement and incremental bend angle at
 * normalized hair-length coordinate `t` (`0` at scalp root .. `1` at hair tips).
 * Strictly returns `{ dx: 0, bendRot: 0 }` at `t = 0`.
 */
export function computeHairWaveStripOffset(
  t: number,
  wave: HairWaveStripParams,
): HairWaveStripOffset {
  const clampedT = clamp(finiteOr(t, 0), 0, 1);
  const lock = clamp(finiteOr(wave.crownLockRatio, 0), 0, 0.75);
  const flex = lock > 0.001 ? clamp((clampedT - lock) / (1 - lock), 0, 1) : clampedT;
  if (flex <= 0) {
    return { dx: 0, bendRot: 0 };
  }
  const tipLag = finiteOr(wave.tipLag, 0);
  const wavePhase = finiteOr(wave.wavePhase, 0);
  const waveAmp = finiteOr(wave.waveAmp, 0);
  const midBend = finiteOr(wave.midBend, 0);

  const dx =
    tipLag * flex * flex +
    Math.sin(wavePhase + flex * 2.4) * waveAmp * Math.pow(flex, 1.5);
  const bendRot = midBend * flex;
  return { dx, bendRot };
}

/**
 * Renders a hair texture sliced into horizontal wave strips (default 6, capped at 8)
 * with 1.5px strip overlap for zero hairline seams, 0px scalp root anchoring at `t = 0`,
 * continuous forward-chained secondary bending, and optional vertical soft feathering.
 * Returns the number of strips drawn.
 */
export function drawBendingHairLayer({
  ctx,
  img = null,
  trimmedBitmap = null,
  bound = null,
  canvasW,
  canvasH,
  pivot,
  wave,
  alpha = 1,
  scratchCanvas = null,
}: DrawBendingHairLayerInput): number {
  const baseAlpha = clamp(finiteOr(alpha, 1), 0, 1);
  if (baseAlpha <= 0.005) return 0;

  const source: CanvasImageSource | null = trimmedBitmap ? trimmedBitmap.bitmap : img;
  if (!source) return 0;

  const safeCanvasW = Math.max(1, finiteOr(canvasW, 1344));
  const safeCanvasH = Math.max(1, finiteOr(canvasH, 756));

  let boxX: number;
  let boxY: number;
  let boxW: number;
  let boxH: number;
  let srcBaseX: number;
  let srcBaseY: number;
  let srcScaleX: number;
  let srcScaleY: number;

  if (trimmedBitmap) {
    boxX = finiteOr(trimmedBitmap.x, 0);
    boxY = finiteOr(trimmedBitmap.y, 0);
    boxW = finiteOr(trimmedBitmap.w, 0);
    boxH = finiteOr(trimmedBitmap.h, 0);
    const bmpW = finiteOr(trimmedBitmap.bitmap.width, boxW);
    const bmpH = finiteOr(trimmedBitmap.bitmap.height, boxH);
    srcBaseX = 0;
    srcBaseY = 0;
    srcScaleX = boxW > 0 && bmpW > 0 ? bmpW / boxW : 1;
    srcScaleY = boxH > 0 && bmpH > 0 ? bmpH / boxH : 1;
  } else {
    boxX = bound ? finiteOr(bound.x, 0) : 0;
    boxY = bound ? finiteOr(bound.y, 0) : 0;
    boxW = bound ? finiteOr(bound.w, safeCanvasW) : safeCanvasW;
    boxH = bound ? finiteOr(bound.h, safeCanvasH) : safeCanvasH;
    const natW = img && Number.isFinite(img.naturalWidth) && img.naturalWidth > 0 ? img.naturalWidth : 0;
    const natH = img && Number.isFinite(img.naturalHeight) && img.naturalHeight > 0 ? img.naturalHeight : 0;
    srcScaleX = natW > 0 ? natW / safeCanvasW : 1;
    srcScaleY = natH > 0 ? natH / safeCanvasH : 1;
    srcBaseX = boxX * srcScaleX;
    srcBaseY = boxY * srcScaleY;
  }

  if (boxW <= 0 || boxH <= 0) return 0;

  const rawStrips =
    typeof wave.strips === 'number' && Number.isFinite(wave.strips)
      ? Math.round(wave.strips)
      : DEFAULT_HAIR_STRIPS;
  const stripCount = clamp(rawStrips, 1, MAX_HAIR_STRIPS);

  const pivotX = finiteOr(pivot.x, boxX + boxW * 0.5);
  const pivotY = finiteOr(pivot.y, boxY);
  const rootRot = finiteOr(wave.rootRot, 0);
  const midBend = finiteOr(wave.midBend, 0);
  const tipLag = finiteOr(wave.tipLag, 0);
  const waveAmp = finiteOr(wave.waveAmp, 0);

  const fadeStartY = wave.softFadeStartY;
  const fadeEndY = wave.softFadeEndY;
  const hasSoftFade =
    typeof fadeStartY === 'number' &&
    typeof fadeEndY === 'number' &&
    Number.isFinite(fadeStartY) &&
    Number.isFinite(fadeEndY) &&
    fadeEndY > fadeStartY;

  const halfOverlap = HAIR_STRIP_OVERLAP_PX * 0.5;
  const baseStripH = boxH / stripCount;

  const renderStripsTo = (
    targetCtx: CanvasRenderingContext2D,
    layerAlpha: number,
    usePerStripFade: boolean,
  ): number => {
    let drawnCount = 0;
    let accumBendX = 0;
    let accumBendY = 0;

    targetCtx.save();
    if (Math.abs(rootRot) > 1e-6) {
      targetCtx.translate(pivotX, pivotY);
      targetCtx.rotate(rootRot);
      targetCtx.translate(-pivotX, -pivotY);
    }

    for (let i = 0; i < stripCount; i += 1) {
      const t = i / stripCount;
      const nomTop = i * baseStripH;
      const nomBottom = (i + 1) * baseStripH;
      const stripTopCanvasY = boxY + nomTop;

      const { dx, bendRot } = computeHairWaveStripOffset(t, wave);
      const nextT = (i + 1) / stripCount;
      const nextOffset = i > 0 ? computeHairWaveStripOffset(nextT, wave) : null;

      let stripFade = 1;
      if (usePerStripFade && hasSoftFade) {
        if (stripTopCanvasY >= fadeEndY) {
          // Advance chain state consistently even when culled below cutoff
          if (Math.abs(bendRot) > 1e-6) {
            accumBendX += -Math.sin(bendRot) * baseStripH;
            accumBendY += (Math.cos(bendRot) - 1) * baseStripH;
          }
          continue;
        }
        const stripMidY = boxY + (nomTop + nomBottom) * 0.5;
        if (stripMidY > fadeStartY) {
          stripFade = 1 - smoothstep(fadeStartY, fadeEndY, stripMidY);
        }
      }

      const finalAlpha = layerAlpha * stripFade;
      if (finalAlpha > 0.004) {
        const relTop = i === 0 ? 0 : Math.max(0, nomTop - halfOverlap);
        const relBottom = i === stripCount - 1 ? boxH : Math.min(boxH, nomBottom + halfOverlap);
        const relH = Math.max(0.5, relBottom - relTop);

        const sx = srcBaseX;
        const sy = srcBaseY + relTop * srcScaleY;
        const sw = boxW * srcScaleX;
        const sh = relH * srcScaleY;
        const destY = boxY + relTop;

        const totalDx = i === 0 ? 0 : dx + accumBendX;
        const totalDy = i === 0 ? 0 : accumBendY;
        const shearX =
          i > 0 && nextOffset && baseStripH > 1
            ? clamp((nextOffset.dx - dx) / baseStripH, -0.22, 0.22)
            : 0;

        targetCtx.save();
        if (finalAlpha < 0.995) {
          targetCtx.globalAlpha *= finalAlpha;
        }

        // Strip 0 (t = 0) stays strictly anchored at 0px drift relative to the scalp root
        if (i > 0) {
          targetCtx.translate(pivotX + totalDx, stripTopCanvasY + totalDy);
          if (Math.abs(bendRot) > 1e-6) {
            targetCtx.rotate(bendRot);
          }
          if (Math.abs(shearX) > 1e-5) {
            targetCtx.transform(1, 0, shearX, 1, 0, 0);
          }
          targetCtx.translate(-pivotX, -stripTopCanvasY);
        }

        targetCtx.drawImage(source, sx, sy, sw, sh, boxX, destY, boxW, relH);
        targetCtx.restore();
        drawnCount += 1;
      }

      // Propagate cumulative hinge displacement to keep adjacent strip boundaries seamless
      if (i > 0 && Math.abs(bendRot) > 1e-6) {
        accumBendX += -Math.sin(bendRot) * baseStripH;
        accumBendY += (Math.cos(bendRot) - 1) * baseStripH;
      }
    }

    targetCtx.restore();
    return drawnCount;
  };

  // Real-canvas pixel-smooth soft feathering via reusable offscreen scratch canvas + destination-in gradient
  if (
    hasSoftFade &&
    scratchCanvas &&
    isRealCanvasContext(ctx) &&
    scratchCanvas.width >= safeCanvasW &&
    scratchCanvas.height >= safeCanvasH &&
    typeof scratchCanvas.ctx.createLinearGradient === 'function'
  ) {
    const sctx = scratchCanvas.ctx;
    const padMarginX =
      Math.ceil(
        Math.abs(tipLag) +
          Math.abs(waveAmp) +
          (Math.abs(rootRot) + Math.abs(midBend)) * boxH,
      ) + 20;
    const padMarginY = Math.ceil((Math.abs(rootRot) + Math.abs(midBend)) * boxW) + 16;

    const padX = Math.max(0, Math.floor(boxX - padMarginX));
    const padY = Math.max(0, Math.floor(boxY - padMarginY));
    const padMaxX = Math.min(scratchCanvas.width, Math.ceil(boxX + boxW + padMarginX));
    const padMaxY = Math.min(scratchCanvas.height, Math.ceil(boxY + boxH + padMarginY));
    const padW = padMaxX - padX;
    const padH = padMaxY - padY;

    if (padW > 0 && padH > 0) {
      sctx.save();
      sctx.globalCompositeOperation = 'source-over';
      sctx.globalAlpha = 1;
      sctx.clearRect(0, 0, scratchCanvas.width, scratchCanvas.height);
      const drawn = renderStripsTo(sctx, 1, false);
      if (drawn === 0) {
        sctx.restore();
        return 0;
      }

      sctx.globalCompositeOperation = 'destination-in';
      const maskGrad = sctx.createLinearGradient(0, fadeStartY, 0, fadeEndY);
      maskGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      maskGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.52)');
      maskGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sctx.fillStyle = maskGrad;
      sctx.fillRect(padX, padY, padW, padH);
      sctx.restore();

      ctx.save();
      if (baseAlpha < 0.995) {
        ctx.globalAlpha *= baseAlpha;
      }
      ctx.drawImage(scratchCanvas.canvas, padX, padY, padW, padH, padX, padY, padW, padH);
      ctx.restore();
      return drawn;
    }
  }

  return renderStripsTo(ctx, baseAlpha, hasSoftFade);
}

/**
 * Renders a soft curved jaw/chin shadow onto the neck/collar area inside Body space
 * (drawn right before the Head bone subtree). Gently softens when looking upward so
 * Eri's crisp shirt collar stays clean, and enforces archetype-specific max alpha
 * (`<= 0.15` cool-rational vs `<= 0.19` warm).
 */
export function renderDynamicJawShadow(
  ctx: CanvasRenderingContext2D,
  manifest: RigManifest,
  cur: RigParams,
  bodyBreathDelta = 0,
  useSprites = isRealCanvasContext(ctx),
): void {
  const isCool = manifest.behaviorProfile?.archetype === 'cool-rational';
  const maxAlpha = isCool ? 0.15 : 0.19;

  const headX = clamp(finiteOr(cur.headX, 0), -1, 1);
  const headY = clamp(finiteOr(cur.headY, 0), -1, 1);
  const headZ = clamp(finiteOr(cur.headZ, 0), -1, 1);
  const breathDelta = clamp(finiteOr(bodyBreathDelta, 0), -1, 1);

  const pitchScale =
    headY < 0
      ? isCool
        ? clamp(1 + headY * 0.65, 0.28, 1)
        : clamp(1 + headY * 0.48, 0.45, 1)
      : 1 + headY * 0.18;

  const shadowAlpha = clamp(maxAlpha * 0.84 * pitchScale, 0, maxAlpha);
  if (shadowAlpha <= 0.005) return;

  const neck = manifest.pivots.neck;
  const cx = neck.x + headX * 5;
  const cy = neck.y + (isCool ? 4 : 6) + headY * 3.5 - breathDelta * 1.4;

  // Compress vertically slightly when looking up to prevent bleeding onto high collars
  const upCompress = headY < 0 ? 1 + headY * 0.18 : 1;
  const rx = isCool ? 29 : 34;
  const ry = (isCool ? 10.5 : 13) * upCompress;
  const rotRad = headZ * 0.06;

  const sprite = useSprites
    ? getRadialSprite(
        isCool ? 'rig-jaw-shadow-cool' : 'rig-jaw-shadow-warm',
        64,
        isCool ? JAW_SHADOW_COOL_STOPS : JAW_SHADOW_WARM_STOPS,
      )
    : null;

  ctx.save();
  ctx.translate(cx, cy);
  if (Math.abs(rotRad) > 1e-5) {
    ctx.rotate(rotRad);
  }

  if (sprite) {
    ctx.globalAlpha *= shadowAlpha;
    ctx.drawImage(sprite, -rx, -ry, rx * 2, ry * 2);
  } else {
    const rgb = isCool ? '38, 42, 64' : '74, 44, 34';
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 1.5, 0, 0, rx);
    grad.addColorStop(0, `rgba(${rgb}, ${shadowAlpha})`);
    grad.addColorStop(0.52, `rgba(${rgb}, ${shadowAlpha * 0.45})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Renders a subtle curved cast-shadow onto the forehead skin right below the bangs tips
 * (drawn inside the 0px-locked Head feature group before front hair). Grounds bangs
 * onto the face so hair looks naturally rooted instead of floating like a flat wig cap.
 */
export function renderBangsForeheadShadow(
  ctx: CanvasRenderingContext2D,
  manifest: RigManifest,
  bangsSwayX: number,
  lampFade: number,
  useSprites = isRealCanvasContext(ctx),
): void {
  const isCool = manifest.behaviorProfile?.archetype === 'cool-rational';
  const shadowAlpha = isCool ? 0.12 : 0.16;
  const leftEye = manifest.pivots.leftEye;
  const rightEye = manifest.pivots.rightEye;
  const eyeMidX = (leftEye.x + rightEye.x) * 0.5;
  const eyeMidY = (leftEye.y + rightEye.y) * 0.5;
  const eyeSpan = Math.max(46, Math.abs(rightEye.x - leftEye.x));
  const rx = eyeSpan * 0.94;
  const ry = isCool ? 14 : 16;

  const lampDir = Math.sign(manifest.pivots.headCenter.x - manifest.pivots.lampBulb.x) || 1;
  const lampBiasX = lampDir * clamp(finiteOr(lampFade, 0), 0, 1) * 2.2;
  const shiftX = clamp(finiteOr(bangsSwayX, 0) * 0.28 + lampBiasX, -4.5, 4.5);
  const cx = eyeMidX + shiftX;
  const cy = eyeMidY - (isCool ? 21 : 23);

  const sprite = useSprites
    ? getRadialSprite(
        isCool ? 'rig-jaw-shadow-cool' : 'rig-jaw-shadow-warm',
        64,
        isCool ? JAW_SHADOW_COOL_STOPS : JAW_SHADOW_WARM_STOPS,
      )
    : null;

  ctx.save();
  ctx.translate(cx, cy);
  if (sprite) {
    ctx.globalAlpha *= shadowAlpha;
    ctx.drawImage(sprite, -rx, -ry, rx * 2, ry * 2);
  } else {
    const rgb = isCool ? '38, 42, 64' : '74, 44, 34';
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    grad.addColorStop(0, `rgba(${rgb}, ${shadowAlpha})`);
    grad.addColorStop(0.55, `rgba(${rgb}, ${shadowAlpha * 0.45})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Renders eye-socket clipped micro-details inside the 0px-locked Head feature group
 * (right after `eyeRim`):
 * (a) Continuous upper-eyelid shadow band for `avgEyeOpen` in `[0.24, 0.98]`;
 * (b) Dual-layer dynamic iris specular catchlight (upper-inner shimmer + lamp-facing warm reflection).
 * Completely skipped when `eyeClosedActive || eyeHappyActive`.
 */
export function renderEyeMicroDetails(
  ctx: CanvasRenderingContext2D,
  manifest: RigManifest,
  cur: RigParams,
  lampFade: number,
  eyeClosedActive: boolean,
  eyeHappyActive: boolean,
  useSprites = isRealCanvasContext(ctx),
): void {
  if (eyeClosedActive || eyeHappyActive) return;

  const eyeOpenL = clamp(finiteOr(cur.eyeOpenL, 1), 0, 1);
  const eyeOpenR = clamp(finiteOr(cur.eyeOpenR, 1), 0, 1);
  const avgEyeOpen = (eyeOpenL + eyeOpenR) * 0.5;
  if (avgEyeOpen <= 0.01) return;

  const { pivots, eyeSocketRadii } = manifest;
  const { rx, ry, maxGazeX, maxGazeY } = eyeSocketRadii;
  const clipOffsetY = eyeSocketRadii.clipOffsetY ?? 4;
  const isCool = manifest.behaviorProfile?.archetype === 'cool-rational';

  const leftCy = pivots.leftEye.y + clipOffsetY;
  const rightCy = pivots.rightEye.y + clipOffsetY;

  ctx.save();
  // Clip strictly to both almond eye sockets so shadows and speculars never spill out
  ctx.beginPath();
  ctx.ellipse(pivots.leftEye.x, leftCy, rx, ry, 0, 0, Math.PI * 2);
  ctx.ellipse(pivots.rightEye.x, rightCy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // (a) Continuous upper-eyelid drop shadow bridging open -> half -> closed
  if (avgEyeOpen >= 0.24 && avgEyeOpen <= 0.98) {
    const closeAmount = clamp(1 - avgEyeOpen, 0, 1);
    const lidAlpha = clamp((0.07 + closeAmount * 0.34) * (isCool ? 0.9 : 1), 0, 0.38);
    const shadowRx = rx * 1.18;
    const shadowRy = ry * (0.42 + closeAmount * 0.65);

    const lidSprite = useSprites
      ? getRadialSprite(
          isCool ? 'rig-eyelid-shadow-cool' : 'rig-eyelid-shadow-warm',
          64,
          isCool ? EYELID_SHADOW_COOL_STOPS : EYELID_SHADOW_WARM_STOPS,
        )
      : null;

    const eyes: readonly RigPoint[] = [
      { x: pivots.leftEye.x, y: leftCy },
      { x: pivots.rightEye.x, y: rightCy },
    ];

    for (let i = 0; i < eyes.length; i += 1) {
      const eye = eyes[i]!;
      const descentY = eye.y - ry + closeAmount * ry * 1.38;
      const shadowCy = descentY - shadowRy * 0.52;

      ctx.save();
      if (lidSprite) {
        ctx.globalAlpha *= lidAlpha;
        ctx.drawImage(
          lidSprite,
          eye.x - shadowRx,
          shadowCy - shadowRy,
          shadowRx * 2,
          shadowRy * 2,
        );
      } else {
        const rgb = isCool ? '28, 30, 48' : '42, 28, 36';
        ctx.translate(eye.x, shadowCy);
        ctx.scale(1, shadowRy / shadowRx);
        const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, shadowRx);
        grad.addColorStop(0, `rgba(${rgb}, ${lidAlpha})`);
        grad.addColorStop(0.58, `rgba(${rgb}, ${lidAlpha * 0.46})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, shadowRx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // (b) Dual-layer dynamic iris specular catchlight moving smoothly with gaze
  const openFade = smoothstep(0.24, 0.58, avgEyeOpen);
  if (openFade > 0.01) {
    const gazeDx = clamp(finiteOr(cur.gazeX, 0), -1, 1) * maxGazeX * 0.85;
    const gazeDy = clamp(finiteOr(cur.gazeY, 0), -1, 1) * maxGazeY * 0.85;
    const breathPhase = clamp(finiteOr(cur.breath, 0.5), 0, 1);
    const shimmer = 0.86 + 0.14 * Math.sin(breathPhase * Math.PI);

    const primaryAlpha = (isCool ? 0.52 : 0.62) * shimmer * openFade;
    const clampedLamp = clamp(finiteOr(lampFade, 0), 0, 1);
    const lampAlpha = clampedLamp * (isCool ? 0.44 : 0.52) * openFade;
    const lampDir = Math.sign(pivots.lampBulb.x - pivots.headCenter.x);

    const minEyeR = Math.min(rx, ry);
    const primaryR = Math.max(1.6, minEyeR * 0.16);
    const lampR = Math.max(1.3, minEyeR * 0.135);

    const primarySprite = useSprites
      ? getRadialSprite('rig-eye-catchlight-primary', 32, EYE_PRIMARY_CATCHLIGHT_STOPS)
      : null;
    const lampSprite =
      useSprites && lampAlpha > 0.01
        ? getRadialSprite('rig-eye-catchlight-lamp', 32, EYE_LAMP_CATCHLIGHT_STOPS)
        : null;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let i = 0; i < 2; i += 1) {
      const eyeX = (i === 0 ? pivots.leftEye.x : pivots.rightEye.x) + gazeDx;
      const eyeY = (i === 0 ? leftCy : rightCy) + gazeDy;
      // Upper-inner side (left eye shifts +x toward nose; right eye shifts -x toward nose)
      const innerSign = i === 0 ? 1 : -1;
      const pX = eyeX + innerSign * rx * 0.16;
      const pY = eyeY - ry * 0.28;

      if (primarySprite) {
        const prevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = prevAlpha * primaryAlpha;
        ctx.drawImage(primarySprite, pX - primaryR, pY - primaryR, primaryR * 2, primaryR * 2);
        ctx.globalAlpha = prevAlpha;
      } else {
        ctx.fillStyle = `rgba(255, 253, 248, ${primaryAlpha})`;
        ctx.beginPath();
        ctx.arc(pX, pY, primaryR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (lampAlpha > 0.01) {
        const lX = eyeX + lampDir * rx * 0.26;
        const lY = eyeY + ry * 0.18;
        if (lampSprite) {
          const prevAlpha = ctx.globalAlpha;
          ctx.globalAlpha = prevAlpha * lampAlpha;
          ctx.drawImage(lampSprite, lX - lampR, lY - lampR, lampR * 2, lampR * 2);
          ctx.globalAlpha = prevAlpha;
        } else {
          ctx.fillStyle = `rgba(255, 224, 158, ${lampAlpha})`;
          ctx.beginPath();
          ctx.arc(lX, lY, lampR, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Adds a subtle warm directional key-light rim along the lamp-facing cheek/hair silhouette
 * when `lampFade > 0.02`. Uses gentle `'screen'` compositing at peak alpha `<= 0.14 * lampFade`
 * and always restores canvas state cleanly.
 */
export function renderLampCharacterRim(
  ctx: CanvasRenderingContext2D,
  manifest: RigManifest,
  lampFade: number,
  cur: RigParams,
  useSprites = isRealCanvasContext(ctx),
): void {
  const clampedLamp = clamp(finiteOr(lampFade, 0), 0, 1);
  if (clampedLamp <= 0.02) return;

  const { pivots } = manifest;
  const rawDir = Math.sign(pivots.lampBulb.x - pivots.headCenter.x);
  const lampDir = rawDir === 0 ? -1 : rawDir;
  const isCool = manifest.behaviorProfile?.archetype === 'cool-rational';

  const headX = clamp(finiteOr(cur.headX, 0), -1, 1);
  const headY = clamp(finiteOr(cur.headY, 0), -1, 1);

  // Turning slightly toward the desk lamp catches marginally more rim light, strictly capped <= 0.14 * lampFade
  const turnBoost = 1 + clamp(headX * lampDir, -1, 1) * 0.14;
  const maxAllowedAlpha = 0.14 * clampedLamp;
  const cheekAlpha = clamp((isCool ? 0.105 : 0.12) * turnBoost * clampedLamp, 0, maxAllowedAlpha);
  const hairAlpha = clamp(cheekAlpha * 0.72, 0, maxAllowedAlpha);

  const rimSprite = useSprites
    ? getRadialSprite('rig-lamp-char-rim', 64, LAMP_CHAR_RIM_STOPS)
    : null;

  const lobes: readonly {
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    rot: number;
    alpha: number;
  }[] = [
    {
      cx: pivots.headCenter.x + lampDir * (isCool ? 74 : 78) + headX * 2.5,
      cy: pivots.headCenter.y + 34 + headY * 1.5,
      rx: 32,
      ry: 58,
      rot: lampDir * -0.14,
      alpha: cheekAlpha,
    },
    {
      cx: pivots.headCenter.x + lampDir * (isCool ? 80 : 84) + headX * 2.0,
      cy: pivots.headCenter.y - 38 + headY * 1.2,
      rx: 26,
      ry: 52,
      rot: lampDir * 0.16,
      alpha: hairAlpha,
    },
  ];

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  for (let i = 0; i < lobes.length; i += 1) {
    const lobe = lobes[i]!;
    if (lobe.alpha <= 0.002) continue;

    ctx.save();
    ctx.translate(lobe.cx, lobe.cy);
    ctx.rotate(lobe.rot);

    if (rimSprite) {
      ctx.globalAlpha *= lobe.alpha;
      ctx.drawImage(rimSprite, -lobe.rx, -lobe.ry, lobe.rx * 2, lobe.ry * 2);
    } else {
      ctx.scale(1, lobe.ry / lobe.rx);
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, lobe.rx);
      grad.addColorStop(0, `rgba(255, 226, 166, ${lobe.alpha})`);
      grad.addColorStop(0.45, `rgba(255, 198, 118, ${lobe.alpha * 0.42})`);
      grad.addColorStop(1, 'rgba(255, 180, 96, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, lobe.rx, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  ctx.restore();
}

/**
 * Pure 2-bone analytical arm kinematics helper for glasses-adjusting raise/contact:
 * - Bone 1 (shoulder -> elbow): tiny bounded settle (`Math.hypot(elbowShiftX, elbowShiftY) <= 1.5px`)
 *   so the elbow NEVER detaches from the sleeve or desk.
 * - Bone 2 (elbow -> fingertip): smooth S-curve forearm arc rotating cleanly toward `targetTip`,
 *   paired with a subtle mid-swing wrist arc lift and bounded fingertip convergence `(tipDx, tipDy)`.
 */
export function computeTwoBoneArmKinematics(
  elbow: RigPoint,
  restTip: RigPoint,
  targetTip: RigPoint,
  liftWeight: number,
  contactWeight: number,
): TwoBoneArmKinematicsResult {
  const lift = clamp(finiteOr(liftWeight, 0), 0, 1);
  const contact = clamp(finiteOr(contactWeight, 0), 0, 1);

  const ex = finiteOr(elbow.x, 0);
  const ey = finiteOr(elbow.y, 0);
  const restVx = finiteOr(restTip.x, ex) - ex;
  const restVy = finiteOr(restTip.y, ey) - ey;
  const targetVx = finiteOr(targetTip.x, ex) - ex;
  const targetVy = finiteOr(targetTip.y, ey) - ey;

  const restLen = Math.hypot(restVx, restVy);
  const targetLen = Math.hypot(targetVx, targetVy);

  let aimDelta = 0;
  if (restLen > 1e-4 && targetLen > 1e-4) {
    aimDelta = Math.atan2(targetVy, targetVx) - Math.atan2(restVy, restVx);
    while (aimDelta > Math.PI) aimDelta -= Math.PI * 2;
    while (aimDelta < -Math.PI) aimDelta += Math.PI * 2;
  }

  const liftEase = smoothstep(0, 1, lift);
  const contactEase = smoothstep(0, 1, contact);

  const armSide = restVx >= 0 ? 1 : -1;
  const baseSwingRad = 0.22;
  const swingRad = -armSide * (1 - liftEase) * baseSwingRad;
  const clampedAim = clamp(aimDelta, -0.14, 0.14);
  const aimWeight = clamp(liftEase * 0.35 + contactEase * 0.65, 0, 1);
  const rotRad = swingRad + clampedAim * aimWeight;

  // Compute fingertip position after forearm rotation around the elbow pivot
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const rotatedTipX = ex + restVx * cosR - restVy * sinR;
  const rotatedTipY = ey + restVx * sinR + restVy * cosR;

  const residualX = ex + targetVx - rotatedTipX;
  const residualY = ey + targetVy - rotatedTipY;

  // Bone 1: subtle shoulder/elbow settle strictly capped within 1.5px Euclidean radius
  const MAX_ELBOW_SHIFT = 1.5;
  const wristArcLift = Math.sin(lift * Math.PI);
  const rawElbowX = residualX * contactEase * 0.28;
  const rawElbowY = residualY * contactEase * 0.28 - wristArcLift * 0.65;
  const rawElbowMag = Math.hypot(rawElbowX, rawElbowY);
  const elbowScale = rawElbowMag > MAX_ELBOW_SHIFT ? MAX_ELBOW_SHIFT / rawElbowMag : 1;
  const elbowShiftX = rawElbowX * elbowScale;
  const elbowShiftY = rawElbowY * elbowScale;

  // Bone 2: bounded fingertip/wrist residual convergence + delicate mid-swing arc lift
  const remX = (residualX - elbowShiftX) * contactEase;
  const remY = (residualY - elbowShiftY) * contactEase;
  const tipDx = clamp(remX - armSide * wristArcLift * 1.4, -5, 5);
  const tipDy = clamp(remY - wristArcLift * 3.0, -5, 5);

  return {
    rotRad,
    tipDx,
    tipDy,
    elbowShiftX,
    elbowShiftY,
  };
}
