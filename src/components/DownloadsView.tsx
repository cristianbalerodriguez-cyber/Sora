import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Disc3,
  Download,
  Folder,
  FolderOpen,
  HardDrive,
  Music,
  Package,
  Pause,
  Play,
  RotateCw,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { DownloadTask, MediaItem, VaultEntry } from '../types/media';
import { PermissionState, isLocalWebviewWithoutBackend } from '../services/nativeAndroid';
import { COVER_MIDNIGHT } from '../data/catalog';
import { formatTime } from './MiniPlayer';

interface DownloadsViewProps {
  tasks: DownloadTask[];
  offlineTracks: MediaItem[];
  vaultItems: VaultEntry[];
  vaultBytes: number;
  storageBytes: number;
  mediaPermission: PermissionState;
  onRequestMediaPermissions: () => void;
  onPauseTask: (id: string) => void;
  onResumeTask: (id: string) => void;
  onRetryTask: (id: string) => void;
  onCancelTask: (id: string) => void;
  onClearCompleted: () => void;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayQueue?: (queueTracks: MediaItem[], startIndex?: number, label?: string) => void;
  onPlayVaultEntry: (entry: VaultEntry, mode?: 'audio' | 'video') => void;
  onDeleteVaultEntry: (id: string) => void;
  onDeleteOfflineTrack: (id: string) => void;
  onImportSonorapack: (file: File) => void;
  onOpenDownloadSheet: (track: MediaItem) => void;
}

type DownloadFolderTab = 'overview' | 'music' | 'videos' | 'albums';

