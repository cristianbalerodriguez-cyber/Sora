import { MediaItem, MultiSourceResult } from '../types/media';
import { fetchPlaylistTracks } from './artistPlaylistApi';
import { isStrictFullOriginal } from './clientMediaApi';
import { isLocalWebviewWithoutBackend } from './nativeAndroid';

export type DayPeriodKey = 'madrugada' | 'manana' | 'tarde' | 'atardecer' | 'noche';

export interface TimeContextInfo {
  period: DayPeriodKey;
  title: string;
  subtitle: string;
  timeLabel: string;
  playlistIds: string[];
}

/**
 * Returns real-time context metadata and curated editorial chart IDs
 * corresponding to the exact current local hour and minute.
 */
export function getRealtimeContext(now: Date = new Date()): TimeContextInfo {
  const hour = now.getHours();
  const timeLabel = now.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  if (hour >= 5 && hour < 12) {
    return {
      period: 'manana',
      title: 'Más escuchadas esta mañana',
      subtitle: `Top real actualizado para empezar el día · ${timeLabel}`,
      timeLabel,
      playlistIds: ['303128179', '156187171', '947987697'],
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      period: 'tarde',
      title: 'Más escuchadas esta tarde',
      subtitle: `Los éxitos completos más sonados ahora mismo · ${timeLabel}`,
      timeLabel,
      playlistIds: ['156187171', '1298708043', '303128179'],
    };
  }
  if (hour >= 18 && hour < 22) {
    return {
      period: 'atardecer',
      title: 'Más escuchadas ahora mismo',
      subtitle: `Lo más viral en tiempo real esta tarde-noche · ${timeLabel}`,
      timeLabel,
      playlistIds: ['1298708043', '156187171', '947987697'],
    };
  }
  if (hour >= 22 || hour < 2) {
    return {
      period: 'noche',
      title: 'Más escuchadas esta noche',
      subtitle: `Hits completos en tendencia para la noche · ${timeLabel}`,
      timeLabel,
      playlistIds: ['1298708043', '947987697', '156187171'],
    };
  }
  return {
    period: 'madrugada',
    title: 'Más escuchadas de madrugada',
    subtitle: `Éxitos globales y urbanos completos en vivo · ${timeLabel}`,
    timeLabel,
    playlistIds: ['947987697', '303128179', '1298708043'],
  };
}

function toMediaItem(item: MultiSourceResult): MediaItem {
  const directMode = isLocalWebviewWithoutBackend();
  const isCorsOpenStream = Boolean(item.audioStreamUrl && /saavncdn\.com/i.test(item.audioStreamUrl));
  const playableAudio = item.audioStreamUrl
    ? directMode || isCorsOpenStream
      ? item.audioStreamUrl
      : `/api/proxy?url=${encodeURIComponent(item.audioStreamUrl)}`
    : '';
  return {
    id: item.id,
    title: item.title,
    artist: item.artist,
    album: item.album || 'Top en Tiempo Real',
    year: new Date().getFullYear(),
    duration: item.duration || 0,
    genre: `${item.sourceApp} · Original completa`,
    coverUrl: item.coverUrl || '',
    accentColor: '#1DB954',
    audioUrl: playableAudio,
    sourceApp: item.sourceApp,
    versionLabel: item.versionLabel,
    hasVideo: false,
    format: item.maxQualityLabel || 'M4A / MP3 320 kbps',
    isFullTrack: true,
    isDownloaded: false,
    sourceUrl: item.audioStreamUrl || item.externalPageUrl,
    addedAt: Date.now(),
  };
}

function normKey(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const cacheByPeriod = new Map<DayPeriodKey, { fetchedAt: number; items: MediaItem[] }>();
const CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes

/**
 * Deterministic shuffle per hour block so rankings visibly update across real-time windows
 * without jittering wildly during the same session.
 */
function rotateByTimeBucket<T>(list: T[], now: Date, forceFreshSeed = 0): T[] {
  if (list.length <= 1) return list;
  const seed = now.getHours() * 31 + Math.floor(now.getMinutes() / 15) + forceFreshSeed * 17;
  const offset = seed % list.length;
  return [...list.slice(offset), ...list.slice(0, offset)];
}

/**
 * Fetches REAL full-length original trending songs matching the current time of day.
 * Strictly zero 30-second previews, zero AI demo songs, zero karaoke/sped-up junk.
 */
export async function fetchRealtimeTrendingSongs(
  options?: { forceRefresh?: boolean; dismissedIds?: Set<string> }
): Promise<{ context: TimeContextInfo; tracks: MediaItem[] }> {
  const now = new Date();
  const context = getRealtimeContext(now);
  const dismissed = options?.dismissedIds || new Set<string>();

  const cached = cacheByPeriod.get(context.period);
  if (
    !options?.forceRefresh &&
    cached &&
    cached.items.length > 0 &&
    Date.now() - cached.fetchedAt < CACHE_TTL_MS
  ) {
    return {
      context,
      tracks: cached.items.filter((t) => !dismissed.has(t.id)),
    };
  }

  // Fetch the 2 primary real-time editorial playlists for this exact hour period in parallel
  const lists = await Promise.all(
    context.playlistIds.slice(0, 2).map((plId) =>
      fetchPlaylistTracks(plId).catch(() => [] as MultiSourceResult[])
    )
  );

  // Interleave tracks from each list so Home always mixes top global + Latin hits
  const mergedRaw: MultiSourceResult[] = [];
  const maxLen = Math.max(...lists.map((l) => l.length), 0);
  for (let i = 0; i < maxLen; i++) {
    for (const l of lists) {
      if (l[i]) mergedRaw.push(l[i]);
    }
  }

  // Strictly enforce full-length original filter (> 35s, zero previews, zero noise) & dedupe
  const seen = new Set<string>();
  const unique: MediaItem[] = [];
  for (const raw of mergedRaw) {
    if (!isStrictFullOriginal(raw)) continue;
    if (!raw.audioStreamUrl) continue;
    if (raw.duration > 0 && raw.duration <= 35) continue;
    const key = `${normKey(raw.title)}|${normKey(raw.artist.split(',')[0])}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(toMediaItem(raw));
  }

  // Keep recognizable hits near the top while adapting order to current real-time bucket
  const freshSeed = options?.forceRefresh ? Math.floor(Date.now() / 1000) % 23 : 0;
  const topSlice = unique.slice(0, 32);
  const rotated = rotateByTimeBucket(topSlice, now, freshSeed).slice(0, 20);

  if (rotated.length > 0) {
    cacheByPeriod.set(context.period, { fetchedAt: Date.now(), items: rotated });
  }

  return {
    context,
    tracks: rotated.filter((t) => !dismissed.has(t.id)),
  };
}
