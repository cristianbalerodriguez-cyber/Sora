import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  Check,
  ChevronDown,
  Download,
  Edit3,
  ListMusic,
  Loader2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Music,
  Palette,
  Pause,
  Play,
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
import { MusicReactiveBar } from './MusicReactiveBar';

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
  visualizerBarSkinId?: string;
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

type LyricsExitStyle = 'fade' | 'blur' | 'slide' | 'shrink' | 'drift' | 'cinema';
type LyricsFontSize = 'sm' | 'md' | 'lg';

interface LyricsPrefs {
  themeId: string;
  exitStyle: LyricsExitStyle;
  fontSize: LyricsFontSize;
}

const LYRICS_PREFS_KEY = 'sonora_lyrics_prefs_v1';

const LYRICS_THEMES: Array<{
  id: string;
  label: string;
  swatch: string;
  activeColor: string;
  glow: string;
  bg: (dominant: string) => string;
}> = [
  {
    id: 'auto',
    label: 'Auto',
    swatch: 'linear-gradient(135deg, #2D3B42, #1DB954)',
    activeColor: '#FFFFFF',
    glow: 'rgba(255,255,255,0.28)',
    bg: (dom) => `linear-gradient(180deg, ${dom} 0%, ${dom}d8 42%, #0c0d0f 100%)`,
  },
  {
    id: 'emerald',
    label: 'Esmeralda',
    swatch: '#1DB954',
    activeColor: '#4ADE80',
    glow: 'rgba(34,197,94,0.45)',
    bg: () => 'linear-gradient(180deg, #064E3B 0%, #052E16 55%, #070A09 100%)',
  },
  {
    id: 'oled',
    label: 'Negro OLED',
    swatch: '#09090B',
    activeColor: '#FFFFFF',
    glow: 'rgba(255,255,255,0.35)',
    bg: () => 'linear-gradient(180deg, #000000 0%, #050507 100%)',
  },
  {
    id: 'aurora',
    label: 'Aurora',
    swatch: 'linear-gradient(135deg, #2DD4BF, #8B5CF6)',
    activeColor: '#67E8F9',
    glow: 'rgba(56,189,248,0.45)',
    bg: () => 'linear-gradient(180deg, #134E4A 0%, #1E1B4B 58%, #090714 100%)',
  },
  {
    id: 'fire',
    label: 'Fuego',
    swatch: 'linear-gradient(135deg, #FACC15, #DC2626)',
    activeColor: '#FDE047',
    glow: 'rgba(249,115,22,0.48)',
    bg: () => 'linear-gradient(180deg, #7C2D12 0%, #450A0A 58%, #0E0707 100%)',
  },
  {
    id: 'ocean',
    label: 'Océano',
    swatch: 'linear-gradient(135deg, #38BDF8, #1D4ED8)',
    activeColor: '#7DD3FC',
    glow: 'rgba(56,189,248,0.42)',
    bg: () => 'linear-gradient(180deg, #0C4A6E 0%, #172554 58%, #060913 100%)',
  },
  {
    id: 'amethyst',
    label: 'Amatista',
    swatch: 'linear-gradient(135deg, #E879F9, #7C3AED)',
    activeColor: '#F0ABFC',
    glow: 'rgba(217,70,239,0.44)',
    bg: () => 'linear-gradient(180deg, #581C87 0%, #3B0764 56%, #0D0712 100%)',
  },
  {
    id: 'gold',
    label: 'Oro Real',
    swatch: 'linear-gradient(135deg, #FEF08A, #CA8A04)',
    activeColor: '#FEF08A',
    glow: 'rgba(250,204,21,0.44)',
    bg: () => 'linear-gradient(180deg, #713F12 0%, #422006 58%, #0E0A05 100%)',
  },
];

const LYRICS_EXIT_STYLES: Array<{ id: LyricsExitStyle; label: string }> = [
  { id: 'fade', label: 'Suave' },
  { id: 'blur', label: 'Desenfoque' },
  { id: 'slide', label: 'Subir' },
  { id: 'shrink', label: 'Encoger' },
  { id: 'drift', label: 'Lateral' },
  { id: 'cinema', label: 'Cine' },
];

const LYRICS_FONT_SIZES: Array<{ id: LyricsFontSize; label: string }> = [
  { id: 'sm', label: 'Chica' },
  { id: 'md', label: 'Normal' },
  { id: 'lg', label: 'Grande' },
];

