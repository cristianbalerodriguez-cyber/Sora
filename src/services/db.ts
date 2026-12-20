import { AppSettings, DownloadTask, EqualizerSettings, MediaItem, Playlist, SearchHistoryEntry } from '../types/media';
import { DEFAULT_EQUALIZER_SETTINGS, INITIAL_CATALOG, INITIAL_PLAYLISTS } from '../data/catalog';

const DB_NAME = 'sonora_media_db';
const DB_VERSION = 1;
const STORE_MEDIA_BLOBS = 'media_blobs';
const STORE_KV = 'kv_store';

const LS_TRACKS_KEY = 'sonora_tracks_v1';
const LS_PLAYLISTS_KEY = 'sonora_playlists_v1';
const LS_EQ_KEY = 'sonora_eq_v1';
const LS_SETTINGS_KEY = 'sonora_settings_v1';
const LS_DOWNLOADS_KEY = 'sonora_downloads_v1';
const LS_SEARCH_HISTORY_KEY = 'sonora_search_history_v1';
const LS_DISMISSED_IDS_KEY = 'sonora_dismissed_tracks_v1';
const LS_AVATAR_DATAURL_KEY = 'sonora_avatar_dataurl_v1';
const LS_BG_DATAURL_KEY = 'sonora_bg_dataurl_v1';

const LEGACY_DEMO_TRACK_IDS = new Set([
  'midnight-vinyl',
  'coastal-echo',
  'urban-tempo',
  'solar-synth',
  'live-session',
  'cinema-stage',
  'nordic-pulse',
  'velvet-horizon',
]);

const LEGACY_DEMO_PLAYLIST_IDS = new Set([
  'pl-focus',
  'pl-videos',
  'pl-offline',
  'pl-pulse',
]);

const PREVIEW_URL_RE = /audio-ssl\.itunes\.apple\.com|cdns-preview|dzcdn\.net\/stream|\/api\/media\/audio\//i;

