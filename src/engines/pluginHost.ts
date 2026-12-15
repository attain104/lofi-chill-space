import type {
  ChillSpacePlugin,
  ChillSpacePluginEventMap,
  ChillSpacePluginEventName,
  PluginActionBridge,
  PluginContextSnapshot,
  PluginWidgetDescriptor,
  PluginWidgetSlotId,
} from '../types/plugin';

export interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  description?: string;
}

export interface GlobalChillSpacePluginBridge {
  readonly apiVersion: string;
  register: (plugin: ChillSpacePlugin) => () => void;
  unregister: (pluginId: string) => boolean;
  listPlugins: () => PluginMetadata[];
  listWidgets: (slot?: PluginWidgetSlotId) => PluginWidgetDescriptor[];
  emit: <K extends ChillSpacePluginEventName>(
    event: K,
    payload: ChillSpacePluginEventMap[K],
  ) => void;
}

declare global {
  interface Window {
    __CHILLSPACE_PLUGINS__?: GlobalChillSpacePluginBridge;
  }
}

interface EventListenerEntry {
  pluginId: string;
  handler: (payload: unknown) => void;
}

interface RegisteredPluginRecord {
  instanceToken: symbol;
  meta: PluginMetadata;
  teardown?: () => void;
  unsubscribers: Array<() => void>;
}

const DEFAULT_CONTEXT_SNAPSHOT: PluginContextSnapshot = {
  companionPack: 'xiaoyu',
  sceneId: 'window-rain',
  timerMode: 'pomodoro',
  timerStatus: 'idle',
  timerPhase: 'focus',
  remainingSec: 0,
  elapsedSec: 0,
  activeTodoTitle: null,
  todayFocusSec: 0,
  bondLevel: 1,
};

function createFallbackActionBridge(): Omit<PluginActionBridge, 'registerWidget'> {
  return {
    getContext: () => ({ ...DEFAULT_CONTEXT_SNAPSHOT }),
    pushBubble: () => {},
    speak: async () => {},
    addTodo: async () => {},
    addSchedule: async () => {},
  };
}

export class ChillSpacePluginHost {
  private plugins = new Map<string, RegisteredPluginRecord>();
  private eventListeners = new Map<ChillSpacePluginEventName, Set<EventListenerEntry>>();
  private widgets = new Map<string, PluginWidgetDescriptor>();
  private widgetSubscribers = new Set<(widgets: PluginWidgetDescriptor[]) => void>();
  private actionBridge: Partial<PluginActionBridge> | null = null;

  setActionBridge(bridge: Partial<PluginActionBridge> | null): void {
    this.actionBridge = bridge ? { ...bridge } : null;
  }

  private getEffectiveBridge(): Omit<PluginActionBridge, 'registerWidget'> {
    const fallback = createFallbackActionBridge();
    const bridge = this.actionBridge;
    if (!bridge) return fallback;
    return {
      getContext: () => {
        try {
          return bridge.getContext ? bridge.getContext() : fallback.getContext();
        } catch {
          return fallback.getContext();
        }
      },
      pushBubble: (payload) => {
        try {
          bridge.pushBubble?.(payload);
        } catch {
          // isolate bridge failure from plugins
        }
      },
      speak: async (text, emotion) => {
        try {
          if (bridge.speak) {
            await bridge.speak(text, emotion);
          }
        } catch {
          // isolate bridge failure from plugins
        }
      },
      addTodo: async (title) => {
        try {
          if (bridge.addTodo) {
            await bridge.addTodo(title);
          }
        } catch {
          // isolate bridge failure from plugins
        }
      },
      addSchedule: async (item) => {
        try {
          if (bridge.addSchedule) {
            await bridge.addSchedule(item);
          }
        } catch {
          // isolate bridge failure from plugins
        }
      },
    };
  }

