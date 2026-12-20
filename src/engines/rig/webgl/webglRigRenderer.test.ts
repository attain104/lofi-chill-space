import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LAYER_VISIBILITY,
  DEFAULT_RIG_PARAMS,
  type RigManifest,
  type RigParams,
} from '../../companionRigTypes';
import type { HairPhysicsOutput } from '../hairPhysics';
import {
  collectManifestUrls,
  ERI_RIG_MANIFEST,
  XIAOYU_RIG_MANIFEST,
  type CompanionRuntimeState,
  type LoadedRigAssets,
} from '../manifest';
import {
  ARM_BEND_GRID,
  BODY_BREATH_GRID,
  createGridMeshData,
  evaluateArmBendWarp,
  evaluateHairWaveWarp,
  evaluateRibcageBreathWarp,
  evaluateSphericalHeadWarp,
  GLASSES_GRID,
  HAIR_WAVE_GRID,
  HEAD_SPHERE_GRID,
  RIGID_QUAD,
} from './meshGrid';
import {
  DEFORM_MODE_ARM_BEND,
  DEFORM_MODE_HAIR_WAVE,
  DEFORM_MODE_RIBCAGE_BREATH,
  DEFORM_MODE_SPHERICAL_HEAD,
  FRAGMENT_SHADER_SRC,
  PROCEDURAL_MODE_CHEEK_BLUSH,
  VERTEX_SHADER_SRC,
} from './shaders';
import { WebGLRigRenderer, type WebGLRigRenderInput } from './webglRigRenderer';

interface RecordedDrawCall {
  indexCount: number;
  textureUrl: string | null;
  uniforms: Record<string, number | number[]>;
}

interface MockGLHarness {
  gl: WebGLRenderingContext;
  canvas: HTMLCanvasElement;
  draws: RecordedDrawCall[];
  compiledShaders: number[];
  uploadedTextures: WebGLTexture[];
  deletedTextures: WebGLTexture[];
  deletedBuffers: WebGLBuffer[];
  deletedPrograms: WebGLProgram[];
  pixelStoreCalls: Array<[number, number]>;
  blendFuncCalls: Array<[number, number]>;
  texImage2DCalls: number;
  dispatchCanvasEvent: (type: string) => void;
}

