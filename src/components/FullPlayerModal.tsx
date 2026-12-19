import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  Check,
  ChevronDown,
  Download,
  Edit3,
  ListMusic,
  Loader2,
  MoreVertical,
  Music,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { MediaItem, RepeatMode } from '../types/media';
import { extractDominantColor } from '../services/colorExtractor';
import { fetchTrackLyrics, TrackLyrics } from '../services/lyricsApi';
import { CanvasMusicVideo } from './CanvasMusicVideo';
import { GlowingPlayButton } from './GlowingPlayButton';
import { formatTime } from './MiniPlayer';

interface FullPlayerModalProps {
  open: boolean;
  initialShowLyrics?: boolean;
  track: MediaItem | null;
  playerMode: 'audio' | 'video';
  onChangeMode: (mode: 'audio' | 'video') => void;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  queue: MediaItem[];
  playButtonSkinId?: string;
  videoElementRef: React.RefObject<HTMLVideoElement | null>;
  ytContainerRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenEq: () => void;
  onOpenDownload: (track: MediaItem) => void;
  onOpenEditMetadata: (track: MediaItem) => void;
  onDeleteTrack: (id: string) => void;
  onPlayFromQueue: (track: MediaItem) => void;
  onRemoveFromQueue: (id: string) => void;
}

