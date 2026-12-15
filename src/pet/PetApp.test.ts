import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PetStateSnapshot, SchedulerAlarmPayload } from '../types/ui';

const bridgeMocks = vi.hoisted(() => ({
  isDesktopRuntime: vi.fn(() => false),
  emitPetCommand: vi.fn(async () => true),
  notifyPetWindowReady: vi.fn(async () => true),
  showDesktopPetContextMenu: vi.fn(async () => true),
  startCurrentWindowDragging: vi.fn(async () => true),
  subscribePetStateSync: vi.fn((_cb: (snapshot: PetStateSnapshot) => void) => () => {}),
  subscribePetWindowVisibility: vi.fn((_cb: (visible: boolean) => void) => () => {}),
  subscribeSchedulerAlarms: vi.fn((_cb: (alarm: SchedulerAlarmPayload) => void) => () => {}),
}));

const chimeMocks = vi.hoisted(() => ({
  playGentleChime: vi.fn(),
}));

vi.mock('../utils/desktopWindow', () => bridgeMocks);
vi.mock('../engines/chime', () => chimeMocks);

import {
  clampPetMenuPosition,
  formatPetDuration,
  PetApp,
  resolveLivePetTiming,
} from './PetApp';

describe('PetApp', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    bridgeMocks.isDesktopRuntime.mockReturnValue(false);
    bridgeMocks.emitPetCommand.mockResolvedValue(true);
    bridgeMocks.showDesktopPetContextMenu.mockResolvedValue(true);
    bridgeMocks.subscribePetStateSync.mockReturnValue(() => {});
    bridgeMocks.subscribePetWindowVisibility.mockReturnValue(() => {});
    bridgeMocks.subscribeSchedulerAlarms.mockReturnValue(() => {});
    window.history.replaceState({}, '', '/pet.html?demo=1');
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('formats short and long durations cleanly without overflow', () => {
    expect(formatPetDuration(0)).toBe('00:00');
    expect(formatPetDuration(65)).toBe('01:05');
    expect(formatPetDuration(25 * 60)).toBe('25:00');
    expect(formatPetDuration(3661)).toBe('1:01:01');
  });

  it('supports interactive ?demo=1 preview and hover dock actions in browser', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(createElement(PetApp));
    });

    expect(container.textContent).toContain('18:42');
    expect(container.textContent).toContain('专注');

    const switchBtn = container.querySelector('button[aria-label="切换陪伴角色"]');
    expect(switchBtn).not.toBeNull();
    act(() => {
      switchBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/art/pet/eri/focus.webp');

    const toggleBtn = container.querySelector('button[aria-label="暂停计时"]');
    expect(toggleBtn).not.toBeNull();
    act(() => {
      toggleBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain('暂停');

    act(() => {
      root.unmount();
    });
  });

  it('receives desktop snapshots & scheduler alarms, plays chime, and emits commands', () => {
    bridgeMocks.isDesktopRuntime.mockReturnValue(true);
    window.history.replaceState({}, '', '/pet.html');

    let onSnapshot: ((snapshot: PetStateSnapshot) => void) | undefined;
    let onAlarm: ((alarm: SchedulerAlarmPayload) => void) | undefined;

    bridgeMocks.subscribePetStateSync.mockImplementation((cb: (s: PetStateSnapshot) => void) => {
      onSnapshot = cb;
      return () => {};
    });
    bridgeMocks.subscribeSchedulerAlarms.mockImplementation(
      (cb: (a: SchedulerAlarmPayload) => void) => {
        onAlarm = cb;
        return () => {};
      },
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(createElement(PetApp));
    });

    expect(bridgeMocks.notifyPetWindowReady).toHaveBeenCalledTimes(1);

    act(() => {
      onSnapshot?.({
        packId: 'xiaoyu',
        characterName: '小屿',
        timerMode: 'pomodoro',
        timerStatus: 'running',
        timerPhase: 'focus',
        remainingSec: 12 * 60 + 5,
        elapsedSec: 12 * 60 + 55,
        pomodoroTotalSec: 25 * 60,
        activeTodoTitle: '写文档',
        bubbleText: null,
        alertTitle: null,
        nextMilestoneLabel: null,
        todayPomodoros: 1,
      });
    });
    expect(container.textContent).toContain('12:05');

    act(() => {
      onAlarm?.({
        kind: 'schedule',
        scheduleId: 's-1',
        title: '喝水休息一下',
        timeOfDay: '15:00',
        remindWithVoice: true,
        firedAt: 1765770000000,
      });
    });

    expect(container.textContent).toContain('喝水休息一下');
    expect(container.textContent).toContain('15:00');
    expect(chimeMocks.playGentleChime).toHaveBeenCalledTimes(1);

    const dismissBtn = container.querySelector('button[aria-label="关闭提醒"]');
    expect(dismissBtn).not.toBeNull();
    act(() => {
      dismissBtn?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(bridgeMocks.emitPetCommand).toHaveBeenCalledWith({ action: 'dismiss-alert' });

    const spriteButton = container.querySelector('[role="button"]');
    expect(spriteButton).not.toBeNull();
    act(() => {
      spriteButton?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    expect(bridgeMocks.emitPetCommand).toHaveBeenCalledWith({ action: 'open-main' });

    act(() => {
      root.unmount();
    });
  });

  it('clamps fallback menu inside sm pet stage and opens native OS menu on desktop', async () => {
    // Pure clamping check for sm (184x212) bottom-right right-click
    const pos = clampPetMenuPosition(170, 200, 148, 124, 184, 212);
    expect(pos.x).toBe(32);
    expect(pos.y).toBe(84);
    expect(pos.y + 124).toBeLessThanOrEqual(208);

    // Live desktop timing continues counting down even if main WebView2 is throttled
    const live = resolveLivePetTiming(
      {
        packId: 'xiaoyu',
        characterName: '小屿',
        timerMode: 'pomodoro',
        timerStatus: 'running',
        timerPhase: 'focus',
        remainingSec: 600,
        elapsedSec: 900,
        pomodoroTotalSec: 1500,
        timerDeadlineEpochMs: 1_000_000 + 600_000,
        syncedAtEpochMs: 1_000_000,
        activeTodoTitle: null,
        bubbleText: null,
        alertTitle: null,
        nextMilestoneLabel: null,
        todayPomodoros: 0,
      },
      1_000_000 + 12_000,
      1_000_000,
    );
    expect(live.remainingSec).toBe(588);
    expect(live.elapsedSec).toBe(912);

    // Desktop right-click delegates to native OS popup menu
    bridgeMocks.isDesktopRuntime.mockReturnValue(true);
    window.history.replaceState({}, '', '/pet.html');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(createElement(PetApp));
    });

    const stage = container.querySelector('.cs-pet-stage');
    expect(stage).not.toBeNull();
    act(() => {
      stage?.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 160, clientY: 190 }),
      );
    });
    expect(bridgeMocks.showDesktopPetContextMenu).toHaveBeenCalledWith({
      timerRunning: false,
      packId: 'xiaoyu',
    });
    expect(container.querySelector('[role="menu"]')).toBeNull();

    act(() => {
      root.unmount();
    });
  });
});
