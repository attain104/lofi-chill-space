import type {
  HairStyleAssets,
  RigLayerVisibility,
  RigManifest,
  RigParams,
  RigPoint,
} from '../../companionRigTypes';
import type { TalkVowel } from '../behaviorController';
import type { HairPhysicsOutput } from '../hairPhysics';
import { RIG_LAYER_BOUNDS } from '../layerBounds';
import {
  DEFAULT_RIG_MOTION_ENVELOPE,
  hasRigAsset,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from '../manifest';
import { clamp } from '../mathAndSpring';
import {
  HEAD_SPHERE_RADIUS,
  MESH_GRID_PRESETS,
  type MeshPresetId,
} from './meshGrid';
import {
  DEFORM_MODE_ARM_BEND,
  DEFORM_MODE_HAIR_WAVE,
  DEFORM_MODE_RIBCAGE_BREATH,
  DEFORM_MODE_RIGID,
  DEFORM_MODE_SPHERICAL_HEAD,
  FRAGMENT_SHADER_SRC,
  PROCEDURAL_MODE_BANGS_SHADOW,
  PROCEDURAL_MODE_CHEEK_BLUSH,
  PROCEDURAL_MODE_TEXTURE,
  VERTEX_SHADER_SRC,
  type RigDeformMode,
} from './shaders';

const DEFAULT_DESK_BACK_EDGE_Y = 642;
const NO_CLIP_Y = 10000;
const MAX_CACHED_TEXTURES = 72;
const DEFAULT_RIM_STEP_PX = 2.4;

export interface HairWaveLayerParams {
  /** Horizontal tip lag displacement in px (accepts either `tipLagX` or HairWaveChain's `tipLag`) */
  tipLagX?: number;
  tipLag?: number;
  waveAmp: number;
  wavePhase: number;
  /** Mid-strand secondary angular bend in rad (accepts either `midBendRad` or HairWaveChain's `midBend`) */
  midBendRad?: number;
  midBend?: number;
  /** Optional root rotation carried from HairWaveChainOutput */
  rootRot?: number;
}

export interface HairWaveRenderInput {
  back?: HairWaveLayerParams;
  bangs?: HairWaveLayerParams;
  sideLeft?: HairWaveLayerParams;
  sideRight?: HairWaveLayerParams;
}

export interface WebGLRigRenderInput {
  manifest: RigManifest;
  assets: LoadedRigAssets;
  state: CompanionRuntimeState;
  cur: RigParams;
  hairSpec: HairStyleAssets;
  hairPhysics: HairPhysicsOutput;
  hairWave?: HairWaveRenderInput;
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
}

export type WebGLRigBackend = 'webgl2' | 'webgl1' | 'unavailable';

export interface WebGLRigStats {
  backend: WebGLRigBackend;
  vertexCount: number;
  drawCalls: number;
  textureCount: number;
}

export interface WebGLRigRendererOptions {
  /** Optional externally provided canvas (primarily for diagnostics or unit tests). */
  canvas?: HTMLCanvasElement;
}

type Affine2D = readonly [number, number, number, number, number, number];
type Vec2 = readonly [number, number];
type Vec3 = readonly [number, number, number];
type Vec4 = readonly [number, number, number, number];
type TextureSource = ImageBitmap | HTMLImageElement;

interface GpuMeshBuffers {
  vbo: WebGLBuffer;
  ibo: WebGLBuffer;
  vertexCount: number;
  indexCount: number;
}

interface CachedTextureEntry {
  texture: WebGLTexture;
  source: TextureSource;
  lastUsedFrame: number;
}

interface ResolvedLayerTexture {
  texture: WebGLTexture;
  rect: Vec4;
  texSubRect: Vec4;
  texWidth: number;
}

interface UniformLocations {
  uCanvasSize: WebGLUniformLocation | null;
  uRect: WebGLUniformLocation | null;
  uTexSubRect: WebGLUniformLocation | null;
  uAffineRow0: WebGLUniformLocation | null;
  uAffineRow1: WebGLUniformLocation | null;
  uDeformMode: WebGLUniformLocation | null;
  uDeformA: WebGLUniformLocation | null;
  uDeformB: WebGLUniformLocation | null;
  uHairSphereA: WebGLUniformLocation | null;
  uHairSphereB: WebGLUniformLocation | null;
  uHeadLocalOffset: WebGLUniformLocation | null;
  uTex: WebGLUniformLocation | null;
  uAlpha: WebGLUniformLocation | null;
  uProceduralMode: WebGLUniformLocation | null;
  uClipMaxY: WebGLUniformLocation | null;
  uClipFeather: WebGLUniformLocation | null;
  uEyeClipEnabled: WebGLUniformLocation | null;
  uLeftEye: WebGLUniformLocation | null;
  uRightEye: WebGLUniformLocation | null;
  uEyeRadii: WebGLUniformLocation | null;
  uRimParams: WebGLUniformLocation | null;
  uRimColor: WebGLUniformLocation | null;
  uGlintParams: WebGLUniformLocation | null;
}

interface DeformSpec {
  mode: RigDeformMode;
  a: Vec4;
  b: Vec4;
  /** Optional 3D spherical skull warp applied BEFORE hair wave so crown roots fuse to the 3D skull */
  hairSphereA?: Vec4;
  hairSphereB?: Vec4;
}

interface EyeClipSpec {
  leftEye: Vec2;
  rightEye: Vec2;
  radii: Vec2;
}

interface GlintSpec {
  progress: number;
  alpha: number;
  leftLens: Vec2;
  rightLens: Vec2;
  lensRadii: Vec2;
  bridgeCenter: Vec2;
}

interface DrawLayerOptions {
  mesh: MeshPresetId;
  affine: Affine2D;
  deform: DeformSpec;
  alpha?: number;
  headLocalOffset?: Vec2;
  clipMaxY?: number;
  clipFeather?: number;
  eyeClip?: EyeClipSpec;
  rimStrength?: number;
  rimLampPos?: Vec2;
  rimColor?: Vec3;
  glint?: GlintSpec;
}

const ZERO_VEC4: Vec4 = [0, 0, 0, 0];
const ZERO_VEC2: Vec2 = [0, 0];
const RIGID_DEFORM: DeformSpec = { mode: DEFORM_MODE_RIGID, a: ZERO_VEC4, b: ZERO_VEC4 };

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

function applyAffinePoint(m: Affine2D, x: number, y: number): RigPoint {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function translateAffine(tx: number, ty: number): Affine2D {
  return [1, 0, 0, 1, tx, ty];
}

function rotateAffine(rad: number): Affine2D {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, s, -s, c, 0, 0];
}

function scaleAffine(sx: number, sy: number): Affine2D {
  return [sx, 0, 0, sy, 0, 0];
}

function pivotTransform(
  pivot: RigPoint,
  shiftX: number,
  shiftY: number,
  rotRad: number,
  shearX = 0,
): Affine2D {
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const rotShear: Affine2D = [
    cos,
    sin,
    cos * shearX - sin,
    sin * shearX + cos,
    0,
    0,
  ];
  return mulAffine(
    mulAffine(translateAffine(pivot.x + shiftX, pivot.y + shiftY), rotShear),
    translateAffine(-pivot.x, -pivot.y),
  );
}

function makeHairWaveDeform(
  params: HairWaveLayerParams,
  options?: {
    crownLockV?: number;
    strandFreq?: number;
    sphereA?: Vec4;
    sphereB?: Vec4;
  },
): DeformSpec {
  const tipLagX = params.tipLagX ?? params.tipLag ?? 0;
  const midBendRad = params.midBendRad ?? params.midBend ?? 0;
  return {
    mode: DEFORM_MODE_HAIR_WAVE,
    a: [tipLagX, params.waveAmp, params.wavePhase, midBendRad],
    b: [options?.crownLockV ?? 0, options?.strandFreq ?? 0, 0, 0],
    hairSphereA: options?.sphereA,
    hairSphereB: options?.sphereB,
  };
}

function resolveDefaultHairWave(
  hairPhysics: HairPhysicsOutput,
  cur: RigParams,
  hairSpec: HairStyleAssets,
  time: number,
  reducedMotion: boolean,
): Required<HairWaveRenderInput> {
  if (cur.hairPhysics <= 0.001) {
    const zero: HairWaveLayerParams = { tipLagX: 0, waveAmp: 0, wavePhase: 0, midBendRad: 0 };
    return { back: zero, bangs: zero, sideLeft: zero, sideRight: zero };
  }

  const motionScale = reducedMotion ? 0.42 : 1.0;
  const waveScale = cur.hairPhysics * hairSpec.swayScale * motionScale;
  const breezeAmp = (0.35 + cur.breeze * 2.4) * waveScale;

  return {
    back: {
      tipLagX: clamp(hairPhysics.backHairX * 1.45, -14, 14),
      waveAmp: clamp(breezeAmp * 1.35 + Math.abs(hairPhysics.backHairX) * 0.28, 0, 7.5),
      wavePhase: time * 2.25,
      midBendRad: clamp(hairPhysics.backHairRot * 0.42, -0.055, 0.055),
    },
    bangs: {
      tipLagX: clamp(hairPhysics.bangsSwayX * 0.85, -7, 7),
      waveAmp: clamp(breezeAmp * 0.65 + Math.abs(hairPhysics.bangsSwayX) * 0.16, 0, 3.8),
      wavePhase: time * 2.65 + 0.9,
      midBendRad: clamp(hairPhysics.bangsSwayRot * 0.35, -0.04, 0.04),
    },
    sideLeft: {
      tipLagX: clamp(-hairPhysics.sideLRot * 68 + hairPhysics.bangsSwayX * 0.45, -11, 11),
      waveAmp: clamp(breezeAmp * 1.05 + Math.abs(hairPhysics.sideLRot) * 24, 0, 5.5),
      wavePhase: time * 2.4 + 0.4,
      midBendRad: clamp(hairPhysics.sideLRot * 0.4, -0.055, 0.055),
    },
    sideRight: {
      tipLagX: clamp(-hairPhysics.sideRRot * 68 + hairPhysics.bangsSwayX * 0.45, -11, 11),
      waveAmp: clamp(breezeAmp * 1.05 + Math.abs(hairPhysics.sideRRot) * 24, 0, 5.5),
      wavePhase: time * 2.4 + 1.55,
      midBendRad: clamp(hairPhysics.sideRRot * 0.4, -0.055, 0.055),
    },
  };
}

function getSourceDimensions(source: TextureSource, fallbackW: number, fallbackH: number): Vec2 {
  if ('naturalWidth' in source) {
    const w = source.naturalWidth || source.width || fallbackW;
    const h = source.naturalHeight || source.height || fallbackH;
    return [w, h];
  }
  const w = source.width || fallbackW;
  const h = source.height || fallbackH;
  return [w, h];
}

/**
 * 100% MIT Zero-Dependency WebGL2/WebGL1 Subdivided Mesh & Live2D-Style Character Rig Renderer.
 *
 * Renders Layer C (the complete hierarchical character rig: back hair, breathing ribcage torso,
 * 3D spherical head with 0px-locked eyes/patches/glasses, waving bangs & side locks, foreground
 * doze palm, and curved adjust-glasses arm) onto an offscreen transparent `1344×756` canvas so
 * `rigRenderer.ts` can composite it cleanly between Layer A/B (desk/props) and Layer D (atmosphere)
 * with 0ms hot-switching and automatic fallback when WebGL is unavailable.
 */
export class WebGLRigRenderer {
  private width: number;
  private height: number;
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private backend: WebGLRigBackend = 'unavailable';

  private program: WebGLProgram | null = null;
  private aUvLoc = -1;
  private uniforms: UniformLocations | null = null;
  private meshes = new Map<MeshPresetId, GpuMeshBuffers>();
  private textures = new Map<string, CachedTextureEntry>();
  private dummyTexture: WebGLTexture | null = null;

  private boundMesh: MeshPresetId | null = null;
  private lastAssetsRef: LoadedRigAssets | null = null;
  private frameId = 0;
  private lastFrameDrawCalls = 0;
  private lastFrameVertices = 0;
  private contextLost = false;
  private disposed = false;

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.clearGpuHandlesWithoutDelete();
  };

  private readonly onContextRestored = () => {
    if (this.disposed) return;
    this.contextLost = false;
    if (this.gl && !this.initPipeline(this.gl)) {
      this.backend = 'unavailable';
    }
  };

  constructor(width = 1344, height = 756, options?: WebGLRigRendererOptions) {
    this.width = Math.max(1, Math.floor(width));
    this.height = Math.max(1, Math.floor(height));

    const canvas =
      options?.canvas ??
      (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    if (!canvas) {
      return;
    }

    canvas.width = this.width;
    canvas.height = this.height;
    this.canvas = canvas;

    const contextAttrs: WebGLContextAttributes = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    };

    let gl: WebGLRenderingContext | null = null;
    let detectedBackend: WebGLRigBackend = 'unavailable';

    try {
      const gl2 = canvas.getContext('webgl2', contextAttrs) as WebGLRenderingContext | null;
      if (gl2) {
        gl = gl2;
        detectedBackend = 'webgl2';
      }
    } catch {
      gl = null;
    }

    if (!gl) {
      try {
        const gl1 = canvas.getContext('webgl', contextAttrs) as WebGLRenderingContext | null;
        if (gl1) {
          gl = gl1;
          detectedBackend = 'webgl1';
        }
      } catch {
        gl = null;
      }
    }

    if (!gl) {
      return;
    }

    this.gl = gl;
    if (!this.initPipeline(gl)) {
      this.gl = null;
      this.backend = 'unavailable';
      return;
    }

    this.backend = detectedBackend;
    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('webglcontextlost', this.onContextLost, false);
      canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);
    }
  }

  isAvailable(): boolean {
    return (
      !this.disposed &&
      !this.contextLost &&
      this.backend !== 'unavailable' &&
      this.gl !== null &&
      this.program !== null &&
      this.uniforms !== null
    );
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.isAvailable() ? this.canvas : null;
  }

  getStats(): WebGLRigStats {
    return {
      backend: this.isAvailable() ? this.backend : 'unavailable',
      vertexCount: this.lastFrameVertices,
      drawCalls: this.lastFrameDrawCalls,
      textureCount: this.textures.size,
    };
  }

  pruneUnusedTextures(maxUnusedFrames = 180): void {
    const gl = this.gl;
    if (!gl || this.contextLost) return;
    for (const [url, entry] of this.textures.entries()) {
      if (this.frameId - entry.lastUsedFrame > maxUnusedFrames) {
        try {
          gl.deleteTexture(entry.texture);
        } catch {
          // ignore if context was lost mid-cleanup
        }
        this.textures.delete(url);
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
      this.canvas.removeEventListener('webglcontextlost', this.onContextLost, false);
      this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored, false);
    }

    const gl = this.gl;
    if (gl && !this.contextLost) {
      for (const entry of this.textures.values()) {
        try {
          gl.deleteTexture(entry.texture);
        } catch {
          // ignore cleanup failure
        }
      }
      if (this.dummyTexture) {
        try {
          gl.deleteTexture(this.dummyTexture);
        } catch {
          // ignore cleanup failure
        }
      }
      for (const mesh of this.meshes.values()) {
        try {
          gl.deleteBuffer(mesh.vbo);
          gl.deleteBuffer(mesh.ibo);
        } catch {
          // ignore cleanup failure
        }
      }
      if (this.program) {
        try {
          gl.deleteProgram(this.program);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    this.clearGpuHandlesWithoutDelete();
    this.gl = null;
    this.canvas = null;
    this.backend = 'unavailable';
    this.lastAssetsRef = null;
    this.lastFrameDrawCalls = 0;
    this.lastFrameVertices = 0;
  }

  renderCharacter(input: WebGLRigRenderInput): HTMLCanvasElement | null {
    if (!this.isAvailable() || !this.gl || !this.canvas || !this.program || !this.uniforms) {
      return null;
    }

    const {
      manifest,
      assets,
      state,
      cur,
      hairSpec,
      hairPhysics,
      hairWave,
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
    } = input;

    const gl = this.gl;
    const W = manifest.width;
    const H = manifest.height;
    if (W !== this.width || H !== this.height) {
      this.width = W;
      this.height = H;
      this.canvas.width = W;
      this.canvas.height = H;
    }

    // Drop stale GPU textures immediately when switching companion packs
    if (this.lastAssetsRef !== null && this.lastAssetsRef !== assets) {
      this.pruneDetachedAssets(assets);
    }
    this.lastAssetsRef = assets;

    this.frameId += 1;
    this.lastFrameDrawCalls = 0;
    this.lastFrameVertices = 0;
    this.boundMesh = null;

    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.program);
    gl.uniform2f(this.uniforms.uCanvasSize, W, H);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.uniforms.uTex, 0);

    const { pivots } = manifest;
    const deskBackEdgeY = manifest.deskBackEdgeY ?? DEFAULT_DESK_BACK_EDGE_Y;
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

    // 1) Body bone transform (exact parity with rigRenderer.ts)
    const breathDelta = cur.breath - 0.5;
    const breathScaleAmp =
      (state.pose === 'focus' ? 0.0085 : state.pose === 'doze' ? 0.0125 : 0.0115) *
      (state.reducedMotion ? 0.6 : 1);
    const bodyShiftX = cur.bodyX * maxBodyShiftX;
    const bodyShiftY = 0;
    const bodyRotRad = cur.bodyZ * maxBodyRotRad;
    const hopChestLift = hopOffsetY < 0 ? Math.min(0.009, (-hopOffsetY / 3.2) * 0.008) : 0;
    const bodyScaleY = 1 + breathDelta * breathScaleAmp + hopChestLift;
    const bodyScaleX = 1 - breathDelta * (breathScaleAmp * 0.28);
    const invBodyScaleX = 1 / bodyScaleX;
    const invBodyScaleY = 1 / bodyScaleY;

    const bodyMat: Affine2D = mulAffine(
      mulAffine(
        mulAffine(
          translateAffine(pivots.torso.x + bodyShiftX, pivots.torso.y + bodyShiftY),
          rotateAffine(bodyRotRad),
        ),
        scaleAffine(bodyScaleX, bodyScaleY),
      ),
      translateAffine(-pivots.torso.x, -pivots.torso.y),
    );

    // 2) Head bone transform (exact parity with rigRenderer.ts & character motionEnvelope)
    const headShiftX = cur.headX * maxHeadShiftX;
    const rawHeadShiftY = cur.headY * maxHeadShiftY;
    const headShiftY =
      (rawHeadShiftY < 0 ? rawHeadShiftY * headPitchUpScale : rawHeadShiftY) + hopOffsetY * 0.45;
    let headRotRad = cur.headZ * maxHeadRotRad;
    const foreshortenXScale = clamp(maxHeadShiftX / 8.5, 0.4, 1);
    const foreshortenYScale = clamp(maxHeadShiftY / 7.8, 0.4, 1);
    const headScaleX = 1 - Math.abs(cur.headX) * 0.036 * foreshortenXScale;
    const headScaleY = 1 - Math.abs(cur.headY) * 0.026 * foreshortenYScale;
    let headSkewX = -cur.headX * maxHeadSkewX;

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
      translateAffine(-pivots.neck.x, -pivots.neck.y),
    );
    const headMat: Affine2D = mulAffine(bodyMat, headLocalMat);

    // 3) Shared 3D spherical head dome deform (IDENTICAL across sclera, irises, eyeRim, patches & glasses!)
    const sphereStrength =
      clamp(maxHeadShiftX / 5.5, 0.55, 1.0) * (state.reducedMotion ? 0.55 : 1.0);
    const sphereHeadY = cur.headY < 0 ? cur.headY * headPitchUpScale : cur.headY;
    const sphereDeform: DeformSpec = {
      mode: DEFORM_MODE_SPHERICAL_HEAD,
      a: [pivots.headCenter.x, pivots.headCenter.y, cur.headX, sphereHeadY],
      b: [sphereStrength, HEAD_SPHERE_RADIUS, 0, 0],
    };

    // 4) Hair wave parameters (uses optional HairWaveChain input or synthesizes smoothly from HairPhysicsOutput)
    const fallbackWave = resolveDefaultHairWave(
      hairPhysics,
      cur,
      hairSpec,
      time,
      Boolean(state.reducedMotion),
    );
    const backWave = hairWave?.back ?? fallbackWave.back;
    const bangsWave = hairWave?.bangs ?? fallbackWave.bangs;
    const sideLeftWave = hairWave?.sideLeft ?? fallbackWave.sideLeft;
    const sideRightWave = hairWave?.sideRight ?? fallbackWave.sideRight;

    // 5) Directional desk lamp rim light config
    const lampRimBase = vis.lamp ? clamp(lampFade, 0, 1) : 0;
    const rimLampPos: Vec2 = [pivots.lampBulb.x, pivots.lampBulb.y];
    const rimColor: Vec3 =
      manifest.id === 'eri' ? [1.0, 0.86, 0.66] : [1.0, 0.84, 0.56];

    const { bangsSwayX, bangsSwayRot, sideLRot, sideRRot, backHairX, backHairRot } = hairPhysics;

    // Hair-skull spherical co-warp: keeps the scalp crown 100% fused to the 3D curved head
    // while giving bangs slight forward depth (+1.06x) and back hair rear depth (0.72x) — zero wig sliding!
    const backSphereB: Vec4 = [sphereStrength * 0.72, HEAD_SPHERE_RADIUS, 0, 0];
    const sideSphereB: Vec4 = [sphereStrength * 0.96, HEAD_SPHERE_RADIUS, 0, 0];
    const bangsSphereB: Vec4 = [sphereStrength * 1.05, HEAD_SPHERE_RADIUS, 0, 0];
    const isLongHair = hairSpec.id === 'long';

    // ---- C1) Back Hair (3D skull-fused crown + continuous waving length, zero floating cap!) ----
    if (vis.hairBack) {
      const bp = hairSpec.backPivot;
      // Keep crown root pinned tightly to skull (no rigid cap drift); depth parallax comes from spherical warp + gentle tip wave
      const backParallaxX = -cur.headX * 0.85;
      const backParallaxY = -cur.headY * 0.35;
      const backShearX = clamp(backHairX * 0.0045, -0.025, 0.025);
      const backMat = mulAffine(
        headMat,
        pivotTransform(bp, backParallaxX, backParallaxY, backHairRot * 0.22, backShearX),
      );
      this.drawAssetLayer(assets, hairSpec.back, W, H, {
        mesh: 'hairWave',
        affine: backMat,
        deform: makeHairWaveDeform(
          isLongHair
            ? backWave
            : {
                ...backWave,
                tipLagX: (backWave.tipLagX ?? backWave.tipLag ?? 0) * 0.35,
                waveAmp: backWave.waveAmp * 0.35,
                midBendRad: (backWave.midBendRad ?? backWave.midBend ?? 0) * 0.35,
              },
          {
            crownLockV: isLongHair ? 0.24 : 0.45,
            strandFreq: isLongHair ? 7.2 : 5.0,
            sphereA: sphereDeform.a,
            sphereB: backSphereB,
          },
        ),
        clipMaxY: vis.roomDesk ? deskBackEdgeY : NO_CLIP_Y,
        clipFeather: vis.roomDesk ? 8.0 : 0,
        rimStrength: lampRimBase * 0.22,
        rimLampPos,
        rimColor,
      });
    }

    // ---- C2) Body (BODY_BREATH_GRID ribcage warp, strictly 0px below deskBackEdgeY - 8) ----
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

    const chestCenterY = pivots.neck.y + (deskBackEdgeY - pivots.neck.y) * 0.34;
    const ribBreathDelta = breathDelta * (state.reducedMotion ? 0.55 : 1.0);
    const ribDeform: DeformSpec = {
      mode: DEFORM_MODE_RIBCAGE_BREATH,
      a: [pivots.torso.x, pivots.torso.y, ribBreathDelta, 0],
      b: [chestCenterY, deskBackEdgeY, 0, 0],
    };

    if (vis.body) {
      if (useFullAdjustGlassesArm && idleBaseUrl) {
        this.drawAssetLayer(assets, idleBaseUrl, W, H, {
          mesh: 'bodyBreath',
          affine: bodyMat,
          deform: ribDeform,
          rimStrength: lampRimBase * 0.22,
          rimLampPos,
          rimColor,
        });
        const restArmAlpha = clamp(1 - adjustGlassesWeight * 1.15, 0, 1);
        if (restArmAlpha > 0.005 && idleRightArmUrl && hasRigAsset(assets, idleRightArmUrl)) {
          const restLiftRot = -(1 - restArmAlpha) * 0.14;
          const restMat = mulAffine(bodyMat, pivotTransform(adjustElbow, 0, 0, restLiftRot));
          this.drawAssetLayer(assets, idleRightArmUrl, W, H, {
            mesh: 'armBend',
            affine: restMat,
            deform: {
              mode: DEFORM_MODE_ARM_BEND,
              a: [-(1 - restArmAlpha) * 0.05, 0, 0, 0],
              b: ZERO_VEC4,
            },
            alpha: restArmAlpha,
            rimStrength: lampRimBase * 0.18,
            rimLampPos,
            rimColor,
          });
        }
      } else if (useAnimatedFocusPen && focusBaseUrl && focusPenUrl) {
        this.drawAssetLayer(assets, focusBaseUrl, W, H, {
          mesh: 'bodyBreath',
          affine: bodyMat,
          deform: ribDeform,
          rimStrength: lampRimBase * 0.22,
          rimLampPos,
          rimColor,
        });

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
        const penMat = mulAffine(bodyMat, pivotTransform(penPivot, penDx, penDy, penRot));

        this.drawAssetLayer(assets, focusPenUrl, W, H, {
          mesh: 'armBend',
          affine: penMat,
          deform: {
            mode: DEFORM_MODE_ARM_BEND,
            a: [penRot * 0.45, Math.sin(time * 4.7) * 0.9 * writeWeight, 0, 0],
            b: ZERO_VEC4,
          },
          rimStrength: lampRimBase * 0.16,
          rimLampPos,
          rimColor,
        });
      } else {
        const requestedBodyUrl = manifest.bodies[state.pose];
        const bodyUrl =
          requestedBodyUrl && hasRigAsset(assets, requestedBodyUrl)
            ? requestedBodyUrl
            : manifest.bodies.idle;
        this.drawAssetLayer(assets, bodyUrl, W, H, {
          mesh: 'bodyBreath',
          affine: bodyMat,
          deform: ribDeform,
          rimStrength: lampRimBase * 0.22,
          rimLampPos,
          rimColor,
        });
      }
    }

    // ---- C3) Head Bone Subtree (Shared 3D Spherical Warp -> 0px Facial Registration!) ----
    const hasGazeSplit =
      hasRigAsset(assets, manifest.head.sclera) &&
      hasRigAsset(assets, manifest.head.irises);

    if (vis.headBase) {
      const headUrl =
        hasGazeSplit && vis.eyesPupils ? manifest.head.sclera : manifest.head.base;
      this.drawAssetLayer(assets, headUrl, W, H, {
        mesh: 'headSphere',
        affine: headMat,
        deform: sphereDeform,
        rimStrength: lampRimBase * 0.18,
        rimLampPos,
        rimColor,
      });
    }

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

    // Live gaze irises + 0px-locked eye-rim mask
    if (vis.eyesPupils && hasGazeSplit && !suppressOpenEyeStack) {
      const { rx, ry, maxGazeX, maxGazeY } = manifest.eyeSocketRadii;
      const clipOffsetY = manifest.eyeSocketRadii.clipOffsetY ?? 4;
      const gx = cur.gazeX * maxGazeX;
      const gy = cur.gazeY * maxGazeY;

      this.drawAssetLayer(assets, manifest.head.irises, W, H, {
        mesh: 'headSphere',
        affine: headMat,
        deform: sphereDeform,
        headLocalOffset: [gx, gy],
        eyeClip: {
          leftEye: [pivots.leftEye.x, pivots.leftEye.y + clipOffsetY],
          rightEye: [pivots.rightEye.x, pivots.rightEye.y + clipOffsetY],
          radii: [rx, ry],
        },
      });

      if (hasRigAsset(assets, manifest.head.eyeRim)) {
        this.drawAssetLayer(assets, manifest.head.eyeRim, W, H, {
          mesh: 'headSphere',
          affine: headMat,
          deform: sphereDeform,
        });
      }
    }

    // Procedural cheek blush strictly gated by cur.blush > 0.02 (Eri idle/speaking stays 0!)
    if (cur.blush > 0.02) {
      const bAlpha = clamp(cur.blush, 0, 1) * 0.34;
      this.drawProceduralCheekBlush(
        [pivots.cheekLeft.x - 28, pivots.cheekLeft.y - 18, 56, 36],
        headMat,
        sphereDeform,
        bAlpha,
      );
      this.drawProceduralCheekBlush(
        [pivots.cheekRight.x - 28, pivots.cheekRight.y - 18, 56, 36],
        headMat,
        sphereDeform,
        bAlpha,
      );
    }

    // Coordinate-locked expression eye & mouth patches (100% opaque, identical spherical head warp)
    if (vis.faceOverlay) {
      let eyePatchUrl: string | null = null;
      if (eyeClosedActive) {
        eyePatchUrl = manifest.head.eyeClosed;
      } else if (eyeHappyActive) {
        eyePatchUrl = manifest.head.eyeHappy;
      } else if (eyeHalfActive) {
        eyePatchUrl = manifest.head.eyeHalf;
      } else if (state.expression === 'cool') {
        if (manifest.head.eyeCool && hasRigAsset(assets, manifest.head.eyeCool)) {
          eyePatchUrl = manifest.head.eyeCool;
        } else if (hasRigAsset(assets, manifest.head.eyeHalf)) {
          eyePatchUrl = manifest.head.eyeHalf;
        }
      } else if (state.expression === 'think') {
        if (manifest.head.eyeThink && hasRigAsset(assets, manifest.head.eyeThink)) {
          eyePatchUrl = manifest.head.eyeThink;
        }
      } else if (state.expression === 'smirk') {
        if (manifest.head.eyeCool && hasRigAsset(assets, manifest.head.eyeCool)) {
          eyePatchUrl = manifest.head.eyeCool;
        }
      }

      if (eyePatchUrl) {
        this.drawAssetLayer(assets, eyePatchUrl, W, H, {
          mesh: 'headSphere',
          affine: headMat,
          deform: sphereDeform,
        });
      }

      const asleepClosedMouth = !manualMode && state.pose === 'doze';
      const hasLiveSpeechAudio = typeof state.speechLevel === 'number';
      const activelyTalking =
        (!manualMode && !asleepClosedMouth && (state.speaking || hasLiveSpeechAudio)) ||
        Boolean(manualMode && state.debug?.autoTalk);

      let mouthPatchUrl: string | null = null;
      if (activelyTalking) {
        if (talkVowel === 'a' && hasRigAsset(assets, manifest.head.mouthTalk)) {
          mouthPatchUrl = manifest.head.mouthTalk;
        } else if (talkVowel === 'e' && hasRigAsset(assets, manifest.head.mouthHappy)) {
          mouthPatchUrl = manifest.head.mouthHappy;
        } else if (talkVowel === 'o' && hasRigAsset(assets, manifest.head.mouthSurprised)) {
          mouthPatchUrl = manifest.head.mouthSurprised;
        } else if (talkVowel === 'mid' && hasRigAsset(assets, manifest.head.mouthMid)) {
          mouthPatchUrl = manifest.head.mouthMid;
        }
      } else if (asleepClosedMouth) {
        mouthPatchUrl = null;
      } else if (
        state.expression === 'surprised' &&
        hasRigAsset(assets, manifest.head.mouthSurprised)
      ) {
        mouthPatchUrl = manifest.head.mouthSurprised;
      } else if (manualMode && !state.debug?.autoTalk && cur.mouthOpen > 0.14) {
        if (cur.mouthOpen >= 0.72 && hasRigAsset(assets, manifest.head.mouthTalk)) {
          mouthPatchUrl = manifest.head.mouthTalk;
        } else if (cur.mouthOpen >= 0.42 && hasRigAsset(assets, manifest.head.mouthHappy)) {
          mouthPatchUrl = manifest.head.mouthHappy;
        } else if (hasRigAsset(assets, manifest.head.mouthMid)) {
          mouthPatchUrl = manifest.head.mouthMid;
        }
      } else if (state.expression === 'happy' && hasRigAsset(assets, manifest.head.mouthHappy)) {
        mouthPatchUrl = manifest.head.mouthHappy;
      } else if (
        state.expression === 'smirk' &&
        manifest.head.mouthSmirk &&
        hasRigAsset(assets, manifest.head.mouthSmirk)
      ) {
        mouthPatchUrl = manifest.head.mouthSmirk;
      } else if (
        state.expression === 'think' &&
        manifest.head.mouthFlat &&
        hasRigAsset(assets, manifest.head.mouthFlat)
      ) {
        mouthPatchUrl = manifest.head.mouthFlat;
      }

      if (mouthPatchUrl) {
        this.drawAssetLayer(assets, mouthPatchUrl, W, H, {
          mesh: 'headSphere',
          affine: headMat,
          deform: sphereDeform,
        });
      }
    }

    // Soft dynamic forehead bangs cast-shadow (warped identically to 3D head dome so bangs feel grounded on skin!)
    if (vis.headBase && vis.hairFront) {
      const eyeMidX = (pivots.leftEye.x + pivots.rightEye.x) * 0.5;
      const eyeMidY = (pivots.leftEye.y + pivots.rightEye.y) * 0.5;
      const eyeSpan = Math.max(46, Math.abs(pivots.rightEye.x - pivots.leftEye.x));
      const shadowW = eyeSpan * 1.95;
      const shadowH = manifest.id === 'eri' ? 30 : 34;
      const lampBiasX = Math.sign(pivots.headCenter.x - pivots.lampBulb.x) * lampRimBase * 2.2;
      const shadowShiftX = clamp(bangsSwayX * 0.28 + lampBiasX, -4.5, 4.5);
      const shadowAlpha = manifest.id === 'eri' ? 0.13 : 0.17;
      this.drawProceduralBangsShadow(
        [eyeMidX - shadowW * 0.5 + shadowShiftX, eyeMidY - shadowH - 8, shadowW, shadowH],
        headMat,
        sphereDeform,
        shadowAlpha,
      );
    }

    // Optional glasses (GLASSES_GRID + shared spherical head warp + diagonal anime lens glint)
    if (vis.glasses && state.glassesOn) {
      const effectiveGlintAlpha =
        glintAlpha > 0.005
          ? glintAlpha
          : adjustGlassesWeight > 0.02 && glintProgress === 0 && !useFullAdjustGlassesArm
            ? clamp(adjustGlassesWeight, 0, 1) * (state.reducedMotion ? 0.22 : 0.42)
            : 0;
      const lensRx = manifest.eyeSocketRadii.lensClipRx ?? 24;
      const lensRy = manifest.eyeSocketRadii.lensClipRy ?? 17;
      const lensOffY = manifest.eyeSocketRadii.lensClipOffsetY ?? 3;
      const leftLens: Vec2 = [pivots.leftEye.x, pivots.leftEye.y + lensOffY + glassesLiftY];
      const rightLens: Vec2 = [pivots.rightEye.x, pivots.rightEye.y + lensOffY + glassesLiftY];
      const bridgeCenter: Vec2 = [
        (leftLens[0] + rightLens[0]) * 0.5,
        (leftLens[1] + rightLens[1]) * 0.5,
      ];

      this.drawAssetLayer(assets, manifest.accessories.glasses, W, H, {
        mesh: 'glasses',
        affine: headMat,
        deform: sphereDeform,
        headLocalOffset: [0, glassesLiftY],
        glint:
          effectiveGlintAlpha > 0.005
            ? {
                progress: glintProgress,
                alpha: effectiveGlintAlpha,
                leftLens,
                rightLens,
                lensRadii: [lensRx, lensRy],
                bridgeCenter,
              }
            : undefined,
      });
    }

    // Front hair: 3D skull-locked crown + independent multi-strand flexible tips (ZERO wig-cap sliding!)
    // Side locks render BEFORE wispy bangs, and ALL front hair renders BEFORE C5 foreground dozeHand.
    const isDozePose = state.pose === 'doze';
    const isEriPack = manifest.id === 'eri';

    if (vis.hairFront) {
      const dozeClipYLocal = manifest.dozeSideHairClipY;
      const applyDozeClip = isDozePose && typeof dozeClipYLocal === 'number';
      const dozeClipCanvasY = applyDozeClip
        ? applyAffinePoint(bodyMat, pivots.torso.x, dozeClipYLocal).y
        : NO_CLIP_Y;

      if (hairSpec.sideLeft && hairSpec.sideLeftPivot) {
        // Root stays welded to the 3D temple; only mid/tip bends via hairWave + tiny root follow
        const slMat = mulAffine(
          headMat,
          pivotTransform(hairSpec.sideLeftPivot, 0, 0, sideLRot * 0.16, 0),
        );
        this.drawAssetLayer(assets, hairSpec.sideLeft, W, H, {
          mesh: 'hairWave',
          affine: slMat,
          deform: makeHairWaveDeform(sideLeftWave, {
            crownLockV: 0.18,
            strandFreq: 5.5,
            sphereA: sphereDeform.a,
            sphereB: sideSphereB,
          }),
          clipMaxY: dozeClipCanvasY,
          clipFeather: applyDozeClip ? 9.0 : 0,
          rimStrength: lampRimBase * 0.24,
          rimLampPos,
          rimColor,
        });
      }

      if (hairSpec.sideRight && hairSpec.sideRightPivot) {
        const srMat = mulAffine(
          headMat,
          pivotTransform(hairSpec.sideRightPivot, 0, 0, sideRRot * 0.16, 0),
        );
        this.drawAssetLayer(assets, hairSpec.sideRight, W, H, {
          mesh: 'hairWave',
          affine: srMat,
          deform: makeHairWaveDeform(sideRightWave, {
            crownLockV: 0.18,
            strandFreq: 5.5,
            sphereA: sphereDeform.a,
            sphereB: sideSphereB,
          }),
          rimStrength: lampRimBase * 0.24,
          rimLampPos,
          rimColor,
        });
      }

      // Bangs crown (top 44% on Xiaoyu, 38% on Eri) stays 100% locked onto the 3D skull dome;
      // lower fringe tips flutter per-strand across U so bangs feel soft and rooted, never like a wig!
      const bangsTipWave: HairWaveLayerParams = {
        ...bangsWave,
        tipLagX: clamp((bangsWave.tipLagX ?? bangsWave.tipLag ?? 0) + bangsSwayX * 0.45, -7, 7),
        waveAmp: clamp(bangsWave.waveAmp * 1.15, 0, 3.6),
        midBendRad: clamp((bangsWave.midBendRad ?? bangsWave.midBend ?? 0) + bangsSwayRot * 0.35, -0.055, 0.055),
      };
      this.drawAssetLayer(assets, hairSpec.bangs, W, H, {
        mesh: 'hairWave',
        affine: headMat,
        deform: makeHairWaveDeform(bangsTipWave, {
          crownLockV: isEriPack ? 0.36 : 0.44,
          strandFreq: isEriPack ? 9.5 : 8.5,
          sphereA: sphereDeform.a,
          sphereB: bangsSphereB,
        }),
        rimStrength: lampRimBase * 0.24,
        rimLampPos,
        rimColor,
      });
    }

    // ---- C5) Foreground doze chin-rest palm (0px wrist translation lock!) ----
    const dozeHandUrl = manifest.foregroundArms?.dozeHand;
    if (vis.body && isDozePose && dozeHandUrl && hasRigAsset(assets, dozeHandUrl)) {
      const dozePivot = envelope.dozeHandPivot;
      const wristTilt = clamp(headRotRad * 0.2, -0.024, 0.024);
      let handMat = bodyMat;
      if (
        dozeHandFollowX !== 0 ||
        dozeHandFollowY !== 0 ||
        (dozePivot && Math.abs(wristTilt) > 0.0005)
      ) {
        let localHand: Affine2D = translateAffine(
          headShiftX * dozeHandFollowX,
          headShiftY * dozeHandFollowY,
        );
        if (dozePivot && Math.abs(wristTilt) > 0.0005) {
          localHand = mulAffine(localHand, pivotTransform(dozePivot, 0, 0, wristTilt));
        }
        handMat = mulAffine(bodyMat, localHand);
      }

      this.drawAssetLayer(assets, dozeHandUrl, W, H, {
        mesh: 'rigid',
        affine: handMat,
        deform: RIGID_DEFORM,
        rimStrength: lampRimBase * 0.16,
        rimLampPos,
        rimColor,
      });
    }

    // ---- C5.5) Foreground raised adjust_glasses arm (ARM_BEND_GRID pinned at adjustGlassesPivot!) ----
    if (useFullAdjustGlassesArm && effectiveAdjustArmWeight > 0.005 && adjustGlassesArmUrl) {
      const bridgeAnchor = manifest.foregroundArms?.glassesBridgeAnchor ?? { x: 662, y: 242 };
      const tipAnchor = manifest.foregroundArms?.adjustGlassesTipAnchor ?? { x: 656, y: 244 };
      const bridgeInBody = applyAffinePoint(headLocalMat, bridgeAnchor.x, bridgeAnchor.y + glassesLiftY);
      const tipDx = clamp((bridgeInBody.x - tipAnchor.x) * adjustGlassesContact, -5, 5);
      const tipDy = clamp((bridgeInBody.y - tipAnchor.y) * adjustGlassesContact, -5, 5);
      const swingRad = -(1 - adjustGlassesArmLift) * 0.2;
      const armMat = mulAffine(
        bodyMat,
        pivotTransform(adjustElbow, tipDx, tipDy, swingRad),
      );

      const clampedLift = clamp(adjustGlassesArmLift, 0, 1);
      const armBendRad = -(1 - clampedLift) * 0.075;
      const armArchPx =
        Math.sin(clampedLift * Math.PI) * 5.0 * (state.reducedMotion ? 0.45 : 1.0);

      this.drawAssetLayer(assets, adjustGlassesArmUrl, W, H, {
        mesh: 'armBend',
        affine: armMat,
        deform: {
          mode: DEFORM_MODE_ARM_BEND,
          a: [armBendRad, armArchPx, 0, 0],
          b: ZERO_VEC4,
        },
        alpha: clamp(effectiveAdjustArmWeight, 0, 1),
        rimStrength: lampRimBase * 0.16,
        rimLampPos,
        rimColor,
      });
    }

    if (this.textures.size > MAX_CACHED_TEXTURES) {
      this.pruneUnusedTextures(120);
    }

    return this.canvas;
  }

  private initPipeline(gl: WebGLRenderingContext): boolean {
    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    if (!vs) return false;
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!fs) {
      gl.deleteShader(vs);
      return false;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return false;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return false;
    }

    const aUvLoc = gl.getAttribLocation(program, 'aUv');
    if (aUvLoc < 0) {
      gl.deleteProgram(program);
      return false;
    }

    const uniforms: UniformLocations = {
      uCanvasSize: gl.getUniformLocation(program, 'uCanvasSize'),
      uRect: gl.getUniformLocation(program, 'uRect'),
      uTexSubRect: gl.getUniformLocation(program, 'uTexSubRect'),
      uAffineRow0: gl.getUniformLocation(program, 'uAffineRow0'),
      uAffineRow1: gl.getUniformLocation(program, 'uAffineRow1'),
      uDeformMode: gl.getUniformLocation(program, 'uDeformMode'),
      uDeformA: gl.getUniformLocation(program, 'uDeformA'),
      uDeformB: gl.getUniformLocation(program, 'uDeformB'),
      uHairSphereA: gl.getUniformLocation(program, 'uHairSphereA'),
      uHairSphereB: gl.getUniformLocation(program, 'uHairSphereB'),
      uHeadLocalOffset: gl.getUniformLocation(program, 'uHeadLocalOffset'),
      uTex: gl.getUniformLocation(program, 'uTex'),
      uAlpha: gl.getUniformLocation(program, 'uAlpha'),
      uProceduralMode: gl.getUniformLocation(program, 'uProceduralMode'),
      uClipMaxY: gl.getUniformLocation(program, 'uClipMaxY'),
      uClipFeather: gl.getUniformLocation(program, 'uClipFeather'),
      uEyeClipEnabled: gl.getUniformLocation(program, 'uEyeClipEnabled'),
      uLeftEye: gl.getUniformLocation(program, 'uLeftEye'),
      uRightEye: gl.getUniformLocation(program, 'uRightEye'),
      uEyeRadii: gl.getUniformLocation(program, 'uEyeRadii'),
      uRimParams: gl.getUniformLocation(program, 'uRimParams'),
      uRimColor: gl.getUniformLocation(program, 'uRimColor'),
      uGlintParams: gl.getUniformLocation(program, 'uGlintParams'),
    };

    const meshes = new Map<MeshPresetId, GpuMeshBuffers>();
    const presetIds = Object.keys(MESH_GRID_PRESETS) as MeshPresetId[];
    for (const id of presetIds) {
      const data = MESH_GRID_PRESETS[id];
      const vbo = gl.createBuffer();
      const ibo = gl.createBuffer();
      if (!vbo || !ibo) {
        if (vbo) gl.deleteBuffer(vbo);
        if (ibo) gl.deleteBuffer(ibo);
        for (const created of meshes.values()) {
          gl.deleteBuffer(created.vbo);
          gl.deleteBuffer(created.ibo);
        }
        gl.deleteProgram(program);
        return false;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
      meshes.set(id, {
        vbo,
        ibo,
        vertexCount: data.vertexCount,
        indexCount: data.indexCount,
      });
    }

    // 1x1 transparent dummy texture so procedural cheek blush always has a renderable texture bound
    const dummy = gl.createTexture();
    if (dummy) {
      gl.bindTexture(gl.TEXTURE_2D, dummy);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 0]),
      );
    }

    this.program = program;
    this.aUvLoc = aUvLoc;
    this.uniforms = uniforms;
    this.meshes = meshes;
    this.dummyTexture = dummy;
    this.boundMesh = null;
    return true;
  }

  private compileShader(
    gl: WebGLRenderingContext,
    type: number,
    source: string,
  ): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private clearGpuHandlesWithoutDelete(): void {
    this.program = null;
    this.aUvLoc = -1;
    this.uniforms = null;
    this.meshes.clear();
    this.textures.clear();
    this.dummyTexture = null;
    this.boundMesh = null;
  }

  private pruneDetachedAssets(nextAssets: LoadedRigAssets): void {
    const gl = this.gl;
    if (!gl || this.contextLost) return;
    for (const [url, entry] of this.textures.entries()) {
      const nextBitmap = nextAssets.bitmaps?.get(url)?.bitmap;
      const nextImage = nextAssets.images.get(url);
      if (entry.source !== nextBitmap && entry.source !== nextImage) {
        try {
          gl.deleteTexture(entry.texture);
        } catch {
          // ignore
        }
        this.textures.delete(url);
      }
    }
  }

  private resolveLayerTexture(
    assets: LoadedRigAssets,
    url: string,
    canvasW: number,
    canvasH: number,
  ): ResolvedLayerTexture | null {
    const gl = this.gl;
    if (!gl) return null;

    const trimmed = assets.bitmaps?.get(url);
    let source: TextureSource;
    let rect: Vec4;
    let texSubRect: Vec4;
    let texWidth: number;

    if (trimmed) {
      source = trimmed.bitmap;
      rect = [trimmed.x, trimmed.y, trimmed.w, trimmed.h];
      texSubRect = [0, 0, 1, 1];
      texWidth = Math.max(1, trimmed.w);
    } else {
      const img = assets.images.get(url);
      if (!img) return null;
      source = img;
      const [srcW, srcH] = getSourceDimensions(img, canvasW, canvasH);
      const bound = RIG_LAYER_BOUNDS[url];
      if (bound && srcW === canvasW && srcH === canvasH) {
        rect = [bound.x, bound.y, bound.w, bound.h];
        texSubRect = [
          bound.x / canvasW,
          bound.y / canvasH,
          bound.w / canvasW,
          bound.h / canvasH,
        ];
        texWidth = Math.max(1, canvasW);
      } else {
        rect = [0, 0, canvasW, canvasH];
        texSubRect = [0, 0, 1, 1];
        texWidth = Math.max(1, srcW);
      }
    }

    const cached = this.textures.get(url);
    if (cached && cached.source === source) {
      cached.lastUsedFrame = this.frameId;
      return { texture: cached.texture, rect, texSubRect, texWidth };
    }

    if (cached) {
      try {
        gl.deleteTexture(cached.texture);
      } catch {
        // ignore
      }
      this.textures.delete(url);
    }

    const texture = gl.createTexture();
    if (!texture) return null;

    gl.bindTexture(gl.TEXTURE_2D, texture);
    // NPOT-safe parameters for full WebGL1 + WebGL2 compatibility
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    // Premultiply on upload so bilinear filtering produces zero dark fringes around hair/eyelashes
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    this.textures.set(url, {
      texture,
      source,
      lastUsedFrame: this.frameId,
    });

    return { texture, rect, texSubRect, texWidth };
  }

  private drawAssetLayer(
    assets: LoadedRigAssets,
    url: string,
    canvasW: number,
    canvasH: number,
    options: DrawLayerOptions,
  ): void {
    const alpha = options.alpha ?? 1;
    if (alpha <= 0.005) return;

    const resolved = this.resolveLayerTexture(assets, url, canvasW, canvasH);
    if (!resolved) return;

    this.submitDraw(
      resolved.texture,
      resolved.rect,
      resolved.texSubRect,
      resolved.texWidth,
      PROCEDURAL_MODE_TEXTURE,
      options,
    );
  }

  private drawProceduralCheekBlush(
    rect: Vec4,
    affine: Affine2D,
    deform: DeformSpec,
    alpha: number,
  ): void {
    if (alpha <= 0.002) return;
    this.submitDraw(
      this.dummyTexture,
      rect,
      [0, 0, 1, 1],
      rect[2],
      PROCEDURAL_MODE_CHEEK_BLUSH,
      {
        mesh: 'headSphere',
        affine,
        deform,
        alpha,
      },
    );
  }

  private drawProceduralBangsShadow(
    rect: Vec4,
    affine: Affine2D,
    deform: DeformSpec,
    alpha: number,
  ): void {
    if (alpha <= 0.002) return;
    this.submitDraw(
      this.dummyTexture,
      rect,
      [0, 0, 1, 1],
      rect[2],
      PROCEDURAL_MODE_BANGS_SHADOW,
      {
        mesh: 'headSphere',
        affine,
        deform,
        alpha,
      },
    );
  }

  private submitDraw(
    texture: WebGLTexture | null,
    rect: Vec4,
    texSubRect: Vec4,
    texWidth: number,
    proceduralMode: number,
    options: DrawLayerOptions,
  ): void {
    const gl = this.gl;
    const u = this.uniforms;
    if (!gl || !u) return;

    const mesh = this.meshes.get(options.mesh);
    if (!mesh) return;

    if (this.boundMesh !== options.mesh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.enableVertexAttribArray(this.aUvLoc);
      gl.vertexAttribPointer(this.aUvLoc, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ibo);
      this.boundMesh = options.mesh;
    }

    if (texture) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
    }

    const [a, b, c, d, e, f] = options.affine;
    const headOff = options.headLocalOffset ?? ZERO_VEC2;

    gl.uniform4f(u.uRect, rect[0], rect[1], rect[2], rect[3]);
    gl.uniform4f(u.uTexSubRect, texSubRect[0], texSubRect[1], texSubRect[2], texSubRect[3]);
    gl.uniform3f(u.uAffineRow0, a, c, e);
    gl.uniform3f(u.uAffineRow1, b, d, f);

    gl.uniform1i(u.uDeformMode, options.deform.mode);
    gl.uniform4f(
      u.uDeformA,
      options.deform.a[0],
      options.deform.a[1],
      options.deform.a[2],
      options.deform.a[3],
    );
    gl.uniform4f(
      u.uDeformB,
      options.deform.b[0],
      options.deform.b[1],
      options.deform.b[2],
      options.deform.b[3],
    );
    const hsA = options.deform.hairSphereA ?? ZERO_VEC4;
    const hsB = options.deform.hairSphereB ?? ZERO_VEC4;
    gl.uniform4f(u.uHairSphereA, hsA[0], hsA[1], hsA[2], hsA[3]);
    gl.uniform4f(u.uHairSphereB, hsB[0], hsB[1], hsB[2], hsB[3]);
    gl.uniform2f(u.uHeadLocalOffset, headOff[0], headOff[1]);

    gl.uniform1f(u.uAlpha, options.alpha ?? 1);
    gl.uniform1i(u.uProceduralMode, proceduralMode);
    gl.uniform1f(u.uClipMaxY, options.clipMaxY ?? NO_CLIP_Y);
    gl.uniform1f(u.uClipFeather, options.clipFeather ?? 0);

    if (options.eyeClip) {
      gl.uniform1i(u.uEyeClipEnabled, 1);
      gl.uniform2f(u.uLeftEye, options.eyeClip.leftEye[0], options.eyeClip.leftEye[1]);
      gl.uniform2f(u.uRightEye, options.eyeClip.rightEye[0], options.eyeClip.rightEye[1]);
      gl.uniform2f(u.uEyeRadii, options.eyeClip.radii[0], options.eyeClip.radii[1]);
    } else if (options.glint) {
      gl.uniform1i(u.uEyeClipEnabled, 0);
      gl.uniform2f(u.uLeftEye, options.glint.leftLens[0], options.glint.leftLens[1]);
      gl.uniform2f(u.uRightEye, options.glint.rightLens[0], options.glint.rightLens[1]);
      gl.uniform2f(u.uEyeRadii, options.glint.lensRadii[0], options.glint.lensRadii[1]);
    } else {
      gl.uniform1i(u.uEyeClipEnabled, 0);
      gl.uniform2f(u.uLeftEye, 0, 0);
      gl.uniform2f(u.uRightEye, 0, 0);
      gl.uniform2f(u.uEyeRadii, 1, 1);
    }

    const rimStrength = options.rimStrength ?? 0;
    if (rimStrength > 0.001 && options.rimLampPos && options.rimColor) {
      const texelStep = DEFAULT_RIM_STEP_PX / Math.max(1, texWidth);
      gl.uniform4f(
        u.uRimParams,
        options.rimLampPos[0],
        options.rimLampPos[1],
        rimStrength,
        texelStep,
      );
      gl.uniform3f(u.uRimColor, options.rimColor[0], options.rimColor[1], options.rimColor[2]);
    } else {
      gl.uniform4f(u.uRimParams, 0, 0, 0, 0);
      gl.uniform3f(u.uRimColor, 0, 0, 0);
    }

    if (options.glint && options.glint.alpha > 0.001) {
      gl.uniform4f(
        u.uGlintParams,
        options.glint.progress,
        options.glint.alpha,
        options.glint.bridgeCenter[0],
        options.glint.bridgeCenter[1],
      );
    } else {
      gl.uniform4f(u.uGlintParams, 0, 0, 0, 0);
    }

    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
    this.lastFrameDrawCalls += 1;
    this.lastFrameVertices += mesh.vertexCount;
  }
}
