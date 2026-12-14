import { useCallback, useEffect, useRef, type KeyboardEvent } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from './cn';

export interface StepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  label?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
}

export function Stepper({
  value,
  min,
  max,
  step = 1,
  unit,
  label,
  onChange,
  disabled = false,
  className,
}: StepperProps) {
  const valueRef = useRef(value);
  valueRef.current = value;

  const delayTimerRef = useRef<number | null>(null);
  const repeatTimerRef = useRef<number | null>(null);
  const didRepeatRef = useRef(false);

  const clamp = useCallback(
    (next: number) => Math.min(max, Math.max(min, next)),
    [min, max],
  );

  const applyDelta = useCallback(
    (delta: number) => {
      const next = clamp(valueRef.current + delta);
      if (next !== valueRef.current) {
        valueRef.current = next;
        onChange(next);
      }
    },
    [clamp, onChange],
  );

  const stopHold = useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (repeatTimerRef.current !== null) {
      window.clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const startHold = (delta: number) => {
    if (disabled) return;
    stopHold();
    didRepeatRef.current = false;
    delayTimerRef.current = window.setTimeout(() => {
      didRepeatRef.current = true;
      applyDelta(delta);
      repeatTimerRef.current = window.setInterval(() => {
        applyDelta(delta);
      }, 80);
    }, 400);
  };

  const handleStepClick = (delta: number) => {
    if (disabled) return;
    if (didRepeatRef.current) {
      didRepeatRef.current = false;
      return;
    }
    applyDelta(delta);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      applyDelta(step);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      applyDelta(-step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(min);
    } else if (e.key === 'End') {
      e.preventDefault();
      onChange(max);
    }
  };

  const atMin = disabled || value <= min;
  const atMax = disabled || value >= max;

  return (
    <div
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuetext={unit ? `${value}${unit}` : String(value)}
      onKeyDown={handleKeyDown}
      className={cn('cs-stepper', disabled && 'opacity-45', className)}
    >
      <button
        type="button"
        tabIndex={-1}
        disabled={atMin}
        aria-label={label ? `减少${label}` : '减少'}
        onPointerDown={() => startHold(-step)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onBlur={stopHold}
        onClick={() => handleStepClick(-step)}
      >
        <Minus className="w-3.5 h-3.5" aria-hidden />
      </button>

      <output className="px-1 text-ink select-none">
        {value}
        {unit && <span className="ml-0.5 text-[10.5px] font-sans text-muted">{unit}</span>}
      </output>

      <button
        type="button"
        tabIndex={-1}
        disabled={atMax}
        aria-label={label ? `增加${label}` : '增加'}
        onPointerDown={() => startHold(step)}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onBlur={stopHold}
        onClick={() => handleStepClick(step)}
      >
        <Plus className="w-3.5 h-3.5" aria-hidden />
      </button>
    </div>
  );
}
