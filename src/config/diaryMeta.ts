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
  'urban-neon-rain': '霓虹雨夜',
  'cinema-dusk-rooftop': '天台暮幕',
  'dawn-metro-bay': '海湾晨轨',
  'midnight-snow-tower': '雪夜都会',
  'summer-fireworks-town': '夏夜花火',
  'autumn-maple-rain': '初秋枫雨',
  'blue-hour-harbor': '蓝调港湾',
  'midnight-film-skyline': '午夜影院',
  'dawn-cloud-sea': '黎明云海',
};
