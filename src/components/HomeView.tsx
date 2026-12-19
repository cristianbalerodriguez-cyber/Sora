import React, { useRef, useState } from 'react';
import {
  Bell,
  Clock,
  Download,
  Image as ImageIcon,
  ListMusic,
  Loader2,
  Paintbrush,
  RefreshCw,
  RotateCcw,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { AppSettings, MediaItem, NotificationItem, Playlist } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';
import { FEATURED_ARTISTS, FEATURED_PLAYLIST_QUERIES } from '../services/artistPlaylistApi';
import { TimeContextInfo } from '../services/trendingApi';
import { CustomAvatar } from './CustomAvatar';
import { GlowingPlayButton } from './GlowingPlayButton';
import { formatTime } from './MiniPlayer';

export const HOME_BG_PRESETS: Array<{ id: string; name: string; css: string }> = [
  { id: 'classic', name: 'Negro Clásico', css: 'linear-gradient(180deg, #181818 0%, #121212 45%, #0A0A0A 100%)' },
  { id: 'emerald', name: 'Verde Sonora', css: 'linear-gradient(160deg, #0D3B26 0%, #121212 55%, #090D0B 100%)' },
  { id: 'midnight', name: 'Azul Noche', css: 'linear-gradient(160deg, #13294B 0%, #111520 55%, #090B10 100%)' },
  { id: 'violet', name: 'Púrpura Neón', css: 'linear-gradient(160deg, #321652 0%, #14101C 55%, #09070D 100%)' },
  { id: 'crimson', name: 'Carmesí', css: 'linear-gradient(160deg, #4A1520 0%, #161012 55%, #0A0708 100%)' },
  { id: 'ocean', name: 'Océano Oscuro', css: 'linear-gradient(160deg, #0C3A42 0%, #0E1719 55%, #070B0C 100%)' },
];

type HomeFilter = 'all' | 'music' | 'downloads' | 'mixes';

const MIX_STRIPE_COLORS = ['#C4F4D1', '#D5C7FA', '#FCE2A9', '#BCE9FA', '#FBCFE8', '#D9F99D'];

interface HomeViewProps {
  tracks: MediaItem[];
  trendingTracks: MediaItem[];
  trendingContext: TimeContextInfo;
  loadingTrending: boolean;
  playlists: Playlist[];
  notifications: NotificationItem[];
  currentTrackId?: string;
  isPlaying: boolean;
  appSettings: AppSettings;
  customBgImageUrl: string | null;
  customAvatarImageUrl: string | null;
  onChangeAppSettings: (next: AppSettings) => void;
  onUploadBgImage: (file: File) => void | Promise<unknown>;
  onResetBgImage: () => void;
  onOpenAvatarSettings: () => void;
  onOpenReleaseDetail: (track: MediaItem) => void;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayQueue: (queueTracks: MediaItem[], startIndex?: number, label?: string) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onOpenDownload: (track: MediaItem) => void;
  onDeleteTrack: (id: string) => void;
  onRefreshTrending: () => void;
  onOpenExplore: (mode: 'artists' | 'playlists', query?: string) => void;
  onOpenSettings: () => void;
  onOpenApkCenter: () => void;
  onMarkNotificationsRead: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  tracks,
  trendingTracks,
  trendingContext,
  loadingTrending,
  playlists,
  notifications,
  currentTrackId,
  isPlaying,
  appSettings,
  customBgImageUrl,
  customAvatarImageUrl,
  onChangeAppSettings,
  onUploadBgImage,
  onResetBgImage,
  onOpenAvatarSettings,
  onOpenReleaseDetail,
  onPlayTrack,
  onPlayQueue,
  onPlayPlaylist,
  onOpenDownload,
  onDeleteTrack,
  onRefreshTrending,
  onOpenExplore,
  onOpenApkCenter,
  onMarkNotificationsRead,
}) => {
  const [activeFilter, setActiveFilter] = useState<HomeFilter>('all');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const fullTracksOnly = tracks.filter(
    (t) => t.isFullTrack !== false && (t.isLocalImport || t.duration === 0 || t.duration > 35)
  );

  const recentTracks = [...fullTracksOnly]
    .sort((a, b) => (b.lastPlayedAt || b.addedAt) - (a.lastPlayedAt || a.addedAt))
    .slice(0, 10);

  const downloadedTracks = fullTracksOnly.filter((t) => t.isDownloaded);
  const videoTracks = fullTracksOnly.filter((t) => t.hasVideo);

  const quickAccessItems = [
    ...playlists.slice(0, 2).map((pl) => ({
      id: pl.id,
      title: pl.name,
      coverUrl: pl.coverUrl,
      type: 'playlist' as const,
      playlist: pl,
    })),
    ...(recentTracks.length > 0 ? recentTracks : trendingTracks).slice(0, 6).map((t) => ({
      id: t.id,
      title: t.title,
      coverUrl: t.coverUrl,
      type: 'track' as const,
      track: t,
    })),
  ].slice(0, 6);

  const filters: Array<{ id: HomeFilter; label: string }> = [
    { id: 'all', label: 'Todas' },
    { id: 'music', label: 'Música' },
    { id: 'downloads', label: 'Descargas' },
    { id: 'mixes', label: 'Mixes' },
  ];

  const showMusicSections = activeFilter === 'all' || activeFilter === 'music';
  const showDownloadsSection = activeFilter === 'all' || activeFilter === 'downloads';
  const showMixesSection = activeFilter === 'all' || activeFilter === 'mixes';

  return (
    <div className="space-y-7 pb-8">
      {/* Top Spotify-Style Header: Customizable Avatar Circle + Filter Pills (Space reserved right for pinned Buscar button) */}
      <header className="flex flex-col gap-3 pt-1">
        <div className="flex items-center justify-between gap-2 pr-24 sm:pr-28">
          <div className="flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar py-0.5">
            <CustomAvatar
              settings={appSettings}
              customAvatarImageUrl={customAvatarImageUrl}
              size="md"
              onClick={onOpenAvatarSettings}
              title={
                appSettings.profileName?.trim()
                  ? `${appSettings.profileName.trim()} · Toca para personalizar`
                  : 'Toca para personalizar tu icono o poner una foto'
              }
            />

            <div className="flex items-center gap-2 shrink-0">
              {filters.map((f) => {
                const active = activeFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveFilter(f.id)}
                    className={`min-h-[36px] px-4 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                      active
                        ? 'bg-[var(--sonora-accent)] text-black shadow-sm'
                        : 'bg-[#2A2A2A]/90 hover:bg-[#363636] text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quiet secondary toolbar row for existing utilities */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-zinc-400 truncate">
            {appSettings.profileName?.trim() ? (
              <>
                <span className="text-zinc-200 font-semibold">Hola, {appSettings.profileName.trim()}</span>{' '}
                <span aria-hidden="true">·</span>{' '}
              </>
            ) : null}
            {trendingContext.title} <span aria-hidden="true">·</span> {trendingContext.timeLabel}
          </p>

          <div className="flex items-center gap-1 relative shrink-0">
            <div className="lg:hidden">
              <PWAInstallButton compact onOpenApkCenter={onOpenApkCenter} />
            </div>
            <button
              type="button"
              onClick={() => {
                setShowBgPicker((v) => !v);
                setShowHistory(false);
                setShowNotifications(false);
              }}
              aria-label="Personalizar fondo de inicio"
              title="Personalizar fondo"
              className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full transition-colors ${
                showBgPicker ? 'bg-white/15 text-[var(--sonora-accent)]' : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Paintbrush className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowNotifications((v) => !v);
                setShowHistory(false);
                setShowBgPicker(false);
                onMarkNotificationsRead();
              }}
              aria-label="Notificaciones"
              className="relative min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--sonora-accent)]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowHistory((v) => !v);
                setShowNotifications(false);
                setShowBgPicker(false);
              }}
              aria-label="Historial de reproducción"
              className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full transition-colors ${
                showHistory ? 'bg-white/15 text-white' : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <Clock className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onRefreshTrending}
              disabled={loadingTrending}
              aria-label="Actualizar más escuchadas"
              title="Actualizar en tiempo real"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loadingTrending ? 'animate-spin' : ''}`} />
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-10 z-30 w-80 rounded-2xl bg-[#202020] border border-white/10 shadow-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Notificaciones</h3>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-xs text-zinc-400 hover:text-white"
                  >
                    Cerrar
                  </button>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-zinc-400 py-3">Sin notificaciones recientes.</p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-xl bg-[#161616]">
                        <p className="text-xs font-semibold text-white">{n.title}</p>
                        <p className="text-xs text-zinc-400 mt-0.5">{n.detail}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Inline Background Customization Panel */}
      {showBgPicker && (
        <section className="rounded-2xl bg-[#181818]/92 backdrop-blur-md border border-white/10 p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Paintbrush className="w-4 h-4 text-[var(--sonora-accent)]" />
              <h2 className="text-sm font-bold text-white">Personalizar fondo de inicio</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowBgPicker(false)}
              aria-label="Cerrar personalización"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {HOME_BG_PRESETS.map((preset) => {
              const active = appSettings.homeBgType === 'preset' && appSettings.homeBgPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChangeAppSettings({
                      ...appSettings,
                      homeBgType: 'preset',
                      homeBgPreset: preset.id,
                    })
                  }
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-colors ${
                    active
                      ? 'border-[var(--sonora-accent)] bg-white/10'
                      : 'border-white/10 bg-[#121212] hover:border-white/25'
                  }`}
                >
                  <span
                    className="w-full h-9 rounded-lg border border-white/10"
                    style={{ background: preset.css }}
                  />
                  <span className="text-[11px] font-medium text-zinc-200 truncate w-full text-center">
                    {preset.name}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={bgFileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setUploadingBg(true);
                try {
                  await onUploadBgImage(file);
                } finally {
                  setUploadingBg(false);
                }
              }}
            />
            <button
              type="button"
              disabled={uploadingBg}
              onClick={() => bgFileInputRef.current?.click()}
              className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-70 text-xs font-bold text-black inline-flex items-center gap-2 cursor-pointer transition-all"
            >
              {uploadingBg ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
              <span>{uploadingBg ? 'Cargando fondo...' : 'Subir foto o imagen de fondo'}</span>
            </button>

            <label className="min-h-[42px] px-3.5 rounded-xl bg-[#242424] hover:bg-[#303030] border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer">
              <input
                type="color"
                value={appSettings.homeBgColor || '#121212'}
                onChange={(e) =>
                  onChangeAppSettings({
                    ...appSettings,
                    homeBgType: 'color',
                    homeBgColor: e.target.value,
                  })
                }
                className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
              />
              <span>Color libre</span>
            </label>

            <button
              type="button"
              onClick={onResetBgImage}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer</span>
            </button>
          </div>

          {appSettings.homeBgType === 'image' && customBgImageUrl && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-300">
                  <span>Oscuridad (legibilidad)</span>
                  <span className="font-mono tabular-nums">{appSettings.homeBgDim}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  value={appSettings.homeBgDim}
                  onChange={(e) =>
                    onChangeAppSettings({ ...appSettings, homeBgDim: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--sonora-accent)]"
                />
              </label>

              <label className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-300">
                  <span>Desenfoque</span>
                  <span className="font-mono tabular-nums">{appSettings.homeBgBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={appSettings.homeBgBlur}
                  onChange={(e) =>
                    onChangeAppSettings({ ...appSettings, homeBgBlur: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--sonora-accent)]"
                />
              </label>
            </div>
          )}
        </section>
      )}

      {/* Inline Listening History Panel */}
      {showHistory && (
        <section className="rounded-2xl bg-[#181818] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Historial reciente</h2>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs font-medium text-zinc-400 hover:text-white"
            >
              Ocultar
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {recentTracks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onPlayTrack(t)}
                className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 text-left transition-colors"
              >
                <img
                  src={t.coverUrl}
                  alt={t.title}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{t.title}</p>
                  <p className="text-xs text-zinc-400 truncate">
                    {t.artist} <span aria-hidden="true">·</span> {t.format}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 2-Column Compact Quick Access Grid (matching Screenshot 3) */}
      {quickAccessItems.length > 0 && (
        <section aria-label="Acceso rápido">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-2.5">
            {quickAccessItems.map((item) => {
              const active = item.type === 'track' && item.track.id === currentTrackId;
              return (
                <div
                  key={item.id}
                  onClick={() =>
                    item.type === 'playlist'
                      ? onPlayPlaylist(item.playlist)
                      : onPlayTrack(item.track)
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      item.type === 'playlist' ? onPlayPlaylist(item.playlist) : onPlayTrack(item.track);
                    }
                  }}
                  className="group flex items-center justify-between gap-2.5 h-14 sm:h-16 pr-2.5 rounded-md bg-[#262626]/92 hover:bg-[#323232] transition-colors overflow-hidden cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 h-full">
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-14 sm:w-16 h-full object-cover shrink-0 bg-[#181818]"
                    />
                    <span
                      className={`text-xs sm:text-sm font-bold line-clamp-2 leading-tight ${
                        active ? 'text-[var(--sonora-accent)]' : 'text-white'
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>

                  {active && isPlaying ? (
                    <span className="flex items-end gap-[2px] h-3.5 shrink-0" aria-hidden="true">
                      <span className="w-[3px] h-full rounded-full bg-[var(--sonora-accent)] sonora-eq-bar" />
                      <span className="w-[3px] h-full rounded-full bg-[var(--sonora-accent)] sonora-eq-bar" style={{ animationDelay: '0.2s' }} />
                      <span className="w-[3px] h-full rounded-full bg-[var(--sonora-accent)] sonora-eq-bar" style={{ animationDelay: '0.4s' }} />
                    </span>
                  ) : (
                    <span className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <GlowingPlayButton
                        skinId={appSettings.playButtonSkinId}
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          item.type === 'playlist' ? onPlayPlaylist(item.playlist) : onPlayTrack(item.track);
                        }}
                      />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Spotlight Mix Cards matching Screenshot 3 ("Más escuchadas" with pastel bottom stripe labels) */}
      {showMusicSections && (
        <section className="space-y-3.5" aria-label={trendingContext.title}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight truncate">
              {trendingContext.title}
            </h2>
            {trendingTracks.length > 0 && (
              <GlowingPlayButton
                skinId={appSettings.playButtonSkinId}
                size="md"
                isPlaying={trendingTracks.some((t) => t.id === currentTrackId) && isPlaying}
                onClick={() => onPlayQueue(trendingTracks, 0, trendingContext.title)}
                ariaLabel={`Reproducir ${trendingContext.title}`}
              />
            )}
          </div>

          {loadingTrending && trendingTracks.length === 0 ? (
            <div className="rounded-2xl bg-[#181818]/90 border border-white/10 p-8 flex flex-col items-center gap-2.5 text-zinc-300">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
              <p className="text-xs font-medium">Cargando las canciones más escuchadas en tiempo real...</p>
            </div>
          ) : trendingTracks.length === 0 ? (
            <div className="rounded-2xl bg-[#181818]/90 border border-white/10 p-6 text-center space-y-2.5">
              <p className="text-sm font-semibold text-zinc-200">
                No se pudieron cargar las más escuchadas ahora. Revisa tu conexión o pulsa actualizar.
              </p>
              <button
                type="button"
                onClick={onRefreshTrending}
                className="min-h-[38px] px-4 rounded-full bg-[var(--sonora-accent)] text-xs font-bold text-black inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </button>
            </div>
          ) : (
            <>
              {/* Horizontal Spotlight Cards with pastel label bar (Screenshot 3 style) */}
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {trendingTracks.slice(0, 8).map((song, idx) => {
                  const stripe = MIX_STRIPE_COLORS[idx % MIX_STRIPE_COLORS.length];
                  const active = song.id === currentTrackId;
                  return (
                    <div
                      key={song.id}
                      onClick={() => onOpenReleaseDetail(song)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && onOpenReleaseDetail(song)}
                      className="group w-36 sm:w-44 shrink-0 text-left space-y-2 cursor-pointer"
                    >
                      <div className="relative aspect-square rounded-md overflow-hidden bg-[#1E1E1E] shadow-lg">
                        <img
                          src={song.coverUrl}
                          alt={song.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <div
                          className="absolute bottom-3 left-0 right-0 flex items-center gap-1.5 pr-2 py-0.5 shadow-md"
                          style={{ backgroundColor: stripe }}
                        >
                          <span className="w-1.5 h-4 bg-black/25 shrink-0" />
                          <span className="text-[11px] sm:text-xs font-extrabold text-zinc-950 truncate">
                            {song.title}
                          </span>
                        </div>
                        <span
                          className={`absolute top-2 right-2 transition-opacity ${
                            active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <GlowingPlayButton
                            skinId={appSettings.playButtonSkinId}
                            isPlaying={active && isPlaying}
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPlayQueue(trendingTracks, idx, trendingContext.title);
                            }}
                          />
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300/90 line-clamp-2 leading-snug">
                        {song.artist}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Full compact list of live trending tracks with instant Play, Detail, Download, Delete */}
              <div className="divide-y divide-white/5 rounded-2xl bg-[#181818]/88 border border-white/10 overflow-hidden mt-2">
                {trendingTracks.slice(0, 12).map((song, idx) => {
                  const active = song.id === currentTrackId;
                  return (
                    <div
                      key={song.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2.5 hover:bg-white/5 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onPlayQueue(trendingTracks, idx, trendingContext.title)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <span className="w-5 text-center text-xs font-mono text-zinc-400 shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <img
                          src={song.coverUrl}
                          alt={song.title}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-md object-cover bg-[#242424] shrink-0"
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-bold truncate ${
                              active ? 'text-[var(--sonora-accent)]' : 'text-white'
                            }`}
                          >
                            {song.title}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate tabular-nums">
                            {song.artist}
                            {song.duration > 0 ? ` · ${formatTime(song.duration)}` : ''}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenDownload(song)}
                          aria-label={`Descargar ${song.title}`}
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#323232] text-zinc-200 hover:text-white transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTrack(song.id)}
                          aria-label={`Eliminar ${song.title}`}
                          title="Eliminar canción"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* Recientes Carousel matching Screenshot 3 */}
      {showMusicSections && (
        <MediaCarousel
          title="Recientes"
          items={recentTracks}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          playButtonSkinId={appSettings.playButtonSkinId}
          onPlayTrack={onPlayTrack}
          onOpenDetail={onOpenReleaseDetail}
          onOpenDownload={onOpenDownload}
          onDeleteTrack={onDeleteTrack}
        />
      )}

      {/* Tus descargas */}
      {showDownloadsSection && (
        <MediaCarousel
          title="Tus descargas"
          subtitle={`${downloadedTracks.length} archivos disponibles sin conexión`}
          items={downloadedTracks}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          playButtonSkinId={appSettings.playButtonSkinId}
          onPlayTrack={onPlayTrack}
          onOpenDetail={onOpenReleaseDetail}
          onOpenDownload={onOpenDownload}
          onDeleteTrack={onDeleteTrack}
        />
      )}

      {/* Videos guardados */}
      {showDownloadsSection && (
        <MediaCarousel
          title="Videos guardados"
          subtitle="Reproduce en modo Video o solo Audio en segundo plano"
          items={videoTracks}
          preferVideo
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          playButtonSkinId={appSettings.playButtonSkinId}
          onPlayTrack={onPlayTrack}
          onOpenDetail={onOpenReleaseDetail}
          onOpenDownload={onOpenDownload}
          onDeleteTrack={onDeleteTrack}
        />
      )}

      {/* Artistas que te gustan (matching Screenshot 3) */}
      {showMusicSections && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Artistas que te gustan
            </h2>
            <button
              type="button"
              onClick={() => onOpenExplore('artists')}
              className="text-xs font-bold text-zinc-300 hover:text-white shrink-0"
            >
              Mostrar todo
            </button>
          </div>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
            {FEATURED_ARTISTS.map((fa, idx) => {
              const stripe = MIX_STRIPE_COLORS[(idx + 1) % MIX_STRIPE_COLORS.length];
              return (
                <button
                  key={fa.name}
                  type="button"
                  onClick={() => onOpenExplore('artists', fa.name)}
                  className="group w-36 sm:w-40 shrink-0 text-left space-y-2"
                >
                  <div className="relative aspect-square rounded-md overflow-hidden bg-gradient-to-br from-[#2a2a2a] via-[#1c1c1c] to-[#0f0f0f] border border-white/5 flex items-center justify-center">
                    <span className="text-3xl font-display font-extrabold text-white/90 tracking-tight group-hover:scale-110 transition-transform">
                      {fa.name
                        .split(' ')
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    <div
                      className="absolute bottom-3 left-0 right-0 flex items-center gap-1.5 pr-2 py-0.5"
                      style={{ backgroundColor: stripe }}
                    >
                      <span className="w-1.5 h-4 bg-black/25 shrink-0" />
                      <span className="text-xs font-extrabold text-zinc-950 truncate">
                        {fa.name} Mix
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-400 truncate">{fa.genre}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Listas y Mixes */}
      {showMixesSection && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Tus mixes más escuchados
            </h2>
            <button
              type="button"
              onClick={() => onOpenExplore('playlists')}
              className="text-xs font-bold text-zinc-300 hover:text-white shrink-0"
            >
              Mostrar todo
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {FEATURED_PLAYLIST_QUERIES.map((fp, idx) => {
              const stripe = MIX_STRIPE_COLORS[(idx + 2) % MIX_STRIPE_COLORS.length];
              return (
                <button
                  key={fp.label}
                  type="button"
                  onClick={() => onOpenExplore('playlists', fp.query)}
                  className="group p-3.5 rounded-xl bg-[#1A1A1A] hover:bg-[#242424] border border-white/5 text-left transition-colors flex flex-col justify-between gap-3"
                >
                  <div
                    className="w-10 h-10 rounded-lg text-zinc-950 flex items-center justify-center shadow-sm"
                    style={{ backgroundColor: stripe }}
                  >
                    <ListMusic className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{fp.label}</p>
                    <p className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5">{fp.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Playlists personalizadas */}
      {showMixesSection && playlists.length > 0 && (
        <section className="space-y-3.5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Playlists personalizadas
          </h2>
          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => onPlayPlaylist(pl)}
                className="group w-36 sm:w-44 shrink-0 text-left space-y-2"
              >
                <div className="relative aspect-square rounded-md overflow-hidden bg-[#242424]">
                  <img
                    src={pl.coverUrl}
                    alt={pl.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                  <span className="absolute bottom-2 right-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                    <GlowingPlayButton skinId={appSettings.playButtonSkinId} size="sm" asBadge />
                  </span>
                </div>
                <p className="text-sm font-bold text-white truncate">{pl.name}</p>
                <p className="text-xs text-zinc-400 line-clamp-1">{pl.description}</p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

interface MediaCarouselProps {
  title: string;
  subtitle?: string;
  items: MediaItem[];
  preferVideo?: boolean;
  currentTrackId?: string;
  isPlaying: boolean;
  playButtonSkinId?: string;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onOpenDetail: (track: MediaItem) => void;
  onOpenDownload: (track: MediaItem) => void;
  onDeleteTrack: (id: string) => void;
}

const MediaCarousel: React.FC<MediaCarouselProps> = ({
  title,
  subtitle,
  items,
  preferVideo,
  currentTrackId,
  isPlaying,
  playButtonSkinId,
  onPlayTrack,
  onOpenDetail,
  onOpenDownload,
  onDeleteTrack,
}) => {
  if (items.length === 0) return null;

  return (
    <section className="space-y-3.5">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>

      <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
        {items.map((track) => {
          const active = track.id === currentTrackId;
          return (
            <div
              key={track.id}
              className="group w-36 sm:w-44 shrink-0 flex flex-col gap-2"
            >
              <div
                onClick={() => onOpenDetail(track)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onOpenDetail(track)}
                className="relative aspect-square rounded-md overflow-hidden bg-[#242424] cursor-pointer"
              >
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
                <span
                  className={`absolute bottom-2 right-2 transition-all ${
                    active ? 'opacity-100' : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                  }`}
                >
                  {preferVideo ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayTrack(track, 'video');
                      }}
                      className="w-9 h-9 rounded-full bg-[var(--sonora-accent)] text-black flex items-center justify-center shadow-xl"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  ) : (
                    <GlowingPlayButton
                      skinId={playButtonSkinId}
                      isPlaying={active && isPlaying}
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayTrack(track, 'audio');
                      }}
                    />
                  )}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onPlayTrack(track, preferVideo ? 'video' : 'audio')}
                className="text-left min-w-0"
              >
                <p
                  className={`text-sm font-bold truncate ${
                    active ? 'text-[var(--sonora-accent)]' : 'text-white'
                  }`}
                >
                  {track.title}
                </p>
                <p className="text-xs text-zinc-400 truncate mt-0.5">
                  {track.artist}
                </p>
              </button>

              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>{track.isDownloaded ? 'Offline' : track.format}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onOpenDownload(track)}
                    aria-label={`Descargar ${track.title}`}
                    className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTrack(track.id)}
                    aria-label={`Eliminar ${track.title}`}
                    title="Eliminar canción"
                    className="p-1.5 rounded-lg hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
