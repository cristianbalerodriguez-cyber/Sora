import React from 'react';
import { Heart, Pause, Play, SkipBack, SkipForward, Sliders, Maximize2 } from 'lucide-react';
import { MediaItem } from '../types/media';

interface MiniPlayerProps {
  track: MediaItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onToggleFavorite: (id: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onOpenFull: () => void;
  onOpenEq: () => void;
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  onTogglePlay,
  onToggleFavorite,
  onNext,
  onPrev,
  onOpenFull,
  onOpenEq,
}) => {
  if (!track) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const isLongTitle = track.title.length > 22;

  return (
    <>
      {/* Mobile Floating Mini-Player (just above 60px bottom tab bar) */}
      <div className="lg:hidden fixed bottom-[64px] left-2 right-2 z-30">
        <div
          onClick={onOpenFull}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onOpenFull()}
          className="relative flex items-center justify-between gap-3 h-[56px] px-2.5 rounded-xl bg-[#222222]/95 backdrop-blur-md border border-white/10 shadow-2xl cursor-pointer overflow-hidden"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <img
              src={track.coverUrl}
              alt={track.title}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover bg-[#181818] shrink-0"
            />
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="whitespace-nowrap overflow-hidden">
                <p className={`text-sm font-semibold text-white ${isLongTitle ? 'animate-marquee' : 'truncate'}`}>
                  {track.title}
                </p>
              </div>
              <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => onToggleFavorite(track.id)}
              aria-label="Favorito"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-300 hover:text-white"
            >
              <Heart
                className={`w-5 h-5 ${track.isFavorite ? 'fill-[var(--sonora-accent)] text-[var(--sonora-accent)]' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
            </button>
          </div>

          {/* Minimal bottom progress bar */}
          <div className="absolute bottom-0 left-2 right-2 h-[2px] bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full transition-[width] duration-200"
              style={{ width: `${progress}%`, backgroundColor: 'var(--sonora-accent)' }}
            />
          </div>
        </div>
      </div>

      {/* Desktop Persistent Bottom Player Bar */}
      <div className="hidden lg:flex fixed bottom-0 left-0 right-0 z-30 h-[84px] px-5 bg-[#121212]/95 backdrop-blur-lg border-t border-white/10 items-center justify-between gap-6">
        {/* Left: Track info */}
        <div
          onClick={onOpenFull}
          className="flex items-center gap-3.5 w-[30%] min-w-0 cursor-pointer group"
        >
          <div className="relative w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-[#181818]">
            <img
              src={track.coverUrl}
              alt={track.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate group-hover:underline">{track.title}</p>
            <p className="text-xs text-zinc-400 truncate">{track.artist}</p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(track.id);
            }}
            aria-label="Favorito"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-white shrink-0"
          >
            <Heart
              className={`w-4 h-4 ${track.isFavorite ? 'fill-[var(--sonora-accent)] text-[var(--sonora-accent)]' : ''}`}
            />
          </button>
        </div>

        {/* Center: Controls & Progress */}
        <div className="flex flex-col items-center gap-1.5 w-[40%] max-w-xl">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Anterior"
              className="text-zinc-300 hover:text-white transition-colors p-1.5"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Siguiente"
              className="text-zinc-300 hover:text-white transition-colors p-1.5"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[11px] font-mono tabular-nums text-zinc-400 w-9 text-right">
              {formatTime(currentTime)}
            </span>
            <div className="flex-1 h-1 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${progress}%`, backgroundColor: 'var(--sonora-accent)' }}
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400 w-9">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Quick EQ & Fullscreen */}
        <div className="flex items-center justify-end gap-2 w-[30%]">
          <button
            type="button"
            onClick={onOpenEq}
            className="min-h-[38px] px-3 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5 text-[var(--sonora-accent)]" />
            <span>Ecualizador</span>
          </button>
          <button
            type="button"
            onClick={onOpenFull}
            className="min-h-[38px] px-3 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Expandir</span>
          </button>
        </div>
      </div>
    </>
  );
};