function loadLyricsPrefs(): LyricsPrefs {
  try {
    const raw = localStorage.getItem(LYRICS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LyricsPrefs>;
      return {
        themeId: typeof parsed.themeId === 'string' ? parsed.themeId : 'auto',
        exitStyle:
          parsed.exitStyle && ['fade', 'blur', 'slide', 'shrink', 'drift', 'cinema'].includes(parsed.exitStyle)
            ? parsed.exitStyle
            : 'fade',
        fontSize:
          parsed.fontSize && ['sm', 'md', 'lg'].includes(parsed.fontSize) ? parsed.fontSize : 'md',
      };
    }
  } catch {
    // ignore storage errors
  }
  return { themeId: 'auto', exitStyle: 'fade', fontSize: 'md' };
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
  visualizerBarSkinId,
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
  const [lyricsFullscreen, setLyricsFullscreen] = useState(false);
  const [showLyricsCustomize, setShowLyricsCustomize] = useState(false);
  const [lyricsPrefs, setLyricsPrefs] = useState<LyricsPrefs>(loadLyricsPrefs);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lyrics, setLyrics] = useState<TrackLyrics | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const [lyricsError, setLyricsError] = useState(false);
  const [lyricsNonce, setLyricsNonce] = useState(0);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const isSeekingRef = useRef(false);
  const dragValueRef = useRef<number | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const startSeekDrag = (val: number) => {
    isSeekingRef.current = true;
    dragValueRef.current = val;
    setDragTime(val);
  };
  const moveSeekDrag = (val: number) => {
    if (!isSeekingRef.current) {
      isSeekingRef.current = true;
    }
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
  const cancelSeekDrag = () => {
    if (!isSeekingRef.current && dragValueRef.current === null) return;
    const val = dragValueRef.current;
    isSeekingRef.current = false;
    dragValueRef.current = null;
    setDragTime(null);
    if (typeof val === 'number' && Number.isFinite(val)) {
      onSeek(val);
    }
  };

  const updateLyricsPrefs = (patch: Partial<LyricsPrefs>) => {
    setLyricsPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(LYRICS_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  useEffect(() => {
    if (open && initialShowLyrics) {
      setShowLyrics(true);
      setShowQueue(false);
    }
    if (!open) {
      setMenuOpen(false);
      setLyricsFullscreen(false);
      setShowLyricsCustomize(false);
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
    if ((showLyrics || lyricsFullscreen) && activeLyricIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [showLyrics, lyricsFullscreen, activeLyricIndex]);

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

          {showLyrics ? (() => {
            const activeTheme = LYRICS_THEMES.find((t) => t.id === lyricsPrefs.themeId) || LYRICS_THEMES[0];
            const activeSizeCls =
              lyricsPrefs.fontSize === 'lg'
                ? lyricsFullscreen ? 'text-3xl sm:text-5xl' : 'text-2xl sm:text-3xl'
                : lyricsPrefs.fontSize === 'sm'
                  ? lyricsFullscreen ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
                  : lyricsFullscreen ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-2xl';
            const inactiveSizeCls =
              lyricsPrefs.fontSize === 'lg'
                ? lyricsFullscreen ? 'text-lg sm:text-2xl' : 'text-base sm:text-lg'
                : lyricsPrefs.fontSize === 'sm'
                  ? lyricsFullscreen ? 'text-sm sm:text-base' : 'text-xs sm:text-sm'
                  : lyricsFullscreen ? 'text-base sm:text-xl' : 'text-sm sm:text-base';
            const plainSizeCls =
              lyricsPrefs.fontSize === 'lg'
                ? lyricsFullscreen ? 'text-xl sm:text-3xl' : 'text-base sm:text-lg'
                : lyricsPrefs.fontSize === 'sm'
                  ? 'text-sm sm:text-base'
                  : lyricsFullscreen ? 'text-lg sm:text-2xl' : 'text-sm sm:text-base';
            const currentPct =
              duration > 0 ? Math.min(100, Math.max(0, ((dragTime ?? currentTime) / duration) * 100)) : 0;

            return (
              <div
                className={
                  lyricsFullscreen
                    ? 'fixed inset-0 z-[70] flex flex-col px-5 sm:px-10 pt-4 pb-6 pb-safe'
                    : 'w-full max-w-xl rounded-2xl backdrop-blur-md border border-white/10 p-5 h-[52vh] flex flex-col transition-colors duration-300'
                }
                style={{
                  background: lyricsFullscreen
                    ? activeTheme.bg(dominantColor)
                    : lyricsPrefs.themeId === 'auto'
                      ? 'rgba(0,0,0,0.5)'
                      : activeTheme.bg(dominantColor),
                }}
              >
                <div className={`flex items-center justify-between gap-2 pb-3 border-b border-white/10 mb-3 shrink-0 ${lyricsFullscreen ? 'max-w-3xl w-full mx-auto' : ''}`}>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white flex items-center gap-2 truncate">
                      <AlignLeft className="w-4 h-4 shrink-0" style={{ color: activeTheme.activeColor }} />
                      <span className="truncate">{lyricsFullscreen ? track.title : 'Letras'}</span>
                    </h3>
                    <p className="text-xs text-white/70 truncate">
                      {lyricsFullscreen
                        ? track.artist
                        : lyrics && lyrics.syncedLines.length > 0
                          ? 'Sincronizadas en tiempo real · Toca una línea para saltar'
                          : `${track.title} · ${track.artist}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowLyricsCustomize((v) => !v)}
                      aria-label="Personalizar letras"
                      title="Personalizar colores y animación"
                      className={`min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg transition-colors ${
                        showLyricsCustomize
                          ? 'bg-white text-black'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLyricsFullscreen((v) => !v)}
                      aria-label={lyricsFullscreen ? 'Salir de pantalla completa' : 'Ver letra en pantalla completa'}
                      title={lyricsFullscreen ? 'Minimizar' : 'Pantalla completa'}
                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    >
                      {lyricsFullscreen ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                    </button>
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
                      onClick={() => {
                        setLyricsFullscreen(false);
                        setShowLyricsCustomize(false);
                        setShowLyrics(false);
                      }}
                      className="text-xs font-semibold text-white px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>

                {/* Customization Drawer: Colors, Exit Animation, Font Size */}
                {showLyricsCustomize && (
                  <div className={`mb-3 p-3 rounded-xl bg-black/45 border border-white/15 space-y-3 shrink-0 ${lyricsFullscreen ? 'max-w-3xl w-full mx-auto' : ''}`}>
                    <div>
                      <p className="text-[11px] font-bold text-white/75 mb-1.5">Color de la letra</p>
                      <div className="flex flex-wrap gap-2">
                        {LYRICS_THEMES.map((theme) => {
                          const selected = lyricsPrefs.themeId === theme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              onClick={() => updateLyricsPrefs({ themeId: theme.id })}
                              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                                selected
                                  ? 'border-white bg-white/15 text-white'
                                  : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/10'
                              }`}
                            >
                              <span
                                className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                                style={{ background: theme.swatch }}
                              />
                              <span>{theme.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-bold text-white/75 mb-1.5">Manera de desaparecer las letras</p>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        {LYRICS_EXIT_STYLES.map((st) => {
                          const selected = lyricsPrefs.exitStyle === st.id;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => updateLyricsPrefs({ exitStyle: st.id })}
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                                selected
                                  ? 'border-white bg-white text-black'
                                  : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                              }`}
                            >
                              {st.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[11px] font-bold text-white/75">Tamaño de letra</p>
                      <div className="flex items-center gap-1.5">
                        {LYRICS_FONT_SIZES.map((fs) => {
                          const selected = lyricsPrefs.fontSize === fs.id;
                          return (
                            <button
                              key={fs.id}
                              type="button"
                              onClick={() => updateLyricsPrefs({ fontSize: fs.id })}
                              className={`py-1 px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                                selected
                                  ? 'border-white bg-white text-black'
                                  : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                              }`}
                            >
                              {fs.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                <div className={`flex-1 overflow-y-auto pr-1 space-y-2.5 no-scrollbar ${lyricsFullscreen ? 'max-w-3xl w-full mx-auto' : ''}`}>
                  {loadingLyrics ? (
                    <div className="h-full flex flex-col items-center justify-center gap-2.5 text-zinc-300">
                      <Loader2 className="w-6 h-6 animate-spin" style={{ color: activeTheme.activeColor }} />
                      <p className="text-xs">Buscando letra de la canción...</p>
                    </div>
                  ) : lyrics && lyrics.syncedLines.length > 0 ? (
                    <div className={`${lyricsFullscreen ? 'py-28 space-y-5' : 'py-12 space-y-3'} text-center`}>
                      {lyrics.syncedLines.map((line, i) => {
                        const isActive = i === activeLyricIndex;
                        const isPast = activeLyricIndex >= 0 && i < activeLyricIndex;
                        const exitCls = isPast
                          ? `sonora-lyric-past-${lyricsPrefs.exitStyle}`
                          : !isActive
                            ? `sonora-lyric-future-${lyricsPrefs.exitStyle}`
                            : '';
                        return (
                          <button
                            key={`${line.timeSec}-${i}`}
                            ref={isActive ? activeLineRef : undefined}
                            type="button"
                            onClick={() => onSeek(line.timeSec)}
                            className={`sonora-lyric-line block w-full text-center px-3 py-1 rounded-xl ${
                              isActive
                                ? `${activeSizeCls} font-extrabold scale-[1.03] opacity-100`
                                : `${inactiveSizeCls} font-semibold hover:opacity-90 ${exitCls}`
                            }`}
                            style={
                              isActive
                                ? {
                                    color: activeTheme.activeColor,
                                    textShadow: `0 0 22px ${activeTheme.glow}`,
                                  }
                                : { color: 'rgba(255,255,255,0.92)' }
                            }
                          >
                            {line.text}
                          </button>
                        );
                      })}
                    </div>
                  ) : lyrics && lyrics.plainLyrics ? (
                    <div
                      className={`py-4 px-2 whitespace-pre-line text-center leading-relaxed font-semibold ${plainSizeCls}`}
                      style={{ color: activeTheme.activeColor === '#FFFFFF' ? '#f4f4f5' : activeTheme.activeColor }}
                    >
                      {lyrics.plainLyrics}
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-4">
                      <AlignLeft className="w-8 h-8 text-zinc-400" />
                      <p className="text-sm font-semibold text-zinc-100">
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

                {/* Compact playback strip while viewing lyrics in fullscreen */}
                {lyricsFullscreen && (
                  <div className="max-w-3xl w-full mx-auto pt-3 border-t border-white/10 mt-2 shrink-0 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-mono text-white/75 tabular-nums w-10 text-right">
                        {formatTime(dragTime ?? currentTime)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={duration > 0 ? duration : 1}
                        step={0.1}
                        value={Math.min(dragTime !== null ? dragTime : currentTime, duration > 0 ? duration : 1)}
                        aria-label="Adelantar o atrasar canción"
                        onPointerDown={(e) => startSeekDrag(Number((e.target as HTMLInputElement).value))}
                        onTouchStart={(e) => startSeekDrag(Number((e.target as HTMLInputElement).value))}
                        onChange={(e) => moveSeekDrag(Number(e.target.value))}
                        onPointerUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                        onTouchEnd={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                        onMouseUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                        onPointerCancel={cancelSeekDrag}
                        onTouchCancel={cancelSeekDrag}
                        onKeyUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
                        className="sonora-range flex-1 touch-none"
                        style={{
                          accentColor: activeTheme.activeColor,
                          background: `linear-gradient(to right, ${activeTheme.activeColor} ${currentPct}%, rgba(255,255,255,0.22) ${currentPct}%)`,
                          height: '4px',
                          borderRadius: '9999px',
                        }}
                      />
                      <span className="text-[11px] font-mono text-white/75 tabular-nums w-10">
                        {formatTime(duration)}
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-6">
                      <button
                        type="button"
                        onClick={onPrev}
                        aria-label="Anterior"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-white/90 hover:bg-white/10"
                      >
                        <SkipBack className="w-6 h-6 fill-current" />
                      </button>
                      <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Pausar' : 'Reproducir'}
                        className="w-14 h-14 flex items-center justify-center rounded-full text-black shadow-xl active:scale-95 transition-transform"
                        style={{ background: activeTheme.activeColor }}
                      >
                        {isPlaying ? (
                          <Pause className="w-6 h-6 fill-current" />
                        ) : (
                          <Play className="w-6 h-6 fill-current ml-0.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={onNext}
                        aria-label="Siguiente"
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-white/90 hover:bg-white/10"
                      >
                        <SkipForward className="w-6 h-6 fill-current" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })() : showQueue ? (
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
            <div className="px-0.5 pb-0.5 opacity-95">
              <MusicReactiveBar
                skinId={visualizerBarSkinId}
                enabled={true}
                isPlaying={isPlaying}
                height={34}
                compact
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.1}
              value={Math.min(dragTime !== null ? dragTime : currentTime, duration > 0 ? duration : 1)}
              onPointerDown={(e) => startSeekDrag(Number((e.target as HTMLInputElement).value))}
              onTouchStart={(e) => startSeekDrag(Number((e.target as HTMLInputElement).value))}
              onChange={(e) => moveSeekDrag(Number(e.target.value))}
              onPointerUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
              onTouchEnd={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
              onMouseUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
              onPointerCancel={cancelSeekDrag}
              onTouchCancel={cancelSeekDrag}
              onKeyUp={(e) => commitSeekDrag(Number((e.target as HTMLInputElement).value))}
              aria-label="Progreso de reproducción"
              className="sonora-range w-full touch-none"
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
