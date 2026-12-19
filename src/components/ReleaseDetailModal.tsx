import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  MoreVertical,
  Plus,
  Share2,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { MediaItem } from '../types/media';
import { extractDominantColor } from '../services/colorExtractor';
import { GlowingPlayButton } from './GlowingPlayButton';
import { formatTime } from './MiniPlayer';

interface ReleaseDetailModalProps {
  open: boolean;
  track: MediaItem | null;
  relatedTracks: MediaItem[];
  currentTrackId?: string;
  isPlaying: boolean;
  shuffle: boolean;
  playButtonSkinId: string;
  onClose: () => void;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayQueue: (queueTracks: MediaItem[], startIndex?: number, label?: string) => void;
  onToggleFavorite: (id: string) => void;
  onToggleShuffle: () => void;
  onOpenDownload: (track: MediaItem) => void;
  onDeleteTrack: (id: string) => void;
  onSelectRelated: (track: MediaItem) => void;
  onShare?: (track: MediaItem) => void;
}

export const ReleaseDetailModal: React.FC<ReleaseDetailModalProps> = ({
  open,
  track,
  relatedTracks,
  currentTrackId,
  isPlaying,
  shuffle,
  playButtonSkinId,
  onClose,
  onPlayTrack,
  onPlayQueue,
  onToggleFavorite,
  onToggleShuffle,
  onOpenDownload,
  onDeleteTrack,
  onSelectRelated,
  onShare,
}) => {
  const [dominantColor, setDominantColor] = useState('#3B2A20');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!track || !open) return;
    setMenuOpen(false);
    extractDominantColor(track.coverUrl, '#3B2A20').then(setDominantColor);
  }, [track, open]);

  if (!open || !track) return null;

  const isThisPlaying = currentTrackId === track.id && isPlaying;
  const durationMin = track.duration > 0 ? Math.max(1, Math.round(track.duration / 60)) : 3;
  const releaseLabel = track.album && track.album !== 'Top en Tiempo Real' ? track.album : 'Sencillo';

  return (
    <div
      className="fixed inset-0 z-[50] flex flex-col overflow-y-auto bg-[#121212]"
      aria-label={`Detalles de ${track.title}`}
    >
      {/* Atmospheric tinted top section matching Spotify single/album header */}
      <div
        className="w-full"
        style={{
          background: `linear-gradient(180deg, ${dominantColor} 0%, ${dominantColor}cc 38%, #121212 100%)`,
        }}
      >
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3 pb-6">
          {/* Top Bar: Back arrow, centered title, 3-dots menu */}
          <div className="flex items-center justify-between gap-3 py-2 relative">
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-black/30 hover:bg-black/50 text-white transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <h2 className="text-base sm:text-lg font-extrabold text-white truncate text-center flex-1">
              {track.title}
            </h2>

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Más opciones"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-black/30 hover:bg-black/50 text-white transition-colors shrink-0"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-14 z-30 w-52 rounded-2xl bg-[#242424] border border-white/10 shadow-2xl p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onOpenDownload(track);
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-2.5"
                >
                  <Download className="w-4 h-4 text-[var(--sonora-accent)]" />
                  <span>Descargar completa</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleFavorite(track.id);
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-2.5"
                >
                  {track.isFavorite ? <Check className="w-4 h-4 text-[var(--sonora-accent)]" /> : <Plus className="w-4 h-4" />}
                  <span>{track.isFavorite ? 'Quitar de biblioteca' : 'Guardar en biblioteca'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTrack(track.id);
                    setMenuOpen(false);
                    onClose();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl hover:bg-rose-500/15 text-xs font-semibold text-rose-400 flex items-center gap-2.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Eliminar canción</span>
                </button>
              </div>
            )}
          </div>

          {/* Large Centered Artwork + Meta line */}
          <div className="flex flex-col items-center py-4 sm:py-6">
            <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-xl overflow-hidden shadow-[0_24px_56px_rgba(0,0,0,0.65)] bg-[#181818] border border-white/10">
              <img
                src={track.coverUrl}
                alt={track.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Release meta line */}
          <p className="text-xs sm:text-sm font-medium text-zinc-200/90 mt-1">
            {releaseLabel} <span aria-hidden="true">·</span> {track.year || new Date().getFullYear()} <span aria-hidden="true">·</span> Canción original completa
          </p>

          {/* Action Row matching Spotify screenshot */}
          <div className="flex items-center justify-between gap-3 pt-4 pb-2">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-9 h-11 rounded-md overflow-hidden border border-white/25 bg-[#181818] shadow-md shrink-0">
                <img
                  src={track.coverUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <button
                type="button"
                onClick={() => onToggleFavorite(track.id)}
                aria-label={track.isFavorite ? 'Guardado' : 'Guardar en biblioteca'}
                className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-colors ${
                  track.isFavorite
                    ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)] text-black'
                    : 'border-zinc-400 text-zinc-200 hover:border-white hover:text-white'
                }`}
              >
                {track.isFavorite ? <Check className="w-4 h-4 stroke-[3]" /> : <Plus className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => onOpenDownload(track)}
                aria-label="Descargar canción"
                className="w-9 h-9 rounded-full border-2 border-zinc-400 text-zinc-200 hover:border-white hover:text-white flex items-center justify-center transition-colors"
              >
                <Download className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onShare?.(track)}
                aria-label="Compartir"
                className="w-9 h-9 rounded-full text-zinc-200 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
              >
                <Share2 className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-3.5 shrink-0">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Aleatorio"
                className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors ${
                  shuffle ? 'text-[var(--sonora-accent)]' : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Shuffle className="w-6 h-6" />
              </button>

              <GlowingPlayButton
                skinId={playButtonSkinId}
                isPlaying={isThisPlaying}
                size="lg"
                onClick={() => onPlayTrack(track, 'audio')}
                ariaLabel={isThisPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Track Row & Recommendations */}
      <div className="max-w-4xl w-full mx-auto px-4 sm:px-6 pb-36 space-y-8">
        {/* Track row */}
        <div className="space-y-2 pt-2">
          <button
            type="button"
            onClick={() => onPlayTrack(track, 'audio')}
            className="w-full flex items-center justify-between gap-3 py-2.5 rounded-xl hover:bg-white/5 px-1 text-left transition-colors"
          >
            <div className="min-w-0">
              <p
                className={`text-base font-bold truncate ${
                  currentTrackId === track.id ? 'text-[var(--sonora-accent)]' : 'text-white'
                }`}
              >
                {track.title}
              </p>
              <p className="text-sm text-zinc-400 truncate mt-0.5">
                {track.artist}
                {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
              </p>
            </div>
            <MoreVertical className="w-5 h-5 text-zinc-400 shrink-0" />
          </button>

          <p className="text-xs text-zinc-400 px-1 tabular-nums">
            1 canción <span aria-hidden="true">·</span> {durationMin} min <span aria-hidden="true">·</span> {track.format || 'Audio HD'}
          </p>
        </div>

        {/* También te puede gustar */}
        {relatedTracks.length > 0 && (
          <section className="space-y-3.5">
            <h3 className="text-xl font-extrabold text-white tracking-tight">
              También te puede gustar
            </h3>
            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2">
              {relatedTracks.slice(0, 10).map((rel, idx) => (
                <div
                  key={rel.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectRelated(rel)}
                  onKeyDown={(e) => e.key === 'Enter' && onSelectRelated(rel)}
                  className="group w-36 sm:w-40 shrink-0 text-left space-y-2 cursor-pointer"
                >
                  <div className="relative aspect-square rounded-lg overflow-hidden bg-[#1E1E1E]">
                    <img
                      src={rel.coverUrl}
                      alt={rel.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <span className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <GlowingPlayButton
                        skinId={playButtonSkinId}
                        size="sm"
                        ariaLabel={`Reproducir ${rel.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayQueue(relatedTracks, idx, 'Recomendadas');
                        }}
                      />
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-zinc-300 line-clamp-2 leading-snug">
                    {rel.title} — {rel.artist}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
