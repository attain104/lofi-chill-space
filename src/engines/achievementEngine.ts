import { listAchievementRecords, upsertAchievementRecords } from '../db';
import type { AchievementRecord, FocusSession } from '../types';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  hidden: boolean;
  target: number;
  unitLabel: string;
  badgeKey: 'coffee' | 'clock' | 'flame' | 'sparkles' | 'compass' | 'moon' | 'feather';
}

export interface EvaluatedAchievement extends AchievementDefinition {
  progress: number;
  unlockedAt: number | null;
  unlocked: boolean;
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_chill_session',
    title: '初次连线',
    description: '开启第一段窗前陪伴时光，让心绪慢慢安静下来。',
    hidden: false,
    target: 1,
    unitLabel: '次连线',
    badgeKey: 'coffee',
  },
  {
    id: 'first_pomodoro_goal',
    title: '第一枚番茄',
    description: '完整达成一轮番茄钟或正计时专注目标。',
    hidden: false,
    target: 1,
    unitLabel: '轮目标',
    badgeKey: 'sparkles',
  },
  {
    id: 'deep_focus_30m',
    title: '半小时心流',
    description: '累计专注陪伴时长达到 30 分钟。',
    hidden: false,
    target: 1800,
    unitLabel: '秒',
    badgeKey: 'clock',
  },
  {
    id: 'deep_focus_2h',
    title: '共享的午后',
    description: '累计专注陪伴时长达到 2 小时。',
    hidden: false,
    target: 7200,
    unitLabel: '秒',
    badgeKey: 'clock',
  },
  {
    id: 'steady_7_days',
    title: '七日微光',
    description: '累计在 7 个不同日期回到窗前共度专注时光。',
    hidden: false,
    target: 7,
    unitLabel: '天',
    badgeKey: 'flame',
  },
  {
    id: 'scene_explorer',
    title: '四时窗景',
    description: '在不同的窗外风景下累计留下至少 3 种场景记录。',
    hidden: false,
    target: 3,
    unitLabel: '种窗景',
    badgeKey: 'compass',
  },
  {
    id: 'night_lamp_companion',
    title: '夜灯初伴',
    description: '在 22:00 至次日 05:00 之间安静连线陪伴。',
    hidden: true,
    target: 1,
    unitLabel: '次',
    badgeKey: 'moon',
  },
  {
    id: 'zero_interruption_flow',
    title: '无垠心流',
    description: '完成一轮不少于 20 分钟且暂停次数为 0 的专注会话。',
    hidden: true,
    target: 1,
    unitLabel: '次',
    badgeKey: 'feather',
  },
  // Long-horizon achievements (10h -> 100h, 21-day streak, 100 Pomodoros)
  {
    id: 'deep_focus_10h',
    title: '十时守望',
    description: '累计专注陪伴时长达到 10 小时，在窗前稳步走过最初的十时之约。',
    hidden: false,
    target: 36_000,
    unitLabel: '秒',
    badgeKey: 'clock',
  },
  {
    id: 'deep_focus_35h',
    title: '深潜旅人',
    description: '累计专注陪伴时长达到 35 小时，安静早已成为日常的底气。',
    hidden: false,
    target: 126_000,
    unitLabel: '秒',
    badgeKey: 'compass',
  },
  {
    id: 'deep_focus_100h',
    title: '百时常明',
    description: '累计专注陪伴时长达到 100 小时，四季窗景皆为你的坚持作证。',
    hidden: false,
    target: 360_000,
    unitLabel: '秒',
    badgeKey: 'sparkles',
  },
  {
    id: 'steady_21_days',
    title: '廿一朝暮',
    description: '累计在 21 个不同日期回到窗前，将专注酿成细水长流的习惯。',
    hidden: false,
    target: 21,
    unitLabel: '天',
    badgeKey: 'flame',
  },
  {
    id: 'pomodoro_100',
    title: '百颗番茄',
    description: '累计完整达成 100 轮番茄钟或正计时专注目标。',
    hidden: false,
    target: 100,
    unitLabel: '轮目标',
    badgeKey: 'sparkles',
  },
];

export interface AchievementContextData {
  sessions: FocusSession[];
}