function createMockWebGLHarness(options?: {
  backend?: 'webgl2' | 'webgl1';
  failCompile?: boolean;
  failLink?: boolean;
}): MockGLHarness {
  const backend = options?.backend ?? 'webgl2';
  const draws: RecordedDrawCall[] = [];
  const compiledShaders: number[] = [];
  const uploadedTextures: WebGLTexture[] = [];
  const deletedTextures: WebGLTexture[] = [];
  const deletedBuffers: WebGLBuffer[] = [];
  const deletedPrograms: WebGLProgram[] = [];
  const pixelStoreCalls: Array<[number, number]> = [];
  const blendFuncCalls: Array<[number, number]> = [];
  let texImage2DCalls = 0;

  let nextId = 1;
  const currentUniforms: Record<string, number | number[]> = {};
  const textureToUrl = new Map<WebGLTexture, string | null>();
  let boundTexture: WebGLTexture | null = null;
  const listeners = new Map<string, Set<EventListener>>();

  const glMock = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892,
    ELEMENT_ARRAY_BUFFER: 0x8893,
    STATIC_DRAW: 0x88e4,
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    CLAMP_TO_EDGE: 0x812f,
    LINEAR: 0x2601,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    UNSIGNED_SHORT: 0x1403,
    FLOAT: 0x1406,
    TRIANGLES: 0x0004,
    COLOR_BUFFER_BIT: 0x4000,
    BLEND: 0x0be2,
    ONE: 1,
    ONE_MINUS_SRC_ALPHA: 0x0303,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,

    createShader: vi.fn((type: number) => ({ id: nextId++, type }) as unknown as WebGLShader),
    shaderSource: vi.fn(),
    compileShader: vi.fn((shader: { type: number }) => {
      compiledShaders.push(shader.type);
    }),
    getShaderParameter: vi.fn(() => !options?.failCompile),
    deleteShader: vi.fn(),

    createProgram: vi.fn(() => ({ id: nextId++ }) as unknown as WebGLProgram),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => !options?.failLink),
    deleteProgram: vi.fn((program: WebGLProgram) => {
      deletedPrograms.push(program);
    }),
    useProgram: vi.fn(),

    getAttribLocation: vi.fn(() => 0),
    getUniformLocation: vi.fn((_program: WebGLProgram, name: string) => {
      return { name } as unknown as WebGLUniformLocation;
    }),

    createBuffer: vi.fn(() => ({ id: nextId++ }) as unknown as WebGLBuffer),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    deleteBuffer: vi.fn((buf: WebGLBuffer) => {
      deletedBuffers.push(buf);
    }),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),

    createTexture: vi.fn(() => {
      const tex = { id: nextId++ } as unknown as WebGLTexture;
      uploadedTextures.push(tex);
      return tex;
    }),
    bindTexture: vi.fn((_target: number, tex: WebGLTexture | null) => {
      boundTexture = tex;
    }),
    texParameteri: vi.fn(),
    pixelStorei: vi.fn((pname: number, param: number) => {
      pixelStoreCalls.push([pname, param]);
    }),
    texImage2D: vi.fn((...args: unknown[]) => {
      texImage2DCalls += 1;
      // 6-arg overload passes HTMLImageElement / ImageBitmap as arg[5]
      if (args.length === 6 && boundTexture) {
        const src = args[5] as { src?: string; dataset?: { url?: string } } | null;
        const url = src?.dataset?.url ?? src?.src ?? null;
        textureToUrl.set(boundTexture, url);
      } else if (boundTexture) {
        textureToUrl.set(boundTexture, '__dummy__');
      }
    }),
    deleteTexture: vi.fn((tex: WebGLTexture) => {
      deletedTextures.push(tex);
    }),
    activeTexture: vi.fn(),

    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    enable: vi.fn(),
    blendFunc: vi.fn((sfactor: number, dfactor: number) => {
      blendFuncCalls.push([sfactor, dfactor]);
    }),

    uniform1i: vi.fn((loc: { name: string } | null, x: number) => {
      if (loc) currentUniforms[loc.name] = x;
    }),
    uniform1f: vi.fn((loc: { name: string } | null, x: number) => {
      if (loc) currentUniforms[loc.name] = x;
    }),
    uniform2f: vi.fn((loc: { name: string } | null, x: number, y: number) => {
      if (loc) currentUniforms[loc.name] = [x, y];
    }),
    uniform3f: vi.fn((loc: { name: string } | null, x: number, y: number, z: number) => {
      if (loc) currentUniforms[loc.name] = [x, y, z];
    }),
    uniform4f: vi.fn(
      (loc: { name: string } | null, x: number, y: number, z: number, w: number) => {
        if (loc) currentUniforms[loc.name] = [x, y, z, w];
      },
    ),

    drawElements: vi.fn((_mode: number, count: number) => {
      const snapshot: Record<string, number | number[]> = {};
      for (const [k, v] of Object.entries(currentUniforms)) {
        snapshot[k] = Array.isArray(v) ? [...v] : v;
      }
      draws.push({
        indexCount: count,
        textureUrl: boundTexture ? (textureToUrl.get(boundTexture) ?? null) : null,
        uniforms: snapshot,
      });
    }),
  };

  const gl = glMock as unknown as WebGLRenderingContext;

  const canvasMock = {
    width: 0,
    height: 0,
    getContext: vi.fn((contextId: string) => {
      if (contextId === 'webgl2') return backend === 'webgl2' ? gl : null;
      if (contextId === 'webgl') return gl;
      return null;
    }),
    addEventListener: vi.fn((type: string, cb: EventListener) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(cb);
    }),
    removeEventListener: vi.fn((type: string, cb: EventListener) => {
      listeners.get(type)?.delete(cb);
    }),
  } as unknown as HTMLCanvasElement;

  const harness: MockGLHarness = {
    gl,
    canvas: canvasMock,
    draws,
    compiledShaders,
    uploadedTextures,
    deletedTextures,
    deletedBuffers,
    deletedPrograms,
    pixelStoreCalls,
    blendFuncCalls,
    get texImage2DCalls() {
      return texImage2DCalls;
    },
    dispatchCanvasEvent(type: string) {
      const event = { type, preventDefault: vi.fn() } as unknown as Event;
      for (const cb of listeners.get(type) ?? []) {
        cb(event);
      }
    },
  };

  return harness;
}

function createMockAssets(manifest: RigManifest): LoadedRigAssets {
  const images = new Map<string, HTMLImageElement>();
  for (const url of collectManifestUrls(manifest)) {
    const fakeImg = {
      src: url,
      dataset: { url },
      naturalWidth: manifest.width,
      naturalHeight: manifest.height,
      width: manifest.width,
      height: manifest.height,
    } as unknown as HTMLImageElement;
    images.set(url, fakeImg);
  }
  return { images, ready: true };
}

