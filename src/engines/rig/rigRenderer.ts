import type {
  DeskPropSpec,
  HairStyleAssets,
  RigLayerVisibility,
  RigManifest,
  RigParams,
} from '../companionRigTypes';
import type { TalkVowel } from './behaviorController';
import type { HairPhysicsOutput } from './hairPhysics';
import {
  DEFAULT_RIG_MOTION_ENVELOPE,
  resolveDeskPropState,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from './manifest';
import { clamp } from './mathAndSpring';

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
  talkVowel: TalkVowel;
  hopOffsetY: number;
  adjustGlassesWeight?: number;
  time: number;
  lampFade: number;
  manualMode: boolean;
  vis: RigLayerVisibility;
}

export interface RenderRigHierarchyResult {
  hasBreakBody: boolean;
  hasLitDesk: boolean;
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

function renderDeskPropAmbientEffect(
  ctx: CanvasRenderingContext2D,
  prop: DeskPropSpec,
  stateKey: string,
  state: CompanionRuntimeState,
  time: number,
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
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const grad = ctx.createRadialGradient(pivot.x, pivot.y, 2, pivot.x, pivot.y, radius);
    grad.addColorStop(0, `rgba(255, 224, 150, ${0.42 * flicker})`);
    grad.addColorStop(0.45, `rgba(255, 176, 86, ${0.18 * flicker})`);
    grad.addColorStop(1, 'rgba(255, 160, 72, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pivot.x, pivot.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (effect === 'pulse-red') {
    if (stateKey !== 'active' && stateKey !== 'on') return;
    const pulse = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(time * 3.8 * (state.reducedMotion ? 0.5 : 1)));
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const halo = ctx.createRadialGradient(pivot.x, pivot.y, 1, pivot.x, pivot.y, 16);
    halo.addColorStop(0, `rgba(255, 68, 68, ${0.65 * pulse})`);
    halo.addColorStop(0.5, `rgba(255, 52, 52, ${0.22 * pulse})`);
    halo.addColorStop(1, 'rgba(255, 52, 52, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pivot.x, pivot.y, 16, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const t = (time * 0.34 + i / 3) % 1;
      const cx = pivot.x + Math.sin(t * Math.PI * 2 + i * 1.9) * 7 * motionScale;
      const cy = pivot.y - t * 44;
      const rad = 6 + t * 11;
      const alpha = Math.sin(t * Math.PI) * 0.16;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(255, 250, 244, ${alpha})`);
      grad.addColorStop(1, 'rgba(255, 250, 244, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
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
    ctx.save();
    for (let i = 0; i < 2; i += 1) {
      const t = (time * 0.38 + i * 0.5) % 1;
      const cx = pivot.x + Math.sin(t * Math.PI * 2 + i * 2.1) * 9 * motionScale;
      const cy = pivot.y - 8 - t * 34;
      const alpha = Math.sin(t * Math.PI) * 0.45;
      const r = 3.2 + t * 2.6;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
      grad.addColorStop(0, `rgba(255, 236, 196, ${alpha})`);
      grad.addColorStop(1, 'rgba(255, 236, 196, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.2, 0, Math.PI * 2);
      ctx.fill();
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
) {
  const activeProps = getActiveDeskProps(manifest, state);
  for (const prop of activeProps) {
    if (prop.layer !== layer) continue;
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
    ctx.save();
    const shadowRx = Math.max(10, renderW * 0.42);
    const shadowRy = Math.max(4, renderH * 0.085);
    const shadowGrad = ctx.createRadialGradient(cx, baseY, 1, cx, baseY, shadowRx);
    shadowGrad.addColorStop(0, 'rgba(20, 14, 10, 0.24)');
    shadowGrad.addColorStop(0.65, 'rgba(20, 14, 10, 0.1)');
    shadowGrad.addColorStop(1, 'rgba(20, 14, 10, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, shadowRx, shadowRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle hover highlight halo
    if (state.hoveredPropId === prop.id) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const hoverR = Math.max(renderW, renderH) * 0.62;
      const hoverGrad = ctx.createRadialGradient(cx, dy + renderH * 0.5, 4, cx, dy + renderH * 0.5, hoverR);
      hoverGrad.addColorStop(0, 'rgba(255, 240, 206, 0.18)');
      hoverGrad.addColorStop(1, 'rgba(255, 240, 206, 0)');
      ctx.fillStyle = hoverGrad;
      ctx.beginPath();
      ctx.arc(cx, dy + renderH * 0.5, hoverR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.drawImage(img, dx, dy, renderW, renderH);
    renderDeskPropAmbientEffect(ctx, prop, stateKey, state, time);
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
  talkVowel,
  hopOffsetY,
  adjustGlassesWeight = 0,
  time,
  lampFade,
  manualMode,
  vis,
}: RenderRigHierarchyInput): RenderRigHierarchyResult {
  const { bangsSwayX, bangsSwayRot, sideLRot, sideRRot, backHairX, backHairRot } = hairPhysics;
  const W = manifest.width;
  const H = manifest.height;
  const deskBackEdgeY = manifest.deskBackEdgeY ?? DESK_BACK_EDGE_Y;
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
  const litDeskUrl = manifest.staticLayers.roomDeskLit;
  const hasLitDesk = Boolean(litDeskUrl && assets.images.has(litDeskUrl));
  if (vis.roomDesk) {
    drawImg(manifest.staticLayers.roomDesk);
    if (hasLitDesk && litDeskUrl && lampFade > 0.005) {
      drawImg(litDeskUrl, clamp(lampFade, 0, 1));
    }
  }

  // ---- LAYER B: Real ON/OFF desk lamp, clean steam-free desk mug & behind-body desk props ----
  if (vis.lamp) {
    const lampUrl = state.lampLit
      ? manifest.staticLayers.lampOn
      : manifest.staticLayers.lampOff;
    drawImg(lampUrl);
  }
  const hasBreakBody = assets.images.has(manifest.bodies.break);
  if (vis.mugDesk && !(state.pose === 'break' && hasBreakBody)) {
    drawImg(manifest.staticLayers.mugDesk);
  }
  if (vis.roomDesk) {
    renderDeskPropsLayer(ctx, manifest, assets, state, time, 'behind-body');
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
  const bodyShiftY = hopOffsetY * 0.65;
  const bodyRotRad = cur.bodyZ * maxBodyRotRad;
  const bodyScaleY = 1 + breathDelta * breathScaleAmp;
  const bodyScaleX = 1 - breathDelta * (breathScaleAmp * 0.28);
  const invBodyScaleX = 1 / bodyScaleX;
  const invBodyScaleY = 1 / bodyScaleY;

  // Head local transform relative to neck pivot (respecting character-safe motionEnvelope)
  const headShiftX = cur.headX * maxHeadShiftX;
  const rawHeadShiftY = cur.headY * maxHeadShiftY;
  const headShiftY =
    (rawHeadShiftY < 0 ? rawHeadShiftY * headPitchUpScale : rawHeadShiftY) + hopOffsetY * 0.35;
  const headRotRad = cur.headZ * maxHeadRotRad;
  // Subtle 2.5D foreshortening proportional to the character's lateral/vertical envelope
  const foreshortenXScale = clamp(maxHeadShiftX / 8.5, 0.4, 1);
  const foreshortenYScale = clamp(maxHeadShiftY / 7.8, 0.4, 1);
  const headScaleX = 1 - Math.abs(cur.headX) * 0.036 * foreshortenXScale;
  const headScaleY = 1 - Math.abs(cur.headY) * 0.026 * foreshortenYScale;
  const headSkewX = -cur.headX * maxHeadSkewX;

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
    // Root-anchored Live2D shear: top crown stays locked to skull while lower hair tips flow naturally
    const backParallaxX = -cur.headX * 4.0 + backHairX * 0.18;
    const backParallaxY = -cur.headY * 2.2;
    const backShearX = clamp(backHairX * 0.0085, -0.055, 0.055);
    ctx.translate(bp.x + backParallaxX, bp.y + backParallaxY);
    ctx.rotate(backHairRot * 0.68);
    ctx.transform(1, 0, backShearX, 1, 0, 0);
    ctx.translate(-bp.x, -bp.y);
    drawImg(hairSpec.back);
    ctx.restore();
  }

  ctx.save();
  // Apply Body bone transform around desk contact anchor (so elbows stay grounded!)
  ctx.translate(pivots.torso.x + bodyShiftX, pivots.torso.y + bodyShiftY);
  ctx.rotate(bodyRotRad);
  ctx.scale(bodyScaleX, bodyScaleY);
  ctx.translate(-pivots.torso.x, -pivots.torso.y);

  // C2) Upper Body + Pose Arms (Idle / Focus Writing / Break Mug / Doze, with graceful fallback to idle)
  // NOTE: Never apply whole-body sine jitter for writingMotion — body-*.webp includes the neck,
  // shoulders, and both arms, so translating it detaches the neck from the head and looks robotic.
  // When focusBase + foregroundArms.focusPen are both available, animate ONLY the isolated writing hand!
  const focusBaseUrl = manifest.bodies.focusBase;
  const focusPenUrl = manifest.foregroundArms?.focusPen;
  const useAnimatedFocusPen =
    state.pose === 'focus' &&
    Boolean(focusBaseUrl && focusPenUrl && assets.images.has(focusBaseUrl) && assets.images.has(focusPenUrl));

  if (vis.body) {
    if (useAnimatedFocusPen && focusBaseUrl && focusPenUrl) {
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
        : (state.speaking ? 0.18 : 1) * burstEnv;
      const writeWeight = baseWriteWeight * (state.reducedMotion ? 0.45 : 1);

      const penPivot = manifest.foregroundArms?.focusPenPivot ?? { x: 515, y: 625 };
      const penDx = (Math.sin(time * 2.4) * 1.45 + Math.sin(time * 5.1) * 0.95) * writeWeight;
      const penDy = (Math.cos(time * 4.7) * 0.85 + Math.sin(time * 2.1) * 0.45) * writeWeight;
      const penRot = Math.sin(time * 3.8 + 0.6) * 0.018 * writeWeight;

      ctx.save();
      ctx.translate(penPivot.x + penDx, penPivot.y + penDy);
      ctx.rotate(penRot);
      ctx.translate(-penPivot.x, -penPivot.y);
      drawImg(focusPenUrl);
      ctx.restore();
    } else {
      const requestedBodyUrl = manifest.bodies[state.pose];
      const bodyUrl =
        requestedBodyUrl && assets.images.has(requestedBodyUrl)
          ? requestedBodyUrl
          : manifest.bodies.idle;
      drawImg(bodyUrl);
    }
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
    assets.images.has(manifest.head.sclera) &&
    assets.images.has(manifest.head.irises);

  if (vis.headBase) {
    drawImg(hasGazeSplit && vis.eyesPupils ? manifest.head.sclera : manifest.head.base);
  }

  // 0px-locked facial feature group (MUST stay at exact 0px offset relative to head-sclera so
  // eye sockets, eye-rim masks, blink patches, and mouth patches NEVER drift or double-up when turning!)
  // True 2.5D depth parallax is carried by backHair (-8px), head skew, glasses (+2.5px), sideLocks (+7.8px), and bangs (+9px).
  ctx.save();

  // Real 60fps Live2D 3-layer eye stack: clean sclera -> shifted full iris -> exact hand-drawn eye-rim mask
  if (vis.eyesPupils && hasGazeSplit) {
    const { rx, ry, maxGazeX, maxGazeY } = manifest.eyeSocketRadii;
    const gx = cur.gazeX * maxGazeX;
    const gy = cur.gazeY * maxGazeY;
    const hasEyeRim = assets.images.has(manifest.head.eyeRim);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(pivots.leftEye.x, pivots.leftEye.y + 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.ellipse(pivots.rightEye.x, pivots.rightEye.y + 4, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(gx, gy);
    drawImg(manifest.head.irises);
    ctx.restore();

    // Overlay exact almond eyelashes & lower-eyelid rim ON TOP of moved irises (zero spillover!)
    if (hasEyeRim) {
      drawImg(manifest.head.eyeRim);
    }
  }

  // Procedural soft rosy cheek blush (scales smoothly with blush param)
  if (cur.blush > 0.02) {
    const bAlpha = cur.blush * 0.34;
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
    const avgEyeOpen = (cur.eyeOpenL + cur.eyeOpenR) * 0.5;
    if (avgEyeOpen < 0.24) {
      drawImg(manifest.head.eyeClosed, 1);
    } else if (
      state.expression === 'happy' &&
      avgEyeOpen > 0.35 &&
      assets.images.has(manifest.head.eyeHappy)
    ) {
      drawImg(manifest.head.eyeHappy, 1);
    } else if (avgEyeOpen < 0.72) {
      const halfWeight = 1 - Math.abs(avgEyeOpen - 0.48) / 0.26;
      drawImg(manifest.head.eyeHalf, clamp(halfWeight + 0.35, 0, 1));
      if (avgEyeOpen < 0.4) {
        drawImg(manifest.head.eyeClosed, clamp((0.4 - avgEyeOpen) / 0.16, 0, 1));
      }
    } else if (state.expression === 'cool') {
      if (manifest.head.eyeCool && assets.images.has(manifest.head.eyeCool)) {
        drawImg(manifest.head.eyeCool, 1);
      } else {
        drawImg(manifest.head.eyeHalf, 0.32);
      }
    } else if (state.expression === 'think') {
      if (manifest.head.eyeThink && assets.images.has(manifest.head.eyeThink)) {
        drawImg(manifest.head.eyeThink, 1);
      }
    } else if (state.expression === 'smirk') {
      if (manifest.head.eyeCool && assets.images.has(manifest.head.eyeCool)) {
        drawImg(manifest.head.eyeCool, 1);
      }
    }

    // Crisp 100%-opaque mouth overlay (ZERO translucent double-lip ghosting!)
    const hasLiveSpeechAudio = typeof state.speechLevel === 'number';
    const activelyTalking =
      (!manualMode && (state.speaking || hasLiveSpeechAudio)) ||
      Boolean(manualMode && state.debug?.autoTalk);
    if (activelyTalking) {
      if (talkVowel === 'a' && assets.images.has(manifest.head.mouthTalk)) {
        drawImg(manifest.head.mouthTalk, 1);
      } else if (talkVowel === 'e' && assets.images.has(manifest.head.mouthHappy)) {
        drawImg(manifest.head.mouthHappy, 1);
      } else if (talkVowel === 'o' && assets.images.has(manifest.head.mouthSurprised)) {
        drawImg(manifest.head.mouthSurprised, 1);
      } else if (talkVowel === 'mid' && assets.images.has(manifest.head.mouthMid)) {
        drawImg(manifest.head.mouthMid, 1);
      }
      // 'closed' shows the clean gentle smile on head-base directly
    } else if (state.expression === 'surprised' && assets.images.has(manifest.head.mouthSurprised)) {
      drawImg(manifest.head.mouthSurprised, 1);
    } else if (cur.mouthOpen > 0.14) {
      // Manual debug slider steps cleanly across 4 crisp opaque shapes
      if (cur.mouthOpen >= 0.72 && assets.images.has(manifest.head.mouthTalk)) {
        drawImg(manifest.head.mouthTalk, 1);
      } else if (cur.mouthOpen >= 0.42 && assets.images.has(manifest.head.mouthHappy)) {
        drawImg(manifest.head.mouthHappy, 1);
      } else if (assets.images.has(manifest.head.mouthMid)) {
        drawImg(manifest.head.mouthMid, 1);
      }
    } else if (state.expression === 'happy' && assets.images.has(manifest.head.mouthHappy)) {
      drawImg(manifest.head.mouthHappy, 1);
    } else if (
      state.expression === 'smirk' &&
      manifest.head.mouthSmirk &&
      assets.images.has(manifest.head.mouthSmirk)
    ) {
      drawImg(manifest.head.mouthSmirk, 1);
    } else if (
      state.expression === 'think' &&
      manifest.head.mouthFlat &&
      assets.images.has(manifest.head.mouthFlat)
    ) {
      drawImg(manifest.head.mouthFlat, 1);
    }
  }

  // Optional glasses (inherits full head + feature parallax!)
  if (vis.glasses && state.glassesOn) {
    ctx.save();
    ctx.translate(cur.headX * 3.0, cur.headY * 1.9);
    drawImg(manifest.accessories.glasses);
    ctx.restore();
  }

  ctx.restore(); // end feature parallax

  // C4) Front Hair & Optional Independent Spring-Physics Side Locks (root-anchored shear!)
  if (vis.hairFront) {
    const frontShiftX = cur.headX * 2.2 + bangsSwayX * 0.14;
    const frontShiftY = cur.headY * 1.4;
    const sideShearX = clamp(bangsSwayX * 0.006, -0.035, 0.035);
    const bangsShearX = clamp(bangsSwayX * 0.0095, -0.052, 0.052);

    // Left dangling side lock (optional per hairstyle)
    if (hairSpec.sideLeft && hairSpec.sideLeftPivot) {
      ctx.save();
      const sl = hairSpec.sideLeftPivot;
      ctx.translate(sl.x + frontShiftX, sl.y + frontShiftY);
      ctx.rotate(sideLRot * 0.72);
      ctx.transform(1, 0, sideShearX, 1, 0, 0);
      ctx.translate(-sl.x, -sl.y);
      drawImg(hairSpec.sideLeft);
      ctx.restore();
    }

    // Right dangling side lock (optional per hairstyle)
    if (hairSpec.sideRight && hairSpec.sideRightPivot) {
      ctx.save();
      const sr = hairSpec.sideRightPivot;
      ctx.translate(sr.x + frontShiftX, sr.y + frontShiftY);
      ctx.rotate(sideRRot * 0.72);
      ctx.transform(1, 0, sideShearX, 1, 0, 0);
      ctx.translate(-sr.x, -sr.y);
      drawImg(hairSpec.sideRight);
      ctx.restore();
    }

    // Front wispy bangs (top crown stays fused to skull while lower bangs tips sway gracefully)
    ctx.save();
    const bgp = hairSpec.bangsPivot;
    ctx.translate(bgp.x + frontShiftX, bgp.y + frontShiftY);
    ctx.rotate(bangsSwayRot * 0.72);
    ctx.transform(1, 0, bangsShearX, 1, 0, 0);
    ctx.translate(-bgp.x, -bgp.y);
    drawImg(hairSpec.bangs);
    ctx.restore();
  }

  // C4.5) Foreground glasses-adjusting arm (rendered smoothly AFTER head, glasses & bangs!)
  const adjustGlassesUrl = manifest.foregroundArms?.adjustGlasses;
  if (
    vis.body &&
    adjustGlassesWeight > 0.005 &&
    adjustGlassesUrl &&
    assets.images.has(adjustGlassesUrl)
  ) {
    drawImg(adjustGlassesUrl, clamp(adjustGlassesWeight, 0, 1));
  }

  ctx.restore(); // end Head bone

  // C5) Foreground doze chin-rest palm (follows head shift softly via motionEnvelope so palm stays snugly coupled to cheek)
  const dozeHandUrl = manifest.foregroundArms?.dozeHand;
  if (vis.body && state.pose === 'doze' && dozeHandUrl && assets.images.has(dozeHandUrl)) {
    if (dozeHandFollowX !== 0 || dozeHandFollowY !== 0) {
      ctx.save();
      ctx.translate(headShiftX * dozeHandFollowX, headShiftY * dozeHandFollowY);
      drawImg(dozeHandUrl);
      ctx.restore();
    } else {
      drawImg(dozeHandUrl);
    }
  }

  ctx.restore(); // end Body bone

  // ---- LAYER C6: Front-desk interactive props resting on the wooden tabletop ----
  if (vis.roomDesk) {
    renderDeskPropsLayer(ctx, manifest, assets, state, time, 'front-desk');
  }

  return { hasBreakBody, hasLitDesk };
}
