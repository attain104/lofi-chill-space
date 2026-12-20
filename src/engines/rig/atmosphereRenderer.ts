import {
  getAsymmetricRadialSprite,
  getRadialSprite,
  isRealCanvasContext,
} from '../../utils/canvasSprites';
import {
  DEFAULT_LAYER_VISIBILITY,
  type RigLayerVisibility,
  type RigManifest,
} from '../companionRigTypes';
import type { CompanionRuntimeState } from './manifest';

const LAMP_GLOW_RADIUS = 360;
const LAMP_GLOW_PAD = 96;
const LAMP_GLOW_SPRITE_SIZE = (LAMP_GLOW_RADIUS + LAMP_GLOW_PAD) * 2;
const LAMP_GLOW_STOPS = [
  { offset: 0, color: 'rgba(255, 232, 168, 0.34)' },
  { offset: 0.38, color: 'rgba(252, 198, 112, 0.14)' },
  { offset: 1, color: 'rgba(252, 198, 112, 0)' },
] as const;

const STEAM_PUFF_STOPS = [
  { offset: 0, color: 'rgba(255, 250, 244, 1)' },
  { offset: 0.55, color: 'rgba(248, 242, 234, 0.42)' },
  { offset: 1, color: 'rgba(248, 242, 234, 0)' },
] as const;

interface SteamPuff {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  r: number;
  driftPhase: number;
  driftAmp: number;
}

interface DustMote {
  nx: number;
  ny: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}

export class DeskAtmosphereRenderer {
  private readonly manifest: RigManifest;
  private steamPuffs: SteamPuff[] = [];
  private steamSpawnAcc = 0;
  private dustMotes: DustMote[];

