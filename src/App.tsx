import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Code2,
  Download,
  Home,
  Library,
  Search,
  Settings,
  Sliders,
  Disc3,
} from 'lucide-react';
import {
  AppSettings,
  DownloadChoice,
  DownloadTask,
  EqualizerSettings,
  MediaItem,
  NotificationItem,
  Playlist,
  RepeatMode,
  TabId,
  VaultEntry,
} from './types/media';
import {
  deleteMediaBlob,
  getMediaBlobUrl,
  getStoredMediaSizeBytes,
  loadAppSettings,
  loadDownloadTasks,
  loadEqualizerSettings,
  loadPlaylists,
  loadTracks,
  saveAppSettings,
  saveDownloadTasks,
  saveEqualizerSettings,
  saveMediaBlob,
  savePlaylists,
  saveTracks,
  saveKvBlob,
  getKvBlobUrl,
  deleteKvBlob,
  loadAvatarDataUrl,
  saveAvatarDataUrl,
  deleteAvatarDataUrl,
  loadBgDataUrl,
  saveBgDataUrl,
  deleteBgDataUrl,
  loadDismissedTrackIds,
  saveDismissedTrackIds,
} from './services/db';
import {
  fetchRealtimeTrendingSongs,
  getRealtimeContext,
  TimeContextInfo,
} from './services/trendingApi';
import { sonoraDsp } from './services/audioEngine';
import {
  isBackendAvailable,
  isPreviewUrl,
  resolveFullMediaForTrack,
  resolvePlayableUrl,
} from './services/clientMediaApi';
import {
  PermissionState,
  checkMediaDownloadPermissions,
  hasNativeDownloader,
  hasNativeMediaEngine,
  isLocalWebviewWithoutBackend,
  isNativeAndroid,
  nativeCancelDownload,
  nativeDownloadFile,
  nativeHideMediaNotification,
  nativeMoveToBackground,
  nativePauseAudio,
  nativePlayAudio,
  nativeResumeAudio,
  nativeSeekAudio,
  nativeSetQueue,
  nativeStopAudio,
  nativeUpdateMediaNotification,
  onNativeBackPressed,
  onNativeDownloadProgress,
  onNativeMediaAction,
  onNativePlaybackTick,
  requestMediaDownloadPermissions,
  saveBlobToDeviceStorage,
} from './services/nativeAndroid';
import { COVER_MIDNIGHT } from './data/catalog';
import { HOME_BG_PRESETS, HomeView } from './components/HomeView';
import { SearchAndUrlView, SearchPanelMode } from './components/SearchAndUrlView';
import { LibraryView } from './components/LibraryView';
import { DownloadsView } from './components/DownloadsView';
import { MiniPlayer } from './components/MiniPlayer';
import { FullPlayerModal } from './components/FullPlayerModal';
import { EqualizerModal } from './components/EqualizerModal';
import { DownloadSheetTarget, FormatQualitySheet } from './components/FormatQualitySheet';
import { MetadataEditorModal } from './components/MetadataEditorModal';
import { SettingsAndArchModal } from './components/SettingsAndArchModal';
import { ReleaseDetailModal } from './components/ReleaseDetailModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

