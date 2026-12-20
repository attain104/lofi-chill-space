import { memo, useEffect, useRef } from 'react';
import type { BuiltinBackgroundId } from '../types';
import { getRadialSprite } from '../utils/canvasSprites';
import { getPowerState, subscribePowerState } from '../utils/powerMode';
import { getVisibilityState, subscribeVisibility } from '../utils/visibility';

const MIST_CLOUD_SEA_STOPS = [
  { offset: 0, color: 'rgba(255, 224, 204, 1)' },
  { offset: 0.55, color: 'rgba(248, 198, 188, 0.48)' },
  { offset: 1, color: 'rgba(248, 245, 235, 0)' },
] as const;

const MIST_BAY_STOPS = [
  { offset: 0, color: 'rgba(232, 246, 255, 1)' },
  { offset: 0.55, color: 'rgba(224, 242, 255, 0.45)' },
  { offset: 1, color: 'rgba(248, 245, 235, 0)' },
] as const;

const MIST_HILLS_STOPS = [
  { offset: 0, color: 'rgba(255, 252, 244, 1)' },
  { offset: 0.55, color: 'rgba(248, 245, 235, 0.45)' },
  { offset: 1, color: 'rgba(248, 245, 235, 0)' },
] as const;

const BEACON_RED_STOPS = [
  { offset: 0, color: 'rgba(255, 92, 82, 0.72)' },
  { offset: 0.4, color: 'rgba(255, 76, 68, 0.28)' },
  { offset: 1, color: 'rgba(255, 76, 68, 0)' },
] as const;

const SNOW_BOKEH_STOPS = [
  { offset: 0, color: 'rgba(245, 250, 255, 0.9)' },
  { offset: 1, color: 'rgba(245, 250, 255, 0)' },
] as const;

const FIREFLY_HALO_STOPS = [
  { offset: 0, color: 'rgba(255, 240, 168, 1)' },
  { offset: 1, color: 'rgba(255, 240, 168, 0)' },
] as const;

interface AmbientParticlesCanvasProps {
  sceneId: BuiltinBackgroundId;
  interactive: boolean;
  accentColor: string;
  opacity: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  spin: number;
  depth: number;
  tint: string;
  kind?: 'default' | 'drizzle' | 'maple';
}

interface GlassDrop {
  x: number;
  y: number;
  r: number;
  vy: number;
  sliding: boolean;
  waitTimer: number;
  wobblePhase: number;
  trail: Array<{ x: number; y: number; r: number; alpha: number }>;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  tint: string;
}

interface MistBand {
  x: number;
  yRatio: number;
  rx: number;
  ry: number;
  speed: number;
  alpha: number;
}

interface WaterRipple {
  xRatio: number;
  yRatio: number;
  width: number;
  phase: number;
  speed: number;
  tint?: string;
}

interface BurstRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

