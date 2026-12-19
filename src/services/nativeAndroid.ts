export type PermissionState = 'unknown' | 'granted' | 'prompt' | 'denied';

export interface NativeYoutubeResolution {
  directYoutube: boolean;
  audioUrl?: string | null;
  videoUrl?: string | null;
  title?: string;
  duration?: number;
  error?: string;
}

export interface NativeMediaNotificationState {
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  isPlaying: boolean;
  isFavorite?: boolean;
  positionMs: number;
  durationMs: number;
}

export type NativeMediaActionType = 'play' | 'pause' | 'next' | 'prev' | 'seek' | 'favorite' | 'close';

export interface NativeMediaActionEvent {
  action: NativeMediaActionType;
  positionMs?: number;
}

interface CapacitorPluginHandle {
  remove?: () => Promise<void> | void;
}

interface SonoraNativePlugin {
  resolveYoutube?: (opts: { videoId: string }) => Promise<NativeYoutubeResolution>;
  downloadFile?: (opts: {
    url: string;
    filename: string;
    title: string;
    artist?: string;
    mode: 'audio' | 'video';
    mimeType?: string;
  }) => Promise<{ started?: boolean; downloadId?: number; path?: string; error?: string }>;
  updateMediaNotification?: (opts: NativeMediaNotificationState) => Promise<void>;
  hideMediaNotification?: () => Promise<void>;
  requestBatteryExemption?: () => Promise<void>;
  addListener?: (
    eventName: 'mediaAction',
    callback: (event: NativeMediaActionEvent) => void
  ) => Promise<CapacitorPluginHandle> | CapacitorPluginHandle;
}

interface CapacitorFilesystemPlugin {
  requestPermissions?: () => Promise<{ publicStorage?: string }>;
  checkPermissions?: () => Promise<{ publicStorage?: string }>;
  writeFile?: (opts: {
    path: string;
    data: string;
    directory?: string;
    recursive?: boolean;
  }) => Promise<{ uri?: string }>;
}

interface SonoraCapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    Filesystem?: CapacitorFilesystemPlugin;
    SonoraNative?: SonoraNativePlugin;
  };
}

function getCapacitor(): SonoraCapacitorGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: SonoraCapacitorGlobal }).Capacitor;
}

function getSonoraNative(): SonoraNativePlugin | undefined {
  return getCapacitor()?.Plugins?.SonoraNative;
}

export function isNativeAndroid(): boolean {
  const cap = getCapacitor();
  if (cap?.isNativePlatform?.()) return true;
  if (cap?.getPlatform?.() === 'android') return true;
  return false;
}

export function isLocalWebviewWithoutBackend(): boolean {
  if (isNativeAndroid()) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return (
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:' ||
    (host === 'localhost' && window.location.port === '')
  );
}

/**
 * Safe timeout wrapper compatible with older Android System WebView (Android 6–11 / Chrome < 103)
 * where AbortSignal.timeout() does not exist.
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 8000
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, options);
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => {
    try {
      controller.abort();
    } catch {
      // ignore
    }
  }, timeoutMs);

  const externalSignal = options.signal;
  const onExternalAbort = () => {
    try {
      controller.abort();
    } catch {
      // ignore
    }
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      window.clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

const LS_PERM_ACK_KEY = 'sonora_media_perm_ack_v1';

export async function checkMediaDownloadPermissions(): Promise<PermissionState> {
  const cap = getCapacitor();
  if (cap?.Plugins?.Filesystem?.checkPermissions) {
    try {
      const res = await cap.Plugins.Filesystem.checkPermissions();
      const state = res?.publicStorage;
      if (state === 'granted') return 'granted';
      if (state === 'denied') return 'denied';
      if (state === 'prompt' || state === 'prompt-with-rationale') return 'prompt';
    } catch {
      // Fall through to storage check
    }
  }

  try {
    if (localStorage.getItem(LS_PERM_ACK_KEY) === 'granted') {
      return 'granted';
    }
  } catch {
    // ignore
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
    try {
      const persisted = await navigator.storage.persisted();
      if (persisted) return 'granted';
    } catch {
      // ignore
    }
  }

  return 'prompt';
}

export async function requestMediaDownloadPermissions(): Promise<PermissionState> {
  let finalState: PermissionState = 'granted';

  // 1. Native Android Capacitor Filesystem runtime permission popup
  const cap = getCapacitor();
  if (cap?.Plugins?.Filesystem?.requestPermissions) {
    try {
      const res = await cap.Plugins.Filesystem.requestPermissions();
      const state = res?.publicStorage;
      if (state === 'denied') {
        finalState = 'denied';
      } else if (state === 'granted') {
        finalState = 'granted';
      }
    } catch {
      // Continue with persistent storage request
    }
  }

  // 2. Request persistent offline storage quota so Android never evicts downloaded MP3/MP4 files
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // ignore
    }
  }

  // 3. Request notification permission (Android 13+ background controls & download alerts)
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // ignore
    }
  }

  try {
    localStorage.setItem(LS_PERM_ACK_KEY, finalState);
  } catch {
    // ignore
  }

  return finalState;
}

/**
 * Resolves full-length direct YouTube video (MP4) and audio (M4A) URLs natively inside the Android APK
 * from the user's phone IP (bypassing datacenter LOGIN_REQUIRED blocks and WebView CORS limits).
 */
