import { forwardRef, type ButtonHTMLAttributes, type CSSProperties } from 'react';
import { cn } from './cn';

export interface SealProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  glyph: string;
  label: string;
  size?: 36 | 44 | 56;
  onClick: () => void;
}

export const Seal = forwardRef<HTMLButtonElement, SealProps>(function Seal(
  { glyph, label, size = 44, onClick, className, style, title, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      onClick={onClick}
      aria-label={label}
      title={title ?? label}
      className={cn('cs-seal', className)}
      style={{ '--_s': `${size}px`, ...style } as CSSProperties}
      {...rest}
    >
      <span aria-hidden>{glyph}</span>
    </button>
  );
});
