import { forwardRef, type ButtonHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'tonal' | 'ghost' | 'outline' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'cs-btn--primary',
  tonal: 'cs-btn--tonal',
  ghost: 'cs-btn--ghost',
  outline: 'cs-btn--outline',
  danger: 'cs-btn--danger',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  solid?: boolean;
  leading?: LucideIcon;
  trailing?: LucideIcon;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'ghost',
    size = 'md',
    solid,
    leading: Leading,
    trailing: Trailing,
    loading,
    block,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-size={size === 'md' ? undefined : size}
      data-solid={solid || undefined}
      className={cn('cs-btn', VARIANT_CLASS[variant], block && 'w-full', className)}
      {...rest}
    >
      {loading ? (
        <Loader2 className="animate-spin" aria-hidden />
      ) : (
        Leading && <Leading aria-hidden />
      )}
      {children && <span>{children}</span>}
      {Trailing && !loading && <Trailing aria-hidden />}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon;
  label: string;
  size?: 'sm' | 'md';
  active?: boolean;
  badge?: boolean | number;
  ribbon?: boolean;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    icon: Icon,
    label,
    size = 'md',
    active,
    badge,
    ribbon,
    className,
    type = 'button',
    title,
    ...rest
  },
  ref,
) {
  const showBadge = typeof badge === 'number' ? badge > 0 : Boolean(badge);
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={title ?? label}
      aria-pressed={active ?? undefined}
      data-size={size === 'md' ? undefined : size}
      data-active={active || undefined}
      data-ribbon={ribbon || undefined}
      className={cn('cs-btn cs-icon-btn', className)}
      {...rest}
    >
      <Icon aria-hidden />
      {showBadge && <span data-badge="" aria-hidden />}
    </button>
  );
});
