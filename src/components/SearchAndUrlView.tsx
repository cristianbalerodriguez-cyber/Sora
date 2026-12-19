import React, { useState } from 'react';
import { Download, Link2, Play, Search, Video, Loader2, Disc3, History, Pencil, Trash2, Check, X } from 'lucide-react';
import { MediaItem, MultiSourceResult, SearchHistoryEntry } from '../types/media';
import { COVER_SOLAR } from '../data/catalog';
import { DownloadSheetTarget } from './FormatQualitySheet';
import { formatTime } from './MiniPlayer';
import { probeUrlSmart, searchMusicMultiSource } from '../services/clientMediaApi';
import { isLocalWebviewWithoutBackend } from '../services/nativeAndroid';
import { loadSearchHistory, saveSearchHistory } from '../services/db';

interface ProbeResult {
  url: string;
  contentType: string;
  contentLength: number | null;
  filename: string;
  isHls: boolean;
  isVideo: boolean;
  isYoutube?: boolean;
  youtubeId?: string;
  title?: string;
  artist?: string;
  coverUrl?: string;
  hlsVariants: Array<{ bandwidth?: number; resolution?: string; uri: string }>;
}

interface SearchAndUrlViewProps {
  tracks: MediaItem[];
  currentTrackId?: string;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onOpenDownload: (target: DownloadSheetTarget) => void;
  onAddExternalTrack: (track: MediaItem, playImmediately: boolean, mode?: 'audio' | 'video') => void;
}

type SourceAppFilter = 'all' | 'studio' | 'youtube' | 'audius' | 'itunes' | 'deezer' | 'archive';
type VersionFilter = 'all' | 'video' | 'audio' | 'live' | 'direct';

const SOURCE_TABS: Array<{ id: SourceAppFilter; label: string }> = [
  { id: 'all', label: 'Todas las apps' },
  { id: 'studio', label: 'Estudio 320k (Completas)' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'audius', label: 'Audius (Completas)' },
  { id: 'itunes', label: 'Apple Music & Video' },
  { id: 'deezer', label: 'Deezer' },
  { id: 'archive', label: 'Internet Archive' },
];

const QUICK_SEARCHES = [
  'Coldplay Viva La Vida',
  'Daft Punk Instant Crush',
  'Bad Bunny Monaco',
  'The Weeknd Blinding Lights',
];

