export type PermissionState = 'unknown' | 'granted' | 'prompt' | 'denied';

export interface NativeYoutubeResolution {
  directYoutube: boolean;
  audioUrl?: string | null;
  videoUrl?: string | null;
  title?: string;
  duration?: number;
  userAgent?: string;
  error?: string;
}

export interface NativeYoutubeSearchItem {
  videoId: string;
  title: string;
  artist: string;
  duration: number;
  coverUrl: string;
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

export interface NativeQueueTrack {
  id: string;
  url: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  isFavorite?: boolean;
  durationMs?: number;
}

export interface NativePlaybackTickEvent {
  trackId?: string;
  positionMs: number;
  durationMs: number;
  isPlaying: boolean;
  isFavorite?: boolean;
  ended?: boolean;
  error?: string;
}

export interface NativeDownloadProgressEvent {
  taskId: string;
  status: 'downloading' | 'completed' | 'error' | 'canceled';
  downloadedBytes: number;
  totalBytes: number;
  progress: number;
  speedBytesPerSec: number;
  localUri?: string;
  displayPath?: string;
  error?: string;
}

export type NativeMediaActionType = 'play' | 'pause' | 'next' | 'prev' | 'seek' | 'favorite' | 'close';

export interface NativeMediaActionEvent {
  action: NativeMediaActionType;
  positionMs?: number;
  trackId?: string;
}

interface CapacitorPluginHandle {
  remove?: () => Promise<void> | void;
}

interface SonoraNativePlugin {
  resolveYoutube?: (opts: { videoId: string }) => Promise<NativeYoutubeResolution>;
  searchYoutube?: (opts: { query: string; limit?: number }) => Promise<{ items?: NativeYoutubeSearchItem[] }>;
  downloadFile?: (opts: {
    taskId: string;
    url: string;
    filename: string;
    title: string;
    artist?: string;
    mode: 'audio' | 'video';
    mimeType?: string;
    userAgent?: string;
  }) => Promise<{ started?: boolean; localUri?: string; path?: string; error?: string }>;
  cancelDownload?: (opts: { taskId: string }) => Promise<void>;
  playNativeAudio?: (opts: {
    trackId: string;
    url: string;
    title: string;
    artist: string;
    album?: string;
    coverUrl?: string;
    isFavorite?: boolean;
    startMs?: number;
    durationMs?: number;
  }) => Promise<{ ok?: boolean }>;
  pauseNativeAudio?: () => Promise<void>;
  resumeNativeAudio?: () => Promise<void>;
  seekNativeAudio?: (opts: { positionMs: number }) => Promise<void>;
  stopNativeAudio?: () => Promise<void>;
  setNativeQueue?: (opts: { tracks: NativeQueueTrack[]; currentIndex: number }) => Promise<void>;
  updateMediaNotification?: (opts: NativeMediaNotificationState) => Promise<void>;
  hideMediaNotification?: () => Promise<void>;
  requestBatteryExemption?: () => Promise<void>;
  requestAudioPermission?: () => Promise<{ granted?: boolean }>;
  requestAllPermissions?: () => Promise<{ granted?: boolean; missing?: string[] }>;
  moveToBackground?: () => Promise<void>;
  addListener?: (
    eventName: 'mediaAction' | 'playbackTick' | 'downloadProgress' | 'backPressed',
    callback: (event: unknown) => void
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

export function hasNativeMediaEngine(): boolean {
  return isNativeAndroid() && typeof getSonoraNative()?.playNativeAudio === 'function';
}

export function hasNativeDownloader(): boolean {
  return isNativeAndroid() && typeof getSonoraNative()?.downloadFile === 'function';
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
 * Safe timeout wrapper compatible with older Android System WebView (Android 6–11 / Chrome < 103).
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
      // Fall through
    }
  }

  try {
    if (localStorage.getItem(LS_PERM_ACK_KEY) === 'granted') return 'granted';
  } catch {
    // ignore
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
    try {
      if (await navigator.storage.persisted()) return 'granted';
    } catch {
      // ignore
    }
  }

  return 'prompt';
}

export async function requestMediaDownloadPermissions(): Promise<PermissionState> {
  let finalState: PermissionState = 'granted';

  const native = getSonoraNative();
  if (isNativeAndroid() && native?.requestAllPermissions) {
    try {
      const nativeRes = await native.requestAllPermissions();
      if (nativeRes?.granted === false) finalState = 'denied';
      else if (nativeRes?.granted === true) finalState = 'granted';
    } catch {
      // continue to Filesystem fallback
    }
  }

  const cap = getCapacitor();
  if (cap?.Plugins?.Filesystem?.requestPermissions) {
    try {
      const res = await cap.Plugins.Filesystem.requestPermissions();
      const state = res?.publicStorage;
      if (state === 'denied') finalState = 'denied';
      else if (state === 'granted') finalState = 'granted';
    } catch {
      // continue
    }
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // ignore
    }
  }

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
        userAgent: res.userAgent,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function nativeSearchYoutube(query: string, limit = 12): Promise<NativeYoutubeSearchItem[]> {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.searchYoutube || !query.trim()) return [];
  try {
    const res = await native.searchYoutube({ query: query.trim(), limit });
    return Array.isArray(res?.items) ? res.items.filter((it) => Boolean(it?.videoId)) : [];
  } catch {
    return [];
  }
}

