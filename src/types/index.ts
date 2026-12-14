/**
 * Core domain types for Lo-Fi Chill Space (inspired by "Chill with You: Lo-Fi Story").
 * Decoupled from legacy e-book / bilingual / vocabulary structures.
 */

export type SpaceTheme = 'paper' | 'sage' | 'dusk' | 'night';
export type ThemeAutoMode = 'manual' | 'time' | 'weather';
export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog';
export type CornerPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type SessionTrackingMode = 'passive' | 'pomodoro' | 'stopwatch';
export type DeskLampMode = 'auto' | 'on' | 'off';
export type CompanionPackId = 'xiaoyu' | (string & {});
export type RigHairstyleId = 'bun' | 'long';
export type VoiceProvider = 'edge' | 'openai' | 'custom-get' | 'custom-post' | 'browser' | 'off';

export interface VoiceSettings {
  enabled: boolean;
  provider: VoiceProvider;
  /** Microsoft Edge Neural voice short name (e.g. 'zh-CN-XiaoyiNeural') */
  edgeVoice: string;
  /** Speech speed multiplier (0.75 .. 1.35) */
  rate: number;
  /** Automatically speak companion chat / reminder bubbles */
  autoSpeakBubbles: boolean;
  /** OpenAI-compatible or local custom TTS endpoint URL */
  customEndpoint: string;
  customApiKey: string;
  customModel: string;
  customVoice: string;
  /** Optional JSON body template with {{text}} for custom-post (e.g. GPT-SoVITS) */
  customBodyTemplate: string;
}

export interface VoiceCacheEntry {
  key: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export type AmbienceTrackType = 'ambient' | 'music' | 'speech';
export type AmbiencePresetId = 'none' | 'rain' | 'forest' | 'fireplace' | 'night-wind';
export type BuiltinLofiTrackId =
  | 'warm-rhodes'
  | 'rainy-jazz'
  | 'midnight-tape'
  | 'morning-matcha'
  | 'starlit-ballad';
export type MusicRepeatMode = 'list' | 'single' | 'shuffle';
export type BuiltinBackgroundId =
  | 'none'
  | 'misty-hills'
  | 'window-rain'
  | 'bamboo-courtyard'
  | 'starlit-horizon'
  | 'sakura-dusk'
  | 'hearth-cabin';
export type AmbienceAssetKind = 'image' | 'audio';

export interface FocusSession {
  sessionId: string;
  /** Local YYYY-MM-DD date string */
  date: string;
  startTime: number;
  endTime: number;
  durationSec: number;
  interruptions: number;
  trackingMode: SessionTrackingMode;
  completedGoal: boolean;
  /** Window scene active during this session */
  sceneId?: BuiltinBackgroundId;
  /** Reserved: linked To-Do item ID */
  linkedTodoId?: string;
}

export interface SpaceSettings {
  theme: SpaceTheme;
  themeAutoMode: ThemeAutoMode;
  weatherCity: string;
  autoSceneWithWeather: boolean;
  clockPosition: CornerPosition;
  clockVisible: boolean;
  idleFadeSeconds: number;
  companionVisible: boolean;
  companionPack?: CompanionPackId;
  companionHairstyle: RigHairstyleId;
  companionGlasses: boolean;
  deskLampMode: DeskLampMode;
  voice: VoiceSettings;
}

export type TimerMode = 'passive' | 'pomodoro' | 'stopwatch';
export type ReminderStyle = 'gentle' | 'strict';

export interface TimerSettings {
  mode: TimerMode;
  pomodoroMinutes: number;
  breakMinutes: number;
  stopwatchGoalMinutes: number;
  reminderStyle: ReminderStyle;
  enableAmbientChime: boolean;
}

export interface AmbienceAsset {
  id: string;
  kind: AmbienceAssetKind;
  track?: 'ambient' | 'music';
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export type AmbienceAssetMeta = Omit<AmbienceAsset, 'blob'>;

export interface AmbienceSettings {
  presetId: AmbiencePresetId;
  builtinImageId: BuiltinBackgroundId;
  customImageAssetId: string | null;
  customAmbientAssetId: string | null;
  /** Legacy single custom music ID; kept for backward compatibility */
  customMusicAssetId: string | null;
  /** Active track ID in the unified Lo-Fi playlist ('builtin:<id>' or custom asset ID) */
  musicTrackId: string | null;
  musicRepeatMode: MusicRepeatMode;
  /** Independent playback switch for ambient soundscape track */
  ambientPlaying: boolean;
  /** Independent playback switch for Lo-Fi music track */
  musicPlaying: boolean;
  ambientVolume: number;
  musicVolume: number;
  /** Reserved for companion voice / story narration track */
  speechVolume: number;
  /** Audio Ducking ratio (0..1) when companion voice speaks */
  duckingRatio: number;
  backgroundOpacity: number;
  backgroundBlur: number;
  interactiveBackground: boolean;
}

export interface AchievementRecord {
  id: string;
  unlockedAt: number | null;
  progress: number;
  target: number;
}

/**
 * Productivity Toolbox (To-Do & Memo)
 */
export interface TodoItem {
  id: string;
  title: string;
  completed: boolean;
  /** Accumulated focus seconds credited while this item was the active focus task */
  focusSec: number;
  /** Completed Pomodoro focus rounds credited to this item */
  pomodoros?: number;
  createdAt: number;
  completedAt?: number;
}

export interface MemoNote {
  id: string;
  content: string;
  pinned: boolean;
  createdAt?: number;
  updatedAt: number;
}

export type DiaryMood = 'calm' | 'focused' | 'warm' | 'tired' | 'inspired';

export interface DiaryEntry {
  /** Local YYYY-MM-DD date string */
  date: string;
  mood: DiaryMood;
  content: string;
  focusSecSnapshot?: number;
  sceneId?: BuiltinBackgroundId;
  weatherLabel?: string;
  createdAt: number;
  updatedAt: number;
}

/**
 * Companion Bond & Lo-Fi Story Progression
 */
export interface CompanionProgress {
  id: 'default';
  bondExp: number;
  bondLevel: number;
  completedPomodoros: number;
  unlockedScenes: string[];
  unlockedChapters: string[];
  unlockedTracks?: string[];
  readChapters?: string[];
  /** Synced total focus minutes already converted to EXP (for idempotent backfill) */
  syncedFocusMinutes?: number;
  updatedAt: number;
}
