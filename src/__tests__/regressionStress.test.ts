import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AchievementRecord, FocusSession, VoiceSettings } from '../types';

const mockState = vi.hoisted(() => {
  const sessions = new Map<string, FocusSession>();
  const achievements = new Map<string, AchievementRecord>();
  return {
    sessions,
    achievements,
    upsertSession: vi.fn(async (session: FocusSession) => {
      sessions.set(session.sessionId, { ...session });
    }),
    deleteSession: vi.fn(async (sessionId: string) => {
      sessions.delete(sessionId);
    }),
    listAchievementRecords: vi.fn(async () => Array.from(achievements.values())),
    upsertAchievementRecords: vi.fn(async (items: AchievementRecord[]) => {
      // Simulate async IndexedDB latency so concurrent calls overlap without serialization
      await Promise.resolve();
      for (const item of items) {
        achievements.set(item.id, { ...item });
      }
    }),
    pulseGentleCue: vi.fn(),
    playGentleChime: vi.fn(),
  };
});

vi.mock('../db', () => ({
  upsertSession: mockState.upsertSession,
  deleteSession: mockState.deleteSession,
  listAchievementRecords: mockState.listAchievementRecords,
  upsertAchievementRecords: mockState.upsertAchievementRecords,
  getCachedVoiceClip: vi.fn(async () => undefined),
  putCachedVoiceClip: vi.fn(async () => {}),
}));

vi.mock('../engines/audioEngine', () => ({
  audioEngine: {
    pulseGentleCue: mockState.pulseGentleCue,
    playSpeechBlob: vi.fn(),
    stopSpeech: vi.fn(),
    setDucking: vi.fn(),
  },
}));

vi.mock('../engines/chime', () => ({
  playGentleChime: mockState.playGentleChime,
}));

import { BUILTIN_LOFI_TRACKS } from '../config/lofiTracks';
import { computeEffectiveFocusSec } from '../config/milestones';
import { parseAndValidateBackup } from '../db/backup';
import { DEFAULT_VOICE_SETTINGS } from '../store/useSpaceStore';
import { DEFAULT_TIMER_SETTINGS, useTimerStore } from '../store/useTimerStore';
import { evaluateAndPersistAchievements } from '../engines/achievementEngine';
import { SpeechTrackController } from '../engines/audio/speechTrackController';
import { startLofiTrackSynth } from '../engines/lofiSynth';
import { ChillSpacePluginHost } from '../engines/pluginHost';
import { sessionTracker } from '../engines/sessionTracker';
import { buildVoiceCacheKey, resolveEffectiveVoiceSettings } from '../engines/voiceEngine';

