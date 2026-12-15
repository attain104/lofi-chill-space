import type { BuiltinBackgroundId } from '../types';

export interface BondLevelSpec {
  level: number;
  title: string;
  minExp: number;
  rewardLabel: string;
}

export const BOND_LEVELS: BondLevelSpec[] = [
  { level: 1, title: '初识窗前', minExp: 0, rewardLabel: '序章《雨声里的协作通话》' },
  { level: 2, title: '渐入佳境', minExp: 50, rewardLabel: '《窗台上的半杯热茶》+ 新窗景「樱吹暮色」' },
  { level: 3, title: '默契同频', minExp: 120, rewardLabel: '《旧磁带与未完稿》+ 新曲目「星夜慢板」' },
  { level: 4, title: '星夜留影', minExp: 360, rewardLabel: '6h 阶梯 · 拍立得相片 / 胶片暗盒' },
  { level: 5, title: '十时默契', minExp: 600, rewardLabel: '10h 阶梯 · 双线首个专属 CG' },
  { level: 6, title: '暖炉长灯', minExp: 1200, rewardLabel: '20h 阶梯 · 冬夜暖炉与双线第六话' },
  { level: 7, title: '深潜同行', minExp: 2100, rewardLabel: '35h 阶梯 · 地球仪 / 黑胶唱机与双线 CG' },
  { level: 8, title: '半百长卷', minExp: 3000, rewardLabel: '50h 阶梯 · 夏夜花火与蓝调港湾' },
  { level: 9, title: '静水流深', minExp: 4200, rewardLabel: '70h 阶梯 · 给未来的短笺与未渲染粗剪盒' },
  { level: 10, title: '守灯挚友', minExp: 5100, rewardLabel: '85h 阶梯 · 专属新曲《秋暮余韵》' },
  { level: 11, title: '百时常明', minExp: 6000, rewardLabel: '100h 阶梯 · 初秋枫雨、午夜影院与终章 CG' },
];

/**
 * Legacy level-based scene unlock mapping (Plan A conservative compatibility):
 * Early Lv.2 retains 'sakura-dusk', while 20h 'hearth-cabin' is governed by milestone m-20h
 * so ~5h of EXP does not spoil the 20h milestone (existing unlocked scenes are always preserved).
 */
export const SCENE_UNLOCK_LEVELS: Partial<Record<BuiltinBackgroundId, number>> = {
  'sakura-dusk': 2,
};

/**
 * Lightweight chapter-ID unlock metadata decoupled from full 24-chapter script text
 * so `useBondStore` stays tiny in the initial boot bundle while `StoryModal` lazy-loads scripts.
 */
export const LEVEL_UNLOCKED_CHAPTERS: ReadonlyArray<{ id: string; unlockLevel: number }> = [
  { id: 'ch1-rain-window', unlockLevel: 1 },
  { id: 'ch2-sakura-tea', unlockLevel: 2 },
  { id: 'ch3-starlit-tape', unlockLevel: 3 },
];

export function computeBondLevel(exp: number): BondLevelSpec {
  let matched = BOND_LEVELS[0]!;
  for (const spec of BOND_LEVELS) {
    if (exp >= spec.minExp) matched = spec;
  }
  return matched;
}

export function getNextBondLevel(level: number): BondLevelSpec | null {
  return BOND_LEVELS.find((s) => s.level === level + 1) ?? null;
}

export function getUnlockedScenesForLevel(level: number): BuiltinBackgroundId[] {
  const base: BuiltinBackgroundId[] = [
    'none',
    'window-rain',
    'misty-hills',
    'bamboo-courtyard',
    'starlit-horizon',
    'urban-neon-rain',
    'cinema-dusk-rooftop',
    'dawn-metro-bay',
    'midnight-snow-tower',
  ];
  const extras = (Object.entries(SCENE_UNLOCK_LEVELS) as Array<[BuiltinBackgroundId, number]>)
    .filter(([, req]) => level >= req)
    .map(([id]) => id);
  return [...base, ...extras];
}

export function getUnlockedChaptersForLevel(level: number): string[] {
  return LEVEL_UNLOCKED_CHAPTERS.filter((ch) => level >= ch.unlockLevel).map((ch) => ch.id);
}

export function getUnlockedTracksForLevel(level: number): string[] {
  return level >= 3 ? ['builtin:starlit-ballad'] : [];
}
