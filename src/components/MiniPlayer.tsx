import React from 'react';
import {
  AlignLeft,
  Check,
  Maximize2,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { MediaItem } from '../types/media';
import { getVisualizerBarSkin } from '../data/skins';
import { GlowingPlayButton } from './GlowingPlayButton';

interface MiniPlayerProps {
  track: MediaItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playButtonSkinId?: string;
  visualizerBarSkinId?: string;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onToggleFavorite: (id: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onOpenFull: () => void;
  onOpenLyrics: () => void;
  onOpenEq: () => void;
  overlayOpen?: boolean;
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
  playButtonSkinId,
  visualizerBarSkinId,
  onTogglePlay,
  onSeek,
  onToggleFavorite,
  onNext,
  onPrev,
  onOpenFull,
  onOpenLyrics,
  onOpenEq,
  overlayOpen = false,
}) => {
  const [dragTime, setDragTime] = React.useState<number | null>(null);
  const isSeekingRef = React.useRef(false);
  const dragValueRef = React.useRef<number | null>(null);

  const startSeekDrag = (val: number) => {
    isSeekingRef.current = true;
    dragValueRef.current = val;
    setDragTime(val);
  };
  const moveSeekDrag = (val: number) => {
    isSeekingRef.current = true;
    dragValueRef.current = val;
    setDragTime(val);
  };
  const commitSeekDrag = (fallbackVal?: number) => {
    const val = dragValueRef.current ?? fallbackVal;
    const wasSeeking = isSeekingRef.current || dragValueRef.current !== null;
    isSeekingRef.current = false;
    dragValueRef.current = null;
    setDragTime(null);
    if (wasSeeking && typeof val === 'number' && Number.isFinite(val)) {
      onSeek(val);
    }
  };

  if (!track) return null;

  const barSkin = getVisualizerBarSkin(visualizerBarSkinId);
  const safeDuration = duration > 0 ? duration : 1;
  const displayTime = dragTime !== null ? dragTime : currentTime;
  const progress = duration > 0 ? Math.min(100, Math.max(0, (displayTime / safeDuration) * 100)) : 0;
  const isLongTitle = track.title.length > 22;

  return (
    <>
      {/* Mobile Floating Mini-Player matching reference screenshots (stays above Search & Album screens) */}
      <div
        className={`lg:hidden fixed left-2 right-2 z-[48] transition-[bottom] duration-200 ${
          overlayOpen ? 'bottom-3 pb-safe' : 'bottom-[64px]'
        }`}
      >
        <div
          onClick={onOpenFull}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onOpenFull()}
          className="relative flex items-center justify-between gap-2.5 h-[58px] px-2.5 rounded-xl bg-[#272729]/95 backdrop-blur-md border border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.55)] cursor-pointer overflow-hidden"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <img
              src={track.coverUrl}
              alt={track.title}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-md object-cover bg-[#181818] shrink-0"
            />
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="whitespace-nowrap overflow-hidden">
                <p className={`text-[13px] font-bold text-white leading-tight ${isLongTitle ? 'animate-marquee' : 'truncate'}`}>
                  {track.title}
                </p>
              </div>
              <p className="text-[11px] text-zinc-300/85 truncate leading-tight mt-0.5">{track.artist}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={onOpenLyrics}
              aria-label="Ver letra"
              className="min-w-[36px] min-h-[40px] flex items-center justify-center text-zinc-300 hover:text-white"
            >
              <AlignLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(track.id)}
              aria-label={track.isFavorite ? 'Quitar de biblioteca' : 'Guardar en biblioteca'}
              className="min-w-[36px] min-h-[40px] flex items-center justify-center text-zinc-200 hover:text-white"
            >
              <span
                className={`w-6 h-6 rounded-full border-[1.75px] flex items-center justify-center transition-colors ${
                  track.isFavorite
                    ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)] text-black'
                    : 'border-zinc-300/85 text-white'
                }`}
              >
                {track.isFavorite ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
              </span>
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>
          </div>

          {/* Interactive bottom progress scrubber (tap or drag to seek anytime) */}
          <div
            className="absolute bottom-0 left-1 right-1 h-4 flex items-end pb-0.5 z-10"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="relative w-full h-[3px] bg-white/20 rounded-full overflow-hidden pointer-events-none">
              <div
                className="h-full rounded-full"
                style={{ width: `${progress}%`, background: barSkin.cssGradient }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Math.min(displayTime, safeDuration)}
              aria-label="Adelantar o atrasar canción"
              onPointerDown={(e) => {
                e.stopPropagation();
                startSeekDrag(Number((e.target as HTMLInputElement).value));
              }}
              onTouchStart={(e) => {
                e.stopPropagation();
                startSeekDrag(Number((e.target as HTMLInputElement).value));
              }}
              onChange={(e) => {
                e.stopPropagation();
                moveSeekDrag(Number(e.target.value));
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                commitSeekDrag(Number((e.target as HTMLInputElement).value));
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                commitSeekDrag(Number((e.target as HTMLInputElement).value));
              }}
              onMouseUp={(e) => {
                e.stopPropagation();
                commitSeekDrag(Number((e.target as HTMLInputElement).value));
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                commitSeekDrag();
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                commitSeekDrag();
              }}
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer touch-none"
            />
          </div>
        </div>
      </div>

      {/* Desktop Persistent Bottom Player Bar (stays above Search & Album screens) */}
      <div className="hidden lg:flex fixed bottom-0 left-0 right-0 z-[48] h-[84px] px-5 bg-[#121212]/95 backdrop-blur-lg border-t border-white/10 items-center justify-between gap-6">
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
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-300 hover:text-white shrink-0"
          >
            <span
              className={`w-6 h-6 rounded-full border-[1.75px] flex items-center justify-center transition-colors ${
                track.isFavorite
                  ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)] text-black'
                  : 'border-zinc-400 text-zinc-200 hover:border-white'
              }`}
            >
              {track.isFavorite ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3.5 h-3.5" />}
            </span>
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
            <GlowingPlayButton
              skinId={playButtonSkinId}
              isPlaying={isPlaying}
              size="sm"
              onClick={() => onTogglePlay()}
            />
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
              {formatTime(displayTime)}
            </span>
            <div className="relative flex-1 flex items-center h-5 group">
              <div className="w-full h-1 bg-white/15 rounded-full overflow-hidden pointer-events-none">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${progress}%`, background: barSkin.cssGradient }}
                />
              </div>
              <div
                className="absolute w-3 h-3 rounded-full bg-white shadow pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity -translate-x-1/2"
                style={{ left: `${progress}%` }}
              />
              <input
                type="range"
                min={0}
                max={safeDuration}
                step={0.1}
                value={Math.min(displayTime, safeDuration)}
                aria-label="Adelantar o atrasar canción"
                onPointerDown={(e) => startSeekDrag(Number((e.target as HTMLInputElement).value))}
                onTouchStart={(e) => startSeekDrag(Number((e.target as HTMLInputElement).value))}
                onChange={(e) => moveSeekDrag(Number(e.target.value))}
                onPointerUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                onTouchEnd={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                onMouseUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                onPointerCancel={() => commitSeekDrag()}
                onTouchCancel={() => commitSeekDrag()}
                onKeyUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer touch-none"
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400 w-9">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Quick Lyrics, EQ & Fullscreen */}
        <div className="flex items-center justify-end gap-2 w-[30%]">
          <button
            type="button"
            onClick={onOpenLyrics}
            className="min-h-[38px] px-3 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <AlignLeft className="w-3.5 h-3.5 text-[var(--sonora-accent)]" />
            <span>Letras</span>
          </button>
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