export const FullPlayerModal: React.FC<FullPlayerModalProps> = ({
  open,
  initialShowLyrics = false,
  track,
  playerMode,
  onChangeMode,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  queue,
  playButtonSkinId,
  videoElementRef,
  ytContainerRef,
  onClose,
  onTogglePlay,
  onSeek,
  onNext,
  onPrev,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onOpenEq,
  onOpenDownload,
  onOpenEditMetadata,
  onDeleteTrack,
  onPlayFromQueue,
  onRemoveFromQueue,
}) => {
  const [dominantColor, setDominantColor] = useState('#2D3B42');
  const [showQueue, setShowQueue] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lyrics, setLyrics] = useState<TrackLyrics | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [lyricsError, setLyricsError] = useState(false);
  const [lyricsNonce, setLyricsNonce] = useState(0);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open && initialShowLyrics) {
      setShowLyrics(true);
      setShowQueue(false);
    }
    if (!open) {
      setMenuOpen(false);
    }
  }, [open, initialShowLyrics]);

  useEffect(() => {
    if (!track) return;
    extractDominantColor(track.coverUrl, track.accentColor || '#2D3B42').then(setDominantColor);
  }, [track]);

  // Fetch lyrics automatically when FullPlayerModal opens so the "Vista previa de la letra" card shows real live lines
  useEffect(() => {
    if (!track || !open) return;
    let cancelled = false;
    setLoadingLyrics(true);
    setLyricsError(false);
    setLyrics(null);
    fetchTrackLyrics(track.title, track.artist, duration || track.duration)
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .catch(() => {
        if (!cancelled) setLyricsError(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingLyrics(false);
      });
    return () => {
      cancelled = true;
    };
  }, [track?.id, track?.title, track?.artist, open, lyricsNonce]);

  const activeLyricIndex = useMemo(() => {
    if (!lyrics || lyrics.syncedLines.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.syncedLines.length; i++) {
      if (lyrics.syncedLines[i].timeSec <= currentTime + 0.25) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (showLyrics && activeLyricIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showLyrics, activeLyricIndex]);

  if (!track) return null;

  const hasRealVideoFile = Boolean(track.videoUrl);
  const isYoutubePlayback = Boolean(track.youtubeId && !track.audioUrl);
  const showYoutubeVideoFrame =
    open && !showQueue && !showLyrics && playerMode === 'video' && isYoutubePlayback;
  const isLongTitle = track.title.length > 26;

  const previewLine =
    lyrics && lyrics.syncedLines.length > 0
      ? lyrics.syncedLines[Math.max(0, activeLyricIndex)]?.text || lyrics.syncedLines[0]?.text
      : lyrics?.plainLyrics
        ? lyrics.plainLyrics.split('\n').find((l) => l.trim().length > 0) || ''
        : '';

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[55] flex flex-col overflow-y-auto transition-opacity duration-200 ${
        open ? 'opacity-100 visible pointer-events-auto' : 'opacity-0 invisible pointer-events-none'
      }`}
      style={{
        background: `linear-gradient(180deg, ${dominantColor} 0%, ${dominantColor}d8 36%, #181B1D 76%, #111214 100%)`,
      }}
    >
      <div className="w-full max-w-2xl lg:max-w-4xl mx-auto flex-1 flex flex-col justify-between px-5 sm:px-8 pt-3 pb-6 gap-4">
        {/* Top Bar matching reference screenshot 2 */}
        <div className="flex items-center justify-between gap-3 py-1 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimizar reproductor"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/25 text-white transition-colors shrink-0"
          >
            <ChevronDown className="w-7 h-7" />
          </button>

          <div className="text-center min-w-0 flex-1 px-2">
            <p className="text-[11px] font-medium text-white/80 tracking-wide truncate">
              Reproduciendo desde {track.sourceApp || 'Sonora'}
            </p>
            <p className="text-sm font-extrabold text-white truncate">
              {track.album || track.artist}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Más opciones de reproducción"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/25 text-white transition-colors shrink-0"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-12 z-30 w-56 rounded-2xl bg-[#222222]/98 border border-white/10 shadow-2xl p-1.5 space-y-0.5 backdrop-blur-md">
              <button
                type="button"
                onClick={() => {
                  onChangeMode(playerMode === 'audio' ? 'video' : 'audio');
                  setMenuOpen(false);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-2.5"
              >
                {playerMode === 'audio' ? <Video className="w-4 h-4 text-[var(--sonora-accent)]" /> : <Music className="w-4 h-4 text-[var(--sonora-accent)]" />}
                <span>Cambiar a modo {playerMode === 'audio' ? 'Video' : 'Audio'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenDownload(track);
                  setMenuOpen(false);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-2.5"
              >
                <Download className="w-4 h-4 text-[var(--sonora-accent)]" />
                <span>Descargar pista completa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenEq();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-2.5"
              >
                <Sliders className="w-4 h-4" />
                <span>Ecualizador DSP</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenEditMetadata(track);
                  setMenuOpen(false);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl hover:bg-white/10 text-xs font-semibold text-white flex items-center gap-2.5"
              >
                <Edit3 className="w-4 h-4" />
                <span>Editar etiquetas</span>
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

        {/* Center Stage: Artwork OR Video Playback OR Queue OR Full Synced Lyrics */}
        <div className="my-auto py-1 flex flex-col items-center justify-center relative">
          {/* Persistent YouTube Player Container */}
          <div
            className={
              showYoutubeVideoFrame
                ? 'w-full max-w-2xl aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10'
                : 'fixed -left-[9999px] -top-[9999px] w-[320px] h-[180px] opacity-0 pointer-events-none'
            }
          >
            <div ref={ytContainerRef} className="w-full h-full" />
          </div>

          {showLyrics ? (
            <div className="w-full max-w-xl rounded-2xl bg-black/50 backdrop-blur-md border border-white/10 p-5 h-[52vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <AlignLeft className="w-4 h-4 text-[var(--sonora-accent)]" />
                    <span>Letras</span>
                  </h3>
                  <p className="text-xs text-zinc-400 truncate">
                    {lyrics && lyrics.syncedLines.length > 0
                      ? 'Sincronizadas en tiempo real · Toca una línea para saltar'
                      : `${track.title} · ${track.artist}`}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLyricsNonce((n) => n + 1)}
                    aria-label="Recargar letras"
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLyrics ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLyrics(false)}
                    className="text-xs font-semibold text-white px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto pr-1 space-y-2.5">
                {loadingLyrics ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2.5 text-zinc-300">
                    <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
                    <p className="text-xs">Buscando letra de la canción...</p>
                  </div>
                ) : lyrics && lyrics.syncedLines.length > 0 ? (
                  <div className="py-12 space-y-3 text-center">
                    {lyrics.syncedLines.map((line, i) => {
                      const isActive = i === activeLyricIndex;
                      const isPast = activeLyricIndex >= 0 && i < activeLyricIndex;
                      return (
                        <button
                          key={`${line.timeSec}-${i}`}
                          ref={isActive ? activeLineRef : undefined}
                          type="button"
                          onClick={() => onSeek(line.timeSec)}
                          className={`block w-full text-center px-3 py-1 rounded-xl transition-all duration-200 ${
                            isActive
                              ? 'text-xl sm:text-2xl font-extrabold text-white scale-[1.02]'
                              : isPast
                                ? 'text-sm sm:text-base font-medium text-zinc-400 hover:text-zinc-200'
                                : 'text-sm sm:text-base font-medium text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          {line.text}
                        </button>
                      );
                    })}
                  </div>
                ) : lyrics && lyrics.plainLyrics ? (
                  <div className="py-3 px-2 whitespace-pre-line text-center text-sm sm:text-base leading-relaxed font-medium text-zinc-100">
                    {lyrics.plainLyrics}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-4">
                    <AlignLeft className="w-8 h-8 text-zinc-500" />
                    <p className="text-sm font-semibold text-zinc-200">
                      {lyricsError
                        ? 'No se pudieron obtener las letras ahora.'
                        : 'Aún no encontramos la letra de esta canción.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setLyricsNonce((n) => n + 1)}
                      className="min-h-[38px] px-4 rounded-xl bg-[var(--sonora-accent)] text-xs font-bold text-black inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reintentar</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : showQueue ? (
            <div className="w-full max-w-xl rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 p-4 max-h-[52vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-3">
                <div>
                  <h3 className="text-base font-bold text-white">Cola de reproducción</h3>
                  <p className="text-xs text-zinc-400 tabular-nums">{queue.length} pistas en cola</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQueue(false)}
                  className="text-xs font-semibold text-white px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                >
                  Volver
                </button>
              </div>
              <div className="overflow-y-auto space-y-1.5 pr-1">
                {queue.map((qItem) => {
                  const active = qItem.id === track.id;
                  return (
                    <div
                      key={qItem.id}
                      className={`flex items-center justify-between gap-3 p-2 rounded-xl transition-colors ${
                        active ? 'bg-white/15' : 'hover:bg-white/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayFromQueue(qItem)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <img
                          src={qItem.coverUrl}
                          alt={qItem.title}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold truncate ${
                              active ? 'text-[var(--sonora-accent)]' : 'text-white'
                            }`}
                          >
                            {qItem.title}
                          </p>
                          <p className="text-xs text-zinc-400 truncate">
                            {qItem.artist} · {qItem.format}
                          </p>
                        </div>
                      </button>
                      {!active && (
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(qItem.id)}
                          aria-label="Quitar de la cola"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-zinc-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : playerMode === 'video' ? (
            isYoutubePlayback ? null : (
              <div className="w-full max-w-2xl">
                {hasRealVideoFile ? (
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10">
                    <video
                      ref={videoElementRef}
                      playsInline
                      onClick={onTogglePlay}
                      className="w-full h-full object-contain bg-black cursor-pointer"
                    />
                  </div>
                ) : (
                  <CanvasMusicVideo
                    coverUrl={track.coverUrl}
                    title={track.title}
                    artist={track.artist}
                    accentColor={track.accentColor || '#1DB954'}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    duration={duration}
                  />
                )}
              </div>
            )
          ) : (
            <div className="w-full max-w-[320px] sm:max-w-[360px] aspect-square rounded-xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.6)] bg-[#181818]">
              <img
                src={track.coverUrl}
                alt={track.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Bottom Track Info & Controls matching Spotify reference screenshot 2 */}
        <div className="w-full max-w-xl mx-auto space-y-4 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="whitespace-nowrap overflow-hidden">
                <h2 className={`text-xl sm:text-2xl font-extrabold text-white tracking-tight ${isLongTitle ? 'animate-marquee' : 'truncate'}`}>
                  {track.title}
                </h2>
              </div>
              <p className="text-sm text-zinc-200/85 truncate mt-0.5">
                {track.artist}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onDeleteTrack(track.id);
                  onClose();
                }}
                aria-label="Eliminar canción"
                title="Eliminar canción"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-zinc-200 hover:text-rose-400 hover:bg-white/10 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(track.id)}
                aria-label={track.isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full transition-colors"
              >
                <span
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-colors ${
                    track.isFavorite
                      ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)] text-black'
                      : 'border-white text-white hover:bg-white/10'
                  }`}
                >
                  {track.isFavorite ? <Check className="w-4 h-4 stroke-[3]" /> : <Plus className="w-5 h-5" />}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.1}
              value={Math.min(dragTime !== null ? dragTime : currentTime, duration > 0 ? duration : 1)}
              onPointerDown={() => setDragTime(currentTime)}
              onTouchStart={() => setDragTime(currentTime)}
              onChange={(e) => {
                setDragTime(Number(e.target.value));
              }}
              onPointerUp={(e) => {
                if (dragTime === null) return;
                const val = Number((e.target as HTMLInputElement).value);
                setDragTime(null);
                onSeek(val);
              }}
              onTouchEnd={(e) => {
                if (dragTime === null) return;
                const val = Number((e.target as HTMLInputElement).value);
                setDragTime(null);
                onSeek(val);
              }}
              onMouseUp={(e) => {
                if (dragTime === null) return;
                const val = Number((e.target as HTMLInputElement).value);
                setDragTime(null);
                onSeek(val);
              }}
              onKeyUp={(e) => {
                const val = Number((e.target as HTMLInputElement).value);
                setDragTime(null);
                onSeek(val);
              }}
              aria-label="Progreso de reproducción"
              className="sonora-range w-full"
            />
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-300">
              <span>{formatTime(dragTime !== null ? dragTime : currentTime)}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, currentTime - 10))}
                  aria-label="Regresar 10 segundos"
                  title="Regresar 10 segundos"
                  className="min-h-[28px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-sans font-bold text-white flex items-center gap-1 active:scale-95 transition-all"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>-10s</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSeek(Math.min(duration > 0 ? duration : currentTime + 10, currentTime + 10))}
                  aria-label="Adelantar 10 segundos"
                  title="Adelantar 10 segundos"
                  className="min-h-[28px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-sans font-bold text-white flex items-center gap-1 active:scale-95 transition-all"
                >
                  <span>+10s</span>
                  <RotateCw className="w-3 h-3" />
                </button>
              </div>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Main transport row with customizable GlowingPlayButton */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Aleatorio"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${
                shuffle ? 'text-[var(--sonora-accent)]' : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Shuffle className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Pista anterior"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center text-white hover:scale-105 transition-transform"
            >
              <SkipBack className="w-8 h-8 fill-current" />
            </button>

            <GlowingPlayButton
              skinId={playButtonSkinId}
              isPlaying={isPlaying}
              size="xl"
              onClick={() => onTogglePlay()}
            />

            <button
              type="button"
              onClick={onNext}
              aria-label="Siguiente pista"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center text-white hover:scale-105 transition-transform"
            >
              <SkipForward className="w-8 h-8 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label="Repetir"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${
                repeat !== 'off' ? 'text-[var(--sonora-accent)]' : 'text-zinc-200 hover:text-white'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-6 h-6" /> : <Repeat className="w-6 h-6" />}
            </button>
          </div>

          {/* Secondary icon row */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={onOpenEq}
              aria-label="Ecualizador"
              className="min-w-[42px] min-h-[42px] px-2.5 rounded-xl hover:bg-white/10 text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition-colors"
            >
              <Sliders className="w-4 h-4 text-[var(--sonora-accent)]" />
              <span className="hidden sm:inline">Ecualizador</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenDownload(track)}
                aria-label="Descargar canción"
                className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl hover:bg-white/10 text-zinc-200 hover:text-white transition-colors"
              >
                <Download className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowQueue((v) => !v);
                  setShowLyrics(false);
                }}
                aria-label="Cola de reproducción"
                className={`min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl transition-colors ${
                  showQueue ? 'bg-white text-black' : 'hover:bg-white/10 text-zinc-200 hover:text-white'
                }`}
              >
                <ListMusic className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Bottom Lyrics Preview Card matching Screenshot 2 */}
          {!showLyrics && !showQueue && (
            <button
              type="button"
              onClick={() => {
                setShowLyrics(true);
                setShowQueue(false);
              }}
              className="w-full rounded-2xl p-4 text-left transition-all hover:brightness-110 active:scale-[0.99] shadow-lg"
              style={{
                background: `linear-gradient(135deg, ${dominantColor}ee 0%, rgba(28, 36, 42, 0.95) 100%)`,
                border: '1px solid rgba(255,255,255,0.12)',
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-extrabold text-white tracking-wide">
                  Vista previa de la letra
                </span>
                <span className="text-[11px] font-semibold text-white/75">
                  Tocar para expandir
                </span>
              </div>
              <p className="text-base sm:text-lg font-extrabold text-white line-clamp-2 leading-snug">
                {loadingLyrics
                  ? 'Cargando letra...'
                  : previewLine || `${track.artist} · Toca aquí para ver la letra completa`}
              </p>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
