export type PermissionState = 'unknown' | 'granted' | 'prompt' | 'denied';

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
  };
}

function getCapacitor(): SonoraCapacitorGlobal | undefined {
  return (window as unknown as { Capacitor?: SonoraCapacitorGlobal }).Capacitor;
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

  if (navigator.storage?.persisted) {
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
  if (navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // ignore
    }
  }

  // 3. Request notification permission (Android 13+ background download alerts)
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
 * Saves a downloaded MP3/M4A/Opus/MP4 file onto Android device storage when running inside the APK.
 * Uses @capacitor/filesystem (Documents/Sonora/) so the file is visible in the phone's file manager.
 * Returns the saved URI/path if saved natively, or null to fall back to browser download anchor.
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

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const folder = mode === 'video' ? 'Sonora/Videos' : 'Sonora/Musica';
  const base64Data = await blobToBase64(blob);

  // Try DOCUMENTS first (universally accessible in Android 10–15 without MANAGE_EXTERNAL_STORAGE)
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
