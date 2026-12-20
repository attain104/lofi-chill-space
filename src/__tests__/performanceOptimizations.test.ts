import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getUnlockedChaptersForLevel,
  LEVEL_UNLOCKED_CHAPTERS,
} from '../config/bondLevels';
import { STORY_CHAPTERS } from '../config/companionStory';
import { AudioEngine } from '../engines/audioEngine';
import {
  CompanionRigEngine,
  ERI_RIG_MANIFEST,
  estimateRigAssetsMemory,
  releaseRigAssets,
  XIAOYU_RIG_MANIFEST,
  type LoadedRigAssets,
} from '../engines/companionRigEngine';
import { RIG_LAYER_BOUNDS } from '../engines/rig/layerBounds';
import { __resetDedupedStorageCache } from '../store/dedupedStorage';
import { useTimerStore } from '../store/useTimerStore';
import {
  __resetPowerStateForTests,
  __setPowerSignalsForTests,
  formatPowerStatusLabel,
  getPowerState,
  setPowerSavePreference,
  subscribePowerState,
} from '../utils/powerMode';
import {
  __resetVisibilityForTests,
  getVisibilityState,
  isAppHidden,
  setDesktopWindowHidden,
  subscribeVisibility,
} from '../utils/visibility';

describe('Performance optimization invariants', () => {
  beforeEach(() => {
    __resetDedupedStorageCache();
    __resetVisibilityForTests();
    __resetPowerStateForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('deduplicates redundant localStorage.setItem writes on per-second timer ticks while persisting real settings edits', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const store = useTimerStore.getState();

    // Prime persisted value once
    store.updateSettings({ pomodoroMinutes: 25 });
    setItemSpy.mockClear();

    // Repeated runtime ticks mutate elapsedSec/remainingSec/lastTickAt only (not partialized settings)
    useTimerStore.setState({
      status: 'running',
      phase: 'focus',
      elapsedSec: 0,
      remainingSec: 1500,
      lastTickAt: 1_000_000,
      lastInteractionAt: 1_000_000,
    });
    for (let i = 1; i <= 10; i += 1) {
      useTimerStore.getState().tick(1_000_000 + i * 1000);
    }
    expect(setItemSpy).not.toHaveBeenCalled();

    // Real settings mutation must still persist immediately
    useTimerStore.getState().updateSettings({ pomodoroMinutes: 30 });
    expect(setItemSpy).toHaveBeenCalledTimes(1);
    expect(setItemSpy.mock.calls[0]?.[0]).toBe('chillspace-timer-settings');

    // Reset back cleanly
    useTimerStore.getState().resetTimer();
  });

  it('keeps RIG_LAYER_BOUNDS strictly inside 1344x756, preserves 0px bitmap placement, and disposes bitmaps cleanly', () => {
    for (const [url, bound] of Object.entries(RIG_LAYER_BOUNDS)) {
      expect(bound.x, url).toBeGreaterThanOrEqual(0);
      expect(bound.y, url).toBeGreaterThanOrEqual(0);
      expect(bound.w, url).toBeGreaterThan(0);
      expect(bound.h, url).toBeGreaterThan(0);
      expect(bound.x + bound.w, url).toBeLessThanOrEqual(XIAOYU_RIG_MANIFEST.width);
      expect(bound.y + bound.h, url).toBeLessThanOrEqual(XIAOYU_RIG_MANIFEST.height);
    }

    // Verify key Xiaoyu & Eri layers are present in bounds map
    expect(RIG_LAYER_BOUNDS[XIAOYU_RIG_MANIFEST.head.irises]).toBeDefined();
    expect(RIG_LAYER_BOUNDS[ERI_RIG_MANIFEST.head.irises]).toBeDefined();
    expect(RIG_LAYER_BOUNDS[XIAOYU_RIG_MANIFEST.head.mouthTalk]).toBeDefined();
    expect(RIG_LAYER_BOUNDS[ERI_RIG_MANIFEST.head.mouthTalk]).toBeDefined();

    // Verify trimmed bitmap drawImage blits at exact (bound.x, bound.y, bound.w, bound.h)
    const closeSpy = vi.fn();
    const fakeBitmap = { close: closeSpy } as unknown as ImageBitmap;
    const headBound = RIG_LAYER_BOUNDS[XIAOYU_RIG_MANIFEST.head.base]!;
    const assets: LoadedRigAssets = {
      images: new Map([
        [XIAOYU_RIG_MANIFEST.staticLayers.roomDesk, {} as HTMLImageElement],
        [XIAOYU_RIG_MANIFEST.head.base, {} as HTMLImageElement],
      ]),
      bitmaps: new Map([
        [XIAOYU_RIG_MANIFEST.head.base, { bitmap: fakeBitmap, ...headBound }],
      ]),
      ready: true,
    };

    const drawCalls: unknown[][] = [];
    const mockCtx = {
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      clearRect: () => {},
      fillRect: () => {},
      beginPath: () => {},
      rect: () => {},
      ellipse: () => {},
      arc: () => {},
      clip: () => {},
      fill: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      transform: () => {},
      drawImage: (...args: unknown[]) => drawCalls.push(args),
    } as unknown as CanvasRenderingContext2D;

    const engine = new CompanionRigEngine(XIAOYU_RIG_MANIFEST);
    engine.stepAndRender(
      mockCtx,
      assets,
      {
        pose: 'idle',
        expression: 'calm',
        hairstyle: 'bun',
        glassesOn: false,
        lampLit: false,
        musicPlaying: false,
        speaking: false,
        speechLevel: null,
        pointerX: 0,
        pointerY: 0,
        pointerActive: false,
        reactionBoost: 0,
        reducedMotion: false,
        debug: null,
      },
      0.016,
    );

    const bitmapCall = drawCalls.find((args) => args[0] === fakeBitmap);
    expect(bitmapCall).toEqual([fakeBitmap, headBound.x, headBound.y, headBound.w, headBound.h]);

    releaseRigAssets(assets);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(assets.bitmaps?.size).toBe(0);
  });

  it('coordinates desktop hidden-window state and DOM data-page-hidden attribute without duplicate notifications', () => {
    const events: Array<{ hidden: boolean; focused: boolean }> = [];
    const unsub = subscribeVisibility((s) => events.push(s));

    expect(isAppHidden()).toBe(false);
    expect(document.documentElement.dataset.pageHidden).toBe('false');

    setDesktopWindowHidden(true);
    expect(isAppHidden()).toBe(true);
    expect(getVisibilityState()).toEqual({ hidden: true, focused: false });
    expect(document.documentElement.dataset.pageHidden).toBe('true');

    // Duplicate set should not emit again
    setDesktopWindowHidden(true);
    expect(events).toHaveLength(1);

    setDesktopWindowHidden(false);
    expect(isAppHidden()).toBe(false);
    expect(document.documentElement.dataset.pageHidden).toBe('false');
    expect(events).toHaveLength(2);

    // Self-healing: window focus event must clear stale desktopWindowHidden even if native event was missed
    setDesktopWindowHidden(true);
    expect(isAppHidden()).toBe(true);
    window.dispatchEvent(new Event('focus'));
    expect(isAppHidden()).toBe(false);
    expect(document.documentElement.dataset.pageHidden).toBe('false');

    unsub();
  });

  it('does not suspend AudioContext while speech audio is still asynchronously decoding', async () => {
    vi.useFakeTimers();

    const suspendSpy = vi.fn().mockResolvedValue(undefined);
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const startSpy = vi.fn();
    let resolveDecode!: (buf: AudioBuffer) => void;

    const createGainNode = () => ({
      gain: {
        value: 1,
        cancelScheduledValues: vi.fn(),
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    });

    class SlowDecodeAudioContext {
      state: AudioContextState = 'running';
      currentTime = 0;
      sampleRate = 48000;
      destination = {};
      suspend = suspendSpy.mockImplementation(async () => {
        this.state = 'suspended';
      });
      resume = resumeSpy.mockImplementation(async () => {
        this.state = 'running';
      });
      close = vi.fn().mockResolvedValue(undefined);
      createGain = vi.fn(createGainNode);
      createAnalyser = vi.fn(() => ({
        fftSize: 256,
        smoothingTimeConstant: 0.35,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }));
      createBuffer = vi.fn((channels: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
        numberOfChannels: channels,
      }));
      createBufferSource = vi.fn(() => ({
        buffer: null,
        loop: false,
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: startSpy,
        stop: vi.fn(),
      }));
      createBiquadFilter = vi.fn(() => ({
        type: 'lowpass',
        frequency: { value: 1000 },
        Q: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
      }));
      createOscillator = vi.fn(() => ({
        type: 'sine',
        frequency: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
      decodeAudioData = vi.fn(
        () =>
          new Promise<AudioBuffer>((resolve) => {
            resolveDecode = resolve;
          }),
      );
    }

    vi.stubGlobal('AudioContext', SlowDecodeAudioContext);

    const engine = new AudioEngine();
    engine.setPreset('rain');
    await engine.setAmbientPlaying(true);
    await engine.setAmbientPlaying(false);
    startSpy.mockClear();

    // Start speech while ambient is still fading out; decodeAudioData stays pending for >2s
    const fakeBlob = {
      arrayBuffer: async () => new ArrayBuffer(16),
    } as unknown as Blob;
    const playPromise = engine.playSpeechBlob(fakeBlob);

    await vi.advanceTimersByTimeAsync(2500);
    // Ambient fade-out + 1200ms idle grace elapsed, yet AudioContext MUST NOT suspend while speech decodes
    expect(suspendSpy).not.toHaveBeenCalled();

    resolveDecode({} as AudioBuffer);
    await playPromise;
    expect(startSpy).toHaveBeenCalledTimes(1);

    engine.dispose();
  });

  it('suspends AudioContext automatically after all tracks go idle and cancels suspend if playback resumes', async () => {
    vi.useFakeTimers();

    const suspendSpy = vi.fn().mockResolvedValue(undefined);
    const resumeSpy = vi.fn().mockResolvedValue(undefined);
    const closeSpy = vi.fn().mockResolvedValue(undefined);

    const createGainNode = () => ({
      gain: {
        value: 1,
        cancelScheduledValues: vi.fn(),
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    });

    class FakeAudioContext {
      state: AudioContextState = 'running';
      currentTime = 0;
      sampleRate = 48000;
      destination = {};
      suspend = suspendSpy.mockImplementation(async () => {
        this.state = 'suspended';
      });
      resume = resumeSpy.mockImplementation(async () => {
        this.state = 'running';
      });
      close = closeSpy;
      createGain = vi.fn(createGainNode);
      createAnalyser = vi.fn(() => ({
        fftSize: 256,
        smoothingTimeConstant: 0.35,
        connect: vi.fn(),
        disconnect: vi.fn(),
        getByteTimeDomainData: vi.fn(),
      }));
      createBuffer = vi.fn((channels: number, length: number) => ({
        getChannelData: () => new Float32Array(length),
        numberOfChannels: channels,
      }));
      createBufferSource = vi.fn(() => ({
        buffer: null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
      createBiquadFilter = vi.fn(() => ({
        type: 'lowpass',
        frequency: { value: 1000 },
        Q: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
      }));
      createOscillator = vi.fn(() => ({
        type: 'sine',
        frequency: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }));
    }

    vi.stubGlobal('AudioContext', FakeAudioContext);

    const engine = new AudioEngine();
    engine.setPreset('rain');
    await engine.setAmbientPlaying(true);
    await engine.setAmbientPlaying(false);

    // Wait past fadeOut (730ms) + idle suspend grace (1200ms)
    await vi.advanceTimersByTimeAsync(2200);
    expect(suspendSpy).toHaveBeenCalledTimes(1);

    // Restarting playback resumes the suspended context cleanly
    await engine.setAmbientPlaying(true);
    expect(resumeSpy).toHaveBeenCalledTimes(1);

    engine.dispose();
  });

  it('keeps lightweight bondLevels unlock metadata strictly in sync with full STORY_CHAPTERS', () => {
    const derivedFromStory = STORY_CHAPTERS.filter((c) => c.unlockLevel !== undefined).map((c) => ({
      id: c.id,
      unlockLevel: c.unlockLevel!,
    }));
    expect(LEVEL_UNLOCKED_CHAPTERS).toEqual(derivedFromStory);
    expect(getUnlockedChaptersForLevel(3)).toEqual([
      'ch1-rain-window',
      'ch2-sakura-tea',
      'ch3-starlit-tape',
    ]);
  });

  it('coordinates auto/on/off low-power mode across battery, reduced-motion, and DOM data-power-save', () => {
    const events: Array<{ lowPower: boolean; reason: string }> = [];
    const unsub = subscribePowerState((s) =>
      events.push({ lowPower: s.lowPower, reason: s.reason }),
    );

    expect(getPowerState().lowPower).toBe(false);
    expect(document.documentElement.dataset.powerSave).toBe('false');

    // Auto mode: battery at 35% and unplugged activates battery low-power
    __setPowerSignalsForTests({ batterySupported: true, charging: false, batteryLevel: 0.35 });
    expect(getPowerState().lowPower).toBe(true);
    expect(getPowerState().reason).toBe('battery');
    expect(document.documentElement.dataset.powerSave).toBe('true');
    expect(formatPowerStatusLabel(getPowerState())).toContain('35%');

    // Plugging charger back in immediately restores full effects
    __setPowerSignalsForTests({ charging: true, batteryLevel: 0.35 });
    expect(getPowerState().lowPower).toBe(false);
    expect(document.documentElement.dataset.powerSave).toBe('false');

    // Manual 'on' forces low-power even while charging at 100%
    __setPowerSignalsForTests({ charging: true, batteryLevel: 1.0 });
    setPowerSavePreference('on');
    expect(getPowerState().lowPower).toBe(true);
    expect(getPowerState().reason).toBe('manual');
    expect(document.documentElement.dataset.powerSave).toBe('true');

    // Manual 'off' stays full-effects even on low battery + reduced-motion
    setPowerSavePreference('off');
    __setPowerSignalsForTests({ charging: false, batteryLevel: 0.15, reducedMotion: true });
    expect(getPowerState().lowPower).toBe(false);
    expect(document.documentElement.dataset.powerSave).toBe('false');

    // Switching back to 'auto' honors prefers-reduced-motion
    setPowerSavePreference('auto');
    expect(getPowerState().lowPower).toBe(true);
    expect(getPowerState().reason).toBe('reduced-motion');

    expect(events.length).toBeGreaterThanOrEqual(4);
    unsub();
  });

  it('estimates decoded RGBA VRAM accurately for trimmed ImageBitmaps and fallback HTMLImageElements without double-counting', () => {
    const fakeBitmap = { close: vi.fn() } as unknown as ImageBitmap;
    const assets: LoadedRigAssets = {
      images: new Map([
        ['shared-url', { naturalWidth: 1344, naturalHeight: 756 } as HTMLImageElement],
        ['fallback-only', { naturalWidth: 200, naturalHeight: 100 } as HTMLImageElement],
      ]),
      bitmaps: new Map([
        ['shared-url', { bitmap: fakeBitmap, x: 10, y: 20, w: 300, h: 400 }],
      ]),
      ready: true,
    };

    const mem = estimateRigAssetsMemory(assets, XIAOYU_RIG_MANIFEST);
    expect(mem.bitmapCount).toBe(1);
    expect(mem.fallbackImageCount).toBe(1);
    expect(mem.estimatedRgbaBytes).toBe((300 * 400 + 200 * 100) * 4);
  });
});
