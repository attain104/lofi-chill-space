import type { RigExpressionId, RigPoint, RigRenderMode } from '../companionRigTypes';

export type { RigRenderMode };

export const DEFAULT_RIG_RENDER_MODE: RigRenderMode = 'classic';

export interface RigRenderModeOption {
  readonly id: RigRenderMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly badge: string;
  readonly description: string;
}

export const RIG_RENDER_MODE_OPTIONS: readonly RigRenderModeOption[] = [
  {
    id: 'classic',
    label: '经典 2.5D',
    shortLabel: '经典',
    badge: '基线',
    description: '经典 2.5D（基线版，稳定轻量仿射骨骼）',
  },
  {
    id: 'canvas-enhanced',
    label: '方案 A · 2.5D 精修',
    shortLabel: '方案 A',
    badge: '低功耗',
    description: '方案 A · 2.5D 精修（动态下颌影、台灯虹膜高光与多段柔顺发丝，纯 Canvas 2D 低功耗）',
  },
  {
    id: 'webgl-mesh',
    label: '方案 B · WebGL 曲面网格',
    shortLabel: '方案 B',
    badge: 'WebGL2',
    description:
      '方案 B · WebGL 曲面网格（Live2D 级 3D 球面转头变形、连续波浪发丝与实时台灯边缘光 Shader）',
  },
] as const;

export function isRigRenderMode(raw: unknown): raw is RigRenderMode {
  return raw === 'classic' || raw === 'canvas-enhanced' || raw === 'webgl-mesh';
}

export function normalizeRigRenderMode(raw: unknown): RigRenderMode {
  return isRigRenderMode(raw) ? raw : DEFAULT_RIG_RENDER_MODE;
}

export const EXTERNAL_MESH_SCHEMA_VERSION = 1 as const;
export const EXTERNAL_MESH_MAX_CANVAS_DIM = 4096;
export const EXTERNAL_MESH_MIN_GRID = 1;
export const EXTERNAL_MESH_MAX_GRID = 32;
export const EXTERNAL_MESH_MAX_LAYERS = 64;

export const EXTERNAL_MESH_LICENSES = ['MIT', 'CC-BY', 'Apache-2.0', 'custom-local'] as const;
export type ExternalMeshLicense = (typeof EXTERNAL_MESH_LICENSES)[number];

export const EXTERNAL_MESH_DEFORM_MODES = [
  'rigid',
  'head-sphere',
  'hair-wave',
  'body-breath',
  'eye-track',
  'custom-warp',
] as const;
export type ExternalMeshDeformMode = (typeof EXTERNAL_MESH_DEFORM_MODES)[number];

export type ExternalMeshBuiltinSlot =
  | 'hair-back'
  | 'body'
  | 'head-base'
  | 'head-sclera'
  | 'eyes-irises'
  | 'head-eye-rim'
  | 'face-overlay'
  | 'hair-side-left'
  | 'hair-side-right'
  | 'hair-bangs'
  | 'glasses'
  | 'foreground-arm';

export type ExternalMeshLayerSlot = ExternalMeshBuiltinSlot | (string & {});

export interface ExternalMeshBoneWeights {
  headX?: number;
  headY?: number;
  headZ?: number;
  bodyX?: number;
  bodyZ?: number;
  breath?: number;
  hairWave?: number;
  [boneKey: string]: number | undefined;
}

export interface ExternalMeshLayerSpec {
  slot: ExternalMeshLayerSlot;
  texturePath: string;
  gridCols: number;
  gridRows: number;
  deformMode: ExternalMeshDeformMode;
  pivot: RigPoint;
  boneWeights?: ExternalMeshBoneWeights;
  clipY?: number;
}

export type ExternalMeshExpressionParamKey = 'eyeOpenL' | 'eyeOpenR' | 'mouthOpen' | 'blush';

export interface ExternalMeshExpressionOverride {
  /** Optional replacement local texture paths keyed by layer slot */
  slotTextures?: Record<string, string>;
  /** Optional normalized expression parameter overrides (0..1) */
  params?: Partial<Record<ExternalMeshExpressionParamKey, number>>;
}

