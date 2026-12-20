import type { PowerSaveMode } from '../types';

export const BATTERY_LOW_POWER_THRESHOLD = 0.4;

export type PowerSaveReason = 'manual' | 'battery' | 'reduced-motion' | 'off';

export interface PowerRuntimeState {
  mode: PowerSaveMode;
  lowPower: boolean;
  reason: PowerSaveReason;
  batterySupported: boolean;
  charging: boolean | null;
  batteryLevel: number | null;
  reducedMotion: boolean;
}

type PowerStateListener = (state: PowerRuntimeState) => void;

interface BatteryManagerLike extends EventTarget {
  readonly charging: boolean;
  readonly level: number;
  addEventListener(type: 'chargingchange' | 'levelchange', listener: () => void): void;
  removeEventListener(type: 'chargingchange' | 'levelchange', listener: () => void): void;
}

type NavigatorWithBattery = Navigator & {
  getBattery?: () => Promise<BatteryManagerLike>;
};

let preference: PowerSaveMode = 'auto';
let batterySupported = false;
let batteryCharging: boolean | null = null;
let batteryLevel: number | null = null;
let reducedMotion = false;
let initialized = false;
const listeners = new Set<PowerStateListener>();

function readMediaReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

function computeSnapshot(): PowerRuntimeState {
  let lowPower = false;
  let reason: PowerSaveReason = 'off';

  if (preference === 'on') {
    lowPower = true;
    reason = 'manual';
  } else if (preference === 'auto') {
    if (reducedMotion) {
      lowPower = true;
      reason = 'reduced-motion';
    } else if (
      batterySupported &&
      batteryCharging === false &&
      batteryLevel !== null &&
      batteryLevel <= BATTERY_LOW_POWER_THRESHOLD
    ) {
      lowPower = true;
      reason = 'battery';
    }
  }

  return {
    mode: preference,
    lowPower,
    reason,
    batterySupported,
    charging: batteryCharging,
    batteryLevel,
    reducedMotion,
  };
}

let lastEmitted: PowerRuntimeState = computeSnapshot();

function syncDomPowerFlag(lowPower: boolean): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.powerSave = lowPower ? 'true' : 'false';
  }
}

function statesEqual(a: PowerRuntimeState, b: PowerRuntimeState): boolean {
  return (
    a.mode === b.mode &&
    a.lowPower === b.lowPower &&
    a.reason === b.reason &&
    a.batterySupported === b.batterySupported &&
    a.charging === b.charging &&
    a.batteryLevel === b.batteryLevel &&
    a.reducedMotion === b.reducedMotion
  );
}

function notifyIfChanged(): void {
  const next = computeSnapshot();
  syncDomPowerFlag(next.lowPower);
  if (statesEqual(next, lastEmitted)) {
    return;
  }
  lastEmitted = next;
  for (const listener of listeners) {
    listener(next);
  }
}

function ensureInitialized(): void {
  if (initialized || typeof window === 'undefined') {
    return;
  }
  initialized = true;
  reducedMotion = readMediaReducedMotion();
  lastEmitted = computeSnapshot();
  syncDomPowerFlag(lastEmitted.lowPower);

  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = Boolean(e.matches);
      notifyIfChanged();
    };
    mq.addEventListener?.('change', onMotionChange);
  }

  const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithBattery) : null;
  if (nav && typeof nav.getBattery === 'function') {
    void nav
      .getBattery()
      .then((battery) => {
        batterySupported = true;
        const syncBattery = () => {
          batteryCharging = Boolean(battery.charging);
          batteryLevel =
            typeof battery.level === 'number' && Number.isFinite(battery.level)
              ? Math.max(0, Math.min(1, battery.level))
              : null;
          notifyIfChanged();
        };
        syncBattery();
        battery.addEventListener('chargingchange', syncBattery);
        battery.addEventListener('levelchange', syncBattery);
      })
      .catch(() => {
        // Battery Status API unavailable or blocked by platform policy; stay gracefully on non-battery auto
      });
  }
}

export function isValidPowerSaveMode(value: unknown): value is PowerSaveMode {
  return value === 'auto' || value === 'on' || value === 'off';
}

export function setPowerSavePreference(mode: PowerSaveMode): void {
  ensureInitialized();
  const safeMode: PowerSaveMode = isValidPowerSaveMode(mode) ? mode : 'auto';
  if (preference === safeMode) {
    syncDomPowerFlag(computeSnapshot().lowPower);
    return;
  }
  preference = safeMode;
  notifyIfChanged();
}

export function getPowerState(): PowerRuntimeState {
  ensureInitialized();
  return computeSnapshot();
}

export function subscribePowerState(listener: PowerStateListener): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function formatPowerStatusLabel(state: PowerRuntimeState): string {
  const pct =
    state.batterySupported && state.batteryLevel !== null
      ? `${Math.round(state.batteryLevel * 100)}%`
      : null;

  if (state.lowPower) {
    if (state.reason === 'manual') {
      return pct ? `当前：省电降频中（${state.charging ? '充电 ' : '电池 '}${pct}）` : '当前：已开启省电降频（画布 ≤30fps / 粒子减半）';
    }
    if (state.reason === 'battery') {
      return pct
        ? `当前：低电量自动省电（电池 ${pct} ≤ 40%）`
        : '当前：电池自动省电中';
    }
    return '当前：随系统减少动态效果自动降频';
  }

  if (state.mode === 'off') {
    return pct
      ? `当前：始终全特效（${state.charging ? '充电 ' : '电池 '}${pct}）`
      : '当前：始终全特效渲染';
  }

  if (state.batterySupported && pct) {
    return state.charging
      ? `当前：全特效流畅 · 接通电源（${pct}）`
      : `当前：全特效流畅 · 电池 ${pct}（≤40% 自动省电）`;
  }
  return '当前：全特效流畅 · 后台与隐藏窗自动 0fps 停摆';
}

/** Test-only helper to deterministically inject battery & reduced-motion state. */
export function __setPowerSignalsForTests(signals: {
  batterySupported?: boolean;
  charging?: boolean | null;
  batteryLevel?: number | null;
  reducedMotion?: boolean;
}): void {
  initialized = true;
  if (signals.batterySupported !== undefined) batterySupported = signals.batterySupported;
  if (signals.charging !== undefined) batteryCharging = signals.charging;
  if (signals.batteryLevel !== undefined) batteryLevel = signals.batteryLevel;
  if (signals.reducedMotion !== undefined) reducedMotion = signals.reducedMotion;
  notifyIfChanged();
}

/** Test-only reset helper. */
export function __resetPowerStateForTests(): void {
  preference = 'auto';
  batterySupported = false;
  batteryCharging = null;
  batteryLevel = null;
  reducedMotion = false;
  initialized = true;
  lastEmitted = computeSnapshot();
  syncDomPowerFlag(lastEmitted.lowPower);
}
