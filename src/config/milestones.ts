import type { BuiltinBackgroundId, BuiltinLofiTrackId, FocusSession } from '../types';

export interface MilestoneRewards {
  scenes?: BuiltinBackgroundId[];
  tracks?: BuiltinLofiTrackId[];
  props?: string[];
  chapters?: string[];
  expressions?: string[];
  badgeTitle?: string;
}

export interface MilestoneSpec {
  id: string;
  order: number;
  hoursLabel: string;
  thresholdSec: number;
  title: string;
  subtitle: string;
  rewards: MilestoneRewards;
}

export interface HiddenMilestoneContext {
  sessions: FocusSession[];
  completedPomodoros: number;
  verifiedFocusSec: number;
}

export interface HiddenMilestoneSpec {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  hint: string;
  shortBadge: string;
  unlockConditionLabel: string;
  check: (ctx: HiddenMilestoneContext) => boolean;
  rewards: MilestoneRewards;
}

/**
 * Tunable progression weights.
 * Completing real Pomodoro rounds awards 1.5x focus progression credit so
 * intentional focus blocks progress noticeably faster than passive idling.
 */
export const FOCUS_PROGRESSION_CONFIG = {
  pomodoroMultiplier: 1.5,
  stopwatchGoalMultiplier: 1.25,
  baseMultiplier: 1.0,
  referencePomodoroSec: 25 * 60,
  /** Extra 0.5x bonus credit (12.5m) for completed Pomodoros tracked outside raw sessions */
  fallbackPomodoroBonusSec: Math.round(25 * 60 * 0.5),
  /** Rain-themed scenes eligible for the hidden rain-streak milestone */
  rainSceneIds: ['window-rain', 'urban-neon-rain', 'autumn-maple-rain'] as readonly BuiltinBackgroundId[],
  nightLampHours: { start: 22, end: 5 },
  nightLampMinTotalSec: 30 * 60,
  rainStreakTargetCount: 3,
  zeroInterruptMinSessionSec: 20 * 60,
  zeroInterruptTargetSessions: 3,
  zeroInterruptSingleDeepSec: 45 * 60,
  steadyDaysTarget: 21,
  steadyDayMinSec: 60,
} as const;

