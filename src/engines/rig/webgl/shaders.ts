import {
  HEAD_SPHERE_CAM_DIST,
  HEAD_SPHERE_MAX_PITCH_RAD,
  HEAD_SPHERE_MAX_YAW_RAD,
  HEAD_SPHERE_Z_FALLOFF,
  HEAD_SPHERE_Z_PIVOT,
  RIBCAGE_DESK_FEATHER_PX,
  RIBCAGE_DESK_MARGIN_PX,
  RIBCAGE_EXPAND_X_PX,
  RIBCAGE_LIFT_Y_PX,
  RIBCAGE_SIGMA_X,
  RIBCAGE_SIGMA_Y,
} from './meshGrid';

export const DEFORM_MODE_RIGID = 0;
export const DEFORM_MODE_SPHERICAL_HEAD = 1;
export const DEFORM_MODE_HAIR_WAVE = 2;
export const DEFORM_MODE_RIBCAGE_BREATH = 3;
export const DEFORM_MODE_ARM_BEND = 4;

export type RigDeformMode =
  | typeof DEFORM_MODE_RIGID
  | typeof DEFORM_MODE_SPHERICAL_HEAD
  | typeof DEFORM_MODE_HAIR_WAVE
  | typeof DEFORM_MODE_RIBCAGE_BREATH
  | typeof DEFORM_MODE_ARM_BEND;

export const PROCEDURAL_MODE_TEXTURE = 0;
export const PROCEDURAL_MODE_CHEEK_BLUSH = 1;
export const PROCEDURAL_MODE_BANGS_SHADOW = 2;

/**
 * GLSL ES 1.00 Vertex Shader (compiles identically on both WebGL2 and WebGL1 contexts).
 *
 * Supports 5 GPU mesh deformer modes mirroring `meshGrid.ts` CPU evaluators bit-for-bit:
 * - 0: Rigid bone transform
 * - 1: Spherical 3D head dome warp (shared across sclera, irises, eyeRim, patches & glasses -> 0px lock)
 * - 2: Continuous root-anchored S-curve hair wave (`v = 0` exact 0px displacement)
 * - 3: Desk-anchored Gaussian ribcage breath expansion (exact 0px for `y >= deskEdgeY - 8`)
 * - 4: Elbow-anchored forearm bend & arch (`v = 1` exact 0px displacement)
 */