interface DownloadedAlbumGroup {
  key: string;
  albumName: string;
  artist: string;
  coverUrl: string;
  totalBytes: number;
  tracks: MediaItem[];
  vaultEntries: VaultEntry[];
  totalCount: number;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function vaultEntryToMediaItem(entry: VaultEntry): MediaItem {
  const fileUrl = `/api/vault/file/${encodeURIComponent(entry.filename)}`;
  return {
    id: entry.id,
    title: entry.title,
    artist: entry.artist,
    album: entry.album || 'Descargas Sonora',
    year: new Date(entry.addedAt || Date.now()).getFullYear(),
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
  };
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  tasks,
  offlineTracks,
  vaultItems,
  vaultBytes,
  storageBytes,
  mediaPermission,
  onRequestMediaPermissions,
  onPauseTask,
  onResumeTask,
  onRetryTask,
  onCancelTask,
  onClearCompleted,
  onPlayTrack,
  onPlayQueue,
  onPlayVaultEntry,
  onDeleteVaultEntry,
  onDeleteOfflineTrack,
  onImportSonorapack,
  onOpenDownloadSheet,
}) => {
  const [activeFolder, setActiveFolder] = useState<DownloadFolderTab>('overview');
  const [expandedAlbumKey, setExpandedAlbumKey] = useState<string | null>(null);

  const activeTasks = tasks.filter((t) => t.status !== 'canceled');
  const hasCompleted = activeTasks.some((t) => t.status === 'completed');
  const standaloneApk = isLocalWebviewWithoutBackend();

  // Separate Music / MP3 vs Videos cleanly
  const musicOfflineTracks = useMemo(
    () => offlineTracks.filter((t) => !t.hasVideo),
    [offlineTracks]
  );
  const videoOfflineTracks = useMemo(
    () => offlineTracks.filter((t) => t.hasVideo),
    [offlineTracks]
  );
  const musicVaultItems = useMemo(
    () => vaultItems.filter((v) => !v.hasVideo),
    [vaultItems]
  );
  const videoVaultItems = useMemo(
    () => vaultItems.filter((v) => v.hasVideo),
    [vaultItems]
  );

  // Deduplicate by normalized title+artist when showing combined counts
  const musicTrackIds = useMemo(() => new Set(musicOfflineTracks.map((t) => t.id)), [musicOfflineTracks]);
  const videoTrackIds = useMemo(() => new Set(videoOfflineTracks.map((t) => t.id)), [videoOfflineTracks]);

  const musicTotalCount =
    musicOfflineTracks.length + musicVaultItems.filter((v) => !musicTrackIds.has(v.id)).length;
  const videoTotalCount =
    videoOfflineTracks.length + videoVaultItems.filter((v) => !videoTrackIds.has(v.id)).length;

  const musicTotalBytes =
    musicOfflineTracks.reduce((sum, t) => sum + (t.sizeBytes || 0), 0) +
    musicVaultItems
      .filter((v) => !musicTrackIds.has(v.id))
      .reduce((sum, v) => sum + (v.sizeBytes || 0), 0);

  const videoTotalBytes =
    videoOfflineTracks.reduce((sum, t) => sum + (t.sizeBytes || 0), 0) +
    videoVaultItems
      .filter((v) => !videoTrackIds.has(v.id))
      .reduce((sum, v) => sum + (v.sizeBytes || 0), 0);

  // Group downloaded songs into Albums folder
  const downloadedAlbums = useMemo<DownloadedAlbumGroup[]>(() => {
    const groups = new Map<string, DownloadedAlbumGroup>();
    const seenTrackIds = new Set<string>();

    const normalizeAlbumKey = (name?: string) => {
      const cleaned = (name || '').trim();
      if (!cleaned || cleaned.toLowerCase() === 'sencillo' || cleaned.toLowerCase() === 'archivo especial sonora') {
        return 'sencillos';
      }
      return cleaned.toLowerCase();
    };

    const getDisplayAlbumName = (raw?: string) => {
      const cleaned = (raw || '').trim();
      if (!cleaned || cleaned.toLowerCase() === 'sencillo' || cleaned.toLowerCase() === 'archivo especial sonora') {
        return 'Sencillos y descargas sueltas';
      }
      return cleaned;
    };

    for (const track of offlineTracks) {
      seenTrackIds.add(track.id);
      const key = normalizeAlbumKey(track.album);
      const existing = groups.get(key);
      if (existing) {
        existing.tracks.push(track);
        existing.totalBytes += track.sizeBytes || 0;
        existing.totalCount += 1;
        if (existing.coverUrl === COVER_MIDNIGHT && track.coverUrl) {
          existing.coverUrl = track.coverUrl;
        }
      } else {
        groups.set(key, {
          key,
          albumName: getDisplayAlbumName(track.album),
          artist: track.artist || 'Varios artistas',
          coverUrl: track.coverUrl || COVER_MIDNIGHT,
          totalBytes: track.sizeBytes || 0,
          tracks: [track],
          vaultEntries: [],
          totalCount: 1,
        });
      }
    }

    for (const entry of vaultItems) {
      if (seenTrackIds.has(entry.id)) continue;
      const key = normalizeAlbumKey(entry.album);
      const existing = groups.get(key);
      if (existing) {
        existing.vaultEntries.push(entry);
        existing.totalBytes += entry.sizeBytes || 0;
        existing.totalCount += 1;
        if (existing.coverUrl === COVER_MIDNIGHT && entry.coverUrl) {
          existing.coverUrl = entry.coverUrl;
        }
      } else {
        groups.set(key, {
          key,
          albumName: getDisplayAlbumName(entry.album),
          artist: entry.artist || 'Varios artistas',
          coverUrl: entry.coverUrl || COVER_MIDNIGHT,
          totalBytes: entry.sizeBytes || 0,
          tracks: [],
          vaultEntries: [entry],
          totalCount: 1,
        });
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      // Multi-track real albums first, then singles group
      if (a.key === 'sencillos' && b.key !== 'sencillos') return 1;
      if (b.key === 'sencillos' && a.key !== 'sencillos') return -1;
      return b.totalCount - a.totalCount || a.albumName.localeCompare(b.albumName);
    });
  }, [offlineTracks, vaultItems]);

  const handlePlayAlbum = (album: DownloadedAlbumGroup) => {
    const queue = [
      ...album.tracks,
      ...album.vaultEntries.map((entry) => vaultEntryToMediaItem(entry)),
    ];
    if (queue.length === 0) return;
    if (onPlayQueue) {
      onPlayQueue(queue, 0, album.albumName);
    } else {
      onPlayTrack(queue[0], queue[0].hasVideo ? 'video' : 'audio');
    }
  };

  const handleDeleteAlbum = (album: DownloadedAlbumGroup) => {
    album.tracks.forEach((t) => onDeleteOfflineTrack(t.id));
    album.vaultEntries.forEach((v) => onDeleteVaultEntry(v.id));
    if (expandedAlbumKey === album.key) setExpandedAlbumKey(null);
  };

  const handlePlayAllMusic = () => {
    const uniqueVault = musicVaultItems.filter((v) => !musicTrackIds.has(v.id));
    const queue = [
      ...musicOfflineTracks,
      ...uniqueVault.map((entry) => vaultEntryToMediaItem(entry)),
    ];
    if (queue.length === 0) return;
    if (onPlayQueue) {
      onPlayQueue(queue, 0, 'Carpeta Música / MP3');
    } else {
      onPlayTrack(queue[0], 'audio');
    }
  };

  const renderTrackRow = (track: MediaItem) => (
    <div
      key={`track-${track.id}`}
      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPlayTrack(track, track.hasVideo ? 'video' : 'audio')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPlayTrack(track, track.hasVideo ? 'video' : 'audio');
          }
        }}
        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        <img
          src={track.coverUrl || COVER_MIDNIGHT}
          alt={track.title}
          referrerPolicy="no-referrer"
          className="w-12 h-12 rounded-lg object-cover bg-[#242424] shrink-0"
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate">{track.title}</p>
          <p className="text-xs text-zinc-400 truncate tabular-nums">
            {track.artist} · {track.format}
            {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
            {track.sizeBytes ? ` · ${formatBytes(track.sizeBytes)}` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onPlayTrack(track, 'audio')}
          aria-label={`Reproducir ${track.title}`}
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <Play className="w-4 h-4 fill-current" />
        </button>
        {track.hasVideo && (
          <button
            type="button"
            onClick={() => onPlayTrack(track, 'video')}
            aria-label="Ver video"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
          >
            <Video className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenDownloadSheet(track)}
          aria-label="Exportar copia"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <Download className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onDeleteOfflineTrack(track.id)}
          aria-label={`Eliminar ${track.title} de descargas`}
          title="Eliminar descarga"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const renderVaultRow = (entry: VaultEntry) => (
    <div
      key={`vault-${entry.id}`}
      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPlayVaultEntry(entry, entry.hasVideo ? 'video' : 'audio')}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPlayVaultEntry(entry, entry.hasVideo ? 'video' : 'audio');
          }
        }}
        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        <img
          src={entry.coverUrl || COVER_MIDNIGHT}
          alt={entry.title}
          referrerPolicy="no-referrer"
          className="w-11 h-11 rounded-lg object-cover bg-[#242424] shrink-0"
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate">{entry.title}</p>
          <p className="text-xs text-zinc-400 truncate tabular-nums">
            {entry.artist} · {entry.format} {entry.quality} ·{' '}
            {entry.duration > 0 ? `${formatTime(entry.duration)} · ` : ''}
            {formatBytes(entry.sizeBytes)}
            {entry.isFullTrack ? ' · Completa' : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onPlayVaultEntry(entry, 'audio')}
          aria-label="Reproducir audio"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <Play className="w-4 h-4 fill-current" />
        </button>
        {entry.hasVideo && (
          <button
            type="button"
            onClick={() => onPlayVaultEntry(entry, 'video')}
            aria-label="Reproducir video"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
          >
            <Video className="w-4 h-4" />
          </button>
        )}
        <a
          href={`/api/vault/file/${encodeURIComponent(entry.filename)}?download=1`}
          download={entry.filename}
          aria-label="Guardar archivo"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
        >
          <Download className="w-4 h-4" />
        </a>
        <button
          type="button"
          onClick={() => onDeleteVaultEntry(entry.id)}
          aria-label="Eliminar de la bóveda"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  const uniqueMusicVault = musicVaultItems.filter((v) => !musicTrackIds.has(v.id));
  const uniqueVideoVault = videoVaultItems.filter((v) => !videoTrackIds.has(v.id));

  return (
    <div className="space-y-6 pb-8">
      <header className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white flex items-center gap-2.5">
            <FolderOpen className="w-7 h-7 text-[var(--sonora-accent)] shrink-0" />
            <span>Carpeta de Descargas</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            Descargas/Sonora · Bóveda ({formatBytes(vaultBytes)}) · Caché local ({formatBytes(storageBytes)})
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeFolder !== 'overview' && (
            <button
              type="button"
              onClick={() => setActiveFolder('overview')}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Todas las carpetas</span>
            </button>
          )}
          {hasCompleted && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="min-h-[40px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 transition-colors"
            >
              Limpiar completadas
            </button>
          )}
        </div>
      </header>

      {/* Folder Tabs */}
      <nav aria-label="Carpetas de descargas" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'overview', label: 'Descargas', count: offlineTracks.length + vaultItems.filter((v) => !musicTrackIds.has(v.id) && !videoTrackIds.has(v.id)).length },
            { id: 'music', label: 'Música / MP3', count: musicTotalCount },
            { id: 'videos', label: 'Videos', count: videoTotalCount },
            { id: 'albums', label: 'Álbumes', count: downloadedAlbums.length },
          ] as Array<{ id: DownloadFolderTab; label: string; count: number }>
        ).map((tab) => {
          const active = activeFolder === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFolder(tab.id)}
              className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-2 transition-all shrink-0 ${
                active
                  ? 'bg-[var(--sonora-accent)] text-black shadow-sm'
                  : 'bg-[#242424] hover:bg-[#303030] text-zinc-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                  active ? 'bg-black/20 text-black' : 'bg-white/10 text-zinc-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Visible Folders Grid (always shown on overview) */}
      {activeFolder === 'overview' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Folder className="w-4 h-4 text-[var(--sonora-accent)]" />
              <span>Carpetas visibles en Descargas</span>
            </h2>
            <span className="text-[11px] font-mono text-zinc-400">Descargas/Sonora/</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Folder 1: Música / MP3 */}
            <button
              type="button"
              onClick={() => setActiveFolder('music')}
              className="group p-4 rounded-2xl bg-[#181818] hover:bg-[#222222] border border-white/10 hover:border-[var(--sonora-accent)]/50 text-left transition-all flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Music className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                  {formatBytes(musicTotalBytes)}
                </span>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Música / MP3</p>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {musicTotalCount} {musicTotalCount === 1 ? 'canción' : 'canciones'} · Descargas/Sonora/Musica
                </p>
              </div>
            </button>

            {/* Folder 2: Videos */}
            <button
              type="button"
              onClick={() => setActiveFolder('videos')}
              className="group p-4 rounded-2xl bg-[#181818] hover:bg-[#222222] border border-white/10 hover:border-sky-400/50 text-left transition-all flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Video className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                  {formatBytes(videoTotalBytes)}
                </span>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Videos</p>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {videoTotalCount} {videoTotalCount === 1 ? 'video' : 'videos'} · Descargas/Sonora/Videos
                </p>
              </div>
            </button>

            {/* Folder 3: Álbumes */}
            <button
              type="button"
              onClick={() => setActiveFolder('albums')}
              className="group p-4 rounded-2xl bg-[#181818] hover:bg-[#222222] border border-white/10 hover:border-violet-400/50 text-left transition-all flex flex-col gap-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Disc3 className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                  {downloadedAlbums.length} {downloadedAlbums.length === 1 ? 'álbum' : 'álbumes'}
                </span>
              </div>
              <div>
                <p className="text-sm font-bold text-white">Álbumes descargados</p>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  Organizados por álbum y artista
                </p>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* MUSIC / MP3 FOLDER VIEW */}
      {activeFolder === 'music' && (
        <section className="space-y-4">
          <div className="rounded-2xl bg-[#181818] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                <Music className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white">Carpeta Música / MP3</h2>
                <p className="text-xs text-zinc-400 font-mono truncate">
                  Descargas/Sonora/Musica · {musicTotalCount} archivos · {formatBytes(musicTotalBytes)}
                </p>
              </div>
            </div>
            {musicTotalCount > 0 && (
              <button
                type="button"
                onClick={handlePlayAllMusic}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Reproducir carpeta</span>
              </button>
            )}
          </div>

          {musicTotalCount === 0 ? (
            <div className="p-8 rounded-2xl bg-[#181818] border border-white/5 text-center space-y-1.5">
              <Music className="w-7 h-7 text-zinc-500 mx-auto" />
              <p className="text-sm font-semibold text-zinc-200">Aún no hay canciones MP3 en esta carpeta</p>
              <p className="text-xs text-zinc-400">
                Cuando descargues audio/MP3 se guardará aquí y en la carpeta visible <span className="font-mono text-zinc-300">Descargas/Sonora/Musica</span>.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] border border-white/10 overflow-hidden">
              {musicOfflineTracks.map(renderTrackRow)}
              {uniqueMusicVault.map(renderVaultRow)}
            </div>
          )}
        </section>
      )}

      {/* VIDEOS FOLDER VIEW */}
      {activeFolder === 'videos' && (
        <section className="space-y-4">
          <div className="rounded-2xl bg-[#181818] border border-white/10 p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
              <Video className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Carpeta Videos</h2>
              <p className="text-xs text-zinc-400 font-mono truncate">
                Descargas/Sonora/Videos · {videoTotalCount} archivos · {formatBytes(videoTotalBytes)}
              </p>
            </div>
          </div>

          {videoTotalCount === 0 ? (
            <div className="p-8 rounded-2xl bg-[#181818] border border-white/5 text-center space-y-1.5">
              <Video className="w-7 h-7 text-zinc-500 mx-auto" />
              <p className="text-sm font-semibold text-zinc-200">Aún no hay videos descargados</p>
              <p className="text-xs text-zinc-400">
                Los videos que descargues se guardarán aparte en la carpeta visible <span className="font-mono text-zinc-300">Descargas/Sonora/Videos</span>.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] border border-white/10 overflow-hidden">
              {videoOfflineTracks.map(renderTrackRow)}
              {uniqueVideoVault.map(renderVaultRow)}
            </div>
          )}
        </section>
      )}

      {/* ALBUMS FOLDER VIEW */}
      {activeFolder === 'albums' && (
        <section className="space-y-4">
          <div className="rounded-2xl bg-[#181818] border border-white/10 p-4 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0">
              <Disc3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Álbumes descargados</h2>
              <p className="text-xs text-zinc-400 truncate">
                {downloadedAlbums.length}{' '}
                {downloadedAlbums.length === 1 ? 'álbum guardado' : 'álbumes guardados'} · Toca un álbum para ver o reproducir sus canciones
              </p>
            </div>
          </div>

          {downloadedAlbums.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#181818] border border-white/5 text-center space-y-1.5">
              <Disc3 className="w-7 h-7 text-zinc-500 mx-auto" />
              <p className="text-sm font-semibold text-zinc-200">Aún no tienes álbumes descargados</p>
              <p className="text-xs text-zinc-400">
                Descarga álbumes completos o canciones sueltas y aparecerán agrupados aquí por álbum.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {downloadedAlbums.map((album) => {
                const isExpanded = expandedAlbumKey === album.key;
                return (
                  <div
                    key={album.key}
                    className="rounded-2xl bg-[#181818] border border-white/10 overflow-hidden"
                  >
                    <div className="p-4 flex items-center justify-between gap-3">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setExpandedAlbumKey(isExpanded ? null : album.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setExpandedAlbumKey(isExpanded ? null : album.key);
                          }
                        }}
                        className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <img
                          src={album.coverUrl || COVER_MIDNIGHT}
                          alt={album.albumName}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-xl object-cover bg-[#242424] shrink-0 shadow-md"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{album.albumName}</p>
                          <p className="text-xs text-zinc-400 truncate mt-0.5 tabular-nums">
                            {album.artist} · {album.totalCount}{' '}
                            {album.totalCount === 1 ? 'canción' : 'canciones'}
                            {album.totalBytes > 0 ? ` · ${formatBytes(album.totalBytes)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePlayAlbum(album)}
                          aria-label={`Reproducir álbum ${album.albumName}`}
                          className="min-w-[38px] min-h-[38px] rounded-full bg-[var(--sonora-accent)] hover:brightness-110 text-black flex items-center justify-center transition-all"
                        >
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedAlbumKey(isExpanded ? null : album.key)}
                          aria-label={isExpanded ? 'Ocultar canciones' : 'Ver canciones del álbum'}
                          className="min-w-[36px] min-h-[36px] rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 flex items-center justify-center"
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAlbum(album)}
                          aria-label={`Eliminar álbum ${album.albumName}`}
                          title="Eliminar álbum descargado"
                          className="min-w-[36px] min-h-[36px] rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-white/5 bg-[#121212] divide-y divide-white/5">
                        {album.tracks.map(renderTrackRow)}
                        {album.vaultEntries.map(renderVaultRow)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* OVERVIEW SECTIONS (keep all existing functionality intact!) */}
      {activeFolder === 'overview' && (
        <>
          {/* Media & MP3 Storage Permission Request Banner */}
          {mediaPermission !== 'granted' ? (
            <section className="rounded-2xl bg-[var(--sonora-accent)]/10 border border-[var(--sonora-accent)]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--sonora-accent)]/20 flex items-center justify-center text-[var(--sonora-accent)] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white">
                    Permitir descargas de MP3, audio y video en tu teléfono
                  </h2>
                  <p className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                    {mediaPermission === 'denied'
                      ? 'El permiso fue rechazado anteriormente. Tócalo para volver a solicitarlo o habilítalo en Ajustes → Apps → Sonora → Permisos.'
                      : 'Concede permiso de almacenamiento multimedia para guardar canciones MP3 en Descargas/Sonora/Musica y videos en Descargas/Sonora/Videos.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRequestMediaPermissions}
                className="min-h-[44px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Conceder permiso</span>
              </button>
            </section>
          ) : (
            <section className="rounded-2xl bg-[#181818] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-zinc-200 min-w-0">
                <WifiOff className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
                <span className="truncate">
                  Permiso activo · {offlineTracks.length} {offlineTracks.length === 1 ? 'pista lista' : 'pistas listas'} sin conexión
                  {standaloneApk ? ' (Descargas/Sonora/Musica y Videos)' : ''}
                </span>
              </div>
              <span className="text-[11px] font-semibold text-[var(--sonora-accent)] shrink-0">Activo</span>
            </section>
          )}

          {/* Special App Archive (.sonorapack & sonora_vault/vault_manifest.json) */}
          <section className="rounded-2xl bg-[#181818] border border-white/10 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#242424] flex items-center justify-center text-[var(--sonora-accent)] shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white">
                    Archivo Especial de Sonora (Canciones Completas)
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                    Cada canción o video completo descargado se guarda automáticamente en el archivo maestro de la app{' '}
                    <span className="font-mono text-zinc-300">sonora_vault/vault_manifest.json</span>. También puedes exportar o cargar toda tu colección en un único archivo portátil <span className="font-mono text-zinc-300">.sonorapack</span>.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/api/vault/export"
                  download="sonora_coleccion.sonorapack"
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-2 transition-all whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Exportar .sonorapack</span>
                </a>

                <label className="min-h-[42px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap">
                  <Upload className="w-4 h-4" />
                  <span>Cargar .sonorapack</span>
                  <input
                    type="file"
                    accept=".sonorapack,application/json"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onImportSonorapack(file);
                        e.target.value = '';
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {vaultItems.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#121212] border border-white/5 text-xs text-zinc-400">
                Tu Archivo Especial aún no tiene descargas guardadas. Busca cualquier canción o video y pulsa <strong>Descargar</strong> para añadirla aquí automáticamente.
              </div>
            ) : (
              <div className="divide-y divide-white/5 rounded-xl bg-[#121212] border border-white/5 overflow-hidden">
                {vaultItems.map(renderVaultRow)}
              </div>
            )}
          </section>

          {/* Storage Summary Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-[#181818] border border-white/5">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <HardDrive className="w-4 h-4 text-[var(--sonora-accent)]" />
                <span>Archivo Especial (Bóveda)</span>
              </div>
              <p className="text-xl font-bold text-white mt-1.5 tabular-nums">
                {vaultItems.length} archivos · {formatBytes(vaultBytes)}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#181818] border border-white/5">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Music className="w-4 h-4 text-[var(--sonora-accent)]" />
                <span>Total en biblioteca offline</span>
              </div>
              <p className="text-xl font-bold text-white mt-1.5 tabular-nums">{offlineTracks.length} pistas</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#181818] border border-white/5">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Download className="w-4 h-4 text-[var(--sonora-accent)]" />
                <span>Descargas en progreso</span>
              </div>
              <p className="text-xl font-bold text-white mt-1.5 tabular-nums">
                {activeTasks.filter((t) => t.status === 'downloading' || t.status === 'queued').length} activas
              </p>
            </div>
          </section>

          {/* Active & Recent Download Queue */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-white">Cola de descargas</h2>
            {activeTasks.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#181818] border border-white/5 text-center space-y-1">
                <p className="text-sm font-medium text-zinc-300">No hay descargas activas en este momento</p>
                <p className="text-xs text-zinc-400">
                  Pulsa Descargar en cualquier canción o video para guardarlo en Descargas/Sonora/Musica o Videos.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeTasks.map((task) => {
                  const isRunning = task.status === 'downloading' || task.status === 'queued';
                  const isPaused = task.status === 'paused';
                  const isDone = task.status === 'completed';
                  const isError = task.status === 'error';

                  return (
                    <div
                      key={task.id}
                      className="p-4 rounded-2xl bg-[#181818] border border-white/10 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={task.coverUrl}
                            alt={task.title}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover shrink-0 bg-[#242424]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{task.title}</p>
                            <p className="text-xs text-zinc-400 truncate tabular-nums">
                              {task.mode === 'video' ? 'Video' : 'Audio'} · {task.formatLabel} · {task.qualityLabel}
                              {task.totalBytes > 0 ? ` · ${formatBytes(task.totalBytes)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {isRunning && (
                            <button
                              type="button"
                              onClick={() => onPauseTask(task.id)}
                              aria-label="Pausar descarga"
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#303030] text-white"
                            >
                              <Pause className="w-4 h-4" />
                            </button>
                          )}
                          {isPaused && (
                            <button
                              type="button"
                              onClick={() => onResumeTask(task.id)}
                              aria-label="Reanudar descarga"
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                            >
                              <Play className="w-4 h-4 fill-current" />
                            </button>
                          )}
                          {isError && (
                            <button
                              type="button"
                              onClick={() => onRetryTask(task.id)}
                              aria-label="Reintentar descarga"
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#303030] text-amber-400"
                            >
                              <RotateCw className="w-4 h-4" />
                            </button>
                          )}
                          {isDone ? (
                            <div className="flex items-center gap-1.5">
                              {(task.vaultFilename || task.downloadBlobUrl) && (
                                <a
                                  href={
                                    task.vaultFilename
                                      ? `/api/vault/file/${encodeURIComponent(task.vaultFilename)}?download=1`
                                      : task.downloadBlobUrl
                                  }
                                  download={task.filename}
                                  className="min-h-[36px] px-3 rounded-lg bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Guardar {task.formatLabel}</span>
                                </a>
                              )}
                              <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[var(--sonora-accent)] px-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Lista</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => onCancelTask(task.id)}
                                aria-label="Eliminar de descargas"
                                title="Eliminar de la lista"
                                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onCancelTask(task.id)}
                              aria-label="Cancelar o eliminar descarga"
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/5"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-[width] duration-200"
                            style={{
                              width: `${task.progress}%`,
                              backgroundColor: isError ? '#F43F5E' : 'var(--sonora-accent)',
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                          <span>
                            {isError
                              ? task.errorMessage || 'Error de conexión'
                              : isPaused
                                ? 'En pausa'
                                : isDone
                                  ? standaloneApk
                                    ? task.mode === 'video'
                                      ? 'Guardado en Descargas/Sonora/Videos'
                                      : 'Guardado en Descargas/Sonora/Musica'
                                    : 'Lista offline · Toca Guardar si no inició automáticamente'
                                  : task.downloadedBytes === 0
                                    ? standaloneApk
                                      ? `Descargando ${task.mode === 'video' ? 'Video MP4' : task.formatLabel} directamente...`
                                      : `Convirtiendo ${task.mode === 'video' ? 'Video MP4' : task.formatLabel} con FFmpeg...`
                                    : `${formatBytes(task.downloadedBytes)} / ${formatBytes(task.totalBytes)}`}
                          </span>
                          <span>
                            {isRunning && task.speedBytesPerSec > 0
                              ? `${formatBytes(task.speedBytesPerSec)}/s · `
                              : ''}
                            {isRunning && task.downloadedBytes === 0 ? 'Procesando' : `${Math.round(task.progress)}%`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Offline Vault */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-white">Todas las pistas offline</h2>
            {offlineTracks.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#181818] border border-white/5 text-center text-xs text-zinc-400">
                No hay pistas offline guardadas todavía.
              </div>
            ) : (
              <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] overflow-hidden">
                {offlineTracks.map(renderTrackRow)}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
