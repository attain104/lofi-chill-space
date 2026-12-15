import type { CompanionPackId, SpaceTheme, TimerMode } from './index';

export type AmbienceTab = 'ambient' | 'music' | 'scene';
export type ProductivityTab = 'schedule' | 'todos' | 'memos' | 'diary';

export type PetCommandAction =
  | 'toggle-timer'
  | 'start-break'
  | 'next-focus'
  | 'open-main'
  | 'switch-pack'
  | 'dismiss-alert'
  | 'quit';

export interface PetCommandPayload {
  action: PetCommandAction;
  payload?: string;
}

export interface PetStateSnapshot {
  packId: CompanionPackId;
  characterName: string;
  theme?: SpaceTheme;
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerPhase: 'focus' | 'break';
  remainingSec: number;
  elapsedSec: number;
  pomodoroTotalSec: number;
  timerDeadlineEpochMs?: number | null;
  syncedAtEpochMs?: number;
  activeTodoTitle: string | null;
  bubbleText: string | null;
  alertTitle: string | null;
  nextMilestoneLabel: string | null;
  todayPomodoros: number;
}

export interface SchedulerAlarmPayload {
  kind: 'schedule' | 'timer';
  scheduleId?: string;
  title: string;
  timeOfDay?: string;
  remindWithVoice?: boolean;
  firedAt: number;
}
