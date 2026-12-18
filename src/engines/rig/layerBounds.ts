/**
 * Exact non-transparent bounding boxes (+2px safety margin, clamped to 1344x756)
 * for 2.5D rig layers whose transparent empty space exceeds 10% of the canvas.
 *
 * Measured across all 65 production layers:
 * - Xiaoyu (34 files): 138.2 MB full RGBA -> 14.5 MB trimmed (-89.5% pixels/RAM)
 * - Eri (31 files):    126.0 MB full RGBA -> 13.5 MB trimmed (-89.3% pixels/RAM)
 *
 * Drawing each layer at exact (x, y, w, h) preserves 0px registration invariance
 * while eliminating ~89% of redundant transparent fragment overdraw & GPU texture memory.
 */
export interface RigLayerBound {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export const RIG_LAYER_BOUNDS: Readonly<Record<string, RigLayerBound>> = {
  // Xiaoyu pack (/art/rig/)
  '/art/rig/acc-glasses.webp': { x: 583, y: 243, w: 177, h: 52 },
  '/art/rig/arm-focus-pen.webp': { x: 447, y: 561, w: 196, h: 137 },
  '/art/rig/body-break.webp': { x: 442, y: 327, w: 461, h: 367 },
  '/art/rig/body-doze.webp': { x: 466, y: 327, w: 437, h: 379 },
  '/art/rig/body-focus-base.webp': { x: 442, y: 327, w: 462, h: 373 },
  '/art/rig/body-focus.webp': { x: 442, y: 327, w: 462, h: 373 },
  '/art/rig/body-idle.webp': { x: 444, y: 328, w: 458, h: 372 },
  '/art/rig/eyes-irises.webp': { x: 619, y: 259, w: 106, h: 29 },
  '/art/rig/hair-bun-back.webp': { x: 566, y: 74, w: 214, h: 217 },
  '/art/rig/hair-bun-bangs.webp': { x: 558, y: 115, w: 216, h: 190 },
  '/art/rig/hair-bun-side-l.webp': { x: 577, y: 185, w: 42, h: 194 },
  '/art/rig/hair-bun-side-r.webp': { x: 725, y: 185, w: 41, h: 194 },
  '/art/rig/hair-long-back.webp': { x: 489, y: 115, w: 365, h: 553 },
  '/art/rig/hair-long-bangs.webp': { x: 570, y: 117, w: 204, h: 238 },
  '/art/rig/hair-long-side-l.webp': { x: 561, y: 144, w: 76, h: 403 },
  '/art/rig/hair-long-side-r.webp': { x: 706, y: 143, w: 71, h: 403 },
  '/art/rig/hand-doze-front.webp': { x: 549, y: 270, w: 84, h: 95 },
  '/art/rig/head-base.webp': { x: 570, y: 115, w: 204, h: 253 },
  '/art/rig/head-eye-rim.webp': { x: 596, y: 247, w: 152, h: 51 },
  '/art/rig/head-sclera.webp': { x: 570, y: 115, w: 204, h: 253 },
  '/art/rig/lamp-off.webp': { x: 151, y: 362, w: 210, h: 349 },
  '/art/rig/lamp-on.webp': { x: 151, y: 362, w: 211, h: 349 },
  '/art/rig/mug-desk.webp': { x: 926, y: 605, w: 122, h: 109 },
  '/art/rig/patch-eye-closed.webp': { x: 595, y: 244, w: 153, h: 57 },
  '/art/rig/patch-eye-half.webp': { x: 602, y: 247, w: 140, h: 41 },
  '/art/rig/patch-eye-happy.webp': { x: 595, y: 244, w: 153, h: 57 },
  '/art/rig/patch-eye-think.webp': { x: 602, y: 223, w: 140, h: 65 },
  '/art/rig/patch-mouth-flat.webp': { x: 642, y: 309, w: 59, h: 37 },
  '/art/rig/patch-mouth-happy.webp': { x: 642, y: 309, w: 59, h: 37 },
  '/art/rig/patch-mouth-mid.webp': { x: 643, y: 311, w: 57, h: 31 },
  '/art/rig/patch-mouth-surprised.webp': { x: 642, y: 309, w: 59, h: 37 },
  '/art/rig/patch-mouth-talk.webp': { x: 642, y: 309, w: 59, h: 37 },

