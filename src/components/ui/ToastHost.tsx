import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from './cn';

export type ToastLane = 'notice' | 'reminder';

export interface ToastHostProps {
  lane: ToastLane;
  children: ReactNode;
  className?: string;
}

export function ToastHost({ lane, children, className }: ToastHostProps) {
  return (
    <div
      data-toast-lane={lane}
      className={cn(
        'fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none flex flex-col items-center gap-2',
        lane === 'notice'
          ? 'top-16 [[data-compact="true"]_&]:top-[52px] w-[min(92vw,360px)]'
          : 'bottom-[var(--cs-gap-edge)] max-w-[92vw]',
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Shared auto-dismiss timer for notice toasts:
 * - Default 4500ms duration
 * - Pauses remaining time while pointer hovers
 * - Plays 160ms exit animation before invoking `onDismiss`
 */
export function useTimedToastDismiss(
  activeKey: string | number | null,
  onDismiss: () => void,
  durationMs = 4500,
) {
  const [exiting, setExiting] = useState(false);
  const remainingRef = useRef(durationMs);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const triggerDismiss = useCallback(() => {
    clearTimers();
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      setExiting(false);
      onDismissRef.current();
    }, 160);
  }, [clearTimers]);

  const schedule = useCallback(
    (ms: number) => {
      clearTimers();
      startedAtRef.current = Date.now();
      timerRef.current = window.setTimeout(() => {
        triggerDismiss();
      }, Math.max(0, ms));
    },
    [clearTimers, triggerDismiss],
  );

  useEffect(() => {
    if (activeKey === null) {
      clearTimers();
      setExiting(false);
      return;
    }
    setExiting(false);
    remainingRef.current = durationMs;
    schedule(durationMs);
    return clearTimers;
  }, [activeKey, durationMs, schedule, clearTimers]);

  const pause = useCallback(() => {
    if (timerRef.current === null) return;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(250, remainingRef.current - elapsed);
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const resume = useCallback(() => {
    if (activeKey === null || exiting || timerRef.current !== null) return;
    schedule(remainingRef.current);
  }, [activeKey, exiting, schedule]);

  return { exiting, triggerDismiss, pause, resume };
}