export const AmbientParticlesCanvas = memo(function AmbientParticlesCanvas({
  sceneId,
  interactive,
  accentColor,
  opacity,
}: AmbientParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ interactive, accentColor, opacity });
  propsRef.current = { interactive, accentColor, opacity };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sceneId === 'none') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let lowPower = getPowerState().lowPower;
    // Soft background particles look crisp at <=1.25 DPR (or <=1.0 in low-power eco mode),
    // cutting 4K/HiDPI fillrate by 2.5x–4x while preserving smooth ambient atmosphere.
    const resolveDpr = () => Math.min(window.devicePixelRatio || 1, lowPower ? 1.0 : 1.25);

    const resize = () => {
      const dpr = resolveDpr();
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let resizeRafId = 0;
    const onResize = () => {
      if (resizeRafId !== 0) return;
      resizeRafId = window.requestAnimationFrame(() => {
        resizeRafId = 0;
        resize();
      });
    };

    const isRainScene = sceneId === 'window-rain' || sceneId === 'urban-neon-rain';
    const isMapleRainScene = sceneId === 'autumn-maple-rain';
    const hasGlassDrops = isRainScene || isMapleRainScene;
    const isSnowScene = sceneId === 'hearth-cabin' || sceneId === 'midnight-snow-tower';
    const isMistScene =
      sceneId === 'misty-hills' || sceneId === 'dawn-metro-bay' || sceneId === 'dawn-cloud-sea';
    const isWaterScene =
      sceneId === 'starlit-horizon' ||
      sceneId === 'dawn-metro-bay' ||
      sceneId === 'blue-hour-harbor';
    const isFireworksScene = sceneId === 'summer-fireworks-town';
    const isFilmSkylineScene = sceneId === 'midnight-film-skyline';

    const count =
      sceneId === 'urban-neon-rain'
        ? 94
        : sceneId === 'window-rain'
          ? 88
          : isMapleRainScene
            ? 84
            : sceneId === 'sakura-dusk'
              ? 56
              : isSnowScene
                ? 68
                : sceneId === 'starlit-horizon'
                  ? 60
                  : isFireworksScene
                    ? 40
                    : isFilmSkylineScene
                      ? 52
                      : sceneId === 'dawn-cloud-sea'
                        ? 48
                        : sceneId === 'blue-hour-harbor'
                          ? 34
                          : sceneId === 'cinema-dusk-rooftop'
                            ? 42
                            : 46;

    const sakuraTints = ['#ffdbe4', '#f9becd', '#ffe9ee', '#f3a7bb'];
    const starTints = ['#eef4fc', '#ffe9c7', '#cadcff', '#ffffff'];
    const urbanRainTints = ['#a8d4f0', '#b8d8f4', '#ffd79a', '#a8d4f0', '#e8b6dc'];
    const duskCinemaTints = ['#ffe8bd', '#ffd1a3', '#fff4db', '#f7b999'];
    const fireflyTints = ['#ffe89e', '#f5f2a6', '#ffd28e', '#fff5c8'];
    const fireworkBurstTints = ['#ffd796', '#ffb49a', '#ffe8b8', '#a8e4ff', '#ffc4d6'];
    const mapleTints = ['#d94d3a', '#e66e3d', '#c73a32', '#eba04d', '#d15a38'];
    const harborMoteTints = ['#b8d8ff', '#ffe2b0', '#96c2f5', '#dcecff'];
    const filmDustTints = ['#ffe6b8', '#f6cfa0', '#fff2d6', '#e6b882'];
    const dawnCloudTints = ['#ffe4cf', '#ffd2c4', '#fff2dc', '#f7c4ba'];

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const depth = 0.4 + Math.random() * 0.8;
      if (isRainScene) {
        const isUrban = sceneId === 'urban-neon-rain';
        return {
          x: Math.random() * (width + 180),
          y: Math.random() * height,
          vx: (-1.6 - Math.random() * 1.1) * depth,
          vy: (7.5 + Math.random() * 5.5) * depth,
          size: (16 + Math.random() * 24) * depth,
          alpha: (isUrban ? 0.16 : 0.14) + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: isUrban
            ? (urbanRainTints[idx % urbanRainTints.length] ?? '#a8d4f0')
            : '#b8d0e4',
        };
      }
      if (isMapleRainScene) {
        // Mix of fine autumn drizzle (56) and drifting crimson maple leaves (28)
        const isMaple = idx < 28;
        if (isMaple) {
          return {
            x: Math.random() * width,
            y: Math.random() * height,
            vx: 0.35 + Math.random() * 0.5,
            vy: 0.52 + Math.random() * 0.55,
            size: 4.5 + Math.random() * 4.2,
            alpha: 0.58 + Math.random() * 0.34,
            phase: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 1.9,
            depth,
            tint: mapleTints[idx % mapleTints.length] ?? '#d94d3a',
            kind: 'maple',
          };
        }
        return {
          x: Math.random() * (width + 160),
          y: Math.random() * height,
          vx: (-1.2 - Math.random() * 0.8) * depth,
          vy: (6.2 + Math.random() * 4.5) * depth,
          size: (13 + Math.random() * 18) * depth,
          alpha: 0.12 + Math.random() * 0.18,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: idx % 5 === 0 ? '#f4cfa6' : '#c2d3e2',
          kind: 'drizzle',
        };
      }
      if (sceneId === 'sakura-dusk') {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: 0.35 + Math.random() * 0.55,
          vy: 0.45 + Math.random() * 0.55,
          size: 3.2 + Math.random() * 3.8,
          alpha: 0.48 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 2.2,
          depth,
          tint: sakuraTints[idx % sakuraTints.length] ?? '#ffdbe4',
        };
      }
      if (isSnowScene) {
        const isForegroundBokeh = idx < 12;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.4,
          vy: isForegroundBokeh ? 0.9 + Math.random() * 0.7 : 0.38 + Math.random() * 0.55,
          size: isForegroundBokeh ? 4.2 + Math.random() * 3.2 : 1.5 + Math.random() * 2.4,
          alpha: isForegroundBokeh ? 0.22 + Math.random() * 0.18 : 0.38 + Math.random() * 0.42,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: sceneId === 'midnight-snow-tower' ? '#e8f1ff' : '#f2f6fc',
        };
      }
      if (isFireworksScene) {
        return {
          x: Math.random() * width,
          y: height * (0.35 + Math.random() * 0.62),
          vx: (Math.random() - 0.5) * 0.4,
          vy: -0.18 - Math.random() * 0.26,
          size: 1.8 + Math.random() * 2.4,
          alpha: 0.35 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: fireflyTints[idx % fireflyTints.length] ?? '#ffe89e',
        };
      }
      if (isFilmSkylineScene) {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: 0.08 + (Math.random() - 0.5) * 0.28,
          vy: -0.06 - Math.random() * 0.16,
          size: 1.3 + Math.random() * 2.4,
          alpha: 0.22 + Math.random() * 0.42,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: filmDustTints[idx % filmDustTints.length] ?? '#ffe6b8',
        };
      }
      if (sceneId === 'dawn-cloud-sea') {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: 0.12 + (Math.random() - 0.5) * 0.25,
          vy: -0.15 - Math.random() * 0.25,
          size: 1.8 + Math.random() * 3.0,
          alpha: 0.26 + Math.random() * 0.44,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: dawnCloudTints[idx % dawnCloudTints.length] ?? '#ffe4cf',
        };
      }
      if (sceneId === 'blue-hour-harbor') {
        return {
          x: Math.random() * width,
          y: Math.random() * height * 0.72,
          vx: 0.18 + (Math.random() - 0.5) * 0.25,
          vy: -0.08 - Math.random() * 0.16,
          size: 1.3 + Math.random() * 2.0,
          alpha: 0.25 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: harborMoteTints[idx % harborMoteTints.length] ?? '#b8d8ff',
        };
      }
      return {
        x: Math.random() * width,
        y:
          sceneId === 'starlit-horizon'
            ? Math.random() * (height * 0.58)
            : Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy:
          sceneId === 'bamboo-courtyard'
            ? 0.28 + Math.random() * 0.42
            : -0.14 - Math.random() * 0.24,
        size:
          sceneId === 'starlit-horizon'
            ? 1.1 + Math.random() * 2.1
            : sceneId === 'cinema-dusk-rooftop'
              ? 1.6 + Math.random() * 2.5
              : 2.2 + Math.random() * 3.4,
        alpha: 0.28 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.6,
        depth,
        tint:
          sceneId === 'starlit-horizon'
            ? (starTints[idx % starTints.length] ?? '#eef4fc')
            : sceneId === 'cinema-dusk-rooftop'
              ? (duskCinemaTints[idx % duskCinemaTints.length] ?? '#ffe8bd')
              : sceneId === 'dawn-metro-bay'
                ? '#e6f5ff'
                : '#88b384',
      };
    });

    // Windowpane glass droplets for rain scenes (window-rain, urban-neon-rain, autumn-maple-rain)
    const glassDrops: GlassDrop[] = hasGlassDrops
      ? Array.from(
          { length: sceneId === 'urban-neon-rain' ? 24 : isMapleRainScene ? 16 : 22 },
          () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 2 + Math.random() * 2.6,
            vy: 0,
            sliding: Math.random() < 0.35,
            waitTimer: 2 + Math.random() * 7,
            wobblePhase: Math.random() * Math.PI * 2,
            trail: [],
          }),
        )
      : [];

    // Valley / harbor / cloud-sea mist bands
    const mistBands: MistBand[] = isMistScene
      ? sceneId === 'dawn-cloud-sea'
        ? [
            { x: width * 0.18, yRatio: 0.66, rx: 480, ry: 72, speed: 0.24, alpha: 0.2 },
            { x: width * 0.68, yRatio: 0.72, rx: 520, ry: 78, speed: -0.18, alpha: 0.17 },
            { x: width * 0.42, yRatio: 0.58, rx: 380, ry: 56, speed: 0.15, alpha: 0.14 },
          ]
        : sceneId === 'dawn-metro-bay'
          ? [
              { x: width * 0.25, yRatio: 0.62, rx: 420, ry: 46, speed: 0.2, alpha: 0.13 },
              { x: width * 0.72, yRatio: 0.68, rx: 460, ry: 52, speed: -0.15, alpha: 0.11 },
            ]
          : [
              { x: width * 0.2, yRatio: 0.54, rx: 380, ry: 58, speed: 0.22, alpha: 0.16 },
              { x: width * 0.72, yRatio: 0.62, rx: 440, ry: 68, speed: -0.17, alpha: 0.14 },
              { x: width * 0.45, yRatio: 0.47, rx: 320, ry: 48, speed: 0.14, alpha: 0.12 },
            ]
      : [];

    // Water shimmers (starlit-horizon, dawn-metro-bay, blue-hour-harbor)
    const waterRipples: WaterRipple[] = isWaterScene
      ? Array.from(
          { length: sceneId === 'blue-hour-harbor' ? 34 : sceneId === 'dawn-metro-bay' ? 28 : 26 },
          (_, idx) => ({
            xRatio: 0.08 + Math.random() * 0.84,
            yRatio:
              sceneId === 'blue-hour-harbor'
                ? 0.56 + Math.random() * 0.34
                : sceneId === 'dawn-metro-bay'
                  ? 0.58 + Math.random() * 0.26
                  : 0.63 + Math.random() * 0.26,
            width: 14 + Math.random() * 38,
            phase: Math.random() * Math.PI * 2,
            speed: 1.0 + Math.random() * 1.4,
            tint:
              sceneId === 'blue-hour-harbor'
                ? idx % 3 === 0
                  ? '#ffd89e'
                  : '#9dc6ff'
                : undefined,
          }),
        )
      : [];

    const shootingStars: ShootingStar[] = [];
    let nextMeteorTimer = 3.5 + Math.random() * 5;

    const fireworkSparks: FireworkSpark[] = [];
    let nextFireworkTimer = 1.4 + Math.random() * 2.2;

    const ripples: BurstRipple[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const onPointerMove = (e: PointerEvent) => {
      if (!propsRef.current.interactive) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!propsRef.current.interactive) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('button, input, textarea, select, [role="dialog"]')) {
        return;
      }
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        r: 6,
        maxR: 135,
        alpha: 0.48,
      });
      for (const p of particles) {
        if (p.kind === 'drizzle') continue;
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 170) {
          const force = (1 - dist / 170) * 2.2;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    const mistSprite = isMistScene
      ? getRadialSprite(
          sceneId === 'dawn-cloud-sea'
            ? 'particle-mist-cloudsea'
            : sceneId === 'dawn-metro-bay'
              ? 'particle-mist-bay'
              : 'particle-mist-hills',
          128,
          sceneId === 'dawn-cloud-sea'
            ? MIST_CLOUD_SEA_STOPS
            : sceneId === 'dawn-metro-bay'
              ? MIST_BAY_STOPS
              : MIST_HILLS_STOPS,
        )
      : null;
    const beaconSprite =
      sceneId === 'midnight-snow-tower' || isFilmSkylineScene
        ? getRadialSprite('particle-beacon-red', 48, BEACON_RED_STOPS)
        : null;
    const snowBokehSprite = isSnowScene
      ? getRadialSprite('particle-snow-bokeh', 32, SNOW_BOKEH_STOPS)
      : null;
    const fireflyHaloSprite = isFireworksScene
      ? getRadialSprite('particle-firefly-halo', 48, FIREFLY_HALO_STOPS)
      : null;

    let rafId = 0;
    let disposed = false;
    let visState = getVisibilityState();
    let lastFrameTs = performance.now();
    let tick = 0;

    const scheduleNext = () => {
      if (disposed || visState.hidden || rafId !== 0) return;
      rafId = window.requestAnimationFrame(frame);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const frame = (now: number) => {
      rafId = 0;
      if (disposed || visState.hidden) return;

      // Adaptive cadence:
      // - Low-power eco mode: 18fps focused / 12fps unfocused
      // - Normal mode: 45fps rain streaks, 30fps calm mist/snow/stars/petals, 20fps unfocused
      const targetIntervalMs = lowPower
        ? !visState.focused
          ? 82
          : 54
        : !visState.focused
          ? 48
          : isRainScene || isMapleRainScene
            ? 21.5
            : 32;
      const elapsedMs = now - lastFrameTs;
      if (elapsedMs < targetIntervalMs) {
        scheduleNext();
        return;
      }

      const dt = Math.min(0.05, Math.max(0.008, elapsedMs / 1000));
      const stepScale = dt * 60;
      lastFrameTs = now;
      tick += dt;

      const { interactive: isInteractive, accentColor: liveAccent, opacity: liveOpacity } =
        propsRef.current;

      ctx.clearRect(0, 0, width, height);

      // 1. Valley / harbor / dawn cloud-sea mist ribbons
      if (isMistScene) {
        const isBay = sceneId === 'dawn-metro-bay';
        const isCloudSea = sceneId === 'dawn-cloud-sea';
        for (const mb of mistBands) {
          mb.x += mb.speed * stepScale;
          if (mb.x - mb.rx > width) mb.x = -mb.rx;
          if (mb.x + mb.rx < 0) mb.x = width + mb.rx;
          const cy = height * mb.yRatio + Math.sin(tick * 0.4 + mb.yRatio * 10) * 6;
          if (mistSprite) {
            ctx.globalAlpha = mb.alpha * liveOpacity;
            ctx.drawImage(mistSprite, mb.x - mb.rx, cy - mb.ry, mb.rx * 2, mb.ry * 2);
          } else {
            ctx.save();
            ctx.translate(mb.x, cy);
            ctx.scale(1, mb.ry / mb.rx);
            const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, mb.rx);
            grad.addColorStop(
              0,
              isCloudSea
                ? `rgba(255, 224, 204, ${mb.alpha * liveOpacity})`
                : isBay
                  ? `rgba(232, 246, 255, ${mb.alpha * liveOpacity})`
                  : `rgba(255, 252, 244, ${mb.alpha * liveOpacity})`,
            );
            grad.addColorStop(
              0.55,
              isCloudSea
                ? `rgba(248, 198, 188, ${mb.alpha * 0.48 * liveOpacity})`
                : isBay
                  ? `rgba(224, 242, 255, ${mb.alpha * 0.45 * liveOpacity})`
                  : `rgba(248, 245, 235, ${mb.alpha * 0.45 * liveOpacity})`,
            );
            grad.addColorStop(1, 'rgba(248, 245, 235, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, mb.rx, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // 2. Water shimmers (starlit-horizon, dawn-metro-bay, blue-hour-harbor)
      if (isWaterScene) {
        ctx.lineCap = 'round';
        const defaultWaterTint = sceneId === 'dawn-metro-bay' ? '#fff4d6' : '#dce9fb';
        for (const wr of waterRipples) {
          const glow = 0.5 + 0.5 * Math.sin(tick * wr.speed + wr.phase);
          if (glow < 0.2) continue;
          const rx = width * wr.xRatio + Math.sin(tick * 0.6 + wr.phase) * 5;
          const ry = height * wr.yRatio;
          ctx.globalAlpha =
            glow *
            (sceneId === 'blue-hour-harbor' ? 0.34 : sceneId === 'dawn-metro-bay' ? 0.3 : 0.26) *
            liveOpacity;
          ctx.strokeStyle = wr.tint ?? defaultWaterTint;
          ctx.lineWidth = sceneId === 'blue-hour-harbor' ? 1.4 : 1.2;
          ctx.beginPath();
          ctx.moveTo(rx - wr.width * 0.5 * glow, ry);
          ctx.lineTo(rx + wr.width * 0.5 * glow, ry);
          ctx.stroke();
        }
      }

      if (sceneId === 'starlit-horizon') {
        nextMeteorTimer -= dt;
        if (nextMeteorTimer <= 0) {
          nextMeteorTimer = 7.5 + Math.random() * 8.5;
          const startX = width * (0.22 + Math.random() * 0.62);
          const startY = height * (0.06 + Math.random() * 0.22);
          shootingStars.push({
            x: startX,
            y: startY,
            vx: -7.5 - Math.random() * 3.5,
            vy: 3.4 + Math.random() * 2.2,
            life: 0,
            maxLife: 0.72 + Math.random() * 0.3,
            length: 75 + Math.random() * 45,
          });
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
          const ms = shootingStars[i];
          if (!ms) continue;
          ms.life += dt;
          ms.x += ms.vx * stepScale;
          ms.y += ms.vy * stepScale;
          if (ms.life >= ms.maxLife) {
            shootingStars.splice(i, 1);
            continue;
          }
          const lifeRatio = ms.life / ms.maxLife;
          const fade = Math.sin(lifeRatio * Math.PI);
          const norm = Math.hypot(ms.vx, ms.vy) || 1;
          const tx = ms.x - (ms.vx / norm) * ms.length;
          const ty = ms.y - (ms.vy / norm) * ms.length;
          const grad = ctx.createLinearGradient(ms.x, ms.y, tx, ty);
          grad.addColorStop(0, `rgba(255, 252, 240, ${0.88 * fade * liveOpacity})`);
          grad.addColorStop(0.35, `rgba(210, 228, 255, ${0.42 * fade * liveOpacity})`);
          grad.addColorStop(1, 'rgba(210, 228, 255, 0)');
          ctx.globalAlpha = 1;
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ms.x, ms.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }

        if (isInteractive && pointer.active) {
          ctx.strokeStyle = 'rgba(220, 232, 250, 0.2)';
          ctx.lineWidth = 0.8;
          for (const p of particles) {
            const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y);
            if (dist < 140) {
              ctx.globalAlpha = (1 - dist / 140) * 0.4 * liveOpacity;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(pointer.x, pointer.y);
              ctx.stroke();
            }
          }
        }
      }

      // 2a. Gentle distant firework blooms (summer-fireworks-town)
      if (isFireworksScene) {
        nextFireworkTimer -= dt;
        if (nextFireworkTimer <= 0) {
          nextFireworkTimer = 3.2 + Math.random() * 4.5;
          const cx = width * (0.2 + Math.random() * 0.6);
          const cy = height * (0.12 + Math.random() * 0.28);
          const burstColor =
            fireworkBurstTints[Math.floor(Math.random() * fireworkBurstTints.length)] ?? '#ffd796';
          const rays = 16 + Math.floor(Math.random() * 8);
          for (let r = 0; r < rays; r++) {
            const angle = (Math.PI * 2 * r) / rays + (Math.random() - 0.5) * 0.2;
            const speed = 0.65 + Math.random() * 1.15;
            fireworkSparks.push({
              x: cx,
              y: cy,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              life: 0,
              maxLife: 1.5 + Math.random() * 0.8,
              size: 1.2 + Math.random() * 1.4,
              tint: burstColor,
            });
          }
        }

        const drag = Math.pow(0.985, stepScale);
        for (let i = fireworkSparks.length - 1; i >= 0; i--) {
          const sp = fireworkSparks[i];
          if (!sp) continue;
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            fireworkSparks.splice(i, 1);
            continue;
          }
          sp.vx *= drag;
          sp.vy = sp.vy * drag + 0.012 * stepScale;
          sp.x += sp.vx * stepScale;
          sp.y += sp.vy * stepScale;
          const ratio = sp.life / sp.maxLife;
          const fade = Math.sin(Math.min(1, ratio * 1.15) * Math.PI) * (1 - ratio * 0.35);
          ctx.globalAlpha = Math.max(0, fade * 0.72 * liveOpacity);
          ctx.fillStyle = sp.tint;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2b. Subtle aviation beacon pulses (midnight-snow-tower & midnight-film-skyline)
      if (sceneId === 'midnight-snow-tower' || isFilmSkylineScene) {
        const beacons =
          isFilmSkylineScene
            ? [
                { x: width * 0.76, y: height * 0.19, speed: 1.9, phase: 0 },
                { x: width * 0.24, y: height * 0.25, speed: 1.45, phase: 1.7 },
              ]
            : [{ x: width * 0.681, y: height * 0.145, speed: 2.2, phase: 0 }];

        for (const b of beacons) {
          const pulse = 0.32 + 0.68 * Math.pow(0.5 + 0.5 * Math.sin(tick * b.speed + b.phase), 2.4);
          if (beaconSprite) {
            ctx.globalAlpha = pulse * liveOpacity;
            ctx.drawImage(beaconSprite, b.x - 16, b.y - 16, 32, 32);
          } else {
            const halo = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, 16);
            halo.addColorStop(0, `rgba(255, 92, 82, ${0.72 * pulse * liveOpacity})`);
            halo.addColorStop(0.4, `rgba(255, 76, 68, ${0.28 * pulse * liveOpacity})`);
            halo.addColorStop(1, 'rgba(255, 76, 68, 0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.globalAlpha = 0.9 * pulse * liveOpacity;
          ctx.fillStyle = '#ffd0cc';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Main particles per scene (stride by 2 in low-power eco mode to halve draw calls without reallocating)
      const windGust = Math.sin(tick * 0.45) * 0.38;
      const damp99 = Math.pow(0.99, stepScale);
      const damp985 = Math.pow(0.985, stepScale);
      const particleStride = lowPower ? 2 : 1;

      for (let pIdx = 0; pIdx < particles.length; pIdx += particleStride) {
        const p = particles[pIdx]!;
        const isRainParticle = isRainScene || p.kind === 'drizzle';
        if (isInteractive && pointer.active && !isRainParticle) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4 && dist < 125) {
            const push = (1 - dist / 125) * 0.13 * stepScale;
            p.vx += (dx / dist) * push;
            p.vy += (dy / dist) * push;
          }
        }

        if (isRainParticle) {
          p.x += p.vx * stepScale;
          p.y += p.vy * stepScale;
          if (p.y > height + 35) {
            p.y = -35;
            p.x = Math.random() * (width + 180);
          }
          if (p.x < -50) p.x = width + 30;

          ctx.globalAlpha = p.alpha * liveOpacity;
          ctx.strokeStyle = p.tint;
          ctx.lineWidth = p.depth > 0.85 ? 1.5 : 1.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 2.3, p.y + p.size);
          ctx.stroke();
        } else if (p.kind === 'maple') {
          p.vx = p.vx * damp99 + (0.36 + windGust) * 0.014 * stepScale;
          p.vy = Math.min(1.05, p.vy * damp99 + 0.006 * stepScale);
          p.x += (p.vx + Math.sin(tick * 1.4 + p.phase) * 0.6) * stepScale;
          p.y += (p.vy + Math.cos(tick * 1.0 + p.phase) * 0.2) * stepScale;
          if (p.y > height + 24) {
            p.y = -20;
            p.x = Math.random() * width;
          }
          if (p.x > width + 25) p.x = -20;

          const flutter = 0.35 + 0.65 * Math.abs(Math.cos(tick * 1.6 + p.phase));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(tick * p.spin + Math.sin(tick + p.phase) * 0.45);
          ctx.scale(1, flutter);
          ctx.globalAlpha = p.alpha * liveOpacity;
          ctx.fillStyle = p.tint;
          const s = p.size;
          // Stylized 3-point maple leaf silhouette
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.25);
          ctx.lineTo(s * 0.38, -s * 0.32);
          ctx.lineTo(s * 1.15, -s * 0.2);
          ctx.lineTo(s * 0.48, s * 0.25);
          ctx.lineTo(s * 0.65, s * 0.95);
          ctx.lineTo(0, s * 0.55);
          ctx.lineTo(-s * 0.65, s * 0.95);
          ctx.lineTo(-s * 0.48, s * 0.25);
          ctx.lineTo(-s * 1.15, -s * 0.2);
          ctx.lineTo(-s * 0.38, -s * 0.32);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (sceneId === 'sakura-dusk') {
          p.vx = p.vx * damp99 + (0.42 + windGust) * 0.012 * stepScale;
          p.vy = Math.min(0.95, p.vy * damp99 + 0.006 * stepScale);
          p.x += (p.vx + Math.sin(tick * 1.5 + p.phase) * 0.55) * stepScale;
          p.y += (p.vy + Math.cos(tick * 1.1 + p.phase) * 0.18) * stepScale;
          if (p.y > height + 20) {
            p.y = -18;
            p.x = Math.random() * width;
          }
          if (p.x > width + 25) p.x = -20;

          const flutter = 0.32 + 0.68 * Math.abs(Math.cos(tick * 1.9 + p.phase));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(tick * p.spin + Math.sin(tick + p.phase) * 0.5);
          ctx.scale(1, flutter);
          ctx.globalAlpha = p.alpha * liveOpacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.bezierCurveTo(p.size * 1.3, -p.size * 0.8, p.size * 1.2, p.size * 0.9, 0, p.size);
          ctx.bezierCurveTo(-p.size * 1.2, p.size * 0.9, -p.size * 1.3, -p.size * 0.8, 0, -p.size);
          ctx.fill();
          ctx.restore();
        } else if (sceneId === 'bamboo-courtyard') {
          p.vx *= damp985;
          p.vy = Math.min(0.68, p.vy * damp99 + 0.005 * stepScale);
          p.x += (p.vx + Math.sin(tick * 1.3 + p.phase) * 0.42 + windGust * 0.35) * stepScale;
          p.y += p.vy * stepScale;
          if (p.y > height + 20) {
            p.y = -15;
            p.x = Math.random() * width;
          }
          const flutter = 0.35 + 0.65 * Math.abs(Math.sin(tick * 1.6 + p.phase));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(tick * 0.7 + p.phase);
          ctx.scale(1, flutter);
          ctx.globalAlpha = p.alpha * liveOpacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 2.1, p.size * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (isSnowScene) {
          p.vx *= damp985;
          p.vy = Math.min(1.25, p.vy * damp99 + 0.004 * stepScale);
          p.x += (p.vx + Math.sin(tick * 0.95 + p.phase) * 0.38 + windGust * 0.25) * stepScale;
          p.y += p.vy * stepScale;
          if (p.y > height + 16) {
            p.y = -16;
            p.x = Math.random() * width;
          }
          if (p.x > width + 15) p.x = -15;
          if (p.x < -15) p.x = width + 15;

          ctx.globalAlpha = p.alpha * liveOpacity;
          if (p.size > 3.8 && snowBokehSprite) {
            ctx.drawImage(snowBokehSprite, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
          } else {
            ctx.fillStyle = p.tint;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (sceneId === 'starlit-horizon') {
          p.vx *= damp985;
          p.vy *= damp985;
          p.x += p.vx * 0.15 * stepScale;
          p.y += p.vy * 0.15 * stepScale;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height * 0.56;
          if (p.y > height * 0.58) p.y = 4;

          const twinkle = 0.42 + 0.58 * Math.sin(tick * 2.1 + p.phase);
          ctx.globalAlpha = p.alpha * twinkle * liveOpacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (isFireworksScene) {
          // Warm fireflies drifting gently across the summer evening
          p.vx *= damp985;
          p.vy = Math.max(-0.4, Math.min(0.2, p.vy * damp99 - 0.002 * stepScale));
          p.x += (p.vx + Math.sin(tick * 1.15 + p.phase) * 0.42) * stepScale;
          p.y += (p.vy + Math.cos(tick * 0.9 + p.phase) * 0.18) * stepScale;
          if (p.y < height * 0.2) p.y = height + 12;
          if (p.x > width + 15) p.x = -15;
          if (p.x < -15) p.x = width + 15;

          const pulse = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(tick * 2.3 + p.phase), 2);
          const haloR = p.size * 3.2;
          if (fireflyHaloSprite) {
            ctx.globalAlpha = p.alpha * pulse * liveOpacity;
            ctx.drawImage(fireflyHaloSprite, p.x - haloR, p.y - haloR, haloR * 2, haloR * 2);
          } else {
            const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
            halo.addColorStop(0, `rgba(255, 240, 168, ${p.alpha * pulse * liveOpacity})`);
            halo.addColorStop(1, 'rgba(255, 240, 168, 0)');
            ctx.globalAlpha = 1;
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.globalAlpha = p.alpha * pulse * liveOpacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // misty-hills / cinema-dusk-rooftop / dawn-metro-bay / blue-hour-harbor / midnight-film-skyline / dawn-cloud-sea motes
          p.vx *= damp985;
          p.vy = Math.max(-0.48, Math.min(0.25, p.vy * damp99 - 0.003 * stepScale));
          p.x +=
            (p.vx +
              Math.sin(tick * 0.9 + p.phase) * 0.28 +
              (sceneId === 'cinema-dusk-rooftop' || isFilmSkylineScene ? windGust * 0.22 : 0)) *
            stepScale;
          p.y += p.vy * stepScale;
          if (p.y < -15) {
            p.y = height + 15;
            p.x = Math.random() * width;
          }
          if (p.x > width + 15) p.x = -15;
          if (p.x < -15) p.x = width + 15;
          const pulse = 0.55 + 0.45 * Math.sin(tick * 1.7 + p.phase);
          ctx.globalAlpha = p.alpha * pulse * liveOpacity;
          ctx.fillStyle =
            sceneId === 'cinema-dusk-rooftop' ||
            sceneId === 'dawn-metro-bay' ||
            sceneId === 'blue-hour-harbor' ||
            isFilmSkylineScene ||
            sceneId === 'dawn-cloud-sea'
              ? p.tint
              : '#fff2cc';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Foreground windowpane water droplets (window-rain, urban-neon-rain, autumn-maple-rain)
      if (hasGlassDrops) {
        const trailChance = 1 - Math.pow(1 - (lowPower ? 0.1 : 0.22), stepScale);
        const stopChance = 1 - Math.pow(1 - 0.006, stepScale);
        const dropStride = lowPower ? 2 : 1;
        for (let di = 0; di < glassDrops.length; di += dropStride) {
          const d = glassDrops[di]!;
          if (!d.sliding) {
            d.waitTimer -= dt;
            if (d.waitTimer <= 0) {
              d.sliding = true;
              d.vy = 0.5 + Math.random() * 1.1;
            }
          } else {
            d.vy = Math.min(2.4, d.vy + 0.012 * stepScale);
            d.y += d.vy * stepScale;
            d.x += (Math.sin(tick * 2.4 + d.wobblePhase) * 0.28 - 0.08) * stepScale;
            if (Math.random() < trailChance) {
              d.trail.push({
                x: d.x,
                y: d.y - d.r,
                r: d.r * (0.28 + Math.random() * 0.22),
                alpha: 0.24,
              });
            }
            if (Math.random() < stopChance) {
              d.sliding = false;
              d.waitTimer = 2.5 + Math.random() * 5;
            }
            if (d.y > height + 20) {
              d.y = -12;
              d.x = Math.random() * width;
              d.sliding = Math.random() < 0.45;
              d.waitTimer = 1.5 + Math.random() * 6;
              d.trail = [];
            }
          }

          ctx.fillStyle = 'rgba(218, 234, 248, 0.85)';
          for (let ti = d.trail.length - 1; ti >= 0; ti--) {
            const tr = d.trail[ti];
            if (!tr) continue;
            tr.alpha -= 0.0022 * stepScale;
            if (tr.alpha <= 0.01) {
              d.trail.splice(ti, 1);
              continue;
            }
            ctx.globalAlpha = tr.alpha * liveOpacity;
            ctx.beginPath();
            ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.globalAlpha = 0.34 * liveOpacity;
          ctx.fillStyle = 'rgba(195, 220, 240, 0.55)';
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.r * 0.85, d.r * (d.sliding ? 1.25 : 0.98), 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = 0.55 * liveOpacity;
          ctx.fillStyle = '#fff5dc';
          ctx.beginPath();
          ctx.arc(d.x - d.r * 0.26, d.y - d.r * 0.28, d.r * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Interactive click ripples
      const rippleDecay = Math.pow(0.955, stepScale);
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        if (!rp) continue;
        rp.r += 2.8 * stepScale;
        rp.alpha *= rippleDecay;
        if (rp.r >= rp.maxR || rp.alpha <= 0.02) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = liveAccent;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      scheduleNext();
    };

    const unsubVisibility = subscribeVisibility((nextVis) => {
      const wasHidden = visState.hidden;
      visState = nextVis;
      if (nextVis.hidden) {
        stopLoop();
      } else if (wasHidden) {
        lastFrameTs = performance.now();
        scheduleNext();
      }
    });

    const unsubPower = subscribePowerState((nextPower) => {
      if (nextPower.lowPower === lowPower) return;
      lowPower = nextPower.lowPower;
      resize();
    });

    if (!visState.hidden) {
      scheduleNext();
    }

    return () => {
      disposed = true;
      stopLoop();
      if (resizeRafId !== 0) {
        window.cancelAnimationFrame(resizeRafId);
      }
      unsubVisibility();
      unsubPower();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [sceneId]);

  if (sceneId === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
    />
  );
});
