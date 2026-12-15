import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AchievementRecord,
  AiDialogueSettings,
  BuiltinBackgroundId,
  CompanionProgress,
  DiaryEntry,
  FocusLogEntry,
  FocusSession,
  MemoNote,
  ScheduleItem,
  SpaceSettings,
  TodoItem,
  VoiceSettings,
} from '../types';
import type {
  ChillSpacePluginEventMap,
  ChillSpacePluginEventName,
  PluginWidgetSlotId,
} from '../types/plugin';

// ---------------------------------------------------------------------------
// Hoisted deterministic mocks (zero network / zero real IndexedDB / zero audio)
// ---------------------------------------------------------------------------

function makeTableMock<T>() {
  let rows: T[] = [];
  return {
    reset: () => {
      rows = [];
    },
    getRows: () => rows,
    toArray: vi.fn(async () => [...rows]),
    get: vi.fn(async () => rows[0]),
    clear: vi.fn(async () => {
      rows = [];
    }),
    bulkPut: vi.fn(async (items: T[]) => {
      rows = [...items];
    }),
    put: vi.fn(async (item: T) => {
      rows = [item];
    }),
  };
}

const hoistedMocks = vi.hoisted(() => {
  const dbTables = {
    sessions: makeTableMock<FocusSession>(),
    todos: makeTableMock<TodoItem>(),
    memos: makeTableMock<MemoNote>(),
    diaries: makeTableMock<DiaryEntry>(),
    achievements: makeTableMock<AchievementRecord>(),
    companion: makeTableMock<CompanionProgress>(),
    schedules: makeTableMock<ScheduleItem>(),
    focusLogs: makeTableMock<FocusLogEntry>(),
  };

  const persistedSessions: FocusSession[] = [];
  const achievementRecords = new Map<string, AchievementRecord>();
  const voiceCache = new Map<
    string,
    { key: string; mimeType: string; blob: Blob; createdAt: number }
  >();

  return {
    dbTables,
    persistedSessions,
    achievementRecords,
    voiceCache,
    upsertSession: vi.fn(async (session: FocusSession) => {
      persistedSessions.push({ ...session });
    }),
    deleteSession: vi.fn(async (sessionId: string) => {
      const idx = persistedSessions.findIndex((s) => s.sessionId === sessionId);
      if (idx >= 0) persistedSessions.splice(idx, 1);
    }),
    listAchievementRecords: vi.fn(async () => Array.from(achievementRecords.values())),
    upsertAchievementRecords: vi.fn(async (items: AchievementRecord[]) => {
      for (const item of items) {
        achievementRecords.set(item.id, item);
      }
    }),
    getCachedVoiceClip: vi.fn(async (key: string) => voiceCache.get(key)),
    putCachedVoiceClip: vi.fn(async (key: string, mimeType: string, blob: Blob) => {
      voiceCache.set(key, { key, mimeType, blob, createdAt: Date.now() });
    }),
    pulseGentleCue: vi.fn(),
    playSpeechBlob: vi.fn(),
    stopSpeech: vi.fn(),
    setDucking: vi.fn(),
    playGentleChime: vi.fn(),
    invoke: vi.fn(),
    isDesktopRuntime: vi.fn(() => false),
  };
});

vi.mock('../db/database', () => ({
  db: {
    ...hoistedMocks.dbTables,
    transaction: vi.fn(async (_mode: string, _tables: unknown[], cb: () => Promise<void>) => cb()),
  },
}));

vi.mock('../db', () => ({
  upsertSession: hoistedMocks.upsertSession,
  deleteSession: hoistedMocks.deleteSession,
  listAchievementRecords: hoistedMocks.listAchievementRecords,
  upsertAchievementRecords: hoistedMocks.upsertAchievementRecords,
  getCachedVoiceClip: hoistedMocks.getCachedVoiceClip,
  putCachedVoiceClip: hoistedMocks.putCachedVoiceClip,
}));

vi.mock('./audioEngine', () => ({
  audioEngine: {
    pulseGentleCue: hoistedMocks.pulseGentleCue,
    playSpeechBlob: hoistedMocks.playSpeechBlob,
    stopSpeech: hoistedMocks.stopSpeech,
    setDucking: hoistedMocks.setDucking,
  },
}));

vi.mock('./chime', () => ({
  playGentleChime: hoistedMocks.playGentleChime,
}));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: hoistedMocks.invoke,
}));

vi.mock('../utils/desktopWindow', () => ({
  isDesktopRuntime: hoistedMocks.isDesktopRuntime,
  emitPetCommand: vi.fn(async () => true),
  startCurrentWindowDragging: vi.fn(async () => true),
  subscribePetStateSync: vi.fn(() => () => {}),
  subscribeSchedulerAlarms: vi.fn(() => () => {}),
}));

// ---------------------------------------------------------------------------
// Real production modules under stress
// ---------------------------------------------------------------------------

import { ERI_CHARACTER_CARD, XIAOYU_CHARACTER_CARD } from '../config/characterCards';
import {
  evaluateMilestones,
  formatFocusHoursCompact,
  formatRemainingCountdown,
  getNextMilestoneProgress,
  HIDDEN_MILESTONES,
  MILESTONE_TRACK,
} from '../config/milestones';
import {
  BACKUP_APP_ID,
  exportLocalBackup,
  importLocalBackup,
  parseAndValidateBackup,
} from '../db/backup';
import { formatPetDuration } from '../pet/PetApp';
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_SPACE_SETTINGS,
  DEFAULT_VOICE_SETTINGS,
  useSpaceStore,
} from '../store/useSpaceStore';
import {
  DEFAULT_TIMER_SETTINGS,
  SLEEP_JUMP_THRESHOLD_SEC,
  STOPWATCH_IDLE_CHECK_SEC,
  STOPWATCH_MAX_CONTINUOUS_SEC,
  useTimerStore,
} from '../store/useTimerStore';
import {
  formatCompactTimer,
  formatFocusDuration,
  shiftDateKey,
  toLocalDateKey,
} from '../utils/date';
import { ACHIEVEMENT_CATALOG, evaluateAndPersistAchievements } from './achievementEngine';
import {
  aiDialogueEngine,
  MAX_HISTORY_TURNS,
  parseAiDialogueResponse,
} from './aiDialogueEngine';
import {
  computeFocusAnalytics,
  formatCountHuman,
  formatDurationHuman,
} from './analyticsEngine';
import { ChillSpacePluginHost } from './pluginHost';
import {
  HEARTBEAT_INTERVAL_MS,
  SESSION_SLEEP_GUARD_MS,
  SILENCE_SPLIT_MS,
  SessionTracker,
  sessionTracker,
} from './sessionTracker';
import { buildStaticStoryClipUrl, splitIntoSentences, voiceEngine } from './voiceEngine';

function resetTimerStore(pomodoroMinutes = 25, breakMinutes = 5): void {
  useTimerStore.setState({
    settings: {
      ...DEFAULT_TIMER_SETTINGS,
      mode: 'pomodoro',
      pomodoroMinutes,
      breakMinutes,
      stopwatchGoalMinutes: 30,
      enableAmbientChime: false,
    },
    status: 'idle',
    phase: 'focus',
    elapsedSec: 0,
    remainingSec: pomodoroMinutes * 60,
    lastTickAt: null,
    lastInteractionAt: Date.now(),
    goalTriggered: false,
    activeReminder: null,
    awayCheck: null,
  });
}

