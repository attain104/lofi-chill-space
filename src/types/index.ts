/**
 * Core domain types for Lo-Fi Chill Space.
 */

export type SpaceTheme = 'paper' | 'sage' | 'dusk' | 'night';
export type ThemeAutoMode = 'manual' | 'time' | 'weather';
export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog';
export type CornerPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type SessionTrackingMode = 'passive' | 'pomodoro' | 'stopwatch';
export type DeskLampMode = 'auto' | 'on' | 'off';
export type CompanionPackId = 'xiaoyu' | (string & {});
export type RigHairstyleId = 'bun' | 'long';
export type CloseBehavior = 'pet' | 'tray' | 'exit';
export type PetSizePreset = 'sm' | 'md' | 'lg';
export type PowerSaveMode = 'auto' | 'on' | 'off';
export type RigRenderMode = 'classic' | 'canvas-enhanced' | 'webgl-mesh';
export type VoiceProvider =
  | 'offline-pack'
  | 'openai'
  | 'custom-get'
  | 'custom-post'
  | 'browser'
  | 'off';
export type VoiceEmotion =
  | 'neutral'
  | 'warm'
  | 'calm'
  | 'happy'
  | 'cool'
  | 'whisper'
  | 'encouraging';
export type VoicePresetVendor =
  | 'offline-pack'
  | 'siliconflow-cosyvoice2'
  | 'doubao-seed'
  | 'minimax-speech'
  | 'fish-audio'
  | 'gpt-sovits'
  | 'cosyvoice-local'
  | 'indextts-local'
  | 'openai-custom'
  | 'browser';

export interface PerPackVoiceOverride {
  /** Deprecated legacy field retained only for backward-compatible backup deserialization */
  edgeVoice?: string;
  customVoice?: string;
  rate?: number;
  pitch?: string;
  style?: string;
  refAudioPath?: string;
  refText?: string;
  /** When explicitly false, this character inherits global voice/pitch/rate instead of overriding */
  useOverride?: boolean;
}

export interface VoiceSettings {
  enabled: boolean;
  provider: VoiceProvider;
  /** Deprecated legacy field retained only for backward-compatible backup deserialization */
  edgeVoice?: string;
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
  /** Named quick preset vendor across ABCD routes */
  presetVendor?: VoicePresetVendor;
  /** Optional pitch offset for Edge/SSML (e.g. '+0Hz', '-3Hz') */
  pitch?: string;
  /** Per-character voice & emotion tuning overrides keyed by CompanionPackId */
  perPackVoice?: Record<string, PerPackVoiceOverride>;
  /** Master toggle for per-character independent voice tuning (defaults to true) */
  useIndependentPackVoice?: boolean;
  /** Enable emotion style injection (SSML style / instruct / vendor params) */
  enableEmotionStyle?: boolean;
  /** Split long lines into sentence chunks and prefetch next sentence */
  enableSentenceStreaming?: boolean;
  /** Prefer static pre-rendered story voice pack audio when present (Route D) */
  enableStaticStoryPack?: boolean;
  /** Internal migration version for default voice preset upgrades */
  voiceDefaultVersion?: number;
}

export interface CharacterCardSpec {
  packId: string;
  name: string;
  archetype: string;
  systemPrompt: string;
  speakingStyle: string[];
  taboos: string[];
  sampleDialogues: Array<{ situation: string; reply: string }>;
  allowedExpressions: string[];
  allowedMotions: string[];
  defaultVoiceEmotion: VoiceEmotion;
}

export interface AiDialogueSettings {
  enabled: boolean;
  /** OpenAI-compatible chat completions endpoint (e.g. https://api.siliconflow.cn/v1/chat/completions) */
  endpoint: string;
  /** Redacted on backup export, preserved locally on redacted import */
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  autoTriggerOnBreak: boolean;
  autoTriggerOnFocusComplete: boolean;
  /** Whether AI-generated dynamic dialogue lines auto-speak via TTS (defaults to false: text-only) */
  speakReplies?: boolean;
  /** Optional user-tuned character card overrides keyed by packId */
  customCardOverrides?: Record<string, Partial<CharacterCardSpec>>;
}