  private notifyWidgets(): void {
    const snapshot = this.listWidgets();
    for (const listener of Array.from(this.widgetSubscribers)) {
      try {
        listener(snapshot);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  private registerScopedWidget(
    pluginId: string,
    widget: Omit<PluginWidgetDescriptor, 'pluginId'>,
  ): () => void {
    const widgetKey = `${pluginId}:${widget.id}`;
    const descriptor: PluginWidgetDescriptor = {
      ...widget,
      pluginId,
      onActivate: async () => {
        try {
          await widget.onActivate();
        } catch (err) {
          console.warn(`[pluginHost] widget "${widgetKey}" activation failed:`, err);
        }
      },
    };
    this.widgets.set(widgetKey, descriptor);
    this.notifyWidgets();

    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      if (this.widgets.delete(widgetKey)) {
        this.notifyWidgets();
      }
    };
  }

  register(plugin: ChillSpacePlugin): () => void {
    const pluginId = plugin?.id?.trim();
    if (!pluginId) {
      throw new Error('Plugin must provide a non-empty id');
    }

    // Re-registering an existing plugin ID cleanly tears down the previous instance first
    if (this.plugins.has(pluginId)) {
      this.unregister(pluginId);
    }

    const instanceToken = Symbol(pluginId);
    const record: RegisteredPluginRecord = {
      instanceToken,
      meta: {
        id: pluginId,
        name: plugin.name?.trim() || pluginId,
        version: plugin.version?.trim() || '0.0.0',
        description: plugin.description?.trim() || undefined,
      },
      unsubscribers: [],
    };
    this.plugins.set(pluginId, record);

    const isCurrentInstance = (): boolean =>
      this.plugins.get(pluginId)?.instanceToken === instanceToken;

    const scopedOn = <K extends ChillSpacePluginEventName>(
      event: K,
      handler: (payload: ChillSpacePluginEventMap[K]) => void,
    ): (() => void) => {
      // Ignore delayed subscriptions invoked after this plugin instance was unregistered
      if (!isCurrentInstance()) {
        return () => {};
      }
      let bucket = this.eventListeners.get(event);
      if (!bucket) {
        bucket = new Set();
        this.eventListeners.set(event, bucket);
      }
      const entry: EventListenerEntry = {
        pluginId,
        handler: handler as (payload: unknown) => void,
      };
      bucket.add(entry);

      let removed = false;
      const off = () => {
        if (removed) return;
        removed = true;
        bucket?.delete(entry);
      };
      record.unsubscribers.push(off);
      return off;
    };

    const scopedActions: PluginActionBridge = {
      getContext: () => this.getEffectiveBridge().getContext(),
      pushBubble: (payload) => this.getEffectiveBridge().pushBubble(payload),
      speak: (text, emotion) => this.getEffectiveBridge().speak(text, emotion),
      addTodo: (title) => this.getEffectiveBridge().addTodo(title),
      addSchedule: (item) => this.getEffectiveBridge().addSchedule(item),
      registerWidget: (widget) => {
        if (!isCurrentInstance()) {
          return () => {};
        }
        const unregisterWidget = this.registerScopedWidget(pluginId, widget);
        record.unsubscribers.push(unregisterWidget);
        return unregisterWidget;
      },
    };

    try {
      const maybeTeardown = plugin.setup({
        on: scopedOn,
        actions: scopedActions,
      });
      if (typeof maybeTeardown === 'function') {
        record.teardown = maybeTeardown;
      }
    } catch (err) {
      console.warn(`[pluginHost] plugin "${pluginId}" setup failed:`, err);
      if (isCurrentInstance()) {
        this.unregister(pluginId);
      }
    }

    return () => {
      if (isCurrentInstance()) {
        this.unregister(pluginId);
      }
    };
  }

  unregister(pluginId: string): boolean {
    const record = this.plugins.get(pluginId);
    if (!record) return false;
    this.plugins.delete(pluginId);

    if (record.teardown) {
      try {
        record.teardown();
      } catch (err) {
        console.warn(`[pluginHost] plugin "${pluginId}" teardown failed:`, err);
      }
    }

    for (const unsub of record.unsubscribers) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
    record.unsubscribers.length = 0;

    // Defensive sweep for any remaining listeners or widgets owned by pluginId
    for (const bucket of this.eventListeners.values()) {
      for (const entry of Array.from(bucket)) {
        if (entry.pluginId === pluginId) {
          bucket.delete(entry);
        }
      }
    }

    let widgetsRemoved = false;
    for (const [key, widget] of Array.from(this.widgets.entries())) {
      if (widget.pluginId === pluginId) {
        this.widgets.delete(key);
        widgetsRemoved = true;
      }
    }
    if (widgetsRemoved) {
      this.notifyWidgets();
    }

    return true;
  }

  listPlugins(): PluginMetadata[] {
    return Array.from(this.plugins.values()).map((r) => ({ ...r.meta }));
  }

  emit<K extends ChillSpacePluginEventName>(
    event: K,
    payload: ChillSpacePluginEventMap[K],
  ): void {
    const bucket = this.eventListeners.get(event);
    if (!bucket || bucket.size === 0) return;

    for (const entry of Array.from(bucket)) {
      try {
        entry.handler(payload);
      } catch (err) {
        console.warn(
          `[pluginHost] plugin "${entry.pluginId}" listener for "${event}" threw:`,
          err,
        );
      }
    }
  }

  listWidgets(slot?: PluginWidgetSlotId): PluginWidgetDescriptor[] {
    const all = Array.from(this.widgets.values());
    return slot ? all.filter((w) => w.slot === slot) : all;
  }

  subscribeWidgets(listener: (widgets: PluginWidgetDescriptor[]) => void): () => void {
    this.widgetSubscribers.add(listener);
    try {
      listener(this.listWidgets());
    } catch {
      // ignore initial listener failure
    }
    return () => {
      this.widgetSubscribers.delete(listener);
    };
  }

  reset(): void {
    for (const id of Array.from(this.plugins.keys())) {
      this.unregister(id);
    }
    this.eventListeners.clear();
    this.widgets.clear();
    this.widgetSubscribers.clear();
    this.actionBridge = null;
  }
}

export const pluginHost = new ChillSpacePluginHost();

export function attachGlobalPluginBridge(
  host: ChillSpacePluginHost = pluginHost,
): GlobalChillSpacePluginBridge | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const bridge: GlobalChillSpacePluginBridge = {
    apiVersion: '1.0',
    register: (plugin) => host.register(plugin),
    unregister: (pluginId) => host.unregister(pluginId),
    listPlugins: () => host.listPlugins(),
    listWidgets: (slot) => host.listWidgets(slot),
    emit: (event, payload) => host.emit(event, payload),
  };

  window.__CHILLSPACE_PLUGINS__ = bridge;
  return bridge;
}
