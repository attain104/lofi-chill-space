import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RIG_RENDER_MODE,
  EXTERNAL_MESH_DEFORM_MODES,
  EXTERNAL_MESH_LICENSES,
  EXTERNAL_MESH_SCHEMA_VERSION,
  RIG_RENDER_MODE_OPTIONS,
  isRigRenderMode,
  normalizeRigRenderMode,
  validateExternalMeshModelSpec,
  type ExternalMeshModelSpec,
} from './externalModelProtocol';

function makeValidSpec(overrides: Partial<ExternalMeshModelSpec> = {}): ExternalMeshModelSpec {
  return {
    schemaVersion: 1,
    id: 'xiaoyu-mesh-v1',
    name: '小屿 · 曲面网格示例包',
    license: 'MIT',
    canvasWidth: 1344,
    canvasHeight: 756,
    basePackId: 'xiaoyu',
    layers: [
      {
        slot: 'hair-back',
        texturePath: '/art/rig/hair-long-back.webp',
        gridCols: 12,
        gridRows: 16,
        deformMode: 'hair-wave',
        pivot: { x: 671, y: 135 },
        boneWeights: { headX: 0.85, headZ: 0.7, hairWave: 1.0 },
        clipY: 642,
      },
      {
        slot: 'head-base',
        texturePath: 'textures/head-base.webp',
        gridCols: 16,
        gridRows: 16,
        deformMode: 'head-sphere',
        pivot: { x: 671, y: 266 },
      },
      {
        slot: 'hair-bangs',
        texturePath: './textures/hair-bangs.png',
        gridCols: 8,
        gridRows: 10,
        deformMode: 'hair-wave',
        pivot: { x: 671, y: 122 },
      },
    ],
    expressionOverrides: {
      happy: {
        slotTextures: {
          'head-base': '/art/rig/patch-eye-happy.webp',
        },
        params: {
          blush: 0.48,
          eyeOpenL: 0.9,
          eyeOpenR: 0.9,
        },
      },
    },
    ...overrides,
  };
}

describe('Render Mode Catalog & Normalizer', () => {
  it('exports ordered Chinese metadata for all three render modes', () => {
    expect(DEFAULT_RIG_RENDER_MODE).toBe('classic');
    expect(RIG_RENDER_MODE_OPTIONS.map((o) => o.id)).toEqual([
      'classic',
      'canvas-enhanced',
      'webgl-mesh',
    ]);

    for (const option of RIG_RENDER_MODE_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
      expect(option.shortLabel.length).toBeGreaterThan(0);
      expect(option.badge.length).toBeGreaterThan(0);
      expect(option.description.length).toBeGreaterThan(6);
    }
  });

  it('validates and normalizes persisted render mode values safely', () => {
    expect(isRigRenderMode('classic')).toBe(true);
    expect(isRigRenderMode('canvas-enhanced')).toBe(true);
    expect(isRigRenderMode('webgl-mesh')).toBe(true);
    expect(isRigRenderMode('webgl')).toBe(false);
    expect(isRigRenderMode(null)).toBe(false);

    expect(normalizeRigRenderMode('classic')).toBe('classic');
    expect(normalizeRigRenderMode('canvas-enhanced')).toBe('canvas-enhanced');
    expect(normalizeRigRenderMode('webgl-mesh')).toBe('webgl-mesh');

    for (const invalid of [
      undefined,
      null,
      '',
      'unknown',
      'CANVAS-ENHANCED',
      0,
      42,
      true,
      {},
      [],
      'toString',
      '__proto__',
    ]) {
      expect(normalizeRigRenderMode(invalid)).toBe('classic');
    }
  });
});

