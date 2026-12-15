export interface VisibilityState {
  hidden: boolean;
  focused: boolean;
}

type VisibilityListener = (state: VisibilityState) => void;

let desktopWindowHidden = false;
let windowFocused =
  typeof document !== 'undefined' && typeof document.hasFocus === 'function'
    ? document.hasFocus()
    : true;
let initialized = false;
const listeners = new Set<VisibilityListener>();

function readDocumentHidden(): boolean {
  return typeof document !== 'undefined' ? Boolean(document.hidden) : false;
}

function syncDomHiddenFlag(hidden: boolean): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.pageHidden = hidden ? 'true' : 'false';
  }
}

function getSnapshot(): VisibilityState {
  const hidden = readDocumentHidden() || desktopWindowHidden;
  return {
    hidden,
    focused: !hidden && windowFocused,
  };
}

let lastEmitted: VisibilityState = getSnapshot();

function notifyIfChanged(): void {
  const next = getSnapshot();
  syncDomHiddenFlag(next.hidden);
  if (next.hidden === lastEmitted.hidden && next.focused === lastEmitted.focused) {
    return;
  }
  lastEmitted = next;
  for (const listener of listeners) {
    listener(next);
  }
}

function ensureInitialized(): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }
  initialized = true;
  syncDomHiddenFlag(getSnapshot().hidden);

  document.addEventListener('visibilitychange', () => {
    if (!readDocumentHidden() && document.hasFocus?.()) {
      desktopWindowHidden = false;
    }
    notifyIfChanged();
  });
  window.addEventListener('focus', () => {
    // A hidden OS window cannot receive focus; self-heal any missed native visibility event
    desktopWindowHidden = false;
    windowFocused = true;
    notifyIfChanged();
  });
  window.addEventListener('blur', () => {
    windowFocused = false;
    notifyIfChanged();
  });
}

/**
 * Returns true when the page is hidden by the browser tab/minimized state OR
 * hidden by the Tauri desktop host (e.g. shrunk to Q-Pet or Tray mode).
 */
export function isAppHidden(): boolean {
  ensureInitialized();
  return getSnapshot().hidden;
}

/**
 * Returns current combined visibility & focus state for adaptive animation throttling.
 */
export function getVisibilityState(): VisibilityState {
  ensureInitialized();
  return getSnapshot();
}

/**
 * Called by Tauri desktop bridge when the native main window hides (Pet/Tray mode)
 * or re-appears, ensuring WebView2 pauses all canvases/CSS animations reliably even
 * if Win32 ShowWindow(SW_HIDE) does not immediately flip document.hidden.
 */
export function setDesktopWindowHidden(hidden: boolean): void {
  ensureInitialized();
  if (desktopWindowHidden === hidden) return;
  desktopWindowHidden = hidden;
  if (!hidden) {
    windowFocused = true;
  }
  notifyIfChanged();
}

export function subscribeVisibility(listener: VisibilityListener): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test-only reset helper. */
export function __resetVisibilityForTests(): void {
  desktopWindowHidden = false;
  windowFocused = true;
  lastEmitted = getSnapshot();
  syncDomHiddenFlag(lastEmitted.hidden);
}