export const VERTEX_SHADER_SRC = `
attribute vec2 aUv;

uniform vec2 uCanvasSize;
uniform vec4 uRect;
uniform vec4 uTexSubRect;
uniform vec3 uAffineRow0;
uniform vec3 uAffineRow1;

uniform int uDeformMode;
uniform vec4 uDeformA;
uniform vec4 uDeformB;
uniform vec4 uHairSphereA;
uniform vec4 uHairSphereB;
uniform vec2 uHeadLocalOffset;

varying vec2 vTexUv;
varying vec2 vCanvasPos;
varying vec2 vLocalPos;
varying float vTexAspect;

const float DEFORM_PI = 3.14159265;

vec2 applySphericalHeadWarp(vec2 pos, vec2 headCenter, float headX, float headY, float strength, float radius) {
  if (strength == 0.0 || (headX == 0.0 && headY == 0.0)) {
    return pos;
  }
  float safeRadius = max(1.0, radius);
  vec2 n = (pos - headCenter) / safeRadius;
  float r2 = dot(n, n);
  float nz = 1.0 / sqrt(1.0 + ${HEAD_SPHERE_Z_FALLOFF.toFixed(4)} * r2);
  float z0 = nz - ${HEAD_SPHERE_Z_PIVOT.toFixed(4)};

  float yaw = headX * ${HEAD_SPHERE_MAX_YAW_RAD.toFixed(4)} * strength;
  float pitch = headY * ${HEAD_SPHERE_MAX_PITCH_RAD.toFixed(4)} * strength;
  float cosY = cos(yaw);
  float sinY = sin(yaw);
  float cosP = cos(pitch);
  float sinP = sin(pitch);

  float x1 = n.x * cosY + z0 * sinY;
  float z1 = -n.x * sinY + z0 * cosY;

  float y2 = n.y * cosP + z1 * sinP;
  float z2 = -n.y * sinP + z1 * cosP;

  float denom = max(0.5, ${HEAD_SPHERE_CAM_DIST.toFixed(4)} - z2);
  float persp = (${HEAD_SPHERE_CAM_DIST.toFixed(4)} - z0) / denom;

  return headCenter + vec2(x1, y2) * persp * safeRadius;
}

vec2 applyHairWaveWarp(vec2 uv, float tipLagX, float waveAmp, float wavePhase, float midBendRad, float crownLockV, float strandFreq) {
  float vc = clamp(uv.y, 0.0, 1.0);
  if (vc <= 0.0) {
    return vec2(0.0);
  }
  float lock = clamp(crownLockV, 0.0, 0.85);
  float flex = lock > 0.001 ? clamp((vc - lock) / (1.0 - lock), 0.0, 1.0) : vc;
  if (flex <= 0.0) {
    return vec2(0.0);
  }
  float v2 = flex * flex;
  float vPow14 = pow(flex, 1.4);
  float strandPhase = strandFreq > 0.001 ? uv.x * strandFreq : 0.0;
  float waveX = sin(wavePhase + flex * DEFORM_PI + strandPhase) * waveAmp * vPow14;
  float microStrandX = strandFreq > 0.001
    ? sin(wavePhase * 1.45 + uv.x * strandFreq * 1.7 + flex * 2.1) * waveAmp * 0.28 * v2
    : 0.0;
  float sinBend = sin(midBendRad);
  float bendX = -sinBend * 95.0 * v2;
  float dx = tipLagX * v2 + waveX + microStrandX + bendX;

  float archLiftY = -min(10.0, dx * dx * 0.008) * flex;
  float edgeTiltY = (uv.x - 0.5) * sinBend * 28.0 * v2;
  return vec2(dx, archLiftY + edgeTiltY);
}

vec2 applyRibcageBreathWarp(vec2 pos, vec2 torsoPivot, float breathDelta, float chestCenterY, float deskEdgeY) {
  float anchorY = deskEdgeY - ${RIBCAGE_DESK_MARGIN_PX.toFixed(1)};
  if (pos.y >= anchorY || breathDelta == 0.0) {
    return pos;
  }
  float deskMask = smoothstep(0.0, ${RIBCAGE_DESK_FEATHER_PX.toFixed(1)}, anchorY - pos.y);
  vec2 rel = vec2(
    (pos.x - torsoPivot.x) / ${RIBCAGE_SIGMA_X.toFixed(1)},
    (pos.y - chestCenterY) / ${RIBCAGE_SIGMA_Y.toFixed(1)}
  );
  float gauss = exp(-0.5 * dot(rel, rel));
  float weight = gauss * deskMask * breathDelta;
  return pos + vec2(rel.x * weight * ${RIBCAGE_EXPAND_X_PX.toFixed(2)}, -weight * ${RIBCAGE_LIFT_Y_PX.toFixed(2)});
}

vec2 applyArmBendWarp(vec2 uv, float bendRad, float archPx) {
  float t = 1.0 - clamp(uv.y, 0.0, 1.0);
  if (t <= 0.0) {
    return vec2(0.0);
  }
  float t2 = t * t;
  float arch = sin(t * DEFORM_PI) * archPx;
  float sinB = sin(bendRad);
  float cosB = cos(bendRad);
  float dx = sinB * 48.0 * t2 + arch;
  float dy = (1.0 - cosB) * 32.0 * t2 + (uv.x - 0.5) * sinB * 16.0 * t2 - arch * 0.22;
  return vec2(dx, dy);
}

void main() {
  vTexUv = uTexSubRect.xy + aUv * uTexSubRect.zw;
  vTexAspect = (uRect.z / max(1.0, uRect.w)) * (uTexSubRect.w / max(0.0001, uTexSubRect.z));

  vec2 localPos = uRect.xy + aUv * uRect.zw + uHeadLocalOffset;
  vLocalPos = localPos;

  vec2 warpedPos = localPos;
  if (uDeformMode == 1) {
    warpedPos = applySphericalHeadWarp(localPos, uDeformA.xy, uDeformA.z, uDeformA.w, uDeformB.x, uDeformB.y);
  } else if (uDeformMode == 2) {
    // First conform scalp/crown identically to the 3D spherical skull dome so hair grows
    // out of the head instead of sliding like a flat wig cap, then wave only the flexible tips!
    vec2 basePos = localPos;
    if (uHairSphereB.x > 0.001) {
      basePos = applySphericalHeadWarp(localPos, uHairSphereA.xy, uHairSphereA.z, uHairSphereA.w, uHairSphereB.x, uHairSphereB.y);
    }
    warpedPos = basePos + applyHairWaveWarp(aUv, uDeformA.x, uDeformA.y, uDeformA.z, uDeformA.w, uDeformB.x, uDeformB.y);
  } else if (uDeformMode == 3) {
    warpedPos = applyRibcageBreathWarp(localPos, uDeformA.xy, uDeformA.z, uDeformB.x, uDeformB.y);
  } else if (uDeformMode == 4) {
    warpedPos = localPos + applyArmBendWarp(aUv, uDeformA.x, uDeformA.y);
  }

  vec3 p3 = vec3(warpedPos, 1.0);
  vec2 canvasPos = vec2(dot(uAffineRow0, p3), dot(uAffineRow1, p3));
  vCanvasPos = canvasPos;

  vec2 ndc = vec2(
    (canvasPos.x / uCanvasSize.x) * 2.0 - 1.0,
    1.0 - (canvasPos.y / uCanvasSize.y) * 2.0
  );
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

/**
 * GLSL ES 1.00 Fragment Shader (compiles identically on both WebGL2 and WebGL1 contexts).
 *
 * Operates in premultiplied RGBA space (with `UNPACK_PREMULTIPLY_ALPHA_WEBGL = 1` and
 * `gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)`) so linear filtering and compositing onto
 * the 2D room-desk backdrop produce ZERO dark fringes.
 *
 * Features:
 * - Soft horizontal occlusion clip (`uClipMaxY`, `uClipFeather`) in logical canvas space
 * - Soft anti-aliased dual-ellipse eye socket clip (`uEyeClipEnabled`, `uLeftEye`, `uRightEye`, `uEyeRadii`)
 * - Real-time 4-tap silhouette-normal directional desk lamp rim light (`uRimParams`, `uRimColor`)
 * - Diagonal anime glasses lens glint sweep (`uGlintParams`)
 * - Optional procedural radial cheek blush (`uProceduralMode == 1`)
 */
export const FRAGMENT_SHADER_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uTex;
uniform float uAlpha;
uniform int uProceduralMode;

uniform float uClipMaxY;
uniform float uClipFeather;

uniform int uEyeClipEnabled;
uniform vec2 uLeftEye;
uniform vec2 uRightEye;
uniform vec2 uEyeRadii;

uniform vec4 uRimParams;
uniform vec3 uRimColor;

uniform vec4 uGlintParams;

varying vec2 vTexUv;
varying vec2 vCanvasPos;
varying vec2 vLocalPos;
varying float vTexAspect;

void main() {
  vec4 color;
  if (uProceduralMode == 1) {
    vec2 d = (vTexUv - vec2(0.5)) * 2.0;
    float r = length(d);
    float falloff = 0.0;
    if (r < 0.6) {
      falloff = mix(1.0, 0.42, r / 0.6);
    } else if (r < 1.0) {
      falloff = mix(0.42, 0.0, (r - 0.6) / 0.4);
    }
    float a = falloff * uAlpha;
    vec3 blushRgb = vec3(0.95686, 0.51765, 0.49412);
    color = vec4(blushRgb * a, a);
  } else if (uProceduralMode == 2) {
    // Soft feathered bangs cast shadow onto forehead skin (curved arch with gentle wispy notches)
    float u = vTexUv.x;
    float v = vTexUv.y;
    float dx = (u - 0.5) * 2.0;
    float archEdge = 1.0 - smoothstep(0.58, 1.0, abs(dx));
    // Arch slightly higher in center, hugging brow temples softly
    float archOffset = dx * dx * 0.16;
    float wisp = sin(u * 25.1327) * 0.075 + sin(u * 40.8407 + 1.2) * 0.045;
    float vShifted = v - archOffset;
    float topFade = smoothstep(0.0, 0.24, vShifted);
    float bottomFade = 1.0 - smoothstep(0.52 + wisp, 0.94 + wisp, vShifted);
    float a = archEdge * topFade * bottomFade * uAlpha;
    vec3 shadowRgb = vec3(0.24, 0.16, 0.16);
    color = vec4(shadowRgb * a, a);
  } else {
    color = texture2D(uTex, vTexUv) * uAlpha;
  }

  // Soft horizontal occlusion clip (desk back edge for back hair, wrist mask for doze side hair)
  if (uClipFeather > 0.001) {
    float clipMask = 1.0 - smoothstep(uClipMaxY - uClipFeather, uClipMaxY, vCanvasPos.y);
    color *= clipMask;
  } else if (vCanvasPos.y > uClipMaxY) {
    color *= 0.0;
  }

  // Soft dual-ellipse eye socket clip with 1.5px anti-aliased edge feathering
  if (uEyeClipEnabled == 1) {
    vec2 safeRadii = max(uEyeRadii, vec2(1.0));
    float distL = length((vLocalPos - uLeftEye) / safeRadii);
    float distR = length((vLocalPos - uRightEye) / safeRadii);
    float minDist = min(distL, distR);
    float avgR = max(1.0, 0.5 * (safeRadii.x + safeRadii.y));
    float feather = 1.5 / avgR;
    float eyeMask = 1.0 - smoothstep(1.0 - feather, 1.0 + feather * 0.25, minDist);
    color *= eyeMask;
  }

  // Real-time directional desk lamp rim light along lamp-facing silhouette edges only
  if (uProceduralMode == 0 && uRimParams.z > 0.001 && color.a > 0.01) {
    float stepX = uRimParams.w;
    float stepY = stepX * vTexAspect;
    float aR = texture2D(uTex, clamp(vTexUv + vec2(stepX, 0.0), vec2(0.0), vec2(1.0))).a;
    float aL = texture2D(uTex, clamp(vTexUv - vec2(stepX, 0.0), vec2(0.0), vec2(1.0))).a;
    float aD = texture2D(uTex, clamp(vTexUv + vec2(0.0, stepY), vec2(0.0), vec2(1.0))).a;
    float aU = texture2D(uTex, clamp(vTexUv - vec2(0.0, stepY), vec2(0.0), vec2(1.0))).a;

    // Alpha gradient points inward; negate for outward silhouette normal
    vec2 inwardGrad = vec2(aR - aL, aD - aU);
    float edgeMag = length(inwardGrad);
    if (edgeMag > 0.05) {
      vec2 outwardNormal = -inwardGrad / edgeMag;
      vec2 toLamp = uRimParams.xy - vCanvasPos;
      float lampDist = max(1.0, length(toLamp));
      vec2 dirToLamp = toLamp / lampDist;
      float facing = max(0.0, dot(outwardNormal, dirToLamp));
      float edgeFactor = smoothstep(0.08, 0.78, edgeMag);
      float distFalloff = clamp(1.15 - lampDist / 980.0, 0.35, 1.0);
      float rim = edgeFactor * facing * facing * distFalloff * uRimParams.z;
      color.rgb = min(vec3(color.a), color.rgb + uRimColor * rim * color.a);
    }
  }

  // Diagonal anime specular lens glint sweep restricted to glasses lenses & nose bridge
  if (uGlintParams.y > 0.001) {
    vec2 lensRadii = max(uEyeRadii, vec2(1.0));
    float distL = length((vLocalPos - uLeftEye) / lensRadii);
    float distR = length((vLocalPos - uRightEye) / lensRadii);
    float lensMaskL = 1.0 - smoothstep(0.92, 1.02, distL);
    float lensMaskR = 1.0 - smoothstep(0.92, 1.02, distR);

    float sweep = (uGlintParams.x * 2.0 - 1.0) * (lensRadii.x + 14.0);
    vec2 relL = vec2(vLocalPos.x - (uLeftEye.x + sweep), vLocalPos.y - uLeftEye.y);
    vec2 relR = vec2(vLocalPos.x - (uRightEye.x + sweep), vLocalPos.y - uRightEye.y);
    float diagL = relL.x * 0.89605 + relL.y * 0.44395;
    float diagR = relR.x * 0.89605 + relR.y * 0.44395;

    float streakL = exp(-(diagL * diagL) / 48.0) * lensMaskL;
    float streakR = exp(-(diagR * diagR) / 48.0) * lensMaskR;
    float fineL = exp(-((diagL - 9.0) * (diagL - 9.0)) / 9.0) * 0.45 * lensMaskL;
    float fineR = exp(-((diagR - 9.0) * (diagR - 9.0)) / 9.0) * 0.45 * lensMaskR;

    // Subtle metallic bridge twinkle centered on uGlintParams.zw when sweep peaks mid-gesture
    vec2 relBridge = vLocalPos - uGlintParams.zw;
    float bridgeDist2 = dot(relBridge, relBridge);
    float bridgeEnv = sin(clamp(uGlintParams.x, 0.0, 1.0) * 3.14159265);
    float bridgeTwinkle = exp(-bridgeDist2 / 84.0) * bridgeEnv * 0.35 * step(0.12, color.a);

    float glint = clamp(
      (max(streakL, streakR) + max(fineL, fineR) + bridgeTwinkle) * uGlintParams.y,
      0.0,
      0.95
    );

    if (glint > 0.001) {
      vec3 glintColor = vec3(1.0, 0.988, 0.957);
      vec3 glintPremul = glintColor * glint;
      color.rgb = color.rgb + glintPremul * (1.0 - color.rgb);
      color.a = color.a + glint * (1.0 - color.a);
      color.rgb = min(color.rgb, vec3(color.a));
    }
  }

  gl_FragColor = color;
}
`;
