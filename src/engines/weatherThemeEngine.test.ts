import { describe, expect, it } from 'vitest';
import {
  mapWmoCodeToCondition,
  resolveAtmosphereByWeather,
  resolveThemeByTime,
} from './weatherThemeEngine';

describe('weatherThemeEngine', () => {
  it('resolves local time to paper / dusk / night themes', () => {
    expect(resolveThemeByTime(new Date(2026, 4, 15, 9, 30))).toBe('paper');
    expect(resolveThemeByTime(new Date(2026, 4, 15, 16, 59))).toBe('paper');
    expect(resolveThemeByTime(new Date(2026, 4, 15, 17, 0))).toBe('dusk');
    expect(resolveThemeByTime(new Date(2026, 4, 15, 19, 45))).toBe('dusk');
    expect(resolveThemeByTime(new Date(2026, 4, 15, 20, 0))).toBe('night');
    expect(resolveThemeByTime(new Date(2026, 4, 15, 3, 15))).toBe('night');
  });

  it('maps WMO weather codes into expected conditions', () => {
    expect(mapWmoCodeToCondition(0).condition).toBe('clear');
    expect(mapWmoCodeToCondition(3).condition).toBe('cloudy');
    expect(mapWmoCodeToCondition(45).condition).toBe('fog');
    expect(mapWmoCodeToCondition(61).condition).toBe('rain');
    expect(mapWmoCodeToCondition(73).condition).toBe('snow');
    expect(mapWmoCodeToCondition(95)).toEqual({ condition: 'rain', label: '雷雨' });
  });

  it('matches weather atmosphere while respecting bond-locked scenes', () => {
    const baseUnlocked = ['window-rain', 'misty-hills', 'bamboo-courtyard', 'starlit-horizon'];

    // Daytime rain -> sage + window-rain + rain preset
    expect(
      resolveAtmosphereByWeather(
        { condition: 'rain', isDay: true },
        baseUnlocked,
        new Date(2026, 4, 15, 14, 0),
      ),
    ).toEqual({
      theme: 'sage',
      sceneId: 'window-rain',
      presetId: 'rain',
    });

    // Dusk clear sky: falls back to misty-hills when sakura-dusk is locked, uses sakura-dusk when unlocked
    expect(
      resolveAtmosphereByWeather(
        { condition: 'clear', isDay: true },
        baseUnlocked,
        new Date(2026, 4, 15, 18, 0),
      ).sceneId,
    ).toBe('misty-hills');

    expect(
      resolveAtmosphereByWeather(
        { condition: 'clear', isDay: true },
        [...baseUnlocked, 'sakura-dusk'],
        new Date(2026, 4, 15, 18, 0),
      ).sceneId,
    ).toBe('sakura-dusk');

    // Snow falls back unless hearth-cabin is unlocked
    expect(
      resolveAtmosphereByWeather(
        { condition: 'snow', isDay: false },
        [...baseUnlocked, 'hearth-cabin'],
        new Date(2026, 11, 15, 21, 0),
      ),
    ).toEqual({
      theme: 'night',
      sceneId: 'hearth-cabin',
      presetId: 'fireplace',
    });
  });
});
