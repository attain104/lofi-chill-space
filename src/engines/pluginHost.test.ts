import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChillSpacePlugin, PluginWidgetDescriptor } from '../types/plugin';
import { attachGlobalPluginBridge, ChillSpacePluginHost, pluginHost } from './pluginHost';

describe('ChillSpacePluginHost', () => {
  let host: ChillSpacePluginHost;

  beforeEach(() => {
    host = new ChillSpacePluginHost();
    pluginHost.reset();
    vi.restoreAllMocks();
  });

  it('registers plugins, delivers typed events, and cleans up listeners on unregister', () => {
    const teardownSpy = vi.fn();
    const timerStartSpy = vi.fn();

    const plugin: ChillSpacePlugin = {
      id: 'sample-observer',
      name: 'Sample Focus Observer',
      version: '1.0.0',
      description: 'Observes timer starts',
      setup({ on }) {
        on('timer:start', timerStartSpy);
        return teardownSpy;
      },
    };

    host.register(plugin);
    expect(host.listPlugins()).toEqual([
      {
        id: 'sample-observer',
        name: 'Sample Focus Observer',
        version: '1.0.0',
        description: 'Observes timer starts',
      },
    ]);

    host.emit('timer:start', {
      mode: 'pomodoro',
      phase: 'focus',
      targetSec: 1500,
      todoTitle: '写周报',
    });
    expect(timerStartSpy).toHaveBeenCalledTimes(1);
    expect(timerStartSpy).toHaveBeenCalledWith({
      mode: 'pomodoro',
      phase: 'focus',
      targetSec: 1500,
      todoTitle: '写周报',
    });

    expect(host.unregister('sample-observer')).toBe(true);
    expect(host.unregister('sample-observer')).toBe(false);
    expect(teardownSpy).toHaveBeenCalledTimes(1);
    expect(host.listPlugins()).toHaveLength(0);

    // After unregister, events must no longer reach the plugin
    host.emit('timer:start', {
      mode: 'pomodoro',
      phase: 'focus',
      targetSec: 1500,
      todoTitle: null,
    });
    expect(timerStartSpy).toHaveBeenCalledTimes(1);
  });

  it('isolates misbehaving plugins so throwing listeners, setups, or teardowns never crash the host', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const healthyHandler = vi.fn();

    // Plugin whose setup throws after registering partial listener & widget
    host.register({
      id: 'broken-setup',
      name: 'Broken Setup',
      version: '0.1.0',
      setup({ on, actions }) {
        on('todo:done', () => {
          throw new Error('should have been cleaned up');
        });
        actions.registerWidget({
          id: 'ghost-widget',
          slot: 'hud-extra',
          label: 'Ghost',
          onActivate: () => {},
        });
        throw new Error('setup boom');
      },
    });
    expect(host.listPlugins()).toHaveLength(0);
    expect(host.listWidgets()).toHaveLength(0);

    // Plugin whose listener throws + teardown throws
    host.register({
      id: 'noisy-plugin',
      name: 'Noisy Plugin',
      version: '0.1.0',
      setup({ on }) {
        on('todo:done', () => {
          throw new Error('listener exploded');
        });
        return () => {
          throw new Error('teardown exploded');
        };
      },
    });

    // Healthy sibling plugin must still receive events cleanly
    host.register({
      id: 'healthy-plugin',
      name: 'Healthy Plugin',
      version: '1.0.0',
      setup({ on }) {
        on('todo:done', healthyHandler);
      },
    });

    expect(() =>
      host.emit('todo:done', { todoId: 't1', title: '完成单元测试' }),
    ).not.toThrow();
    expect(healthyHandler).toHaveBeenCalledTimes(1);

    expect(() => host.unregister('noisy-plugin')).not.toThrow();
    expect(warnSpy).toHaveBeenCalled();
  });

  it('manages widget slots, widget subscriptions, and unsubscription cleanup', async () => {
    const snapshots: PluginWidgetDescriptor[][] = [];
    const unsubWidgets = host.subscribeWidgets((widgets) => {
      snapshots.push(widgets);
    });
    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]).toEqual([]);

    const activateSpy = vi.fn();
    let removeSecondWidget!: () => void;

    host.register({
      id: 'translator-widget',
      name: 'Inline Translator',
      version: '1.2.0',
      setup({ actions }) {
        actions.registerWidget({
          id: 'drawer-btn',
          slot: 'drawer-footer',
          label: '划词翻译',
          description: '快捷中英查词',
          onActivate: activateSpy,
        });
        removeSecondWidget = actions.registerWidget({
          id: 'pet-btn',
          slot: 'pet-menu',
          label: '翻译窗口',
          onActivate: () => {
            throw new Error('widget error isolated');
          },
        });
      },
    });

    expect(host.listWidgets()).toHaveLength(2);
    expect(host.listWidgets('drawer-footer')).toHaveLength(1);
    expect(host.listWidgets('pet-menu')).toHaveLength(1);
    expect(host.listWidgets('hud-extra')).toHaveLength(0);

    const drawerWidget = host.listWidgets('drawer-footer')[0]!;
    expect(drawerWidget.pluginId).toBe('translator-widget');
    await drawerWidget.onActivate();
    expect(activateSpy).toHaveBeenCalledTimes(1);

    // Widget activation errors are isolated safely
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const petWidget = host.listWidgets('pet-menu')[0]!;
    await expect(petWidget.onActivate()).resolves.toBeUndefined();
    expect(warnSpy).toHaveBeenCalled();

    // Removing a single widget notifies subscribers
    removeSecondWidget();
    expect(host.listWidgets()).toHaveLength(1);

    // Unregistering plugin removes all remaining widgets owned by it
    host.unregister('translator-widget');
    expect(host.listWidgets()).toHaveLength(0);

    const countBeforeUnsub = snapshots.length;
    unsubWidgets();
    host.register({
      id: 'after-unsub',
      name: 'After Unsub',
      version: '1.0.0',
      setup({ actions }) {
        actions.registerWidget({
          id: 'x',
          slot: 'hud-extra',
          label: 'X',
          onActivate: () => {},
        });
      },
    });
    expect(snapshots).toHaveLength(countBeforeUnsub);
  });

  it('delegates action bridge calls and supports attaching global window bridge', async () => {
    const pushBubble = vi.fn();
    const speak = vi.fn(async () => {});
    const addTodo = vi.fn(async () => {});
    const addSchedule = vi.fn(async () => {});

    host.setActionBridge({
      getContext: () => ({
        companionPack: 'eri',
        sceneId: 'urban-neon-rain',
        timerMode: 'pomodoro',
        timerStatus: 'running',
        timerPhase: 'focus',
        remainingSec: 1200,
        elapsedSec: 300,
        activeTodoTitle: '实现插件宿主',
        todayFocusSec: 3600,
        bondLevel: 5,
      }),
      pushBubble,
      speak,
      addTodo,
      addSchedule,
    });

    let capturedPack = '';
    host.register({
      id: 'agent-bridge',
      name: 'Agent Bridge',
      version: '1.0.0',
      setup({ actions }) {
        capturedPack = actions.getContext().companionPack;
        actions.pushBubble({ tag: '插件', text: '同步完成', emotion: 'cool' });
        void actions.speak('同步完成', 'cool');
        void actions.addTodo('整理会议纪要');
        void actions.addSchedule({ title: '站会', timeOfDay: '10:00', repeat: 'weekdays' });
      },
    });

    expect(capturedPack).toBe('eri');
    expect(pushBubble).toHaveBeenCalledWith({ tag: '插件', text: '同步完成', emotion: 'cool' });
    expect(speak).toHaveBeenCalledWith('同步完成', 'cool');
    expect(addTodo).toHaveBeenCalledWith('整理会议纪要');
    expect(addSchedule).toHaveBeenCalledWith({ title: '站会', timeOfDay: '10:00', repeat: 'weekdays' });

    const globalRef = attachGlobalPluginBridge(host);
    if (typeof window !== 'undefined') {
      expect(globalRef).not.toBeNull();
      expect(window.__CHILLSPACE_PLUGINS__?.listPlugins()).toHaveLength(1);
    }
  });
});