describe('validateExternalMeshModelSpec', () => {
  it('accepts a valid schema v1 MIT external mesh spec and returns a defensively cloned spec', () => {
    const raw = {
      ...makeValidSpec(),
      unexpectedExtraField: 'should-not-leak',
    };
    const result = validateExternalMeshModelSpec(raw);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.spec.schemaVersion).toBe(EXTERNAL_MESH_SCHEMA_VERSION);
    expect(result.spec.id).toBe('xiaoyu-mesh-v1');
    expect(result.spec.layers).toHaveLength(3);
    expect(result.spec.layers[0]?.clipY).toBe(642);
    expect(result.spec.expressionOverrides?.happy?.params?.blush).toBe(0.48);
    expect('unexpectedExtraField' in result.spec).toBe(false);

    // Mutating original input does not mutate returned spec
    raw.layers[0]!.pivot.x = -999;
    expect(result.spec.layers[0]?.pivot.x).toBe(671);
  });

  it('supports every declared open license and mesh deform mode', () => {
    for (const license of EXTERNAL_MESH_LICENSES) {
      const res = validateExternalMeshModelSpec(makeValidSpec({ license }));
      expect(res.ok).toBe(true);
    }

    for (const deformMode of EXTERNAL_MESH_DEFORM_MODES) {
      const spec = makeValidSpec({
        layers: [
          {
            slot: 'head-base',
            texturePath: '/art/rig/head-base.webp',
            gridCols: 1,
            gridRows: 32,
            deformMode,
            pivot: { x: 671, y: 266 },
          },
        ],
      });
      const res = validateExternalMeshModelSpec(spec);
      expect(res.ok).toBe(true);
    }
  });

  it('rejects non-objects and wrong schemaVersion', () => {
    for (const bad of [null, undefined, 'spec', 123, true, []]) {
      const res = validateExternalMeshModelSpec(bad);
      expect(res.ok).toBe(false);
    }

    for (const badVersion of [0, 2, '1', null, undefined]) {
      const raw = { ...makeValidSpec(), schemaVersion: badVersion };
      const res = validateExternalMeshModelSpec(raw);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.errors.some((e) => e.includes('schemaVersion'))).toBe(true);
      }
    }
  });

  it('rejects invalid canvas dimensions (<=0, >4096, non-integer, NaN, Infinity)', () => {
    const invalidDims = [
      { canvasWidth: 0, canvasHeight: 756 },
      { canvasWidth: -10, canvasHeight: 756 },
      { canvasWidth: 4097, canvasHeight: 756 },
      { canvasWidth: 1344, canvasHeight: 0 },
      { canvasWidth: 1344, canvasHeight: 5000 },
      { canvasWidth: 1344.5, canvasHeight: 756 },
      { canvasWidth: Number.NaN, canvasHeight: 756 },
      { canvasWidth: 1344, canvasHeight: Number.POSITIVE_INFINITY },
    ];

    for (const dims of invalidDims) {
      const res = validateExternalMeshModelSpec(makeValidSpec(dims));
      expect(res.ok).toBe(false);
    }
  });

  it('rejects remote URLs, dangerous URI schemes, and path traversal in layer and override texturePaths', () => {
    const unsafePaths = [
      'http://evil.example/head.webp',
      'https://cdn.example.com/head.png',
      'HTTPS://cdn.example.com/head.png',
      '//evil.example/head.png',
      'javascript:alert(1)',
      'JAVASCRIPT:void(0)',
      'data:image/png;base64,iVBORw0KGgo=',
      'file:///etc/passwd',
      '../secret.webp',
      '/art/rig/../../secret.webp',
      'textures/%2e%2e/secret.webp',
      'textures/%2e%2e%2fsecret.webp',
      'textures\\..\\secret.webp',
      'textures/head.webp?x=1',
      'textures/head.webp#hash',
      '/art//rig/head.webp',
      ' /art/rig/head.webp ',
      '',
    ];

    for (const texturePath of unsafePaths) {
      const specLayer = makeValidSpec({
        layers: [
          {
            slot: 'head-base',
            texturePath,
            gridCols: 4,
            gridRows: 4,
            deformMode: 'rigid',
            pivot: { x: 671, y: 266 },
          },
        ],
      });
      const layerRes = validateExternalMeshModelSpec(specLayer);
      expect(layerRes.ok).toBe(false);

      const specOverride = makeValidSpec({
        expressionOverrides: {
          happy: {
            slotTextures: { 'head-base': texturePath },
          },
        },
      });
      const overrideRes = validateExternalMeshModelSpec(specOverride);
      expect(overrideRes.ok).toBe(false);
    }
  });

  it('rejects out-of-range grid sizes (<1 or >32 or non-integer)', () => {
    const badGrids = [
      { gridCols: 0, gridRows: 4 },
      { gridCols: -2, gridRows: 4 },
      { gridCols: 33, gridRows: 4 },
      { gridCols: 4, gridRows: 0 },
      { gridCols: 4, gridRows: 64 },
      { gridCols: 4.5, gridRows: 4 },
      { gridCols: Number.NaN, gridRows: 4 },
    ];

    for (const grid of badGrids) {
      const spec = makeValidSpec({
        layers: [
          {
            slot: 'head-base',
            texturePath: '/art/rig/head-base.webp',
            ...grid,
            deformMode: 'head-sphere',
            pivot: { x: 671, y: 266 },
          },
        ],
      });
      const res = validateExternalMeshModelSpec(spec);
      expect(res.ok).toBe(false);
    }
  });

  it('rejects NaN / Infinity / malformed pivots', () => {
    const badPivots: unknown[] = [
      { x: Number.NaN, y: 266 },
      { x: 671, y: Number.NaN },
      { x: Number.POSITIVE_INFINITY, y: 266 },
      { x: 671, y: Number.NEGATIVE_INFINITY },
      { x: '671', y: 266 },
      null,
      undefined,
    ];

    for (const pivot of badPivots) {
      const raw = {
        ...makeValidSpec(),
        layers: [
          {
            slot: 'head-base',
            texturePath: '/art/rig/head-base.webp',
            gridCols: 4,
            gridRows: 4,
            deformMode: 'head-sphere',
            pivot,
          },
        ],
      };
      const res = validateExternalMeshModelSpec(raw);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.errors.some((e) => e.includes('pivot'))).toBe(true);
      }
    }
  });

  it('rejects duplicate layer slots, invalid deformMode, invalid boneWeights, and out-of-bounds clipY', () => {
    const dupSpec = makeValidSpec({
      layers: [
        {
          slot: 'hair-back',
          texturePath: '/art/rig/hair-long-back.webp',
          gridCols: 8,
          gridRows: 8,
          deformMode: 'hair-wave',
          pivot: { x: 671, y: 135 },
        },
        {
          slot: 'hair-back',
          texturePath: '/art/rig/hair-bun-back.webp',
          gridCols: 8,
          gridRows: 8,
          deformMode: 'hair-wave',
          pivot: { x: 671, y: 136 },
        },
      ],
    });
    const dupRes = validateExternalMeshModelSpec(dupSpec);
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) {
      expect(dupRes.errors.some((e) => e.includes('duplicated'))).toBe(true);
    }

    const badWeightsRes = validateExternalMeshModelSpec(
      makeValidSpec({
        layers: [
          {
            slot: 'head-base',
            texturePath: '/art/rig/head-base.webp',
            gridCols: 8,
            gridRows: 8,
            deformMode: 'head-sphere',
            pivot: { x: 671, y: 266 },
            boneWeights: { headX: Number.NaN },
          },
        ],
      }),
    );
    expect(badWeightsRes.ok).toBe(false);

    const badClipRes = validateExternalMeshModelSpec(
      makeValidSpec({
        layers: [
          {
            slot: 'hair-back',
            texturePath: '/art/rig/hair-long-back.webp',
            gridCols: 8,
            gridRows: 8,
            deformMode: 'hair-wave',
            pivot: { x: 671, y: 135 },
            clipY: 999,
          },
        ],
      }),
    );
    expect(badClipRes.ok).toBe(false);

    const badExprRes = validateExternalMeshModelSpec({
      ...makeValidSpec(),
      expressionOverrides: {
        angry: { params: { blush: 0.5 } },
      },
    });
    expect(badExprRes.ok).toBe(false);
  });
});