describe('Cross-Layer Accounting, Audio, Backup & Concurrency Regression Suite', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 10, 9, 0, 0));
    mockState.sessions.clear();
    mockState.achievements.clear();
    mockState.upsertSession.mockClear();
    mockState.deleteSession.mockClear();
    mockState.listAchievementRecords.mockClear();
    mockState.upsertAchievementRecords.mockClear();
    mockState.pulseGentleCue.mockClear();
    mockState.playGentleChime.mockClear();

    sessionTracker.discardCurrentSession();
    useTimerStore.setState({
      settings: {
        ...DEFAULT_TIMER_SETTINGS,
        mode: 'pomodoro',
        pomodoroMinutes: 25,
        breakMinutes: 5,
      },
      status: 'idle',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: 25 * 60,
      plannedDurationSec: 25 * 60,
      pendingMsRemainder: 0,
      roundDeadlineEpochMs: null,
      lastTickAt: null,
      lastInteractionAt: Date.now(),
      goalTriggered: false,
      activeReminder: null,
      awayCheck: null,
    });
  });

  afterEach(() => {
    sessionTracker.discardCurrentSession();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('1. keeps 4x25m Pomodoro + 3x5m break accounting exact (6000s focus, 0s break leaked, 4 goals, 9000s effective)', async () => {
    sessionTracker.startSession('pomodoro', 'window-rain');

    for (let round = 0; round < 4; round += 1) {
      if (round === 0) {
        useTimerStore.getState().startTimer();
      } else {
        useTimerStore.getState().startNextFocus();
      }

      // Advance 25 minutes in 60s chunks
      for (let m = 0; m < 25; m += 1) {
        vi.advanceTimersByTime(60_000);
        useTimerStore.getState().tick();
      }
      await sessionTracker.flush(true);
      expect(useTimerStore.getState().status).toBe('completed');

      // Run 5-minute break after the first 3 focus rounds
      if (round < 3) {
        useTimerStore.getState().startBreak();
        for (let m = 0; m < 5; m += 1) {
          vi.advanceTimersByTime(60_000);
          useTimerStore.getState().tick();
        }
        await sessionTracker.flush(true);
        expect(useTimerStore.getState().status).toBe('completed');
        expect(useTimerStore.getState().phase).toBe('break');
      }
    }

    sessionTracker.sealCurrentSession();
    await Promise.resolve();

    const persisted = Array.from(mockState.sessions.values());
    const totalFocusSec = persisted.reduce((sum, s) => sum + s.durationSec, 0);
    const completedGoals = persisted.filter((s) => s.completedGoal).length;

    expect(persisted).toHaveLength(4);
    expect(totalFocusSec).toBe(6_000); // Exact 4 * 1500s; 0s from 3x5m breaks
    expect(completedGoals).toBe(4);
    expect(computeEffectiveFocusSec(persisted, completedGoals)).toBe(9_000); // Exact 1.5x
  });

  it('2. rolls back stopwatch idle-away consistently across useTimerStore & sessionTracker and blocks bypass resume', async () => {
    useTimerStore.getState().updateSettings({
      mode: 'stopwatch',
      stopwatchGoalMinutes: 30,
    });
    sessionTracker.startSession('stopwatch', 'misty-hills');
    useTimerStore.getState().startTimer();

    // 10m active focus ticked every minute with interaction at t=10m
    for (let m = 0; m < 10; m += 1) {
      vi.advanceTimersByTime(60_000);
      useTimerStore.getState().recordUserActivity(Date.now());
      sessionTracker.recordInteraction();
      useTimerStore.getState().tick();
    }

    // 95m completely idle (crosses 30m goal falsely while away, then triggers 90m idle-away guard)
    for (let i = 0; i < 95; i += 1) {
      vi.advanceTimersByTime(60_000);
      useTimerStore.getState().tick();
      if (useTimerStore.getState().awayCheck) break;
    }

    const pausedState = useTimerStore.getState();
    expect(pausedState.awayCheck).not.toBeNull();
    expect(pausedState.awayCheck?.reason).toBe('idle-away');
    expect(pausedState.status).toBe('paused');

    // Attempting to bypass awayCheck via resumeTimer() must be refused
    useTimerStore.getState().resumeTimer();
    expect(useTimerStore.getState().status).toBe('paused');
    expect(useTimerStore.getState().awayCheck).not.toBeNull();

    // Resolve by trimming away duration and stopping
    const trimDelta = useTimerStore.getState().resolveAwayCheck('trim-and-stop');
    expect(trimDelta).toBeLessThan(0);
    await sessionTracker.flush(true);

    const persisted = Array.from(mockState.sessions.values());
    expect(persisted).toHaveLength(1);
    expect(persisted[0]!.durationSec).toBe(600); // Trimmed back to 10m real focus
    expect(persisted[0]!.completedGoal).toBe(false); // Goal achieved while away was revoked
  });

  it('3. preserves sub-second remainder across 100 rapid pause/resume cycles and freezes planned round duration', () => {
    useTimerStore.getState().startTimer();

    for (let i = 0; i < 100; i += 1) {
      vi.advanceTimersByTime(350);
      useTimerStore.getState().pauseTimer();
      useTimerStore.getState().resumeTimer();
    }

    // 100 * 350ms = 35s exact elapsed -> remainingSec = 1500 - 35 = 1465
    expect(useTimerStore.getState().elapsedSec).toBe(35);
    expect(useTimerStore.getState().remainingSec).toBe(1465);

    // Editing pomodoroMinutes mid-round must not rewrite plannedDurationSec or reminder copy
    useTimerStore.getState().updateSettings({ pomodoroMinutes: 45 });
    expect(useTimerStore.getState().plannedDurationSec).toBe(25 * 60);

    vi.advanceTimersByTime(1465 * 1000);
    useTimerStore.getState().tick();
    expect(useTimerStore.getState().status).toBe('completed');
    expect(useTimerStore.getState().activeReminder?.subtitle).toContain('25 分钟');
  });

  it('4. prevents LofiSynthEngine oscillator storm on 60-minute sleep/throttle wake-up', () => {
    let fakeCtxTime = 1.0;
    let oscCount = 0;
    let bufferSrcCount = 0;
    const scheduledTimes: number[] = [];

    const makeParam = () => ({
      value: 0,
      setValueAtTime: vi.fn((_v: number, t: number) => scheduledTimes.push(t)),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    });

    const fakeCtx = {
      get currentTime() {
        return fakeCtxTime;
      },
      sampleRate: 44100,
      createGain: vi.fn(() => ({
        gain: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
      createBiquadFilter: vi.fn(() => ({
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
      createOscillator: vi.fn(() => {
        oscCount += 1;
        return {
          type: 'sine',
          frequency: makeParam(),
          detune: makeParam(),
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }),
      createBuffer: vi.fn((_ch: number, len: number) => ({
        getChannelData: () => new Float32Array(len),
      })),
      createBufferSource: vi.fn(() => {
        bufferSrcCount += 1;
        return {
          buffer: null,
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }),
    } as unknown as AudioContext;

    const destination = { connect: vi.fn() } as unknown as AudioNode;
    const synth = startLofiTrackSynth(fakeCtx, destination, BUILTIN_LOFI_TRACKS[0]!);

    const baselineNodes = oscCount + bufferSrcCount;
    // Simulate laptop sleep for 60 minutes (currentTime jumps +3600s)
    fakeCtxTime += 3600;
    scheduledTimes.length = 0;
    vi.advanceTimersByTime(100);

    const deltaNodes = oscCount + bufferSrcCount - baselineNodes;
    expect(deltaNodes).toBeLessThanOrEqual(48); // Bounded wake catch-up (vs ~15,000+ without guard)
    expect(scheduledTimes.every((t) => t >= fakeCtxTime - 0.1)).toBe(true);

    synth.stop();
  });

  it('5. releases ducking & revokes Blob URLs on SpeechTrackController rejection, avoids volume^2, and distinguishes voice cache keys', async () => {
    const duckingCalls: boolean[] = [];
    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    let urlCounter = 0;

    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => {
      const u = `blob:test-${++urlCounter}`;
      createdUrls.push(u);
      return u;
    });
    URL.revokeObjectURL = vi.fn((u: string) => {
      revokedUrls.push(u);
    });

    const createdAudioEls: Array<{
      volume: number;
      pause: ReturnType<typeof vi.fn>;
      play: ReturnType<typeof vi.fn>;
    }> = [];
    let shouldRejectPlay = false;

    class MockAudio {
      src = '';
      volume = 0.5;
      playbackRate = 1;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      pause = vi.fn();
      load = vi.fn();
      play = vi.fn(() => {
        if (shouldRejectPlay) {
          return Promise.reject(new Error('NotAllowedError'));
        }
        return Promise.resolve();
      });
      constructor(src?: string) {
        if (src) this.src = src;
        createdAudioEls.push(this);
      }
    }

    vi.stubGlobal('Audio', MockAudio);

    const fakeSpeechGain = {
      gain: { value: 0.9, setTargetAtTime: vi.fn() },
    } as unknown as GainNode;
    const fakeCtx = {
      state: 'running',
      currentTime: 0,
      resume: vi.fn(async () => {}),
      // Force fallback to HTMLAudioElement routed through speechGain
      decodeAudioData: vi.fn(async () => {
        throw new Error('Unsupported container');
      }),
      createMediaElementSource: vi.fn(() => ({
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
    } as unknown as AudioContext;

    const controller = new SpeechTrackController({
      ensureContext: () => fakeCtx,
      getSpeechGain: () => fakeSpeechGain,
      getSpeechAnalyser: () => null,
      getSpeechTimeData: () => null,
      applyTrackGain: vi.fn(),
      setDucking: (ducked: boolean) => duckingCalls.push(ducked),
    });
    controller.setVolume(0.5);

    try {
      // 1) Normal playback routed through speechGain must set el.volume = 1 (no volume^2)
      await controller.playBlob(new Blob(['a'], { type: 'audio/mpeg' }));
      expect(createdAudioEls[0]!.volume).toBe(1);
      expect(duckingCalls[duckingCalls.length - 1]).toBe(true);

      // 2) Rejection storm (10 calls) must ALWAYS restore ducking=false and revoke every Blob URL
      shouldRejectPlay = true;
      for (let i = 0; i < 10; i += 1) {
        await expect(
          controller.playBlob(new Blob(['fail'], { type: 'audio/mpeg' })),
        ).rejects.toThrow('NotAllowedError');
      }
      expect(duckingCalls[duckingCalls.length - 1]).toBe(false);
      expect(revokedUrls.length).toBe(createdUrls.length);
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
      vi.unstubAllGlobals();
    }

    // 3) Cache key sensitivity to customBodyTemplate & refText, plus voice inheritance toggle
    const baseVoice: VoiceSettings = {
      ...DEFAULT_VOICE_SETTINGS,
      provider: 'custom-post',
      customEndpoint: 'http://127.0.0.1:9880/tts',
      customBodyTemplate: '{"text":"{{text}}","speed":1.0}',
    };
    const k1 = buildVoiceCacheKey('你好', baseVoice, { emotion: 'warm', refText: 'ref-a' });
    const k2 = buildVoiceCacheKey(
      '你好',
      { ...baseVoice, customBodyTemplate: '{"text":"{{text}}","speed":1.2}' },
      { emotion: 'warm', refText: 'ref-a' },
    );
    const k3 = buildVoiceCacheKey('你好', baseVoice, { emotion: 'warm', refText: 'ref-b' });
    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);

    const unified = resolveEffectiveVoiceSettings(
      { ...DEFAULT_VOICE_SETTINGS, useIndependentPackVoice: false, edgeVoice: 'zh-CN-YunjianNeural' },
      'eri',
      'cool',
    );
    expect(unified.settings.edgeVoice).toBe('zh-CN-YunjianNeural');
    expect(unified.usedPackOverride).toBe(false);
  });

  it('6. rejects malformed backups (empty data object, bad schemaVersion, missing PK) while accepting legacy v0.4.0 payloads', () => {
    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({ app: 'lofi-chill-space', schemaVersion: 1, data: {} }),
      ),
    ).toThrow();

    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({
          app: 'lofi-chill-space',
          schemaVersion: 99,
          data: { sessions: [], todos: [], memos: [], diaries: [], achievements: [] },
        }),
      ),
    ).toThrow();

    expect(() =>
      parseAndValidateBackup(
        JSON.stringify({
          app: 'lofi-chill-space',
          schemaVersion: 1,
          data: {
            sessions: [{ durationSec: 120 }], // missing sessionId
            todos: [],
            memos: [],
            diaries: [],
            achievements: [],
          },
        }),
      ),
    ).toThrow();

    // Valid legacy v0.4.0 backup (omits v4 schedules & focusLogs arrays) must succeed
    const legacy = parseAndValidateBackup(
      JSON.stringify({
        app: 'lofi-chill-space',
        schemaVersion: 1,
        exportedAt: Date.now(),
        data: {
          sessions: [{ sessionId: 'legacy-1', date: '2026-01-01', startTime: 1, endTime: 2, durationSec: 60, interruptions: 0 }],
          todos: [{ id: 't1', title: 'Old task', completed: false, focusSec: 0, pomodoros: 0, createdAt: 1 }],
          memos: [],
          diaries: [],
          achievements: [],
          companion: null,
        },
      }),
    );
    expect(legacy.data.sessions).toHaveLength(1);
    expect(legacy.data.todos).toHaveLength(1);
  });

  it('7. isolates PluginHost 100x hot-reload from stale off() & post-unregister ghosts and serializes concurrent achievement evals', async () => {
    const host = new ChillSpacePluginHost();
    let activeCalls = 0;
    const handles: {
      staleOff?: () => void;
      escapedScopedOn?: (fn: () => void) => () => void;
      escapedRegisterWidget?: () => void;
    } = {};

    for (let i = 0; i < 100; i += 1) {
      const idx = i;
      host.register({
        id: 'hot-plugin',
        name: `Hot Plugin v${i}`,
        version: `1.0.${i}`,
        setup({ on, actions }) {
          const off = on('scene:change', () => {
            if (idx === 99) activeCalls += 1;
          });
          if (idx === 0) {
            handles.staleOff = off;
            handles.escapedScopedOn = (fn) => on('scene:change', fn);
            handles.escapedRegisterWidget = () => {
              actions.registerWidget({
                id: 'ghost-widget',
                slot: 'hud-extra',
                label: 'Ghost',
                onActivate: () => {},
              });
            };
          }
        },
      });
    }

    // Calling stale off() from instance #0 must NOT delete instance #99's listener
    handles.staleOff?.();
    host.emit('scene:change', { sceneId: 'window-rain' });
    expect(activeCalls).toBe(1);

    // Delayed registration from unregistered instance #0 must be rejected (0 ghost listeners/widgets)
    let ghostCalls = 0;
    handles.escapedScopedOn?.(() => {
      ghostCalls += 1;
    });
    handles.escapedRegisterWidget?.();
    host.emit('scene:change', { sceneId: 'misty-hills' });
    expect(ghostCalls).toBe(0);
    expect(host.listWidgets()).toHaveLength(0);

    // 10 concurrent achievement evaluations must only report newlyUnlocked ONCE
    const nightSession: FocusSession = {
      sessionId: 'night-1',
      date: '2026-07-10',
      startTime: new Date(2026, 6, 10, 23, 0, 0).getTime(),
      endTime: new Date(2026, 6, 10, 23, 35, 0).getTime(),
      durationSec: 2100,
      interruptions: 0,
      trackingMode: 'pomodoro',
      completedGoal: true,
    };

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        evaluateAndPersistAchievements({ sessions: [nightSession] }),
      ),
    );
    const totalNewNightUnlocks = results.reduce(
      (sum, r) => sum + r.newlyUnlocked.filter((a) => a.id === 'night_lamp_companion').length,
      0,
    );
    expect(totalNewNightUnlocks).toBe(1);
  });
});
