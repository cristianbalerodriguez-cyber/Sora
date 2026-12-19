import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Link2,
  Play,
  Search,
  Video,
  Loader2,
  Disc3,
  History,
  Pencil,
  Trash2,
  Check,
  X,
  Mic,
  MicOff,
  Sparkles,
  Wand2,
  ArrowLeft,
  ListMusic,
  AlertCircle,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { MediaItem, MultiSourceResult, Playlist, SearchHistoryEntry } from '../types/media';
import { COVER_SOLAR } from '../data/catalog';
import { DownloadSheetTarget } from './FormatQualitySheet';
import { formatTime } from './MiniPlayer';
import { probeUrlSmart, searchMusicMultiSource } from '../services/clientMediaApi';
import {
  isLocalWebviewWithoutBackend,
  requestMicrophonePermission,
} from '../services/nativeAndroid';
import { loadSearchHistory, saveSearchHistory } from '../services/db';
import {
  AiAudioIdentifyResponse,
  AiDiscoverResponse,
  AiSongSuggestion,
  aiDiscoverSongs,
  aiGenerateMix,
  aiIdentifyAudio,
} from '../services/aiMusicApi';
import {
  AlbumSummary,
  AlbumTrack,
  fetchAlbumTracks,
  searchAlbumsMultiSource,
} from '../services/albumApi';
import {
  ArtistProfileData,
  ArtistSummary,
  FEATURED_ARTISTS,
  FEATURED_PLAYLIST_QUERIES,
  PlaylistSummary,
  fetchArtistProfile,
  fetchPlaylistTracks,
  searchArtistsMultiSource,
  searchPlaylistsMultiSource,
} from '../services/artistPlaylistApi';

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

export type SearchPanelMode = 'search' | 'artists' | 'playlists' | 'albums' | 'ai' | 'mix' | 'url';

interface SearchAndUrlViewProps {
  open: boolean;
  initialMode?: SearchPanelMode;
  initialQuery?: string;
  initialQueryToken?: number;
  tracks: MediaItem[];
  currentTrackId?: string;
  onClose: () => void;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayQueue: (queueTracks: MediaItem[], startIndex?: number, label?: string) => void;
  onOpenDownload: (target: DownloadSheetTarget) => void;
  onAddExternalTrack: (track: MediaItem, playImmediately: boolean, mode?: 'audio' | 'video') => void;
  onBatchDownloadTracks: (targets: DownloadSheetTarget[], label?: string) => void;
  onCreateAiMixPlaylist: (playlist: Playlist, resolvedTracks: MediaItem[], playNow: boolean) => void;
}

type SourceAppFilter = 'all' | 'studio' | 'youtube' | 'audius' | 'archive';
type VersionFilter = 'all' | 'video' | 'audio' | 'live' | 'direct';

const SOURCE_TABS: Array<{ id: SourceAppFilter; label: string }> = [
  { id: 'all', label: 'Todas las fuentes' },
  { id: 'studio', label: 'Estudio 320k' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'audius', label: 'Audius' },
  { id: 'archive', label: 'Internet Archive' },
];

const QUICK_SEARCHES = [
  'Coldplay Viva La Vida',
  'Daft Punk Instant Crush',
  'Bad Bunny Monaco',
  'The Weeknd Blinding Lights',
  'Shakira',
  'Peso Pluma',
];

const MIX_MOODS = [
  'Sorpréndeme',
  'Fiesta',
  'Relax',
  'Entreno',
  'Noche',
  'Viaje',
  'Concentración',
];

function blobToBase64Raw(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const str = typeof reader.result === 'string' ? reader.result : '';
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : str);
    };
    reader.onerror = () => reject(reader.error || new Error('No se pudo procesar el audio.'));
    reader.readAsDataURL(blob);
  });
}