function generateMassiveSessions(count: number, endDate: Date): FocusSession[] {
  const scenes: BuiltinBackgroundId[] = [
    'window-rain',
    'urban-neon-rain',
    'autumn-maple-rain',
    'bamboo-courtyard',
    'sakura-dusk',
    'hearth-cabin',
    'cinema-dusk-rooftop',
    'midnight-snow-tower',
    'blue-hour-harbor',
    'dawn-cloud-sea',
  ];
  const modes: Array<FocusSession['trackingMode']> = ['pomodoro', 'stopwatch', 'passive'];
  const sessions: FocusSession[] = [];

  for (let i = 0; i < count; i += 1) {
    const dayOffset = i % 365;
    const d = new Date(
      endDate.getFullYear(),
      endDate.getMonth(),
      endDate.getDate() - dayOffset,
      i % 20 === 0 ? 23 : 9 + (i % 12),
      (i * 7) % 60,
      0,
    );
    // 5,000 * 7,500s = 37,500,000s = 10,416.67h (>10,000 hours)
    const durationSec = 7_500;
    const startTime = d.getTime();
    sessions.push({
      sessionId: `stress-session-${i}`,
      date: toLocalDateKey(d),
      startTime,
      endTime: startTime + durationSec * 1000,
      durationSec,
      interruptions: i % 5 === 0 ? 0 : 1,
      trackingMode: modes[i % modes.length] ?? 'pomodoro',
      completedGoal: i % 2 === 0,
      sceneId: scenes[i % scenes.length] ?? 'window-rain',
    });
  }
  return sessions;
}

