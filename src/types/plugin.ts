import type { BuiltinBackgroundId, CompanionPackId, ScheduleItem, TimerMode, VoiceEmotion } from './index';

/**
 * Lightweight, forward-compatible plugin contract for Lo-Fi Chill Space.
 * Allows future translator widgets, AI agents, or external calendar bridges
 * to observe focus lifecycle events and invoke controlled companion actions
 * without breaking the 6-layer DAG or accessing raw database internals.
 */
export interface ChillSpacePluginEventMap {
  'timer:start': { mode: TimerMode; phase: 'focus' | 'break'; targetSec: number; todoTitle: string | null };
  'timer:pause': { mode: TimerMode; elapsedSec: number; remainingSec: number };
  'timer:complete': { mode: TimerMode; phase: 'focus' | 'break'; durationSec: number; todoTitle: string | null };
  'break:start': { breakMinutes: number };
  'schedule:trigger': { scheduleId: string; title: string; timeOfDay: string };
  'companion:speak': { packId: CompanionPackId; text: string; emotion?: VoiceEmotion };
  'scene:change': { sceneId: BuiltinBackgroundId };
  'todo:done': { todoId: string; title: string };
  'milestone:unlocked': { milestoneId: string; title: string };
  'focus:log': { date: string; durationSec: number; note: string };
}

export type ChillSpacePluginEventName = keyof ChillSpacePluginEventMap;

export type PluginWidgetSlotId = 'drawer-footer' | 'pet-menu' | 'hud-extra';

export interface PluginWidgetDescriptor {
  id: string;
  pluginId: string;
  slot: PluginWidgetSlotId;
  label: string;
  description?: string;
  onActivate: () => void | Promise<void>;
}

export interface PluginContextSnapshot {
  companionPack: CompanionPackId;
  sceneId: BuiltinBackgroundId;
  timerMode: TimerMode;
  timerStatus: 'idle' | 'running' | 'paused' | 'completed';
  timerPhase: 'focus' | 'break';
  remainingSec: number;
  elapsedSec: number;
  activeTodoTitle: string | null;
  todayFocusSec: number;
  bondLevel: number;
}

export interface PluginActionBridge {
  getContext: () => PluginContextSnapshot;
  pushBubble: (payload: { tag?: string; text: string; emotion?: VoiceEmotion }) => void;
  speak: (text: string, emotion?: VoiceEmotion) => Promise<void>;
  addTodo: (title: string) => Promise<void>;
  addSchedule: (item: Pick<ScheduleItem, 'title' | 'timeOfDay' | 'repeat' | 'date'>) => Promise<void>;
  registerWidget: (widget: Omit<PluginWidgetDescriptor, 'pluginId'>) => () => void;
}

export interface ChillSpacePlugin {
  id: string;
  name: string;
  version: string;
  description?: string;
  setup: (host: {
    on: <K extends ChillSpacePluginEventName>(
      event: K,
      handler: (payload: ChillSpacePluginEventMap[K]) => void,
    ) => () => void;
    actions: PluginActionBridge;
  }) => void | (() => void);
}
