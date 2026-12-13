import type { BuiltinBackgroundId, DiaryMood } from '../types';

export const DIARY_MOOD_META: Record<DiaryMood, { label: string; glyph: string }> = {
  calm: { label: '宁静', glyph: '☁' },
  focused: { label: '心流', glyph: '✦' },
  warm: { label: '温暖', glyph: '☀' },
  inspired: { label: '灵感', glyph: '✧' },
  tired: { label: '微倦', glyph: '☾' },
};

export const SCENE_NAME_MAP: Record<BuiltinBackgroundId, string> = {
  none: '纯色静室',
  'window-rain': '窗畔细雨',
  'misty-hills': '薄雾远山',
  'bamboo-courtyard': '静竹庭院',
  'starlit-horizon': '暮夜星野',
  'sakura-dusk': '樱吹暮色',
  'hearth-cabin': '冬夜暖炉',
};
