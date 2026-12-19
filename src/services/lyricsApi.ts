import { fetchWithTimeout } from './nativeAndroid';

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface TrackLyrics {
  source: 'lrclib' | 'lyrics.ovh';
  trackName: string;
  artistName: string;
  syncedLines: SyncedLyricLine[];
  plainLyrics: string;
  instrumental?: boolean;
}

const LS_LYRICS_CACHE_KEY = 'sonora_lyrics_cache_v1';
const memoryCache = new Map<string, TrackLyrics | null>();

function cacheKey(title: string, artist: string): string {
  return `${cleanQueryPart(title).toLowerCase()}__${cleanQueryPart(artist).toLowerCase()}`;
}

export function cleanQueryPart(raw: string): string {
  return (raw || '')
    .replace(/\([^)]*(official|video|audio|lyric|letra|visualizer|remaster|hd|4k|live|vivo|feat\.?|ft\.?)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(official|video|audio|lyric|letra|visualizer|remaster|hd|4k|live|vivo|feat\.?|ft\.?)[^\]]*\]/gi, '')
    .replace(/\b(feat\.?|ft\.?)\s+[^,-]+/gi, '')
    .replace(/\s*[-–|]\s*(official|video|audio|lyric|letra|remastered).*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getPrimaryArtist(rawArtist: string): string {
  return cleanQueryPart((rawArtist || '').split(/,|&|\bx\b/i)[0] || rawArtist);
}

function loadPersistentCache(): Record<string, TrackLyrics> {
  try {
    const raw = localStorage.getItem(LS_LYRICS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TrackLyrics>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePersistentCache(key: string, value: TrackLyrics): void {
  try {
    const all = loadPersistentCache();
    all[key] = value;
    // Cap cache size to ~45 songs to stay light in localStorage
    const keys = Object.keys(all);
    if (keys.length > 45) {
      for (const old of keys.slice(0, keys.length - 45)) {
        delete all[old];
      }
    }
    localStorage.setItem(LS_LYRICS_CACHE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Parses standard LRC format ("[01:23.45] lyric line") into sorted timestamped lines.
 */
export function parseLrcLyrics(lrc: string): SyncedLyricLine[] {
  if (!lrc) return [];
  const lines: SyncedLyricLine[] = [];
  const timeTagRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lrc.split(/\r?\n/)) {
    const tags: number[] = [];
    let match: RegExpExecArray | null;
    timeTagRe.lastIndex = 0;
    while ((match = timeTagRe.exec(rawLine)) !== null) {
      const mins = Number(match[1]) || 0;
      const secs = Number(match[2]) || 0;
      const msRaw = match[3] || '0';
      const ms = Number(msRaw.padEnd(3, '0').slice(0, 3)) || 0;
      tags.push(mins * 60 + secs + ms / 1000);
    }
    const text = rawLine.replace(timeTagRe, '').trim();
    if (!text) continue;
    for (const timeSec of tags) {
      lines.push({ timeSec, text });
    }
  }

  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

interface LrcLibRecord {
  trackName?: string;
  artistName?: string;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
  duration?: number;
}

function toTrackLyrics(rec: LrcLibRecord): TrackLyrics | null {
  if (rec.instrumental) {
    return {
      source: 'lrclib',
      trackName: rec.trackName || '',
      artistName: rec.artistName || '',
      syncedLines: [],
      plainLyrics: 'Esta canción es instrumental.',
      instrumental: true,
    };
  }
  const syncedLines = rec.syncedLyrics ? parseLrcLyrics(rec.syncedLyrics) : [];
  const plainLyrics = (rec.plainLyrics || '').trim();
  if (syncedLines.length === 0 && !plainLyrics) return null;
  return {
    source: 'lrclib',
    trackName: rec.trackName || '',
    artistName: rec.artistName || '',
    syncedLines,
    plainLyrics,
  };
}

/**
 * Fetches synchronized LRC (or plain) lyrics for a song using LRCLIB,
 * with automatic fallback to lyrics.ovh and offline caching.
 */
export async function fetchTrackLyrics(
  title: string,
  artist: string,
  durationSec?: number
): Promise<TrackLyrics | null> {
  const cleanTitle = cleanQueryPart(title);
  const cleanArtist = getPrimaryArtist(artist);
  if (!cleanTitle) return null;

  const key = cacheKey(cleanTitle, cleanArtist);
  if (memoryCache.has(key)) {
    return memoryCache.get(key) || null;
  }

  const persistent = loadPersistentCache();
  if (persistent[key]) {
    memoryCache.set(key, persistent[key]);
    return persistent[key];
  }

  // 1. Exact lookup on LRCLIB (best quality + synced timestamps!)
  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist || artist,
    });
    if (durationSec && durationSec > 35) {
      params.set('duration', String(Math.round(durationSec)));
    }
    const resp = await fetchWithTimeout(
      `https://lrclib.net/api/get?${params.toString()}`,
      { credentials: 'omit' },
      7000
    );
    if (resp.ok) {
      const rec = (await resp.json()) as LrcLibRecord;
      const parsed = toTrackLyrics(rec);
      if (parsed) {
        memoryCache.set(key, parsed);
        savePersistentCache(key, parsed);
        return parsed;
      }
    }
  } catch {
    // fallback to search
  }

  // 2. Fuzzy search on LRCLIB (handles collaborations, accents, slight title variations)
  try {
    const q = `${cleanTitle} ${cleanArtist}`.trim();
    const resp = await fetchWithTimeout(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
      { credentials: 'omit' },
      7500
    );
    if (resp.ok) {
      const list = (await resp.json()) as LrcLibRecord[];
      if (Array.isArray(list) && list.length > 0) {
        // Prefer entries WITH syncedLyrics and matching duration closest
        const sorted = [...list].sort((a, b) => {
          const aSync = a.syncedLyrics ? 1 : 0;
          const bSync = b.syncedLyrics ? 1 : 0;
          if (aSync !== bSync) return bSync - aSync;
          if (durationSec && a.duration && b.duration) {
            return Math.abs(a.duration - durationSec) - Math.abs(b.duration - durationSec);
          }
          return 0;
        });
        for (const rec of sorted.slice(0, 5)) {
          const parsed = toTrackLyrics(rec);
          if (parsed) {
            memoryCache.set(key, parsed);
            savePersistentCache(key, parsed);
            return parsed;
          }
        }
      }
    }
  } catch {
    // fallback to lyrics.ovh
  }

  // 3. Fallback: lyrics.ovh (plain text lyrics)
  if (cleanArtist) {
    try {
      const resp = await fetchWithTimeout(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`,
        { credentials: 'omit' },
        6500
      );
      if (resp.ok) {
        const data = (await resp.json()) as { lyrics?: string };
        const plain = (data.lyrics || '').trim();
        if (plain) {
          const parsed: TrackLyrics = {
            source: 'lyrics.ovh',
            trackName: cleanTitle,
            artistName: cleanArtist,
            syncedLines: [],
            plainLyrics: plain,
          };
          memoryCache.set(key, parsed);
          savePersistentCache(key, parsed);
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }

  memoryCache.set(key, null);
  return null;
}