/**
 * 100% MIT open-format external 2D mesh model specification (schema v1).
 * Enables community / future high-precision layered mesh packs to plug into
 * the WebGL2 mesh renderer without any proprietary runtime SDK.
 */
export interface ExternalMeshModelSpec {
  schemaVersion: 1;
  id: string;
  name: string;
  license: ExternalMeshLicense;
  canvasWidth: number;
  canvasHeight: number;
  basePackId: string;
  layers: ExternalMeshLayerSpec[];
  expressionOverrides?: Partial<Record<RigExpressionId, ExternalMeshExpressionOverride>>;
}

export type ExternalMeshValidationResult =
  | { ok: true; spec: ExternalMeshModelSpec }
  | { ok: false; errors: string[] };

const LICENSE_SET: ReadonlySet<string> = new Set(EXTERNAL_MESH_LICENSES);
const DEFORM_MODE_SET: ReadonlySet<string> = new Set(EXTERNAL_MESH_DEFORM_MODES);
const EXPRESSION_ID_SET: ReadonlySet<RigExpressionId> = new Set<RigExpressionId>([
  'calm',
  'happy',
  'sleepy',
  'surprised',
  'blush',
  'cool',
  'think',
  'smirk',
]);
const EXPRESSION_PARAM_SET: ReadonlySet<ExternalMeshExpressionParamKey> =
  new Set<ExternalMeshExpressionParamKey>(['eyeOpenL', 'eyeOpenR', 'mouthOpen', 'blush']);
const FORBIDDEN_OBJECT_KEYS: ReadonlySet<string> = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

const SAFE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const SAFE_SLOT_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/;
const URL_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const ENCODED_TRAVERSAL_PATTERN = /%(?:2e|2f|5c|00)/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function validateSafeLocalTexturePath(raw: unknown, fieldPath: string, errors: string[]): string {
  if (typeof raw !== 'string') {
    errors.push(`${fieldPath} must be a non-empty local path string`);
    return '';
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 512) {
    errors.push(`${fieldPath} must be a non-empty string within 512 characters`);
    return '';
  }

  if (trimmed !== raw || hasControlChars(trimmed)) {
    errors.push(`${fieldPath} must not contain leading/trailing whitespace or control characters`);
    return '';
  }

  if (URL_SCHEME_PATTERN.test(trimmed) || trimmed.startsWith('//')) {
    errors.push(`${fieldPath} must be a local path; remote URLs and URI schemes are forbidden`);
    return '';
  }

  if (trimmed.includes('\\')) {
    errors.push(`${fieldPath} must use forward slashes ('/') without backslashes`);
    return '';
  }

  if (trimmed.includes('?') || trimmed.includes('#')) {
    errors.push(`${fieldPath} must not contain query strings or URL fragments`);
    return '';
  }

  if (trimmed.includes('//')) {
    errors.push(`${fieldPath} must not contain empty path segments ('//')`);
    return '';
  }

  if (ENCODED_TRAVERSAL_PATTERN.test(trimmed)) {
    errors.push(`${fieldPath} must not contain percent-encoded traversal characters`);
    return '';
  }

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    errors.push(`${fieldPath} contains malformed percent-encoding`);
    return '';
  }

  if (decoded.includes('\\') || hasControlChars(decoded) || URL_SCHEME_PATTERN.test(decoded)) {
    errors.push(`${fieldPath} contains unsafe characters after decoding`);
    return '';
  }

  const segments = decoded.split('/');
  if (segments.some((seg) => seg === '..')) {
    errors.push(`${fieldPath} must not contain path traversal ('..')`);
    return '';
  }

  const fileSegment = segments[segments.length - 1] ?? '';
  if (fileSegment.length === 0 || fileSegment === '.') {
    errors.push(`${fieldPath} must point to a local texture file`);
    return '';
  }

  return trimmed;
}

