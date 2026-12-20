import { isRealCanvasContext } from '../utils/canvasSprites';
import {
  DEFAULT_LAYER_VISIBILITY,
  type RigLayerVisibility,
  type RigManifest,
  type RigMotionType,
  type RigParams,
} from './companionRigTypes';
import { DeskAtmosphereRenderer } from './rig/atmosphereRenderer';
import { RigBehaviorController } from './rig/behaviorController';
import { HairPhysicsSimulator } from './rig/hairPhysics';
import {
  clearPrewarmedRigAssets,
  collectManifestUrls,
  DEFAULT_RIG_MOTION_ENVELOPE,
  DEFAULT_WARM_BEHAVIOR_PROFILE,
  ERI_COOL_BEHAVIOR_PROFILE,
  ERI_RIG_MANIFEST,
  ERI_RIG_MOTION_ENVELOPE,
  estimateRigAssetsMemory,
  getRigManifest,
  hasRigAsset,
  isDeskPropUnlocked,
  listRigPacks,
  preloadRigAssets,
  prewarmRigAssets,
  releaseRigAssets,
  resolveCompanionPackScene,
  resolveDeskPropState,
  RIG_PACKS,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
  type RigAssetMemoryEstimate,
  type TrimmedRigBitmap,
} from './rig/manifest';
import { clamp } from './rig/mathAndSpring';
import {
  createStaticBackdropCache,
  getActiveDeskProps,
  renderRigHierarchy,
  type StaticBackdropCache,
} from './rig/rigRenderer';

export {
  XIAOYU_RIG_MANIFEST,
  ERI_RIG_MANIFEST,
  DEFAULT_RIG_MOTION_ENVELOPE,
  ERI_RIG_MOTION_ENVELOPE,
  DEFAULT_WARM_BEHAVIOR_PROFILE,
  ERI_COOL_BEHAVIOR_PROFILE,
  RIG_PACKS,
  listRigPacks,
  getRigManifest,
  hasRigAsset,
  resolveCompanionPackScene,
  isDeskPropUnlocked,
  resolveDeskPropState,
  getActiveDeskProps,
  collectManifestUrls,
  preloadRigAssets,
  prewarmRigAssets,
  clearPrewarmedRigAssets,
  estimateRigAssetsMemory,
  releaseRigAssets,
  type CompanionRuntimeState,
  type LoadedRigAssets,
  type RigAssetMemoryEstimate,
  type TrimmedRigBitmap,
};

/**
 * High-framerate 2.5D Live2D-style parametric renderer & secondary spring physics simulator.
 * All layers share the exact manifest coordinate space (0px registration drift).
 */
export class CompanionRigEngine {
  private readonly manifest: RigManifest;
  private time = 0;
  private lampFade: number | null = null;

  private readonly behavior: RigBehaviorController;
  private readonly hairPhysics = new HairPhysicsSimulator();
  private readonly atmosphere: DeskAtmosphereRenderer;
  private staticBackdrop: StaticBackdropCache | null | undefined = undefined;

  constructor(manifest: RigManifest = XIAOYU_RIG_MANIFEST) {
    this.manifest = manifest;
    this.behavior = new RigBehaviorController(manifest.behaviorProfile);
    this.atmosphere = new DeskAtmosphereRenderer(this.manifest);
  }

  triggerMotion(type: RigMotionType) {
    this.behavior.triggerMotion(type);
  }

  getSnapshotParams(): RigParams {
    return this.behavior.getSnapshotParams();
  }

  /** Returns true while an autonomous blink or one-shot gesture requires smooth 60fps frames */
  needsHighFramerate(): boolean {
    return this.behavior.isBlinkingNow() || this.behavior.getActiveMotion() !== 'none';
  }

  getActiveMotion(): 'none' | RigMotionType {
    return this.behavior.getActiveMotion();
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

    // 1-2) Compute target parameters, autonomous state machines & smooth interpolation
    const {
      params,
      talkVowel,
      hopOffsetY,
      extraBreeze,
      adjustGlassesWeight,
      adjustGlassesArmWeight,
      adjustGlassesArmLift,
      adjustGlassesContact,
      glassesLiftY,
      glintProgress,
      glintAlpha,
      writingSpeakWeight,
    } = this.behavior.step(dt, this.time, state);

    // 3) Step secondary hair spring physics driven by head velocity + window breeze
    const requestedHair = this.manifest.hairstyles[state.hairstyle] ?? this.manifest.hairstyles.bun;
    const hairSpec =
      requestedHair && hasRigAsset(assets, requestedHair.back)
        ? requestedHair
        : this.manifest.hairstyles.bun;

    const hairOutput = this.hairPhysics.step(
      dt,
      this.time,
      params,
      hairSpec,
      extraBreeze,
      manualMode,
      Boolean(state.reducedMotion),
    );

    // Smoothly cross-fade real relit desk illumination when lampLit toggles
    const targetLampFade = state.lampLit ? 1 : 0;
    if (this.lampFade === null) {
      this.lampFade = targetLampFade;
    } else {
      const step = clamp(dt * 3.8, 0, 1);
      this.lampFade += (targetLampFade - this.lampFade) * step;
      if (Math.abs(targetLampFade - this.lampFade) < 0.005) {
        this.lampFade = targetLampFade;
      }
    }

    // 4) Render to logical canvas coordinates
    if (this.staticBackdrop === undefined && isRealCanvasContext(ctx)) {
      this.staticBackdrop = createStaticBackdropCache(this.manifest.width, this.manifest.height);
    }

    const { hasBreakBody, hasLitDesk, bodyBreathDelta } = renderRigHierarchy({
      ctx,
      manifest: this.manifest,
      assets,
      state,
      cur: params,
      hairSpec,
      hairPhysics: hairOutput,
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
      time: this.time,
      lampFade: this.lampFade,
      manualMode,
      vis,
      staticBackdrop: this.staticBackdrop,
    });

    // ---- LAYER D: Warm desk lamp light cone, subtle rim warmth & live tea steam ----
    this.atmosphere.renderDeskAtmosphere(
      ctx,
      this.time,
      state,
      dt,
      hasBreakBody,
      hasLitDesk,
      vis,
      bodyBreathDelta,
    );
  }
}
