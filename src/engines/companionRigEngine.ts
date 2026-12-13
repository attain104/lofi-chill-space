import {
  DEFAULT_LAYER_VISIBILITY,
  type RigLayerVisibility,
  type RigManifest,
  type RigParams,
} from './companionRigTypes';
import { DeskAtmosphereRenderer } from './rig/atmosphereRenderer';
import { RigBehaviorController } from './rig/behaviorController';
import { HairPhysicsSimulator } from './rig/hairPhysics';
import {
  collectManifestUrls,
  preloadRigAssets,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from './rig/manifest';
import { clamp } from './rig/mathAndSpring';
import { renderRigHierarchy } from './rig/rigRenderer';

export {
  XIAOYU_RIG_MANIFEST,
  collectManifestUrls,
  preloadRigAssets,
  type CompanionRuntimeState,
  type LoadedRigAssets,
};

/**
 * High-framerate 2.5D Live2D-style parametric renderer & secondary spring physics simulator.
 * All layers share the exact 1344x756 coordinate space (0px registration drift).
 */
export class CompanionRigEngine {
  private readonly manifest: RigManifest;
  private time = 0;

  private readonly behavior = new RigBehaviorController();
  private readonly hairPhysics = new HairPhysicsSimulator();
  private readonly atmosphere: DeskAtmosphereRenderer;

  constructor(manifest: RigManifest = XIAOYU_RIG_MANIFEST) {
    this.manifest = manifest;
    this.atmosphere = new DeskAtmosphereRenderer(this.manifest);
  }

  triggerMotion(type: 'nod' | 'tilt' | 'hop' | 'breeze') {
    this.behavior.triggerMotion(type);
  }

  getSnapshotParams(): RigParams {
    return this.behavior.getSnapshotParams();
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
    const { params, talkVowel, hopOffsetY, extraBreeze } = this.behavior.step(
      dt,
      this.time,
      state,
    );

    // 3) Step secondary hair spring physics driven by head velocity + window breeze
    const requestedHair = this.manifest.hairstyles[state.hairstyle] ?? this.manifest.hairstyles.bun;
    const hairSpec = assets.images.has(requestedHair.back)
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

    // 4) Render to 1344x756 logical canvas coordinates
    const hasBreakBody = renderRigHierarchy({
      ctx,
      manifest: this.manifest,
      assets,
      state,
      cur: params,
      hairSpec,
      hairPhysics: hairOutput,
      talkVowel,
      hopOffsetY,
      manualMode,
      vis,
    });

    // ---- LAYER D: Warm brass desk lamp light cone, subtle rim warmth & live tea steam ----
    this.atmosphere.renderDeskAtmosphere(ctx, this.time, state, dt, hasBreakBody);
  }
}
