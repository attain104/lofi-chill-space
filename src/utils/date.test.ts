import { describe, expect, it } from 'vitest';
import {
  formatCompactTimer,
  formatFocusDuration,
  shiftDateKey,
  toLocalDateKey,
} from './date';

describe('date utils', () => {
  it('formats local Date objects to YYYY-MM-DD keys with zero padding', () => {
    expect(toLocalDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toLocalDateKey(new Date(2026, 11, 31))).toBe('2026-12-31');
  });

  it('shifts date keys accurately across month, year, and leap-year boundaries', () => {
    expect(shiftDateKey('2024-02-28', 1)).toBe('2024-02-29');
    expect(shiftDateKey('2024-02-29', 1)).toBe('2024-03-01');
    expect(shiftDateKey('2025-03-01', -1)).toBe('2025-02-28');
    expect(shiftDateKey('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDateKey('2025-12-31', 1)).toBe('2026-01-01');
  });

  it('formats focus duration for zero, sub-minute, minute, and multi-hour values', () => {
    expect(formatFocusDuration(0)).toBe('0 分');
    expect(formatFocusDuration(-10)).toBe('0 分');
    expect(formatFocusDuration(30)).toBe('<1 分');
    expect(formatFocusDuration(59)).toBe('<1 分');
    expect(formatFocusDuration(60)).toBe('1 分');
    expect(formatFocusDuration(3540)).toBe('59 分');
    expect(formatFocusDuration(3660)).toBe('1 时 01 分');
    expect(formatFocusDuration(7200)).toBe('2 时 00 分');
  });

  it('formats compact timer labels with optional prefix', () => {
    expect(formatCompactTimer(0)).toBe('00:00');
    expect(formatCompactTimer(65)).toBe('01:05');
    expect(formatCompactTimer(1500)).toBe('25:00');
    expect(formatCompactTimer(125, '+')).toBe('+02:05');
    expect(formatCompactTimer(3661, '+')).toBe('+61:01');
  });
});