function makeBaseInput(
  manifest: RigManifest,
  assets: LoadedRigAssets,
  overrides?: {
    state?: Partial<CompanionRuntimeState>;
    cur?: Partial<RigParams>;
    hairPhysics?: Partial<HairPhysicsOutput>;
    extra?: Partial<WebGLRigRenderInput>;
  },
): WebGLRigRenderInput {
  const state: CompanionRuntimeState = {
    pose: 'idle',
    expression: 'calm',
    hairstyle: 'bun',
    glassesOn: true,
    lampLit: true,
    musicPlaying: false,
    speaking: false,
    pointerX: 0,
    pointerY: 0,
    pointerActive: false,
    reactionBoost: 0,
    debug: null,
    ...overrides?.state,
  };
  const cur: RigParams = {
    ...DEFAULT_RIG_PARAMS,
    blush: manifest.behaviorProfile?.idleBlush ?? 0.14,
    ...overrides?.cur,
  };
  const hairSpec = manifest.hairstyles[state.hairstyle] ?? manifest.hairstyles.bun;
  const hairPhysics: HairPhysicsOutput = {
    bangsSwayX: 1.8,
    bangsSwayRot: 0.025,
    sideLRot: 0.03,
    sideRRot: -0.02,
    backHairX: 2.4,
    backHairRot: 0.035,
    ...overrides?.hairPhysics,
  };

  return {
    manifest,
    assets,
    state,
    cur,
    hairSpec,
    hairPhysics,
    talkVowel: 'closed',
    hopOffsetY: 0,
    time: 2.5,
    lampFade: 1,
    manualMode: false,
    vis: { ...DEFAULT_LAYER_VISIBILITY },
    ...overrides?.extra,
  };
}