export const SearchAndUrlView: React.FC<SearchAndUrlViewProps> = ({
  tracks,
  currentTrackId,
  onPlayTrack,
  onOpenDownload,
  onAddExternalTrack,
}) => {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceAppFilter>('all');
  const [versionFilter, setVersionFilter] = useState<VersionFilter>('all');

  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>(() => loadSearchHistory());
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);
  const [editingHistoryText, setEditingHistoryText] = useState('');

  const [onlineResults, setOnlineResults] = useState<MultiSourceResult[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [hasSearchedOnline, setHasSearchedOnline] = useState(false);

  const [urlInput, setUrlInput] = useState('');
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);

  const updateHistory = (next: SearchHistoryEntry[]) => {
    setSearchHistory(next);
    saveSearchHistory(next);
  };

  const recordSearchTerm = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const filtered = searchHistory.filter((h) => h.query.toLowerCase() !== clean.toLowerCase());
    const entry: SearchHistoryEntry = {
      id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      query: clean,
      timestamp: Date.now(),
    };
    updateHistory([entry, ...filtered].slice(0, 20));
  };

  const handleDeleteHistoryItem = (id: string) => {
    updateHistory(searchHistory.filter((h) => h.id !== id));
    if (editingHistoryId === id) {
      setEditingHistoryId(null);
      setEditingHistoryText('');
    }
  };

  const handleClearHistory = () => {
    updateHistory([]);
    setEditingHistoryId(null);
    setEditingHistoryText('');
  };

  const handleStartEditHistory = (entry: SearchHistoryEntry) => {
    setEditingHistoryId(entry.id);
    setEditingHistoryText(entry.query);
  };

  const handleSaveEditHistory = (id: string) => {
    const clean = editingHistoryText.trim();
    if (!clean) {
      handleDeleteHistoryItem(id);
      return;
    }
    updateHistory(
      searchHistory.map((h) => (h.id === id ? { ...h, query: clean, timestamp: Date.now() } : h))
    );
    setEditingHistoryId(null);
    setEditingHistoryText('');
  };

  const executeMultiAppSearch = async (searchTerm: string, source: SourceAppFilter = sourceFilter) => {
    const clean = searchTerm.trim();
    if (!clean) return;
    recordSearchTerm(clean);
    setSearchingOnline(true);
    setHasSearchedOnline(true);
    try {
      const results = await searchMusicMultiSource(clean, source);
      setOnlineResults(results);
    } catch {
      setOnlineResults([]);
    } finally {
      setSearchingOnline(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeMultiAppSearch(query, sourceFilter);
  };

  const handleSourceChange = (nextSource: SourceAppFilter) => {
    setSourceFilter(nextSource);
    if (query.trim()) {
      executeMultiAppSearch(query, nextSource);
    }
  };

  const filteredOnline = onlineResults.filter((item) => {
    if (versionFilter === 'video') return item.hasVideo;
    if (versionFilter === 'audio') return !item.hasVideo || item.versionLabel.toLowerCase().includes('audio');
    if (versionFilter === 'live') {
      const v = item.versionLabel.toLowerCase();
      return v.includes('vivo') || v.includes('acústico') || v.includes('remix') || v.includes('cover');
    }
    if (versionFilter === 'direct') return item.downloadableDirect;
    return true;
  });

  const localMatches = tracks.filter((t) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q)
    );
  });

  const convertResultToMediaItem = (item: MultiSourceResult): MediaItem => {
    const directMode = isLocalWebviewWithoutBackend();
    const playableAudio = item.audioStreamUrl
      ? directMode
        ? item.audioStreamUrl
        : `/api/proxy?url=${encodeURIComponent(item.audioStreamUrl)}`
      : '';
    const playableVideo = item.videoStreamUrl
      ? directMode
        ? item.videoStreamUrl
        : `/api/proxy?url=${encodeURIComponent(item.videoStreamUrl)}`
      : undefined;

    return {
      id: item.id,
      title: item.title,
      artist: item.artist,
      album: item.album,
      year: new Date().getFullYear(),
      duration: item.duration || 0,
      genre: `${item.sourceApp} · ${item.versionLabel}`,
      coverUrl: item.coverUrl || COVER_SOLAR,
      accentColor: '#1DB954',
      audioUrl: playableAudio,
      videoUrl: playableVideo,
      youtubeId: item.youtubeId,
      sourceApp: item.sourceApp,
      versionLabel: item.versionLabel,
      hasVideo: item.hasVideo,
      format: item.maxQualityLabel,
      isDownloaded: false,
      sourceUrl: item.videoStreamUrl || item.audioStreamUrl || item.externalPageUrl,
      addedAt: Date.now(),
    };
  };

  const handlePlayOnlineResult = (item: MultiSourceResult, mode: 'audio' | 'video') => {
    const mediaItem = convertResultToMediaItem(item);
    onAddExternalTrack(mediaItem, true, mode);
  };

  const handleDownloadOnlineResult = (item: MultiSourceResult) => {
    onOpenDownload({
      mediaId: item.id,
      url: item.videoStreamUrl || item.audioStreamUrl || '',
      youtubeId: item.youtubeId,
      sourceApp: item.sourceApp,
      title: item.title,
      artist: item.artist,
      album: item.album,
      coverUrl: item.coverUrl || COVER_SOLAR,
      hasVideo: item.hasVideo,
    });
  };

  const handleProbeUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    setProbing(true);
    setProbeError(null);
    setProbeResult(null);

    try {
      const data = await probeUrlSmart(raw);
      setProbeResult(data as ProbeResult);
    } catch (err) {
      setProbeError(
        err instanceof Error && err.message ? err.message : 'No se pudo analizar el enlace.'
      );
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <header className="pt-2 space-y-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Buscar Canciones y Videos Originales
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Encuentra versiones originales de YouTube, Audius, Apple Music, Deezer e Internet Archive para reproducir o descargar en MP3 y MP4 HD.
          </p>
        </div>

        {/* Multi-App Search Form */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Escribe el nombre de la canción, artista o video..."
              className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#202020] border border-white/10 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[var(--sonora-accent)]"
            />
          </div>
          <button
            type="submit"
            disabled={searchingOnline || !query.trim()}
            className="min-h-[48px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-50 text-sm font-bold text-black flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
          >
            {searchingOnline ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{searchingOnline ? 'Buscando...' : 'Buscar en apps'}</span>
          </button>
        </form>

        {/* Editable & Deletable Search History */}
        {searchHistory.length > 0 && (
          <div className="rounded-2xl bg-[#181818]/90 border border-white/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[var(--sonora-accent)]" />
                <span>Historial de búsqueda ({searchHistory.length})</span>
              </p>
              <button
                type="button"
                onClick={handleClearHistory}
                className="text-[11px] font-semibold text-zinc-400 hover:text-rose-400 transition-colors flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                <span>Borrar todo</span>
              </button>
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {searchHistory.map((entry) => {
                const isEditing = editingHistoryId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#121212] border border-white/5 hover:border-white/15 transition-colors"
                  >
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSaveEditHistory(entry.id);
                        }}
                        className="flex items-center gap-2 flex-1 min-w-0"
                      >
                        <input
                          type="text"
                          value={editingHistoryText}
                          onChange={(e) => setEditingHistoryText(e.target.value)}
                          autoFocus
                          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#202020] border border-[var(--sonora-accent)] text-xs text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Guardar búsqueda"
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingHistoryId(null)}
                          aria-label="Cancelar edición"
                          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-[#242424] text-zinc-300"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(entry.query);
                            executeMultiAppSearch(entry.query, sourceFilter);
                          }}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                        >
                          <History className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span className="text-xs font-medium text-zinc-200 truncate">
                            {entry.query}
                          </span>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditHistory(entry)}
                            aria-label={`Editar ${entry.query}`}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteHistoryItem(entry.id)}
                            aria-label={`Eliminar ${entry.query}`}
                            className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick suggestions */}
        {!hasSearchedOnline && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-400">Sugerencias:</span>
            {QUICK_SEARCHES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setQuery(s);
                  executeMultiAppSearch(s, sourceFilter);
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#202020] hover:bg-[#2A2A2A] text-xs font-medium text-zinc-200 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* App Selector Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {SOURCE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSourceChange(tab.id)}
              className={`min-h-[38px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sourceFilter === tab.id
                  ? 'bg-white text-black'
                  : 'bg-[#202020] text-zinc-300 hover:bg-[#2B2B2B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Multi-App Search Results with Different Versions of the Same Song Name */}
      {hasSearchedOnline && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">
                Opciones y versiones disponibles ({filteredOnline.length})
              </h2>
              <p className="text-xs text-zinc-400">
                Elige la versión exacta (Video Oficial, Audio, En Vivo, Acústico o Pista Completa) para reproducir o descargar.
              </p>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'video', label: 'Con Video' },
                  { id: 'audio', label: 'Solo Audio' },
                  { id: 'live', label: 'En Vivo / Remix' },
                  { id: 'direct', label: 'Descarga Directa' },
                ] as Array<{ id: VersionFilter; label: string }>
              ).map((vf) => (
                <button
                  key={vf.id}
                  type="button"
                  onClick={() => setVersionFilter(vf.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    versionFilter === vf.id
                      ? 'bg-[var(--sonora-accent)] text-black'
                      : 'bg-[#181818] text-zinc-300 hover:bg-[#242424]'
                  }`}
                >
                  {vf.label}
                </button>
              ))}
            </div>
          </div>

          {searchingOnline ? (
            <div className="p-10 rounded-2xl bg-[#181818] flex flex-col items-center justify-center gap-3 text-zinc-300">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
              <p className="text-sm">Consultando YouTube, Audius, Apple Music, Deezer e Internet Archive...</p>
            </div>
          ) : filteredOnline.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#181818] text-center space-y-1">
              <p className="text-sm font-medium text-zinc-200">No se encontraron versiones con este filtro.</p>
              <p className="text-xs text-zinc-400">Prueba cambiando a "Todas las apps" o busca otro título.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] overflow-hidden">
              {filteredOnline.map((item) => {
                const active = item.id === currentTrackId;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 hover:bg-white/5 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayOnlineResult(item, item.hasVideo ? 'video' : 'audio')}
                      className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                    >
                      <img
                        src={item.coverUrl || COVER_SOLAR}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-14 h-14 rounded-lg object-cover bg-[#242424] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className={`text-sm font-bold truncate ${active ? 'text-[var(--sonora-accent)]' : 'text-white'}`}>
                          {item.title}
                        </p>
                        <p className="text-xs text-zinc-300 truncate mt-0.5">
                          {item.artist} <span aria-hidden="true">·</span> {item.sourceApp}{' '}
                          <span aria-hidden="true">·</span> {item.versionLabel}
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                          {item.duration > 0 ? `${formatTime(item.duration)} · ` : ''}
                          {item.maxQualityLabel}
                          {item.isFullTrack ? ' · Canción completa' : ' · Avance oficial'}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0 pl-16 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => handlePlayOnlineResult(item, 'audio')}
                        className="min-h-[38px] px-3 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Audio</span>
                      </button>
                      {item.hasVideo && (
                        <button
                          type="button"
                          onClick={() => handlePlayOnlineResult(item, 'video')}
                          className="min-h-[38px] px-3 rounded-lg bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white flex items-center gap-1.5"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Video</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDownloadOnlineResult(item)}
                        className="min-h-[38px] px-3.5 rounded-lg bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Direct Link / HLS Downloader Card */}
      <section className="rounded-2xl bg-[#181818] border border-white/10 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#242424] flex items-center justify-center text-[var(--sonora-accent)] shrink-0">
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Pegar enlace directo de audio o video (HTTP / HLS .m3u8)</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Analiza cualquier enlace directo y descárgalo convertido en MP3 hasta 320 kbps o Video MP4 hasta 1080p.
            </p>
          </div>
        </div>

        <form onSubmit={handleProbeUrl} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://ejemplo.com/cancion.mp3 o video.mp4 o stream.m3u8"
            className="flex-1 h-12 px-4 rounded-xl bg-[#121212] border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[var(--sonora-accent)]"
          />
          <button
            type="submit"
            disabled={probing || !urlInput.trim()}
            className="min-h-[48px] px-5 rounded-xl bg-[#282828] hover:bg-[#343434] disabled:opacity-50 text-sm font-bold text-white flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
          >
            {probing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
            <span>{probing ? 'Analizando...' : 'Analizar enlace'}</span>
          </button>
        </form>

        {probeError && <p className="text-xs text-rose-400">{probeError}</p>}

        {probeResult && (
          <div className="p-4 rounded-xl bg-[#121212] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {probeResult.title || probeResult.filename}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                {probeResult.isYoutube
                  ? `YouTube Video · ${probeResult.artist || 'YouTube'}`
                  : `${probeResult.isVideo ? 'Video + Audio' : 'Audio'} · ${probeResult.contentType}`}
                {probeResult.contentLength
                  ? ` · ${(probeResult.contentLength / (1024 * 1024)).toFixed(2)} MB`
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (probeResult.isYoutube && probeResult.youtubeId) {
                    onAddExternalTrack(
                      {
                        id: `yt-${probeResult.youtubeId}`,
                        title: probeResult.title || 'Video de YouTube',
                        artist: probeResult.artist || 'YouTube',
                        album: 'YouTube',
                        year: new Date().getFullYear(),
                        duration: 0,
                        genre: 'YouTube',
                        coverUrl: probeResult.coverUrl || COVER_SOLAR,
                        accentColor: '#1DB954',
                        audioUrl: '',
                        youtubeId: probeResult.youtubeId,
                        sourceApp: 'YouTube',
                        hasVideo: true,
                        format: '1080p HD / MP3 320k',
                        isDownloaded: false,
                        sourceUrl: probeResult.url,
                        addedAt: Date.now(),
                      },
                      true,
                      'video'
                    );
                    return;
                  }
                  const playableUrl = isLocalWebviewWithoutBackend()
                    ? probeResult.url
                    : `/api/proxy?url=${encodeURIComponent(probeResult.url)}`;
                  onAddExternalTrack(
                    {
                      id: `ext-${Date.now()}`,
                      title: probeResult.filename.replace(/\.[^.]+$/, '') || 'Enlace multimedia',
                      artist: new URL(probeResult.url).hostname,
                      album: 'Enlace directo',
                      year: new Date().getFullYear(),
                      duration: 0,
                      genre: probeResult.isVideo ? 'Video' : 'Audio',
                      coverUrl: COVER_SOLAR,
                      accentColor: '#1DB954',
                      audioUrl: playableUrl,
                      videoUrl: probeResult.isVideo ? playableUrl : undefined,
                      hasVideo: probeResult.isVideo,
                      isHls: probeResult.isHls,
                      format: probeResult.isHls ? 'HLS M3U8' : probeResult.isVideo ? 'MP4' : 'Audio HTTP',
                      sizeBytes: probeResult.contentLength || undefined,
                      isDownloaded: false,
                      sourceUrl: probeResult.url,
                      addedAt: Date.now(),
                    },
                    true,
                    probeResult.isVideo ? 'video' : 'audio'
                  );
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Reproducir</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDownload(
                    probeResult.isYoutube && probeResult.youtubeId
                      ? {
                          mediaId: `yt-${probeResult.youtubeId}`,
                          url: '',
                          youtubeId: probeResult.youtubeId,
                          sourceApp: 'YouTube',
                          title: probeResult.title || 'Video de YouTube',
                          artist: probeResult.artist || 'YouTube',
                          coverUrl: probeResult.coverUrl || COVER_SOLAR,
                          hasVideo: true,
                        }
                      : {
                          url: probeResult.url,
                          title: probeResult.filename.replace(/\.[^.]+$/, '') || 'Descarga directa',
                          artist: new URL(probeResult.url).hostname,
                          coverUrl: COVER_SOLAR,
                          hasVideo: probeResult.isVideo,
                          sizeBytes: probeResult.contentLength || undefined,
                        }
                  )
                }
                className="min-h-[40px] px-4 rounded-xl bg-[var(--sonora-accent)] text-xs font-bold text-black flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar MP3 / MP4</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Local Library / Studio Catalog Matches */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[var(--sonora-accent)]" />
            <span>En tu biblioteca y catálogo local</span>
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">{localMatches.length} pistas</span>
        </div>

        <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] overflow-hidden">
          {localMatches.map((track) => {
            const active = track.id === currentTrackId;
            return (
              <div
                key={track.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onPlayTrack(track, 'audio')}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                >
                  <img
                    src={track.coverUrl}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover bg-[#242424] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className={`text-sm font-bold truncate ${active ? 'text-[var(--sonora-accent)]' : 'text-white'}`}>
                      {track.title}
                    </p>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      {track.artist} · {track.genre} · {track.format}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {track.hasVideo && (
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, 'video')}
                      aria-label={`Ver video de ${track.title}`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDownload({
                        mediaId: track.id,
                        url: track.videoUrl || track.audioUrl,
                        youtubeId: track.youtubeId,
                        sourceApp: track.sourceApp,
                        title: track.title,
                        artist: track.artist,
                        album: track.album,
                        coverUrl: track.coverUrl,
                        hasVideo: track.hasVideo,
                        sizeBytes: track.sizeBytes,
                      })
                    }
                    aria-label={`Descargar ${track.title}`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
