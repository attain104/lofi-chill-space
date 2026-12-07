import type { SpaceTheme } from '../types';

export interface ThemePalette {
  id: SpaceTheme;
  label: string;
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  border: string;
  accent: string;
  selectionBg: string;
}

export const SPACE_THEMES: Record<SpaceTheme, ThemePalette> = {
  paper: {
    id: 'paper',
    label: '晴昼暖纸',
    bg: '#F7F4EC',
    surface: '#FBF9F4',
    ink: '#2B2923',
    muted: '#7A7265',
    border: '#E6DFD1',
    accent: '#8B6A43',
    selectionBg: 'rgba(196, 154, 96, 0.25)',
  },
  sage: {
    id: 'sage',
    label: '雨后雾竹',
    bg: '#EDF2EC',
    surface: '#F4F8F3',
    ink: '#243027',
    muted: '#647467',
    border: '#D5E0D4',
    accent: '#4C7358',
    selectionBg: 'rgba(76, 115, 88, 0.22)',
  },
  dusk: {
    id: 'dusk',
    label: '黄昏暖灯',
    bg: '#23201D',
    surface: '#2C2824',
    ink: '#DFD7CB',
    muted: '#968D80',
    border: '#3E3833',
    accent: '#C69C6D',
    selectionBg: 'rgba(198, 156, 109, 0.28)',
  },
  night: {
    id: 'night',
    label: '深夜星窗',
    bg: '#131518',
    surface: '#1A1D21',
    ink: '#CFD6DE',
    muted: '#7A838E',
    border: '#282D34',
    accent: '#8BA6C4',
    selectionBg: 'rgba(139, 166, 196, 0.26)',
  },
};