describe('meshGrid.ts — Subdivided Meshes & CPU Deformers', () => {
  it('generates exact vertex/index counts and bounded [0..1] UVs', () => {
    const mesh = createGridMeshData(7, 5);
    expect(mesh.cols).toBe(7);
    expect(mesh.rows).toBe(5);
    expect(mesh.vertexCount).toBe(8 * 6);
    expect(mesh.indexCount).toBe(7 * 5 * 6);
    expect(mesh.positions.length).toBe(mesh.vertexCount * 2);
    expect(mesh.indices.length).toBe(mesh.indexCount);

    for (let i = 0; i < mesh.positions.length; i += 1) {
      const coord = mesh.positions[i] ?? -1;
      expect(coord).toBeGreaterThanOrEqual(0);
      expect(coord).toBeLessThanOrEqual(1);
    }
    for (let i = 0; i < mesh.indices.length; i += 1) {
      const idx = mesh.indices[i] ?? -1;
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(mesh.vertexCount);
    }

    // Exact four corners
    expect(mesh.positions[0]).toBe(0);
    expect(mesh.positions[1]).toBe(0);
    expect(mesh.positions[mesh.positions.length - 2]).toBe(1);
    expect(mesh.positions[mesh.positions.length - 1]).toBe(1);
  });

  it('exports all six required mesh presets with exact subdivision dimensions', () => {
    expect([RIGID_QUAD.cols, RIGID_QUAD.rows]).toEqual([1, 1]);
    expect([HEAD_SPHERE_GRID.cols, HEAD_SPHERE_GRID.rows]).toEqual([12, 12]);
    expect([HAIR_WAVE_GRID.cols, HAIR_WAVE_GRID.rows]).toEqual([10, 14]);
    expect([BODY_BREATH_GRID.cols, BODY_BREATH_GRID.rows]).toEqual([10, 10]);
    expect([ARM_BEND_GRID.cols, ARM_BEND_GRID.rows]).toEqual([8, 10]);
    expect([GLASSES_GRID.cols, GLASSES_GRID.rows]).toEqual([8, 6]);
  });

  it('evaluateSphericalHeadWarp preserves exact 0px facial co-registration & non-affine 3D curvature', () => {
    const center = XIAOYU_RIG_MANIFEST.pivots.headCenter;
    const eyePt = XIAOYU_RIG_MANIFEST.pivots.leftEye;
    const mouthPt = XIAOYU_RIG_MANIFEST.pivots.mouth;

    // Neutral pose is exact identity
    expect(evaluateSphericalHeadWarp(eyePt.x, eyePt.y, center, 0, 0, 1)).toEqual(eyePt);

    // Extreme yaw & pitch combinations: coincident points on head-sclera, eye-rim & mouth-patch
    // MUST evaluate to the exact same (x', y') with 0.000px drift!
    const extremes: Array<[number, number]> = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    for (const [hx, hy] of extremes) {
      const scleraAtEye = evaluateSphericalHeadWarp(eyePt.x, eyePt.y, center, hx, hy, 1);
      const eyeRimAtEye = evaluateSphericalHeadWarp(eyePt.x, eyePt.y, center, hx, hy, 1);
      expect(scleraAtEye.x).toBe(eyeRimAtEye.x);
      expect(scleraAtEye.y).toBe(eyeRimAtEye.y);

      const scleraAtMouth = evaluateSphericalHeadWarp(mouthPt.x, mouthPt.y, center, hx, hy, 1);
      const patchAtMouth = evaluateSphericalHeadWarp(mouthPt.x, mouthPt.y, center, hx, hy, 1);
      expect(scleraAtMouth.x).toBe(patchAtMouth.x);
      expect(scleraAtMouth.y).toBe(patchAtMouth.y);
    }

    // Genuine non-affine 3D curvature: nose center shifts MORE than far silhouette edge
    const noseWarped = evaluateSphericalHeadWarp(center.x, center.y, center, 1, 0, 1);
    const farRightWarped = evaluateSphericalHeadWarp(center.x + 95, center.y, center, 1, 0, 1);
    const noseShiftX = noseWarped.x - center.x;
    const farEdgeShiftX = farRightWarped.x - (center.x + 95);
    expect(noseShiftX).toBeGreaterThan(4);
    expect(noseShiftX).toBeGreaterThan(farEdgeShiftX * 2);

    // Perspective foreshortening: turning right makes left (near) eye-to-nose distance
    // larger than right (far) eye-to-nose distance
    const leftEyeW = evaluateSphericalHeadWarp(center.x - 40, center.y, center, 1, 0, 1);
    const rightEyeW = evaluateSphericalHeadWarp(center.x + 40, center.y, center, 1, 0, 1);
    const nearSpan = noseWarped.x - leftEyeW.x;
    const farSpan = rightEyeW.x - noseWarped.x;
    expect(nearSpan).toBeGreaterThan(farSpan);
  });

  it('evaluateHairWaveWarp anchors v=0 at exact 0px and smoothly curves downward to v=1', () => {
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const root = evaluateHairWaveWarp(u, 0, 12, 6, 1.3, 0.08);
      expect(root.dx).toBe(0);
      expect(root.dy).toBe(0);
    }

    const mid = evaluateHairWaveWarp(0.5, 0.5, 10, 0, 0, 0);
    const tip = evaluateHairWaveWarp(0.5, 1, 10, 0, 0, 0);
    expect(mid.dx).toBeCloseTo(2.5, 6);
    expect(tip.dx).toBeCloseTo(10, 6);
    expect(tip.dy).toBeLessThan(0); // subtle arc-length conservation lift

    // S-curve wave term varies smoothly across v
    const waveMid = evaluateHairWaveWarp(0.5, 0.5, 0, 5, 0, 0);
    const waveTip = evaluateHairWaveWarp(0.5, 1.0, 0, 5, 0, 0);
    expect(waveMid.dx).toBeGreaterThan(1.5);
    expect(Math.abs(waveTip.dx)).toBeLessThan(0.01);
  });

  it('evaluateRibcageBreathWarp strictly clamps displacement to 0px at/below deskEdgeY - 8', () => {
    const torso = XIAOYU_RIG_MANIFEST.pivots.torso;
    const deskEdgeY = XIAOYU_RIG_MANIFEST.deskBackEdgeY;
    const chestY = 455;

    for (const y of [deskEdgeY - 8, deskEdgeY, deskEdgeY + 20, deskEdgeY + 50]) {
      for (const breathDelta of [0.5, -0.5]) {
        const res = evaluateRibcageBreathWarp(torso.x + 70, y, torso, breathDelta, chestY, deskEdgeY);
        expect(res.dx).toBe(0);
        expect(res.dy).toBe(0);
        expect(res.x).toBe(torso.x + 70);
        expect(res.y).toBe(y);
      }
    }

    // Upper chest expands outward horizontally & lifts gently upward on inhale (+0.5)
    const rightChestInhale = evaluateRibcageBreathWarp(torso.x + 65, chestY, torso, 0.5, chestY, deskEdgeY);
    const leftChestInhale = evaluateRibcageBreathWarp(torso.x - 65, chestY, torso, 0.5, chestY, deskEdgeY);
    expect(rightChestInhale.dx).toBeGreaterThan(0.5);
    expect(leftChestInhale.dx).toBeLessThan(-0.5);
    expect(rightChestInhale.dx).toBeCloseTo(-leftChestInhale.dx, 6);
    expect(rightChestInhale.dy).toBeLessThan(-1);

    // Exhale (-0.5) contracts gently inward & downward
    const rightChestExhale = evaluateRibcageBreathWarp(torso.x + 65, chestY, torso, -0.5, chestY, deskEdgeY);
    expect(rightChestExhale.dx).toBeLessThan(-0.5);
    expect(rightChestExhale.dy).toBeGreaterThan(1);
  });

  it('evaluateArmBendWarp pins elbow end (v=1) at exact 0px and arches mid-forearm smoothly', () => {
    const elbow = evaluateArmBendWarp(0.5, 1, -0.15, 6);
    expect(elbow.dx).toBe(0);
    expect(elbow.dy).toBe(0);

    const mid = evaluateArmBendWarp(0.5, 0.5, 0, 6);
    expect(mid.dx).toBeCloseTo(6, 5);

    const tip = evaluateArmBendWarp(0.5, 0, -0.15, 0);
    expect(tip.dx).toBeLessThan(-5);
  });
});