export interface VoiceCacheEntry {
  key: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

export type SaveSnapshotKind = 'auto' | 'manual' | 'pre-restore';

export interface SaveSnapshotSummary {
  sessionsCount: number;
  todosCount: number;
  memosCount: number;
  diariesCount: number;
  schedulesCount: number;
  focusLogsCount: number;
  bondLevel: number | null;
}

export interface SaveSnapshotRecord {
  id: string;
  kind: SaveSnapshotKind;
  label: string;
  createdAt: number;
  checksum: string;
  sizeBytes: number;
  summary: SaveSnapshotSummary;
  /** Redacted, validated Backup Schema v2 JSON string */
  payloadJson: string;
}

export type AmbienceTrackType = 'ambient' | 'music' | 'speech';
export type AmbiencePresetId = 'none' | 'rain' | 'forest' | 'fireplace' | 'night-wind';
export type BuiltinLofiTrackId =
  | 'warm-rhodes'
  | 'rainy-jazz'
  | 'midnight-tape'
  | 'morning-matcha'
  | 'starlit-ballad'
  | 'autumn-twilight';
export type MusicRepeatMode = 'list' | 'single' | 'shuffle';
export type BuiltinBackgroundId =
  | 'none'
  | 'misty-hills'
  | 'window-rain'
  | 'bamboo-courtyard'
  | 'starlit-horizon'
  | 'sakura-dusk'
  | 'hearth-cabin'
  | 'urban-neon-rain'
  | 'cinema-dusk-rooftop'
  | 'dawn-metro-bay'
  | 'midnight-snow-tower'
  | 'summer-fireworks-town'
  | 'autumn-maple-rain'
  | 'blue-hour-harbor'
  | 'midnight-film-skyline'
  | 'dawn-cloud-sea';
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

export type StoryUnlockNoticeMode = 'instant' | 'after-round' | 'silent';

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
  /** Desktop window close action: shrink to Q-pet, hide to tray, or exit process */
  closeBehavior?: CloseBehavior;
  /** Q-version desktop pet window scale */
  petSize?: PetSizePreset;
  /** Interactive desk prop state map keyed by `${packId}:${propId}` */
  deskPropStates?: Record<string, string>;
  /** Optional AI character-card dynamic dialogue settings */
  ai?: AiDialogueSettings;
  /** Hide locked story chapter titles & CG tags to prevent spoilers */
  storySpoilerShield?: boolean;
  /** When to surface story / milestone unlock notices */
  storyUnlockNoticeMode?: StoryUnlockNoticeMode;
  /** Gentle immersion mode: hide hard hours/countdown numbers in progress banners */
  gentleNoNumberMode?: boolean;
  /** Timestamp (ms) of last active session for leave-and-return continuity greetings */
  lastActiveAt?: number;
  /** Story keepsake IDs manually hidden by the user from the desk badge */
  hiddenStoryKeepsakes?: string[];
  /** Enable built-in Quick Translate & Study Card focus plugin (Alt+D) */
  quickTranslateEnabled?: boolean;
  /** Show developer/debug tools (2.5D Rig Debug Panel button, hover outfit debug trigger) */
  developerMode?: boolean;
  /** Low-power / battery eco rendering preference ('auto' throttles on low battery or reduced motion) */
  powerSaveMode?: PowerSaveMode;
  /** Character rig renderer backend ('classic' | 'canvas-enhanced' | 'webgl-mesh') */
  rigRenderMode?: RigRenderMode;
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

export interface SceneSoundMemory {
  presetId: AmbiencePresetId;
  ambientPlaying: boolean;
  ambientVolume: number;
  musicPlaying: boolean;
  musicVolume: number;
  musicTrackId?: string | null;
}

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
  /** When false, keep natural ambient soundscape steady while only ducking Lo-Fi music */
  duckAmbient?: boolean;
  /** User-saved soundscape mix presets keyed by window scene ID */
  sceneSoundMemories?: Partial<Record<BuiltinBackgroundId, SceneSoundMemory>>;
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

export type ScheduleRepeatRule = 'once' | 'daily' | 'weekdays';

export interface ScheduleItem {
  id: string;
  title: string;
  /** 24-hour local time in HH:mm format */
  timeOfDay: string;
  /** Local YYYY-MM-DD date string (required when repeat === 'once') */
  date?: string;
  repeat: ScheduleRepeatRule;
  enabled: boolean;
  completedDates?: string[];
  remindWithVoice?: boolean;
  linkedTodoId?: string;
  /** Local YYYY-MM-DD when this schedule last fired to prevent duplicate alarms */
  lastTriggeredDate?: string;
  /** Temporary one-shot snooze deadline (epoch ms) so snoozing never mutates recurring timeOfDay */
  snoozedUntilEpochMs?: number;
  createdAt: number;
  updatedAt: number;
}

export interface FocusLogEntry {
  id: string;
  /** Local YYYY-MM-DD date string */
  date: string;
  createdAt: number;
  durationSec: number;
  mode: SessionTrackingMode;
  /** Optional one-line summary written right after finishing a Pomodoro / focus block */
  note: string;
  linkedTodoId?: string;
  linkedTodoTitle?: string;
  sceneId?: BuiltinBackgroundId;
  companionPack?: CompanionPackId;
}

/**
 * Companion Bond & Lo-Fi Story Progression (0h -> 100h+ data-driven milestones)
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
  /** Cumulative verified focus seconds across sessions (drives 0h-100h+ milestone ladder) */
  verifiedFocusSec?: number;
  /** Data-driven unlocked milestone IDs */
  unlockedMilestones?: string[];
  /** Unlocked interactive desk prop IDs (e.g. 'xiaoyu:cassette', 'eri:camcorder') */
  unlockedProps?: string[];
  /** Unlocked bonus expression IDs */
  unlockedExpressions?: string[];
  /** Unlocked condition-triggered hidden story chapter IDs */
  unlockedHiddenChapters?: string[];
  /** Remembered story branch choices keyed by chapterId -> lineIndex -> choiceIndex */
  storyChoices?: Record<string, Record<number, number>>;
  updatedAt: number;
}