interface YTPlayerInstance {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getIframe?: () => HTMLIFrameElement;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement,
        opts: {
          host?: string;
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [tracks, setTracks] = useState<MediaItem[]>(() => loadTracks());
  const [playlists, setPlaylists] = useState<Playlist[]>(() => loadPlaylists());
  const [eqSettings, setEqSettings] = useState<EqualizerSettings>(() => loadEqualizerSettings());
  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadAppSettings());
  const [downloadTasks, setDownloadTasks] = useState<DownloadTask[]>(() => loadDownloadTasks());
  const [storageBytes, setStorageBytes] = useState<number>(0);
  const [vaultItems, setVaultItems] = useState<VaultEntry[]>([]);
  const [vaultBytes, setVaultBytes] = useState<number>(0);
  const [mediaPermission, setMediaPermission] = useState<PermissionState>('prompt');
  const [customBgImageUrl, setCustomBgImageUrl] = useState<string | null>(() => loadBgDataUrl());
  const [customAvatarImageUrl, setCustomAvatarImageUrl] = useState<string | null>(() => loadAvatarDataUrl());
  const [detailTrack, setDetailTrack] = useState<MediaItem | null>(null);

  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n-1',
      title: 'Motor multimedia listo',
      detail: 'Búsqueda multi-app, reproductor Audio/Video, ecualizador DSP y FFmpeg activos.',
      timestamp: Date.now() - 600000,
      read: false,
    },
  ]);

  const [queue, setQueue] = useState<MediaItem[]>(() => loadTracks());
  const [currentTrackId, setCurrentTrackId] = useState<string>(() => loadTracks()[0]?.id || '');
  const [playerMode, setPlayerMode] = useState<'audio' | 'video'>('audio');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');

  const [fullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [fullPlayerOpenLyrics, setFullPlayerOpenLyrics] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<'settings' | 'apk' | 'architecture'>('settings');
  const [searchOverlayOpen, setSearchOverlayOpen] = useState(false);
  const [searchInitialMode, setSearchInitialMode] = useState<SearchPanelMode>('search');
  const [searchInitialQuery, setSearchInitialQuery] = useState<string>('');
  const [searchInitialQueryToken, setSearchInitialQueryToken] = useState<number>(0);
  const [downloadTarget, setDownloadTarget] = useState<DownloadSheetTarget | null>(null);
  const [editingTrack, setEditingTrack] = useState<MediaItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => loadDismissedTrackIds());
  const [trendingContext, setTrendingContext] = useState<TimeContextInfo>(() => getRealtimeContext());
  const [trendingTracks, setTrendingTracks] = useState<MediaItem[]>([]);
  const [loadingTrending, setLoadingTrending] = useState<boolean>(true);
  const toastTimerRef = useRef<number | null>(null);
  const hasUserPlayedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const plainAudioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [plainFallbackKey, setPlainFallbackKey] = useState<string>('');
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef<boolean>(false);
  const ytLoadedIdRef = useRef<string | null>(null);
  const pendingYtSeekRef = useRef<number | null>(null);
  const pendingMediaSeekRef = useRef<number | null>(null);
  const seekingUntilRef = useRef<number>(0);
  const suppressExternalPauseUntilRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const hlsRef = useRef<Hls | null>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const blobUrlCacheRef = useRef<Map<string, string>>(new Map());
  const downloadFailedUrlsRef = useRef<Map<string, Set<string>>>(new Map());
  const nativeTaskStateRef = useRef<Map<string, { task: DownloadTask; currentUrl: string }>>(new Map());
  const startTaskDownloadRef = useRef<((task: DownloadTask, isRetry?: boolean) => Promise<void>) | null>(null);

  const currentTrack = useMemo(
    () =>
      tracks.find((t) => t.id === currentTrackId) ||
      queue.find((t) => t.id === currentTrackId) ||
      trendingTracks.find((t) => t.id === currentTrackId) ||
      tracks[0] ||
      trendingTracks[0] ||
      null,
    [tracks, queue, trendingTracks, currentTrackId]
  );

  const isYoutubePlayback = Boolean(currentTrack?.youtubeId && !currentTrack.audioUrl);

  const isCorsOpenAudioUrl = (url: string): boolean =>
    url.startsWith('/') ||
    url.startsWith('blob:') ||
    url.startsWith('data:') ||
    /saavncdn\.com/i.test(url);

  const activeAudioKind: 'video' | 'cors-audio' | 'plain-audio' | 'youtube' = useMemo(() => {
    if (isYoutubePlayback) return 'youtube';
    if (playerMode === 'video' && currentTrack?.videoUrl && fullPlayerOpen) return 'video';
    const raw = currentTrack?.audioUrl || currentTrack?.videoUrl || '';
    const resolved = resolvePlayableUrl(raw);
    if (!resolved) return 'cors-audio';
    if (currentTrack && plainFallbackKey === `${currentTrack.id}:${resolved}`) return 'plain-audio';
    return isCorsOpenAudioUrl(resolved) ? 'cors-audio' : 'plain-audio';
  }, [isYoutubePlayback, playerMode, currentTrack, fullPlayerOpen, plainFallbackKey]);

  useEffect(() => {
    document.documentElement.style.setProperty('--sonora-accent', appSettings.accentColor);
    saveAppSettings(appSettings);
  }, [appSettings]);

  useEffect(() => {
    saveTracks(tracks);
  }, [tracks]);

  useEffect(() => {
    savePlaylists(playlists);
  }, [playlists]);

  useEffect(() => {
    saveEqualizerSettings(eqSettings);
    sonoraDsp.applySettings(eqSettings);
  }, [eqSettings]);

  useEffect(() => {
    saveDownloadTasks(downloadTasks);
  }, [downloadTasks]);

  const refreshStorageStats = useCallback(() => {
    getStoredMediaSizeBytes().then(setStorageBytes);
  }, []);

  const fetchVault = useCallback(async () => {
    if (isLocalWebviewWithoutBackend()) return;
    try {
      const resp = await fetch('/api/vault');
      if (!resp.ok) return;
      const data = (await resp.json()) as { items?: VaultEntry[]; totalBytes?: number };
      const items = Array.isArray(data.items) ? data.items : [];
      setVaultItems(items);
      setVaultBytes(data.totalBytes || 0);

      if (items.length > 0) {
        setTracks((prev) => {
          const byId = new Map(prev.map((t) => [t.id, t]));
          for (const v of items) {
            if (v.isFullTrack === false || (v.duration > 0 && v.duration <= 35)) continue;
            const fileUrl = `/api/vault/file/${encodeURIComponent(v.filename)}`;
            const existing = byId.get(v.id);
            byId.set(v.id, {
              id: v.id,
              title: v.title,
              artist: v.artist,
              album: v.album || 'Archivo Especial Sonora',
              year: existing?.year || new Date().getFullYear(),
              duration: v.duration || existing?.duration || 0,
              genre: existing?.genre || (v.hasVideo ? 'Video Bóveda' : 'Audio Bóveda'),
              coverUrl: v.coverUrl || existing?.coverUrl || COVER_MIDNIGHT,
              accentColor: existing?.accentColor || '#1DB954',
              audioUrl: fileUrl,
              videoUrl: v.hasVideo ? fileUrl : existing?.videoUrl,
              hasVideo: v.hasVideo,
              format: `${v.format} ${v.quality}`,
              bitrate: v.hasVideo ? undefined : v.quality,
              resolution: v.hasVideo ? v.quality : undefined,
              sizeBytes: v.sizeBytes,
              sourceApp: v.sourceApp,
              isFullTrack: v.isFullTrack,
              isDownloaded: true,
              isFavorite: existing?.isFavorite,
              addedAt: v.addedAt,
              lastPlayedAt: existing?.lastPlayedAt,
            });
          }
          return Array.from(byId.values()).sort((a, b) => b.addedAt - a.addedAt);
        });
      }
    } catch {
      // Ignore network errors on offline boot
    }
  }, []);

  const loadTrending = useCallback(
    async (forceRefresh = false, customDismissed?: string[]) => {
      setLoadingTrending(true);
      try {
        const dismissedSet = new Set(customDismissed ?? dismissedIds);
        const { context, tracks: live } = await fetchRealtimeTrendingSongs({
          forceRefresh,
          dismissedIds: dismissedSet,
        });
        setTrendingContext(context);
        setTrendingTracks(live);
        // Set first live real-time track in mini-player metadata (paused) only if user has no tracks yet
        if (live.length > 0) {
          setCurrentTrackId((prev) => prev || live[0].id);
          setQueue((prev) => (prev.length === 0 ? live : prev));
        }
      } catch {
        // Keep existing list on temporary offline error
      } finally {
        setLoadingTrending(false);
      }
    },
    [dismissedIds]
  );

  useEffect(() => {
    refreshStorageStats();
    fetchVault();
    checkMediaDownloadPermissions().then(setMediaPermission);
    if (!loadBgDataUrl()) {
      getKvBlobUrl('home_bg_image').then((url) => {
        if (url) setCustomBgImageUrl(url);
      });
    }
    if (!loadAvatarDataUrl()) {
      getKvBlobUrl('user_avatar_image').then((url) => {
        if (url) setCustomAvatarImageUrl(url);
      });
    }
    loadTrending(false);
    // Keep live time label updated and refresh automatically when day period changes
    const timer = window.setInterval(() => {
      const nextCtx = getRealtimeContext();
      setTrendingContext((prev) => {
        if (prev.period !== nextCtx.period) {
          loadTrending(false);
        }
        return nextCtx;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshStorageStats, fetchVault]);

  const readFileAsDataUrl = useCallback(
    (f: File): Promise<string> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        const timer = window.setTimeout(() => {
          reader.abort();
          reject(new Error('timeout'));
        }, 9000);
        reader.onload = () => {
          window.clearTimeout(timer);
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('empty'));
        };
        reader.onerror = () => {
          window.clearTimeout(timer);
          reject(reader.error || new Error('read-error'));
        };
        reader.readAsDataURL(f);
      }),
    []
  );

  const compressImageDataUrl = useCallback(
    (srcDataUrl: string, opts: { maxSize: number; square?: boolean; quality?: number }): Promise<string> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        const timer = window.setTimeout(() => {
          reject(new Error('img-timeout'));
        }, 7000);
        img.onload = () => {
          window.clearTimeout(timer);
          try {
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            if (!w || !h) {
              resolve(srcDataUrl);
              return;
            }
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(srcDataUrl);
              return;
            }
            if (opts.square) {
              const side = Math.min(w, h);
              const sx = (w - side) / 2;
              const sy = (h - side) / 2;
              canvas.width = opts.maxSize;
              canvas.height = opts.maxSize;
              ctx.fillStyle = '#181818';
              ctx.fillRect(0, 0, opts.maxSize, opts.maxSize);
              ctx.drawImage(img, sx, sy, side, side, 0, 0, opts.maxSize, opts.maxSize);
            } else {
              const scale = Math.min(1, opts.maxSize / Math.max(w, h));
              const dw = Math.max(1, Math.round(w * scale));
              const dh = Math.max(1, Math.round(h * scale));
              canvas.width = dw;
              canvas.height = dh;
              ctx.fillStyle = '#121212';
              ctx.fillRect(0, 0, dw, dh);
              ctx.drawImage(img, 0, 0, dw, dh);
            }
            const compressed = canvas.toDataURL('image/jpeg', opts.quality ?? 0.82);
            resolve(compressed || srcDataUrl);
          } catch {
            resolve(srcDataUrl);
          }
        };
        img.onerror = () => {
          window.clearTimeout(timer);
          reject(new Error('img-error'));
        };
        img.src = srcDataUrl;
      }),
    []
  );

  const handleUploadBgImage = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const rawDataUrl = await readFileAsDataUrl(file);
        let finalDataUrl = rawDataUrl;
        if (file.type !== 'image/svg+xml' && file.type !== 'image/gif') {
          try {
            finalDataUrl = await compressImageDataUrl(rawDataUrl, {
              maxSize: 1080,
              square: false,
              quality: 0.78,
            });
          } catch {
            finalDataUrl = rawDataUrl;
          }
        }

        const savedLocal = saveBgDataUrl(finalDataUrl);
        if (!savedLocal) {
          await saveKvBlob('home_bg_image', file);
        } else {
          deleteKvBlob('home_bg_image').catch(() => {});
        }

        setCustomBgImageUrl((prev) => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return finalDataUrl;
        });
        setAppSettings((prev) => ({
          ...prev,
          homeBgType: 'image',
        }));
        showToast('Fondo de pantalla actualizado');
        return true;
      } catch {
        try {
          await saveKvBlob('home_bg_image', file);
          const url = URL.createObjectURL(file);
          setCustomBgImageUrl((prev) => {
            if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
            return url;
          });
          setAppSettings((prev) => ({
            ...prev,
            homeBgType: 'image',
          }));
          showToast('Fondo de pantalla actualizado');
          return true;
        } catch {
          showToast('No se pudo cargar esa imagen de fondo');
          return false;
        }
      }
    },
    [readFileAsDataUrl, compressImageDataUrl, showToast]
  );

  const handleResetBgImage = useCallback(async () => {
    deleteBgDataUrl();
    await deleteKvBlob('home_bg_image');
    setCustomBgImageUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setAppSettings((prev) => ({
      ...prev,
      homeBgType: 'preset',
      homeBgPreset: 'classic',
      homeBgColor: '#121212',
      homeBgDim: 55,
      homeBgBlur: 0,
    }));
    showToast('Fondo restablecido');
  }, [showToast]);

  const handleUploadAvatarImage = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const rawDataUrl = await readFileAsDataUrl(file);
        let finalDataUrl = rawDataUrl;

        // Center-crop and compress camera/gallery photos so WebView never freezes or exceeds quota
        if (file.type !== 'image/svg+xml' && file.type !== 'image/gif') {
          try {
            finalDataUrl = await compressImageDataUrl(rawDataUrl, {
              maxSize: 256,
              square: true,
              quality: 0.85,
            });
          } catch {
            finalDataUrl = rawDataUrl;
          }
        }

        const savedLocal = saveAvatarDataUrl(finalDataUrl);
        if (!savedLocal) {
          await saveKvBlob('user_avatar_image', file);
        } else {
          deleteKvBlob('user_avatar_image').catch(() => {});
        }

        setCustomAvatarImageUrl((prev) => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return finalDataUrl;
        });
        setAppSettings((prev) => ({
          ...prev,
          avatarType: 'image',
        }));
        showToast('Foto de perfil actualizada');
        return true;
      } catch {
        try {
          await saveKvBlob('user_avatar_image', file);
          const url = URL.createObjectURL(file);
          setCustomAvatarImageUrl((prev) => {
            if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
            return url;
          });
          setAppSettings((prev) => ({
            ...prev,
            avatarType: 'image',
          }));
          showToast('Foto de perfil actualizada');
          return true;
        } catch {
          showToast('No se pudo cargar esa imagen');
          return false;
        }
      }
    },
    [readFileAsDataUrl, compressImageDataUrl, showToast]
  );

  const handleResetAvatarImage = useCallback(async () => {
    deleteAvatarDataUrl();
    await deleteKvBlob('user_avatar_image');
    setCustomAvatarImageUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
    setAppSettings((prev) => ({
      ...prev,
      avatarType: 'skin',
    }));
    showToast('Foto eliminada, usando skin');
  }, [showToast]);

  const handleRequestMediaPermissions = useCallback(async () => {
    const next = await requestMediaDownloadPermissions();
    setMediaPermission(next);
    setNotifications((prev) => [
      {
        id: `perm-${Date.now()}`,
        title:
          next === 'granted'
            ? 'Permisos activados correctamente'
            : 'Permiso pendiente en Android',
        detail:
          next === 'granted'
            ? 'Multimedia, imágenes, notificaciones y descargas listas en Descargas/Sonora/Musica y Videos.'
            : 'Si Android no mostró el aviso, habilita Almacenamiento/Multimedia y Notificaciones en Ajustes → Aplicaciones → Sonora → Permisos.',
        timestamp: Date.now(),
        read: false,
      },
      ...prev,
    ]);
    showToast(next === 'granted' ? 'Permisos activados' : 'Revisa los permisos en Ajustes');
  }, [showToast]);

  // Rehydrate offline IndexedDB blob URLs on boot
  useEffect(() => {
    let active = true;
    (async () => {
      const hydrated = await Promise.all(
        tracks.map(async (t) => {
          const cachedAudio = await getMediaBlobUrl(t.id, 'audio');
          const cachedVideo = await getMediaBlobUrl(t.id, 'video');
          if (!cachedAudio && !cachedVideo) return t;
          if (cachedAudio) blobUrlCacheRef.current.set(`${t.id}:audio`, cachedAudio);
          if (cachedVideo) blobUrlCacheRef.current.set(`${t.id}:video`, cachedVideo);
          return {
            ...t,
            audioUrl: cachedAudio || t.audioUrl,
            videoUrl: cachedVideo || t.videoUrl,
            isDownloaded: true,
          };
        })
      );
      if (active) {
        setTracks(hydrated);
        setQueue(hydrated);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getActiveMediaElement = useCallback((): HTMLMediaElement | null => {
    if (activeAudioKind === 'youtube') return null;
    if (activeAudioKind === 'video' && videoRef.current) return videoRef.current;
    if (activeAudioKind === 'plain-audio' && plainAudioRef.current) return plainAudioRef.current;
    return audioRef.current;
  }, [activeAudioKind]);

  // Wake Lock when watching video
  useEffect(() => {
    let sentinel: WakeLockSentinel | null = null;
    if (
      isPlaying &&
      playerMode === 'video' &&
      fullPlayerOpen &&
      appSettings.keepScreenAwakeVideo &&
      'wakeLock' in navigator
    ) {
      navigator.wakeLock
        .request('screen')
        .then((s) => {
          sentinel = s;
        })
        .catch(() => {});
    }
    return () => {
      sentinel?.release().catch(() => {});
    };
  }, [isPlaying, playerMode, fullPlayerOpen, appSettings.keepScreenAwakeVideo]);

  const isNativeAudioActiveRef = useRef<boolean>(false);
  const nativeLoadedTrackIdRef = useRef<string | null>(null);
  const nativeLoadedUrlRef = useRef<string | null>(null);
  const playRequestIdRef = useRef<number>(0);
  const nativeSwitchPendingRef = useRef<{ trackId: string; until: number } | null>(null);
  const audioFallbackTriedRef = useRef<Set<string>>(new Set());
  const resolveAttemptedRef = useRef<Set<string>>(new Set());
  const resolveInFlightRef = useRef<Set<string>>(new Set());
  const resolveAttemptCountRef = useRef<Map<string, number>>(new Map());
  const failedUrlsByTrackRef = useRef<Map<string, Set<string>>>(new Map());

  const recordFailedUrl = useCallback((trackId: string, url?: string | null) => {
    if (!trackId || !url) return;
    let set = failedUrlsByTrackRef.current.get(trackId);
    if (!set) {
      set = new Set<string>();
      failedUrlsByTrackRef.current.set(trackId, set);
    }
    set.add(url.trim());
  }, []);

  const prepareTrackSwitch = useCallback((nextTrackId: string) => {
    playRequestIdRef.current += 1;
    nativeSwitchPendingRef.current = { trackId: nextTrackId, until: Date.now() + 3500 };
    nativeLoadedTrackIdRef.current = null;
    nativeLoadedUrlRef.current = null;
    pendingYtSeekRef.current = null;
    pendingMediaSeekRef.current = null;
    seekingUntilRef.current = 0;
    audioFallbackTriedRef.current.clear();

    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {
        // ignore
      }
      hlsRef.current = null;
    }

    for (const el of [audioRef.current, plainAudioRef.current, videoRef.current]) {
      if (!el) continue;
      try {
        el.pause();
        el.currentTime = 0;
        el.volume = 1;
        el.removeAttribute('data-sonora-src');
        el.removeAttribute('data-sonora-track-id');
      } catch {
        // ignore
      }
    }

    if (ytPlayerRef.current && ytReadyRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // ignore
      }
    }
  }, []);

  const handleNext = useCallback(() => {
    if (queue.length === 0 || !currentTrack) return;
    if (repeat === 'one') {
      if (isNativeAudioActiveRef.current) {
        nativeSeekAudio(0);
        nativeResumeAudio();
      } else if (isYoutubePlayback && ytPlayerRef.current && ytReadyRef.current) {
        if (typeof ytPlayerRef.current.seekTo === 'function') ytPlayerRef.current.seekTo(0, true);
        if (typeof ytPlayerRef.current.playVideo === 'function') ytPlayerRef.current.playVideo();
      } else {
        const el = getActiveMediaElement();
        if (el) {
          el.currentTime = 0;
          el.play().catch(() => {});
        }
      }
      setCurrentTime(0);
      return;
    }
    let nextTrack: MediaItem | undefined;
    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((t) => t.id !== currentTrack.id);
      nextTrack = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      const idx = queue.findIndex((t) => t.id === currentTrack.id);
      const nextIdx = idx + 1;
      if (nextIdx < queue.length) {
        nextTrack = queue[nextIdx];
      } else if (repeat === 'all') {
        nextTrack = queue[0];
      }
    }
    if (nextTrack) {
      prepareTrackSwitch(nextTrack.id);
      setCurrentTrackId(nextTrack.id);
      setDuration(nextTrack.duration || 0);
      setIsPlaying(true);
      setCurrentTime(0);
    } else {
      setIsPlaying(false);
    }
  }, [queue, currentTrack, repeat, shuffle, isYoutubePlayback, getActiveMediaElement, prepareTrackSwitch]);

  const handlePrev = useCallback(() => {
    if (queue.length === 0 || !currentTrack) return;
    if (currentTime > 3) {
      if (isNativeAudioActiveRef.current) {
        nativeSeekAudio(0);
      } else if (isYoutubePlayback && ytPlayerRef.current && ytReadyRef.current) {
        if (typeof ytPlayerRef.current.seekTo === 'function') ytPlayerRef.current.seekTo(0, true);
      } else {
        const el = getActiveMediaElement();
        if (el) el.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    const prevTrack = queue[prevIdx];
    prepareTrackSwitch(prevTrack.id);
    setCurrentTrackId(prevTrack.id);
    setDuration(prevTrack.duration || 0);
    setIsPlaying(true);
    setCurrentTime(0);
  }, [queue, currentTrack, currentTime, isYoutubePlayback, getActiveMediaElement, prepareTrackSwitch]);

  const handleTogglePlay = useCallback(() => {
    sonoraDsp.resume();
    setIsPlaying((prev) => !prev);
  }, []);

  const handleSeek = useCallback(
    (seconds: number) => {
      const safeMax = Number.isFinite(duration) && duration > 0
        ? duration
        : currentTrack?.duration && currentTrack.duration > 0
          ? currentTrack.duration
          : Number.MAX_SAFE_INTEGER;
      const clamped = Math.max(0, Math.min(seconds, safeMax));
      seekingUntilRef.current = Date.now() + 1200;
      setCurrentTime(clamped);

      if (isNativeAudioActiveRef.current) {
        nativeSeekAudio(Math.round(clamped * 1000));
        return;
      }
      if (isYoutubePlayback) {
        if (ytPlayerRef.current && ytReadyRef.current && typeof ytPlayerRef.current.seekTo === 'function') {
          try {
            ytPlayerRef.current.seekTo(clamped, true);
            pendingYtSeekRef.current = null;
          } catch {
            pendingYtSeekRef.current = clamped;
          }
        } else {
          pendingYtSeekRef.current = clamped;
        }
        return;
      }
      const el = getActiveMediaElement();
      if (el) {
        if (el.readyState >= 1) {
          try {
            const elDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : clamped;
            el.currentTime = Math.max(0, Math.min(clamped, elDur));
            pendingMediaSeekRef.current = null;
          } catch {
            pendingMediaSeekRef.current = clamped;
          }
        } else {
          pendingMediaSeekRef.current = clamped;
        }
      }
    },
    [isYoutubePlayback, getActiveMediaElement, duration, currentTrack?.duration]
  );

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;
  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;
  const playerModeRef = useRef(playerMode);
  playerModeRef.current = playerMode;
  const tryResolveTrackStreamRef = useRef<
    ((track: MediaItem, mode: 'audio' | 'video', reqId: number, failedUrl?: string) => Promise<void>) | null
  >(null);

  // YouTube IFrame Player API controller (strictly embedded inside Sonora, never opens external YouTube app)
  useEffect(() => {
    if (!isYoutubePlayback || !currentTrack?.youtubeId) {
      if (ytPlayerRef.current && ytReadyRef.current && typeof ytPlayerRef.current.pauseVideo === 'function') {
        try {
          ytPlayerRef.current.pauseVideo();
        } catch {
          // Ignore
        }
      }
      return;
    }

    const ytId = currentTrack.youtubeId;
    const initOrLoadPlayer = () => {
      if (!window.YT?.Player || !ytContainerRef.current) return;

      if (!ytPlayerRef.current) {
        ytReadyRef.current = false;
        ytLoadedIdRef.current = ytId;
        const playerVars: Record<string, string | number> = {
          autoplay: isPlayingRef.current ? 1 : 0,
          controls: 1,
          enablejsapi: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          fs: 1,
          iv_load_policy: 3,
        };
        if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
          playerVars.origin = window.location.origin;
        }
        ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
          host: 'https://www.youtube-nocookie.com',
          videoId: ytId,
          playerVars,
          events: {
            onReady: (ev) => {
              ytReadyRef.current = true;
              try {
                const iframe = typeof ev.target.getIframe === 'function' ? ev.target.getIframe() : null;
                if (iframe) {
                  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                  iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
                }
              } catch {
                // ignore
              }
              const desiredId = ytLoadedIdRef.current;
              if (desiredId && desiredId !== ytId && typeof ev.target.loadVideoById === 'function') {
                ev.target.loadVideoById(desiredId);
              }
              if (pendingYtSeekRef.current !== null && typeof ev.target.seekTo === 'function') {
                try {
                  ev.target.seekTo(pendingYtSeekRef.current, true);
                } catch {
                  // ignore
                }
                pendingYtSeekRef.current = null;
              }
              if (isPlayingRef.current && typeof ev.target.playVideo === 'function') {
                ev.target.playVideo();
              } else if (!isPlayingRef.current && typeof ev.target.pauseVideo === 'function') {
                ev.target.pauseVideo();
              }
              const dur = typeof ev.target.getDuration === 'function' ? ev.target.getDuration() : 0;
              if (dur > 0) setDuration(dur);
            },
            onStateChange: (ev) => {
              // 0 = ended, 1 = playing, 2 = paused
              if (ev.data === 1) setIsPlaying(true);
              if (ev.data === 2) setIsPlaying(false);
              if (ev.data === 0) handleNextRef.current();
            },
            onError: () => {
              // If YouTube embed fails (e.g. Error 100/101/150/153 on APK), automatically resolve direct MP4/audio inside Sonora!
              const tr = currentTrackRef.current;
              if (tr && tryResolveTrackStreamRef.current) {
                tryResolveTrackStreamRef.current(
                  tr,
                  playerModeRef.current === 'video' ? 'video' : 'audio',
                  playRequestIdRef.current
                );
              }
            },
          },
        });
      } else {
        const player = ytPlayerRef.current;
        if (!ytReadyRef.current) {
          ytLoadedIdRef.current = ytId;
          return;
        }
        if (ytLoadedIdRef.current !== ytId && typeof player.loadVideoById === 'function') {
          ytLoadedIdRef.current = ytId;
          player.loadVideoById(ytId);
        }
        if (pendingYtSeekRef.current !== null && typeof player.seekTo === 'function') {
          try {
            player.seekTo(pendingYtSeekRef.current, true);
          } catch {
            // ignore
          }
          pendingYtSeekRef.current = null;
        }
        if (isPlaying) {
          if (typeof player.playVideo === 'function') player.playVideo();
        } else {
          if (typeof player.pauseVideo === 'function') player.pauseVideo();
        }
      }
    };

    if (window.YT?.Player) {
      initOrLoadPlayer();
    } else {
      window.onYouTubeIframeAPIReady = initOrLoadPlayer;
      if (!document.getElementById('sonora-yt-api')) {
        const script = document.createElement('script');
        script.id = 'sonora-yt-api';
        script.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(script);
      }
    }
  }, [isYoutubePlayback, currentTrack?.youtubeId, isPlaying]);

  // Poll YouTube time & duration when active
  useEffect(() => {
    if (!isYoutubePlayback) return;
    const timer = setInterval(() => {
      const player = ytPlayerRef.current;
      if (!player || typeof player.getCurrentTime !== 'function') return;
      const t = player.getCurrentTime();
      const d = player.getDuration();
      if (Number.isFinite(t) && Date.now() >= seekingUntilRef.current) setCurrentTime(t);
      if (Number.isFinite(d) && d > 0) setDuration(d);
    }, 450);
    return () => clearInterval(timer);
  }, [isYoutubePlayback]);

  // Sync queue into native Android background service so Next/Prev/Auto-Advance work with screen off
  useEffect(() => {
    if (!hasNativeMediaEngine()) return;
    const playable = queue
      .map((t) => {
        const raw = resolvePlayableUrl(t.audioUrl || t.videoUrl || '');
        if (!raw || raw.startsWith('blob:') || raw.startsWith('/api/')) return null;
        return {
          id: t.id,
          url: raw,
          title: t.title,
          artist: t.artist,
          album: t.album,
          coverUrl: t.coverUrl,
          isFavorite: Boolean(t.isFavorite),
          durationMs: Math.round((t.duration || 0) * 1000),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const idx = playable.findIndex((x) => x.id === currentTrack?.id);
    nativeSetQueue(playable, idx);
  }, [queue, currentTrack?.id]);

  // Apply EQ changes independently without ever reloading or interrupting active playback
  useEffect(() => {
    sonoraDsp.applySettings(eqSettings);
  }, [eqSettings]);

  // Helper to resolve a missing or broken stream URL on demand
  const eqSettingsRef = useRef(eqSettings);
  eqSettingsRef.current = eqSettings;

  const tryResolveTrackStream = useCallback(
    async (track: MediaItem, mode: 'audio' | 'video', reqId: number, failedUrl?: string) => {
      const key = `${track.id}:${mode}`;
      if (failedUrl) recordFailedUrl(track.id, failedUrl);
      if (resolveInFlightRef.current.has(key)) return;
      const attempts = resolveAttemptCountRef.current.get(key) || 0;
      if (attempts >= 3) {
        resolveAttemptedRef.current.add(key);
        return;
      }
      resolveInFlightRef.current.add(key);
      resolveAttemptCountRef.current.set(key, attempts + 1);
      if (attempts + 1 >= 3) resolveAttemptedRef.current.add(key);

      try {
        const excludeUrls = Array.from(failedUrlsByTrackRef.current.get(track.id) || []);
        const resolved = await resolveFullMediaForTrack({
          youtubeId: track.youtubeId,
          title: track.title,
          artist: track.artist,
          sourceUrl: track.sourceUrl || track.audioUrl,
          mode,
          expectedDuration: track.duration,
          excludeUrls,
        });
        if (reqId !== playRequestIdRef.current) return;
        if (!resolved.url) {
          resolveAttemptedRef.current.add(key);
          showToast(`No se pudo cargar "${track.title}"`);
          return;
        }
        const safeUrl =
          isLocalWebviewWithoutBackend() || /saavncdn\.com/i.test(resolved.url)
            ? resolved.url
            : resolved.url.startsWith('/api/proxy')
              ? resolved.url
              : `/api/proxy?url=${encodeURIComponent(resolved.url)}`;

        // Guard against endless loops if resolver hands back a URL already marked as broken
        const failedSet = failedUrlsByTrackRef.current.get(track.id);
        if (failedSet && (failedSet.has(resolved.url) || failedSet.has(safeUrl))) {
          resolveAttemptedRef.current.add(key);
          showToast(`No se pudo reproducir "${track.title}"`);
          return;
        }

        const patchTrack = (t: MediaItem): MediaItem =>
          t.id === track.id
            ? {
                ...t,
                audioUrl: mode === 'audio' ? safeUrl : t.audioUrl || safeUrl,
                videoUrl: mode === 'video' ? safeUrl : t.videoUrl,
                sourceUrl: t.sourceUrl || resolved.url,
                isFullTrack: true,
              }
            : t;

        setTracks((prev) => prev.map(patchTrack));
        setQueue((prev) => prev.map(patchTrack));
        setTrendingTracks((prev) => prev.map(patchTrack));
      } catch {
        if (reqId === playRequestIdRef.current) {
          showToast(`Error al reproducir "${track.title}"`);
        }
      } finally {
        resolveInFlightRef.current.delete(key);
      }
    },
    [showToast, recordFailedUrl]
  );
  tryResolveTrackStreamRef.current = tryResolveTrackStream;

  // Load Native Android MediaPlayer (background audio) OR HTML5 Audio/Video + HLS.js
  useEffect(() => {
    const audioEl = audioRef.current;
    const plainEl = plainAudioRef.current;
    const videoEl = videoRef.current;
    const reqId = playRequestIdRef.current;

    if (isYoutubePlayback) {
      isNativeAudioActiveRef.current = false;
      audioEl?.pause();
      plainEl?.pause();
      videoEl?.pause();
      nativeStopAudio();
      return;
    }

    if (!currentTrack) return;

    const useRealVideoEl = Boolean(playerMode === 'video' && currentTrack.videoUrl && fullPlayerOpen);
    const rawSrc = useRealVideoEl
      ? currentTrack.videoUrl!
      : currentTrack.audioUrl || currentTrack.videoUrl || '';
    const src = resolvePlayableUrl(rawSrc);

    if (!src) {
      if (isPlaying) {
        tryResolveTrackStream(currentTrack, useRealVideoEl ? 'video' : 'audio', reqId);
      }
      return;
    }

    // On Android APK: play audio streams & downloaded files NATIVELY inside SonoraMediaService!
    // Continues playing reliably outside the app & screen off with a real advancing notification timer.
    const canUseNative =
      hasNativeMediaEngine() &&
      !useRealVideoEl &&
      !currentTrack.isHls &&
      (/^(https?|content|file):\/\//i.test(src));

    if (canUseNative) {
      audioEl?.pause();
      plainEl?.pause();
      videoEl?.pause();
      isNativeAudioActiveRef.current = true;

      const trackChanged =
        nativeLoadedTrackIdRef.current !== currentTrack.id ||
        nativeLoadedUrlRef.current !== src;

      if (isPlaying) {
        if (trackChanged) {
          nativeLoadedTrackIdRef.current = currentTrack.id;
          nativeLoadedUrlRef.current = src;
          nativeSwitchPendingRef.current = { trackId: currentTrack.id, until: Date.now() + 3500 };
          nativePlayAudio({
            trackId: currentTrack.id,
            url: src,
            title: currentTrack.title,
            artist: currentTrack.artist,
            album: currentTrack.album,
            coverUrl: currentTrack.coverUrl,
            isFavorite: Boolean(currentTrack.isFavorite),
            startMs: 0,
            durationMs: Math.round((currentTrack.duration || 0) * 1000),
          });
        } else {
          nativeResumeAudio();
        }
      } else if (!trackChanged) {
        nativePauseAudio();
      }
      return;
    }

    // Standard Web / HTML5 Video playback path
    if (isNativeAudioActiveRef.current) {
      isNativeAudioActiveRef.current = false;
      nativeLoadedTrackIdRef.current = null;
      nativeLoadedUrlRef.current = null;
      nativeStopAudio();
    }

    // Pick the exact right media element:
    // - audioRef (crossOrigin="anonymous" + Web Audio 10-band EQ) ONLY for confirmed CORS-open streams
    // - plainAudioRef (NO crossOrigin, NEVER attached to AudioContext) for all other external hosts
    // This completely prevents permanent CORS poisoning / silence across tracks!
    const usePlainAudio = !useRealVideoEl && activeAudioKind === 'plain-audio';
    const activeEl: HTMLMediaElement | null = useRealVideoEl
      ? videoEl
      : usePlainAudio
        ? plainEl
        : audioEl;
    for (const other of [audioEl, plainEl, videoEl]) {
      if (other && other !== activeEl) {
        try {
          other.pause();
        } catch {
          // ignore
        }
      }
    }
    if (!activeEl) return;

    const loadedTrackId = activeEl.getAttribute('data-sonora-track-id');
    const needsLoad =
      activeEl.getAttribute('data-sonora-src') !== src || loadedTrackId !== currentTrack.id;

    if (needsLoad) {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }

      // Immediately halt and reset the previous stream so track switching is instant
      try {
        suppressExternalPauseUntilRef.current = Date.now() + 500;
        activeEl.pause();
        activeEl.currentTime = 0;
        activeEl.volume = 1;
      } catch {
        // ignore
      }

      activeEl.setAttribute('data-sonora-src', src);
      activeEl.setAttribute('data-sonora-track-id', currentTrack.id);
      activeEl.preload = 'auto';

      // NEVER set crossOrigin on plainAudioRef, and NEVER check sonoraDsp.isAttached() here
      if (!usePlainAudio && isCorsOpenAudioUrl(src)) {
        activeEl.crossOrigin = 'anonymous';
      } else {
        activeEl.removeAttribute('crossorigin');
      }

      if (currentTrack.isHls && Hls.isSupported()) {
        const hls = new Hls();
        hls.loadSource(src);
        hls.attachMedia(activeEl);
        hlsRef.current = hls;
      } else {
        activeEl.src = src;
        try {
          activeEl.load();
        } catch {
          // ignore
        }
      }
    }

    if (isPlaying) {
      if (!usePlainAudio && activeEl.crossOrigin === 'anonymous') {
        sonoraDsp.resume();
        if (sonoraDsp.attachElement(activeEl)) {
          sonoraDsp.applySettings(eqSettingsRef.current);
        }
      }
      const playPromise = activeEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => {
          if (err && err.name === 'AbortError') return;
          // Retry once when browser finishes buffering initial bytes
          const retryPlay = () => {
            if (isPlayingRef.current && reqId === playRequestIdRef.current) {
              activeEl.play().catch(() => {});
            }
          };
          activeEl.addEventListener('canplay', retryPlay, { once: true });
        });
      }
    } else {
      suppressExternalPauseUntilRef.current = Date.now() + 400;
      activeEl.pause();
    }
  }, [currentTrack, isYoutubePlayback, activeAudioKind, playerMode, fullPlayerOpen, isPlaying, tryResolveTrackStream]);

  // Wire HTML5 media events + Crossfade + automatic stream recovery
  useEffect(() => {
    const activeEl = getActiveMediaElement();
    if (!activeEl) return;

    const onTimeUpdate = () => {
      const t = activeEl.currentTime || 0;
      const d = activeEl.duration || currentTrack?.duration || 0;
      if (Date.now() >= seekingUntilRef.current) {
        setCurrentTime(t);
      }
      if (Number.isFinite(d) && d > 0) setDuration(d);

      if (eqSettings.crossfadeSeconds > 0 && d > eqSettings.crossfadeSeconds + 2) {
        const remaining = d - t;
        if (remaining <= eqSettings.crossfadeSeconds && remaining > 0) {
          activeEl.volume = Math.max(0.15, remaining / eqSettings.crossfadeSeconds);
        } else if (activeEl.volume !== 1) {
          activeEl.volume = 1;
        }
      }

      if ('mediaSession' in navigator && Number.isFinite(d) && d > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: d,
            playbackRate: activeEl.playbackRate || 1,
            position: Math.min(t, d),
          });
        } catch {
          // Ignore
        }
      }
    };

    const onPlaying = () => {
      if (activeAudioKind === 'cors-audio' && activeEl.crossOrigin === 'anonymous') {
        sonoraDsp.resume();
        if (sonoraDsp.attachElement(activeEl)) {
          sonoraDsp.applySettings(eqSettingsRef.current);
        }
      }
    };

    const onError = () => {
      if (!currentTrack || !isPlayingRef.current) return;
      const failingSrc = activeEl.getAttribute('data-sonora-src') || activeEl.src || '';
      const attemptKey = `${currentTrack.id}:${activeAudioKind}:${failingSrc}`;
      if (audioFallbackTriedRef.current.has(attemptKey)) return;
      audioFallbackTriedRef.current.add(attemptKey);

      // Step 1: If the CORS-attached audio element failed on an external stream, immediately retry on plainAudioRef (zero CORS/AudioContext restrictions)
      if (
        activeAudioKind === 'cors-audio' &&
        /^https?:\/\//i.test(failingSrc) &&
        plainFallbackKey !== `${currentTrack.id}:${failingSrc}`
      ) {
        setPlainFallbackKey(`${currentTrack.id}:${failingSrc}`);
        return;
      }

      // Step 2: Try proxying a direct external stream once on Web preview before re-resolving
      if (
        /^https?:\/\//i.test(failingSrc) &&
        !isLocalWebviewWithoutBackend() &&
        !failingSrc.startsWith('/api/proxy')
      ) {
        const proxyUrl = `/api/proxy?url=${encodeURIComponent(failingSrc)}`;
        if (!audioFallbackTriedRef.current.has(`${currentTrack.id}:proxy:${proxyUrl}`)) {
          audioFallbackTriedRef.current.add(`${currentTrack.id}:proxy:${proxyUrl}`);
          const isVideoMode = playerMode === 'video' && Boolean(currentTrack.videoUrl);
          const patchProxy = (t: MediaItem): MediaItem =>
            t.id === currentTrack.id
              ? {
                  ...t,
                  audioUrl: isVideoMode ? t.audioUrl : proxyUrl,
                  videoUrl: isVideoMode ? proxyUrl : t.videoUrl,
                }
              : t;
          setPlainFallbackKey('');
          setTracks((prev) => prev.map(patchProxy));
          setQueue((prev) => prev.map(patchProxy));
          setTrendingTracks((prev) => prev.map(patchProxy));
          return;
        }
      }

      // Step 3: Record the failing URL (and unwrapped proxy source) and resolve a brand-new working full track
      recordFailedUrl(currentTrack.id, failingSrc);
      if (failingSrc.startsWith('/api/proxy?url=')) {
        try {
          recordFailedUrl(currentTrack.id, decodeURIComponent(failingSrc.replace('/api/proxy?url=', '')));
        } catch {
          // ignore
        }
      }
      tryResolveTrackStream(
        currentTrack,
        playerMode === 'video' && currentTrack.videoUrl ? 'video' : 'audio',
        playRequestIdRef.current,
        failingSrc
      );
    };

    const onEnded = () => {
      activeEl.volume = 1;
      handleNext();
    };

    // Stall watchdog: recover automatically if a stream freezes mid-playback without firing error
    let stallTimer: number | null = null;
    const clearStallTimer = () => {
      if (stallTimer !== null) {
        window.clearTimeout(stallTimer);
        stallTimer = null;
      }
    };
    const onStallOrWaiting = () => {
      if (!isPlayingRef.current || !currentTrack) return;
      clearStallTimer();
      const capturedReq = playRequestIdRef.current;
      stallTimer = window.setTimeout(() => {
        if (!isPlayingRef.current || capturedReq !== playRequestIdRef.current) return;
        if (activeEl.readyState < 3 && !activeEl.paused) {
          onError();
        }
      }, 9000);
    };

    const applyPendingSeek = () => {
      if (pendingMediaSeekRef.current === null) return;
      if (activeEl.readyState >= 1) {
        const targetSec = pendingMediaSeekRef.current;
        pendingMediaSeekRef.current = null;
        try {
          const elDur = Number.isFinite(activeEl.duration) && activeEl.duration > 0 ? activeEl.duration : targetSec;
          activeEl.currentTime = Math.max(0, Math.min(targetSec, elDur));
        } catch {
          // ignore
        }
      }
    };

    const onPause = () => {
      clearStallTimer();
      // If Android/browser paused audio externally (e.g. another app started playing), stay paused until user resumes
      if (
        isPlayingRef.current &&
        !isNativeAudioActiveRef.current &&
        !activeEl.ended &&
        Date.now() >= suppressExternalPauseUntilRef.current &&
        Date.now() >= seekingUntilRef.current
      ) {
        isPlayingRef.current = false;
        setIsPlaying(false);
      }
    };

    activeEl.addEventListener('timeupdate', onTimeUpdate);
    activeEl.addEventListener('loadedmetadata', onTimeUpdate);
    activeEl.addEventListener('loadedmetadata', applyPendingSeek);
    activeEl.addEventListener('canplay', applyPendingSeek);
    activeEl.addEventListener('playing', onPlaying);
    activeEl.addEventListener('playing', clearStallTimer);
    activeEl.addEventListener('canplay', clearStallTimer);
    activeEl.addEventListener('pause', onPause);
    activeEl.addEventListener('stalled', onStallOrWaiting);
    activeEl.addEventListener('waiting', onStallOrWaiting);
    activeEl.addEventListener('error', onError);
    activeEl.addEventListener('ended', onEnded);

    return () => {
      clearStallTimer();
      activeEl.removeEventListener('timeupdate', onTimeUpdate);
      activeEl.removeEventListener('loadedmetadata', onTimeUpdate);
      activeEl.removeEventListener('loadedmetadata', applyPendingSeek);
      activeEl.removeEventListener('canplay', applyPendingSeek);
      activeEl.removeEventListener('playing', onPlaying);
      activeEl.removeEventListener('playing', clearStallTimer);
      activeEl.removeEventListener('canplay', clearStallTimer);
      activeEl.removeEventListener('pause', onPause);
      activeEl.removeEventListener('stalled', onStallOrWaiting);
      activeEl.removeEventListener('waiting', onStallOrWaiting);
      activeEl.removeEventListener('error', onError);
      activeEl.removeEventListener('ended', onEnded);
    };
  }, [getActiveMediaElement, activeAudioKind, plainFallbackKey, currentTrack, eqSettings.crossfadeSeconds, handleNext, playerMode, tryResolveTrackStream, recordFailedUrl]);

  // Media Session API (Lock screen, Bluetooth & phone headset controls)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      artwork: [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }],
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => setIsPlaying(true)],
      ['pause', () => setIsPlaying(false)],
      ['stop', () => setIsPlaying(false)],
      ['previoustrack', handlePrev],
      ['nexttrack', handleNext],
      ['seekto', (details) => { if (details.seekTime != null) handleSeek(details.seekTime); }],
      ['seekbackward', (details) => handleSeek(Math.max(0, currentTime - (details.seekOffset || 10)))],
      ['seekforward', (details) => handleSeek(Math.min(duration, currentTime + (details.seekOffset || 10)))],
    ];

    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Unsupported action
      }
    }
  }, [currentTrack, isPlaying, handlePrev, handleNext, handleSeek, currentTime, duration]);

  // Native Android lockscreen & notification shade media control card (metadata fallback for Video/YouTube)
  // NEVER start the foreground service cold on launch before the user plays something!
  const nativeNotifThrottleRef = useRef<number>(0);
  useEffect(() => {
    if (isPlaying) hasUserPlayedRef.current = true;
    if (!currentTrack || !isNativeAndroid() || isNativeAudioActiveRef.current) return;
    if (!hasUserPlayedRef.current) return;
    const now = Date.now();
    if (isPlaying && now - nativeNotifThrottleRef.current < 900) return;
    nativeNotifThrottleRef.current = now;
    nativeUpdateMediaNotification({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      coverUrl: currentTrack.coverUrl,
      isPlaying,
      isFavorite: Boolean(currentTrack.isFavorite),
      positionMs: Math.max(0, Math.round(currentTime * 1000)),
      durationMs: Math.max(0, Math.round((duration || currentTrack.duration || 0) * 1000)),
    });
  }, [currentTrack, isPlaying, Math.floor(currentTime), duration]);

  const handleToggleFavoriteRef = useRef<(id: string) => void>(() => {});
  const handlePrevRef = useRef(handlePrev);
  handlePrevRef.current = handlePrev;
  const handleSeekRef = useRef(handleSeek);
  handleSeekRef.current = handleSeek;
  const currentTrackIdRef = useRef(currentTrack?.id);
  currentTrackIdRef.current = currentTrack?.id;
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const queueRef = useRef(queue);
  queueRef.current = queue;

  // Keep notification favorite icon in sync when toggled inside the app during native audio playback
  useEffect(() => {
    if (!currentTrack || !isNativeAndroid() || !isNativeAudioActiveRef.current) return;
    nativeUpdateMediaNotification({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      coverUrl: currentTrack.coverUrl,
      isPlaying,
      isFavorite: Boolean(currentTrack.isFavorite),
      positionMs: Math.max(0, Math.round(currentTime * 1000)),
      durationMs: Math.max(0, Math.round((duration || currentTrack.duration || 0) * 1000)),
    });
  }, [currentTrack?.id, currentTrack?.isFavorite]);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    const syncNativeTrackRefs = (trackId: string) => {
      nativeLoadedTrackIdRef.current = trackId;
      const found =
        queueRef.current.find((t) => t.id === trackId) ||
        tracksRef.current.find((t) => t.id === trackId);
      if (found) {
        const resolved = resolvePlayableUrl(found.audioUrl || found.videoUrl || '');
        if (resolved) nativeLoadedUrlRef.current = resolved;
      }
    };

    const offAction = onNativeMediaAction((ev) => {
      const pending = nativeSwitchPendingRef.current;
      // Only discard stale automatic next/prev emissions; NEVER drop explicit user controls (play/pause/seek/favorite/close)
      if (
        (ev.action === 'next' || ev.action === 'prev') &&
        pending &&
        Date.now() < pending.until &&
        ev.trackId &&
        ev.trackId !== pending.trackId
      ) {
        return;
      }
      if (ev.action === 'play') {
        isPlayingRef.current = true;
        setIsPlaying(true);
      } else if (ev.action === 'pause') {
        isPlayingRef.current = false;
        setIsPlaying(false);
      } else if (ev.action === 'next') {
        if (ev.trackId && ev.trackId !== currentTrackIdRef.current) {
          syncNativeTrackRefs(ev.trackId);
          setCurrentTrackId(ev.trackId);
          setCurrentTime(0);
          setIsPlaying(true);
        } else {
          handleNextRef.current();
        }
      } else if (ev.action === 'prev') {
        if (ev.trackId && ev.trackId !== currentTrackIdRef.current) {
          syncNativeTrackRefs(ev.trackId);
          setCurrentTrackId(ev.trackId);
          setCurrentTime(0);
          setIsPlaying(true);
        } else {
          handlePrevRef.current();
        }
      } else if (ev.action === 'seek' && typeof ev.positionMs === 'number') {
        const nextSec = Math.max(0, ev.positionMs / 1000);
        seekingUntilRef.current = Date.now() + 900;
        setCurrentTime(nextSec);
        if (!isNativeAudioActiveRef.current) {
          handleSeekRef.current(nextSec);
        }
      } else if (ev.action === 'favorite' && currentTrackIdRef.current) {
        handleToggleFavoriteRef.current(currentTrackIdRef.current);
      } else if (ev.action === 'close') {
        setIsPlaying(false);
        isNativeAudioActiveRef.current = false;
        nativeLoadedTrackIdRef.current = null;
        nativeLoadedUrlRef.current = null;
        nativeSwitchPendingRef.current = null;
        nativeHideMediaNotification();
      }
    });

    const offTick = onNativePlaybackTick((tick) => {
      if (!isNativeAudioActiveRef.current) return;
      const pending = nativeSwitchPendingRef.current;
      if (pending && Date.now() < pending.until) {
        // Ignore stale ticks emitted by the previous song while switching tracks
        if (tick.trackId && tick.trackId !== pending.trackId) {
          return;
        }
        if (tick.trackId === pending.trackId) {
          nativeSwitchPendingRef.current = null;
        }
      } else if (pending && Date.now() >= pending.until) {
        nativeSwitchPendingRef.current = null;
      }

      if (tick.trackId && tick.trackId !== currentTrackIdRef.current) {
        syncNativeTrackRefs(tick.trackId);
        setCurrentTrackId(tick.trackId);
      }
      if (Number.isFinite(tick.positionMs) && Date.now() >= seekingUntilRef.current) {
        setCurrentTime(Math.max(0, tick.positionMs / 1000));
      }
      if (Number.isFinite(tick.durationMs) && tick.durationMs > 0) setDuration(tick.durationMs / 1000);
      setIsPlaying(Boolean(tick.isPlaying));

      // Keep browser/Bluetooth MediaSession progress bar in sync during native audio playback
      if ('mediaSession' in navigator && Number.isFinite(tick.durationMs) && tick.durationMs > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: tick.durationMs / 1000,
            playbackRate: tick.isPlaying ? 1 : 0,
            position: Math.min(Math.max(0, tick.positionMs / 1000), tick.durationMs / 1000),
          });
        } catch {
          // Ignore
        }
      }

      // Self-heal expired/broken URLs reported by Android MediaPlayer so playback never stalls
      if (tick.error && tick.trackId) {
        const brokenTrack =
          queueRef.current.find((t) => t.id === tick.trackId) ||
          tracksRef.current.find((t) => t.id === tick.trackId);
        if (brokenTrack) {
          const failedUrl = nativeLoadedUrlRef.current || resolvePlayableUrl(brokenTrack.audioUrl || brokenTrack.videoUrl || '');
          nativeLoadedTrackIdRef.current = null;
          nativeLoadedUrlRef.current = null;
          const tryKey = `${brokenTrack.id}:audio`;
          if (!resolveAttemptedRef.current.has(tryKey) && (resolveAttemptCountRef.current.get(tryKey) || 0) < 3) {
            tryResolveTrackStream(brokenTrack, 'audio', playRequestIdRef.current, failedUrl);
          } else {
            showToast(`No se pudo cargar "${brokenTrack.title}". Elige otra canción.`);
          }
        }
      }

      // Ensure auto-advance always happens even if native queue didn't contain the next track (e.g. blob/repeat mode)
      if (tick.ended) {
        const endedTrackId = tick.trackId || currentTrackIdRef.current;
        if (!hasNativeMediaEngine()) {
          handleNextRef.current();
        } else {
          window.setTimeout(() => {
            if (currentTrackIdRef.current === endedTrackId && !isPlayingRef.current) {
              handleNextRef.current();
            }
          }, 700);
        }
      }
    });

    const offDownload = onNativeDownloadProgress((ev) => {
      setDownloadTasks((prev) =>
        prev.map((t) => {
          if (t.id !== ev.taskId) return t;
          if (ev.status === 'downloading') {
            return {
              ...t,
              status: 'downloading',
              downloadedBytes: ev.downloadedBytes,
              totalBytes: ev.totalBytes > 0 ? ev.totalBytes : t.totalBytes,
              progress: ev.progress,
              speedBytesPerSec: ev.speedBytesPerSec,
            };
          }
          if (ev.status === 'completed') {
            nativeTaskStateRef.current.delete(ev.taskId);
            downloadFailedUrlsRef.current.delete(ev.taskId);
            const localUri = ev.localUri || '';
            if (localUri) {
              setTracks((prevTracks) => {
                const exists = prevTracks.some((tr) => tr.id === t.mediaId);
                if (exists) {
                  return prevTracks.map((tr) =>
                    tr.id === t.mediaId
                      ? {
                          ...tr,
                          isDownloaded: true,
                          isFullTrack: true,
                          sizeBytes: ev.downloadedBytes || tr.sizeBytes,
                          audioUrl: t.mode === 'audio' ? localUri : tr.audioUrl || localUri,
                          videoUrl: t.mode === 'video' ? localUri : tr.videoUrl,
                          hasVideo: tr.hasVideo || t.mode === 'video',
                          sourceUrl: localUri,
                        }
                      : tr
                  );
                }
                return [
                  {
                    id: t.mediaId,
                    title: t.title,
                    artist: t.artist,
                    album: 'Descargas',
                    year: new Date().getFullYear(),
                    duration: 0,
                    genre: t.mode === 'video' ? 'Video descargado' : 'Audio descargado',
                    coverUrl: t.coverUrl,
                    accentColor: '#1DB954',
                    audioUrl: localUri,
                    videoUrl: t.mode === 'video' ? localUri : undefined,
                    hasVideo: t.mode === 'video',
                    format: `${t.formatLabel} ${t.qualityLabel}`,
                    sizeBytes: ev.downloadedBytes,
                    isDownloaded: true,
                    isFullTrack: true,
                    sourceUrl: localUri,
                    addedAt: Date.now(),
                  },
                  ...prevTracks,
                ];
              });
            }
            setNotifications((prevNotifs) => [
              {
                id: `dl-ok-${Date.now()}`,
                title: 'Descarga completa',
                detail: `${t.title} guardada sin conexión en ${ev.displayPath || 'Sonora'}.`,
                timestamp: Date.now(),
                read: false,
              },
              ...prevNotifs,
            ]);
            return {
              ...t,
              status: 'completed',
              progress: 100,
              downloadedBytes: ev.downloadedBytes,
              totalBytes: ev.totalBytes > 0 ? ev.totalBytes : ev.downloadedBytes,
            };
          }
          if (ev.status === 'canceled') {
            nativeTaskStateRef.current.delete(ev.taskId);
            return { ...t, status: 'paused' };
          }
          // Automatic multi-source retry inside Android APK before reporting an error
          const activeNative = nativeTaskStateRef.current.get(ev.taskId);
          if (activeNative) {
            const failedSet = downloadFailedUrlsRef.current.get(ev.taskId) || new Set<string>();
            if (activeNative.currentUrl) failedSet.add(activeNative.currentUrl);
            downloadFailedUrlsRef.current.set(ev.taskId, failedSet);
            nativeTaskStateRef.current.delete(ev.taskId);
            if (failedSet.size < 4 && startTaskDownloadRef.current) {
              const retryTask = activeNative.task;
              window.setTimeout(() => {
                startTaskDownloadRef.current?.(retryTask, true);
              }, 250);
              return {
                ...t,
                status: 'downloading',
                errorMessage: undefined,
                progress: Math.min(t.progress, 5),
              };
            }
          }
          return {
            ...t,
            status: 'error',
            errorMessage: ev.error || 'No se pudo completar la descarga.',
          };
        })
      );
    });

    return () => {
      offAction();
      offTick();
      offDownload();
    };
  }, []);

  // Universal Android Back button (3-button nav) + edge-swipe back gesture handler (APK + Chrome/Web)
  const backStateRef = useRef({
    editingTrack: null as MediaItem | null,
    downloadTarget: null as DownloadSheetTarget | null,
    settingsOpen: false,
    eqOpen: false,
    fullPlayerOpen: false,
    detailTrack: null as MediaItem | null,
    searchOverlayOpen: false,
    activeTab: 'home' as TabId,
    isPlaying: false,
  });
  backStateRef.current = {
    editingTrack,
    downloadTarget,
    settingsOpen,
    eqOpen,
    fullPlayerOpen,
    detailTrack,
    searchOverlayOpen,
    activeTab,
    isPlaying,
  };
  const lastBackExitAttemptRef = useRef<number>(0);
  const historyGuardPushedRef = useRef<boolean>(false);

  const handleUniversalBack = useCallback((): boolean => {
    const s = backStateRef.current;
    if (s.editingTrack) {
      setEditingTrack(null);
      return true;
    }
    if (s.downloadTarget) {
      setDownloadTarget(null);
      return true;
    }
    if (s.settingsOpen) {
      setSettingsOpen(false);
      return true;
    }
    if (s.eqOpen) {
      setEqOpen(false);
      return true;
    }
    if (s.fullPlayerOpen) {
      setFullPlayerOpen(false);
      setFullPlayerOpenLyrics(false);
      return true;
    }
    if (s.detailTrack) {
      setDetailTrack(null);
      return true;
    }
    if (s.searchOverlayOpen) {
      setSearchOverlayOpen(false);
      return true;
    }
    if (s.activeTab !== 'home') {
      setActiveTab('home');
      return true;
    }
    return false;
  }, []);

  const hasBackLayer = Boolean(
    editingTrack ||
      downloadTarget ||
      settingsOpen ||
      eqOpen ||
      fullPlayerOpen ||
      detailTrack ||
      searchOverlayOpen ||
      activeTab !== 'home'
  );

  // Keep a single guard history entry while inside an overlay/tab (for Chrome & edge-swipe gesture nav)
  useEffect(() => {
    if (isNativeAndroid()) return;
    if (hasBackLayer && !historyGuardPushedRef.current) {
      try {
        window.history.pushState({ sonoraLayer: true }, '', window.location.href);
        historyGuardPushedRef.current = true;
      } catch {
        // ignore
      }
    }
  }, [hasBackLayer]);

  useEffect(() => {
    if (isNativeAndroid()) {
      const offBack = onNativeBackPressed(() => {
        const handled = handleUniversalBack();
        if (handled) {
          lastBackExitAttemptRef.current = 0;
          return;
        }
        const now = Date.now();
        if (now - lastBackExitAttemptRef.current < 2200) {
          lastBackExitAttemptRef.current = 0;
          nativeMoveToBackground();
        } else {
          lastBackExitAttemptRef.current = now;
          showToast(
            backStateRef.current.isPlaying
              ? 'Presiona atrás otra vez para minimizar (la música sigue sonando)'
              : 'Presiona atrás otra vez para salir'
          );
        }
      });
      return () => {
        offBack();
      };
    }

    const onPopState = () => {
      const handled = handleUniversalBack();
      if (handled) {
        lastBackExitAttemptRef.current = 0;
        const s = backStateRef.current;
        const stillHasAnotherLayer = Boolean(
          (s.editingTrack ? 1 : 0) +
            (s.downloadTarget ? 1 : 0) +
            (s.settingsOpen ? 1 : 0) +
            (s.eqOpen ? 1 : 0) +
            (s.fullPlayerOpen ? 1 : 0) +
            (s.detailTrack ? 1 : 0) +
            (s.searchOverlayOpen ? 1 : 0) +
            (s.activeTab !== 'home' ? 1 : 0) >
            1
        );
        if (stillHasAnotherLayer) {
          try {
            window.history.pushState({ sonoraLayer: true }, '', window.location.href);
            historyGuardPushedRef.current = true;
          } catch {
            historyGuardPushedRef.current = false;
          }
        } else {
          historyGuardPushedRef.current = false;
        }
        return;
      }
      historyGuardPushedRef.current = false;
    };

    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [handleUniversalBack, showToast]);

  const handlePlayTrack = useCallback((track: MediaItem, mode: 'audio' | 'video' = 'audio') => {
    hasUserPlayedRef.current = true;
    sonoraDsp.resume();
    resolveAttemptedRef.current.delete(`${track.id}:${mode}`);
    resolveAttemptCountRef.current.delete(`${track.id}:${mode}`);
    failedUrlsByTrackRef.current.delete(track.id);
    setPlainFallbackKey('');
    prepareTrackSwitch(track.id);
    setTracks((prev) =>
      prev.some((t) => t.id === track.id)
        ? prev.map((t) => (t.id === track.id ? { ...t, lastPlayedAt: Date.now() } : t))
        : [{ ...track, lastPlayedAt: Date.now() }, ...prev]
    );
    setQueue((prev) => (prev.some((q) => q.id === track.id) ? prev : [track, ...prev]));
    setCurrentTrackId(track.id);
    setPlayerMode(mode);
    setCurrentTime(0);
    setDuration(track.duration || 0);
    setIsPlaying(true);
    if (mode === 'video') {
      setFullPlayerOpen(true);
    }
  }, [prepareTrackSwitch]);

  const handlePlayPlaylist = useCallback(
    (playlist: Playlist) => {
      const playlistTracks = playlist.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is MediaItem => Boolean(t));
      if (playlistTracks.length === 0) return;
      setQueue(playlistTracks);
      handlePlayTrack(playlistTracks[0], 'audio');
    },
    [tracks, handlePlayTrack]
  );

  const handleToggleFavorite = useCallback((id: string) => {
    setTracks((prev) => {
      if (prev.some((t) => t.id === id)) {
        return prev.map((t) => (t.id === id ? { ...t, isFavorite: !t.isFavorite } : t));
      }
      const fromTrending = queueRef.current.find((t) => t.id === id);
      if (fromTrending) {
        return [{ ...fromTrending, isFavorite: true }, ...prev];
      }
      return prev;
    });
  }, []);
  handleToggleFavoriteRef.current = handleToggleFavorite;

  const handleSaveMetadata = useCallback((updated: MediaItem) => {
    setTracks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setQueue((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  }, []);

  const handleImportLocalFiles = useCallback(
    async (files: FileList) => {
      const imported: MediaItem[] = [];
      for (const file of Array.from(files)) {
        const isVideo = file.type.startsWith('video/') || /\.(mp4|mkv|webm|mov)$/i.test(file.name);
        const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const blobUrl = URL.createObjectURL(file);

        const detectedDuration = await new Promise<number>((resolve) => {
          const probe = document.createElement(isVideo ? 'video' : 'audio');
          probe.preload = 'metadata';
          probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 0);
          probe.onerror = () => resolve(0);
          probe.src = blobUrl;
        });

        await saveMediaBlob(id, isVideo ? 'video' : 'audio', file);
        blobUrlCacheRef.current.set(`${id}:${isVideo ? 'video' : 'audio'}`, blobUrl);

        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const ext = file.name.split('.').pop()?.toUpperCase() || (isVideo ? 'MP4' : 'AUDIO');

        imported.push({
          id,
          title: cleanName,
          artist: 'Biblioteca local',
          album: 'Archivos importados',
          year: new Date().getFullYear(),
          duration: detectedDuration,
          genre: isVideo ? 'Video local' : 'Audio local',
          coverUrl: COVER_MIDNIGHT,
          accentColor: '#1DB954',
          audioUrl: blobUrl,
          videoUrl: isVideo ? blobUrl : undefined,
          hasVideo: isVideo,
          format: ext,
          sizeBytes: file.size,
          isDownloaded: true,
          isLocalImport: true,
          addedAt: Date.now(),
        });
      }

      if (imported.length > 0) {
        setTracks((prev) => [...imported, ...prev]);
        setQueue((prev) => [...imported, ...prev]);
        refreshStorageStats();
      }
    },
    [refreshStorageStats]
  );

  // Real FFmpeg transcode & resilient multi-source download runner
  const startTaskDownload = useCallback(
    async (task: DownloadTask, isRetry = false) => {
      const controller = new AbortController();
      abortControllersRef.current.set(task.id, controller);

      if (!isRetry) {
        downloadFailedUrlsRef.current.set(task.id, new Set<string>());
      }
      const failedUrls = downloadFailedUrlsRef.current.get(task.id) || new Set<string>();
      downloadFailedUrlsRef.current.set(task.id, failedUrls);

      setDownloadTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: 'downloading', errorMessage: undefined } : t))
      );

      try {
        // Strip /api/proxy wrapper if present so backend or standalone APK fetches clean upstream URL
        const initialCleanSource = (task.sourceUrl || '').startsWith('/api/proxy?url=')
          ? decodeURIComponent((task.sourceUrl || '').replace('/api/proxy?url=', ''))
          : task.sourceUrl || '';

        // Request Android storage/multimedia permissions on first download
        if (mediaPermission !== 'granted' && task.saveToDevice) {
          const perm = await requestMediaDownloadPermissions();
          setMediaPermission(perm);
        }

        const useBackend = await isBackendAvailable();
        const ytMatch = /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/.exec(initialCleanSource);
        const ytId =
          task.youtubeId ||
          ytMatch?.[1] ||
          (task.mediaId.startsWith('yt-') ? task.mediaId.slice(3) : undefined);

        const maxAttempts = 4;
        let lastErr: Error | null = null;
        let succeeded = false;

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          if (controller.signal.aborted) return;

          let rawSource = initialCleanSource;
          let effectiveUa = task.userAgent;

          const isYtLink = /youtube\.com\/|youtu\.be\//i.test(rawSource);
          const isShortPreview = isPreviewUrl(rawSource) || task.isFullTrack === false;
          const alreadyFailed = Boolean(rawSource && failedUrls.has(rawSource));
          const needsResolve =
            !rawSource ||
            (!useBackend && rawSource.startsWith('/api/')) ||
            isYtLink ||
            isShortPreview ||
            alreadyFailed ||
            isRetry ||
            attempt > 0;

          if (needsResolve) {
            const resolved = await resolveFullMediaForTrack({
              youtubeId: ytId,
              title: task.title,
              artist: task.artist,
              sourceUrl:
                rawSource && !isYtLink && !failedUrls.has(rawSource) ? rawSource : undefined,
              mode: task.mode,
              expectedDuration: task.expectedDuration,
              excludeUrls: Array.from(failedUrls),
              allowAnyFallback: false,
            });

            if (resolved.url && !failedUrls.has(resolved.url)) {
              rawSource = resolved.url;
              if (resolved.userAgent) effectiveUa = resolved.userAgent;
            } else if (
              initialCleanSource &&
              /^https?:\/\//i.test(initialCleanSource) &&
              !isYtLink &&
              !failedUrls.has(initialCleanSource)
            ) {
              // Last-resort fallback: use the original source URL so the song still downloads
              rawSource = initialCleanSource;
            } else {
              lastErr = new Error(
                useBackend && (ytId || isYtLink)
                  ? 'Esta canción solo está en YouTube y la vista previa web está bloqueada por YouTube. Descárgala desde el APK Sonora v1.1.5 en tu teléfono.'
                  : 'No se encontró otra fuente disponible para descargar esta canción.'
              );
              break;
            }
          }

          if (!rawSource) {
            lastErr = new Error('No se encontró una fuente descargable para esta canción.');
            break;
          }

          // Inside standalone Android APK: use native MediaStore streaming downloader
          // (supports MP3/M4A/Opus/MP4/HLS of ANY size with Range resume + chunked YouTube blocks + zero cookies!)
          if (!useBackend && hasNativeDownloader() && /^https?:\/\//i.test(rawSource)) {
            const lowerSrc = rawSource.toLowerCase();
            const isMp4Audio =
              task.mode === 'audio' &&
              (lowerSrc.includes('saavncdn.com') ||
                lowerSrc.includes('mime=audio%2fmp4') ||
                lowerSrc.includes('mime=audio/mp4') ||
                lowerSrc.includes('.m4a') ||
                lowerSrc.includes('.mp4'));
            const isWebmAudio =
              task.mode === 'audio' &&
              (lowerSrc.includes('mime=audio%2fwebm') ||
                lowerSrc.includes('mime=audio/webm') ||
                lowerSrc.includes('.webm'));
            const guessMime =
              task.mode === 'video'
                ? 'video/mp4'
                : isMp4Audio
                  ? 'audio/mp4'
                  : isWebmAudio
                    ? 'audio/webm'
                    : 'audio/mpeg';
            const baseName = task.filename.replace(/\.[a-z0-9]{2,5}$/i, '') || 'sonora_track';
            const realFilename =
              task.mode === 'video'
                ? `${baseName}.mp4`
                : isMp4Audio
                  ? `${baseName}.m4a`
                  : isWebmAudio
                    ? `${baseName}.webm`
                    : task.filename;

            nativeTaskStateRef.current.set(task.id, { task, currentUrl: rawSource });
            const result = await nativeDownloadFile({
              taskId: task.id,
              url: rawSource,
              filename: realFilename,
              title: task.title,
              artist: task.artist,
              mode: task.mode,
              mimeType: guessMime,
              userAgent: effectiveUa,
            });
            if (result?.started) {
              // Live progress, completion, localUri saving, and automatic retry on error are handled by onNativeDownloadProgress!
              return;
            }
            nativeTaskStateRef.current.delete(task.id);
          }

          // Try downloading this candidate URL via a resilient delivery chain:
          // Backend: transcode-download -> /api/proxy direct stream -> direct fetch
          // Standalone Web: direct fetch
          const deliveryCandidates: Array<{ url: string; viaTranscode: boolean }> = [];
          if (useBackend) {
            const params = new URLSearchParams({
              mediaId: task.mediaId,
              url: rawSource,
              mode: task.mode,
              format: task.formatLabel,
              bitrate: task.qualityLabel,
              resolution: task.qualityLabel,
              title: task.title,
              artist: task.artist,
              album: task.artist,
              sourceApp: 'Sonora',
              cover:
                task.coverUrl.startsWith('/src/assets/images/') || task.coverUrl.startsWith('http')
                  ? task.coverUrl
                  : '',
              filename: task.filename,
              saveToVault: task.id.includes('novault') ? '0' : '1',
            });
            deliveryCandidates.push({
              url: `/api/transcode-download?${params.toString()}`,
              viaTranscode: true,
            });
            if (/^https?:\/\//i.test(rawSource)) {
              deliveryCandidates.push({
                url: `/api/proxy?url=${encodeURIComponent(rawSource)}`,
                viaTranscode: false,
              });
            }
          }
          if (rawSource && (rawSource.startsWith('/') || /^https?:\/\//i.test(rawSource))) {
            deliveryCandidates.push({ url: rawSource, viaTranscode: false });
          }

          let blob: Blob | null = null;
          let vaultFileHeader = '';
          let finalMime =
            task.mode === 'video' ? 'video/mp4' : task.formatLabel === 'M4A' ? 'audio/mp4' : 'audio/mpeg';

          for (const candidate of deliveryCandidates) {
            if (controller.signal.aborted) return;
            try {
              const resp = await fetch(candidate.url, {
                signal: controller.signal,
                credentials: 'omit',
                cache: 'no-store',
              });
              if (!resp.ok) {
                let errMsg = `HTTP ${resp.status}`;
                try {
                  const errJson = (await resp.json()) as { error?: string };
                  if (errJson?.error) errMsg = errJson.error;
                } catch {
                  // ignore non-json
                }
                lastErr = new Error(errMsg);
                continue;
              }

              const total = Number(resp.headers.get('content-length')) || task.totalBytes || 3500000;
              const reader = resp.body?.getReader();
              const chunks: BlobPart[] = [];
              let received = 0;
              const startMs = performance.now();

              if (reader) {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value) {
                    chunks.push(value);
                    received += value.length;
                    const elapsedSec = Math.max(0.2, (performance.now() - startMs) / 1000);
                    const speed = received / elapsedSec;
                    const pct = Math.min(98, (received / Math.max(total, received)) * 100);
                    setDownloadTasks((prev) =>
                      prev.map((t) =>
                        t.id === task.id
                          ? {
                              ...t,
                              downloadedBytes: received,
                              totalBytes: Math.max(total, received),
                              progress: pct,
                              speedBytesPerSec: speed,
                            }
                          : t
                      )
                    );
                  }
                }
              } else {
                const buf = await resp.arrayBuffer();
                chunks.push(new Uint8Array(buf));
                received = buf.byteLength;
              }

              if (received < 512) {
                lastErr = new Error('El archivo descargado está vacío.');
                continue;
              }

              vaultFileHeader = candidate.viaTranscode
                ? resp.headers.get('x-sonora-vault-file') || ''
                : '';
              const headerMime = resp.headers.get('content-type') || '';
              if (headerMime && !headerMime.includes('text/html') && !headerMime.includes('application/json')) {
                finalMime = headerMime;
              } else if (headerMime.includes('text/html')) {
                lastErr = new Error('El servidor respondió una página web en vez del archivo de audio.');
                continue;
              }

              blob = new Blob(chunks, { type: finalMime });
              break;
            } catch (err) {
              if ((err as Error)?.name === 'AbortError') return;
              lastErr = err instanceof Error ? err : new Error('Error al descargar archivo.');
            }
          }

          if (!blob) {
            failedUrls.add(rawSource);
            continue;
          }

          const kind = task.mode === 'video' ? 'video' : 'audio';
          try {
            await saveMediaBlob(task.mediaId, kind, blob);
          } catch {
            // Proceed even if IndexedDB storage quota is reached on large HD MP4 files
          }
          const objectUrl = URL.createObjectURL(blob);
          blobUrlCacheRef.current.set(`${task.mediaId}:${kind}`, objectUrl);
          const vaultStreamUrl = vaultFileHeader
            ? `/api/vault/file/${encodeURIComponent(vaultFileHeader)}`
            : objectUrl;

          setTracks((prev) => {
            const exists = prev.some((tr) => tr.id === task.mediaId);
            if (exists) {
              return prev.map((tr) =>
                tr.id === task.mediaId
                  ? {
                      ...tr,
                      isDownloaded: true,
                      sizeBytes: blob!.size,
                      format: `${task.formatLabel} ${task.qualityLabel}`,
                      sourceUrl: tr.sourceUrl || task.sourceUrl,
                      audioUrl: kind === 'audio' ? objectUrl : tr.audioUrl || objectUrl,
                      videoUrl: kind === 'video' ? vaultStreamUrl : tr.videoUrl,
                      hasVideo: tr.hasVideo || kind === 'video',
                    }
                  : tr
              );
            }
            const newItem: MediaItem = {
              id: task.mediaId,
              title: task.title,
              artist: task.artist,
              album: 'Descargas',
              year: new Date().getFullYear(),
              duration: 0,
              genre: task.mode === 'video' ? 'Video descargado' : 'Audio descargado',
              coverUrl: task.coverUrl,
              accentColor: '#1DB954',
              audioUrl: kind === 'audio' ? objectUrl : vaultStreamUrl,
              videoUrl: kind === 'video' ? vaultStreamUrl : undefined,
              hasVideo: task.mode === 'video',
              format: `${task.formatLabel} ${task.qualityLabel}`,
              sizeBytes: blob!.size,
              isDownloaded: true,
              sourceUrl: task.sourceUrl,
              addedAt: Date.now(),
            };
            return [newItem, ...prev];
          });

          setDownloadTasks((prev) =>
            prev.map((t) =>
              t.id === task.id
                ? {
                    ...t,
                    status: 'completed',
                    progress: 100,
                    downloadedBytes: blob!.size,
                    totalBytes: blob!.size,
                    vaultFilename: vaultFileHeader || undefined,
                    downloadBlobUrl: objectUrl,
                  }
                : t
            )
          );
          refreshStorageStats();
          fetchVault();

          let savedDevicePath: string | null = null;
          if (task.saveToDevice) {
            savedDevicePath = await saveBlobToDeviceStorage(blob, task.filename, task.mode);
            if (!savedDevicePath) {
              const a = document.createElement('a');
              a.href = vaultFileHeader
                ? `/api/vault/file/${encodeURIComponent(vaultFileHeader)}?download=1`
                : objectUrl;
              a.download = task.filename;
              a.rel = 'noopener';
              document.body.appendChild(a);
              a.click();
              a.remove();
            }
          }

          setNotifications((prev) => [
            {
              id: `dl-${Date.now()}`,
              title: 'Descarga completada',
              detail: savedDevicePath
                ? `${task.title} guardada sin conexión en Sonora y en ${savedDevicePath}.`
                : `${task.title} (${task.formatLabel} · ${task.qualityLabel}) lista sin conexión.`,
              timestamp: Date.now(),
              read: false,
            },
            ...prev,
          ]);
          downloadFailedUrlsRef.current.delete(task.id);
          succeeded = true;
          break;
        }

        if (!succeeded) {
          throw lastErr || new Error('No se pudo descargar después de intentar varias fuentes.');
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Error al descargar o convertir. Pulsa reintentar.';
        setDownloadTasks((prev) =>
          prev.map((t) =>
            t.id === task.id
              ? { ...t, status: 'error', errorMessage: message }
              : t
          )
        );
      } finally {
        abortControllersRef.current.delete(task.id);
      }
    },
    [refreshStorageStats, fetchVault, mediaPermission]
  );
  startTaskDownloadRef.current = startTaskDownload;

  const handleConfirmDownload = useCallback(
    (choice: DownloadChoice, resolvedTarget: DownloadSheetTarget) => {
      const mediaId = resolvedTarget.mediaId || `dl-${Date.now()}`;
      const ext =
        choice.mode === 'video'
          ? 'mp4'
          : choice.audioFormat === 'Opus'
            ? 'opus'
            : choice.audioFormat === 'M4A'
              ? 'm4a'
              : 'mp3';
      const safeName = resolvedTarget.title.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'sonora_track';
      const task: DownloadTask = {
        id: `task-${Date.now()}${choice.saveToVault ? '' : '-novault'}`,
        mediaId,
        title: resolvedTarget.title,
        artist: resolvedTarget.artist,
        coverUrl: resolvedTarget.coverUrl,
        sourceUrl: resolvedTarget.url,
        filename: `${safeName}.${ext}`,
        mode: choice.mode,
        formatLabel: choice.mode === 'video' ? 'MP4' : choice.audioFormat,
        qualityLabel: choice.mode === 'video' ? choice.videoResolution : choice.audioBitrate,
        status: 'queued',
        progress: 0,
        downloadedBytes: 0,
        totalBytes: resolvedTarget.sizeBytes || 0,
        speedBytesPerSec: 0,
        saveToDevice: choice.saveToDevice,
        youtubeId: resolvedTarget.youtubeId,
        isFullTrack: resolvedTarget.isFullTrack,
        expectedDuration: resolvedTarget.expectedDuration,
        userAgent: resolvedTarget.userAgent,
        createdAt: Date.now(),
      };

      setDownloadTasks((prev) => [task, ...prev]);
      setDownloadTarget(null);
      showToast(`Descarga iniciada: ${resolvedTarget.title}`);
      startTaskDownload(task);
    },
    [startTaskDownload, showToast]
  );

  const handleBatchDownloadTracks = useCallback(
    (targets: DownloadSheetTarget[], label?: string) => {
      if (targets.length === 0) return;
      const now = Date.now();
      const newTasks: DownloadTask[] = targets.map((target, idx) => {
        const safeName =
          target.title.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || `sonora_track_${idx + 1}`;
        return {
          id: `task-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          mediaId: target.mediaId || `dl-${now}-${idx}`,
          title: target.title,
          artist: target.artist,
          coverUrl: target.coverUrl,
          sourceUrl: target.url,
          filename: `${safeName}.mp3`,
          mode: 'audio',
          formatLabel: 'MP3',
          qualityLabel: '320 kbps',
          status: 'queued',
          progress: 0,
          downloadedBytes: 0,
          totalBytes: target.sizeBytes || 0,
          speedBytesPerSec: 0,
          saveToDevice: true,
          youtubeId: target.youtubeId,
          isFullTrack: target.isFullTrack,
          expectedDuration: target.expectedDuration,
          userAgent: target.userAgent,
          createdAt: now + idx,
        };
      });
      setDownloadTasks((prev) => [...newTasks, ...prev]);
      showToast(`Agregado a Descargas: ${label || `${newTasks.length} canciones`}`);
      // Start sequentially in gentle pairs so Android devices never throttle or choke
      newTasks.forEach((task, i) => {
        window.setTimeout(() => startTaskDownload(task), i * 350);
      });
    },
    [startTaskDownload, showToast]
  );

  const handleDeleteOfflineTrack = useCallback(
    async (id: string) => {
      try {
        await deleteMediaBlob(id);
      } catch {
        // ignore
      }
      setDownloadTasks((prev) => {
        prev
          .filter((t) => t.mediaId === id)
          .forEach((t) => {
            abortControllersRef.current.get(t.id)?.abort();
            nativeCancelDownload(t.id);
          });
        return prev.filter((t) => t.mediaId !== id);
      });
      setTracks((prev) =>
        prev.map((tr) =>
          tr.id === id ? { ...tr, isDownloaded: false, sizeBytes: undefined } : tr
        )
      );
      refreshStorageStats();
      showToast('Canción eliminada de Descargas');
    },
    [refreshStorageStats, showToast]
  );

  const handleDeleteTrack = useCallback(
    async (id: string) => {
      try {
        await deleteMediaBlob(id);
      } catch {
        // ignore
      }
      setDownloadTasks((prev) => {
        prev
          .filter((t) => t.mediaId === id)
          .forEach((t) => {
            abortControllersRef.current.get(t.id)?.abort();
            nativeCancelDownload(t.id);
          });
        return prev.filter((t) => t.mediaId !== id);
      });
      setDismissedIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        saveDismissedTrackIds(next);
        return next;
      });
      setTrendingTracks((prev) => prev.filter((t) => t.id !== id));
      setTracks((prev) => prev.filter((t) => t.id !== id));
      setPlaylists((prev) =>
        prev.map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((tid) => tid !== id) }))
      );
      setQueue((prev) => {
        const nextQ = prev.filter((t) => t.id !== id);
        if (currentTrackIdRef.current === id) {
          setIsPlaying(false);
          setCurrentTime(0);
          setCurrentTrackId(nextQ[0]?.id || '');
        }
        return nextQ;
      });
      refreshStorageStats();
      showToast('Canción eliminada');
    },
    [refreshStorageStats, showToast]
  );

  const handlePauseTask = useCallback((id: string) => {
    abortControllersRef.current.get(id)?.abort();
    nativeTaskStateRef.current.delete(id);
    nativeCancelDownload(id);
    setDownloadTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'paused' } : t)));
  }, []);

  const handleResumeTask = useCallback(
    (id: string) => {
      const task = downloadTasks.find((t) => t.id === id);
      if (task) startTaskDownload(task);
    },
    [downloadTasks, startTaskDownload]
  );

  const handleCancelTask = useCallback((id: string) => {
    abortControllersRef.current.get(id)?.abort();
    nativeTaskStateRef.current.delete(id);
    downloadFailedUrlsRef.current.delete(id);
    nativeCancelDownload(id);
    setDownloadTasks((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleTestAudioDucking = useCallback(() => {
    if (!appSettings.audioFocusDucking) return;
    sonoraDsp.setDucking(true);
    setTimeout(() => {
      sonoraDsp.setDucking(false);
    }, 2500);
  }, [appSettings.audioFocusDucking]);

  const activeDownloadsCount = downloadTasks.filter(
    (t) => t.status === 'downloading' || t.status === 'queued'
  ).length;

  const navItems: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Inicio', icon: Home },
    { id: 'library', label: 'Biblioteca', icon: Library },
    { id: 'downloads', label: 'Descargas', icon: Download },
  ];

  const openSearchOverlay = (mode: SearchPanelMode = 'search', initialQ = '') => {
    setSearchInitialMode(mode);
    if (initialQ) {
      setSearchInitialQuery(initialQ);
      setSearchInitialQueryToken((n) => n + 1);
    } else {
      setSearchInitialQuery('');
    }
    setSearchOverlayOpen(true);
  };

  const handlePlayQueue = useCallback(
    (queueTracks: MediaItem[], startIndex = 0, label?: string) => {
      if (queueTracks.length === 0) return;
      const safeIdx = Math.max(0, Math.min(startIndex, queueTracks.length - 1));
      const starter = queueTracks[safeIdx];
      hasUserPlayedRef.current = true;
      sonoraDsp.resume();
      resolveAttemptedRef.current.delete(`${starter.id}:audio`);
      resolveAttemptCountRef.current.delete(`${starter.id}:audio`);
      failedUrlsByTrackRef.current.delete(starter.id);
      setPlainFallbackKey('');
      prepareTrackSwitch(starter.id);
      setTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const additions = queueTracks.filter((t) => !existingIds.has(t.id));
        return additions.length > 0 ? [...additions, ...prev] : prev;
      });
      setQueue(queueTracks);
      setCurrentTrackId(starter.id);
      setPlayerMode('audio');
      setCurrentTime(0);
      setDuration(starter.duration || 0);
      setIsPlaying(true);
      showToast(label ? `Reproduciendo ${label}: ${starter.title}` : `Reproduciendo: ${starter.title}`);
    },
    [showToast, prepareTrackSwitch]
  );

  const handleCreateAiMixPlaylist = useCallback(
    (playlist: Playlist, resolvedTracks: MediaItem[], playNow: boolean) => {
      setTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const additions = resolvedTracks.filter((t) => !existingIds.has(t.id));
        return additions.length > 0 ? [...additions, ...prev] : prev;
      });
      setPlaylists((prev) => [playlist, ...prev.filter((p) => p.id !== playlist.id)]);
      setNotifications((prev) => [
        {
          id: `aimix-${Date.now()}`,
          title: `Mix IA creado: ${playlist.name}`,
          detail: `${resolvedTracks.length} canciones agregadas a Tu Biblioteca.`,
          timestamp: Date.now(),
          read: false,
        },
        ...prev,
      ]);
      if (playNow && resolvedTracks.length > 0) {
        hasUserPlayedRef.current = true;
        sonoraDsp.resume();
        resolveAttemptedRef.current.delete(`${resolvedTracks[0].id}:audio`);
        resolveAttemptCountRef.current.delete(`${resolvedTracks[0].id}:audio`);
        failedUrlsByTrackRef.current.delete(resolvedTracks[0].id);
        setPlainFallbackKey('');
        prepareTrackSwitch(resolvedTracks[0].id);
        setQueue(resolvedTracks);
        setCurrentTrackId(resolvedTracks[0].id);
        setPlayerMode('audio');
        setCurrentTime(0);
        setDuration(resolvedTracks[0].duration || 0);
        setIsPlaying(true);
      }
    },
    [prepareTrackSwitch]
  );

  const openDownloadForTrack = (track: MediaItem) => {
    const usableUrl =
      [track.videoUrl, track.sourceUrl, track.audioUrl].find(
        (u) => u && !u.startsWith('blob:') && !/youtube\.com\/|youtu\.be\//i.test(u)
      ) || '';
    setDownloadTarget({
      mediaId: track.id,
      url: usableUrl,
      youtubeId: track.youtubeId,
      sourceApp: track.sourceApp,
      title: track.title,
      artist: track.artist,
      album: track.album,
      coverUrl: track.coverUrl,
      hasVideo: track.hasVideo,
      sizeBytes: track.sizeBytes,
    });
  };

  const activeBgPreset = HOME_BG_PRESETS.find((p) => p.id === appSettings.homeBgPreset) || HOME_BG_PRESETS[0];

  return (
    <div className="min-h-screen text-white flex flex-col lg:flex-row relative">
      {/* Customizable App / Home Background Layer */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        style={
          appSettings.homeBgType === 'color'
            ? { backgroundColor: appSettings.homeBgColor || '#121212' }
            : appSettings.homeBgType === 'preset'
              ? { background: activeBgPreset.css }
              : { backgroundColor: '#121212' }
        }
      >
        {appSettings.homeBgType === 'image' && customBgImageUrl && (
          <>
            <img
              src={customBgImageUrl}
              alt=""
              decoding="async"
              className="w-full h-full object-cover scale-105 will-change-transform transform-gpu"
              style={{
                filter: appSettings.homeBgBlur > 0 ? `blur(${appSettings.homeBgBlur}px)` : undefined,
                transform: 'translate3d(0, 0, 0) scale(1.05)',
              }}
            />
            <div
              className="absolute inset-0 bg-black pointer-events-none"
              style={{ opacity: Math.min(0.9, Math.max(0, appSettings.homeBgDim / 100)) }}
            />
          </>
        )}
      </div>

      <audio ref={audioRef} preload="auto" playsInline />
      <audio ref={plainAudioRef} preload="auto" playsInline />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 bg-[#0A0A0A]/90 backdrop-blur-md border-r border-white/10 p-5 pb-28 justify-between">
        <div className="space-y-7">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-8 h-8 rounded-lg bg-[var(--sonora-accent)] flex items-center justify-center text-black">
              <Disc3 className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-extrabold tracking-tight text-white">Sonora</span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors ${
                    active ? 'bg-[#202020] text-white' : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`w-5 h-5 ${active ? 'text-[var(--sonora-accent)]' : ''}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'downloads' && activeDownloadsCount > 0 && (
                    <span className="text-xs font-mono tabular-nums text-[var(--sonora-accent)]">
                      {activeDownloadsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2 pt-2 border-t border-white/10">
            <p className="px-3 text-xs font-semibold text-zinc-400">Tus playlists</p>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handlePlayPlaylist(pl)}
                  className="w-full px-3 py-2 rounded-lg text-left text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 truncate transition-colors"
                >
                  {pl.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-white/10">
          <PWAInstallButton
            onOpenApkCenter={() => {
              setSettingsInitialSection('apk');
              setSettingsOpen(true);
            }}
          />
          <button
            type="button"
            onClick={() => setEqOpen(true)}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#181818] hover:bg-[#222222] text-xs font-semibold text-zinc-200 flex items-center gap-2.5 transition-colors"
          >
            <Sliders className="w-4 h-4 text-[var(--sonora-accent)]" />
            <span>Ecualizador ({eqSettings.preset})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsInitialSection('architecture');
              setSettingsOpen(true);
            }}
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#181818] hover:bg-[#222222] text-xs font-semibold text-zinc-200 flex items-center gap-2.5 transition-colors"
          >
            <Code2 className="w-4 h-4 text-zinc-400" />
            <span>Arquitectura Flutter</span>
          </button>
        </div>
      </aside>

      {/* Fixed Top-Right Full-Screen Search Button */}
      <button
        type="button"
        onClick={() => openSearchOverlay('search')}
        aria-label="Abrir búsqueda completa e IA"
        className="fixed top-4 right-4 z-40 min-h-[44px] px-4 rounded-full bg-[#1C1C1C]/95 hover:bg-[#282828] backdrop-blur-md border border-white/15 shadow-lg text-white flex items-center gap-2 transition-colors"
      >
        <Search className="w-4 h-4 text-[var(--sonora-accent)]" />
        <span className="text-xs font-bold">Buscar</span>
      </button>

      {/* Main Scrollable Content Area */}
      <main className="relative z-10 flex-1 lg:pl-64 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-36 lg:pb-28">
          {activeTab === 'home' && (
            <HomeView
              tracks={tracks}
              trendingTracks={trendingTracks}
              trendingContext={trendingContext}
              loadingTrending={loadingTrending}
              playlists={playlists}
              notifications={notifications}
              currentTrackId={currentTrack?.id}
              isPlaying={isPlaying}
              appSettings={appSettings}
              customBgImageUrl={customBgImageUrl}
              customAvatarImageUrl={customAvatarImageUrl}
              onChangeAppSettings={setAppSettings}
              onUploadBgImage={handleUploadBgImage}
              onResetBgImage={handleResetBgImage}
              onOpenAvatarSettings={() => {
                setSettingsInitialSection('settings');
                setSettingsOpen(true);
              }}
              onOpenReleaseDetail={(t) => setDetailTrack(t)}
              onPlayTrack={handlePlayTrack}
              onPlayQueue={handlePlayQueue}
              onPlayPlaylist={handlePlayPlaylist}
              onOpenDownload={openDownloadForTrack}
              onDeleteTrack={handleDeleteTrack}
              onRefreshTrending={() => loadTrending(true)}
              onOpenExplore={(mode, q) => openSearchOverlay(mode, q || '')}
              onOpenSettings={() => {
                setSettingsInitialSection('settings');
                setSettingsOpen(true);
              }}
              onOpenApkCenter={() => {
                setSettingsInitialSection('apk');
                setSettingsOpen(true);
              }}
              onMarkNotificationsRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              tracks={tracks}
              playlists={playlists}
              currentTrackId={currentTrack?.id}
              onPlayTrack={handlePlayTrack}
              onPlayPlaylist={handlePlayPlaylist}
              onToggleFavorite={handleToggleFavorite}
              onOpenEditMetadata={(track) => setEditingTrack(track)}
              onOpenDownload={openDownloadForTrack}
              onImportLocalFiles={handleImportLocalFiles}
              onCreatePlaylist={(name, description) => {
                const newPl: Playlist = {
                  id: `pl-${Date.now()}`,
                  name,
                  description,
                  coverUrl: tracks[0]?.coverUrl || COVER_MIDNIGHT,
                  trackIds: tracks.slice(0, 3).map((t) => t.id),
                  createdAt: Date.now(),
                };
                setPlaylists((prev) => [newPl, ...prev]);
              }}
              onDeleteTrack={handleDeleteTrack}
            />
          )}

          {activeTab === 'downloads' && (
            <DownloadsView
              tasks={downloadTasks}
              offlineTracks={tracks.filter((t) => t.isDownloaded)}
              vaultItems={vaultItems}
              vaultBytes={vaultBytes}
              storageBytes={storageBytes}
              mediaPermission={mediaPermission}
              onRequestMediaPermissions={handleRequestMediaPermissions}
              onPauseTask={handlePauseTask}
              onResumeTask={handleResumeTask}
              onRetryTask={handleResumeTask}
              onCancelTask={handleCancelTask}
              onClearCompleted={() =>
                setDownloadTasks((prev) => prev.filter((t) => t.status !== 'completed'))
              }
              onPlayTrack={handlePlayTrack}
              onPlayQueue={handlePlayQueue}
              onPlayVaultEntry={(entry, mode) => {
                const fileUrl = `/api/vault/file/${encodeURIComponent(entry.filename)}`;
                handlePlayTrack(
                  {
                    id: entry.id,
                    title: entry.title,
                    artist: entry.artist,
                    album: entry.album || 'Archivo Especial Sonora',
                    year: new Date().getFullYear(),
                    duration: entry.duration,
                    genre: entry.hasVideo ? 'Video Bóveda' : 'Audio Bóveda',
                    coverUrl: entry.coverUrl || COVER_MIDNIGHT,
                    accentColor: '#1DB954',
                    audioUrl: fileUrl,
                    videoUrl: entry.hasVideo ? fileUrl : undefined,
                    hasVideo: entry.hasVideo,
                    format: `${entry.format} ${entry.quality}`,
                    sizeBytes: entry.sizeBytes,
                    sourceApp: entry.sourceApp,
                    isFullTrack: entry.isFullTrack,
                    isDownloaded: true,
                    addedAt: entry.addedAt,
                  },
                  mode
                );
              }}
              onDeleteVaultEntry={async (id) => {
                await fetch(`/api/vault/${encodeURIComponent(id)}`, { method: 'DELETE' });
                await fetchVault();
                showToast('Eliminado de la bóveda');
              }}
              onDeleteOfflineTrack={handleDeleteOfflineTrack}
              onImportSonorapack={async (file) => {
                try {
                  const text = await file.text();
                  const resp = await fetch('/api/vault/import', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: text,
                  });
                  if (resp.ok) {
                    await fetchVault();
                    setNotifications((prev) => [
                      {
                        id: `pack-${Date.now()}`,
                        title: 'Archivo .sonorapack importado',
                        detail: 'Las canciones completas ya están disponibles en Sonora.',
                        timestamp: Date.now(),
                        read: false,
                      },
                      ...prev,
                    ]);
                  }
                } catch {
                  // Ignore invalid file
                }
              }}
              onOpenDownloadSheet={openDownloadForTrack}
            />
          )}
        </div>
      </main>

      <MiniPlayer
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration || currentTrack?.duration || 0}
        playButtonSkinId={appSettings.playButtonSkinId}
        visualizerBarSkinId={appSettings.visualizerBarSkinId}
        overlayOpen={searchOverlayOpen || Boolean(detailTrack)}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onToggleFavorite={handleToggleFavorite}
        onNext={handleNext}
        onPrev={handlePrev}
        onOpenFull={() => {
          setFullPlayerOpenLyrics(false);
          setFullPlayerOpen(true);
        }}
        onOpenLyrics={() => {
          setFullPlayerOpenLyrics(true);
          setFullPlayerOpen(true);
        }}
        onOpenEq={() => setEqOpen(true)}
      />

      {/* Desktop Fixed Bottom-Right Settings Button */}
      <button
        type="button"
        onClick={() => {
          setSettingsInitialSection('settings');
          setSettingsOpen(true);
        }}
        aria-label="Abrir configuración"
        title="Configuración"
        className="hidden lg:flex fixed bottom-5 right-5 z-40 min-w-[46px] min-h-[46px] px-4 rounded-full bg-[#1C1C1C]/95 hover:bg-[#282828] backdrop-blur-md border border-white/15 shadow-lg text-white items-center gap-2 transition-colors"
      >
        <Settings className="w-4 h-4 text-[var(--sonora-accent)]" />
        <span className="text-xs font-bold">Ajustes</span>
      </button>

      {/* Mobile Bottom Navigation Bar (Ajustes pinned at bottom-right) */}
      <nav
        aria-label="Navegación principal"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] pb-safe bg-[#121212]/95 backdrop-blur-lg border-t border-white/10 grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`relative flex flex-col items-center justify-center h-full transition-colors ${
                active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-[var(--sonora-accent)]' : ''}`} />
              <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap">
                {item.label}
              </span>
              {item.id === 'downloads' && activeDownloadsCount > 0 && (
                <span className="absolute top-1.5 right-5 text-[10px] font-mono tabular-nums text-[var(--sonora-accent)]">
                  {activeDownloadsCount}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setSettingsInitialSection('settings');
            setSettingsOpen(true);
          }}
          className={`relative flex flex-col items-center justify-center h-full transition-colors ${
            settingsOpen ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Settings className={`w-5 h-5 ${settingsOpen ? 'text-[var(--sonora-accent)]' : ''}`} />
          <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap">
            Ajustes
          </span>
        </button>
      </nav>

      {/* Full-Screen Search + AI Mode + Audio Recognition + AI Mix Overlay */}
      <SearchAndUrlView
        open={searchOverlayOpen}
        initialMode={searchInitialMode}
        initialQuery={searchInitialQuery}
        initialQueryToken={searchInitialQueryToken}
        tracks={tracks}
        currentTrackId={currentTrack?.id}
        onClose={() => setSearchOverlayOpen(false)}
        onPlayTrack={handlePlayTrack}
        onPlayQueue={handlePlayQueue}
        onOpenDownload={setDownloadTarget}
        onAddExternalTrack={(extTrack, playImmediately, mode) => {
          setTracks((prev) =>
            prev.some((t) => t.id === extTrack.id) ? prev : [extTrack, ...prev]
          );
          if (playImmediately) {
            handlePlayTrack(extTrack, mode || (extTrack.hasVideo ? 'video' : 'audio'));
            showToast(`Reproduciendo: ${extTrack.title}`);
          }
        }}
        onBatchDownloadTracks={handleBatchDownloadTracks}
        onCreateAiMixPlaylist={handleCreateAiMixPlaylist}
      />

      {/* Non-blocking Toast Banner (confirms playback/downloads without leaving current screen) */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[70] max-w-[90vw] px-4 py-2.5 rounded-full bg-[#222222]/95 border border-[var(--sonora-accent)]/50 text-xs font-bold text-white shadow-2xl backdrop-blur-md flex items-center gap-2 pointer-events-none"
        >
          <span className="w-2 h-2 rounded-full bg-[var(--sonora-accent)] shrink-0" />
          <span className="truncate">{toastMessage}</span>
        </div>
      )}

      <FullPlayerModal
        open={fullPlayerOpen}
        initialShowLyrics={fullPlayerOpenLyrics}
        track={currentTrack}
        playerMode={playerMode}
        onChangeMode={setPlayerMode}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration || currentTrack?.duration || 0}
        shuffle={shuffle}
        repeat={repeat}
        queue={queue}
        playButtonSkinId={appSettings.playButtonSkinId}
        visualizerBarSkinId={appSettings.visualizerBarSkinId}
        videoElementRef={videoRef}
        ytContainerRef={ytContainerRef}
        onClose={() => {
          setFullPlayerOpen(false);
          setFullPlayerOpenLyrics(false);
        }}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onNext={handleNext}
        onPrev={handlePrev}
        onToggleShuffle={() => setShuffle((v) => !v)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
        }
        onToggleFavorite={handleToggleFavorite}
        onOpenEq={() => setEqOpen(true)}
        onOpenDownload={openDownloadForTrack}
        onOpenEditMetadata={(track) => setEditingTrack(track)}
        onDeleteTrack={handleDeleteTrack}
        onPlayFromQueue={(qTrack) => handlePlayTrack(qTrack, playerMode)}
        onRemoveFromQueue={(id) => setQueue((prev) => prev.filter((q) => q.id !== id))}
      />

      <EqualizerModal
        open={eqOpen}
        settings={eqSettings}
        visualizerBarSkinId={appSettings.visualizerBarSkinId}
        isPlaying={isPlaying}
        onChange={setEqSettings}
        onClose={() => setEqOpen(false)}
      />

      <FormatQualitySheet
        item={downloadTarget}
        onClose={() => setDownloadTarget(null)}
        onConfirm={handleConfirmDownload}
      />

      <MetadataEditorModal
        track={editingTrack}
        onClose={() => setEditingTrack(null)}
        onSave={handleSaveMetadata}
      />

      <ReleaseDetailModal
        open={Boolean(detailTrack)}
        track={detailTrack}
        relatedTracks={[...trendingTracks, ...tracks].filter((t) => t.id !== detailTrack?.id)}
        currentTrackId={currentTrack?.id}
        isPlaying={isPlaying}
        shuffle={shuffle}
        playButtonSkinId={appSettings.playButtonSkinId}
        onClose={() => setDetailTrack(null)}
        onPlayTrack={handlePlayTrack}
        onPlayQueue={handlePlayQueue}
        onToggleFavorite={handleToggleFavorite}
        onToggleShuffle={() => setShuffle((v) => !v)}
        onOpenDownload={openDownloadForTrack}
        onDeleteTrack={handleDeleteTrack}
        onSelectRelated={(rel) => setDetailTrack(rel)}
        onShare={(t) => {
          const shareText = `${t.title} — ${t.artist}`;
          if (navigator.share) {
            navigator.share({ title: t.title, text: shareText }).catch(() => {});
          } else if (navigator.clipboard) {
            navigator.clipboard.writeText(shareText).then(() => showToast('Enlace/título copiado')).catch(() => {});
          }
        }}
      />

      <SettingsAndArchModal
        open={settingsOpen}
        initialSection={settingsInitialSection}
        settings={appSettings}
        customAvatarImageUrl={customAvatarImageUrl}
        customBgImageUrl={customBgImageUrl}
        mediaPermission={mediaPermission}
        onRequestMediaPermissions={handleRequestMediaPermissions}
        onChangeSettings={setAppSettings}
        onUploadAvatarImage={handleUploadAvatarImage}
        onResetAvatarImage={handleResetAvatarImage}
        onUploadBgImage={handleUploadBgImage}
        onResetBgImage={handleResetBgImage}
        onTestAudioDucking={handleTestAudioDucking}
        onClose={() => setSettingsOpen(false)}
      />

      <OfflineIndicator />
    </div>
  );
}
