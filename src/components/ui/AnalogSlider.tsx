import { useId, type CSSProperties, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export interface AnalogSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
  label: string;
  hideLabel?: boolean;
  icon?: LucideIcon;
  statusHint?: ReactNode;
  ticks?: number;
  format?: (value: number) => string;
  showValue?: boolean;
  disabled?: boolean;
  className?: string;
}

export function AnalogSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  label,
  hideLabel = false,
  icon: Icon,
  statusHint,
  ticks = 4,
  format,
  showValue = true,
  disabled = false,
  className,
}: AnalogSliderProps) {
  const inputId = useId();
  const safeSpan = max - min;
  const pct =
    safeSpan > 0 ? Math.min(100, Math.max(0, ((value - min) / safeSpan) * 100)) : 0;

  return (
    <div className={cn('block', disabled && 'opacity-45', className)}>
      {!hideLabel && (
        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
          <label
            htmlFor={inputId}
            className="inline-flex items-center gap-1 text-muted cursor-pointer min-w-0"
          >
            {Icon && <Icon className="w-3 h-3 shrink-0" strokeWidth={1.75} aria-hidden />}
            <span className="truncate">{label}</span>
            {statusHint}
          </label>
          {showValue && (
            <span className="cs-range-value shrink-0">
              {format ? format(value) : String(value)}
            </span>
          )}
        </div>
      )}

      <input
        id={inputId}
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        aria-label={hideLabel ? label : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
        className="cs-range block w-full"
        style={{ '--val': `${pct.toFixed(2)}%` } as CSSProperties}
      />

      {ticks > 0 && (
        <div
          aria-hidden
          className="cs-range-ticks"
          style={{ '--ticks': ticks } as CSSProperties}
        />
      )}
    </div>
  );
}