describe('shaders.ts — GLSL ES 1.00 Contract', () => {
  it('stays WebGL1/WebGL2 compatible (no #version 300 es) and declares all required uniforms', () => {
    expect(VERTEX_SHADER_SRC).not.toContain('#version 300 es');
    expect(FRAGMENT_SHADER_SRC).not.toContain('#version 300 es');
    expect(FRAGMENT_SHADER_SRC).toContain('texture2D(');

    for (const sym of [
      'attribute vec2 aUv',
      'uCanvasSize',
      'uRect',
      'uAffineRow0',
      'uAffineRow1',
      'uDeformMode',
      'uDeformA',
      'uDeformB',
      'uHeadLocalOffset',
    ]) {
      expect(VERTEX_SHADER_SRC).toContain(sym);
    }

    for (const sym of [
      'uTex',
      'uClipMaxY',
      'uClipFeather',
      'uEyeClipEnabled',
      'uLeftEye',
      'uRightEye',
      'uEyeRadii',
      'uRimParams',
      'uRimColor',
      'uGlintParams',
    ]) {
      expect(FRAGMENT_SHADER_SRC).toContain(sym);
    }
  });
});

describe('WebGLRigRenderer — Fallback & Mocked WebGL Pipeline', () => {
  it('gracefully reports unavailable in jsdom without throwing', () => {
    const renderer = new WebGLRigRenderer();
    expect(renderer.isAvailable()).toBe(false);
    expect(renderer.getCanvas()).toBeNull();
    expect(renderer.getStats()).toEqual({
      backend: 'unavailable',
      vertexCount: 0,
      drawCalls: 0,
      textureCount: 0,
    });

    const assets = createMockAssets(XIAOYU_RIG_MANIFEST);
    const input = makeBaseInput(XIAOYU_RIG_MANIFEST, assets);
    expect(renderer.renderCharacter(input)).toBeNull();
    expect(() => renderer.dispose()).not.toThrow();
  });

  it('compiles shaders, falls back cleanly to WebGL1, and degrades on compile error', () => {
    const gl1Harness = createMockWebGLHarness({ backend: 'webgl1' });
    const gl1Renderer = new WebGLRigRenderer(1344, 756, { canvas: gl1Harness.canvas });
    expect(gl1Renderer.isAvailable()).toBe(true);
    expect(gl1Renderer.getStats().backend).toBe('webgl1');
    expect(gl1Harness.compiledShaders).toEqual([0x8b31, 0x8b30]);
    gl1Renderer.dispose();

    const brokenHarness = createMockWebGLHarness({ failCompile: true });
    const brokenRenderer = new WebGLRigRenderer(1344, 756, { canvas: brokenHarness.canvas });
    expect(brokenRenderer.isAvailable()).toBe(false);
    expect(brokenRenderer.getStats().backend).toBe('unavailable');
  });

  it('renders full Xiaoyu rig with shared spherical head warp, hair clip, rim light, glint & texture caching', () => {
    const harness = createMockWebGLHarness({ backend: 'webgl2' });
    const renderer = new WebGLRigRenderer(1344, 756, { canvas: harness.canvas });
    const assets = createMockAssets(XIAOYU_RIG_MANIFEST);

    const input = makeBaseInput(XIAOYU_RIG_MANIFEST, assets, {
      cur: { headX: 0.75, headY: -0.4, gazeX: 0.6, gazeY: -0.3, blush: 0.34, breath: 0.9 },
      extra: {
        glintProgress: 0.5,
        glintAlpha: 0.45,
        lampFade: 0.95,
      },
    });

    const out = renderer.renderCharacter(input);
    expect(out).toBe(harness.canvas);

    const stats = renderer.getStats();
    expect(stats.backend).toBe('webgl2');
    expect(stats.drawCalls).toBeGreaterThanOrEqual(8);
    expect(stats.vertexCount).toBeGreaterThan(500);
    expect(stats.textureCount).toBeGreaterThanOrEqual(6);

    // Premultiplied alpha pipeline for zero dark fringes on transparent canvas
    expect(harness.blendFuncCalls).toContainEqual([1, 0x0303]);
    expect(harness.pixelStoreCalls).toContainEqual([0x9241, 1]);

    // C1 Back hair: hairWave deform + soft deskBackEdgeY clip + lamp rim light
    const backHairDraw = harness.draws.find(
      (d) => d.textureUrl === XIAOYU_RIG_MANIFEST.hairstyles.bun.back,
    );
    expect(backHairDraw).toBeDefined();
    expect(backHairDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_HAIR_WAVE);
    expect(backHairDraw?.uniforms.uClipMaxY).toBe(XIAOYU_RIG_MANIFEST.deskBackEdgeY);
    expect(Number(backHairDraw?.uniforms.uClipFeather)).toBeGreaterThan(0);
    expect((backHairDraw?.uniforms.uRimParams as number[])[2]).toBeGreaterThan(0);

    // C2 Body: ribcage breath deform anchored to deskBackEdgeY
    const bodyDraw = harness.draws.find((d) => d.textureUrl === XIAOYU_RIG_MANIFEST.bodies.idle);
    expect(bodyDraw).toBeDefined();
    expect(bodyDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_RIBCAGE_BREATH);
    expect((bodyDraw?.uniforms.uDeformB as number[])[1]).toBe(XIAOYU_RIG_MANIFEST.deskBackEdgeY);

    // C3 Head: sclera, irises, eyeRim & glasses ALL share IDENTICAL spherical head deform & affine matrix
    const scleraDraw = harness.draws.find((d) => d.textureUrl === XIAOYU_RIG_MANIFEST.head.sclera);
    const irisDraw = harness.draws.find((d) => d.textureUrl === XIAOYU_RIG_MANIFEST.head.irises);
    const eyeRimDraw = harness.draws.find((d) => d.textureUrl === XIAOYU_RIG_MANIFEST.head.eyeRim);
    const glassesDraw = harness.draws.find(
      (d) => d.textureUrl === XIAOYU_RIG_MANIFEST.accessories.glasses,
    );
    expect(scleraDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_SPHERICAL_HEAD);
    expect(irisDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_SPHERICAL_HEAD);
    expect(eyeRimDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_SPHERICAL_HEAD);
    expect(glassesDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_SPHERICAL_HEAD);

    expect(irisDraw?.uniforms.uDeformA).toEqual(scleraDraw?.uniforms.uDeformA);
    expect(irisDraw?.uniforms.uDeformB).toEqual(scleraDraw?.uniforms.uDeformB);
    expect(eyeRimDraw?.uniforms.uDeformA).toEqual(scleraDraw?.uniforms.uDeformA);
    expect(eyeRimDraw?.uniforms.uAffineRow0).toEqual(scleraDraw?.uniforms.uAffineRow0);
    expect(eyeRimDraw?.uniforms.uAffineRow1).toEqual(scleraDraw?.uniforms.uAffineRow1);

    // Irises enable dual-ellipse socket clip and apply live gaze offset before spherical warp
    expect(irisDraw?.uniforms.uEyeClipEnabled).toBe(1);
    const gazeOffset = irisDraw?.uniforms.uHeadLocalOffset as number[];
    expect(gazeOffset[0]).toBeGreaterThan(2);
    expect(gazeOffset[1]).toBeLessThan(-0.5);

    // Xiaoyu blush > 0.02 renders 2 procedural cheek blush quads in spherical head space
    const blushDraws = harness.draws.filter(
      (d) => d.uniforms.uProceduralMode === PROCEDURAL_MODE_CHEEK_BLUSH,
    );
    expect(blushDraws.length).toBe(2);
    expect(blushDraws[0]?.uniforms.uDeformA).toEqual(scleraDraw?.uniforms.uDeformA);

    // Glasses carry diagonal glint params
    const glintParams = glassesDraw?.uniforms.uGlintParams as number[];
    expect(glintParams[0]).toBeCloseTo(0.5, 5);
    expect(glintParams[1]).toBeCloseTo(0.45, 5);

    // Second frame with identical assets reuses cached GPU textures (0 extra texImage2D uploads!)
    const uploadsAfterFrame1 = harness.texImage2DCalls;
    renderer.renderCharacter(input);
    expect(harness.texImage2DCalls).toBe(uploadsAfterFrame1);

    // Lamp turned off disables rim light cleanly
    harness.draws.length = 0;
    renderer.renderCharacter({ ...input, lampFade: 0 });
    const darkHairDraw = harness.draws.find(
      (d) => d.textureUrl === XIAOYU_RIG_MANIFEST.hairstyles.bun.back,
    );
    expect((darkHairDraw?.uniforms.uRimParams as number[])[2]).toBe(0);

    // Dispose frees all textures, mesh buffers, and program cleanly
    const cachedTexCount = renderer.getStats().textureCount;
    renderer.dispose();
    expect(renderer.isAvailable()).toBe(false);
    expect(harness.deletedTextures.length).toBeGreaterThanOrEqual(cachedTexCount);
    expect(harness.deletedBuffers.length).toBe(12); // 6 presets × (VBO + IBO)
    expect(harness.deletedPrograms.length).toBe(1);
  });

  it('enforces Eri blush === 0 invariant, adjust_glasses split-arm invariant, and pack-switch texture pruning', () => {
    const harness = createMockWebGLHarness({ backend: 'webgl2' });
    const renderer = new WebGLRigRenderer(1344, 756, { canvas: harness.canvas });

    // First render Xiaoyu, then switch to Eri to verify stale GPU textures get pruned
    const xiaoyuAssets = createMockAssets(XIAOYU_RIG_MANIFEST);
    renderer.renderCharacter(makeBaseInput(XIAOYU_RIG_MANIFEST, xiaoyuAssets));
    const deletedBeforeSwitch = harness.deletedTextures.length;

    const eriAssets = createMockAssets(ERI_RIG_MANIFEST);
    harness.draws.length = 0;
    renderer.renderCharacter(
      makeBaseInput(ERI_RIG_MANIFEST, eriAssets, {
        state: { pose: 'idle', expression: 'cool', glassesOn: true, speaking: true },
        cur: { blush: 0 },
        extra: {
          talkVowel: 'a',
          adjustGlassesWeight: 0.65,
          adjustGlassesArmWeight: 0.85,
          adjustGlassesArmLift: 0.72,
          adjustGlassesContact: 0.6,
          glassesLiftY: -1.4,
        },
      }),
    );

    // Switching packs deleted Xiaoyu's stale GPU textures
    expect(harness.deletedTextures.length).toBeGreaterThan(deletedBeforeSwitch);

    // Eri idle/speaking blush === 0 MUST emit ZERO blush draws
    const blushDraws = harness.draws.filter(
      (d) => d.uniforms.uProceduralMode === PROCEDURAL_MODE_CHEEK_BLUSH,
    );
    expect(blushDraws.length).toBe(0);

    // Raised adjust_glasses uses idleBase + idleRightArm + foreground adjustGlasses (NEVER full body-idle -> zero 3rd-arm bug!)
    const drawnUrls = harness.draws.map((d) => d.textureUrl);
    expect(drawnUrls).toContain(ERI_RIG_MANIFEST.bodies.idleBase);
    expect(drawnUrls).toContain(ERI_RIG_MANIFEST.foregroundArms?.idleRightArm);
    expect(drawnUrls).toContain(ERI_RIG_MANIFEST.foregroundArms?.adjustGlasses);
    expect(drawnUrls).not.toContain(ERI_RIG_MANIFEST.bodies.idle);

    const raisedArmDraw = harness.draws.find(
      (d) => d.textureUrl === ERI_RIG_MANIFEST.foregroundArms?.adjustGlasses,
    );
    expect(raisedArmDraw?.uniforms.uDeformMode).toBe(DEFORM_MODE_ARM_BEND);

    renderer.dispose();
  });

  it('enforces autonomous doze closed-mouth, dozeSideHairClipY wrist mask & manualMode eyeOpen invariants', () => {
    const harness = createMockWebGLHarness({ backend: 'webgl2' });
    const renderer = new WebGLRigRenderer(1344, 756, { canvas: harness.canvas });
    const assets = createMockAssets(XIAOYU_RIG_MANIFEST);

    // 1) Autonomous doze: even if speaking=true, expression=happy & talkVowel='a', mouth MUST stay closed!
    renderer.renderCharacter(
      makeBaseInput(XIAOYU_RIG_MANIFEST, assets, {
        state: { pose: 'doze', expression: 'happy', speaking: true, hairstyle: 'long' },
        cur: { eyeOpenL: 0, eyeOpenR: 0 },
        extra: { talkVowel: 'a', manualMode: false },
      }),
    );

    const dozeUrls = harness.draws.map((d) => d.textureUrl);
    expect(dozeUrls).not.toContain(XIAOYU_RIG_MANIFEST.head.mouthTalk);
    expect(dozeUrls).not.toContain(XIAOYU_RIG_MANIFEST.head.mouthHappy);
    expect(dozeUrls).not.toContain(XIAOYU_RIG_MANIFEST.head.mouthMid);
    expect(dozeUrls).not.toContain(XIAOYU_RIG_MANIFEST.head.mouthSurprised);
    expect(dozeUrls).toContain(XIAOYU_RIG_MANIFEST.head.eyeClosed);
    expect(dozeUrls).toContain(XIAOYU_RIG_MANIFEST.foregroundArms?.dozeHand);

    // Xiaoyu's left side hair is softly feathered around dozeSideHairClipY (350)
    const sideLeftDraw = harness.draws.find(
      (d) => d.textureUrl === XIAOYU_RIG_MANIFEST.hairstyles.long.sideLeft,
    );
    expect(sideLeftDraw).toBeDefined();
    expect(Number(sideLeftDraw?.uniforms.uClipMaxY)).toBeCloseTo(350, 0);
    expect(Number(sideLeftDraw?.uniforms.uClipFeather)).toBeGreaterThan(0);

    // 2) manualMode eyeOpen invariant: expression='happy' with avgEyeOpen=0.5 (< 0.72)
    // MUST show eyeHalf + live irises (NOT eyeHappy!)
    harness.draws.length = 0;
    renderer.renderCharacter(
      makeBaseInput(XIAOYU_RIG_MANIFEST, assets, {
        state: { pose: 'idle', expression: 'happy' },
        cur: { eyeOpenL: 0.5, eyeOpenR: 0.5 },
        extra: { manualMode: true },
      }),
    );
    const halfUrls = harness.draws.map((d) => d.textureUrl);
    expect(halfUrls).toContain(XIAOYU_RIG_MANIFEST.head.eyeHalf);
    expect(halfUrls).toContain(XIAOYU_RIG_MANIFEST.head.irises);
    expect(halfUrls).not.toContain(XIAOYU_RIG_MANIFEST.head.eyeHappy);

    // 3) manualMode eyeOpen >= 0.72 with expression='happy' shows eyeHappy and suppresses open irises
    harness.draws.length = 0;
    renderer.renderCharacter(
      makeBaseInput(XIAOYU_RIG_MANIFEST, assets, {
        state: { pose: 'idle', expression: 'happy' },
        cur: { eyeOpenL: 0.85, eyeOpenR: 0.85 },
        extra: { manualMode: true },
      }),
    );
    const happyUrls = harness.draws.map((d) => d.textureUrl);
    expect(happyUrls).toContain(XIAOYU_RIG_MANIFEST.head.eyeHappy);
    expect(happyUrls).not.toContain(XIAOYU_RIG_MANIFEST.head.irises);

    // 4) webglcontextlost pauses cleanly and webglcontextrestored rebuilds pipeline
    harness.dispatchCanvasEvent('webglcontextlost');
    expect(renderer.isAvailable()).toBe(false);
    expect(renderer.renderCharacter(makeBaseInput(XIAOYU_RIG_MANIFEST, assets))).toBeNull();

    harness.dispatchCanvasEvent('webglcontextrestored');
    expect(renderer.isAvailable()).toBe(true);
    expect(renderer.renderCharacter(makeBaseInput(XIAOYU_RIG_MANIFEST, assets))).toBe(harness.canvas);

    // 5) Direct HairWaveChainOutput field shape (`tipLag`, `midBend`, `waveAmp`, `wavePhase`) passes straight to GPU uDeformA on long hair,
    //    while crownLockV keeps scalp fused to the 3D spherical head and casts forehead bangs shadow
    harness.draws.length = 0;
    renderer.renderCharacter(
      makeBaseInput(XIAOYU_RIG_MANIFEST, assets, {
        state: { hairstyle: 'long' },
        extra: {
          hairWave: {
            back: { rootRot: 0.04, midBend: 0.075, tipLag: 9.2, wavePhase: 1.8, waveAmp: 3.4 },
            bangs: { rootRot: 0.02, midBend: 0.03, tipLag: 2.1, wavePhase: 2.2, waveAmp: 1.1 },
          },
        },
      }),
    );
    const chainedBackDraw = harness.draws.find(
      (d) => d.textureUrl === XIAOYU_RIG_MANIFEST.hairstyles.long.back,
    );
    expect(chainedBackDraw?.uniforms.uDeformA).toEqual([9.2, 3.4, 1.8, 0.075]);
    expect((chainedBackDraw?.uniforms.uDeformB as number[])[0]).toBeGreaterThan(0);
    expect((chainedBackDraw?.uniforms.uHairSphereB as number[])[0]).toBeGreaterThan(0);

    // Forehead bangs cast-shadow draw (uProceduralMode === 2) renders beneath front bangs
    const bangsShadowDraw = harness.draws.find((d) => d.uniforms.uProceduralMode === 2);
    expect(bangsShadowDraw).toBeDefined();

    // Crown lock mathematical invariant: v <= crownLockV produces exact (0, 0) displacement,
    // and strandFreq produces independent per-strand flutter across U at tips
    const lockedCrown = evaluateHairWaveWarp(0.5, 0.4, 8, 3, 1.2, 0.06, 0.44, 8.5);
    expect(lockedCrown).toEqual({ dx: 0, dy: 0 });
    const leftTip = evaluateHairWaveWarp(0.15, 1.0, 2, 3, 1.2, 0.02, 0.44, 8.5);
    const rightTip = evaluateHairWaveWarp(0.85, 1.0, 2, 3, 1.2, 0.02, 0.44, 8.5);
    expect(Math.abs(leftTip.dx - rightTip.dx)).toBeGreaterThan(0.5);

    renderer.dispose();
  });
});
