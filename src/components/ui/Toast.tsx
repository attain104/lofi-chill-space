import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';
import { cn } from './cn';
import { Surface } from './Surface';

export interface ToastProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  ribbon?: boolean;
  exiting?: boolean;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function Toast({
  title,
  description,
  icon,
  ribbon = false,
  exiting = false,
  action,
  onDismiss,
  dismissLabel = '关闭通知',
  className,
  onMouseEnter,
  onMouseLeave,
}: ToastProps) {
  return (
    <Surface
      as="aside"
      level="capsule"
      role="status"
      aria-live="polite"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn(
        exiting ? 'cs-toast-exit' : 'cs-toast-enter',
        'pointer-events-auto relative flex items-center gap-2.5 h-11 [[data-compact="true"]_&]:h-9 w-full max-w-[360px] px-2.5 overflow-hidden select-none',
        className,
      )}
    >
      {ribbon && (
        <span
          aria-hidden
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-accent"
        />
      )}

      {icon && (
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}

      <div className="min-w-0 flex-1 leading-tight">
        <div className="font-serif text-[13px] font-medium text-ink truncate">{title}</div>
        {description && (
          <p className="text-[11px] text-muted truncate mt-0.5">{description}</p>
        )}
      </div>

      {action && <div className="shrink-0">{action}</div>}

      {onDismiss && (
        <IconButton
          icon={X}
          label={dismissLabel}
          size="sm"
          onClick={onDismiss}
          className="shrink-0"
        />
      )}
    </Surface>
  );
}
