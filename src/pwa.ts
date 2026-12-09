// "Install app" support: registers the service worker (offline play) and keeps
// the browser's install prompt so the title screen can offer it on a button.

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPrompt | null = null;
let newVersion = false;

/** True once a newer build's service worker has taken over this page. */
export function updateReady(): boolean {
  return newVersion;
}
const listeners: (() => void)[] = [];

/** Public download link for the Android test build (made by GitHub Actions). */
export const APK_URL = 'https://github.com/peakbali/Peak-Magic/releases/download/android-latest/peak-magic.apk';

/** The privacy policy page (GitHub Pages), linked from Settings and the Play listing. */
export const PRIVACY_URL = 'https://peakbali.github.io/Peak-Magic/privacy.html';

/** Opens a web page outside the game: the in-app browser in the Android app, a new tab on the web. */
export async function openExternal(url: string): Promise<void> {
  if (isNativeApp()) {
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url });
      return;
    } catch {
      /* plugin missing: fall back to the web view below */
    }
  }
  // ('noopener' would make window.open return null even when the tab opened)
  const tab = window.open(url, '_blank');
  if (tab) tab.opener = null;
  else window.location.href = url;
}

/** True inside the Capacitor Android app. */
export function isNativeApp(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

/** Already running from the home screen (installed PWA or the app). */
export function isInstalled(): boolean {
  return (
    isNativeApp() ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isAndroid(): boolean {
  return /android/i.test(navigator.userAgent);
}

export function canPromptInstall(): boolean {
  return !!deferred;
}

export function onInstallChange(fn: () => void): void {
  listeners.push(fn);
}

/** Shows the browser's own install dialog. Resolves true if the player accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const d = deferred;
  deferred = null;
  await d.prompt();
  const choice = await d.userChoice;
  listeners.forEach((f) => f());
  return choice.outcome === 'accepted';
}

export function setupPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    listeners.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((f) => f());
  });
  if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeApp()) {
    // A new version took over this page (each build ships a new sw.js, which
    // clears the old build's files). The old page could then no longer fetch
    // its own art, so main.ts reloads at the next safe moment.
    const hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadWorker) newVersion = true;
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* offline play just won't be available */
      });
    });
  }
}