export async function nativeResolveYoutube(videoId: string): Promise<NativeYoutubeResolution | null> {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.resolveYoutube || !videoId) return null;
  try {
    const res = await native.resolveYoutube({ videoId });
    if (res && (res.audioUrl || res.videoUrl)) {
      return {
        directYoutube: true,
        audioUrl: res.audioUrl || null,
        videoUrl: res.videoUrl || null,
        title: res.title,
        duration: res.duration,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Downloads full songs or full HD videos of ANY size directly through Android's native DownloadManager.
 * Avoids WebView memory limits / Base64 crashes and shows a real system download progress notification.
 */
export async function nativeDownloadFile(opts: {
  url: string;
  filename: string;
  title: string;
  artist?: string;
  mode: 'audio' | 'video';
  mimeType?: string;
}): Promise<string | null> {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.downloadFile || !opts.url) return null;
  try {
    const safeName = opts.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const res = await native.downloadFile({
      ...opts,
      filename: safeName,
    });
    if (res?.started) {
      return res.path || (opts.mode === 'video' ? `Movies/Sonora/${safeName}` : `Music/Sonora/${safeName}`);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Updates the real Android lockscreen & notification shade media control card (MediaStyle).
 */
export function nativeUpdateMediaNotification(state: NativeMediaNotificationState): void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.updateMediaNotification) return;
  try {
    native.updateMediaNotification(state).catch(() => {});
  } catch {
    // ignore
  }
}

export function nativeHideMediaNotification(): void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.hideMediaNotification) return;
  try {
    native.hideMediaNotification().catch(() => {});
  } catch {
    // ignore
  }
}

export function onNativeMediaAction(callback: (event: NativeMediaActionEvent) => void): () => void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.addListener) return () => {};
  let handle: CapacitorPluginHandle | null = null;
  let disposed = false;
  try {
    const maybePromise = native.addListener('mediaAction', callback);
    if (maybePromise && typeof (maybePromise as Promise<CapacitorPluginHandle>).then === 'function') {
      (maybePromise as Promise<CapacitorPluginHandle>)
        .then((h) => {
          if (disposed) {
            h?.remove?.();
          } else {
            handle = h;
          }
        })
        .catch(() => {});
    } else {
      handle = maybePromise as CapacitorPluginHandle;
    }
  } catch {
    // ignore
  }
  return () => {
    disposed = true;
    try {
      handle?.remove?.();
    } catch {
      // ignore
    }
  };
}

export function requestBatteryOptimizationExemption(): void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.requestBatteryExemption) return;
  try {
    native.requestBatteryExemption().catch(() => {});
  } catch {
    // ignore
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Fallback base64 writer for small blobs (< 20 MB) when DownloadManager isn't applicable (e.g. local Blob).
 * Larger files MUST use nativeDownloadFile() so older/low-RAM Androids never run out of memory.
 */
export async function saveBlobToDeviceStorage(
  blob: Blob,
  filename: string,
  mode: 'audio' | 'video'
): Promise<string | null> {
  const cap = getCapacitor();
  const fsPlugin = cap?.Plugins?.Filesystem;
  if (!isNativeAndroid() || !fsPlugin?.writeFile) {
    return null;
  }
  // Protect low-RAM Android WebViews from OOM crash on giant Base64 bridge payloads
  if (blob.size > 20 * 1024 * 1024) {
    return null;
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const folder = mode === 'video' ? 'Sonora/Videos' : 'Sonora/Musica';
  const base64Data = await blobToBase64(blob);

  try {
    const out = await fsPlugin.writeFile({
      path: `${folder}/${safeName}`,
      data: base64Data,
      directory: 'DOCUMENTS',
      recursive: true,
    });
    return out?.uri || `Documents/${folder}/${safeName}`;
  } catch {
    try {
      const out = await fsPlugin.writeFile({
        path: `${folder}/${safeName}`,
        data: base64Data,
        directory: 'DATA',
        recursive: true,
      });
      return out?.uri || `Sonora/${safeName}`;
    } catch {
      return null;
    }
  }
}

export function getSavedPermissionLabel(): boolean {
  try {
    return localStorage.getItem(LS_PERM_ACK_KEY) === 'granted';
  } catch {
    return false;
  }
}