function safeSec(durationSec: number): number {
  return Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
}

function computeProgressById(id: string, ctx: AchievementContextData): number {
  switch (id) {
    case 'first_chill_session':
      return ctx.sessions.filter((s) => safeSec(s.durationSec) >= 10).length > 0 ? 1 : 0;

    case 'first_pomodoro_goal':
    case 'pomodoro_100':
      return ctx.sessions.filter((s) => s.completedGoal).length;

    case 'deep_focus_30m':
    case 'deep_focus_2h':
    case 'deep_focus_10h':
    case 'deep_focus_35h':
    case 'deep_focus_100h':
      return ctx.sessions.reduce((sum, s) => sum + safeSec(s.durationSec), 0);

    case 'steady_7_days':
    case 'steady_21_days':
      return new Set(ctx.sessions.filter((s) => Boolean(s.date)).map((s) => s.date)).size;

    case 'scene_explorer':
      return new Set(
        ctx.sessions
          .filter((s) => safeSec(s.durationSec) >= 15 && s.sceneId && s.sceneId !== 'none')
          .map((s) => s.sceneId),
      ).size;

    case 'night_lamp_companion': {
      const hasNight = ctx.sessions.some((s) => {
        if (safeSec(s.durationSec) < 30) return false;
        const hour = new Date(s.startTime).getHours();
        return hour >= 22 || hour < 5;
      });
      return hasNight ? 1 : 0;
    }

    case 'zero_interruption_flow': {
      const hasFlow = ctx.sessions.some(
        (s) => safeSec(s.durationSec) >= 20 * 60 && s.interruptions === 0,
      );
      return hasFlow ? 1 : 0;
    }

    default:
      return 0;
  }
}

let achievementEvalQueue: Promise<unknown> = Promise.resolve();

async function runAchievementEvaluation(ctx: AchievementContextData): Promise<{
  evaluated: EvaluatedAchievement[];
  newlyUnlocked: EvaluatedAchievement[];
}> {
  const existingRecords = await listAchievementRecords();
  const recordMap = new Map<string, AchievementRecord>();
  for (const r of existingRecords) {
    recordMap.set(r.id, r);
  }

  const now = Date.now();
  const toPersist: AchievementRecord[] = [];
  const evaluated: EvaluatedAchievement[] = [];
  const newlyUnlocked: EvaluatedAchievement[] = [];

  for (const def of ACHIEVEMENT_CATALOG) {
    const rawProgress = computeProgressById(def.id, ctx);
    const clampedProgress = Math.min(def.target, Math.max(0, rawProgress));
    const prev = recordMap.get(def.id);

    const wasUnlocked = Boolean(prev?.unlockedAt);
    const meetsTarget = clampedProgress >= def.target;
    const unlockedAt = wasUnlocked ? (prev?.unlockedAt ?? now) : meetsTarget ? now : null;
    const unlocked = unlockedAt !== null;

    if (!prev || prev.progress !== clampedProgress || prev.unlockedAt !== unlockedAt) {
      toPersist.push({
        id: def.id,
        progress: clampedProgress,
        target: def.target,
        unlockedAt,
      });
    }

    const item: EvaluatedAchievement = {
      ...def,
      progress: clampedProgress,
      unlockedAt,
      unlocked,
    };

    evaluated.push(item);
    if (!wasUnlocked && unlocked) {
      newlyUnlocked.push(item);
    }
  }

  if (toPersist.length > 0) {
    await upsertAchievementRecords(toPersist);
  }

  return { evaluated, newlyUnlocked };
}

/**
 * Serializes read-evaluate-persist cycles so concurrent startup/heartbeat evaluations
 * can never emit duplicate newlyUnlocked achievement toasts.
 */
export async function evaluateAndPersistAchievements(
  ctx: AchievementContextData,
): Promise<{
  evaluated: EvaluatedAchievement[];
  newlyUnlocked: EvaluatedAchievement[];
}> {
  const nextRun = achievementEvalQueue.then(
    () => runAchievementEvaluation(ctx),
    () => runAchievementEvaluation(ctx),
  );
  achievementEvalQueue = nextRun.then(
    () => undefined,
    () => undefined,
  );
  return nextRun;
}