function validatePivot(raw: unknown, fieldPath: string, errors: string[]): RigPoint {
  if (!isPlainRecord(raw)) {
    errors.push(`${fieldPath} must be an object with finite numeric x and y`);
    return { x: 0, y: 0 };
  }

  const x = raw.x;
  const y = raw.y;
  const validX = typeof x === 'number' && Number.isFinite(x);
  const validY = typeof y === 'number' && Number.isFinite(y);

  if (!validX || !validY) {
    errors.push(`${fieldPath} coordinates x and y must both be finite numbers`);
    return { x: 0, y: 0 };
  }

  return { x, y };
}

function validateBoneWeights(
  raw: unknown,
  fieldPath: string,
  errors: string[],
): ExternalMeshBoneWeights | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    errors.push(`${fieldPath} must be a plain object mapping bone names to finite numbers`);
    return undefined;
  }

  const cleaned: ExternalMeshBoneWeights = {};
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key) || !SAFE_ID_PATTERN.test(key)) {
      errors.push(`${fieldPath}.${key} is not a valid bone weight key`);
      continue;
    }
    const val = raw[key];
    if (val === undefined) {
      continue;
    }
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      errors.push(`${fieldPath}.${key} must be a finite number`);
      continue;
    }
    cleaned[key] = val;
  }
  return cleaned;
}

function validateExpressionOverrides(
  raw: unknown,
  errors: string[],
): Partial<Record<RigExpressionId, ExternalMeshExpressionOverride>> | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (!isPlainRecord(raw)) {
    errors.push('expressionOverrides must be an object keyed by valid expression IDs');
    return undefined;
  }

  const cleaned: Partial<Record<RigExpressionId, ExternalMeshExpressionOverride>> = {};

  for (const exprKey of Object.keys(raw)) {
    if (FORBIDDEN_OBJECT_KEYS.has(exprKey) || !EXPRESSION_ID_SET.has(exprKey as RigExpressionId)) {
      errors.push(`expressionOverrides.${exprKey} is not a recognized expression ID`);
      continue;
    }
    const entry = raw[exprKey];
    if (entry === undefined) {
      continue;
    }
    if (!isPlainRecord(entry)) {
      errors.push(`expressionOverrides.${exprKey} must be an object`);
      continue;
    }

    const overrideOut: ExternalMeshExpressionOverride = {};

    if (entry.slotTextures !== undefined) {
      if (!isPlainRecord(entry.slotTextures)) {
        errors.push(`expressionOverrides.${exprKey}.slotTextures must be an object`);
      } else {
        const slotTextures: Record<string, string> = {};
        for (const slotKey of Object.keys(entry.slotTextures)) {
          if (FORBIDDEN_OBJECT_KEYS.has(slotKey) || !SAFE_SLOT_PATTERN.test(slotKey)) {
            errors.push(
              `expressionOverrides.${exprKey}.slotTextures.${slotKey} is not a valid slot name`,
            );
            continue;
          }
          const texPath = validateSafeLocalTexturePath(
            entry.slotTextures[slotKey],
            `expressionOverrides.${exprKey}.slotTextures.${slotKey}`,
            errors,
          );
          if (texPath) {
            slotTextures[slotKey] = texPath;
          }
        }
        overrideOut.slotTextures = slotTextures;
      }
    }

    if (entry.params !== undefined) {
      if (!isPlainRecord(entry.params)) {
        errors.push(`expressionOverrides.${exprKey}.params must be an object`);
      } else {
        const paramsOut: Partial<Record<ExternalMeshExpressionParamKey, number>> = {};
        for (const paramKey of Object.keys(entry.params)) {
          if (
            FORBIDDEN_OBJECT_KEYS.has(paramKey) ||
            !EXPRESSION_PARAM_SET.has(paramKey as ExternalMeshExpressionParamKey)
          ) {
            errors.push(
              `expressionOverrides.${exprKey}.params.${paramKey} is not a supported expression param`,
            );
            continue;
          }
          const paramVal = entry.params[paramKey];
          if (paramVal === undefined) {
            continue;
          }
          if (typeof paramVal !== 'number' || !Number.isFinite(paramVal) || paramVal < 0 || paramVal > 1) {
            errors.push(
              `expressionOverrides.${exprKey}.params.${paramKey} must be a finite number in [0, 1]`,
            );
            continue;
          }
          paramsOut[paramKey as ExternalMeshExpressionParamKey] = paramVal;
        }
        overrideOut.params = paramsOut;
      }
    }

    cleaned[exprKey as RigExpressionId] = overrideOut;
  }

  return cleaned;
}

