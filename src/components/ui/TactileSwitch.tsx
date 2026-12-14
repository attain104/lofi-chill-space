import { useId } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export interface TactileSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  icon?: LucideIcon;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

export function TactileSwitch({
  checked,
  onChange,
  label,
  description,
  icon: Icon,
  size = 'md',
  disabled = false,
  className,
}: TactileSwitchProps) {
  const switchId = useId();

  return (
    <label
      htmlFor={switchId}
      className={cn(
        'flex items-center justify-between gap-3 select-none',
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer',
        className,
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted leading-snug">
          {Icon && <Icon className="w-3.5 h-3.5 shrink-0 text-accent-ink" strokeWidth={1.75} aria-hidden />}
          <span className="text-ink/85">{label}</span>
        </span>
        {description && (
          <span className="block text-[10.5px] text-muted mt-0.5 leading-snug">{description}</span>
        )}
      </span>

      <button
        id={switchId}
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        disabled={disabled}
        data-size={size === 'md' ? undefined : size}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className="cs-switch"
      />
    </label>
  );
}
