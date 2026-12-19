import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Download,
  Heart,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Trash2,
  Video,
  Edit3,
} from 'lucide-react';
import { MediaItem, RepeatMode } from '../types/media';
import { extractDominantColor } from '../services/colorExtractor';
import { CanvasMusicVideo } from './CanvasMusicVideo';
import { formatTime } from './MiniPlayer';

interface FullPlayerModalProps {
  open: boolean;
  track: MediaItem | null;
  playerMode: 'audio' | 'video';
  onChangeMode: (mode: 'audio' | 'video') => void;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  shuffle: boolean;
  repeat: RepeatMode;
  queue: MediaItem[];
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
  onPlayFromQueue: (track: MediaItem) => void;
  onRemoveFromQueue: (id: string) => void;
}

export const FullPlayerModal: React.FC<FullPlayerModalProps> = ({
  open,
  track,
  playerMode,
  onChangeMode,
  isPlaying,
  currentTime,
  duration,
  shuffle,
  repeat,
  queue,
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
  onPlayFromQueue,
  onRemoveFromQueue,
}) => {
  const [dominantColor, setDominantColor] = useState('#1E3A2F');
  const [showQueue, setShowQueue] = useState(false);

  useEffect(() => {
    if (!track) return;
    extractDominantColor(track.coverUrl, track.accentColor || '#1E3A2F').then(setDominantColor);
  }, [track]);

  if (!track) return null;

  const remaining = Math.max(0, duration - currentTime);
  const hasRealVideoFile = Boolean(track.videoUrl);
  const isYoutubePlayback = Boolean(track.youtubeId && !track.audioUrl);
  const showYoutubeVideoFrame = open && !showQueue && playerMode === 'video' && isYoutubePlayback;

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[55] flex flex-col overflow-y-auto transition-opacity duration-200 ${
        open ? 'opacity-100 visible pointer-events-auto' : 'opacity-0 invisible pointer-events-none'
      }`}
      style={{
        background: `linear-gradient(180deg, ${dominantColor} 0%, #161616 55%, #121212 100%)`,
      }}
    >
      <div className="w-full max-w-4xl mx-auto flex-1 flex flex-col justify-between px-5 sm:px-8 pt-4 pb-8">
        {/* Top Bar: Collapse + Audio/Video Selector + Metadata Edit */}
        <div className="flex items-center justify-between gap-3 py-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Minimizar reproductor"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-black/25 hover:bg-black/45 text-white transition-colors"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          {/* Audio / Video Instant Switcher */}
          <div className="flex items-center p-1 rounded-full bg-black/35 backdrop-blur-md border border-white/10">
            <button
              type="button"
              onClick={() => onChangeMode('audio')}
              className={`min-h-[36px] px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                playerMode === 'audio' ? 'bg-white text-black' : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('video')}
              className={`min-h-[36px] px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                playerMode === 'video' ? 'bg-white text-black' : 'text-zinc-200 hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onOpenEditMetadata(track)}
            aria-label="Editar etiquetas ID3"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-black/25 hover:bg-black/45 text-white transition-colors"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        </div>

        {/* Center Stage: Artwork OR Video Playback OR Queue Drawer */}
        <div className="my-auto py-4 flex flex-col items-center justify-center relative">
          {/* Persistent YouTube Player Container (stays mounted to keep audio playing seamlessly in Audio/MiniPlayer mode) */}
          <div
            className={
              showYoutubeVideoFrame
                ? 'w-full max-w-2xl aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/10'
                : 'fixed -left-[9999px] -top-[9999px] w-[320px] h-[180px] opacity-0 pointer-events-none'
            }
          >
            <div ref={ytContainerRef} className="w-full h-full" />
          </div>

          {showQueue ? (
            <div className="w-full max-w-xl rounded-2xl bg-black/40 backdrop-blur-md border border-white/10 p-4 max-h-[52vh] flex flex-col">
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
                  Volver al reproductor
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
                      crossOrigin="anonymous"
                      className="w-full h-full object-contain bg-black"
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
            <div className="w-full max-w-[340px] sm:max-w-[380px] aspect-square rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)] border border-white/10 bg-[#181818]">
              <img
                src={track.coverUrl}
                alt={track.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Bottom Track Info & Full Playback Controls */}
        <div className="w-full max-w-2xl mx-auto space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold text-white truncate">{track.title}</h2>
              <p className="text-sm text-zinc-300 truncate mt-0.5">
                {track.artist} <span aria-hidden="true">·</span> {track.album}
              </p>
              <p className="text-xs text-zinc-400 mt-1">
                {track.sourceApp ? `${track.sourceApp} · ` : ''}
                {track.format}
                {track.isDownloaded ? ' · Disponible offline' : ''}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onOpenDownload(track)}
                aria-label="Descargar pista o video"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Download className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(track.id)}
                aria-label="Favorito"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Heart
                  className={`w-6 h-6 ${track.isFavorite ? 'fill-[var(--sonora-accent)] text-[var(--sonora-accent)]' : ''}`}
                />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Progreso de reproducción"
              className="sonora-range w-full"
            />
            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-300">
              <span>{formatTime(currentTime)}</span>
              <span>-{formatTime(remaining)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Aleatorio"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${
                shuffle ? 'text-[var(--sonora-accent)]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Pista anterior"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center text-white hover:scale-105 transition-transform"
            >
              <SkipBack className="w-7 h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-xl hover:scale-105 active:scale-95 transition-transform"
            >
              {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-1" />}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Siguiente pista"
              className="min-w-[48px] min-h-[48px] flex items-center justify-center text-white hover:scale-105 transition-transform"
            >
              <SkipForward className="w-7 h-7 fill-current" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label="Repetir"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors ${
                repeat !== 'off' ? 'text-[var(--sonora-accent)]' : 'text-zinc-300 hover:text-white'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
            </button>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onOpenEq}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-2 transition-colors"
            >
              <Sliders className="w-4 h-4 text-[var(--sonora-accent)]" />
              <span>Ecualizador</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQueue((v) => !v)}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                showQueue ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/15 text-white'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              <span>Cola ({queue.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
