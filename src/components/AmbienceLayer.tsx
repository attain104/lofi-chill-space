import { memo, useEffect, useRef, useState } from 'react';
import type { ThemePalette } from '../config/themes';
import { getAmbienceAsset } from '../db';
import type {
  AmbiencePresetId,
  AmbienceSettings,
  BuiltinBackgroundId,
  SpaceTheme,
} from '../types';
import { getPowerState, subscribePowerState } from '../utils/powerMode';
import { getVisibilityState, subscribeVisibility } from '../utils/visibility';
import { AmbientParticlesCanvas } from './AmbientParticlesCanvas';

interface AmbienceLayerProps {
  settings: AmbienceSettings;
  palette: ThemePalette;
}

const SCENE_ART_PATHS: Record<Exclude<BuiltinBackgroundId, 'none'>, string> = {
  'window-rain': '/art/scenes/window-rain.webp',
  'misty-hills': '/art/scenes/misty-hills.webp',
  'bamboo-courtyard': '/art/scenes/bamboo-courtyard.webp',
  'starlit-horizon': '/art/scenes/starlit-horizon.webp',
  'sakura-dusk': '/art/scenes/sakura-dusk.webp',
  'hearth-cabin': '/art/scenes/hearth-cabin.webp',
  'urban-neon-rain': '/art/scenes/urban-neon-rain.webp',
  'cinema-dusk-rooftop': '/art/scenes/cinema-dusk-rooftop.webp',
  'dawn-metro-bay': '/art/scenes/dawn-metro-bay.webp',
  'midnight-snow-tower': '/art/scenes/midnight-snow-tower.webp',
  'summer-fireworks-town': '/art/scenes/summer-fireworks-town.webp',
  'autumn-maple-rain': '/art/scenes/autumn-maple-rain.webp',
  'blue-hour-harbor': '/art/scenes/blue-hour-harbor.webp',
  'midnight-film-skyline': '/art/scenes/midnight-film-skyline.webp',
  'dawn-cloud-sea': '/art/scenes/dawn-cloud-sea.webp',
};

const PRESET_GRADIENTS: Record<AmbiencePresetId, string | null> = {
  none: null,
  rain: 'radial-gradient(circle at 20% 20%, rgba(110, 148, 178, 0.2), transparent 60%), radial-gradient(circle at 80% 80%, rgba(82, 114, 142, 0.14), transparent 55%)',
  forest: 'radial-gradient(circle at 25% 25%, rgba(86, 138, 102, 0.18), transparent 60%), radial-gradient(circle at 85% 75%, rgba(128, 165, 118, 0.14), transparent 55%)',
  fireplace: 'radial-gradient(circle at 75% 85%, rgba(214, 132, 72, 0.22), transparent 55%), radial-gradient(circle at 20% 25%, rgba(168, 108, 66, 0.14), transparent 55%)',
  'night-wind': 'radial-gradient(circle at 50% 15%, rgba(92, 110, 158, 0.2), transparent 60%), radial-gradient(circle at 20% 85%, rgba(76, 94, 134, 0.16), transparent 55%)',
};

const THEME_ATMOSPHERE_OVERLAY: Record<SpaceTheme, string> = {
  paper: 'rgba(255, 248, 232, 0.04)',
  sage: 'rgba(225, 240, 226, 0.07)',
  dusk: 'rgba(34, 24, 18, 0.17)',
  night: 'rgba(12, 18, 30, 0.32)',
};

/**
 * Full-bleed living painterly window & atmosphere stage:
 * - Autonomous cinema camera drift + 60fps mouse parallax (--cs-px, --cs-py)
 * - Scene-specific living light overlays (sunbeams, tram glow, hearth flicker)
 * - Multi-layer weather/water/starlight canvas particles
 * - Handcrafted wooden window sash & cozy room vignette
 */
