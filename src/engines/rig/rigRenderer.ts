import type {
  HairStyleAssets,
  RigLayerVisibility,
  RigManifest,
  RigParams,
} from '../companionRigTypes';
import type { TalkVowel } from './behaviorController';
import type { HairPhysicsOutput } from './hairPhysics';
import type { CompanionRuntimeState, LoadedRigAssets } from './manifest';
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
  time: number;
  lampFade: number;
  manualMode: boolean;
  vis: RigLayerVisibility;
}

export interface RenderRigHierarchyResult {
  hasBreakBody: boolean;
  hasLitDesk: boolean;
}

/**
 * Renders the layered 2.5D rig hierarchy with 0px facial feature locking,
 * desk-anchored torso breathing, optional relit desk cross-fade, animated writing hand,
 * and foreground doze chin-rest palm.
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

  // ---- LAYER B: Real ON/OFF brass lamp & clean steam-free desk mug ----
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

  // ---- LAYER C: Hierarchical 2.5D Xiaoyu Rig (anchored cleanly at desk contact!) ----
  const { pivots } = manifest;
  const breathDelta = cur.breath - 0.5; // -0.5 .. +0.5
  // Keep elbows, forearms & desk contact edge pinned at 0px vertical lift;
  // breathing expands the chest gently and visibly upward from the desk anchor only.
  const breathScaleAmp =
    (state.pose === 'focus' ? 0.0085 : state.pose === 'doze' ? 0.0125 : 0.0115) *
    (state.reducedMotion ? 0.6 : 1);
  const bodyShiftX = cur.bodyX * 7.5;
  const bodyShiftY = hopOffsetY * 0.65;
  const bodyRotRad = cur.bodyZ * 0.036; // ~±2.1° soft desk-grounded lean
  const bodyScaleY = 1 + breathDelta * breathScaleAmp;
  const bodyScaleX = 1 - breathDelta * (breathScaleAmp * 0.28);
  const invBodyScaleX = 1 / bodyScaleX;
  const invBodyScaleY = 1 / bodyScaleY;

  // Head local transform relative to neck pivot (rides shoulders cleanly without extra breath bob)
  const headShiftX = cur.headX * 8.5;
  const headShiftY = cur.headY * 7.8 + hopOffsetY * 0.35;
  const headRotRad = cur.headZ * 0.165; // ±9.5° expressive smooth tilt
  // Subtle 2.5D foreshortening when turning head left/right or pitching up/down
  const headScaleX = 1 - Math.abs(cur.headX) * 0.036;
  const headScaleY = 1 - Math.abs(cur.headY) * 0.026;
  const headSkewX = -cur.headX * 0.032;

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
    ctx.translate(-pivots.neck.x, -pivots.neck.y);

    const bp = hairSpec.backPivot;
    const backParallaxX = -cur.headX * 9.5 + backHairX;
    const backParallaxY = -cur.headY * 6.5;
    ctx.translate(bp.x + backParallaxX, bp.y + backParallaxY);
    ctx.rotate(backHairRot);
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
    if (state.expression === 'happy' && avgEyeOpen > 0.35 && assets.images.has(manifest.head.eyeHappy)) {
      drawImg(manifest.head.eyeHappy, 1);
    } else if (avgEyeOpen < 0.24) {
      drawImg(manifest.head.eyeClosed, 1);
    } else if (avgEyeOpen < 0.72) {
      const halfWeight = 1 - Math.abs(avgEyeOpen - 0.48) / 0.26;
      drawImg(manifest.head.eyeHalf, clamp(halfWeight + 0.35, 0, 1));
      if (avgEyeOpen < 0.4) {
        drawImg(manifest.head.eyeClosed, clamp((0.4 - avgEyeOpen) / 0.16, 0, 1));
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
    }
  }

  // Optional gold round glasses (inherits full head + feature parallax!)
  if (vis.glasses && state.glassesOn) {
    ctx.save();
    ctx.translate(cur.headX * 3.0, cur.headY * 1.9);
    drawImg(manifest.accessories.glasses);
    ctx.restore();
  }

  ctx.restore(); // end feature parallax

  // C4) Front Hair & Independent Spring-Physics Side Locks (largest forward 2.5D parallax!)
  if (vis.hairFront) {
    // Left dangling side lock
    ctx.save();
    const sl = hairSpec.sideLeftPivot;
    ctx.translate(sl.x + cur.headX * 7.5 + bangsSwayX * 0.45, sl.y + cur.headY * 5.8);
    ctx.rotate(sideLRot);
    ctx.translate(-sl.x, -sl.y);
    drawImg(hairSpec.sideLeft);
    ctx.restore();

    // Right dangling side lock
    ctx.save();
    const sr = hairSpec.sideRightPivot;
    ctx.translate(sr.x + cur.headX * 7.5 + bangsSwayX * 0.45, sr.y + cur.headY * 5.8);
    ctx.rotate(sideRRot);
    ctx.translate(-sr.x, -sr.y);
    drawImg(hairSpec.sideRight);
    ctx.restore();

    // Front wispy bangs
    ctx.save();
    const bgp = hairSpec.bangsPivot;
    ctx.translate(bgp.x + cur.headX * 7.8 + bangsSwayX, bgp.y + cur.headY * 6.2);
    ctx.rotate(bangsSwayRot);
    ctx.translate(-bgp.x, -bgp.y);
    drawImg(hairSpec.bangs);
    ctx.restore();
  }

  ctx.restore(); // end Head bone

  // C5) Foreground doze chin-rest palm (stays 0px-locked to body-doze wrist while cleanly overlapping jawline)
  const dozeHandUrl = manifest.foregroundArms?.dozeHand;
  if (vis.body && state.pose === 'doze' && dozeHandUrl && assets.images.has(dozeHandUrl)) {
    drawImg(dozeHandUrl);
  }

  ctx.restore(); // end Body bone

  return { hasBreakBody, hasLitDesk };
}
