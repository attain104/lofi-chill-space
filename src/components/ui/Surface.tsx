import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ComponentRef,
  type ElementType,
  type ReactElement,
  type Ref,
} from 'react';
import { cn } from './cn';

export type SurfaceLevel = 'dock' | 'card' | 'dialog' | 'capsule';

const LEVEL_CLASS: Record<SurfaceLevel, string> = {
  card: '',
  dock: 'cs-surface--dock',
  dialog: 'cs-surface--dialog',
  capsule: 'cs-surface--capsule',
};

export type SurfaceProps<T extends ElementType = 'div'> = {
  as?: T;
  level?: SurfaceLevel;
  className?: string;
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'className'>;

type PolymorphicSurface = <T extends ElementType = 'div'>(
  props: SurfaceProps<T> & { ref?: Ref<ComponentRef<T>> },
) => ReactElement | null;

const SurfaceInner = forwardRef<HTMLElement, SurfaceProps<ElementType>>(function Surface(
  { as, level = 'card', className, ...rest }: SurfaceProps<ElementType>,
  ref,
) {
  const Component = (as ?? 'div') as ElementType;
  const resolvedLevel: SurfaceLevel = level;
  return (
    <Component
      ref={ref}
      className={cn('cs-surface', LEVEL_CLASS[resolvedLevel], className)}
      {...rest}
    />
  );
});

export const Surface = SurfaceInner as PolymorphicSurface;
