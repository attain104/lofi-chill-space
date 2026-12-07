import { useEffect, useRef, useState } from 'react';
import type { ThemePalette } from '../config/themes';
import { getAmbienceAsset } from '../db';
import type {
  AmbiencePresetId,
  AmbienceSettings,
  BuiltinBackgroundId,
  SpaceTheme,
} from '../types';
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
 * Full-bleed living Studio Ghibli window & atmosphere stage:
 * - Autonomous cinema camera drift + 60fps mouse parallax (--cs-px, --cs-py)
 * - Scene-specific living light overlays (sunbeams, tram glow, hearth flicker)
 * - Multi-layer weather/water/starlight canvas particles
 * - Handcrafted wooden window sash & cozy room vignette
 */
export function AmbienceLayer({ settings, palette }: AmbienceLayerProps) {
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ x: 0, y: 0 });
  const currentRef = useRef({ x: 0, y: 0 });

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
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rootEl = rootRef.current;
    if (!interactive || prefersReducedMotion || !rootEl) {
      rootEl?.style.setProperty('--cs-px', '0');
      rootEl?.style.setProperty('--cs-py', '0');
      if (glowRef.current) glowRef.current.style.opacity = '0';
      return;
    }

    let rafId = 0;
    const animate = () => {
      const dx = targetRef.current.x - currentRef.current.x;
      const dy = targetRef.current.y - currentRef.current.y;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        currentRef.current.x += dx * 0.065;
        currentRef.current.y += dy * 0.065;
        rootEl.style.setProperty('--cs-px', currentRef.current.x.toFixed(4));
        rootEl.style.setProperty('--cs-py', currentRef.current.y.toFixed(4));
      }
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      targetRef.current.x = (e.clientX / w - 0.5) * 2;
      targetRef.current.y = (e.clientY / h - 0.5) * 2;

      if (glowRef.current) {
        glowRef.current.style.opacity = '1';
        glowRef.current.style.background = `radial-gradient(460px circle at ${((e.clientX / w) * 100).toFixed(1)}% ${((e.clientY / h) * 100).toFixed(1)}%, ${palette.accent}20, transparent 70%)`;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [interactive, palette.accent]);

  const builtinId = settings.builtinImageId;
  const builtinArtUrl = builtinId !== 'none' ? SCENE_ART_PATHS[builtinId] : null;
  const activeBgUrl = customImageUrl ?? builtinArtUrl;
  const presetGradient = PRESET_GRADIENTS[settings.presetId];

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden transition-colors duration-500"
      style={{ backgroundColor: palette.bg }}
    >
      {/* Outdoor Ghibli / Custom Painting with autonomous slow cinema drift + parallax */}
      {activeBgUrl && (
        <div
          className="absolute inset-0"
          style={{
            transform: interactive
              ? 'translate3d(calc(var(--cs-px, 0) * 16px), calc(var(--cs-py, 0) * 11px), 0)'
              : undefined,
          }}
        >
          <img
            src={activeBgUrl}
            alt=""
            className="h-full w-full object-cover transition-all duration-700 cs-cinema-drift"
            style={{
              opacity: settings.backgroundOpacity,
              filter: `blur(${settings.backgroundBlur}px)`,
            }}
          />
        </div>
      )}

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

      {/* Atmospheric Particles (rain + window drops, valley mist, tumbling petals, shooting stars, snow) */}
      {!customImageUrl && builtinId !== 'none' && (
        <AmbientParticlesCanvas
          sceneId={builtinId}
          interactive={interactive}
          accentColor={palette.accent}
          opacity={settings.backgroundOpacity}
        />
      )}

      {/* Theme-aware lighting wash & soundscape mood tint */}
      {activeBgUrl && (
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{ backgroundColor: THEME_ATMOSPHERE_OVERLAY[palette.id] }}
        />
      )}

      {presetGradient && (
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{ backgroundImage: presetGradient }}
        />
      )}

      {/* Subtle architectural window frame, glass sheen & cozy interior vignette */}
      {activeBgUrl && (
        <div
          className="absolute inset-0 transition-transform duration-300"
          style={{
            transform: interactive
              ? 'scale(1.02) translate3d(calc(var(--cs-px, 0) * -6px), calc(var(--cs-py, 0) * -4px), 0)'
              : undefined,
            boxShadow: 'inset 0 0 120px 24px rgba(14, 11, 9, 0.44)',
          }}
        >
          <div
            className="absolute inset-0 border-[10px] sm:border-[14px] opacity-35"
            style={{
              borderColor:
                palette.id === 'paper' || palette.id === 'sage' ? '#6d5742' : '#231b16',
            }}
          />
          <div
            className="hidden md:block absolute top-0 bottom-0 left-[17%] w-[4px] opacity-[0.17]"
            style={{
              backgroundColor:
                palette.id === 'paper' || palette.id === 'sage' ? '#6d5742' : '#201813',
            }}
          />
          <div
            className="hidden md:block absolute top-0 bottom-0 right-[17%] w-[4px] opacity-[0.17]"
            style={{
              backgroundColor:
                palette.id === 'paper' || palette.id === 'sage' ? '#6d5742' : '#201813',
            }}
          />
        </div>
      )}

      <div
        ref={glowRef}
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: 0 }}
      />
    </div>
  );
}
