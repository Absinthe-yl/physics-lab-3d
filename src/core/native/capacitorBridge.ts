import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

const DEFAULT_OTA_MANIFEST_URL = 'https://physics.sinthmux.cn/ota/version.json';
const CHECK_COOLDOWN_MS = 5 * 60 * 1000;

export interface OtaManifest {
  version: string;
  url: string;
  sha256?: string;
  minNativeVersion?: string;
}

export interface ReadyOtaBundle {
  id: string;
  version: string;
}

let shellInitialized = false;
let lastCheckAt = 0;
let checkInFlight = false;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .split(/[+-]/)[0]
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function getManifestUrl(): string {
  const configured = import.meta.env.VITE_OTA_MANIFEST_URL?.trim();
  return configured || DEFAULT_OTA_MANIFEST_URL;
}

/**
 * Must be called once as soon as the app boots so CapacitorUpdater knows the
 * current bundle rendered cleanly and will not roll it back.
 */
export function initializeNativeShell(): void {
  if (!isNativeApp() || shellInitialized) return;
  shellInitialized = true;

  void CapacitorUpdater.notifyAppReady().catch(() => {
    // Ignore errors on non-native environments
  });

  if (Capacitor.getPlatform() === 'android') {
    void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: '#f3f4f6' }).catch(() => {});
  }
}

export async function checkForOtaUpdate(
  onUpdateReady: (bundle: ReadyOtaBundle) => void,
  force = false
): Promise<void> {
  if (!isNativeApp() || checkInFlight) return;
  const now = Date.now();
  if (!force && now - lastCheckAt < CHECK_COOLDOWN_MS) return;

  checkInFlight = true;
  lastCheckAt = now;

  try {
    const response = await fetch(getManifestUrl(), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return;

    const manifest = (await response.json()) as Partial<OtaManifest>;
    if (!manifest.version || !manifest.url) return;

    const current = await CapacitorUpdater.current();
    if (
      manifest.minNativeVersion &&
      current.native &&
      compareSemver(current.native, manifest.minNativeVersion) < 0
    ) {
      return;
    }

    if (current.bundle.version === manifest.version) {
      return;
    }

    const { bundles } = await CapacitorUpdater.list();
    let target = bundles.find(
      (item) => item.version === manifest.version && item.status === 'success'
    );

    if (!target) {
      target = await CapacitorUpdater.download({
        url: manifest.url,
        version: manifest.version,
        checksum: manifest.sha256,
      });
    }

    if (!target?.id) return;

    // Queue for next background/restart automatically, and notify UI for optional instant reload
    await CapacitorUpdater.next({ id: target.id });
    onUpdateReady({ id: target.id, version: manifest.version });
  } catch {
    // Offline or transient network failure; keep running the local cached bundle silently
  } finally {
    checkInFlight = false;
  }
}

export async function applyOtaBundleNow(bundleId: string): Promise<void> {
  if (!isNativeApp()) return;
  await CapacitorUpdater.set({ id: bundleId });
}

export function subscribeNativeLifecycle(options: {
  isInModule: () => boolean;
  onGoHome: () => void;
  onExitHint: () => void;
  onUpdateReady: (bundle: ReadyOtaBundle) => void;
}): () => void {
  if (!isNativeApp()) return () => {};

  initializeNativeShell();
  void checkForOtaUpdate(options.onUpdateReady, true);

  let lastBackPressAt = 0;
  let disposed = false;
  const handles: Array<{ remove: () => Promise<void> }> = [];

  void CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive && !disposed) {
      void checkForOtaUpdate(options.onUpdateReady);
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      handles.push(handle);
    }
  });

  void CapApp.addListener('backButton', () => {
    if (options.isInModule()) {
      options.onGoHome();
      return;
    }

    const now = Date.now();
    if (now - lastBackPressAt < 2000) {
      void CapApp.exitApp();
    } else {
      lastBackPressAt = now;
      options.onExitHint();
    }
  }).then((handle) => {
    if (disposed) {
      void handle.remove();
    } else {
      handles.push(handle);
    }
  });

  return () => {
    disposed = true;
    for (const handle of handles) {
      void handle.remove();
    }
  };
}