export function isLegacyOrShortTrack(t: MediaItem): boolean {
  if (!t || !t.id) return true;
  if (LEGACY_DEMO_TRACK_IDS.has(t.id)) return true;
  if (t.isFullTrack === false) return true;
  if (t.duration > 0 && t.duration <= 35 && !t.isLocalImport) return true;
  const combinedUrl = `${t.audioUrl || ''} ${t.videoUrl || ''} ${t.sourceUrl || ''}`;
  if (PREVIEW_URL_RE.test(combinedUrl)) return true;
  return false;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA_BLOBS)) {
        db.createObjectStore(STORE_MEDIA_BLOBS);
      }
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveMediaBlob(mediaId: string, kind: 'audio' | 'video', blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEDIA_BLOBS, 'readwrite');
    tx.objectStore(STORE_MEDIA_BLOBS).put(blob, `${mediaId}:${kind}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMediaBlobUrl(mediaId: string, kind: 'audio' | 'video'): Promise<string | null> {
  try {
    const db = await openDb();
    const blob: Blob | undefined = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_MEDIA_BLOBS).get(`${mediaId}:${kind}`);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteMediaBlob(mediaId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA_BLOBS);
      store.delete(`${mediaId}:audio`);
      store.delete(`${mediaId}:video`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function getStoredMediaSizeBytes(): Promise<number> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_MEDIA_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_MEDIA_BLOBS).getAll();
      req.onsuccess = () => {
        const blobs = (req.result || []) as Blob[];
        const total = blobs.reduce((sum, b) => sum + (b?.size || 0), 0);
        resolve(total);
      };
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

export function loadTracks(): MediaItem[] {
  try {
    const raw = localStorage.getItem(LS_TRACKS_KEY);
    if (!raw) return INITIAL_CATALOG;
    const parsed = JSON.parse(raw) as MediaItem[];
    if (!Array.isArray(parsed)) return INITIAL_CATALOG;
    const cleaned = parsed.filter((t) => !isLegacyOrShortTrack(t));
    if (cleaned.length !== parsed.length) {
      saveTracks(cleaned);
    }
    return cleaned;
  } catch {
    return INITIAL_CATALOG;
  }
}

export function saveTracks(tracks: MediaItem[]): void {
  try {
    // Strip temporary blob: URLs before persisting so we rehydrate cleanly from IndexedDB
    const serializable = tracks.map((t) => ({
      ...t,
      audioUrl: t.audioUrl.startsWith('blob:') ? '' : t.audioUrl,
      videoUrl: t.videoUrl?.startsWith('blob:') ? '' : t.videoUrl,
    }));
    localStorage.setItem(LS_TRACKS_KEY, JSON.stringify(serializable));
  } catch {
    // Quota fallback
  }
}

export function loadPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(LS_PLAYLISTS_KEY);
    if (!raw) return INITIAL_PLAYLISTS;
    const parsed = JSON.parse(raw) as Playlist[];
    if (!Array.isArray(parsed)) return INITIAL_PLAYLISTS;
    const cleaned = parsed.filter((p) => p && p.id && !LEGACY_DEMO_PLAYLIST_IDS.has(p.id));
    if (cleaned.length !== parsed.length) {
      savePlaylists(cleaned);
    }
    return cleaned;
  } catch {
    return INITIAL_PLAYLISTS;
  }
}

export function savePlaylists(playlists: Playlist[]): void {
  try {
    localStorage.setItem(LS_PLAYLISTS_KEY, JSON.stringify(playlists));
  } catch {
    // Ignore
  }
}

export function loadEqualizerSettings(): EqualizerSettings {
  try {
    const raw = localStorage.getItem(LS_EQ_KEY);
    if (!raw) return DEFAULT_EQUALIZER_SETTINGS;
    return { ...DEFAULT_EQUALIZER_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_EQUALIZER_SETTINGS;
  }
}

export function saveEqualizerSettings(eq: EqualizerSettings): void {
  try {
    localStorage.setItem(LS_EQ_KEY, JSON.stringify(eq));
  } catch {
    // Ignore
  }
}

export function loadAppSettings(): AppSettings {
  const defaults: AppSettings = {
    accentColor: '#1DB954',
    audioFocusDucking: true,
    keepScreenAwakeVideo: true,
    autoImportDownloads: true,
    homeBgType: 'preset',
    homeBgPreset: 'classic',
    homeBgColor: '#121212',
    homeBgDim: 55,
    homeBgBlur: 0,
    avatarType: 'skin',
    avatarSkinId: 'ocean-blue',
    avatarLetter: 'R',
    profileName: '',
    playButtonSkinId: 'spotify-green',
    visualizerBarSkinId: 'accent-bars',
  };
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadDownloadTasks(): DownloadTask[] {
  try {
    const raw = localStorage.getItem(LS_DOWNLOADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DownloadTask[];
    // Reset any stale active download to paused on reload
    return parsed.map((t) => (t.status === 'downloading' ? { ...t, status: 'paused' } : t));
  } catch {
    return [];
  }
}

export function saveDownloadTasks(tasks: DownloadTask[]): void {
  try {
    localStorage.setItem(LS_DOWNLOADS_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore
  }
}

export function loadSearchHistory(): SearchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LS_SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SearchHistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSearchHistory(entries: SearchHistoryEntry[]): void {
  try {
    localStorage.setItem(LS_SEARCH_HISTORY_KEY, JSON.stringify(entries.slice(0, 25)));
  } catch {
    // Ignore
  }
}

export function loadDismissedTrackIds(): string[] {
  try {
    const raw = localStorage.getItem(LS_DISMISSED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDismissedTrackIds(ids: string[]): void {
  try {
    localStorage.setItem(LS_DISMISSED_IDS_KEY, JSON.stringify(ids.slice(-200)));
  } catch {
    // Ignore
  }
}

export async function saveKvBlob(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_KV, 'readwrite');
    tx.objectStore(STORE_KV).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getKvBlobUrl(key: string): Promise<string | null> {
  try {
    const db = await openDb();
    const blob: Blob | undefined = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteKvBlob(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export function loadAvatarDataUrl(): string | null {
  try {
    const val = localStorage.getItem(LS_AVATAR_DATAURL_KEY);
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

export function saveAvatarDataUrl(dataUrl: string): boolean {
  try {
    localStorage.setItem(LS_AVATAR_DATAURL_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function deleteAvatarDataUrl(): void {
  try {
    localStorage.removeItem(LS_AVATAR_DATAURL_KEY);
  } catch {
    // Ignore
  }
}

export function loadBgDataUrl(): string | null {
  try {
    const val = localStorage.getItem(LS_BG_DATAURL_KEY);
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

export function saveBgDataUrl(dataUrl: string): boolean {
  try {
    localStorage.setItem(LS_BG_DATAURL_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function deleteBgDataUrl(): void {
  try {
    localStorage.removeItem(LS_BG_DATAURL_KEY);
  } catch {
    // Ignore
  }
}