export const SearchAndUrlView: React.FC<SearchAndUrlViewProps> = ({
  open,
  initialMode = 'search',
  initialQuery = '',
  initialQueryToken = 0,
  tracks,
  currentTrackId,
  onClose,
  onPlayTrack,
  onPlayQueue,
  onOpenDownload,
  onAddExternalTrack,
  onBatchDownloadTracks,
  onCreateAiMixPlaylist,
}) => {
  const [panelMode, setPanelMode] = useState<SearchPanelMode>(initialMode);
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceAppFilter>('all');
  const [versionFilter, setVersionFilter] = useState<VersionFilter>('all');

  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>(() => loadSearchHistory());
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);
  const [editingHistoryText, setEditingHistoryText] = useState('');

  const [onlineResults, setOnlineResults] = useState<MultiSourceResult[]>([]);
  const [albumResults, setAlbumResults] = useState<AlbumSummary[]>([]);
  const [selectedAlbum, setSelectedAlbum] = useState<AlbumSummary | null>(null);
  const [albumTracks, setAlbumTracks] = useState<AlbumTrack[]>([]);
  const [loadingAlbumTracks, setLoadingAlbumTracks] = useState(false);
  const [selectedAlbumTrackIds, setSelectedAlbumTrackIds] = useState<Set<string>>(new Set());

  // Artists (Spotify-style profile with famous songs, albums & playlists)
  const [artistResults, setArtistResults] = useState<ArtistSummary[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<ArtistSummary | null>(null);
  const [artistProfile, setArtistProfile] = useState<ArtistProfileData | null>(null);
  const [loadingArtistProfile, setLoadingArtistProfile] = useState(false);

  // Curated Playlists
  const [playlistResults, setPlaylistResults] = useState<PlaylistSummary[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<PlaylistSummary | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<MultiSourceResult[]>([]);
  const [loadingPlaylistTracks, setLoadingPlaylistTracks] = useState(false);
  const [selectedPlaylistTrackIds, setSelectedPlaylistTrackIds] = useState<Set<string>>(new Set());

  const [searchingOnline, setSearchingOnline] = useState(false);
  const [hasSearchedOnline, setHasSearchedOnline] = useState(false);

  // URL probe
  const [urlInput, setUrlInput] = useState('');
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);

  // AI Mode
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<AiDiscoverResponse | null>(null);

  // Audio Mic Recognition
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [identifyingAudio, setIdentifyingAudio] = useState(false);
  const [audioIdError, setAudioIdError] = useState<string | null>(null);
  const [audioIdResult, setAudioIdResult] = useState<AiAudioIdentifyResponse | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);

  // AI Mix Creator
  const [mixMood, setMixMood] = useState<string>('Sorpréndeme');
  const [mixCustomPrompt, setMixCustomPrompt] = useState('');
  const [mixLoading, setMixLoading] = useState(false);
  const [mixError, setMixError] = useState<string | null>(null);
  const [mixStatusText, setMixStatusText] = useState('');
  const [lastMixPreview, setLastMixPreview] = useState<{
    title: string;
    description: string;
    tracks: MediaItem[];
    playlist: Playlist;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const lastAutoTokenRef = useRef<number>(0);

  useEffect(() => {
    if (open) {
      setPanelMode(initialMode);
      const shouldAutoRun = Boolean(initialQuery.trim()) && initialQueryToken !== lastAutoTokenRef.current;
      if (shouldAutoRun) {
        lastAutoTokenRef.current = initialQueryToken;
        executeMultiAppSearch(initialQuery, 'all', {
          targetMode: initialMode,
          openTopArtist: initialMode === 'artists',
        });
      } else {
        window.setTimeout(() => {
          if (initialMode === 'search') searchInputRef.current?.focus();
        }, 120);
      }
    } else {
      stopRecordingCleanup();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialMode, initialQuery, initialQueryToken]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const stopRecordingCleanup = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (autoStopTimerRef.current) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    try {
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    } catch {
      // ignore
    }
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
  };

  if (!open) return null;

  const likedTracks = tracks.filter((t) => t.isFavorite);
  const seedTracks = likedTracks.length > 0 ? likedTracks : tracks.slice(0, 8);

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

  const convertResultToMediaItem = (item: MultiSourceResult): MediaItem => {
    const directMode = isLocalWebviewWithoutBackend();
    const isDirectCorsAudio = Boolean(item.audioStreamUrl && /saavncdn\.com/i.test(item.audioStreamUrl));
    const playableAudio = item.audioStreamUrl
      ? directMode || isDirectCorsAudio
        ? item.audioStreamUrl
        : `/api/proxy?url=${encodeURIComponent(item.audioStreamUrl)}`
      : '';
    const isDirectCorsVideo = Boolean(item.videoStreamUrl && /saavncdn\.com/i.test(item.videoStreamUrl));
    const playableVideo = item.videoStreamUrl
      ? directMode || isDirectCorsVideo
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

  const executeMultiAppSearch = async (
    searchTerm: string,
    source: SourceAppFilter = sourceFilter,
    opts?: { targetMode?: SearchPanelMode; openTopArtist?: boolean }
  ) => {
    const clean = searchTerm.trim();
    if (!clean) return;
    // Detect pasted URL automatically
    if (/^https?:\/\//i.test(clean) && !clean.includes(' ')) {
      setUrlInput(clean);
      setPanelMode('url');
      runUrlProbe(clean);
      return;
    }
    const nextMode = opts?.targetMode ?? panelMode;
    if (nextMode !== 'albums' && nextMode !== 'artists' && nextMode !== 'playlists') {
      setPanelMode('search');
    } else if (opts?.targetMode) {
      setPanelMode(opts.targetMode);
    }
    setSelectedAlbum(null);
    setAlbumTracks([]);
    setSelectedArtist(null);
    setArtistProfile(null);
    setSelectedPlaylist(null);
    setPlaylistTracks([]);
    setQuery(clean);
    recordSearchTerm(clean);
    setSearchingOnline(true);
    setHasSearchedOnline(true);
    try {
      const [results, albums, artists, playlistsFound] = await Promise.all([
        searchMusicMultiSource(clean, source),
        searchAlbumsMultiSource(clean),
        searchArtistsMultiSource(clean),
        searchPlaylistsMultiSource(clean),
      ]);
      setOnlineResults(results);
      setAlbumResults(albums);
      setArtistResults(artists);
      setPlaylistResults(playlistsFound);

      if (opts?.openTopArtist && artists.length > 0) {
        const cleanLow = clean.toLowerCase();
        const bestArtist =
          artists.find((a) => a.name.toLowerCase() === cleanLow) || artists[0];
        handleOpenArtist(bestArtist);
      }
    } catch {
      setOnlineResults([]);
      setAlbumResults([]);
      setArtistResults([]);
      setPlaylistResults([]);
    } finally {
      setSearchingOnline(false);
    }
  };

  const handleOpenAlbum = async (album: AlbumSummary) => {
    setSelectedAlbum(album);
    setPanelMode('albums');
    setAlbumTracks([]);
    setSelectedAlbumTrackIds(new Set());
    setLoadingAlbumTracks(true);
    try {
      const list = await fetchAlbumTracks(album);
      setAlbumTracks(list);
      setSelectedAlbumTrackIds(new Set(list.map((t) => t.id)));
    } catch {
      setAlbumTracks([]);
    } finally {
      setLoadingAlbumTracks(false);
    }
  };

  const handleOpenArtist = async (artist: ArtistSummary) => {
    setSelectedArtist(artist);
    setPanelMode('artists');
    setArtistProfile(null);
    setLoadingArtistProfile(true);
    try {
      const profile = await fetchArtistProfile(artist);
      setArtistProfile(profile);
      setSelectedArtist(profile.artist);
    } catch {
      setArtistProfile({ artist, topSongs: [], albums: [], playlists: [] });
    } finally {
      setLoadingArtistProfile(false);
    }
  };

  const handleOpenFeaturedArtist = async (name: string, genre: string) => {
    setQuery(name);
    setPanelMode('artists');
    setSelectedArtist({ id: `seed-${name}`, name, coverUrl: '', genre, isVerified: true });
    setArtistProfile(null);
    setLoadingArtistProfile(true);
    try {
      const found = await searchArtistsMultiSource(name);
      const best =
        found.find((a) => a.name.toLowerCase() === name.toLowerCase()) ||
        found[0] || { id: `seed-${name}`, name, coverUrl: '', genre, isVerified: true };
      const profile = await fetchArtistProfile(best);
      setArtistProfile(profile);
      setSelectedArtist(profile.artist);
    } catch {
      setArtistProfile({
        artist: { id: `seed-${name}`, name, coverUrl: '', genre, isVerified: true },
        topSongs: [],
        albums: [],
        playlists: [],
      });
    } finally {
      setLoadingArtistProfile(false);
    }
  };

  const handleOpenPlaylist = async (pl: PlaylistSummary) => {
    setSelectedPlaylist(pl);
    setPanelMode('playlists');
    setPlaylistTracks([]);
    setSelectedPlaylistTrackIds(new Set());
    setLoadingPlaylistTracks(true);
    try {
      const list = await fetchPlaylistTracks(pl.id);
      setPlaylistTracks(list);
      setSelectedPlaylistTrackIds(new Set(list.map((t) => t.id)));
    } catch {
      setPlaylistTracks([]);
    } finally {
      setLoadingPlaylistTracks(false);
    }
  };

  const togglePlaylistTrackSelection = (id: string) => {
    setSelectedPlaylistTrackIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadPlaylistSelection = (allTracks: boolean) => {
    const chosen = allTracks
      ? playlistTracks
      : playlistTracks.filter((t) => selectedPlaylistTrackIds.has(t.id));
    if (chosen.length === 0) return;
    const targets: DownloadSheetTarget[] = chosen.map((t) => ({
      mediaId: t.id,
      url: t.audioStreamUrl || '',
      sourceApp: t.sourceApp,
      title: t.title,
      artist: t.artist,
      album: selectedPlaylist?.name || t.album,
      coverUrl: t.coverUrl || selectedPlaylist?.coverUrl || COVER_SOLAR,
      hasVideo: false,
      isFullTrack: true,
      expectedDuration: t.duration,
    }));
    const label = allTracks
      ? `Lista "${selectedPlaylist?.name || 'Lista'}" (${targets.length} canciones)`
      : `${targets.length} ${targets.length === 1 ? 'canción seleccionada' : 'canciones seleccionadas'} de "${selectedPlaylist?.name || 'Lista'}"`;
    onBatchDownloadTracks(targets, label);
  };

  const handleDownloadArtistTopSongs = () => {
    const songs = artistProfile?.topSongs || [];
    if (songs.length === 0) return;
    const targets: DownloadSheetTarget[] = songs.slice(0, 15).map((t) => ({
      mediaId: t.id,
      url: t.audioStreamUrl || '',
      sourceApp: t.sourceApp,
      title: t.title,
      artist: t.artist,
      album: t.album,
      coverUrl: t.coverUrl || selectedArtist?.coverUrl || COVER_SOLAR,
      hasVideo: false,
      isFullTrack: true,
      expectedDuration: t.duration,
    }));
    onBatchDownloadTracks(
      targets,
      `Top de ${selectedArtist?.name || 'Artista'} (${targets.length} canciones)`
    );
  };

  const toggleAlbumTrackSelection = (id: string) => {
    setSelectedAlbumTrackIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const convertAlbumTrackToMediaItem = (tr: AlbumTrack): MediaItem => {
    const directMode = isLocalWebviewWithoutBackend();
    const playable = tr.audioUrl
      ? directMode
        ? tr.audioUrl
        : `/api/proxy?url=${encodeURIComponent(tr.audioUrl)}`
      : '';
    return {
      id: tr.id,
      title: tr.title,
      artist: tr.artist,
      album: tr.album,
      year: new Date().getFullYear(),
      duration: tr.duration || 0,
      genre: `${tr.sourceApp} · Álbum`,
      coverUrl: tr.coverUrl || COVER_SOLAR,
      accentColor: '#1DB954',
      audioUrl: playable,
      sourceApp: tr.sourceApp,
      hasVideo: false,
      format: tr.maxQualityLabel,
      isFullTrack: tr.isFullTrack,
      isDownloaded: false,
      sourceUrl: tr.audioUrl,
      addedAt: Date.now(),
    };
  };

  const handleDownloadAlbumSelection = (allTracks: boolean) => {
    const chosen = allTracks
      ? albumTracks
      : albumTracks.filter((t) => selectedAlbumTrackIds.has(t.id));
    if (chosen.length === 0) return;
    const targets: DownloadSheetTarget[] = chosen.map((t) => ({
      mediaId: t.id,
      url: t.audioUrl,
      sourceApp: t.sourceApp,
      title: t.title,
      artist: t.artist,
      album: t.album,
      coverUrl: t.coverUrl || selectedAlbum?.coverUrl || COVER_SOLAR,
      hasVideo: false,
      isFullTrack: t.isFullTrack,
      expectedDuration: t.duration,
    }));
    const label = allTracks
      ? `Álbum "${selectedAlbum?.title || 'Álbum'}" (${targets.length} canciones)`
      : `${targets.length} ${targets.length === 1 ? 'canción seleccionada' : 'canciones seleccionadas'} de "${selectedAlbum?.title || 'Álbum'}"`;
    onBatchDownloadTracks(targets, label);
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
    if (!query.trim()) return false;
    const q = query.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q)
    );
  });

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
      isFullTrack: item.isFullTrack,
      expectedDuration: item.duration,
    });
  };

  const runUrlProbe = async (raw: string) => {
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

  const handleProbeUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = urlInput.trim();
    if (!raw) return;
    runUrlProbe(raw);
  };

  // --- AI Discovery Mode ---
  const handleRunAiDiscover = async (e?: React.FormEvent, customText?: string) => {
    if (e) e.preventDefault();
    const text = (customText ?? aiPrompt).trim();
    if (!text) return;
    setAiPrompt(text);
    setAiLoading(true);
    setAiError(null);
    setAiResponse(null);
    try {
      const data = await aiDiscoverSongs(
        text,
        likedTracks.map((t) => ({ title: t.title, artist: t.artist }))
      );
      setAiResponse(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'No se pudo consultar el modo IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSearchSuggestion = (suggestion: AiSongSuggestion) => {
    const term = suggestion.searchQuery || `${suggestion.title} ${suggestion.artist}`;
    executeMultiAppSearch(term, 'all');
  };

  // --- Audio Mic Song Recognition ---
  const analyzeRecordedBlob = async (blob: Blob) => {
    setIdentifyingAudio(true);
    setAudioIdError(null);
    setAudioIdResult(null);
    try {
      const base64 = await blobToBase64Raw(blob);
      const mimeType = blob.type || 'audio/webm';
      const result = await aiIdentifyAudio(base64, mimeType, query.trim() || undefined);
      setAudioIdResult(result);
      if (result.searchQuery && (result.identified || result.title)) {
        executeMultiAppSearch(result.searchQuery || `${result.title} ${result.artist}`, 'all');
      }
    } catch (err) {
      setAudioIdError(
        err instanceof Error ? err.message : 'No se pudo identificar la canción con el audio.'
      );
    } finally {
      setIdentifyingAudio(false);
    }
  };

  const stopRecordingAndIdentify = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      stopRecordingCleanup();
    }
  };

  const handleStartAudioSearch = async () => {
    setAudioIdError(null);
    setAudioIdResult(null);

    const granted = await requestMicrophonePermission();
    if (!granted) {
      setAudioIdError('Permite el acceso al micrófono para buscar canciones escuchando el audio.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAudioIdError('Este dispositivo no permite grabar audio desde el micrófono.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const mimeCandidate = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeCandidate
        ? new MediaRecorder(stream, { mimeType: mimeCandidate })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mime });
        stopRecordingCleanup();
        if (blob.size > 500) {
          analyzeRecordedBlob(blob);
        } else {
          setAudioIdError('No se captó suficiente audio. Acércate al sonido e intenta de nuevo.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);

      autoStopTimerRef.current = window.setTimeout(() => {
        stopRecordingAndIdentify();
      }, 7500);
    } catch {
      stopRecordingCleanup();
      setAudioIdError('No se pudo abrir el micrófono. Revisa los permisos de audio.');
    }
  };

  // --- AI Mix Creator ---
  const handleCreateAiMix = async (playImmediately = true) => {
    setMixLoading(true);
    setMixError(null);
    setMixStatusText('Analizando las canciones que te gustan...');
    try {
      const mixData = await aiGenerateMix(
        seedTracks.map((t) => ({ title: t.title, artist: t.artist, genre: t.genre })),
        mixMood,
        mixCustomPrompt.trim() || undefined
      );

      setMixStatusText(`Buscando "${mixData.mixTitle}" en todas las fuentes...`);
      const resolvedItems: MediaItem[] = [];
      const seenIds = new Set<string>();

      const lookupResults = await Promise.all(
        (mixData.tracks || []).slice(0, 8).map(async (item) => {
          try {
            const found = await searchMusicMultiSource(
              item.searchQuery || `${item.title} ${item.artist}`,
              'all'
            );
            const best =
              found.find((r) => r.downloadableDirect && r.audioStreamUrl) ||
              found.find((r) => r.audioStreamUrl) ||
              found[0];
            return best ? convertResultToMediaItem(best) : null;
          } catch {
            return null;
          }
        })
      );

      for (const m of lookupResults) {
        if (m && !seenIds.has(m.id)) {
          seenIds.add(m.id);
          resolvedItems.push(m);
        }
      }

      if (resolvedItems.length === 0) {
        throw new Error('La IA armó la lista, pero no se pudieron obtener enlaces reproducibles ahora.');
      }

      const playlist: Playlist = {
        id: `ai-mix-${Date.now()}`,
        name: mixData.mixTitle || `Mix IA · ${mixMood}`,
        description: mixData.description || `Creado con IA basado en tus gustos (${mixMood})`,
        coverUrl: resolvedItems[0]?.coverUrl || COVER_SOLAR,
        trackIds: resolvedItems.map((t) => t.id),
        createdAt: Date.now(),
      };

      setLastMixPreview({
        title: playlist.name,
        description: playlist.description,
        tracks: resolvedItems,
        playlist,
      });
      onCreateAiMixPlaylist(playlist, resolvedItems, playImmediately);
    } catch (err) {
      setMixError(err instanceof Error ? err.message : 'No se pudo generar el mix con IA.');
    } finally {
      setMixLoading(false);
      setMixStatusText('');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscador completo e IA"
      className="fixed inset-0 z-[45] bg-[#0B0B0B] flex flex-col overflow-hidden"
    >
      {/* Fixed Top Search Bar */}
      <div className="shrink-0 bg-[#111111]/95 backdrop-blur-xl border-b border-white/10 px-3 sm:px-6 pt-3 pb-3 space-y-3">
        <div className="max-w-5xl mx-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar búsqueda"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/5 hover:bg-white/15 text-zinc-200 transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Busca canciones, artistas, letras, videos o pega un enlace..."
                className="w-full h-11 pl-10 pr-9 rounded-full bg-[#222222] border border-white/10 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[var(--sonora-accent)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={searchingOnline || !query.trim()}
              className="hidden sm:flex min-h-[44px] px-5 rounded-full bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-50 text-xs font-bold text-black items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {searchingOnline ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Buscar</span>
            </button>
          </form>

          {/* Audio Mic Search Button */}
          <button
            type="button"
            onClick={isRecording ? stopRecordingAndIdentify : handleStartAudioSearch}
            disabled={identifyingAudio}
            aria-label={isRecording ? 'Detener grabación' : 'Buscar canción con micrófono'}
            title="Buscar con audio"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-all shrink-0 ${
              isRecording
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-[#222222] hover:bg-[#303030] text-[var(--sonora-accent)] border border-white/10'
            }`}
          >
            {identifyingAudio ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isRecording ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Salir de pantalla completa"
            className="hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="max-w-5xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'search', label: 'Todos los resultados', icon: Search },
              { id: 'artists', label: `Artistas${artistResults.length > 0 ? ` (${artistResults.length})` : ''}`, icon: Users },
              { id: 'playlists', label: `Listas${playlistResults.length > 0 ? ` (${playlistResults.length})` : ''}`, icon: ListMusic },
              { id: 'albums', label: `Álbumes${albumResults.length > 0 ? ` (${albumResults.length})` : ''}`, icon: Disc3 },
              { id: 'ai', label: 'Modo IA', icon: Sparkles },
              { id: 'mix', label: 'Mixes con IA', icon: Wand2 },
              { id: 'url', label: 'Pegar enlace', icon: Link2 },
            ] as Array<{ id: SearchPanelMode; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((mode) => {
            const Icon = mode.icon;
            const active = panelMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPanelMode(mode.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? mode.id === 'ai' || mode.id === 'mix'
                      ? 'bg-[var(--sonora-accent)] text-black'
                      : 'bg-white text-black'
                    : 'bg-[#1D1D1D] text-zinc-300 hover:bg-[#2A2A2A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Audio Recording / Recognition Status Banner */}
      {(isRecording || identifyingAudio || audioIdError || audioIdResult) && (
        <div className="shrink-0 bg-[#141414] border-b border-white/10 px-4 py-3">
          <div className="max-w-5xl mx-auto">
            {isRecording && (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
                  <p className="text-sm font-semibold text-white">
                    Escuchando audio... ({recordSeconds}s / 7s)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={stopRecordingAndIdentify}
                  className="min-h-[34px] px-3.5 rounded-full bg-rose-500 text-xs font-bold text-white"
                >
                  Identificar ahora
                </button>
              </div>
            )}

            {identifyingAudio && (
              <div className="flex items-center gap-2.5 text-sm text-[var(--sonora-accent)]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analizando el sonido con IA para encontrar la canción...</span>
              </div>
            )}

            {audioIdError && !isRecording && !identifyingAudio && (
              <div className="flex items-center justify-between gap-3 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {audioIdError}
                </span>
                <button type="button" onClick={() => setAudioIdError(null)} className="text-zinc-300">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {audioIdResult && !identifyingAudio && (
              <div className="rounded-xl bg-[#1C1C1C] border border-[var(--sonora-accent)]/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--sonora-accent)]">
                    {audioIdResult.identified ? 'Canción identificada por audio' : 'Coincidencias cercanas por audio'}
                  </p>
                  <p className="text-sm font-bold text-white truncate">
                    {audioIdResult.title || 'Sin título'} {audioIdResult.artist ? `— ${audioIdResult.artist}` : ''}
                  </p>
                  {audioIdResult.lyricsHeard && (
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      Letra detectada: "{audioIdResult.lyricsHeard}"
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => executeMultiAppSearch(audioIdResult.searchQuery || `${audioIdResult.title} ${audioIdResult.artist}`, 'all')}
                    className="min-h-[36px] px-3.5 rounded-lg bg-[var(--sonora-accent)] text-xs font-bold text-black"
                  >
                    Ver resultados
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioIdResult(null)}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Full-Screen Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 pb-28">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* --- MODE 1: FULL-SCREEN MULTI-SOURCE SEARCH --- */}
          {panelMode === 'search' && (
            <>
              {/* Source Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {SOURCE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSourceChange(tab.id)}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      sourceFilter === tab.id
                        ? 'bg-white text-black'
                        : 'bg-[#1D1D1D] text-zinc-300 hover:bg-[#2A2A2A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search History (Editable & Deletable) */}
              {!hasSearchedOnline && searchHistory.length > 0 && (
                <section className="rounded-2xl bg-[#161616] border border-white/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-zinc-200 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[var(--sonora-accent)]" />
                      <span>Historial ({searchHistory.length})</span>
                    </p>
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="text-[11px] font-semibold text-zinc-400 hover:text-rose-400 flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Borrar todo</span>
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {searchHistory.map((entry) => {
                      const isEditing = editingHistoryId === entry.id;
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#111111] border border-white/5"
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
                                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#222222] border border-[var(--sonora-accent)] text-xs text-white focus:outline-none"
                              />
                              <button
                                type="submit"
                                aria-label="Guardar"
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingHistoryId(null)}
                                aria-label="Cancelar"
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg bg-[#252525] text-zinc-300"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => executeMultiAppSearch(entry.query, sourceFilter)}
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
                </section>
              )}

              {/* Quick Suggestions & Shortcut Actions when idle */}
              {!hasSearchedOnline && (
                <section className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPanelMode('ai')}
                      className="p-4 rounded-2xl bg-gradient-to-br from-[#1DB954]/20 to-[#181818] border border-[#1DB954]/30 text-left hover:border-[#1DB954]/60 transition-colors flex items-start gap-3"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[var(--sonora-accent)] text-black flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">Buscar con Modo IA</p>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          Describe una canción, letra o estado de ánimo y la IA la encuentra por ti.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPanelMode('mix')}
                      className="p-4 rounded-2xl bg-gradient-to-br from-purple-500/20 to-[#181818] border border-purple-500/30 text-left hover:border-purple-400/60 transition-colors flex items-start gap-3"
                    >
                      <div className="w-10 h-10 rounded-xl bg-purple-500 text-white flex items-center justify-center shrink-0">
                        <Wand2 className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">Crear Mix con IA</p>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          Genera una playlist nueva mezclando canciones que te gustan.
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-zinc-400">Búsquedas rápidas</p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_SEARCHES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => executeMultiAppSearch(s, sourceFilter)}
                          className="min-h-[38px] px-4 rounded-full bg-[#1C1C1C] hover:bg-[#282828] text-xs font-semibold text-zinc-200 transition-colors"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* Local Library Matches */}
              {localMatches.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold text-zinc-200">
                    En tu biblioteca ({localMatches.length})
                  </h2>
                  <div className="divide-y divide-white/5 rounded-2xl bg-[#161616] overflow-hidden">
                    {localMatches.map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, track.hasVideo ? 'video' : 'audio')}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <img
                            src={track.coverUrl || COVER_SOLAR}
                            alt={track.title}
                            className="w-12 h-12 rounded-lg object-cover bg-[#242424] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{track.title}</p>
                            <p className="text-xs text-zinc-400 truncate">
                              {track.artist} · {track.isDownloaded ? 'Offline' : 'Biblioteca'}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, 'audio')}
                          className="min-h-[36px] px-3 rounded-lg bg-[var(--sonora-accent)] text-xs font-bold text-black flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Escuchar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Matching Artists Strip (Spotify-style circular portraits) */}
              {hasSearchedOnline && artistResults.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-[var(--sonora-accent)]" />
                      <span>Artistas ({artistResults.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPanelMode('artists')}
                      className="text-xs font-bold text-[var(--sonora-accent)] hover:underline"
                    >
                      Ver todos
                    </button>
                  </div>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {artistResults.slice(0, 6).map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => handleOpenArtist(art)}
                        className="w-32 sm:w-36 shrink-0 p-3 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-center transition-colors space-y-2"
                      >
                        <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-[#242424] flex items-center justify-center shadow-lg">
                          {art.coverUrl ? (
                            <img
                              src={art.coverUrl}
                              alt={art.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xl font-extrabold text-[var(--sonora-accent)]">
                              {art.name.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate flex items-center justify-center gap-1">
                            <span className="truncate">{art.name}</span>
                            {art.isVerified && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                            )}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate">{art.genre}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Matching Albums Strip inside All Results */}
              {hasSearchedOnline && albumResults.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <Disc3 className="w-4 h-4 text-[var(--sonora-accent)]" />
                      <span>Álbumes ({albumResults.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPanelMode('albums')}
                      className="text-xs font-bold text-[var(--sonora-accent)] hover:underline"
                    >
                      Ver todos
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {albumResults.slice(0, 4).map((alb) => (
                      <button
                        key={alb.id}
                        type="button"
                        onClick={() => handleOpenAlbum(alb)}
                        className="p-2.5 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-white/15 text-left transition-colors space-y-2"
                      >
                        <img
                          src={alb.coverUrl || COVER_SOLAR}
                          alt={alb.title}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square rounded-xl object-cover bg-[#242424]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{alb.title}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {alb.artist}
                            {alb.year ? ` · ${alb.year}` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Matching Curated Playlists Strip */}
              {hasSearchedOnline && playlistResults.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-white flex items-center gap-2">
                      <ListMusic className="w-4 h-4 text-[var(--sonora-accent)]" />
                      <span>Listas y Playlists ({playlistResults.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => setPanelMode('playlists')}
                      className="text-xs font-bold text-[var(--sonora-accent)] hover:underline"
                    >
                      Ver todas
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {playlistResults.slice(0, 4).map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => handleOpenPlaylist(pl)}
                        className="p-2.5 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-white/15 text-left transition-colors space-y-2"
                      >
                        <img
                          src={pl.coverUrl || COVER_SOLAR}
                          alt={pl.name}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-square rounded-xl object-cover bg-[#242424]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{pl.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {pl.songCount > 0 ? `${pl.songCount} canciones` : pl.subtitle}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* All Online Multi-Source Results */}
              {hasSearchedOnline && (
                <section className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h2 className="text-base font-bold text-white">
                      Todos los resultados ({filteredOnline.length})
                    </h2>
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
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                            versionFilter === vf.id
                              ? 'bg-[var(--sonora-accent)] text-black'
                              : 'bg-[#1A1A1A] text-zinc-300 hover:bg-[#262626]'
                          }`}
                        >
                          {vf.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {searchingOnline ? (
                    <div className="p-12 rounded-2xl bg-[#161616] flex flex-col items-center justify-center gap-3 text-zinc-300">
                      <Loader2 className="w-7 h-7 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-sm text-center">
                        Buscando canciones originales completas en Estudio 320k, YouTube, Audius e Internet Archive...
                      </p>
                    </div>
                  ) : filteredOnline.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#161616] text-center space-y-2">
                      <p className="text-sm font-semibold text-zinc-200">
                        No encontramos resultados con ese filtro.
                      </p>
                      <button
                        type="button"
                        onClick={() => setPanelMode('ai')}
                        className="min-h-[40px] px-4 rounded-xl bg-[var(--sonora-accent)] text-xs font-bold text-black inline-flex items-center gap-1.5"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Probar con Modo IA</span>
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/5 rounded-2xl bg-[#161616] overflow-hidden">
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
                                  {item.artist} · {item.sourceApp} · {item.versionLabel}
                                </p>
                                <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                                  {item.duration > 0 ? `${formatTime(item.duration)} · ` : ''}
                                  {item.maxQualityLabel} · Original completa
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
                                aria-label={`Descargar ${item.title}`}
                                className="min-h-[38px] px-3 rounded-lg bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black flex items-center gap-1.5"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Bajar</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {/* --- MODE 2: AI SONG DISCOVERY --- */}
          {panelMode === 'ai' && (
            <section className="space-y-5">
              <div className="rounded-2xl bg-[#161616] border border-white/10 p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-[var(--sonora-accent)]" />
                  <div>
                    <h2 className="text-lg font-extrabold text-white">Modo IA para encontrar canciones</h2>
                    <p className="text-xs text-zinc-400">
                      Cuéntame una letra que recuerdes, un estilo, una película o cómo te sientes.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleRunAiDiscover} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Ej: canciones tristes en español para manejar de noche..."
                    className="flex-1 h-12 px-4 rounded-xl bg-[#222222] border border-white/10 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[var(--sonora-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading || !aiPrompt.trim()}
                    className="min-h-[48px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-50 text-sm font-bold text-black flex items-center justify-center gap-2 shrink-0"
                  >
                    {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>Buscar con IA</span>
                  </button>
                </form>

                <div className="flex flex-wrap gap-2">
                  {[
                    'Canciones parecidas a The Weeknd',
                    'Reguetón clásico para fiesta',
                    'Rock tranquilo para estudiar',
                    'Pop alegre en español',
                  ].map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => handleRunAiDiscover(undefined, idea)}
                      className="min-h-[34px] px-3 rounded-full bg-[#222222] hover:bg-[#2E2E2E] text-xs font-medium text-zinc-200"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>

              {aiError && (
                <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-4 text-sm text-rose-200 flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>{aiError}</span>
                </div>
              )}

              {aiResponse && (
                <div className="space-y-3">
                  <p className="text-sm text-zinc-200 bg-[#181818] rounded-xl p-3.5 border border-white/10">
                    {aiResponse.summary}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {aiResponse.suggestions.map((s, idx) => (
                      <div
                        key={`${s.title}-${idx}`}
                        className="rounded-2xl bg-[#161616] border border-white/10 p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-white">{s.title}</p>
                          <p className="text-xs font-semibold text-[var(--sonora-accent)] mt-0.5">
                            {s.artist}
                          </p>
                          <p className="text-xs text-zinc-400 mt-1.5">{s.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSearchSuggestion(s)}
                          className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-[var(--sonora-accent)] hover:text-black text-xs font-bold text-white flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>Buscar y escuchar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* --- MODE 3: AI PERSONALIZED MIX CREATOR --- */}
          {panelMode === 'mix' && (
            <section className="space-y-5">
              <div className="rounded-2xl bg-[#161616] border border-white/10 p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Wand2 className="w-5 h-5 text-[var(--sonora-accent)]" />
                  <div>
                    <h2 className="text-lg font-extrabold text-white">Crear Mixes con IA</h2>
                    <p className="text-xs text-zinc-400">
                      Basado en {likedTracks.length > 0 ? `${likedTracks.length} canciones que te gustan` : `${seedTracks.length} canciones recientes de tu biblioteca`}.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-300">Elige el ambiente del mix</p>
                  <div className="flex flex-wrap gap-2">
                    {MIX_MOODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMixMood(m)}
                        className={`min-h-[38px] px-4 rounded-full text-xs font-bold transition-colors ${
                          mixMood === m
                            ? 'bg-[var(--sonora-accent)] text-black'
                            : 'bg-[#222222] text-zinc-300 hover:bg-[#2F2F2F]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={mixCustomPrompt}
                  onChange={(e) => setMixCustomPrompt(e.target.value)}
                  placeholder="Opcional: agrega artistas, época o estilo (ej. 2010s, acústico, energía alta)"
                  className="w-full h-11 px-4 rounded-xl bg-[#222222] border border-white/10 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[var(--sonora-accent)]"
                />

                <button
                  type="button"
                  onClick={() => handleCreateAiMix(true)}
                  disabled={mixLoading}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-60 text-sm font-extrabold text-black flex items-center justify-center gap-2"
                >
                  {mixLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                  <span>{mixLoading ? mixStatusText || 'Armando tu mix...' : 'Generar y reproducir Mix IA'}</span>
                </button>
              </div>

              {mixError && (
                <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-4 text-sm text-rose-200 flex items-center gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>{mixError}</span>
                </div>
              )}

              {lastMixPreview && (
                <div className="rounded-2xl bg-[#161616] border border-[var(--sonora-accent)]/30 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[var(--sonora-accent)] flex items-center gap-1.5">
                        <ListMusic className="w-3.5 h-3.5" />
                        <span>Guardado en Tu Biblioteca</span>
                      </p>
                      <h3 className="text-lg font-extrabold text-white mt-0.5">{lastMixPreview.title}</h3>
                      <p className="text-xs text-zinc-400">{lastMixPreview.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCreateAiMixPlaylist(lastMixPreview.playlist, lastMixPreview.tracks, true)}
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--sonora-accent)] text-xs font-bold text-black shrink-0"
                    >
                      Reproducir
                    </button>
                  </div>
                  <div className="divide-y divide-white/5 rounded-xl bg-[#111111] overflow-hidden">
                    {lastMixPreview.tracks.map((tr) => (
                      <div key={tr.id} className="flex items-center gap-3 px-3 py-2.5">
                        <img
                          src={tr.coverUrl || COVER_SOLAR}
                          alt={tr.title}
                          className="w-10 h-10 rounded-lg object-cover bg-[#222222] shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white truncate">{tr.title}</p>
                          <p className="text-[11px] text-zinc-400 truncate">{tr.artist}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* --- MODE 4: DIRECT URL DOWNLOADER --- */}
          {panelMode === 'url' && (
            <section className="rounded-2xl bg-[#161616] border border-white/10 p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <Link2 className="w-5 h-5 text-[var(--sonora-accent)]" />
                <div>
                  <h2 className="text-lg font-extrabold text-white">Pegar enlace directo o de YouTube</h2>
                  <p className="text-xs text-zinc-400">
                    Analiza enlaces MP3, MP4, M4A, HLS (.m3u8) o YouTube para reproducir o descargar.
                  </p>
                </div>
              </div>

              <form onSubmit={handleProbeUrl} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 h-12 px-4 rounded-xl bg-[#222222] border border-white/10 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[var(--sonora-accent)]"
                />
                <button
                  type="submit"
                  disabled={probing || !urlInput.trim()}
                  className="min-h-[48px] px-5 rounded-xl bg-[var(--sonora-accent)] text-sm font-bold text-black flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {probing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                  <span>Analizar</span>
                </button>
              </form>

              {probeError && (
                <p className="text-xs text-rose-300 bg-rose-500/10 rounded-xl p-3">{probeError}</p>
              )}

              {probeResult && (
                <div className="rounded-xl bg-[#111111] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {probeResult.coverUrl ? (
                      <img
                        src={probeResult.coverUrl}
                        alt={probeResult.title || 'Media'}
                        className="w-14 h-14 rounded-lg object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-[#222222] flex items-center justify-center shrink-0">
                        <Disc3 className="w-6 h-6 text-[var(--sonora-accent)]" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {probeResult.title || probeResult.filename}
                      </p>
                      <p className="text-xs text-zinc-400 truncate">
                        {probeResult.artist || probeResult.contentType}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDownload({
                          mediaId: `url-${Date.now()}`,
                          url: probeResult.url,
                          youtubeId: probeResult.youtubeId,
                          title: probeResult.title || probeResult.filename,
                          artist: probeResult.artist || 'Enlace externo',
                          album: 'Descargas',
                          coverUrl: probeResult.coverUrl || COVER_SOLAR,
                          hasVideo: probeResult.isVideo,
                        });
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[var(--sonora-accent)] text-xs font-bold text-black flex items-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      <span>Descargar</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* --- MODE 5: ALBUMS BROWSE & SELECTIVE / FULL ALBUM DOWNLOAD --- */}
          {panelMode === 'albums' && (
            <section className="space-y-5">
              {selectedAlbum ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setSelectedAlbum(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-300 hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Volver a álbumes</span>
                  </button>

                  <div className="rounded-2xl bg-[#161616] border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
                    <div className="flex items-center gap-4 min-w-0">
                      <img
                        src={selectedAlbum.coverUrl || COVER_SOLAR}
                        alt={selectedAlbum.title}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover bg-[#242424] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[var(--sonora-accent)]">
                          {selectedAlbum.sourceLabel}
                        </p>
                        <h2 className="text-xl font-extrabold text-white truncate">
                          {selectedAlbum.title}
                        </h2>
                        <p className="text-xs text-zinc-300 truncate mt-0.5">
                          {selectedAlbum.artist}
                          {selectedAlbum.year ? ` · ${selectedAlbum.year}` : ''}
                          {albumTracks.length > 0 ? ` · ${albumTracks.length} canciones` : ''}
                        </p>
                      </div>
                    </div>

                    {albumTracks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDownloadAlbumSelection(true)}
                          className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-extrabold text-black flex items-center gap-1.5"
                        >
                          <Download className="w-4 h-4" />
                          <span>Descargar álbum completo</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedAlbumTrackIds.size === 0}
                          onClick={() => handleDownloadAlbumSelection(false)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#252525] hover:bg-[#323232] disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5"
                        >
                          <Check className="w-4 h-4 text-[var(--sonora-accent)]" />
                          <span>Descargar seleccionadas ({selectedAlbumTrackIds.size})</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {loadingAlbumTracks ? (
                    <div className="p-10 rounded-2xl bg-[#161616] flex flex-col items-center gap-2.5 text-zinc-300">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-xs">Cargando canciones del álbum...</p>
                    </div>
                  ) : albumTracks.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#161616] text-center text-sm text-zinc-300">
                      No se pudieron cargar las pistas de este álbum ahora. Prueba con otro álbum o busca la canción individualmente.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <p className="text-xs text-zinc-400">
                          Marca las canciones que quieras bajar (o usa "Descargar álbum completo").
                        </p>
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => setSelectedAlbumTrackIds(new Set(albumTracks.map((t) => t.id)))}
                            className="text-xs font-bold text-[var(--sonora-accent)]"
                          >
                            Todas
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedAlbumTrackIds(new Set())}
                            className="text-xs font-semibold text-zinc-400 hover:text-white"
                          >
                            Ninguna
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-white/5 rounded-2xl bg-[#161616] overflow-hidden">
                        {albumTracks.map((tr) => {
                          const checked = selectedAlbumTrackIds.has(tr.id);
                          const isCurrent = tr.id === currentTrackId;
                          return (
                            <div
                              key={tr.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-white/5 transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => toggleAlbumTrackSelection(tr.id)}
                                  aria-label={checked ? `Desmarcar ${tr.title}` : `Marcar ${tr.title}`}
                                  className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    checked
                                      ? 'bg-[var(--sonora-accent)] border-[var(--sonora-accent)] text-black'
                                      : 'border-white/25 bg-transparent text-transparent hover:border-white/50'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </button>
                                <span className="text-xs font-mono text-zinc-500 w-5 text-center shrink-0">
                                  {tr.trackNumber}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAddExternalTrack(convertAlbumTrackToMediaItem(tr), true, 'audio')
                                  }
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <p
                                    className={`text-sm font-bold truncate ${
                                      isCurrent ? 'text-[var(--sonora-accent)]' : 'text-white'
                                    }`}
                                  >
                                    {tr.title}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate tabular-nums">
                                    {tr.artist}
                                    {tr.duration > 0 ? ` · ${formatTime(tr.duration)}` : ''}
                                    {tr.isFullTrack ? ' · Completa' : ' · Descarga completa auto'}
                                  </p>
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAddExternalTrack(convertAlbumTrackToMediaItem(tr), true, 'audio')
                                  }
                                  aria-label={`Escuchar ${tr.title}`}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#323232] text-white"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenDownload({
                                      mediaId: tr.id,
                                      url: tr.audioUrl,
                                      sourceApp: tr.sourceApp,
                                      title: tr.title,
                                      artist: tr.artist,
                                      album: tr.album,
                                      coverUrl: tr.coverUrl || selectedAlbum.coverUrl || COVER_SOLAR,
                                      hasVideo: false,
                                      isFullTrack: tr.isFullTrack,
                                      expectedDuration: tr.duration,
                                    })
                                  }
                                  aria-label={`Descargar ${tr.title}`}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-extrabold text-white">
                      Álbumes {albumResults.length > 0 ? `(${albumResults.length})` : ''}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Toca un álbum para descargarlo completo o elegir canciones
                    </p>
                  </div>

                  {searchingOnline ? (
                    <div className="p-10 rounded-2xl bg-[#161616] flex flex-col items-center gap-3 text-zinc-300">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-xs">Buscando álbumes...</p>
                    </div>
                  ) : albumResults.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#161616] text-center space-y-2">
                      <Disc3 className="w-8 h-8 text-zinc-500 mx-auto" />
                      <p className="text-sm font-semibold text-zinc-200">
                        {hasSearchedOnline
                          ? 'No se encontraron álbumes para esta búsqueda.'
                          : 'Escribe un artista o nombre de álbum arriba para ver álbumes completos.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {albumResults.map((alb) => (
                        <button
                          key={alb.id}
                          type="button"
                          onClick={() => handleOpenAlbum(alb)}
                          className="p-3 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-left transition-colors space-y-2.5"
                        >
                          <img
                            src={alb.coverUrl || COVER_SOLAR}
                            alt={alb.title}
                            referrerPolicy="no-referrer"
                            className="w-full aspect-square rounded-xl object-cover bg-[#242424]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{alb.title}</p>
                            <p className="text-xs text-zinc-400 truncate mt-0.5">
                              {alb.artist}
                              {alb.year ? ` · ${alb.year}` : ''}
                            </p>
                            <p className="text-[11px] font-semibold text-[var(--sonora-accent)] truncate mt-1">
                              {alb.trackCount > 0 ? `${alb.trackCount} canciones` : alb.sourceLabel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* --- MODE 6: SPOTIFY-STYLE ARTISTS & FAMOUS SONGS --- */}
          {panelMode === 'artists' && (
            <section className="space-y-5">
              {selectedArtist ? (
                <div className="space-y-6">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedArtist(null);
                      setArtistProfile(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-300 hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Volver a artistas</span>
                  </button>

                  {/* Artist Hero Banner */}
                  <div className="rounded-3xl bg-gradient-to-br from-[#1DB954]/25 via-[#181818] to-[#121212] border border-white/10 p-5 sm:p-7 flex flex-col sm:flex-row gap-5 sm:items-center justify-between">
                    <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-[#242424] shadow-2xl border-2 border-white/15 shrink-0 flex items-center justify-center">
                        {selectedArtist.coverUrl ? (
                          <img
                            src={selectedArtist.coverUrl}
                            alt={selectedArtist.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-3xl font-extrabold text-[var(--sonora-accent)]">
                            {selectedArtist.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#38bdf8] flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Artista verificado · Canciones completas</span>
                        </p>
                        <h2 className="text-2xl sm:text-3xl font-extrabold text-white truncate mt-1">
                          {selectedArtist.name}
                        </h2>
                        <p className="text-xs text-zinc-300 mt-1">
                          {selectedArtist.genre}
                          {artistProfile && artistProfile.topSongs.length > 0
                            ? ` · ${artistProfile.topSongs.length} éxitos`
                            : ''}
                          {artistProfile && artistProfile.albums.length > 0
                            ? ` · ${artistProfile.albums.length} álbumes`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {artistProfile && artistProfile.topSongs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onPlayQueue(
                              artistProfile.topSongs.map(convertResultToMediaItem),
                              0,
                              `Top de ${selectedArtist.name}`
                            )
                          }
                          className="min-h-[44px] px-5 rounded-full bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-extrabold text-black flex items-center gap-2 shadow-lg"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Reproducir top</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadArtistTopSongs}
                          className="min-h-[44px] px-4 rounded-full bg-[#242424] hover:bg-[#323232] border border-white/10 text-xs font-bold text-white flex items-center gap-1.5"
                        >
                          <Download className="w-4 h-4 text-[var(--sonora-accent)]" />
                          <span>Descargar top</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {loadingArtistProfile ? (
                    <div className="p-12 rounded-2xl bg-[#161616] flex flex-col items-center gap-3 text-zinc-300">
                      <Loader2 className="w-7 h-7 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-xs text-center">
                        Cargando canciones más famosas, álbumes y listas de {selectedArtist.name}...
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Popular / Famous Songs (Numbered Spotify List) */}
                      <div className="space-y-3">
                        <h3 className="text-lg font-extrabold text-white">Canciones más famosas</h3>
                        {!artistProfile || artistProfile.topSongs.length === 0 ? (
                          <div className="p-6 rounded-2xl bg-[#161616] text-sm text-zinc-400">
                            No se encontraron canciones completas ahora. Intenta buscar el nombre de una canción junto al artista arriba.
                          </div>
                        ) : (
                          <div className="divide-y divide-white/5 rounded-2xl bg-[#161616] overflow-hidden">
                            {artistProfile.topSongs.map((song, idx) => {
                              const active = song.id === currentTrackId;
                              return (
                                <div
                                  key={song.id}
                                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPlayQueue(
                                        artistProfile.topSongs.map(convertResultToMediaItem),
                                        idx,
                                        `Top de ${selectedArtist.name}`
                                      )
                                    }
                                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                                  >
                                    <span className="w-6 text-center text-xs font-mono text-zinc-400 shrink-0 tabular-nums">
                                      {idx + 1}
                                    </span>
                                    <img
                                      src={song.coverUrl || selectedArtist.coverUrl || COVER_SOLAR}
                                      alt={song.title}
                                      referrerPolicy="no-referrer"
                                      className="w-12 h-12 rounded-lg object-cover bg-[#242424] shrink-0"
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
                                        {' · Original completa'}
                                      </p>
                                    </div>
                                  </button>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPlayQueue(
                                          artistProfile.topSongs.map(convertResultToMediaItem),
                                          idx,
                                          `Top de ${selectedArtist.name}`
                                        )
                                      }
                                      aria-label={`Escuchar ${song.title}`}
                                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#323232] text-white"
                                    >
                                      <Play className="w-3.5 h-3.5 fill-current" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadOnlineResult(song)}
                                      aria-label={`Descargar ${song.title}`}
                                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Artist Official Albums Grid */}
                      {artistProfile && artistProfile.albums.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-lg font-extrabold text-white">
                            Álbumes de {selectedArtist.name} ({artistProfile.albums.length})
                          </h3>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                            {artistProfile.albums.map((alb) => (
                              <button
                                key={alb.id}
                                type="button"
                                onClick={() => handleOpenAlbum(alb)}
                                className="p-3 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-left transition-colors space-y-2"
                              >
                                <img
                                  src={alb.coverUrl || selectedArtist.coverUrl || COVER_SOLAR}
                                  alt={alb.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full aspect-square rounded-xl object-cover bg-[#242424]"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-white truncate">{alb.title}</p>
                                  <p className="text-xs text-zinc-400 truncate">
                                    {alb.year || 'Álbum'}
                                    {alb.trackCount > 0 ? ` · ${alb.trackCount} canciones` : ''}
                                  </p>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Artist Curated Playlists Grid */}
                      {artistProfile && artistProfile.playlists.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-lg font-extrabold text-white">
                            Listas de {selectedArtist.name} ({artistProfile.playlists.length})
                          </h3>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                            {artistProfile.playlists.map((pl) => (
                              <button
                                key={pl.id}
                                type="button"
                                onClick={() => handleOpenPlaylist(pl)}
                                className="p-3 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-left transition-colors space-y-2"
                              >
                                <img
                                  src={pl.coverUrl || selectedArtist.coverUrl || COVER_SOLAR}
                                  alt={pl.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full aspect-square rounded-xl object-cover bg-[#242424]"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-bold text-white truncate">{pl.name}</p>
                                  <p className="text-xs text-zinc-400 truncate">
                                    {pl.songCount > 0 ? `${pl.songCount} canciones` : pl.subtitle}
                                  </p>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-white">
                      {artistResults.length > 0 ? `Artistas encontrados (${artistResults.length})` : 'Artistas populares'}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Toca un artista para ver sus canciones más famosas, álbumes y listas
                    </p>
                  </div>

                  {searchingOnline ? (
                    <div className="p-10 rounded-2xl bg-[#161616] flex flex-col items-center gap-3 text-zinc-300">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-xs">Buscando artistas...</p>
                    </div>
                  ) : artistResults.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {artistResults.map((art) => (
                        <button
                          key={art.id}
                          type="button"
                          onClick={() => handleOpenArtist(art)}
                          className="p-4 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-center transition-colors space-y-3"
                        >
                          <div className="w-24 h-24 mx-auto rounded-full overflow-hidden bg-[#242424] flex items-center justify-center shadow-lg">
                            {art.coverUrl ? (
                              <img
                                src={art.coverUrl}
                                alt={art.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-2xl font-extrabold text-[var(--sonora-accent)]">
                                {art.name.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate flex items-center justify-center gap-1">
                              <span className="truncate">{art.name}</span>
                              {art.isVerified && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                              )}
                            </p>
                            <p className="text-xs text-zinc-400 truncate mt-0.5">{art.genre}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                      {FEATURED_ARTISTS.map((fa) => (
                        <button
                          key={fa.name}
                          type="button"
                          onClick={() => handleOpenFeaturedArtist(fa.name, fa.genre)}
                          className="p-4 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-center transition-colors space-y-2.5"
                        >
                          <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-[#1DB954]/30 to-[#27272a] border border-white/10 flex items-center justify-center">
                            <span className="text-lg font-extrabold text-white">
                              {fa.name
                                .split(' ')
                                .map((w) => w[0])
                                .slice(0, 2)
                                .join('')}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{fa.name}</p>
                            <p className="text-[11px] text-zinc-400 truncate">{fa.genre}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* --- MODE 7: CURATED PLAYLISTS (FULL-LENGTH 320 KBPS, SELECTIVE / FULL DOWNLOAD) --- */}
          {panelMode === 'playlists' && (
            <section className="space-y-5">
              {selectedPlaylist ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylist(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-300 hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Volver a listas</span>
                  </button>

                  <div className="rounded-2xl bg-gradient-to-br from-[#1DB954]/20 via-[#161616] to-[#121212] border border-white/10 p-4 sm:p-6 flex flex-col sm:flex-row gap-4 sm:items-center justify-between">
                    <div className="flex items-center gap-4 min-w-0">
                      <img
                        src={selectedPlaylist.coverUrl || COVER_SOLAR}
                        alt={selectedPlaylist.name}
                        referrerPolicy="no-referrer"
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover bg-[#242424] shrink-0 shadow-xl"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[var(--sonora-accent)]">
                          Lista oficial · Canciones completas
                        </p>
                        <h2 className="text-xl sm:text-2xl font-extrabold text-white truncate">
                          {selectedPlaylist.name}
                        </h2>
                        <p className="text-xs text-zinc-300 truncate mt-0.5">
                          {playlistTracks.length > 0
                            ? `${playlistTracks.length} canciones originales completas`
                            : selectedPlaylist.subtitle}
                        </p>
                      </div>
                    </div>

                    {playlistTracks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onPlayQueue(
                              playlistTracks.map(convertResultToMediaItem),
                              0,
                              selectedPlaylist.name
                            )
                          }
                          className="min-h-[42px] px-4 rounded-xl bg-white text-black hover:brightness-95 text-xs font-extrabold flex items-center gap-1.5"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Reproducir lista</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadPlaylistSelection(true)}
                          className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-extrabold text-black flex items-center gap-1.5"
                        >
                          <Download className="w-4 h-4" />
                          <span>Descargar lista completa</span>
                        </button>
                        <button
                          type="button"
                          disabled={selectedPlaylistTrackIds.size === 0}
                          onClick={() => handleDownloadPlaylistSelection(false)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#252525] hover:bg-[#323232] disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5"
                        >
                          <Check className="w-4 h-4 text-[var(--sonora-accent)]" />
                          <span>Descargar seleccionadas ({selectedPlaylistTrackIds.size})</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {loadingPlaylistTracks ? (
                    <div className="p-10 rounded-2xl bg-[#161616] flex flex-col items-center gap-2.5 text-zinc-300">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-xs">Cargando todas las canciones de la lista...</p>
                    </div>
                  ) : playlistTracks.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#161616] text-center text-sm text-zinc-300">
                      No se pudieron cargar las canciones de esta lista ahora. Prueba con otra lista.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <p className="text-xs text-zinc-400">
                          Selecciona canciones específicas o baja la lista entera en alta calidad.
                        </p>
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPlaylistTrackIds(new Set(playlistTracks.map((t) => t.id)))
                            }
                            className="text-xs font-bold text-[var(--sonora-accent)]"
                          >
                            Todas
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPlaylistTrackIds(new Set())}
                            className="text-xs font-semibold text-zinc-400 hover:text-white"
                          >
                            Ninguna
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-white/5 rounded-2xl bg-[#161616] overflow-hidden">
                        {playlistTracks.map((song, idx) => {
                          const checked = selectedPlaylistTrackIds.has(song.id);
                          const isCurrent = song.id === currentTrackId;
                          return (
                            <div
                              key={song.id}
                              className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-white/5 transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => togglePlaylistTrackSelection(song.id)}
                                  aria-label={checked ? `Desmarcar ${song.title}` : `Marcar ${song.title}`}
                                  className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                    checked
                                      ? 'bg-[var(--sonora-accent)] border-[var(--sonora-accent)] text-black'
                                      : 'border-white/25 bg-transparent text-transparent hover:border-white/50'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                                </button>
                                <span className="text-xs font-mono text-zinc-500 w-5 text-center shrink-0 tabular-nums">
                                  {idx + 1}
                                </span>
                                <img
                                  src={song.coverUrl || selectedPlaylist.coverUrl || COVER_SOLAR}
                                  alt={song.title}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-lg object-cover bg-[#242424] shrink-0"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPlayQueue(
                                      playlistTracks.map(convertResultToMediaItem),
                                      idx,
                                      selectedPlaylist.name
                                    )
                                  }
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <p
                                    className={`text-sm font-bold truncate ${
                                      isCurrent ? 'text-[var(--sonora-accent)]' : 'text-white'
                                    }`}
                                  >
                                    {song.title}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 truncate tabular-nums">
                                    {song.artist}
                                    {song.duration > 0 ? ` · ${formatTime(song.duration)}` : ''}
                                    {' · Original completa'}
                                  </p>
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onPlayQueue(
                                      playlistTracks.map(convertResultToMediaItem),
                                      idx,
                                      selectedPlaylist.name
                                    )
                                  }
                                  aria-label={`Escuchar ${song.title}`}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#323232] text-white"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadOnlineResult(song)}
                                  aria-label={`Descargar ${song.title}`}
                                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-white">
                      {playlistResults.length > 0
                        ? `Listas encontradas (${playlistResults.length})`
                        : 'Explorar listas como en Spotify'}
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Todas las listas traen canciones originales completas
                    </p>
                  </div>

                  {searchingOnline ? (
                    <div className="p-10 rounded-2xl bg-[#161616] flex flex-col items-center gap-3 text-zinc-300">
                      <Loader2 className="w-6 h-6 animate-spin text-[var(--sonora-accent)]" />
                      <p className="text-xs">Buscando listas y playlists...</p>
                    </div>
                  ) : playlistResults.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {playlistResults.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => handleOpenPlaylist(pl)}
                          className="p-3 rounded-2xl bg-[#161616] hover:bg-[#222222] border border-white/5 hover:border-[var(--sonora-accent)]/40 text-left transition-colors space-y-2.5"
                        >
                          <img
                            src={pl.coverUrl || COVER_SOLAR}
                            alt={pl.name}
                            referrerPolicy="no-referrer"
                            className="w-full aspect-square rounded-xl object-cover bg-[#242424]"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{pl.name}</p>
                            <p className="text-xs text-zinc-400 truncate mt-0.5">{pl.subtitle}</p>
                            <p className="text-[11px] font-semibold text-[var(--sonora-accent)] truncate mt-1">
                              {pl.songCount > 0 ? `${pl.songCount} canciones` : 'Abrir lista'}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {FEATURED_PLAYLIST_QUERIES.map((fp) => (
                        <button
                          key={fp.label}
                          type="button"
                          onClick={() =>
                            executeMultiAppSearch(fp.query, 'all', { targetMode: 'playlists' })
                          }
                          className="p-4 rounded-2xl bg-gradient-to-br from-[#1DB954]/15 to-[#161616] hover:from-[#1DB954]/25 border border-white/10 hover:border-[var(--sonora-accent)]/40 text-left transition-colors flex items-center gap-3.5"
                        >
                          <div className="w-12 h-12 rounded-xl bg-[var(--sonora-accent)]/20 text-[var(--sonora-accent)] flex items-center justify-center shrink-0">
                            <ListMusic className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{fp.label}</p>
                            <p className="text-xs text-zinc-400 truncate mt-0.5">{fp.subtitle}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
