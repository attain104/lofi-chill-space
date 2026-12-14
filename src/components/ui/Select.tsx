import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string> {
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  label: string;
  hideLabel?: boolean;
  leading?: LucideIcon;
  disabled?: boolean;
  className?: string;
  selectClassName?: string;
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  hideLabel = false,
  leading: Leading,
  disabled = false,
  className,
  selectClassName,
}: SelectProps<T>) {
  const selectId = useId();

  return (
    <label
      htmlFor={selectId}
      className={cn(
        'flex items-center gap-2 min-w-0',
        disabled && 'opacity-45 cursor-not-allowed',
        className,
      )}
    >
      {!hideLabel && (
        <span className="inline-flex items-center gap-1.5 shrink-0 text-[11px] text-muted">
          {Leading && (
            <Leading className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} aria-hidden />
          )}
          <span>{label}</span>
        </span>
      )}
      <select
        id={selectId}
        value={value}
        disabled={disabled}
        aria-label={hideLabel ? label : undefined}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn('cs-select min-w-0 flex-1 truncate', selectClassName)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}