  // Eri pack (/art/packs/eri/)
  '/art/packs/eri/acc-glasses.webp': { x: 592, y: 218, w: 160, h: 51 },
  '/art/packs/eri/arm-adjust-glasses.webp': { x: 439, y: 237, w: 228, h: 400 },
  '/art/packs/eri/arm-focus-pen.webp': { x: 517, y: 596, w: 133, h: 84 },
  '/art/packs/eri/arm-idle-right.webp': { x: 388, y: 535, w: 144, h: 138 },
  '/art/packs/eri/body-break.webp': { x: 435, y: 293, w: 473, h: 366 },
  '/art/packs/eri/body-doze.webp': { x: 477, y: 295, w: 431, h: 367 },
  '/art/packs/eri/body-focus-base.webp': { x: 435, y: 293, w: 474, h: 386 },
  '/art/packs/eri/body-focus.webp': { x: 435, y: 293, w: 474, h: 387 },
  '/art/packs/eri/body-idle-base.webp': { x: 439, y: 293, w: 470, h: 369 },
  '/art/packs/eri/body-idle.webp': { x: 388, y: 293, w: 521, h: 380 },
  '/art/packs/eri/eyes-irises.webp': { x: 620, y: 230, w: 106, h: 20 },
  '/art/packs/eri/hair-short-back.webp': { x: 557, y: 99, w: 240, h: 274 },
  '/art/packs/eri/hair-short-bangs.webp': { x: 539, y: 84, w: 258, h: 206 },
  '/art/packs/eri/hand-doze-front.webp': { x: 552, y: 233, w: 82, h: 110 },
  '/art/packs/eri/head-base.webp': { x: 583, y: 98, w: 179, h: 239 },
  '/art/packs/eri/head-eye-rim.webp': { x: 604, y: 220, w: 136, h: 39 },
  '/art/packs/eri/head-sclera.webp': { x: 583, y: 98, w: 178, h: 239 },
  '/art/packs/eri/lamp-off.webp': { x: 1096, y: 482, w: 176, h: 198 },
  '/art/packs/eri/lamp-on.webp': { x: 1096, y: 482, w: 176, h: 198 },
  '/art/packs/eri/mug-desk.webp': { x: 940, y: 599, w: 120, h: 108 },
  '/art/packs/eri/patch-eye-closed.webp': { x: 600, y: 216, w: 144, h: 45 },
  '/art/packs/eri/patch-eye-cool.webp': { x: 606, y: 203, w: 132, h: 55 },
  '/art/packs/eri/patch-eye-half.webp': { x: 606, y: 219, w: 132, h: 39 },
  '/art/packs/eri/patch-eye-happy.webp': { x: 600, y: 216, w: 144, h: 45 },
  '/art/packs/eri/patch-eye-think.webp': { x: 606, y: 203, w: 132, h: 55 },
  '/art/packs/eri/patch-mouth-flat.webp': { x: 645, y: 283, w: 55, h: 36 },
  '/art/packs/eri/patch-mouth-happy.webp': { x: 645, y: 283, w: 55, h: 36 },
  '/art/packs/eri/patch-mouth-mid.webp': { x: 646, y: 284, w: 53, h: 35 },
  '/art/packs/eri/patch-mouth-smirk.webp': { x: 645, y: 283, w: 55, h: 36 },
  '/art/packs/eri/patch-mouth-surprised.webp': { x: 646, y: 283, w: 53, h: 36 },
  '/art/packs/eri/patch-mouth-talk.webp': { x: 645, y: 283, w: 54, h: 36 },
};
