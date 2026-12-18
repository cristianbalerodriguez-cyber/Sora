import React, { useState } from 'react';
import { Bell, Clock, Download, Play, Settings, Video } from 'lucide-react';
import { MediaItem, NotificationItem, Playlist } from '../types/media';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeViewProps {
  tracks: MediaItem[];
  playlists: Playlist[];
  notifications: NotificationItem[];
  currentTrackId?: string;
  isPlaying: boolean;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onOpenDownload: (track: MediaItem) => void;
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
  onPlayTrack,
  onPlayPlaylist,
  onOpenDownload,
  onOpenSettings,
  onOpenApkCenter,
  onMarkNotificationsRead,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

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
      {/* Header with Dynamic Greeting + Notifications, History, Settings */}
      <header className="flex items-center justify-between gap-4 pt-2">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          {getDynamicGreeting()}
        </h1>

        <div className="flex items-center gap-1.5 relative">
          <div className="lg:hidden">
            <PWAInstallButton compact onOpenApkCenter={onOpenApkCenter} />
          </div>
          <button
            type="button"
            onClick={() => {
              setShowNotifications((v) => !v);
              setShowHistory(false);
              onMarkNotificationsRead();
            }}
            aria-label="Notificaciones"
            className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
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
            }}
            aria-label="Historial de reproducción"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${
              showHistory ? 'bg-white/15 text-white' : 'text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Clock className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Ajustes y arquitectura"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Settings className="w-5 h-5" />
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

      {/* Horizontal Carousel 4: Playlists personalizadas */}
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
