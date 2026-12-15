import { useId } from 'react';

export type TomatoVisualState = 'ripe' | 'growing' | 'outline';

interface WatercolorTomatoIconProps {
  state?: TomatoVisualState;
  /** 0..1 ripening fill ratio when state === 'growing' */
  progress?: number;
  size?: number;
  className?: string;
}

/**
 * Handcrafted botanical watercolor tomato SVG matching the warm Washi watercolor palette.
 * Uses muted persimmon-terracotta (#C85B45) and sage calyx leaves (#5A7A56).
 */
export function WatercolorTomatoIcon({
  state = 'ripe',
  progress = 1,
  size = 18,
  className = '',
}: WatercolorTomatoIconProps) {
  const uid = useId();
  const clipId = `cs-tomato-clip-${uid}`;
  const gradId = `cs-tomato-grad-${uid}`;

  const clamped = Math.min(1, Math.max(0, progress));
  // Tomato body spans y=8.5 to y=26.5 (height = 18)
  const fillTopY = state === 'ripe' ? 8 : state === 'outline' ? 28 : 26.5 - clamped * 18;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id={gradId} cx="36%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#E48869" />
          <stop offset="52%" stopColor="#C85B45" />
          <stop offset="100%" stopColor="#9E3F2E" />
        </radialGradient>
        <clipPath id={clipId}>
          <rect x="2" y={fillTopY} width="28" height="24" />
        </clipPath>
      </defs>

      {/* Soft translucent base silhouette when growing/outline */}
      {state !== 'ripe' && (
        <path
          d="M16 9.2C10.5 8.8 5.2 12.2 5.2 18.2C5.2 23.8 9.9 27.2 16 27.2C22.1 27.2 26.8 23.8 26.8 18.2C26.8 12.2 21.5 8.8 16 9.2Z"
          fill="#C85B45"
          fillOpacity={state === 'growing' ? 0.14 : 0.06}
        />
      )}

      {/* Ripening watercolor body fill */}
      {state !== 'outline' && (
        <g clipPath={`url(#${clipId})`}>
          <path
            d="M16 9.2C10.5 8.8 5.2 12.2 5.2 18.2C5.2 23.8 9.9 27.2 16 27.2C22.1 27.2 26.8 23.8 26.8 18.2C26.8 12.2 21.5 8.8 16 9.2Z"
            fill={`url(#${gradId})`}
          />
          {/* Watercolor specular blush */}
          <ellipse
            cx="11.8"
            cy="15.2"
            rx="3.2"
            ry="2.1"
            transform="rotate(-24 11.8 15.2)"
            fill="#FFF3E4"
            fillOpacity="0.42"
          />
        </g>
      )}

      {/* Hand-drawn warm ink contour */}
      <path
        d="M16 9.2C10.5 8.8 5.2 12.2 5.2 18.2C5.2 23.8 9.9 27.2 16 27.2C22.1 27.2 26.8 23.8 26.8 18.2C26.8 12.2 21.5 8.8 16 9.2Z"
        stroke={state === 'outline' ? 'currentColor' : '#7C3224'}
        strokeOpacity={state === 'outline' ? 0.45 : 0.65}
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sage green calyx leaves & stem */}
      <path
        d="M16 9.5C15.8 7.4 16.5 5.4 18 4.4"
        stroke={state === 'outline' ? 'currentColor' : '#4E6B4B'}
        strokeOpacity={state === 'outline' ? 0.55 : 0.95}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M16 9.4C14 8.2 11.7 8.4 10.3 9.7C12 10.4 14 10.5 16 9.8C18 10.5 20 10.4 21.7 9.7C20.3 8.4 18 8.2 16 9.4Z"
        fill={state === 'outline' ? 'none' : '#64855F'}
        stroke={state === 'outline' ? 'currentColor' : '#435E40'}
        strokeOpacity={state === 'outline' ? 0.5 : 0.85}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path
        d="M16 9.5C15 11 13.7 12.1 12.6 12.6M16 9.5C17 11 18.3 12.1 19.4 12.6"
        stroke={state === 'outline' ? 'currentColor' : '#435E40'}
        strokeOpacity={state === 'outline' ? 0.45 : 0.78}
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface TomatoHarvestRowProps {
  count: number;
  maxVisible?: number;
  size?: number;
  showEmptyPlaceholder?: boolean;
  mutedColor?: string;
}

export function TomatoHarvestRow({
  count,
  maxVisible = 6,
  size = 15,
  showEmptyPlaceholder = false,
  mutedColor,
}: TomatoHarvestRowProps) {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0 && !showEmptyPlaceholder) return null;

  const shown = Math.min(safeCount, maxVisible);
  const overflow = Math.max(0, safeCount - maxVisible);

  return (
    <span className="inline-flex items-center gap-0.5" title={`收获 ${safeCount} 颗番茄`}>
      {safeCount === 0 ? (
        <WatercolorTomatoIcon state="outline" size={size} className="opacity-50" />
      ) : (
        Array.from({ length: shown }, (_, i) => (
          <WatercolorTomatoIcon key={i} state="ripe" size={size} />
        ))
      )}
      {overflow > 0 && (
        <span
          className="font-mono text-[10px] tabular-nums ml-0.5"
          style={{ color: mutedColor }}
        >
          +{overflow}
        </span>
      )}
    </span>
  );
}