/** Human-readable labels for declarative reward preview chips. */
export const MILESTONE_SCENE_LABELS: Record<BuiltinBackgroundId, string> = {
  none: '纯色静室',
  'misty-hills': '薄雾远山',
  'window-rain': '窗畔细雨',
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

export const MILESTONE_TRACK_LABELS: Record<BuiltinLofiTrackId, string> = {
  'warm-rhodes': '黄昏电钢',
  'rainy-jazz': '雨窗爵士',
  'midnight-tape': '深夜磁带',
  'morning-matcha': '晨雾清茶',
  'starlit-ballad': '星夜慢板',
  'autumn-twilight': '秋暮余韵',
};

export const MILESTONE_PROP_LABELS: Record<string, string> = {
  'xiaoyu:calendar': '台历（小屿）',
  'xiaoyu:cat': '窗台橘猫（小屿）',
  'xiaoyu:candle': '香薰蜡烛（小屿）',
  'xiaoyu:cassette': '复古磁带机（小屿）',
  'xiaoyu:polaroid': '拍立得相片（小屿）',
  'xiaoyu:kettle': '黄铜手冲壶（小屿）',
  'xiaoyu:vase': '干花玻璃瓶（小屿）',
  'xiaoyu:globe': '复古地球仪（小屿）',
  'eri:clock': '翻页时钟（绘里）',
  'eri:cat': '窗边黑猫（绘里）',
  'eri:cradle': '牛顿摆（绘里）',
  'eri:camera': '旧摄像机（绘里）',
  'eri:filmcan': '胶片暗盒（绘里）',
  'eri:handheld': '像素掌机（绘里）',
  'eri:hourglass': '玻璃沙漏（绘里）',
  'eri:turntable': '黑胶唱机（绘里）',
};

export const MILESTONE_EXPRESSION_LABELS: Record<string, string> = {
  think: '沉思神情',
  cool: '从容侧目',
  smirk: '微扬嘴角',
  blush: '微红脸颊',
};

/**
 * Main 0h -> 100h milestone ladder (100% data-driven).
 * Modifying thresholds or rewards here automatically updates stores, unlocks,
 * TimerPopover previews, StoryModal roadmap, InsightsModal, and WindowSceneTab.
 */
export const MILESTONE_TRACK: MilestoneSpec[] = [
  {
    id: 'm-00h',
    order: 0,
    hoursLabel: '0h',
    thresholdSec: 0,
    title: '初次落座',
    subtitle: '推开窗前书桌，第一盏暖灯为你亮起。',
    rewards: {
      props: ['xiaoyu:calendar', 'xiaoyu:cat', 'eri:clock', 'eri:cat'],
      chapters: ['ch1-rain-window', 'eri-ch01-late-frame'],
      badgeTitle: '窗前初见',
    },
  },
  {
    id: 'm-01h',
    order: 1,
    hoursLabel: '1h',
    thresholdSec: 3600,
    title: '一小时微光',
    subtitle: '跨过开头的空白页，呼吸和节拍渐渐对齐。',
    rewards: {
      props: ['xiaoyu:candle', 'eri:cradle'],
      chapters: ['ch-xy-02-candle', 'eri-ch02-cradle-beat'],
      badgeTitle: '初入节律',
    },
  },
  {
    id: 'm-03h',
    order: 2,
    hoursLabel: '3h',
    thresholdSec: 10800,
    title: '暮樱同频',
    subtitle: '几轮番茄走过，斜坡晚樱与旧镜头都记住了你的节奏。',
    rewards: {
      scenes: ['sakura-dusk'],
      props: ['xiaoyu:cassette', 'eri:camera'],
      chapters: ['ch2-sakura-tea', 'eri-ch03-camera-reel'],
      badgeTitle: '暮樱同频',
    },
  },
  {
    id: 'm-06h',
    order: 3,
    hoursLabel: '6h',
    thresholdSec: 21600,
    title: '星夜留影',
    subtitle: '底噪缓慢流淌，旧磁带与未显影胶卷被重新摆上桌面。',
    rewards: {
      tracks: ['starlit-ballad'],
      props: ['xiaoyu:polaroid', 'eri:filmcan'],
      chapters: ['ch3-starlit-tape', 'eri-ch04-film-canister'],
      expressions: ['think'],
      badgeTitle: '星夜留影',
    },
  },
  {
    id: 'm-10h',
    order: 4,
    hoursLabel: '10h',
    thresholdSec: 36000,
    title: '十时默契',
    subtitle: '铜壶轻沸、天台起风，双线首个专属 CG 记忆点解锁。',
    rewards: {
      props: ['xiaoyu:kettle', 'eri:handheld'],
      chapters: ['ch-xy-05-kettle-cg', 'eri-ch05-rooftop-handheld'],
      expressions: ['cool'],
      badgeTitle: '十时默契',
    },
  },
  {
    id: 'm-20h',
    order: 5,
    hoursLabel: '20h',
    thresholdSec: 72000,
    title: '暖炉与沙漏',
    subtitle: '无论窗外阴晴冷暖，书桌这一隅始终稳稳留着暖光。',
    rewards: {
      scenes: ['hearth-cabin'],
      props: ['xiaoyu:vase', 'eri:hourglass'],
      chapters: ['ch4-hearth-cabin', 'eri-ch06-glass-sand'],
      badgeTitle: '暖炉长灯',
    },
  },
  {
    id: 'm-35h',
    order: 6,
    hoursLabel: '35h',
    thresholdSec: 126000,
    title: '深潜同行',
    subtitle: '地球仪转动经纬，黑胶唱针落下，第二组专属 CG 解锁。',
    rewards: {
      props: ['xiaoyu:globe', 'eri:turntable'],
      chapters: ['ch-xy-07-globe-cg', 'eri-ch07-vinyl-cut'],
      expressions: ['smirk'],
      badgeTitle: '深潜同行',
    },
  },
  {
    id: 'm-50h',
    order: 7,
    hoursLabel: '50h',
    thresholdSec: 180000,
    title: '半百长卷',
    subtitle: '五十小时的伏案与远望，夏夜花火与蓝调港湾同时为你展开。',
    rewards: {
      scenes: ['summer-fireworks-town', 'blue-hour-harbor'],
      chapters: ['ch-xy-08-fireworks', 'eri-ch08-blue-harbor'],
      badgeTitle: '半百长卷',
    },
  },
  {
    id: 'm-70h',
    order: 8,
    hoursLabel: '70h',
    thresholdSec: 252000,
    title: '静水流深',
    subtitle: '习惯早已内化为安静的底气，给未来的短笺、未渲染粗剪盒与书桌留痕在此交汇。',
    rewards: {
      chapters: ['ch5-future-letter', 'eri-ch09-unrendered-reel'],
      badgeTitle: '静水流深',
    },
  },
  {
    id: 'm-85h',
    order: 9,
    hoursLabel: '85h',
    thresholdSec: 306000,
    title: '百时前夜',
    subtitle: '距离一百小时只剩最后一程，专属新曲《秋暮余韵》与微红神情一并解锁。',
    rewards: {
      tracks: ['autumn-twilight'],
      expressions: ['blush'],
      badgeTitle: '守灯挚友',
    },
  },
  {
    id: 'm-100h',
    order: 10,
    hoursLabel: '100h',
    thresholdSec: 360000,
    title: '百时常明',
    subtitle: '一百小时的陪伴见证四季流转，初秋枫雨、午夜影院与终章 CG 尽数解锁。',
    rewards: {
      scenes: ['autumn-maple-rain', 'midnight-film-skyline'],
      chapters: ['ch-xy-10-maple-100h', 'eri-ch10-midnight-skyline-100h'],
      badgeTitle: '百时常明',
    },
  },
];

function isNightHour(startTime: number): boolean {
  const hour = new Date(startTime).getHours();
  return (
    hour >= FOCUS_PROGRESSION_CONFIG.nightLampHours.start ||
    hour < FOCUS_PROGRESSION_CONFIG.nightLampHours.end
  );
}

/**
 * Condition-triggered hidden milestones that reward meaningful focus rituals
 * independently of the main hour ladder.
 */
export const HIDDEN_MILESTONES: HiddenMilestoneSpec[] = [
  {
    id: 'h-night-lamps',
    order: 101,
    title: '深夜守灯人',
    subtitle: '在城市熄灯后的深夜里，与两盏暖灯静静守候同一片夜色。',
    hint: '在 22:00 至次日 05:00 之间累计专注满 30 分钟即可触发。',
    shortBadge: '深夜',
    unlockConditionLabel: '22:00–05:00 累计专注 30 分钟解锁',
    check: (ctx) => {
      let nightSec = 0;
      for (const s of ctx.sessions) {
        const dur = safeDuration(s.durationSec);
        if (dur >= 30 && isNightHour(s.startTime)) {
          nightSec += dur;
        }
      }
      return nightSec >= FOCUS_PROGRESSION_CONFIG.nightLampMinTotalSec;
    },
    rewards: {
      chapters: ['hidden-night-lamps'],
      badgeTitle: '深夜守灯人',
    },
  },
  {
    id: 'h-rain-streak',
    order: 102,
    title: '雨声里的三轮胶片',
    subtitle: '在落雨的窗景下连续完成三轮专注目标，雨点替你打着节拍。',
    hint: '在雨景窗外（窗畔细雨 / 霓虹雨夜 / 初秋枫雨）累计完成 3 轮目标解锁。',
    shortBadge: '雨景×3',
    unlockConditionLabel: '雨景窗外完成 3 轮专注目标解锁',
    check: (ctx) => {
      const rainSet = new Set<BuiltinBackgroundId>(FOCUS_PROGRESSION_CONFIG.rainSceneIds);
      const rainGoals = ctx.sessions.filter(
        (s) => s.completedGoal && s.sceneId && rainSet.has(s.sceneId),
      ).length;
      return rainGoals >= FOCUS_PROGRESSION_CONFIG.rainStreakTargetCount;
    },
    rewards: {
      chapters: ['hidden-rain-streak'],
      badgeTitle: '雨窗留声',
    },
  },
  {
    id: 'h-zero-interrupt',
    order: 103,
    title: '无杂音的心流频段',
    subtitle: '没有中途停顿与分心，把整段安静完整留给手头的事。',
    hint: '完成 3 次不少于 20 分钟且 0 暂停的专注，或单次 45 分钟 0 暂停解锁。',
    shortBadge: '0暂停',
    unlockConditionLabel: '3 次 20m+ 零暂停（或单次 45m+ 零暂停）解锁',
    check: (ctx) => {
      let cleanRounds = 0;
      for (const s of ctx.sessions) {
        const dur = safeDuration(s.durationSec);
        if (s.interruptions === 0) {
          if (dur >= FOCUS_PROGRESSION_CONFIG.zeroInterruptSingleDeepSec) {
            return true;
          }
          if (dur >= FOCUS_PROGRESSION_CONFIG.zeroInterruptMinSessionSec) {
            cleanRounds += 1;
          }
        }
      }
      return cleanRounds >= FOCUS_PROGRESSION_CONFIG.zeroInterruptTargetSessions;
    },
    rewards: {
      chapters: ['hidden-zero-interrupt'],
      badgeTitle: '澄明频段',
    },
  },
  {
    id: 'h-steady-21d',
    order: 104,
    title: '云海破晓的约定',
    subtitle: '二十一个不同日期的重逢，把短暂的热情酿成细水长流的习惯。',
    hint: '在 21 个不同日期回到窗前专注（每日至少 1 分钟）即可解锁隐藏窗景与短篇。',
    shortBadge: '21天',
    unlockConditionLabel: '21 天打卡隐藏解锁',
    check: (ctx) => {
      const dayTotals = new Map<string, number>();
      for (const s of ctx.sessions) {
        const dur = safeDuration(s.durationSec);
        if (dur <= 0 || !s.date) continue;
        dayTotals.set(s.date, (dayTotals.get(s.date) ?? 0) + dur);
      }
      let qualifiedDays = 0;
      for (const total of dayTotals.values()) {
        if (total >= FOCUS_PROGRESSION_CONFIG.steadyDayMinSec) {
          qualifiedDays += 1;
        }
      }
      return qualifiedDays >= FOCUS_PROGRESSION_CONFIG.steadyDaysTarget;
    },
    rewards: {
      scenes: ['dawn-cloud-sea'],
      chapters: ['hidden-steady-21d'],
      badgeTitle: '云海行者',
    },
  },
];

function safeDuration(sec: number): number {
  return Number.isFinite(sec) && sec > 0 ? sec : 0;
}

/**
 * Computes effective progression seconds from recorded sessions & completed Pomodoros.
 * Real completed Pomodoro sessions receive 1.5x credit; completed Stopwatch goals
 * receive 1.25x credit; passive sessions receive 1.0x credit.
 */
export function computeEffectiveFocusSec(
  sessions: FocusSession[],
  completedPomodoros = 0,
): number {
  let effective = 0;
  let sessionPomodoros = 0;

  for (const s of sessions) {
    const dur = safeDuration(s.durationSec);
    if (dur <= 0) continue;

    if (s.trackingMode === 'pomodoro' && s.completedGoal) {
      effective += dur * FOCUS_PROGRESSION_CONFIG.pomodoroMultiplier;
      sessionPomodoros += 1;
    } else if (s.trackingMode === 'stopwatch' && s.completedGoal) {
      effective += dur * FOCUS_PROGRESSION_CONFIG.stopwatchGoalMultiplier;
    } else {
      effective += dur * FOCUS_PROGRESSION_CONFIG.baseMultiplier;
    }
  }

  const safeCompleted = Number.isFinite(completedPomodoros) ? Math.max(0, Math.floor(completedPomodoros)) : 0;
  const extraPomodoros = Math.max(0, safeCompleted - sessionPomodoros);
  if (extraPomodoros > 0) {
    effective += extraPomodoros * FOCUS_PROGRESSION_CONFIG.fallbackPomodoroBonusSec;
  }

  return Math.max(0, Math.round(effective));
}

export interface AggregatedMilestoneRewards {
  scenes: BuiltinBackgroundId[];
  tracks: BuiltinLofiTrackId[];
  props: string[];
  chapters: string[];
  hiddenChapters: string[];
  expressions: string[];
  badges: string[];
}

export function getUnlockedRewards(unlockedIds: Iterable<string>): AggregatedMilestoneRewards {
  const idSet = new Set(unlockedIds);
  const scenes: BuiltinBackgroundId[] = [];
  const tracks: BuiltinLofiTrackId[] = [];
  const props: string[] = [];
  const chapters: string[] = [];
  const hiddenChapters: string[] = [];
  const expressions: string[] = [];
  const badges: string[] = [];

  const pushUnique = <T,>(arr: T[], item: T) => {
    if (!arr.includes(item)) arr.push(item);
  };

  for (const m of MILESTONE_TRACK) {
    if (!idSet.has(m.id)) continue;
    for (const s of m.rewards.scenes ?? []) pushUnique(scenes, s);
    for (const t of m.rewards.tracks ?? []) pushUnique(tracks, t);
    for (const p of m.rewards.props ?? []) pushUnique(props, p);
    for (const c of m.rewards.chapters ?? []) pushUnique(chapters, c);
    for (const e of m.rewards.expressions ?? []) pushUnique(expressions, e);
    if (m.rewards.badgeTitle) pushUnique(badges, m.rewards.badgeTitle);
  }

  for (const h of HIDDEN_MILESTONES) {
    if (!idSet.has(h.id)) continue;
    for (const s of h.rewards.scenes ?? []) pushUnique(scenes, s);
    for (const t of h.rewards.tracks ?? []) pushUnique(tracks, t);
    for (const p of h.rewards.props ?? []) pushUnique(props, p);
    for (const c of h.rewards.chapters ?? []) pushUnique(hiddenChapters, c);
    for (const e of h.rewards.expressions ?? []) pushUnique(expressions, e);
    if (h.rewards.badgeTitle) pushUnique(badges, h.rewards.badgeTitle);
  }

  return { scenes, tracks, props, chapters, hiddenChapters, expressions, badges };
}

export interface MilestoneEvaluationInput {
  sessions: FocusSession[];
  completedPomodoros?: number;
  existingVerifiedFocusSec?: number;
  previouslyUnlockedIds?: Iterable<string>;
}

export interface MilestoneEvaluationResult {
  effectiveFocusSec: number;
  unlockedMainIds: string[];
  unlockedHiddenIds: string[];
  unlockedIds: string[];
  newlyUnlockedMain: MilestoneSpec[];
  newlyUnlockedHidden: HiddenMilestoneSpec[];
  rewards: AggregatedMilestoneRewards;
}

export function evaluateMilestones(input: MilestoneEvaluationInput): MilestoneEvaluationResult {
  const prevSet = new Set(input.previouslyUnlockedIds ?? []);
  const computedEffective = computeEffectiveFocusSec(
    input.sessions,
    input.completedPomodoros ?? 0,
  );
  const existingSec = safeDuration(input.existingVerifiedFocusSec ?? 0);
  const effectiveFocusSec = Math.max(existingSec, computedEffective);

  const unlockedMainIds: string[] = [];
  const newlyUnlockedMain: MilestoneSpec[] = [];

  for (const m of MILESTONE_TRACK) {
    const already = prevSet.has(m.id);
    const reached = already || effectiveFocusSec >= m.thresholdSec;
    if (reached) {
      unlockedMainIds.push(m.id);
      if (!already) {
        newlyUnlockedMain.push(m);
      }
    }
  }

  const hiddenCtx: HiddenMilestoneContext = {
    sessions: input.sessions,
    completedPomodoros: input.completedPomodoros ?? 0,
    verifiedFocusSec: effectiveFocusSec,
  };

  const unlockedHiddenIds: string[] = [];
  const newlyUnlockedHidden: HiddenMilestoneSpec[] = [];

  for (const h of HIDDEN_MILESTONES) {
    const already = prevSet.has(h.id);
    const reached = already || h.check(hiddenCtx);
    if (reached) {
      unlockedHiddenIds.push(h.id);
      if (!already) {
        newlyUnlockedHidden.push(h);
      }
    }
  }

  const unlockedIds = [...unlockedMainIds, ...unlockedHiddenIds];
  const rewards = getUnlockedRewards(unlockedIds);

  return {
    effectiveFocusSec,
    unlockedMainIds,
    unlockedHiddenIds,
    unlockedIds,
    newlyUnlockedMain,
    newlyUnlockedHidden,
    rewards,
  };
}

export function describeMilestoneRewards(rewards: MilestoneRewards): string[] {
  const chips: string[] = [];
  for (const sceneId of rewards.scenes ?? []) {
    chips.push(`窗景「${MILESTONE_SCENE_LABELS[sceneId] ?? sceneId}」`);
  }
  for (const trackId of rewards.tracks ?? []) {
    chips.push(`曲目「${MILESTONE_TRACK_LABELS[trackId] ?? trackId}」`);
  }
  if (rewards.props && rewards.props.length > 0) {
    const labels = rewards.props.map((id) => MILESTONE_PROP_LABELS[id] ?? id);
    chips.push(labels.length <= 2 ? `桌件 ${labels.join(' / ')}` : `桌件 ×${labels.length}`);
  }
  if (rewards.chapters && rewards.chapters.length > 0) {
    chips.push(rewards.chapters.length > 1 ? `双线故事 ×${rewards.chapters.length}` : '专属剧情');
  }
  if (rewards.expressions && rewards.expressions.length > 0) {
    const expLabels = rewards.expressions.map((e) => MILESTONE_EXPRESSION_LABELS[e] ?? e);
    chips.push(`神情「${expLabels.join('、')}」`);
  }
  if (chips.length === 0 && rewards.badgeTitle) {
    chips.push(`称号「${rewards.badgeTitle}」`);
  }
  return chips;
}

export interface NextMilestoneProgress {
  current: MilestoneSpec;
  next: MilestoneSpec | null;
  remainingSec: number;
  remainingPomodoros: number;
  ratio: number;
  rewardPreview: string[];
}

export function getNextMilestoneProgress(
  verifiedFocusSec: number,
  unlockedIds: Iterable<string> = [],
  pomodoroMinutes = 25,
): NextMilestoneProgress {
  const safeSec = safeDuration(verifiedFocusSec);
  const unlockedSet = new Set(unlockedIds);

  let current = MILESTONE_TRACK[0]!;
  let next: MilestoneSpec | null = null;

  for (const spec of MILESTONE_TRACK) {
    const isUnlocked = unlockedSet.has(spec.id) || safeSec >= spec.thresholdSec;
    if (isUnlocked) {
      current = spec;
    } else if (!next) {
      next = spec;
    }
  }

  if (!next) {
    return {
      current,
      next: null,
      remainingSec: 0,
      remainingPomodoros: 0,
      ratio: 1,
      rewardPreview: [],
    };
  }

  const remainingSec = Math.max(0, Math.ceil(next.thresholdSec - safeSec));
  const span = Math.max(1, next.thresholdSec - current.thresholdSec);
  const ratio = Math.min(1, Math.max(0, (safeSec - current.thresholdSec) / span));

  const safePomoMin = Number.isFinite(pomodoroMinutes) && pomodoroMinutes > 0 ? pomodoroMinutes : 25;
  const effectivePerPomodoroSec =
    safePomoMin * 60 * FOCUS_PROGRESSION_CONFIG.pomodoroMultiplier;
  const remainingPomodoros =
    remainingSec <= 0 ? 0 : Math.ceil(remainingSec / effectivePerPomodoroSec);

  return {
    current,
    next,
    remainingSec,
    remainingPomodoros,
    ratio,
    rewardPreview: describeMilestoneRewards(next.rewards),
  };
}

export function getMilestoneById(id: string | undefined): MilestoneSpec | undefined {
  if (!id) return undefined;
  return MILESTONE_TRACK.find((m) => m.id === id);
}

export function getHiddenMilestoneById(id: string | undefined): HiddenMilestoneSpec | undefined {
  if (!id) return undefined;
  return HIDDEN_MILESTONES.find((m) => m.id === id);
}

export interface SceneUnlockRequirement {
  milestoneId: string;
  isHidden: boolean;
  shortBadge: string;
  unlockHint: string;
  thresholdSec: number | null;
}

/**
 * Dynamically resolves unlock requirement for any window scene from MILESTONE_TRACK
 * and HIDDEN_MILESTONES (zero hardcoded scene rules in UI components).
 */
export function getSceneUnlockRequirement(
  sceneId: BuiltinBackgroundId,
): SceneUnlockRequirement | null {
  for (const m of MILESTONE_TRACK) {
    if (m.rewards.scenes?.includes(sceneId)) {
      return {
        milestoneId: m.id,
        isHidden: false,
        shortBadge: m.hoursLabel,
        unlockHint: `累计专注 ${m.hoursLabel} 解锁`,
        thresholdSec: m.thresholdSec,
      };
    }
  }

  for (const h of HIDDEN_MILESTONES) {
    if (h.rewards.scenes?.includes(sceneId)) {
      return {
        milestoneId: h.id,
        isHidden: true,
        shortBadge: h.shortBadge,
        unlockHint: h.unlockConditionLabel,
        thresholdSec: null,
      };
    }
  }

  return null;
}

/**
 * Formats large cumulative durations cleanly from seconds up to 10,000h+
 * without overflow, scientific notation, or NaN.
 */
export function formatFocusHoursCompact(totalSec: number): string {
  const safe = safeDuration(totalSec);
  if (safe < 60) return `${Math.floor(safe)} 秒`;
  const totalMins = Math.floor(safe / 60);
  if (totalMins < 60) return `${totalMins} 分钟`;
  const hrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  if (hrs >= 100) {
    return `${hrs.toLocaleString('en-US')} 小时`;
  }
  return remMins > 0 ? `${hrs}h ${String(remMins).padStart(2, '0')}m` : `${hrs} 小时`;
}

export function formatRemainingCountdown(remainingSec: number): string {
  const safe = safeDuration(remainingSec);
  if (safe <= 0) return '即将解锁';
  const totalMins = Math.ceil(safe / 60);
  if (totalMins < 60) return `${totalMins} 分钟`;
  const hrs = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  if (hrs >= 100) {
    return `${hrs.toLocaleString('en-US')} 小时`;
  }
  return remMins > 0 ? `${hrs} 小时 ${remMins} 分` : `${hrs} 小时`;
}

export interface Post100hCycleInfo {
  reached100h: boolean;
  cycleIndex: number;
  title: string;
  currentHours: number;
  nextTargetHours: number;
  remainingSec: number;
  ratio: number;
}

const POST_100H_THRESHOLD_SEC = 360_000;
const POST_100H_STEP_SEC = 25 * 3600; // Every +25h past 100h

/**
 * Endless post-100h companion cycle ("百时余韵 · 第 N 程") so 100h+ veterans
 * still have a calm, poetic sense of forward motion every +25h.
 */
export function getPost100hCycleInfo(verifiedFocusSec: number): Post100hCycleInfo {
  const safeSec = safeDuration(verifiedFocusSec);
  if (safeSec < POST_100H_THRESHOLD_SEC) {
    return {
      reached100h: false,
      cycleIndex: 0,
      title: '百时之前',
      currentHours: Math.floor(safeSec / 3600),
      nextTargetHours: 100,
      remainingSec: Math.max(0, POST_100H_THRESHOLD_SEC - safeSec),
      ratio: Math.min(1, safeSec / POST_100H_THRESHOLD_SEC),
    };
  }
  const extraSec = safeSec - POST_100H_THRESHOLD_SEC;
  const completedCycles = Math.floor(extraSec / POST_100H_STEP_SEC);
  const cycleIndex = completedCycles + 1;
  const intoCurrentCycle = extraSec - completedCycles * POST_100H_STEP_SEC;
  const remainingSec = Math.max(0, Math.ceil(POST_100H_STEP_SEC - intoCurrentCycle));
  return {
    reached100h: true,
    cycleIndex,
    title: `百时余韵 · 第 ${cycleIndex} 程`,
    currentHours: Math.floor(safeSec / 3600),
    nextTargetHours: 100 + cycleIndex * 25,
    remainingSec,
    ratio: Math.min(1, Math.max(0, intoCurrentCycle / POST_100H_STEP_SEC)),
  };
}

export interface RoundSettlementLedger {
  actualSec: number;
  bonusSec: number;
  totalCreditedSec: number;
  multiplier: number;
  nextMilestoneTitle: string | null;
  nextMilestoneHoursLabel: string | null;
  remainingSecAfter: number;
  remainingPomodorosAfter: number;
  reachedNextMilestone: boolean;
}

/**
 * Produces an explainable settlement breakdown for ReminderOverlay:
 * e.g. "本轮专注 25m + 番茄加成 12.5m → 距下一解锁还差 XX 分钟".
 */
export function computeRoundSettlement(input: {
  mode: 'pomodoro' | 'stopwatch' | 'passive';
  actualSec: number;
  verifiedFocusSecAfter: number;
  unlockedMilestones?: Iterable<string>;
  pomodoroMinutes?: number;
}): RoundSettlementLedger {
  const actualSec = safeDuration(input.actualSec);
  const multiplier =
    input.mode === 'pomodoro'
      ? FOCUS_PROGRESSION_CONFIG.pomodoroMultiplier
      : input.mode === 'stopwatch'
        ? FOCUS_PROGRESSION_CONFIG.stopwatchGoalMultiplier
        : FOCUS_PROGRESSION_CONFIG.baseMultiplier;
  const totalCreditedSec = Math.round(actualSec * multiplier);
  const bonusSec = Math.max(0, totalCreditedSec - Math.round(actualSec));
  const beforeSec = Math.max(0, safeDuration(input.verifiedFocusSecAfter) - totalCreditedSec);
  const prevNext = getNextMilestoneProgress(
    beforeSec,
    input.unlockedMilestones ?? [],
    input.pomodoroMinutes ?? 25,
  );
  const afterNext = getNextMilestoneProgress(
    input.verifiedFocusSecAfter,
    input.unlockedMilestones ?? [],
    input.pomodoroMinutes ?? 25,
  );
  const reachedNextMilestone = Boolean(
    prevNext.next && (!afterNext.next || afterNext.next.id !== prevNext.next.id),
  );

  return {
    actualSec: Math.round(actualSec),
    bonusSec,
    totalCreditedSec,
    multiplier,
    nextMilestoneTitle: afterNext.next?.title ?? null,
    nextMilestoneHoursLabel: afterNext.next?.hoursLabel ?? null,
    remainingSecAfter: afterNext.remainingSec,
    remainingPomodorosAfter: afterNext.remainingPomodoros,
    reachedNextMilestone,
  };
}

export interface StoryKeepsakeSpec {
  id: string;
  chapterId: string;
  packId: 'xiaoyu' | 'eri' | 'shared';
  milestoneLabel: string;
  title: string;
  quote: string;
}

/**
 * Story keepsakes that materialize subtly near the companion stage once the user
 * reads key milestone chapters, allowing one-click story recall or personal hiding.
 */
export const STORY_KEEPSAKES: StoryKeepsakeSpec[] = [
  {
    id: 'keepsake-xy-10h',
    chapterId: 'ch-xy-05-kettle-cg',
    packId: 'xiaoyu',
    milestoneLabel: '10h',
    title: '黄铜滤杯印记',
    quote: '水倒得刚好，才会萃出最干净的回甘。',
  },
  {
    id: 'keepsake-xy-20h',
    chapterId: 'ch4-hearth-cabin',
    packId: 'xiaoyu',
    milestoneLabel: '20h',
    title: '炉火干花笺',
    quote: '外面的世界再冷，桌前这一隅永远是暖的。',
  },
  {
    id: 'keepsake-xy-35h',
    chapterId: 'ch-xy-07-globe-cg',
    packId: 'xiaoyu',
    milestoneLabel: '35h',
    title: '黄铜航海夹',
    quote: '现在啃下的每一页，都是在给将来画航海图。',
  },
  {
    id: 'keepsake-xy-70h',
    chapterId: 'ch5-future-letter',
    packId: 'xiaoyu',
    milestoneLabel: '70h',
    title: '给未来的短笺',
    quote: '别忘记你在安静里积攒下来的底气。',
  },
  {
    id: 'keepsake-xy-100h',
    chapterId: 'ch-xy-10-maple-100h',
    packId: 'xiaoyu',
    milestoneLabel: '100h',
    title: '百时枫叶标本',
    quote: '四季沿着窗框走完一轮，这盏灯永不打烊。',
  },
  {
    id: 'keepsake-eri-10h',
    chapterId: 'eri-ch05-rooftop-handheld',
    packId: 'eri',
    milestoneLabel: '10h',
    title: '天台像素卡带',
    quote: '第十小时的中场存档，像素星光刚好。',
  },
  {
    id: 'keepsake-eri-20h',
    chapterId: 'eri-ch06-glass-sand',
    packId: 'eri',
    milestoneLabel: '20h',
    title: '细砂时间轴',
    quote: '把注意力留给眼前，沙漏自会稳稳走满。',
  },
  {
    id: 'keepsake-eri-35h',
    chapterId: 'eri-ch07-vinyl-cut',
    packId: 'eri',
    milestoneLabel: '35h',
    title: '黑胶母盘标',
    quote: '唱针落下，三十五小时自带胶片颗粒感。',
  },
  {
    id: 'keepsake-eri-70h',
    chapterId: 'eri-ch09-unrendered-reel',
    packId: 'eri',
    milestoneLabel: '70h',
    title: '未渲染粗剪盒',
    quote: '七十小时的素材库，已经足够支撑整部成片。',
  },
  {
    id: 'keepsake-eri-100h',
    chapterId: 'eri-ch10-midnight-skyline-100h',
    packId: 'eri',
    milestoneLabel: '100h',
    title: '午夜场胶片票',
    quote: '投影光束里的尘埃飘得很慢，整座城市像为我们包了午夜场。',
  },
  {
    id: 'keepsake-night-lamps',
    chapterId: 'hidden-night-lamps',
    packId: 'shared',
    milestoneLabel: '隐藏',
    title: '深夜双灯签',
    quote: '一暖一冷两束灯，在深夜腾出一间秘密自习室。',
  },
];
