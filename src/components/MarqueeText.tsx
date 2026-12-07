import { useEffect, useRef, useState, type CSSProperties } from 'react';

interface MarqueeTextProps {
  text: string;
  className?: string;
}

/**
 * Gently scrolls overflowing track titles back and forth; stays still when text fits.
 */
export function MarqueeText({ text, className = '' }: MarqueeTextProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [shiftPx, setShiftPx] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    const span = textRef.current;
    if (!container || !span) return;

    const measure = () => {
      const overflow = span.scrollWidth - container.clientWidth;
      setShiftPx(overflow > 2 ? -(overflow + 4) : 0);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(span);
    return () => ro.disconnect();
  }, [text]);

  const style: CSSProperties | undefined =
    shiftPx < 0
      ? ({ '--cs-marquee-shift': `${shiftPx}px` } as CSSProperties)
      : undefined;

  return (
    <div ref={containerRef} className={`overflow-hidden whitespace-nowrap ${className}`}>
      <span
        ref={textRef}
        style={style}
        className={`inline-block ${shiftPx < 0 ? 'cs-marquee-active' : ''}`}
      >
        {text}
      </span>
    </div>
  );
}