describe('Wave 3 Stress Suite: Timer, Overflow, Scale, Backup, AI/Voice & Plugin Host', () => {
  beforeEach(() => {
    hoistedMocks.persistedSessions.length = 0;
    hoistedMocks.achievementRecords.clear();
    hoistedMocks.voiceCache.clear();
    Object.values(hoistedMocks.dbTables).forEach((t) => t.reset());

    hoistedMocks.upsertSession.mockClear();
    hoistedMocks.listAchievementRecords.mockClear();
    hoistedMocks.upsertAchievementRecords.mockClear();
    hoistedMocks.getCachedVoiceClip.mockClear();
    hoistedMocks.putCachedVoiceClip.mockClear();
    hoistedMocks.pulseGentleCue.mockClear();
    hoistedMocks.playSpeechBlob.mockReset();
    hoistedMocks.stopSpeech.mockClear();
    hoistedMocks.setDucking.mockClear();
    hoistedMocks.playGentleChime.mockClear();
    hoistedMocks.invoke.mockReset();
    hoistedMocks.isDesktopRuntime.mockReturnValue(false);

    aiDialogueEngine.clearHistory();
    voiceEngine.clearStaticMissCache();
    voiceEngine.stop();
    useSpaceStore.getState().resetSettings();
    window.localStorage.clear();
  });

  afterEach(async () => {
    // Cleanly seal singleton sessionTracker without detaching its lifecycle hooks
    sessionTracker.setActiveTimerRunning(false);
    if (vi.isFakeTimers()) {
      await vi.advanceTimersByTimeAsync(SILENCE_SPLIT_MS + 1_000);
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  // =========================================================================
  // 1. Ultra-Long Timer, Midnight Rollover, Sleep Jump & Clock Skew Stress
  // =========================================================================
  describe('1. Ultra-Long Timer, Midnight Rollover, Sleep Jump & Clock Skew', () => {
    it('runs 12h (24 cycles) and 24h (48 cycles) continuous Pomodoro with irregular jitter and zero drift', () => {
      vi.useFakeTimers();
      const startEpoch = new Date(2026, 6, 1, 0, 0, 0).getTime();
      vi.setSystemTime(startEpoch);
      resetTimerStore(25, 5);

      const jitterStepMs = [730, 1270, 5000, 19_000, 34_000, 60_000];
      let totalFocusCredited = 0;
      let totalBreakCredited = 0;
      let totalWallMs = 0;
      let focusCompletedCount = 0;
      let breakCompletedCount = 0;

      const runPhaseToCompletion = (expectedDurationSec: number, expectedPhase: 'focus' | 'break') => {
        let phaseMsRemaining = expectedDurationSec * 1000;
        let stepIdx = 0;
        let phaseCredit = 0;

        while (phaseMsRemaining > 0) {
          const step = Math.min(phaseMsRemaining, jitterStepMs[stepIdx % jitterStepMs.length]!);
          stepIdx += 1;
          vi.advanceTimersByTime(step);
          totalWallMs += step;
          phaseMsRemaining -= step;

          const credited = useTimerStore.getState().tick();
          const st = useTimerStore.getState();

          expect(Number.isFinite(credited)).toBe(true);
          expect(credited).toBeGreaterThanOrEqual(0);
          expect(Number.isNaN(st.remainingSec)).toBe(false);
          expect(Number.isNaN(st.elapsedSec)).toBe(false);
          expect(st.remainingSec).toBeGreaterThanOrEqual(0);
          expect(st.phase).toBe(expectedPhase);

          phaseCredit += credited;
        }

        const endState = useTimerStore.getState();
        expect(endState.status).toBe('completed');
        expect(endState.remainingSec).toBe(0);
        expect(endState.elapsedSec).toBe(expectedDurationSec);
        expect(endState.activeReminder?.phase).toBe(expectedPhase);
        return phaseCredit;
      };

      useTimerStore.getState().startTimer();

      for (let cycle = 1; cycle <= 48; cycle += 1) {
        if (cycle > 1) {
          useTimerStore.getState().startNextFocus();
          expect(useTimerStore.getState().status).toBe('running');
          expect(useTimerStore.getState().phase).toBe('focus');
          expect(useTimerStore.getState().remainingSec).toBe(1500);
        }

        const focusCredited = runPhaseToCompletion(1500, 'focus');
        expect(focusCredited).toBe(1500);
        totalFocusCredited += focusCredited;
        focusCompletedCount += 1;

        useTimerStore.getState().startBreak();
        expect(useTimerStore.getState().status).toBe('running');
        expect(useTimerStore.getState().phase).toBe('break');
        expect(useTimerStore.getState().remainingSec).toBe(300);

        const breakCredited = runPhaseToCompletion(300, 'break');
        expect(breakCredited).toBe(0);
        totalBreakCredited += breakCredited;
        breakCompletedCount += 1;

        // 12-hour midpoint assertion (43,200s wall time = 24 cycles)
        if (cycle === 24) {
          expect(totalWallMs).toBe(43_200 * 1000);
          expect(totalFocusCredited).toBe(24 * 1500);
          expect(totalBreakCredited).toBe(0);
        }
      }

      // 24-hour full sequence assertion (86,400s wall time = 48 cycles)
      expect(totalWallMs).toBe(86_400 * 1000);
      expect(focusCompletedCount).toBe(48);
      expect(breakCompletedCount).toBe(48);
      expect(totalFocusCredited).toBe(48 * 1500);
      expect(totalBreakCredited).toBe(0);

      // Cleanly transition into cycle 49 focus
      useTimerStore.getState().startNextFocus();
      expect(useTimerStore.getState().status).toBe('running');
      expect(useTimerStore.getState().phase).toBe('focus');
      expect(useTimerStore.getState().remainingSec).toBe(1500);
    });

    it('accumulates a 72-hour (259,200s) stopwatch monotonically across long-session check-ins', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 6, 1, 8, 0, 0));
      resetTimerStore();

      useTimerStore.getState().setMode('stopwatch');
      useTimerStore.getState().updateSettings({ stopwatchGoalMinutes: 30 });
      useTimerStore.getState().startTimer();

      const targetTotalSec = 72 * 3600; // 259,200s
      const stepSec = 300; // 5-minute steps (< SLEEP_JUMP_THRESHOLD_SEC = 10m)
      let prevElapsed = 0;
      let totalCredited = 0;
      let longSessionChecks = 0;

      for (let sec = 0; sec < targetTotalSec; sec += stepSec) {
        // Periodic user presence every 30m so idle-away (90m) stays clear while testing 72h endurance
        if (sec % 1800 === 0) {
          useTimerStore.getState().recordUserActivity(Date.now());
        }

        vi.advanceTimersByTime(stepSec * 1000);
        const credited = useTimerStore.getState().tick();
        const st = useTimerStore.getState();

        expect(Number.isFinite(credited)).toBe(true);
        expect(credited).toBe(stepSec);
        expect(Number.isFinite(st.elapsedSec)).toBe(true);
        expect(st.elapsedSec).toBeGreaterThan(prevElapsed);
        expect(st.elapsedSec).toBe(prevElapsed + stepSec);

        prevElapsed = st.elapsedSec;
        totalCredited += credited;

        if (st.awayCheck?.reason === 'long-session') {
          longSessionChecks += 1;
          expect(st.status).toBe('paused');
          expect(st.elapsedSec).toBe(STOPWATCH_MAX_CONTINUOUS_SEC);
          const resumeDelta = useTimerStore.getState().resolveAwayCheck('keep-and-resume');
          expect(resumeDelta).toBe(0);
          expect(useTimerStore.getState().status).toBe('running');
          expect(useTimerStore.getState().elapsedSec).toBe(STOPWATCH_MAX_CONTINUOUS_SEC);
        }
      }

      const finalState = useTimerStore.getState();
      expect(longSessionChecks).toBe(1);
      expect(finalState.goalTriggered).toBe(true);
      expect(finalState.elapsedSec).toBe(targetTotalSec);
      expect(totalCredited).toBe(targetTotalSec);
      expect(formatCompactTimer(finalState.elapsedSec, '+')).toBe('+72:00:00');
      expect(formatPetDuration(finalState.elapsedSec)).toBe('72:00:00');
    });

    it('handles midnight & year-end rollover (2026-12-31 23:59:50 -> 2027-01-01 00:00:10) with zero lost seconds', async () => {
      vi.useFakeTimers();
      const preMidnight = new Date(2026, 11, 31, 23, 59, 50);
      vi.setSystemTime(preMidnight);

      // 1) Date helpers across year-end & leap-year boundaries
      expect(toLocalDateKey(preMidnight)).toBe('2026-12-31');
      const postMidnight = new Date(2027, 0, 1, 0, 0, 10);
      expect(toLocalDateKey(postMidnight)).toBe('2027-01-01');
      expect(shiftDateKey('2026-12-31', 1)).toBe('2027-01-01');
      expect(shiftDateKey('2027-01-01', -1)).toBe('2026-12-31');
      expect(shiftDateKey('2028-02-28', 1)).toBe('2028-02-29');
      expect(shiftDateKey('2028-02-29', 1)).toBe('2028-03-01');

      // 2) SessionTracker spanning 2026-12-31 23:59:50 -> 2027-01-01 00:00:10
      const tracker = new SessionTracker();
      try {
        tracker.startSession('pomodoro', 'midnight-snow-tower');
        tracker.setActiveTimerRunning(true);

        // Advance 20s across the exact midnight/year boundary
        vi.advanceTimersByTime(20_000);
        expect(toLocalDateKey(new Date())).toBe('2027-01-01');
        await tracker.flush(true);

        const crossMidnightSnap = tracker.getSnapshot().activeSession;
        expect(crossMidnightSnap).not.toBeNull();
        // Midnight rollover cleanly splits pre-midnight 10s onto 2026-12-31 and continues on 2027-01-01
        expect(crossMidnightSnap?.date).toBe('2027-01-01');
        expect(crossMidnightSnap?.durationSec).toBe(10);

        // Advance another 10s on 2027-01-01 and flush
        vi.advanceTimersByTime(10_000);
        await tracker.flush(true);
        const postMidnightSlice: FocusSession = { ...tracker.getSnapshot().activeSession! };
        expect(postMidnightSlice.durationSec).toBe(20);
        expect(postMidnightSlice.date).toBe('2027-01-01');
      } finally {
        await tracker.dispose();
      }

      // Open a brand-new session in 2027
      const tracker2027 = new SessionTracker();
      let session2027!: FocusSession;
      try {
        tracker2027.startSession('pomodoro', 'dawn-cloud-sea');
        tracker2027.setActiveTimerRunning(true);
        vi.advanceTimersByTime(45_000);
        await tracker2027.flush(true);
        session2027 = { ...tracker2027.getSnapshot().activeSession! };
        expect(session2027.date).toBe('2027-01-01');
        expect(session2027.durationSec).toBe(45);
      } finally {
        await tracker2027.dispose();
      }

      // 3) Analytics across year boundary preserves every second across both days
      const saved2026 = hoistedMocks.persistedSessions.find(
        (s) => s.date === '2026-12-31' && s.durationSec === 10,
      );
      const saved2027Continuation = hoistedMocks.persistedSessions.find(
        (s) => s.date === '2027-01-01' && s.durationSec === 20,
      );
      expect(saved2026).toBeDefined();
      expect(saved2027Continuation).toBeDefined();

      const analytics = computeFocusAnalytics(
        [saved2026!, saved2027Continuation!, session2027],
        new Date(2027, 0, 1, 0, 5, 0),
      );
      expect(analytics.totalDurationSec).toBe(75);
      expect(analytics.todayDurationSec).toBe(65);
      expect(analytics.activeDaysAllTime).toBe(2);
      expect(analytics.monthLabel).toBe('2027 年 1 月');
      expect(analytics.monthlyActiveDays).toBe(1);
      expect(analytics.dailySeries).toHaveLength(14);
      expect(analytics.dailySeries[12]).toMatchObject({
        date: '2026-12-31',
        label: '12/31',
        totalSec: 10,
      });
      expect(analytics.dailySeries[13]).toMatchObject({
        date: '2027-01-01',
        label: '1/1',
        totalSec: 65,
      });
    });

    it('blocks OS sleep jumps (+15m, +8h, +48h) and negative clock skew (-300s, -86400s) cleanly in useTimerStore', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 6, 10, 10, 0, 0));
      resetTimerStore();

      // --- A. Stopwatch OS sleep jumps: +15m, +8h, +48h (clock jumps with suspended CPU) ---
      const sleepJumpsSec = [15 * 60, 8 * 3600, 48 * 3600];
      useTimerStore.getState().setMode('stopwatch');
      useTimerStore.getState().updateSettings({ stopwatchGoalMinutes: 0 });
      useTimerStore.getState().startTimer();

      // Accumulate 120s legitimately
      vi.advanceTimersByTime(120_000);
      expect(useTimerStore.getState().tick()).toBe(120);
      expect(useTimerStore.getState().elapsedSec).toBe(120);

      for (const jumpSec of sleepJumpsSec) {
        expect(jumpSec).toBeGreaterThanOrEqual(SLEEP_JUMP_THRESHOLD_SEC);
        vi.setSystemTime(Date.now() + jumpSec * 1000);
        const creditOnWake = useTimerStore.getState().tick();
        const st = useTimerStore.getState();

        expect(creditOnWake).toBe(0);
        expect(st.status).toBe('paused');
        expect(st.elapsedSec).toBe(120);
        expect(st.awayCheck?.reason).toBe('sleep-jump');
        expect(st.awayCheck?.pendingDeltaSec).toBe(jumpSec);

        // Discarding sleep jump resumes cleanly without fake hours
        const adj = useTimerStore.getState().resolveAwayCheck('discard-and-resume');
        expect(adj).toBe(0);
        expect(useTimerStore.getState().status).toBe('running');
        expect(useTimerStore.getState().elapsedSec).toBe(120);
      }

      // --- B. Pomodoro sleep jumps (+15m, +8h, +48h) cap credit strictly at remainingSec ---
      for (const jumpSec of sleepJumpsSec) {
        resetTimerStore(25, 5);
        useTimerStore.getState().startTimer();
        vi.advanceTimersByTime(60_000);
        expect(useTimerStore.getState().tick()).toBe(60);

        vi.setSystemTime(Date.now() + jumpSec * 1000);
        const pomoWakeCredit = useTimerStore.getState().tick();
        const expectedCredit = Math.min(25 * 60 - 60, jumpSec);
        expect(pomoWakeCredit).toBe(expectedCredit);
        expect(useTimerStore.getState().remainingSec).toBe(25 * 60 - 60 - expectedCredit);
        expect(useTimerStore.getState().elapsedSec).toBe(60 + expectedCredit);
        expect(useTimerStore.getState().remainingSec).toBeGreaterThanOrEqual(0);
        if (jumpSec >= 24 * 60) {
          expect(useTimerStore.getState().status).toBe('completed');
        }
      }

      // --- C. Negative wall-clock skew (-300s, -86400s) & non-finite tick timestamps ---
      useTimerStore.getState().setMode('stopwatch');
      useTimerStore.getState().updateSettings({ stopwatchGoalMinutes: 0 });
      useTimerStore.getState().startTimer();
      vi.advanceTimersByTime(180_000);
      expect(useTimerStore.getState().tick()).toBe(180);

      // Non-finite `now` must never poison lastTickAt / elapsedSec
      expect(useTimerStore.getState().tick(Number.NaN)).toBe(0);
      expect(useTimerStore.getState().tick(Number.POSITIVE_INFINITY)).toBe(0);
      expect(useTimerStore.getState().elapsedSec).toBe(180);

      for (const skewSec of [-300, -86_400]) {
        const skewedNow = Date.now() + skewSec * 1000;
        vi.setSystemTime(skewedNow);
        const skewedCredit = useTimerStore.getState().tick(skewedNow);
        expect(skewedCredit).toBe(0);
        expect(useTimerStore.getState().elapsedSec).toBe(180);
        expect(useTimerStore.getState().status).toBe('running');
        // lastInteractionAt must also re-anchor (not stay 24h in the future!)
        expect(useTimerStore.getState().lastInteractionAt).toBeLessThanOrEqual(skewedNow);

        // Normal forward ticking resumes cleanly right after skew
        vi.advanceTimersByTime(10_000);
        expect(useTimerStore.getState().tick()).toBe(10);
        expect(useTimerStore.getState().elapsedSec).toBe(190);

        // Reset elapsed back to 180 reference via fresh start for next skew case
        useTimerStore.getState().startTimer();
        vi.advanceTimersByTime(180_000);
        expect(useTimerStore.getState().tick()).toBe(180);
      }

      // Verify idle-away guard STILL works after a -86400s clock skew (not disabled for 24h!)
      const skewedBack24h = Date.now() - 86_400_000;
      vi.setSystemTime(skewedBack24h);
      expect(useTimerStore.getState().tick(skewedBack24h)).toBe(0);
      let triggeredIdle = false;
      for (let i = 0; i < Math.ceil(STOPWATCH_IDLE_CHECK_SEC / 300) + 1; i += 1) {
        vi.advanceTimersByTime(300_000);
        useTimerStore.getState().tick();
        if (useTimerStore.getState().awayCheck?.reason === 'idle-away') {
          triggeredIdle = true;
          break;
        }
      }
      expect(triggeredIdle).toBe(true);
    });

    it('guards SessionTracker against OS sleep jumps (+15m, +8h, +48h), resume-after-sleep, and negative clock skew', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 6, 11, 10, 0, 0));
      hoistedMocks.persistedSessions.length = 0;

      const tracker = new SessionTracker();
      try {
        tracker.startSession('stopwatch', 'window-rain');
        tracker.setActiveTimerRunning(true);

        vi.advanceTimersByTime(120_000);
        await tracker.flush(true);
        expect(tracker.getSnapshot().activeSession?.durationSec).toBe(120);

        // Negative clock skew (-300s then -86400s): must NEVER yield negative duration or wipe 120s to 0
        vi.setSystemTime(Date.now() - 300_000);
        await tracker.flush(true);
        expect(tracker.getSnapshot().activeSession?.durationSec).toBe(120);

        vi.setSystemTime(Date.now() - 86_400_000);
        tracker.recordInteraction();
        await tracker.flush(true);
        expect(tracker.getSnapshot().activeSession?.durationSec).toBe(120);

        // Restore clock to 10:02:30 (+30s after 10:02:00)
        vi.setSystemTime(new Date(2026, 6, 11, 10, 2, 30));
        await tracker.flush(true);
        expect(tracker.getSnapshot().activeSession?.durationSec).toBe(150);

        // Test OS sleep jumps (+15m, +8h, +48h) followed by immediate timer pause + resume (discard-and-resume flow)
        for (const jumpMs of [SESSION_SLEEP_GUARD_MS, 8 * 3600 * 1000, 48 * 3600 * 1000]) {
          vi.setSystemTime(Date.now() + jumpMs);
          tracker.setActiveTimerRunning(false);
          tracker.setActiveTimerRunning(true);

          vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS);
          await tracker.flush(true);

          const postSleepActive = tracker.getSnapshot().activeSession;
          expect(postSleepActive).not.toBeNull();
          expect(postSleepActive!.durationSec).toBe(30);
        }

        // Every persisted session must have finite, non-negative, non-inflated (< 1000s) duration
        expect(hoistedMocks.persistedSessions.length).toBeGreaterThan(0);
        for (const s of hoistedMocks.persistedSessions) {
          expect(Number.isFinite(s.durationSec)).toBe(true);
          expect(s.durationSec).toBeGreaterThanOrEqual(0);
          expect(s.durationSec).toBeLessThan(1000);
        }
      } finally {
        await tracker.dispose();
      }
    });

    it('formats extreme & adversarial timer values with ZERO NaN, Infinity, or negative strings', () => {
      const stressValues = [
        -100,
        0,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        3661,
        5999,
        6000,
        36_000, // 10h
        86_400, // 24h
        360_000, // 100h
        3_600_000, // 1000h
        36_000_000, // 10000h
      ];

      for (const val of stressValues) {
        const compact = formatCompactTimer(val);
        const compactPlus = formatCompactTimer(val, '+');
        const focusDur = formatFocusDuration(val);
        const petDur = formatPetDuration(val);
        const humanDur = formatDurationHuman(val);
        const milestoneCompact = formatFocusHoursCompact(val);
        const milestoneRem = formatRemainingCountdown(val);

        for (const out of [
          compact,
          compactPlus,
          focusDur,
          petDur,
          humanDur,
          milestoneCompact,
          milestoneRem,
        ]) {
          expect(out).not.toContain('NaN');
          expect(out).not.toContain('Infinity');
          expect(out).not.toContain('-');
          expect(out.length).toBeGreaterThan(0);
        }
      }

      // Exact boundary snapshots
      expect(formatCompactTimer(-100)).toBe('00:00');
      expect(formatCompactTimer(Number.NaN)).toBe('00:00');
      expect(formatCompactTimer(Number.POSITIVE_INFINITY)).toBe('00:00');
      expect(formatCompactTimer(3661)).toBe('61:01');
      expect(formatCompactTimer(5999)).toBe('99:59');
      expect(formatCompactTimer(6000)).toBe('1:40:00');
      expect(formatCompactTimer(36_000)).toBe('10:00:00');
      expect(formatCompactTimer(86_400)).toBe('24:00:00');
      expect(formatCompactTimer(360_000)).toBe('100:00:00');
      expect(formatCompactTimer(3_600_000)).toBe('1000:00:00');
      expect(formatCompactTimer(36_000_000)).toBe('10000:00:00');

      expect(formatFocusDuration(-100)).toBe('0 分');
      expect(formatFocusDuration(Number.NaN)).toBe('0 分');
      expect(formatFocusDuration(Number.POSITIVE_INFINITY)).toBe('0 分');
      expect(formatFocusDuration(3661)).toBe('1 时 01 分');
      expect(formatFocusDuration(36_000_000)).toBe('10000 时 00 分');

      expect(formatPetDuration(-100)).toBe('00:00');
      expect(formatPetDuration(Number.NaN)).toBe('00:00');
      expect(formatPetDuration(Number.POSITIVE_INFINITY)).toBe('00:00');
      expect(formatPetDuration(Number.NEGATIVE_INFINITY)).toBe('00:00');
      expect(formatPetDuration(3661)).toBe('1:01:01');
      expect(formatPetDuration(86_400)).toBe('24:00:00');
      expect(formatPetDuration(36_000_000)).toBe('10000:00:00');
    });
  });

  // =========================================================================
  // 2. Massive Cumulative Scale Stress (100h / 1,000h / 10,000h & 5,000 Records)
  // =========================================================================
  describe('2. Massive Cumulative Scale Stress (100h / 1,000h / 10,000h & 5,000 Records)', () => {
    const referenceNow = new Date(2026, 11, 15, 18, 0, 0);
    const massiveSessions = generateMassiveSessions(5_000, referenceNow);

    it('computes focus analytics for 5,000 sessions (>10,000h) in <500ms with exact finite totals', () => {
      const t0 = performance.now();
      const analytics = computeFocusAnalytics(massiveSessions, referenceNow);
      const elapsedMs = performance.now() - t0;

      expect(elapsedMs).toBeLessThan(500);
      expect(analytics.totalSessions).toBe(5_000);
      expect(analytics.totalDurationSec).toBe(5_000 * 7_500); // 37,500,000s = 10,416.67h
      expect(analytics.totalDurationSec).toBeGreaterThan(36_000_000);
      expect(Number.isFinite(analytics.totalDurationSec)).toBe(true);
      expect(Number.isFinite(analytics.todayDurationSec)).toBe(true);
      expect(analytics.todayDurationSec).toBeGreaterThan(0);
      expect(analytics.completedGoalsCount).toBe(2_500);
      expect(analytics.activeDaysAllTime).toBe(365);

      expect(analytics.dailySeries).toHaveLength(14);
      for (const pt of analytics.dailySeries) {
        expect(Number.isFinite(pt.totalSec)).toBe(true);
        expect(pt.totalSec).toBeGreaterThan(0);
      }

      expect(analytics.recentSessions).toHaveLength(12);
      for (let i = 1; i < analytics.recentSessions.length; i += 1) {
        expect(analytics.recentSessions[i - 1]!.startTime).toBeGreaterThanOrEqual(
          analytics.recentSessions[i]!.startTime,
        );
      }

      expect(formatDurationHuman(analytics.totalDurationSec)).toBe('10,416 小时');
      expect(formatCountHuman(10_000)).toBe('10,000');
    });

    it('evaluates milestones monotonically and idempotently from 0s through 10,000h (36,000,000s)', () => {
      const ladderCheckpoints: Array<{
        sec: number;
        expectedMainCount: number;
        expectNextNull: boolean;
      }> = [
        { sec: 0, expectedMainCount: 1, expectNextNull: false },
        { sec: 3_599, expectedMainCount: 1, expectNextNull: false },
        { sec: 3_600, expectedMainCount: 2, expectNextNull: false },
        { sec: 180_000, expectedMainCount: 8, expectNextNull: false }, // 50h
        { sec: 360_000, expectedMainCount: 11, expectNextNull: true }, // 100h
        { sec: 3_600_000, expectedMainCount: 11, expectNextNull: true }, // 1,000h
        { sec: 36_000_000, expectedMainCount: 11, expectNextNull: true }, // 10,000h
      ];

      let prevUnlockedIds: string[] = [];
      let prevCount = 0;

      for (const cp of ladderCheckpoints) {
        const res = evaluateMilestones({
          sessions: [],
          existingVerifiedFocusSec: cp.sec,
          previouslyUnlockedIds: prevUnlockedIds,
        });

        expect(res.unlockedMainIds).toHaveLength(cp.expectedMainCount);
        expect(res.unlockedMainIds.length).toBeGreaterThanOrEqual(prevCount);
        expect(new Set(res.unlockedIds).size).toBe(res.unlockedIds.length);

        // Strictly idempotent re-evaluation
        const rerun = evaluateMilestones({
          sessions: [],
          existingVerifiedFocusSec: cp.sec,
          previouslyUnlockedIds: res.unlockedIds,
        });
        expect(rerun.newlyUnlockedMain).toHaveLength(0);
        expect(rerun.newlyUnlockedHidden).toHaveLength(0);
        expect(rerun.unlockedIds).toEqual(res.unlockedIds);

        const nextProgress = getNextMilestoneProgress(cp.sec, res.unlockedIds, 25);
        expect(Number.isFinite(nextProgress.ratio)).toBe(true);
        expect(nextProgress.ratio).toBeGreaterThanOrEqual(0);
        expect(nextProgress.ratio).toBeLessThanOrEqual(1);
        expect(Number.isFinite(nextProgress.remainingSec)).toBe(true);
        expect(nextProgress.remainingSec).toBeGreaterThanOrEqual(0);

        if (cp.expectNextNull) {
          expect(nextProgress.next).toBeNull();
          expect(nextProgress.ratio).toBe(1);
          expect(nextProgress.remainingSec).toBe(0);
          expect(nextProgress.remainingPomodoros).toBe(0);
        } else {
          expect(nextProgress.next).not.toBeNull();
        }

        prevUnlockedIds = res.unlockedIds;
        prevCount = res.unlockedMainIds.length;
      }

      // Full 5,000 sessions + 10,000 completed Pomodoros
      const t0 = performance.now();
      const megaEval = evaluateMilestones({
        sessions: massiveSessions,
        completedPomodoros: 10_000,
      });
      expect(performance.now() - t0).toBeLessThan(500);
      expect(megaEval.unlockedMainIds).toHaveLength(MILESTONE_TRACK.length);
      expect(megaEval.unlockedHiddenIds).toHaveLength(HIDDEN_MILESTONES.length);
      expect(new Set(megaEval.unlockedIds).size).toBe(
        MILESTONE_TRACK.length + HIDDEN_MILESTONES.length,
      );
      expect(Number.isFinite(megaEval.effectiveFocusSec)).toBe(true);
      expect(megaEval.effectiveFocusSec).toBeGreaterThan(36_000_000);
    });

    it('evaluates & persists all standard, long-horizon, and hidden achievements against 5,000 sessions idempotently', async () => {
      const t0 = performance.now();
      const first = await evaluateAndPersistAchievements({ sessions: massiveSessions });
      const elapsedMs = performance.now() - t0;

      expect(elapsedMs).toBeLessThan(500);
      expect(first.evaluated).toHaveLength(ACHIEVEMENT_CATALOG.length);
      expect(first.newlyUnlocked).toHaveLength(ACHIEVEMENT_CATALOG.length);

      for (const item of first.evaluated) {
        expect(item.unlocked).toBe(true);
        expect(item.unlockedAt).not.toBeNull();
        expect(Number.isFinite(item.progress)).toBe(true);
        expect(item.progress).toBe(item.target);
      }

      // Second run must be 100% idempotent with zero DB writes
      hoistedMocks.upsertAchievementRecords.mockClear();
      const second = await evaluateAndPersistAchievements({ sessions: massiveSessions });
      expect(second.newlyUnlocked).toHaveLength(0);
      expect(hoistedMocks.upsertAchievementRecords).not.toHaveBeenCalled();
    });
  });

  // =========================================================================
  // 3. Backup Redaction & Legacy v0.4.0 Migration Stress
  // =========================================================================
  describe('3. Backup Redaction & Legacy v0.4.0 Migration Stress', () => {
    it('normalizes legacy v0.4.0 Dexie v3 backups lacking schedules, focusLogs, ai, and milestone fields', async () => {
      const legacyV040Backup = {
        app: BACKUP_APP_ID,
        schemaVersion: 1,
        exportedAt: 1_750_000_000_000,
        data: {
          sessions: [
            {
              sessionId: 'legacy-s1',
              date: '2025-11-12',
              startTime: 1_749_990_000_000,
              endTime: 1_749_991_500_000,
              durationSec: 1500,
              interruptions: 0,
              trackingMode: 'pomodoro',
              completedGoal: true,
              sceneId: 'window-rain',
            },
          ],
          todos: [
            {
              id: 'legacy-t1',
              title: '阅读论文',
              completed: false,
              focusSec: 1500,
              createdAt: 1_749_980_000_000,
            },
          ],
          memos: [],
          diaries: [],
          achievements: [],
          // Intentionally omits verifiedFocusSec, unlockedMilestones, unlockedHiddenChapters
          companion: {
            id: 'default',
            bondExp: 180,
            bondLevel: 3,
            completedPomodoros: 6,
            unlockedScenes: ['window-rain', 'sakura-dusk'],
            unlockedChapters: ['ch1-rain-window'],
            updatedAt: 1_750_000_000_000,
          },
          // Intentionally omits schedules & focusLogs
        },
        preferences: {
          // Intentionally omits spaceSettings.ai
          spaceSettings: {
            theme: 'night',
            weatherCity: '北京',
            companionPack: 'xiaoyu',
            voice: {
              ...DEFAULT_VOICE_SETTINGS,
              customApiKey: '',
            },
          },
          timerSettings: {
            mode: 'pomodoro',
            pomodoroMinutes: 25,
            breakMinutes: 5,
          },
        },
      };

      const parsed = parseAndValidateBackup(JSON.stringify(legacyV040Backup));
      expect(parsed.data.schedules).toEqual([]);
      expect(parsed.data.focusLogs).toEqual([]);
      expect(parsed.data.sessions).toHaveLength(1);
      expect(parsed.data.companion?.bondLevel).toBe(3);
      expect(parsed.preferences?.spaceSettings?.ai).toBeUndefined();

      const summary = await importLocalBackup(parsed);
      expect(summary).toEqual({
        sessionsCount: 1,
        todosCount: 1,
        memosCount: 0,
        diariesCount: 0,
        schedulesCount: 0,
        focusLogsCount: 0,
        bondLevel: 3,
      });
    });

    it('strictly redacts BOTH voice.customApiKey and ai.apiKey on export and preserves BOTH locally on redacted import', async () => {
      const settingsWithSecrets: SpaceSettings = {
        ...DEFAULT_SPACE_SETTINGS,
        theme: 'night',
        voice: {
          ...DEFAULT_VOICE_SETTINGS,
          provider: 'openai',
          customApiKey: 'sk-voice-999',
        },
        ai: {
          ...DEFAULT_AI_SETTINGS,
          enabled: true,
          apiKey: 'sk-llm-888',
        },
      };

      const exported = await exportLocalBackup({ spaceSettings: settingsWithSecrets });

      // Both keys MUST be strictly empty in exported payload and serialized JSON
      expect(exported.preferences?.spaceSettings?.voice?.customApiKey).toBe('');
      expect(exported.preferences?.spaceSettings?.ai?.apiKey).toBe('');
      const serialized = JSON.stringify(exported);
      expect(serialized).not.toContain('sk-voice-999');
      expect(serialized).not.toContain('sk-llm-888');
      // Input settings object must not be mutated
      expect(settingsWithSecrets.voice.customApiKey).toBe('sk-voice-999');
      expect(settingsWithSecrets.ai?.apiKey).toBe('sk-llm-888');

      // Seed local store with active secret keys
      useSpaceStore.getState().updateVoiceSettings({ customApiKey: 'sk-voice-999' });
      useSpaceStore.getState().updateAiSettings({ apiKey: 'sk-llm-888', enabled: true });

      // Apply redacted modern backup -> BOTH local keys MUST survive
      const reimported = parseAndValidateBackup(serialized);
      useSpaceStore.getState().updateSettings(reimported.preferences!.spaceSettings!);

      const afterModernImport = useSpaceStore.getState().settings;
      expect(afterModernImport.theme).toBe('night');
      expect(afterModernImport.voice.customApiKey).toBe('sk-voice-999');
      expect(afterModernImport.ai?.apiKey).toBe('sk-llm-888');

      // Apply legacy v0.4.0 redacted backup (without `ai` field & deprecated `edge` provider) -> migrates to offline-pack & preserves local keys
      useSpaceStore.getState().updateSettings({
        theme: 'sage',
        voice: {
          ...DEFAULT_VOICE_SETTINGS,
          provider: 'edge' as unknown as VoiceSettings['provider'],
          customApiKey: '',
        },
      });
      const afterLegacyImport = useSpaceStore.getState().settings;
      expect(afterLegacyImport.theme).toBe('sage');
      expect(afterLegacyImport.voice.provider).toBe('offline-pack');
      expect(afterLegacyImport.voice.customApiKey).toBe('sk-voice-999');
      expect(afterLegacyImport.ai?.apiKey).toBe('sk-llm-888');
    });
  });

  // =========================================================================
  // 4. AI Dialogue & Voice Fault-Injection Stress
  // =========================================================================
  describe('4. AI Dialogue & Voice Fault-Injection Stress', () => {
    const enabledAiSettings: AiDialogueSettings = {
      ...DEFAULT_AI_SETTINGS,
      enabled: true,
      apiKey: 'sk-stress-key',
      timeoutMs: 3_000,
    };

    it('survives HTTP 401/429/500, timeouts, malformed JSON, 50k spam, and adversarial OOC Eri payloads', async () => {
      // 1) Adversarial out-of-character payload for Eri
      const oocEriPayload = JSON.stringify({
        text: '人家好害羞呀!!!',
        expression: 'blush',
        motion: 'hop',
        voiceEmotion: 'invalid',
      });
      const eriParsed = parseAiDialogueResponse(oocEriPayload, ERI_CHARACTER_CARD);
      expect(eriParsed.ok).toBe(true);
      if (eriParsed.ok) {
        expect(ERI_CHARACTER_CARD.allowedExpressions).toContain(eriParsed.dialogue.expression);
        expect(eriParsed.dialogue.expression).not.toBe('blush');
        expect(ERI_CHARACTER_CARD.allowedMotions).toContain(eriParsed.dialogue.motion);
        expect(eriParsed.dialogue.motion).not.toBe('hop');
        expect(eriParsed.dialogue.voiceEmotion).toBe(ERI_CHARACTER_CARD.defaultVoiceEmotion);
      }

      // 2) 50,000-character spam payloads (both raw spam and JSON-wrapped spam)
      const rawSpam50k = '刷屏垃圾数据'.repeat(8_400); // > 50,000 chars
      expect(rawSpam50k.length).toBeGreaterThan(50_000);
      expect(parseAiDialogueResponse(rawSpam50k, ERI_CHARACTER_CARD).ok).toBe(false);
      expect(parseAiDialogueResponse('{'.repeat(50_000), ERI_CHARACTER_CARD).ok).toBe(false);

      const jsonSpam50k = JSON.stringify({
        text: '深夜高架桥车灯划过湿漉漉的柏油路面，'.repeat(3_000),
        expression: 'blush',
        motion: 'hop',
        voiceEmotion: 'not-real',
      });
      expect(jsonSpam50k.length).toBeGreaterThan(50_000);
      const parsedSpam = parseAiDialogueResponse(jsonSpam50k, ERI_CHARACTER_CARD);
      expect(parsedSpam.ok).toBe(true);
      if (parsedSpam.ok) {
        expect(parsedSpam.dialogue.text.length).toBeLessThanOrEqual(110);
        expect(parsedSpam.dialogue.text.length).toBeGreaterThan(2);
        expect(ERI_CHARACTER_CARD.allowedExpressions).toContain(parsedSpam.dialogue.expression);
        expect(ERI_CHARACTER_CARD.allowedMotions).toContain(parsedSpam.dialogue.motion);
      }

      // 3) Empty string & malformed JSON
      expect(parseAiDialogueResponse('', XIAOYU_CHARACTER_CARD).ok).toBe(false);
      expect(parseAiDialogueResponse('{broken', XIAOYU_CHARACTER_CARD).ok).toBe(false);
      expect(parseAiDialogueResponse('{broken}', XIAOYU_CHARACTER_CARD).ok).toBe(false);

      // 4) Fault-injected fetch matrix: HTTP 401, 429, 500, timeout AbortError, network reject, garbage 200
      const faultResponses: Array<() => Promise<Response>> = [
        async () => new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }),
        async () => new Response(JSON.stringify({ error: 'Rate limit exceeded' }), { status: 429 }),
        async () => new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500 }),
        async () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          throw err;
        },
        async () => {
          throw new TypeError('Failed to fetch');
        },
        async () => new Response('<html>502 Bad Gateway</html>', { status: 200 }),
        async () =>
          new Response(JSON.stringify({ content: '' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        async () =>
          new Response(JSON.stringify({ content: '{broken' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        async () =>
          new Response(JSON.stringify({}), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        async () =>
          new Response(JSON.stringify({ content: rawSpam50k }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      ];

      let faultIdx = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
        const factory = faultResponses[faultIdx]!;
        faultIdx += 1;
        return factory();
      });

      for (let i = 0; i < faultResponses.length; i += 1) {
        const res = await aiDialogueEngine.generateDialogue(
          { packId: 'eri', trigger: 'chat', localHour: 23 },
          enabledAiSettings,
        );
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.fallbackReason.length).toBeGreaterThan(0);
          expect(Number.isFinite(res.latencyMs)).toBe(true);
        }
      }
      expect(aiDialogueEngine.getHistory('eri')).toHaveLength(0);
    });

    it('caps rolling conversation history strictly at 6 turns across 50 consecutive calls', async () => {
      let maxMessagesSeen = 0;
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        const req = JSON.parse(String(init?.body ?? '{}')) as {
          messages: Array<{ role: string; content: string }>;
        };
        maxMessagesSeen = Math.max(maxMessagesSeen, req.messages.length);
        return new Response(
          JSON.stringify({
            model: enabledAiSettings.model,
            content: JSON.stringify({
              text: '高架桥风声稳下来了，继续推进手头这段。',
              expression: 'cool',
              motion: 'adjust_glasses',
              voiceEmotion: 'cool',
            }),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

      for (let turn = 1; turn <= 50; turn += 1) {
        const res = await aiDialogueEngine.generateDialogue(
          {
            packId: 'eri',
            trigger: 'chat',
            localHour: 22,
            userMessage: `连续压力轮次-${turn}`,
          },
          enabledAiSettings,
        );
        expect(res.ok).toBe(true);
        expect(aiDialogueEngine.getHistory('eri').length).toBeLessThanOrEqual(MAX_HISTORY_TURNS);
      }

      const history = aiDialogueEngine.getHistory('eri');
      expect(history).toHaveLength(MAX_HISTORY_TURNS);
      expect(MAX_HISTORY_TURNS).toBe(6);
      expect(history[0]?.user).toBe('连续压力轮次-45');
      expect(history[5]?.user).toBe('连续压力轮次-50');
      // 1 system + (6 turns * 2) + 1 current user = 14 messages max
      expect(maxMessagesSeen).toBe(1 + MAX_HISTORY_TURNS * 2 + 1);
    });

    it('handles extreme voiceEngine splitIntoSentences inputs and Route D 404 negative cache under repeated load', async () => {
      // 1) Empty / whitespace strings
      expect(splitIntoSentences('')).toEqual([]);
      expect(splitIntoSentences('   \n\r\n\t   ')).toEqual([]);

      // 2) 10,000-character text with zero punctuation (must stay linear & fast)
      const tenKNoPunct = '专'.repeat(10_000);
      const t0 = performance.now();
      const noPunctChunks = splitIntoSentences(tenKNoPunct);
      expect(performance.now() - t0).toBeLessThan(100);
      expect(noPunctChunks).toHaveLength(1);
      expect(noPunctChunks[0]).toHaveLength(10_000);

      // 3) 10,000-character pure punctuation (must never loop or return empty)
      const tenKPunct = '。！？；'.repeat(2_500);
      const punctChunks = splitIntoSentences(tenKPunct);
      expect(punctChunks.length).toBeGreaterThanOrEqual(1);
      expect(punctChunks.join('')).toBe(tenKPunct);

      // 4) Emoji & mixed CJK-English splitting
      const mixedLine =
        '☕️ Rainy Lo-Fi night in Tokyo! 🎧 今天也要稳步推进 PR #42，don’t rush, breathe slowly! ✨🚀 好啦，先完成眼前这一小段吧！🎉';
      const mixedChunks = splitIntoSentences(mixedLine);
      expect(mixedChunks.length).toBeGreaterThanOrEqual(2);
      for (const chunk of mixedChunks) {
        expect(chunk.trim().length).toBeGreaterThan(0);
      }
      expect(mixedChunks.join('')).toContain('PR #42');
      expect(mixedChunks.join('')).toContain('☕️');

      // 5) Route D negative cache under 25 repeated calls (404, SPA HTML fallback, empty blob, network reject)
      const missingClip404 = { packId: 'eri', chapterId: 'eri-ch01-late-frame', lineIndex: 404 };
      const missingClipHtml = { packId: 'eri', chapterId: 'eri-ch01-late-frame', lineIndex: 405 };
      const missingClipNet = { packId: 'eri', chapterId: 'eri-ch01-late-frame', lineIndex: 406 };
      const url404 = buildStaticStoryClipUrl(missingClip404);
      const urlHtml = buildStaticStoryClipUrl(missingClipHtml);
      const urlNet = buildStaticStoryClipUrl(missingClipNet);
      const staticProbeCounts = new Map<string, number>();
      let edgeSynthCount = 0;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url === url404) {
          staticProbeCounts.set(url, (staticProbeCounts.get(url) ?? 0) + 1);
          return new Response('Not Found', { status: 404 });
        }
        if (url === urlHtml) {
          staticProbeCounts.set(url, (staticProbeCounts.get(url) ?? 0) + 1);
          return new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          });
        }
        if (url === urlNet) {
          staticProbeCounts.set(url, (staticProbeCounts.get(url) ?? 0) + 1);
          throw new TypeError('Offline');
        }
        if (url === '/__tts/http') {
          edgeSynthCount += 1;
          return new Response(
            JSON.stringify({ mimeType: 'audio/mpeg', audioBase64: btoa('STRESS_MP3_BYTES') }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('Unexpected', { status: 500 });
      });

      hoistedMocks.playSpeechBlob.mockImplementation(async (_blob: Blob, onEnded?: () => void) => {
        onEnded?.();
      });

      const voiceSettings: VoiceSettings = {
        ...DEFAULT_VOICE_SETTINGS,
        enabled: true,
        provider: 'openai',
        customEndpoint: 'https://api.siliconflow.cn/v1/audio/speech',
        customApiKey: 'sk-stress-tts',
        enableStaticStoryPack: true,
        enableSentenceStreaming: false,
      };

      const clipCycle = [missingClip404, missingClipHtml, missingClipNet];
      for (let i = 0; i < 30; i += 1) {
        const res = await voiceEngine.speak(`动态台词变体 ${i % 5}`, voiceSettings, {
          packId: 'eri',
          storyClip: clipCycle[i % clipCycle.length]!,
          allowBrowserFallback: false,
        });
        expect(res.ok).toBe(true);
        expect(res.source === 'http' || res.source === 'cache').toBe(true);
      }

      // Every missing Route D clip (404 / SPA HTML / network error) must be probed STRICTLY ONCE!
      expect(staticProbeCounts.get(url404)).toBe(1);
      expect(staticProbeCounts.get(urlHtml)).toBe(1);
      expect(staticProbeCounts.get(urlNet)).toBe(1);
      // 5 unique texts -> synthesized once each, remaining 25 served from IndexedDB cache
      expect(edgeSynthCount).toBe(5);
    });
  });

  // =========================================================================
  // 5. Plugin Host Isolation & Concurrency Stress
  // =========================================================================
  describe('5. Plugin Host Isolation & Concurrency Stress', () => {
    it('isolates 50 mixed hostile/healthy plugins across 1,000 rapid events with zero leaks on unregister', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const host = new ChillSpacePluginHost();

      const eventFixtures: Array<{
        [K in ChillSpacePluginEventName]: {
          event: K;
          payload: ChillSpacePluginEventMap[K];
        };
      }[ChillSpacePluginEventName]> = [
        {
          event: 'timer:start',
          payload: { mode: 'pomodoro', phase: 'focus', targetSec: 1500, todoTitle: '压测任务' },
        },
        {
          event: 'timer:pause',
          payload: { mode: 'pomodoro', elapsedSec: 300, remainingSec: 1200 },
        },
        {
          event: 'timer:complete',
          payload: { mode: 'pomodoro', phase: 'focus', durationSec: 1500, todoTitle: '压测任务' },
        },
        {
          event: 'break:start',
          payload: { breakMinutes: 5 },
        },
        {
          event: 'schedule:trigger',
          payload: { scheduleId: 'sch-1', title: '喝水提醒', timeOfDay: '15:00' },
        },
        {
          event: 'companion:speak',
          payload: { packId: 'eri', text: '继续稳住节奏。', emotion: 'cool' },
        },
        {
          event: 'scene:change',
          payload: { sceneId: 'urban-neon-rain' },
        },
        {
          event: 'todo:done',
          payload: { todoId: 'todo-99', title: '完成压测' },
        },
        {
          event: 'milestone:unlocked',
          payload: { milestoneId: 'm-100h', title: '百时常明' },
        },
        {
          event: 'focus:log',
          payload: { date: '2026-12-15', durationSec: 1500, note: '非常顺利' },
        },
      ];

      const slots: PluginWidgetSlotId[] = ['drawer-footer', 'pet-menu', 'hud-extra'];
      let rogueSetupListenerCalls = 0;

      // 10 plugins that throw during setup (after attaching partial listeners & widgets)
      for (let i = 0; i < 10; i += 1) {
        expect(() =>
          host.register({
            id: `throw-setup-${i}`,
            name: `Throw Setup ${i}`,
            version: '0.1.0',
            setup({ on, actions }) {
              for (const fx of eventFixtures) {
                on(fx.event, () => {
                  rogueSetupListenerCalls += 1;
                });
              }
              actions.registerWidget({
                id: `rogue-widget-${i}`,
                slot: slots[i % slots.length]!,
                label: 'Rogue',
                onActivate: () => {},
              });
              throw new Error(`setup crash #${i}`);
            },
          }),
        ).not.toThrow();
      }

      // 10 plugins whose event listeners throw on every emit
      for (let i = 0; i < 10; i += 1) {
        host.register({
          id: `throw-emit-${i}`,
          name: `Throw Emit ${i}`,
          version: '0.1.0',
          setup({ on, actions }) {
            for (const fx of eventFixtures) {
              on(fx.event, () => {
                throw new Error(`emit crash #${i} on ${fx.event}`);
              });
            }
            actions.registerWidget({
              id: `emit-widget-${i}`,
              slot: slots[i % slots.length]!,
              label: `EmitCrash ${i}`,
              onActivate: () => {
                throw new Error(`widget crash #${i}`);
              },
            });
          },
        });
      }

      // 10 plugins whose teardown throws
      const teardownCounts = new Array<number>(10).fill(0);
      for (let i = 0; i < 10; i += 1) {
        host.register({
          id: `throw-teardown-${i}`,
          name: `Throw Teardown ${i}`,
          version: '0.1.0',
          setup({ on, actions }) {
            for (const fx of eventFixtures) {
              on(fx.event, () => {
                teardownCounts[i] = (teardownCounts[i] ?? 0) + 1;
              });
            }
            actions.registerWidget({
              id: `td-widget-${i}`,
              slot: slots[i % slots.length]!,
              label: `TeardownCrash ${i}`,
              onActivate: () => {},
            });
            return () => {
              throw new Error(`teardown crash #${i}`);
            };
          },
        });
      }

      // 20 healthy plugins listening across all 10 event types + registering widgets
      const healthyCounts = new Array<number>(20).fill(0);
      for (let i = 0; i < 20; i += 1) {
        host.register({
          id: `healthy-${i}`,
          name: `Healthy ${i}`,
          version: '1.0.0',
          setup({ on, actions }) {
            for (const fx of eventFixtures) {
              on(fx.event, () => {
                healthyCounts[i] = (healthyCounts[i] ?? 0) + 1;
              });
            }
            actions.registerWidget({
              id: `healthy-widget-${i}`,
              slot: slots[i % slots.length]!,
              label: `Healthy Widget ${i}`,
              onActivate: () => {},
            });
          },
        });
      }

      // 10 throw-on-setup plugins must already be purged; 40 remain active with 40 widgets
      expect(host.listPlugins()).toHaveLength(40);
      expect(host.listWidgets()).toHaveLength(40);

      // Activating hostile widgets must never reject or crash the host
      for (const widget of host.listWidgets()) {
        expect(() => void widget.onActivate()).not.toThrow();
      }

      // Fire 1,000 rapid events across all 10 event types
      const t0 = performance.now();
      for (let n = 0; n < 1_000; n += 1) {
        const fx = eventFixtures[n % eventFixtures.length]!;
        expect(() => {
          host.emit(fx.event, fx.payload as never);
        }).not.toThrow();
      }
      const emitElapsedMs = performance.now() - t0;

      expect(emitElapsedMs).toBeLessThan(1_000);
      expect(rogueSetupListenerCalls).toBe(0);

      // Every single one of the 20 healthy plugins MUST receive all 1,000 events!
      for (let i = 0; i < 20; i += 1) {
        expect(healthyCounts[i]).toBe(1_000);
      }
      for (let i = 0; i < 10; i += 1) {
        expect(teardownCounts[i]).toBe(1_000);
      }

      // Unregister ALL 40 remaining plugins (including the 10 throwing teardowns)
      const activeIds = host.listPlugins().map((p) => p.id);
      for (const id of activeIds) {
        expect(() => host.unregister(id)).not.toThrow();
      }

      expect(host.listPlugins()).toHaveLength(0);
      expect(host.listWidgets()).toHaveLength(0);

      // Post-unregister verification burst: 0 leaked listeners allowed!
      const countsSnapshot = [...healthyCounts];
      const tdSnapshot = [...teardownCounts];
      for (let n = 0; n < 100; n += 1) {
        const fx = eventFixtures[n % eventFixtures.length]!;
        host.emit(fx.event, fx.payload as never);
      }
      expect(healthyCounts).toEqual(countsSnapshot);
      expect(teardownCounts).toEqual(tdSnapshot);
      expect(rogueSetupListenerCalls).toBe(0);
      expect(warnSpy).toHaveBeenCalled();
    });
  });
});
