import { useEffect, useRef } from 'react';
import type { BuiltinBackgroundId } from '../types';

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
}

interface BurstRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

export function AmbientParticlesCanvas({
  sceneId,
  interactive,
  accentColor,
  opacity,
}: AmbientParticlesCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sceneId === 'none') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count =
      sceneId === 'window-rain'
        ? 88
        : sceneId === 'sakura-dusk'
          ? 56
          : sceneId === 'hearth-cabin'
            ? 68
            : sceneId === 'starlit-horizon'
              ? 60
              : 46;

    const sakuraTints = ['#ffdbe4', '#f9becd', '#ffe9ee', '#f3a7bb'];
    const starTints = ['#eef4fc', '#ffe9c7', '#cadcff', '#ffffff'];

    const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
      const depth = 0.4 + Math.random() * 0.8;
      if (sceneId === 'window-rain') {
        return {
          x: Math.random() * (width + 180),
          y: Math.random() * height,
          vx: (-1.6 - Math.random() * 1.1) * depth,
          vy: (7.5 + Math.random() * 5.5) * depth,
          size: (16 + Math.random() * 24) * depth,
          alpha: 0.14 + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          depth,
          tint: '#b8d0e4',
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
      if (sceneId === 'hearth-cabin') {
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
          tint: '#f2f6fc',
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
            : 2.2 + Math.random() * 3.4,
        alpha: 0.28 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.6,
        depth,
        tint:
          sceneId === 'starlit-horizon'
            ? (starTints[idx % starTints.length] ?? '#eef4fc')
            : '#88b384',
      };
    });

    // Windowpane glass droplets for window-rain
    const glassDrops: GlassDrop[] =
      sceneId === 'window-rain'
        ? Array.from({ length: 22 }, () => ({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 2 + Math.random() * 2.8,
            vy: 0,
            sliding: Math.random() < 0.35,
            waitTimer: 2 + Math.random() * 7,
            wobblePhase: Math.random() * Math.PI * 2,
            trail: [],
          }))
        : [];

    // Valley mist bands for misty-hills
    const mistBands: MistBand[] =
      sceneId === 'misty-hills'
        ? [
            { x: width * 0.2, yRatio: 0.54, rx: 380, ry: 58, speed: 0.22, alpha: 0.16 },
            { x: width * 0.72, yRatio: 0.62, rx: 440, ry: 68, speed: -0.17, alpha: 0.14 },
            { x: width * 0.45, yRatio: 0.47, rx: 320, ry: 48, speed: 0.14, alpha: 0.12 },
          ]
        : [];

    // Moonlight lake water shimmers for starlit-horizon
    const waterRipples: WaterRipple[] =
      sceneId === 'starlit-horizon'
        ? Array.from({ length: 26 }, () => ({
            xRatio: 0.12 + Math.random() * 0.76,
            yRatio: 0.63 + Math.random() * 0.26,
            width: 14 + Math.random() * 36,
            phase: Math.random() * Math.PI * 2,
            speed: 1.1 + Math.random() * 1.4,
          }))
        : [];

    const shootingStars: ShootingStar[] = [];
    let nextMeteorTimer = 3.5 + Math.random() * 5;

    const ripples: BurstRipple[] = [];
    const pointer = { x: -9999, y: -9999, active: false };

    const onPointerMove = (e: PointerEvent) => {
      if (!interactive) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!interactive) return;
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

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let rafId = 0;
    let tick = 0;

    const frame = () => {
      const dt = 0.016;
      tick += dt;
      ctx.clearRect(0, 0, width, height);

      // 1. Valley mist ribbons (misty-hills)
      if (sceneId === 'misty-hills') {
        for (const mb of mistBands) {
          mb.x += mb.speed;
          if (mb.x - mb.rx > width) mb.x = -mb.rx;
          if (mb.x + mb.rx < 0) mb.x = width + mb.rx;
          const cy = height * mb.yRatio + Math.sin(tick * 0.4 + mb.yRatio * 10) * 6;
          ctx.save();
          ctx.translate(mb.x, cy);
          ctx.scale(1, mb.ry / mb.rx);
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, mb.rx);
          grad.addColorStop(0, `rgba(255, 252, 244, ${mb.alpha * opacity})`);
          grad.addColorStop(0.55, `rgba(248, 245, 235, ${mb.alpha * 0.45 * opacity})`);
          grad.addColorStop(1, 'rgba(248, 245, 235, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, mb.rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2. Moonlight lake shimmer + shooting stars (starlit-horizon)
      if (sceneId === 'starlit-horizon') {
        ctx.lineCap = 'round';
        for (const wr of waterRipples) {
          const glow = 0.5 + 0.5 * Math.sin(tick * wr.speed + wr.phase);
          if (glow < 0.2) continue;
          const rx = width * wr.xRatio + Math.sin(tick * 0.6 + wr.phase) * 5;
          const ry = height * wr.yRatio;
          ctx.globalAlpha = glow * 0.26 * opacity;
          ctx.strokeStyle = '#dce9fb';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(rx - wr.width * 0.5 * glow, ry);
          ctx.lineTo(rx + wr.width * 0.5 * glow, ry);
          ctx.stroke();
        }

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
          ms.x += ms.vx;
          ms.y += ms.vy;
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
          grad.addColorStop(0, `rgba(255, 252, 240, ${0.88 * fade * opacity})`);
          grad.addColorStop(0.35, `rgba(210, 228, 255, ${0.42 * fade * opacity})`);
          grad.addColorStop(1, 'rgba(210, 228, 255, 0)');
          ctx.globalAlpha = 1;
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(ms.x, ms.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }

        if (interactive && pointer.active) {
          ctx.strokeStyle = 'rgba(220, 232, 250, 0.2)';
          ctx.lineWidth = 0.8;
          for (const p of particles) {
            const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y);
            if (dist < 140) {
              ctx.globalAlpha = (1 - dist / 140) * 0.4 * opacity;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(pointer.x, pointer.y);
              ctx.stroke();
            }
          }
        }
      }

      // 3. Main particles per scene
      const windGust = Math.sin(tick * 0.45) * 0.38;

      for (const p of particles) {
        if (interactive && pointer.active && sceneId !== 'window-rain') {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4 && dist < 125) {
            const push = (1 - dist / 125) * 0.13;
            p.vx += (dx / dist) * push;
            p.vy += (dy / dist) * push;
          }
        }

        if (sceneId === 'window-rain') {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 35) {
            p.y = -35;
            p.x = Math.random() * (width + 180);
          }
          if (p.x < -50) p.x = width + 30;

          ctx.globalAlpha = p.alpha * opacity;
          ctx.strokeStyle = p.tint;
          ctx.lineWidth = p.depth > 0.85 ? 1.5 : 1.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 2.3, p.y + p.size);
          ctx.stroke();
        } else if (sceneId === 'sakura-dusk') {
          p.vx = p.vx * 0.99 + (0.42 + windGust) * 0.012;
          p.vy = Math.min(0.95, p.vy * 0.99 + 0.006);
          p.x += p.vx + Math.sin(tick * 1.5 + p.phase) * 0.55;
          p.y += p.vy + Math.cos(tick * 1.1 + p.phase) * 0.18;
          if (p.y > height + 20) {
            p.y = -18;
            p.x = Math.random() * width;
          }
          if (p.x > width + 25) p.x = -20;

          // 3D tumbling sakura petal
          const flutter = 0.32 + 0.68 * Math.abs(Math.cos(tick * 1.9 + p.phase));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(tick * p.spin + Math.sin(tick + p.phase) * 0.5);
          ctx.scale(1, flutter);
          ctx.globalAlpha = p.alpha * opacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.bezierCurveTo(p.size * 1.3, -p.size * 0.8, p.size * 1.2, p.size * 0.9, 0, p.size);
          ctx.bezierCurveTo(-p.size * 1.2, p.size * 0.9, -p.size * 1.3, -p.size * 0.8, 0, -p.size);
          ctx.fill();
          ctx.restore();
        } else if (sceneId === 'bamboo-courtyard') {
          p.vx *= 0.986;
          p.vy = Math.min(0.68, p.vy * 0.99 + 0.005);
          p.x += p.vx + Math.sin(tick * 1.3 + p.phase) * 0.42 + windGust * 0.35;
          p.y += p.vy;
          if (p.y > height + 20) {
            p.y = -15;
            p.x = Math.random() * width;
          }
          const flutter = 0.35 + 0.65 * Math.abs(Math.sin(tick * 1.6 + p.phase));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(tick * 0.7 + p.phase);
          ctx.scale(1, flutter);
          ctx.globalAlpha = p.alpha * opacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 2.1, p.size * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (sceneId === 'hearth-cabin') {
          p.vx *= 0.985;
          p.vy = Math.min(1.25, p.vy * 0.992 + 0.004);
          p.x += p.vx + Math.sin(tick * 0.95 + p.phase) * 0.38 + windGust * 0.25;
          p.y += p.vy;
          if (p.y > height + 16) {
            p.y = -16;
            p.x = Math.random() * width;
          }
          if (p.x > width + 15) p.x = -15;
          if (p.x < -15) p.x = width + 15;

          ctx.globalAlpha = p.alpha * opacity;
          if (p.size > 3.8) {
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
            g.addColorStop(0, 'rgba(245, 250, 255, 0.9)');
            g.addColorStop(1, 'rgba(245, 250, 255, 0)');
            ctx.fillStyle = g;
          } else {
            ctx.fillStyle = p.tint;
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (sceneId === 'starlit-horizon') {
          p.vx *= 0.98;
          p.vy *= 0.98;
          p.x += p.vx * 0.15;
          p.y += p.vy * 0.15;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height * 0.56;
          if (p.y > height * 0.58) p.y = 4;

          const twinkle = 0.42 + 0.58 * Math.sin(tick * 2.1 + p.phase);
          ctx.globalAlpha = p.alpha * twinkle * opacity;
          ctx.fillStyle = p.tint;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // misty-hills warm pollen / sun motes
          p.vx *= 0.985;
          p.vy = Math.max(-0.48, Math.min(0.25, p.vy * 0.99 - 0.003));
          p.x += p.vx + Math.sin(tick * 0.9 + p.phase) * 0.28;
          p.y += p.vy;
          if (p.y < -15) {
            p.y = height + 15;
            p.x = Math.random() * width;
          }
          const pulse = 0.55 + 0.45 * Math.sin(tick * 1.7 + p.phase);
          ctx.globalAlpha = p.alpha * pulse * opacity;
          ctx.fillStyle = '#fff2cc';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Foreground windowpane water droplets (window-rain)
      if (sceneId === 'window-rain') {
        for (const d of glassDrops) {
          if (!d.sliding) {
            d.waitTimer -= dt;
            if (d.waitTimer <= 0) {
              d.sliding = true;
              d.vy = 0.5 + Math.random() * 1.1;
            }
          } else {
            d.vy = Math.min(2.4, d.vy + 0.012);
            d.y += d.vy;
            d.x += Math.sin(tick * 2.4 + d.wobblePhase) * 0.28 - 0.08;
            if (Math.random() < 0.22) {
              d.trail.push({
                x: d.x,
                y: d.y - d.r,
                r: d.r * (0.28 + Math.random() * 0.22),
                alpha: 0.24,
              });
            }
            if (Math.random() < 0.006) {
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

          // Draw fading micro-bead trail
          for (let ti = d.trail.length - 1; ti >= 0; ti--) {
            const tr = d.trail[ti];
            if (!tr) continue;
            tr.alpha -= 0.0022;
            if (tr.alpha <= 0.01) {
              d.trail.splice(ti, 1);
              continue;
            }
            ctx.globalAlpha = tr.alpha * opacity;
            ctx.fillStyle = 'rgba(218, 234, 248, 0.85)';
            ctx.beginPath();
            ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
            ctx.fill();
          }

          // Draw main glass droplet with subtle refraction rim & specular glint
          ctx.save();
          ctx.globalAlpha = 0.34 * opacity;
          ctx.fillStyle = 'rgba(195, 220, 240, 0.55)';
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.r * 0.85, d.r * (d.sliding ? 1.25 : 0.98), 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = 0.55 * opacity;
          ctx.fillStyle = '#fff5dc';
          ctx.beginPath();
          ctx.arc(d.x - d.r * 0.26, d.y - d.r * 0.28, d.r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 5. Interactive click ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        if (!rp) continue;
        rp.r += 2.8;
        rp.alpha *= 0.955;
        if (rp.r >= rp.maxR || rp.alpha <= 0.02) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [sceneId, interactive, accentColor, opacity]);

  if (sceneId === 'none') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
    />
  );
}