/**
 * Strictly validates an untrusted external 2D mesh model spec JSON payload.
 * Guards schema integrity, dimensions, grid density, numeric finiteness, duplicate slots,
 * and local-only texture path security (blocking remote URLs & path traversal).
 */
export function validateExternalMeshModelSpec(raw: unknown): ExternalMeshValidationResult {
  if (!isPlainRecord(raw)) {
    return { ok: false, errors: ['Model spec must be a plain JSON object'] };
  }

  const errors: string[] = [];

  if (raw.schemaVersion !== EXTERNAL_MESH_SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${EXTERNAL_MESH_SCHEMA_VERSION}`);
  }

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!SAFE_ID_PATTERN.test(id)) {
    errors.push('id must be a safe identifier matching /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/');
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length === 0 || name.length > 120 || hasControlChars(name)) {
    errors.push('name must be a non-empty string within 120 characters');
  }

  const licenseRaw = raw.license;
  const validLicense = typeof licenseRaw === 'string' && LICENSE_SET.has(licenseRaw);
  if (!validLicense) {
    errors.push(`license must be one of: ${EXTERNAL_MESH_LICENSES.join(', ')}`);
  }

  const canvasWidth = raw.canvasWidth;
  const validWidth =
    typeof canvasWidth === 'number' &&
    Number.isFinite(canvasWidth) &&
    Number.isInteger(canvasWidth) &&
    canvasWidth > 0 &&
    canvasWidth <= EXTERNAL_MESH_MAX_CANVAS_DIM;
  if (!validWidth) {
    errors.push(`canvasWidth must be an integer in [1, ${EXTERNAL_MESH_MAX_CANVAS_DIM}]`);
  }

  const canvasHeight = raw.canvasHeight;
  const validHeight =
    typeof canvasHeight === 'number' &&
    Number.isFinite(canvasHeight) &&
    Number.isInteger(canvasHeight) &&
    canvasHeight > 0 &&
    canvasHeight <= EXTERNAL_MESH_MAX_CANVAS_DIM;
  if (!validHeight) {
    errors.push(`canvasHeight must be an integer in [1, ${EXTERNAL_MESH_MAX_CANVAS_DIM}]`);
  }

  const basePackId = typeof raw.basePackId === 'string' ? raw.basePackId.trim() : '';
  if (!SAFE_ID_PATTERN.test(basePackId)) {
    errors.push('basePackId must be a valid pack identifier');
  }

  const cleanedLayers: ExternalMeshLayerSpec[] = [];
  if (!Array.isArray(raw.layers) || raw.layers.length === 0) {
    errors.push('layers must be a non-empty array');
  } else if (raw.layers.length > EXTERNAL_MESH_MAX_LAYERS) {
    errors.push(`layers must contain at most ${EXTERNAL_MESH_MAX_LAYERS} entries`);
  } else {
    const seenSlots = new Set<string>();
    for (let i = 0; i < raw.layers.length; i += 1) {
      const layerRaw = raw.layers[i];
      const prefix = `layers[${i}]`;
      if (!isPlainRecord(layerRaw)) {
        errors.push(`${prefix} must be an object`);
        continue;
      }

      const slotRaw = typeof layerRaw.slot === 'string' ? layerRaw.slot.trim() : '';
      if (!SAFE_SLOT_PATTERN.test(slotRaw) || FORBIDDEN_OBJECT_KEYS.has(slotRaw)) {
        errors.push(`${prefix}.slot must be a valid slot identifier`);
      } else if (seenSlots.has(slotRaw)) {
        errors.push(`${prefix}.slot '${slotRaw}' is duplicated`);
      } else {
        seenSlots.add(slotRaw);
      }

      const texturePath = validateSafeLocalTexturePath(
        layerRaw.texturePath,
        `${prefix}.texturePath`,
        errors,
      );

      const gridCols = layerRaw.gridCols;
      const validCols =
        typeof gridCols === 'number' &&
        Number.isFinite(gridCols) &&
        Number.isInteger(gridCols) &&
        gridCols >= EXTERNAL_MESH_MIN_GRID &&
        gridCols <= EXTERNAL_MESH_MAX_GRID;
      if (!validCols) {
        errors.push(
          `${prefix}.gridCols must be an integer in [${EXTERNAL_MESH_MIN_GRID}, ${EXTERNAL_MESH_MAX_GRID}]`,
        );
      }

      const gridRows = layerRaw.gridRows;
      const validRows =
        typeof gridRows === 'number' &&
        Number.isFinite(gridRows) &&
        Number.isInteger(gridRows) &&
        gridRows >= EXTERNAL_MESH_MIN_GRID &&
        gridRows <= EXTERNAL_MESH_MAX_GRID;
      if (!validRows) {
        errors.push(
          `${prefix}.gridRows must be an integer in [${EXTERNAL_MESH_MIN_GRID}, ${EXTERNAL_MESH_MAX_GRID}]`,
        );
      }

      const deformRaw = layerRaw.deformMode;
      const validDeform = typeof deformRaw === 'string' && DEFORM_MODE_SET.has(deformRaw);
      if (!validDeform) {
        errors.push(
          `${prefix}.deformMode must be one of: ${EXTERNAL_MESH_DEFORM_MODES.join(', ')}`,
        );
      }

      const pivot = validatePivot(layerRaw.pivot, `${prefix}.pivot`, errors);
      const boneWeights = validateBoneWeights(
        layerRaw.boneWeights,
        `${prefix}.boneWeights`,
        errors,
      );

      let clipY: number | undefined;
      if (layerRaw.clipY !== undefined) {
        const clipRaw = layerRaw.clipY;
        const maxClip = validHeight ? canvasHeight : EXTERNAL_MESH_MAX_CANVAS_DIM;
        if (
          typeof clipRaw !== 'number' ||
          !Number.isFinite(clipRaw) ||
          clipRaw < 0 ||
          clipRaw > maxClip
        ) {
          errors.push(`${prefix}.clipY must be a finite number in [0, ${maxClip}]`);
        } else {
          clipY = clipRaw;
        }
      }

      const layerSpec: ExternalMeshLayerSpec = {
        slot: slotRaw,
        texturePath,
        gridCols: validCols ? gridCols : EXTERNAL_MESH_MIN_GRID,
        gridRows: validRows ? gridRows : EXTERNAL_MESH_MIN_GRID,
        deformMode: validDeform ? (deformRaw as ExternalMeshDeformMode) : 'rigid',
        pivot,
      };
      if (boneWeights !== undefined) {
        layerSpec.boneWeights = boneWeights;
      }
      if (clipY !== undefined) {
        layerSpec.clipY = clipY;
      }
      cleanedLayers.push(layerSpec);
    }
  }

  const expressionOverrides = validateExpressionOverrides(raw.expressionOverrides, errors);

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const spec: ExternalMeshModelSpec = {
    schemaVersion: EXTERNAL_MESH_SCHEMA_VERSION,
    id,
    name,
    license: licenseRaw as ExternalMeshLicense,
    canvasWidth: canvasWidth as number,
    canvasHeight: canvasHeight as number,
    basePackId,
    layers: cleanedLayers,
  };
  if (expressionOverrides !== undefined) {
    spec.expressionOverrides = expressionOverrides;
  }

  return { ok: true, spec };
}
