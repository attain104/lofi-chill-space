import type { ReactNode } from 'react';
import { cn } from './cn';
import { Surface } from './Surface';

export interface DeskObjectPlateProps {
  side: 'left' | 'right';
  orb: ReactNode;
  title: ReactNode;
  meta: ReactNode;
  progress?: number;
  ariaLabel: string;
  onOrbClick?: () => void;
  orbLabel?: string;
  onBodyClick?: () => void;
  bodyLabel?: string;
  className?: string;
}

export function DeskObjectPlate({
  side,
  orb,
  title,
  meta,
  progress,
  ariaLabel,
  onOrbClick,
  orbLabel,
  onBodyClick,
  bodyLabel,
  className,
}: DeskObjectPlateProps) {
  const isLeft = side === 'left';
  const clampedProgress =
    progress !== undefined ? Math.min(1, Math.max(0, progress)) : undefined;

  return (
    <aside
      aria-label={ariaLabel}
      className={cn(
        'group/plate fixed z-20 bottom-[var(--cs-gap-edge)] select-none',
        isLeft ? 'left-[var(--cs-gap-edge)]' : 'right-[var(--cs-gap-edge)]',
        className,
      )}
    >
      <Surface
        level="card"
        className={cn(
          'cs-plate cs-idle-dim relative flex items-center gap-2.5 overflow-hidden',
          isLeft ? 'flex-row' : 'flex-row-reverse',
        )}
      >
        {/* Outer Circular Object (Vinyl / Watch Dial) */}
        {onOrbClick ? (
          <button
            type="button"
            onClick={onOrbClick}
            aria-label={orbLabel}
            title={orbLabel}
            className="cs-tactile-press group/orb relative w-[var(--cs-orb)] h-[var(--cs-orb)] shrink-0 rounded-full flex items-center justify-center"
          >
            {orb}
          </button>
        ) : (
          <div className="relative w-[var(--cs-orb)] h-[var(--cs-orb)] shrink-0 rounded-full flex items-center justify-center">
            {orb}
          </div>
        )}

        {/* Inner Editorial Two-Line Readout (hidden in compact circular mode) */}
        {onBodyClick ? (
          <button
            type="button"
            onClick={onBodyClick}
            aria-label={bodyLabel}
            title={bodyLabel}
            className={cn(
              '[[data-compact="true"]_&]:hidden min-w-0 flex-1 flex flex-col justify-center leading-tight rounded-ctl py-0.5 hover:opacity-85 transition-opacity',
              isLeft ? 'text-left pr-1' : 'text-right pl-1',
            )}
          >
            <div className="font-serif text-[13px] font-medium text-ink truncate">{title}</div>
            <div className="font-mono text-[11px] tabular-nums text-muted truncate mt-0.5">
              {meta}
            </div>
          </button>
        ) : (
          <div
            className={cn(
              '[[data-compact="true"]_&]:hidden min-w-0 flex-1 flex flex-col justify-center leading-tight',
              isLeft ? 'text-left pr-1' : 'text-right pl-1',
            )}
          >
            <div className="font-serif text-[13px] font-medium text-ink truncate">{title}</div>
            <div className="font-mono text-[11px] tabular-nums text-muted truncate mt-0.5">
              {meta}
            </div>
          </div>
        )}

        {/* Shared 2px Accent Progress Hairline (inset 12px left & right; standard window only) */}
        {clampedProgress !== undefined && (
          <div
            aria-hidden="true"
            className="[[data-compact='true']_&]:hidden pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full overflow-hidden bg-ink/[0.08]"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              // keep: dynamic — playback / timer progress bar width
              style={{ width: `${(clampedProgress * 100).toFixed(2)}%` }}
            />
          </div>
        )}
      </Surface>

      {/* Compact Hover Tooltip Capsule (slides inward from the circular orb) */}
      <Surface
        level="capsule"
        aria-hidden="true"
        className={cn(
          'hidden [[data-compact="true"]_&]:flex flex-col justify-center pointer-events-none',
          'absolute top-1/2 -translate-y-1/2 z-30 px-3 py-1.5 max-w-[188px] shadow-cs-2',
          'opacity-0 transition-all duration-150',
          'group-hover/plate:opacity-100 group-focus-within/plate:opacity-100',
          isLeft
            ? 'left-[calc(100%+8px)] -translate-x-1 group-hover/plate:translate-x-0 text-left'
            : 'right-[calc(100%+8px)] translate-x-1 group-hover/plate:translate-x-0 text-right',
        )}
      >
        <div className="font-serif text-[12px] font-medium text-ink truncate">{title}</div>
        <div className="font-mono text-[10.5px] tabular-nums text-muted truncate mt-0.5">
          {meta}
        </div>
      </Surface>
    </aside>
  );
}
