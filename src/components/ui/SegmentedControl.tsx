import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from './cn';

export interface SegmentedOption<T extends string> {
  value: T;
  label?: string;
  icon?: LucideIcon;
  hint?: string;
  badge?: ReactNode;
  live?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<SegmentedOption<T>>;
  variant?: 'groove' | 'tabs';
  size?: 'xs' | 'sm' | 'md';
  block?: boolean;
  'aria-label': string;
  className?: string;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  variant = 'groove',
  size = 'md',
  block = false,
  'aria-label': ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = options.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (index + 1) % count;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (index - 1 + count) % count;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      const target = options[nextIndex];
      if (target) {
        onChange(target.value);
        itemRefs.current[nextIndex]?.focus();
      }
    }
  };

  if (variant === 'tabs') {
    return (
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn('cs-tabs', block && 'w-full', className)}
      >
        {options.map((opt, idx) => {
          const Icon = opt.icon;
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              title={opt.hint ?? opt.label}
              onClick={() => onChange(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={cn(
                'cs-tabs__item inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors',
                block && 'flex-1',
              )}
            >
              {Icon && (
                <Icon
                  className={cn(
                    'w-[15px] h-[15px]',
                    active || opt.live ? 'text-accent-ink' : 'text-muted',
                  )}
                  aria-hidden
                />
              )}
              {opt.label && <span>{opt.label}</span>}
              {opt.badge !== undefined && opt.badge !== null && opt.badge !== false && (
                <span className="font-mono text-[11px] tabular-nums text-muted">{opt.badge}</span>
              )}
              {opt.live && (
                <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-block={block || undefined}
      data-size={size === 'md' ? undefined : size}
      className={cn('cs-seg', className)}
      style={
        {
          '--n': Math.max(1, options.length),
          '--i': activeIndex,
        } as CSSProperties
      }
    >
      <span aria-hidden className="cs-seg__thumb" />
      {options.map((opt, idx) => {
        const Icon = opt.icon;
        const active = opt.value === value;
        const iconSizeClass = size === 'xs' ? 'w-3.5 h-3.5' : 'w-[14px] h-[14px]';
        return (
          <button
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={!opt.label ? (opt.hint ?? String(opt.value)) : undefined}
            tabIndex={active ? 0 : -1}
            title={opt.hint ?? opt.label}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className="cs-seg__item whitespace-nowrap"
          >
            {Icon && (
              <Icon
                className={cn(
                  iconSizeClass,
                  active || opt.live ? 'text-accent-ink' : 'opacity-75',
                )}
                aria-hidden
              />
            )}
            {opt.label && <span className="truncate">{opt.label}</span>}
            {opt.badge !== undefined && opt.badge !== null && opt.badge !== false && (
              <span className="font-mono text-[10px] tabular-nums opacity-70">{opt.badge}</span>
            )}
            {opt.live && (
              <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden />
            )}
          </button>
        );
      })}
    </div>
  );
}