export const AmbienceLayer = memo(function AmbienceLayer({
  settings,
  palette,
}: AmbienceLayerProps) {
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);

  const farRef = useRef<HTMLDivElement | null>(null);
  const midRef = useRef<HTMLDivElement | null>(null);
  const nearRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const vignetteRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ x: 0, y: 0, clientX: 0, clientY: 0, hasPointer: false });
  const currentRef = useRef({ x: 0, y: 0, clientX: 0, clientY: 0 });

  const interactive = settings.interactiveBackground;

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function loadImage() {
      if (!settings.customImageAssetId) {
        setCustomImageUrl(null);
        return;
      }
      const asset = await getAmbienceAsset(settings.customImageAssetId);
      if (!active) return;

      if (asset && asset.kind === 'image') {
        objectUrl = URL.createObjectURL(asset.blob);
        setCustomImageUrl(objectUrl);
      } else {
        setCustomImageUrl(null);
      }
    }

    void loadImage();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [settings.customImageAssetId]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resetTransforms = () => {
      targetRef.current.hasPointer = false;
      if (farRef.current) farRef.current.style.transform = '';
      if (midRef.current) midRef.current.style.transform = '';
      if (nearRef.current) nearRef.current.style.transform = '';
      if (sheenRef.current) sheenRef.current.style.transform = '';
      if (vignetteRef.current) vignetteRef.current.style.transform = '';
      if (glowRef.current) glowRef.current.style.opacity = '0';
    };

    if (!interactive || prefersReducedMotion) {
      resetTransforms();
      return;
    }

    let rafId = 0;
    let hidden = getVisibilityState().hidden;
    let lowPower = getPowerState().lowPower;

    const applyTransforms = (px: number, py: number) => {
      if (farRef.current) {
        farRef.current.style.transform = `translate3d(${(px * 6).toFixed(2)}px, ${(py * 4).toFixed(2)}px, 0)`;
      }
      if (midRef.current) {
        midRef.current.style.transform = `scale(1.035) translate3d(${(px * 14).toFixed(2)}px, ${(py * 9).toFixed(2)}px, 0)`;
      }
      if (nearRef.current) {
        nearRef.current.style.transform = `translate3d(${(px * 26).toFixed(2)}px, ${(py * 16).toFixed(2)}px, 0)`;
      }
      if (sheenRef.current) {
        sheenRef.current.style.transform = `translate3d(${(px * 22).toFixed(2)}px, ${(py * 12).toFixed(2)}px, 0)`;
      }
      if (vignetteRef.current) {
        vignetteRef.current.style.transform = `scale(1.02) translate3d(${(px * -6).toFixed(2)}px, ${(py * -4).toFixed(2)}px, 0)`;
      }
      if (glowRef.current && targetRef.current.hasPointer) {
        glowRef.current.style.transform = `translate3d(${currentRef.current.clientX.toFixed(1)}px, ${currentRef.current.clientY.toFixed(1)}px, 0)`;
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    // On-demand parallax loop: runs ONLY while pointer parallax is settling, 0% CPU when mouse is idle or lowPower!
    const animate = () => {
      rafId = 0;
      if (hidden || lowPower) return;

      const dx = targetRef.current.x - currentRef.current.x;
      const dy = targetRef.current.y - currentRef.current.y;
      const gx = targetRef.current.clientX - currentRef.current.clientX;
      const gy = targetRef.current.clientY - currentRef.current.clientY;
      const parallaxMoving = Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001;
      const glowMoving = targetRef.current.hasPointer && (Math.abs(gx) > 0.5 || Math.abs(gy) > 0.5);

      if (parallaxMoving || glowMoving) {
        currentRef.current.x += dx * 0.065;
        currentRef.current.y += dy * 0.065;
        currentRef.current.clientX += gx * 0.22;
        currentRef.current.clientY += gy * 0.22;
        applyTransforms(currentRef.current.x, currentRef.current.y);
        rafId = window.requestAnimationFrame(animate);
      } else {
        currentRef.current.x = targetRef.current.x;
        currentRef.current.y = targetRef.current.y;
        currentRef.current.clientX = targetRef.current.clientX;
        currentRef.current.clientY = targetRef.current.clientY;
        applyTransforms(currentRef.current.x, currentRef.current.y);
      }
    };

    const ensureLoop = () => {
      if (!hidden && !lowPower && rafId === 0) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (lowPower) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      targetRef.current.x = (e.clientX / w - 0.5) * 2;
      targetRef.current.y = (e.clientY / h - 0.5) * 2;
      if (!targetRef.current.hasPointer) {
        currentRef.current.clientX = e.clientX;
        currentRef.current.clientY = e.clientY;
        targetRef.current.hasPointer = true;
        if (glowRef.current) {
          glowRef.current.style.opacity = '1';
          glowRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        }
      }
      targetRef.current.clientX = e.clientX;
      targetRef.current.clientY = e.clientY;
      ensureLoop();
    };

    const unsubVisibility = subscribeVisibility((vis) => {
      hidden = vis.hidden;
      if (hidden) {
        stopLoop();
      } else {
        ensureLoop();
      }
    });

    const unsubPower = subscribePowerState((nextPower) => {
      lowPower = nextPower.lowPower;
      if (lowPower) {
        stopLoop();
        resetTransforms();
      }
    });

    if (lowPower) {
      resetTransforms();
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      stopLoop();
      unsubVisibility();
      unsubPower();
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [interactive]);

  const builtinId = settings.builtinImageId;
  const builtinArtUrl = builtinId !== 'none' ? SCENE_ART_PATHS[builtinId] : null;
  const activeBgUrl = customImageUrl ?? builtinArtUrl;
  const presetGradient = PRESET_GRADIENTS[settings.presetId];

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden transition-colors duration-500 bg-bg"
    >
      {/* LAYER 1 (Far Plane, 0.4x depth): Distant horizon / sky ambient glow wash */}
      {activeBgUrl && (
        <div
          ref={farRef}
          className="absolute -inset-6"
          style={{
            background:
              'radial-gradient(ellipse at 50% 28%, rgba(255, 240, 214, 0.08), transparent 62%)',
          }}
        />
      )}

      {/* LAYER 2 (Mid Plane, 1.0x depth): Outdoor Scenery Painting with slow cinema drift + parallax */}
      {activeBgUrl && (
        <div
          ref={midRef}
          className="absolute inset-0"
          style={{
            transform: interactive ? 'scale(1.035)' : undefined,
          }}
        >
          <img
            src={activeBgUrl}
            alt=""
            className="h-full w-full object-cover transition-opacity duration-700 cs-cinema-drift"
            style={{
              opacity: settings.backgroundOpacity,
              filter: settings.backgroundBlur > 0 ? `blur(${settings.backgroundBlur}px)` : undefined,
            }}
          />
        </div>
      )}

      {/* LAYER 3 (Near Plane, 1.85x depth): Foreground window light beams, bokeh & atmospheric parallax */}
      <div
        ref={nearRef}
        className="absolute -inset-8"
      >
      {/* Scene-specific living light overlays */}
      {!customImageUrl && builtinId === 'window-rain' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 67% 50%, rgba(255, 212, 130, 0.18), transparent 24%), radial-gradient(circle at 82% 52%, rgba(255, 190, 108, 0.16), transparent 22%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && (builtinId === 'misty-hills' || builtinId === 'bamboo-courtyard') && (
        <div
          className="absolute inset-0 cs-sunbeam-sway"
          style={{
            background:
              'linear-gradient(122deg, rgba(255, 246, 214, 0.2) 0%, rgba(255, 244, 206, 0.08) 28%, transparent 56%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'sakura-dusk' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 64% 48%, rgba(255, 214, 165, 0.22), transparent 38%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'hearth-cabin' && (
        <div
          className="absolute inset-0 cs-hearth-flicker"
          style={{
            background:
              'radial-gradient(circle at 58% 58%, rgba(255, 182, 92, 0.16), transparent 20%), radial-gradient(ellipse at 50% 100%, rgba(242, 146, 68, 0.22), transparent 46%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'urban-neon-rain' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 74% 66%, rgba(255, 206, 134, 0.2), transparent 22%), radial-gradient(circle at 36% 68%, rgba(124, 186, 242, 0.14), transparent 28%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'cinema-dusk-rooftop' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 22% 64%, rgba(255, 224, 178, 0.2), transparent 26%), radial-gradient(circle at 76% 48%, rgba(255, 176, 128, 0.18), transparent 36%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'dawn-metro-bay' && (
        <div
          className="absolute inset-0 cs-sunbeam-sway"
          style={{
            background:
              'linear-gradient(238deg, rgba(255, 244, 212, 0.22) 0%, rgba(214, 238, 255, 0.08) 32%, transparent 60%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'midnight-snow-tower' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 68% 46%, rgba(255, 198, 138, 0.18), transparent 24%), radial-gradient(circle at 21% 82%, rgba(255, 232, 188, 0.14), transparent 22%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'summer-fireworks-town' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 58% 26%, rgba(255, 210, 134, 0.2), transparent 28%), radial-gradient(circle at 34% 34%, rgba(255, 152, 128, 0.16), transparent 24%), radial-gradient(circle at 72% 72%, rgba(255, 228, 146, 0.14), transparent 26%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'autumn-maple-rain' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'radial-gradient(circle at 32% 42%, rgba(235, 128, 78, 0.18), transparent 32%), radial-gradient(circle at 74% 58%, rgba(255, 192, 118, 0.16), transparent 28%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'blue-hour-harbor' && (
        <div
          className="absolute inset-0 cs-sunbeam-sway"
          style={{
            background:
              'linear-gradient(195deg, rgba(110, 162, 235, 0.18) 0%, rgba(76, 122, 196, 0.08) 42%, transparent 70%), radial-gradient(circle at 72% 68%, rgba(255, 196, 122, 0.16), transparent 26%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'midnight-film-skyline' && (
        <div
          className="absolute inset-0 cs-warm-shimmer"
          style={{
            background:
              'linear-gradient(128deg, rgba(255, 218, 154, 0.2) 0%, rgba(242, 178, 112, 0.09) 34%, transparent 62%), radial-gradient(circle at 78% 54%, rgba(255, 194, 120, 0.16), transparent 28%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {!customImageUrl && builtinId === 'dawn-cloud-sea' && (
        <div
          className="absolute inset-0 cs-sunbeam-sway"
          style={{
            background:
              'linear-gradient(218deg, rgba(255, 224, 186, 0.24) 0%, rgba(246, 184, 176, 0.12) 34%, transparent 66%), radial-gradient(circle at 52% 48%, rgba(255, 238, 206, 0.18), transparent 38%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Atmospheric Particles (rain + window drops, valley mist, tumbling petals, shooting stars, snow) */}
      {!customImageUrl && builtinId !== 'none' && (
        <AmbientParticlesCanvas
          sceneId={builtinId}
          interactive={interactive}
          // keep: dynamic — canvas particle tint color
          accentColor={palette.accent}
          opacity={settings.backgroundOpacity}
        />
      )}
      </div>

      {/* Subtle glass pane reflection sheen (foreground depth cue on urban & rain scenes) */}
      {activeBgUrl && !customImageUrl && (
        <div
          ref={sheenRef}
          className="absolute -inset-6 opacity-50"
          style={{
            background:
              'linear-gradient(118deg, rgba(255, 255, 255, 0.045) 0%, transparent 24%, rgba(255, 255, 255, 0.025) 48%, transparent 66%)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Theme-aware lighting wash & soundscape mood tint */}
      {activeBgUrl && (
        <div
          className="absolute inset-0 transition-colors duration-700"
          // keep: dynamic — theme illustration lighting wash
          style={{ backgroundColor: THEME_ATMOSPHERE_OVERLAY[palette.id] }}
        />
      )}

      {presetGradient && (
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{ backgroundImage: presetGradient }}
        />
      )}

      {/* Subtle cozy interior edge vignette (clean unobstructed scenery) */}
      {activeBgUrl && (
        <div
          ref={vignetteRef}
          className="absolute inset-0"
          style={{
            transform: interactive ? 'scale(1.02)' : undefined,
            boxShadow: 'inset 0 0 110px 18px rgba(14, 11, 9, 0.34)',
          }}
        />
      )}

      {/* Pre-painted GPU-composited pointer light glow (zero full-screen radial repaint on mousemove) */}
      <div
        ref={glowRef}
        className="absolute left-[-460px] top-[-460px] h-[920px] w-[920px] transition-opacity duration-500 will-change-transform"
        style={{
          opacity: 0,
          // keep: dynamic — pointer-following ambient light glow
          background: `radial-gradient(circle, ${palette.accent}20 0%, transparent 70%)`,
        }}
      />
    </div>
  );
});