export async function nativeDownloadFile(opts: {
  taskId: string;
  url: string;
  filename: string;
  title: string;
  artist?: string;
  mode: 'audio' | 'video';
  mimeType?: string;
  userAgent?: string;
}): Promise<{ started: boolean; path?: string; error?: string } | null> {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.downloadFile || !opts.url) return null;
  try {
    const safeName = opts.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const res = await native.downloadFile({
      ...opts,
      filename: safeName,
    });
    return {
      started: Boolean(res?.started),
      path: res?.path,
      error: res?.error,
    };
  } catch (err) {
    return { started: false, error: err instanceof Error ? err.message : 'Error nativo' };
  }
}

export function nativeCancelDownload(taskId: string): void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.cancelDownload) return;
  try {
    native.cancelDownload({ taskId }).catch(() => {});
  } catch {
    // ignore
  }
}

export async function nativePlayAudio(opts: {
  trackId: string;
  url: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
  isFavorite?: boolean;
  startMs?: number;
  durationMs?: number;
}): Promise<boolean> {
  const native = getSonoraNative();
  if (!hasNativeMediaEngine() || !native?.playNativeAudio) return false;
  try {
    const res = await native.playNativeAudio(opts);
    return Boolean(res?.ok !== false);
  } catch {
    return false;
  }
}

export function nativePauseAudio(): void {
  const native = getSonoraNative();
  if (!hasNativeMediaEngine() || !native?.pauseNativeAudio) return;
  try {
    native.pauseNativeAudio().catch(() => {});
  } catch {
    // ignore
  }
}

export function nativeResumeAudio(): void {
  const native = getSonoraNative();
  if (!hasNativeMediaEngine() || !native?.resumeNativeAudio) return;
  try {
    native.resumeNativeAudio().catch(() => {});
  } catch {
    // ignore
  }
}

export function nativeSeekAudio(positionMs: number): void {
  const native = getSonoraNative();
  if (!hasNativeMediaEngine() || !native?.seekNativeAudio) return;
  try {
    native.seekNativeAudio({ positionMs: Math.max(0, Math.round(positionMs)) }).catch(() => {});
  } catch {
    // ignore
  }
}

export function nativeStopAudio(): void {
  const native = getSonoraNative();
  if (!hasNativeMediaEngine() || !native?.stopNativeAudio) return;
  try {
    native.stopNativeAudio().catch(() => {});
  } catch {
    // ignore
  }
}

export function nativeSetQueue(tracks: NativeQueueTrack[], currentIndex: number): void {
  const native = getSonoraNative();
  if (!hasNativeMediaEngine() || !native?.setNativeQueue) return;
  try {
    native.setNativeQueue({ tracks, currentIndex }).catch(() => {});
  } catch {
    // ignore
  }
}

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

function addNativeListener<T>(
  eventName: 'mediaAction' | 'playbackTick' | 'downloadProgress' | 'backPressed',
  callback: (event: T) => void
): () => void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.addListener) return () => {};
  let handle: CapacitorPluginHandle | null = null;
  let disposed = false;
  try {
    const maybePromise = native.addListener(eventName, (ev) => callback(ev as T));
    if (maybePromise && typeof (maybePromise as Promise<CapacitorPluginHandle>).then === 'function') {
      (maybePromise as Promise<CapacitorPluginHandle>)
        .then((h) => {
          if (disposed) h?.remove?.();
          else handle = h;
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

export function onNativeMediaAction(callback: (event: NativeMediaActionEvent) => void): () => void {
  return addNativeListener<NativeMediaActionEvent>('mediaAction', callback);
}

export function onNativePlaybackTick(callback: (event: NativePlaybackTickEvent) => void): () => void {
  return addNativeListener<NativePlaybackTickEvent>('playbackTick', callback);
}

export function onNativeDownloadProgress(callback: (event: NativeDownloadProgressEvent) => void): () => void {
  return addNativeListener<NativeDownloadProgressEvent>('downloadProgress', callback);
}

export function onNativeBackPressed(callback: () => void): () => void {
  return addNativeListener<Record<string, never>>('backPressed', () => callback());
}

export function nativeMoveToBackground(): void {
  const native = getSonoraNative();
  if (!isNativeAndroid() || !native?.moveToBackground) return;
  try {
    native.moveToBackground().catch(() => {});
  } catch {
    // ignore
  }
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

export async function requestMicrophonePermission(): Promise<boolean> {
  const native = getSonoraNative();
  if (isNativeAndroid() && native?.requestAudioPermission) {
    try {
      const res = await native.requestAudioPermission();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  }
  return true;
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

export async function saveBlobToDeviceStorage(
  blob: Blob,
  filename: string,
  mode: 'audio' | 'video'
): Promise<string | null> {
  const cap = getCapacitor();
  const fsPlugin = cap?.Plugins?.Filesystem;
  if (!isNativeAndroid() || !fsPlugin?.writeFile) return null;
  if (blob.size > 20 * 1024 * 1024) return null;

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
