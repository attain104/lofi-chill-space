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
      sceneId === 'window-rain' ? 75 : sceneId === 'starlit-horizon' ? 55 : 42;

    const particles: Particle[] = Array.from({ length: count }, () => {
      if (sceneId === 'window-rain') {
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: -1.4 - Math.random() * 0.8,
          vy: 5.5 + Math.random() * 4.5,
          size: 12 + Math.random() * 18,
          alpha: 0.18 + Math.random() * 0.26,
          phase: Math.random() * Math.PI * 2,
        };
      }
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy:
          sceneId === 'bamboo-courtyard' ||
          sceneId === 'sakura-dusk' ||
          sceneId === 'hearth-cabin'
            ? 0.25 + Math.random() * 0.35
            : -0.15 - Math.random() * 0.25,
        size:
          sceneId === 'starlit-horizon' || sceneId === 'hearth-cabin'
            ? 1.4 + Math.random() * 2.2
            : 2 + Math.random() * 3.5,
        alpha: 0.22 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      };
    });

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
        r: 8,
        maxR: 150,
        alpha: 0.55,
      });
      for (const p of particles) {
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 180) {
          const force = (1 - dist / 180) * 2.4;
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
      tick += 0.016;
      ctx.clearRect(0, 0, width, height);

      if (sceneId === 'starlit-horizon' && interactive && pointer.active) {
        ctx.strokeStyle = 'rgba(220, 232, 250, 0.22)';
        ctx.lineWidth = 0.8;
        for (const p of particles) {
          const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y);
          if (dist < 145) {
            ctx.globalAlpha = (1 - dist / 145) * 0.45 * opacity;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.stroke();
          }
        }
      }

      for (const p of particles) {
        if (interactive && pointer.active && sceneId !== 'window-rain') {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4 && dist < 130) {
            const push = (1 - dist / 130) * 0.14;
            p.vx += (dx / dist) * push;
            p.vy += (dy / dist) * push;
          }
        }

        if (sceneId === 'window-rain') {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > height + 30) {
            p.y = -30;
            p.x = Math.random() * (width + 120);
          }
          if (p.x < -40) p.x = width + 20;

          ctx.globalAlpha = p.alpha * opacity;
          ctx.strokeStyle = '#6c879c';
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + p.size);
          ctx.stroke();
        } else if (sceneId === 'bamboo-courtyard' || sceneId === 'sakura-dusk') {
          p.vx *= 0.985;
          p.vy = Math.min(0.65, p.vy * 0.99 + 0.005);
          p.x += p.vx + Math.sin(tick * 1.4 + p.phase) * 0.35;
          p.y += p.vy;
          if (p.y > height + 20) {
            p.y = -15;
            p.x = Math.random() * width;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(tick * 0.8 + p.phase);
          ctx.globalAlpha = p.alpha * opacity;
          ctx.fillStyle = sceneId === 'sakura-dusk' ? '#f5b8c8' : '#557a5e';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 1.9, p.size * 0.65, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (sceneId === 'hearth-cabin') {
          p.vx *= 0.985;
          p.vy = Math.min(0.7, p.vy * 0.99 + 0.004);
          p.x += p.vx + Math.sin(tick * 0.9 + p.phase) * 0.28;
          p.y += p.vy;
          if (p.y > height + 15) {
            p.y = -15;
            p.x = Math.random() * width;
          }
          ctx.globalAlpha = p.alpha * opacity;
          ctx.fillStyle = '#eef4fc';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (sceneId === 'starlit-horizon') {
          p.vx *= 0.98;
          p.vy *= 0.98;
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;

          const twinkle = 0.55 + 0.45 * Math.sin(tick * 2.2 + p.phase);
          ctx.globalAlpha = p.alpha * twinkle * opacity;
          ctx.fillStyle = '#e7effb';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          p.vx *= 0.985;
          p.vy = Math.max(-0.5, Math.min(0.3, p.vy * 0.99 - 0.003));
          p.x += p.vx + Math.sin(tick + p.phase) * 0.22;
          p.y += p.vy;
          if (p.y < -15) {
            p.y = height + 15;
            p.x = Math.random() * width;
          }
          const pulse = 0.65 + 0.35 * Math.sin(tick * 1.6 + p.phase);
          ctx.globalAlpha = p.alpha * pulse * opacity;
          ctx.fillStyle = accentColor;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        if (!rp) continue;
        rp.r += 3.2;
        rp.alpha *= 0.955;
        if (rp.r >= rp.maxR || rp.alpha <= 0.02) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = rp.alpha;
        ctx.strokeStyle = accentColor;
        ctx.lineWidth = 1.4;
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
