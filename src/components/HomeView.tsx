import React, { useState } from 'react';
import { Bell, Clock, Download, Image as ImageIcon, ListMusic, Paintbrush, Play, RotateCcw, Sparkles, Users, Video, Wand2, X } from 'lucide-react';
import { AppSettings, MediaItem, NotificationItem, Playlist } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';
import { FEATURED_ARTISTS, FEATURED_PLAYLIST_QUERIES } from '../services/artistPlaylistApi';

export const HOME_BG_PRESETS: Array<{ id: string; name: string; css: string }> = [
  { id: 'classic', name: 'Negro Clásico', css: 'linear-gradient(180deg, #181818 0%, #121212 45%, #0A0A0A 100%)' },
  { id: 'emerald', name: 'Verde Sonora', css: 'linear-gradient(160deg, #0D3B26 0%, #121212 55%, #090D0B 100%)' },
  { id: 'midnight', name: 'Azul Noche', css: 'linear-gradient(160deg, #13294B 0%, #111520 55%, #090B10 100%)' },
  { id: 'violet', name: 'Púrpura Neón', css: 'linear-gradient(160deg, #321652 0%, #14101C 55%, #09070D 100%)' },
  { id: 'crimson', name: 'Carmesí', css: 'linear-gradient(160deg, #4A1520 0%, #161012 55%, #0A0708 100%)' },
  { id: 'ocean', name: 'Océano Oscuro', css: 'linear-gradient(160deg, #0C3A42 0%, #0E1719 55%, #070B0C 100%)' },
];

interface HomeViewProps {
  tracks: MediaItem[];
  playlists: Playlist[];
  notifications: NotificationItem[];
  currentTrackId?: string;
  isPlaying: boolean;
  appSettings: AppSettings;
  customBgImageUrl: string | null;
  onChangeAppSettings: (next: AppSettings) => void;
  onUploadBgImage: (file: File) => void;
  onResetBgImage: () => void;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onOpenDownload: (track: MediaItem) => void;
  onOpenAiMode: () => void;
  onOpenAiMix: () => void;
  onOpenExplore: (mode: 'artists' | 'playlists', query?: string) => void;
  onOpenSettings: () => void;
  onOpenApkCenter: () => void;
  onMarkNotificationsRead: () => void;
}

function getDynamicGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Buenos días';
  if (hour >= 12 && hour < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

export const HomeView: React.FC<HomeViewProps> = ({
  tracks,
  playlists,
  notifications,
  currentTrackId,
  isPlaying,
  appSettings,
  customBgImageUrl,
  onChangeAppSettings,
  onUploadBgImage,
  onResetBgImage,
  onPlayTrack,
  onPlayPlaylist,
  onOpenDownload,
  onOpenAiMode,
  onOpenAiMix,
  onOpenExplore,
  onOpenApkCenter,
  onMarkNotificationsRead,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showBgPicker, setShowBgPicker] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const recentTracks = [...tracks]
    .sort((a, b) => (b.lastPlayedAt || b.addedAt) - (a.lastPlayedAt || a.addedAt))
    .slice(0, 6);

  const quickAccessItems = [
    ...playlists.slice(0, 2).map((pl) => ({
      id: pl.id,
      title: pl.name,
      coverUrl: pl.coverUrl,
      type: 'playlist' as const,
      playlist: pl,
    })),
    ...recentTracks.slice(0, 4).map((t) => ({
      id: t.id,
      title: t.title,
      coverUrl: t.coverUrl,
      type: 'track' as const,
      track: t,
    })),
  ].slice(0, 6);

  const downloadedTracks = tracks.filter((t) => t.isDownloaded);
  const videoTracks = tracks.filter((t) => t.hasVideo);

  return (
    <div className="space-y-8 pb-8">
      {/* Header with Dynamic Greeting + Notifications, History, Theme (space reserved on right for Search button) */}
      <header className="flex items-center justify-between gap-3 pt-2 pr-24 sm:pr-28">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white truncate">
          {getDynamicGreeting()}
        </h1>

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
            className={`min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full transition-colors ${
              showBgPicker ? 'bg-white/15 text-[var(--sonora-accent)]' : 'text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Paintbrush className="w-5 h-5" />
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
            className="relative min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[var(--sonora-accent)]" />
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
            className={`min-w-[42px] min-h-[42px] flex items-center justify-center rounded-full transition-colors ${
              showHistory ? 'bg-white/15 text-white' : 'text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Clock className="w-5 h-5" />
          </button>

          {/* Notifications Popover */}
          {showNotifications && (
            <div className="absolute right-0 top-12 z-30 w-80 rounded-2xl bg-[#202020] border border-white/10 shadow-2xl p-4 space-y-3">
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
      </header>

      {/* AI Discovery & Mix Quick Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onOpenAiMode}
          className="p-3.5 rounded-2xl bg-[#181818]/90 hover:bg-[#222222] border border-white/10 flex items-center gap-3 text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-[var(--sonora-accent)] text-black flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">Modo IA y búsqueda por audio</p>
            <p className="text-xs text-zinc-400 truncate">Encuentra canciones describiéndolas o escuchándolas</p>
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenAiMix}
          className="p-3.5 rounded-2xl bg-[#181818]/90 hover:bg-[#222222] border border-white/10 flex items-center gap-3 text-left transition-colors"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-500 text-white flex items-center justify-center shrink-0">
            <Wand2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">Crear Mix con IA</p>
            <p className="text-xs text-zinc-400 truncate">Mezcla canciones que te gustan en segundos</p>
          </div>
        </button>
      </section>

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
            <label className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-2 cursor-pointer transition-all">
              <ImageIcon className="w-4 h-4" />
              <span>Subir foto o imagen de fondo</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onUploadBgImage(file);
                    e.target.value = '';
                  }
                }}
              />
            </label>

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

          {(appSettings.homeBgType === 'image' && customBgImageUrl) && (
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

      {/* Inline Listening History Panel when toggled */}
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

      {/* 2-Column Quick Access Grid (Top 6) */}
      <section aria-label="Acceso rápido">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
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
                className="group flex items-center justify-between gap-3 h-14 sm:h-16 pr-3 rounded-lg bg-[#202020] hover:bg-[#2A2A2A] transition-colors overflow-hidden cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 h-full">
                  <img
                    src={item.coverUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-14 sm:w-16 h-full object-cover shrink-0 bg-[#181818]"
                  />
                  <span
                    className={`text-xs sm:text-sm font-bold line-clamp-2 ${
                      active ? 'text-[var(--sonora-accent)]' : 'text-white'
                    }`}
                  >
                    {item.title}
                  </span>
                </div>
                <span className="w-9 h-9 rounded-full bg-[var(--sonora-accent)] text-black flex items-center justify-center opacity-0 group-hover:opacity-100 shadow-lg transition-opacity shrink-0">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Horizontal Carousel 1: Escuchado recientemente */}
      <MediaCarousel
        title="Escuchado recientemente"
        items={recentTracks}
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        onPlayTrack={onPlayTrack}
        onOpenDownload={onOpenDownload}
      />

      {/* Horizontal Carousel 2: Tus descargas */}
      <MediaCarousel
        title="Tus descargas"
        subtitle={`${downloadedTracks.length} archivos disponibles sin conexión`}
        items={downloadedTracks}
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        onPlayTrack={onPlayTrack}
        onOpenDownload={onOpenDownload}
      />

      {/* Horizontal Carousel 3: Videos guardados */}
      <MediaCarousel
        title="Videos guardados"
        subtitle="Reproduce en modo Video o solo Audio en segundo plano"
        items={videoTracks}
        preferVideo
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        onPlayTrack={onPlayTrack}
        onOpenDownload={onOpenDownload}
      />

      {/* Horizontal Carousel 4: Artistas populares (estilo Spotify) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[var(--sonora-accent)]" />
              <span>Artistas populares</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Canciones más famosas, álbumes originales y listas de cada artista
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenExplore('artists')}
            className="text-xs font-bold text-[var(--sonora-accent)] hover:underline shrink-0"
          >
            Ver todos
          </button>
        </div>
        <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
          {FEATURED_ARTISTS.map((fa) => (
            <button
              key={fa.name}
              type="button"
              onClick={() => onOpenExplore('artists', fa.name)}
              className="group w-32 sm:w-36 shrink-0 p-3 rounded-2xl bg-[#181818] hover:bg-[#242424] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-center transition-colors space-y-2.5"
            >
              <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-[#1DB954]/35 via-[#1f2937] to-[#111111] border border-white/10 flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                <span className="text-lg font-extrabold text-white tracking-tight">
                  {fa.name
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')}
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{fa.name}</p>
                <p className="text-[11px] text-zinc-400 truncate mt-0.5">{fa.genre}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Horizontal Carousel 5: Listas como en Spotify */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <ListMusic className="w-5 h-5 text-[var(--sonora-accent)]" />
              <span>Listas como en Spotify</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Solo canciones originales completas en alta calidad
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenExplore('playlists')}
            className="text-xs font-bold text-[var(--sonora-accent)] hover:underline shrink-0"
          >
            Ver todas
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {FEATURED_PLAYLIST_QUERIES.map((fp) => (
            <button
              key={fp.label}
              type="button"
              onClick={() => onOpenExplore('playlists', fp.query)}
              className="group p-3.5 rounded-2xl bg-gradient-to-br from-[#1DB954]/18 to-[#181818] hover:from-[#1DB954]/28 border border-white/10 hover:border-[var(--sonora-accent)]/40 text-left transition-colors flex flex-col justify-between gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-[var(--sonora-accent)]/20 text-[var(--sonora-accent)] flex items-center justify-center">
                <ListMusic className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{fp.label}</p>
                <p className="text-[11px] text-zinc-400 line-clamp-1 mt-0.5">{fp.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Horizontal Carousel 6: Playlists personalizadas */}
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-bold text-white">Playlists personalizadas</h2>
        <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => onPlayPlaylist(pl)}
              className="group w-40 sm:w-44 shrink-0 p-3 rounded-xl bg-[#181818] hover:bg-[#222222] text-left transition-colors"
            >
              <div className="relative aspect-square rounded-lg overflow-hidden mb-3 bg-[#242424]">
                <img
                  src={pl.coverUrl}
                  alt={pl.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[var(--sonora-accent)] text-black flex items-center justify-center shadow-xl opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </span>
              </div>
              <p className="text-sm font-bold text-white truncate">{pl.name}</p>
              <p className="text-xs text-zinc-400 line-clamp-2 mt-1">{pl.description}</p>
            </button>
          ))}
        </div>
      </section>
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
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onOpenDownload: (track: MediaItem) => void;
}

const MediaCarousel: React.FC<MediaCarouselProps> = ({
  title,
  subtitle,
  items,
  preferVideo,
  currentTrackId,
  onPlayTrack,
  onOpenDownload,
}) => {
  if (items.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-white">{title}</h2>
          {subtitle && <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
        {items.map((track) => {
          const active = track.id === currentTrackId;
          return (
            <div
              key={track.id}
              className="group w-40 sm:w-44 shrink-0 p-3 rounded-xl bg-[#181818] hover:bg-[#222222] transition-colors flex flex-col"
            >
              <div
                onClick={() => onPlayTrack(track, preferVideo ? 'video' : 'audio')}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onPlayTrack(track, preferVideo ? 'video' : 'audio')}
                className="relative aspect-square rounded-lg overflow-hidden mb-3 bg-[#242424] cursor-pointer"
              >
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[var(--sonora-accent)] text-black flex items-center justify-center shadow-xl opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
                  {preferVideo ? (
                    <Video className="w-4 h-4" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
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
                  {track.artist} <span aria-hidden="true">·</span> {track.format}
                </p>
              </button>

              <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-xs text-zinc-400">
                <span>{track.isDownloaded ? 'Offline' : 'Streaming'}</span>
                <button
                  type="button"
                  onClick={() => onOpenDownload(track)}
                  aria-label={`Descargar ${track.title}`}
                  className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