  constructor(manifest: RigManifest) {
    this.manifest = manifest;
    const lampNx = manifest.pivots.lampBulb.x / manifest.width;
    const lampNy = manifest.pivots.lampBulb.y / manifest.height;
    this.dustMotes = Array.from({ length: 16 }, () => ({
      nx: lampNx + (Math.random() - 0.5) * 0.24,
      ny: lampNy + Math.random() * 0.36,
      vx: (Math.random() - 0.5) * 0.006,
      vy: -0.004 - Math.random() * 0.006,
      r: 1.2 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  renderDeskAtmosphere(
    ctx: CanvasRenderingContext2D,
    time: number,
    state: CompanionRuntimeState,
    dt: number,
    hasBreakBody: boolean,
    hasLitDesk = false,
    vis: RigLayerVisibility = DEFAULT_LAYER_VISIBILITY,
    bodyBreathDelta = 0,
  ) {
    const W = this.manifest.width;
    const H = this.manifest.height;
    const { pivots } = this.manifest;
    const motionScale = state.reducedMotion ? 0.4 : 1;

    // 1) Warm lamp radial glow & subtle golden bounce on desk/left shoulder when lit & lamp layer is visible
    // Soften synthetic radial wash when real relit room-desk-lit artwork is active
    if (state.lampLit && vis.lamp) {
      const pulse = 0.94 + Math.sin(time * 1.45) * 0.06 * motionScale;
      const glowScale = hasLitDesk ? 0.52 : 1;
      const lx = pivots.lampBulb.x;
      const ly = pivots.lampBulb.y;
      const inwardX = lx < W * 0.5 ? 45 : -45;
      const gx1 = lx + inwardX;
      const gy1 = ly + 85;

      const useSprites = isRealCanvasContext(ctx);
      const halfSprite = LAMP_GLOW_SPRITE_SIZE * 0.5;
      const lampSprite = useSprites
        ? getAsymmetricRadialSprite(
            `rig-lamp-glow-${inwardX > 0 ? 'left' : 'right'}`,
            LAMP_GLOW_SPRITE_SIZE,
            halfSprite - inwardX,
            halfSprite - 85,
            8,
            halfSprite,
            halfSprite,
            LAMP_GLOW_RADIUS,
            LAMP_GLOW_STOPS,
          )
        : null;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      if (lampSprite) {
        ctx.globalAlpha = pulse * glowScale;
        ctx.drawImage(lampSprite, gx1 - halfSprite, gy1 - halfSprite);
      } else {
        const lampGrad = ctx.createRadialGradient(lx, ly, 8, gx1, gy1, LAMP_GLOW_RADIUS);
        lampGrad.addColorStop(0, `rgba(255, 232, 168, ${0.34 * pulse * glowScale})`);
        lampGrad.addColorStop(0.38, `rgba(252, 198, 112, ${0.14 * pulse * glowScale})`);
        lampGrad.addColorStop(1, 'rgba(252, 198, 112, 0)');
        ctx.fillStyle = lampGrad;
        const rx = Math.max(0, Math.floor(gx1 - LAMP_GLOW_RADIUS));
        const ry = Math.max(0, Math.floor(gy1 - LAMP_GLOW_RADIUS));
        const rw = Math.min(W - rx, Math.ceil(gx1 + LAMP_GLOW_RADIUS) - rx);
        const rh = Math.min(H - ry, Math.ceil(gy1 + LAMP_GLOW_RADIUS) - ry);
        if (rw > 0 && rh > 0) {
          ctx.fillRect(rx, ry, rw, rh);
        }
      }
      ctx.restore();

      // Floating golden dust motes inside the active desk lamp light cone (adapts to left or right lamp!)
      const lampNx = lx / W;
      const lampNy = ly / H;
      const coneCenterX = lampNx < 0.5 ? lampNx + 0.032 : lampNx - 0.032;
      const coneCenterY = Math.min(0.82, lampNy + 0.08);
      const prevAlpha = ctx.globalAlpha;
      const dustStep = state.lowPower ? 2 : 1;
      ctx.save();
      ctx.fillStyle = '#ffeab2';
      for (let i = 0; i < this.dustMotes.length; i += dustStep) {
        const m = this.dustMotes[i]!;
        // Refresh-rate-independent horizontal drift (scaled by dt, not per-frame)
        m.nx += (m.vx + Math.sin(time * 0.85 + m.phase) * 0.0108) * dt * motionScale;
        m.ny += m.vy * dt * motionScale;
        if (m.ny < lampNy - 0.14 || Math.abs(m.nx - coneCenterX) > 0.14) {
          m.nx = coneCenterX + (Math.random() - 0.5) * 0.18;
          m.ny = Math.min(0.92, lampNy + 0.22 + Math.random() * 0.06);
        }
        const dx = (m.nx - coneCenterX) / 0.13;
        const dy = (m.ny - coneCenterY) / 0.21;
        const coneMask = Math.max(0, 1 - Math.hypot(dx, dy));
        const twinkle = 0.55 + 0.45 * Math.sin(time * 2.1 * motionScale + m.phase);
        const alpha = coneMask * twinkle * 0.58;
        if (alpha <= 0.02) continue;
        ctx.globalAlpha = prevAlpha * alpha;
        ctx.beginPath();
        ctx.arc(m.nx * W, m.ny * H, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = prevAlpha;
      ctx.restore();
    }

    // 2) Live curling hot tea steam rising cleanly from exact mug rim (respects mugDesk/body visibility & torso breath!)
    const isBreakMug = state.pose === 'break' && hasBreakBody;
    const showSteam = isBreakMug ? vis.body : vis.mugDesk;
    if (!showSteam) {
      this.steamPuffs.length = 0;
      return;
    }

    this.steamSpawnAcc += dt;
    const steamInterval = state.lowPower ? 0.72 : state.reducedMotion ? 0.62 : 0.38;
    if (this.steamSpawnAcc >= steamInterval) {
      this.steamSpawnAcc = 0;
      const rim = isBreakMug ? pivots.mugBreakRim : pivots.mugDeskRim;
      const breathLiftY = isBreakMug
        ? -(pivots.torso.y - rim.y) * (bodyBreathDelta * 0.0115)
        : 0;
      this.steamPuffs.push({
        x: rim.x + (Math.random() - 0.5) * 18,
        y: rim.y + breathLiftY,
        age: 0,
        maxAge: 2.9 + Math.random() * 1.1,
        r: 9 + Math.random() * 4,
        driftPhase: Math.random() * Math.PI * 2,
        driftAmp: (7 + Math.random() * 6) * motionScale,
      });
    }

    const steamSprite = isRealCanvasContext(ctx)
      ? getRadialSprite('rig-steam-puff', 64, STEAM_PUFF_STOPS)
      : null;

    if (steamSprite) {
      const prevAlpha = ctx.globalAlpha;
      for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
        const pf = this.steamPuffs[i];
        if (!pf) continue;
        pf.age += dt;
        if (pf.age >= pf.maxAge) {
          this.steamPuffs.splice(i, 1);
          continue;
        }
        const t = pf.age / pf.maxAge;
        const rise = t * 115;
        const cx = pf.x + Math.sin(t * 4.4 + pf.driftPhase) * pf.driftAmp * (0.45 + t);
        const cy = pf.y - rise;
        const rad = pf.r * (1 + t * 2.5);
        const alpha = Math.sin(t * Math.PI) * 0.2;
        if (alpha <= 0.004) continue;
        ctx.globalAlpha = prevAlpha * alpha;
        ctx.drawImage(steamSprite, cx - rad, cy - rad, rad * 2, rad * 2);
      }
      ctx.globalAlpha = prevAlpha;
      return;
    }

    for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
      const pf = this.steamPuffs[i];
      if (!pf) continue;
      pf.age += dt;
      if (pf.age >= pf.maxAge) {
        this.steamPuffs.splice(i, 1);
        continue;
      }
      const t = pf.age / pf.maxAge;
      const rise = t * 115;
      const cx = pf.x + Math.sin(t * 4.4 + pf.driftPhase) * pf.driftAmp * (0.45 + t);
      const cy = pf.y - rise;
      const rad = pf.r * (1 + t * 2.5);
      const alpha = Math.sin(t * Math.PI) * 0.2;

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(255, 250, 244, ${alpha})`);
      grad.addColorStop(0.55, `rgba(248, 242, 234, ${alpha * 0.42})`);
      grad.addColorStop(1, 'rgba(248, 242, 234, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
