export interface RadialStop {
  offset: number;
  color: string;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

function createOffscreenCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * Returns a cached pre-rendered circular radial gradient sprite canvas.
 * Eliminates per-frame `ctx.createRadialGradient()` + string allocations in hot rAF loops.
 * Returns `null` safely in headless/jsdom environments where 2D offscreen contexts are absent.
 */
export function getRadialSprite(
  cacheKey: string,
  size: number,
  stops: readonly RadialStop[],
): HTMLCanvasElement | null {
  const existing = spriteCache.get(cacheKey);
  if (existing) return existing;

  const created = createOffscreenCanvas(size, size);
  if (!created) return null;

  const { canvas, ctx } = created;
  const r = size * 0.5;
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const stop of stops) {
    grad.addColorStop(stop.offset, stop.color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  spriteCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Returns a cached asymmetric radial gradient sprite (e.g. desk lamp directional glow cone).
 */
export function getAsymmetricRadialSprite(
  cacheKey: string,
  size: number,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
  stops: readonly RadialStop[],
): HTMLCanvasElement | null {
  const existing = spriteCache.get(cacheKey);
  if (existing) return existing;

  const created = createOffscreenCanvas(size, size);
  if (!created) return null;

  const { canvas, ctx } = created;
  const grad = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const stop of stops) {
    grad.addColorStop(stop.offset, stop.color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  spriteCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Checks whether a target CanvasRenderingContext2D is backed by a real browser canvas
 * (returns false for lightweight jsdom/Vitest tracking-context mocks).
 */
export function isRealCanvasContext(ctx: CanvasRenderingContext2D): boolean {
  if (typeof HTMLCanvasElement === 'undefined') return false;
  const canvas = (ctx as { canvas?: unknown }).canvas;
  return canvas instanceof HTMLCanvasElement;
}
