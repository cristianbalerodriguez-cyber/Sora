import { fetchWithTimeout } from './nativeAndroid';

export interface AlbumSummary {
  id: string;
  source: 'studio' | 'itunes';
  sourceLabel: string;
  title: string;
  artist: string;
  year: string;
  coverUrl: string;
  trackCount: number;
}

export interface AlbumTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  audioUrl: string;
  isFullTrack: boolean;
  maxQualityLabel: string;
  sourceApp: 'Estudio 320k' | 'Apple Music';
  trackNumber: number;
}

function decodeHtml(str: string): string {
  return (str || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function upgradeItunesArt(url?: string): string {
  if (!url) return '';
  return url.replace('100x100bb', '600x600bb');
}

const NOISE_ALBUM_RE =
  /\b(karaoke|instrumental|tribute|ringtone|lullaby|ultra\s*gaming|zzang|in\s*the\s*style\s*of|8d|sped\s*up|slowed)\b/i;

function isCleanOriginalAlbum(title: string, query?: string): boolean {
  const m = NOISE_ALBUM_RE.exec(title || '');
  if (!m) return true;
  return Boolean(query && query.toLowerCase().includes(m[0].toLowerCase().trim()));
}

/**
 * Searches real CORS-open music albums across JioSaavn mirrors + Apple Music / iTunes.
 * Excludes karaoke, gaming compilations, tributes, and short non-original releases.
 */
export async function searchAlbumsMultiSource(query: string): Promise<AlbumSummary[]> {
  const q = query.trim();
  if (!q) return [];

  const results: AlbumSummary[] = [];
  const seen = new Set<string>();

  const pushAlbum = (a: AlbumSummary) => {
    if (!a.title || !isCleanOriginalAlbum(a.title, q)) return;
    const key = `${a.title.toLowerCase()}:${a.artist.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(a);
  };

  await Promise.all([
    // Mirror 1: saavn.sumit.co (full 320kbps albums)
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://saavn.sumit.co/api/search/albums?query=${encodeURIComponent(q)}&limit=12`,
          { credentials: 'omit' },
          7500
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id?: string;
              name?: string;
              year?: string | number;
              songCount?: number | string;
              artists?: { primary?: Array<{ name?: string }> };
              image?: Array<{ url?: string; link?: string }>;
            }>;
          };
        };
        for (const a of data.data?.results || []) {
          if (!a.id || !a.name) continue;
          const imgs = a.image || [];
          const bestImg = imgs[imgs.length - 1];
          const artistName =
            a.artists?.primary?.map((p) => p.name).filter(Boolean).join(', ') || 'Varios artistas';
          pushAlbum({
            id: `studio-alb:${a.id}`,
            source: 'studio',
            sourceLabel: 'Estudio 320k · Completo',
            title: decodeHtml(a.name),
            artist: decodeHtml(artistName),
            year: a.year ? String(a.year) : '',
            coverUrl: bestImg?.url || bestImg?.link || '',
            trackCount: Number(a.songCount) || 0,
          });
        }
      } catch {
        // ignore mirror failure
      }
    })(),

    // Mirror 2: jiosaavn-api-privatecvc2.vercel.app
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://jiosaavn-api-privatecvc2.vercel.app/search/albums?query=${encodeURIComponent(q)}&limit=8`,
          {},
          7500
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id?: string;
              name?: string;
              year?: string | number;
              primaryArtists?: string | Array<{ name?: string }>;
              image?: Array<{ link?: string; url?: string }>;
            }>;
          };
        };
        for (const a of data.data?.results || []) {
          if (!a.id || !a.name) continue;
          const imgs = a.image || [];
          const bestImg = imgs[imgs.length - 1];
          const artistName =
            typeof a.primaryArtists === 'string'
              ? a.primaryArtists
              : Array.isArray(a.primaryArtists)
                ? a.primaryArtists.map((p) => p.name).filter(Boolean).join(', ')
                : 'Varios artistas';
          pushAlbum({
            id: `studio-alb:${a.id}`,
            source: 'studio',
            sourceLabel: 'Estudio 320k · Completo',
            title: decodeHtml(a.name),
            artist: decodeHtml(artistName),
            year: a.year ? String(a.year) : '',
            coverUrl: bestImg?.link || bestImg?.url || '',
            trackCount: 0,
          });
        }
      } catch {
        // ignore mirror failure
      }
    })(),

    // Apple Music / iTunes Albums
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=album&limit=10`,
          {},
          7500
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          results?: Array<{
            collectionId?: number;
            collectionName?: string;
            artistName?: string;
            releaseDate?: string;
            artworkUrl100?: string;
            trackCount?: number;
          }>;
        };
        for (const a of data.results || []) {
          if (!a.collectionId || !a.collectionName) continue;
          pushAlbum({
            id: `itunes-alb:${a.collectionId}`,
            source: 'itunes',
            sourceLabel: 'Apple Music · Álbum',
            title: a.collectionName,
            artist: a.artistName || 'Artista',
            year: a.releaseDate ? a.releaseDate.slice(0, 4) : '',
            coverUrl: upgradeItunesArt(a.artworkUrl100),
            trackCount: Number(a.trackCount) || 0,
          });
        }
      } catch {
        // ignore failure
      }
    })(),
  ]);

  return results;
}

/**
 * Fetches all songs inside an album so the user can play or download the entire album OR selected tracks.
 */
export async function fetchAlbumTracks(album: AlbumSummary): Promise<AlbumTrack[]> {
  if (album.source === 'studio') {
    const rawId = album.id.replace('studio-alb:', '');
    // Try mirror 1
    try {
      const resp = await fetchWithTimeout(
        `https://saavn.sumit.co/api/albums?id=${encodeURIComponent(rawId)}`,
        {},
        8500
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          data?: {
            name?: string;
            songs?: Array<{
              id?: string;
              name?: string;
              duration?: number | string;
              artists?: { primary?: Array<{ name?: string }> };
              image?: Array<{ url?: string; link?: string }>;
              downloadUrl?: Array<{ url?: string; link?: string }>;
            }>;
          };
        };
        const songs = data.data?.songs || [];
        if (songs.length > 0) {
          return songs
            .map((s, idx) => {
              const dls = (s.downloadUrl || []) as Array<{ url?: string; link?: string; quality?: string }>;
              const audioUrl = dls
                .map((d) => ({
                  url: (d?.url || d?.link || '').trim().replace(/^http:\/\/([^\s/]*saavncdn\.com)/i, 'https://$1'),
                  kbps: parseInt(String(d?.quality || '').replace(/\D+/g, ''), 10) || 0,
                }))
                .filter((c) => /^https?:\/\//i.test(c.url))
                .sort((a, b) => b.kbps - a.kbps)[0]?.url || '';
              const imgs = s.image || [];
              const bestImg = imgs[imgs.length - 1];
              const artistName =
                s.artists?.primary?.map((p) => p.name).filter(Boolean).join(', ') || album.artist;
              return {
                id: `studio-${s.id || `${rawId}-${idx}`}`,
                title: decodeHtml(s.name || `Pista ${idx + 1}`),
                artist: decodeHtml(artistName),
                album: decodeHtml(data.data?.name || album.title),
                duration: Number(s.duration) || 0,
                coverUrl: bestImg?.url || bestImg?.link || album.coverUrl,
                audioUrl,
                isFullTrack: true,
                maxQualityLabel: 'MP3 / M4A 320 kbps',
                sourceApp: 'Estudio 320k' as const,
                trackNumber: idx + 1,
              };
            })
            .filter((t) => Boolean(t.audioUrl) && (t.duration === 0 || t.duration > 35));
        }
      }
    } catch {
      // fall through to mirror 2
    }

    // Try mirror 2
    try {
      const resp = await fetchWithTimeout(
        `https://jiosaavn-api-privatecvc2.vercel.app/albums?id=${encodeURIComponent(rawId)}`,
        {},
        8500
      );
      if (resp.ok) {
        const data = (await resp.json()) as {
          data?: {
            name?: string;
            songs?: Array<{
              id?: string;
              name?: string;
              duration?: number | string;
              primaryArtists?: string;
              image?: Array<{ link?: string; url?: string }>;
              downloadUrl?: Array<{ link?: string; url?: string }>;
            }>;
          };
        };
        const songs = data.data?.songs || [];
        if (songs.length > 0) {
          return songs
            .map((s, idx) => {
              const dls = (s.downloadUrl || []) as Array<{ url?: string; link?: string; quality?: string }>;
              const audioUrl = dls
                .map((d) => ({
                  url: (d?.link || d?.url || '').trim().replace(/^http:\/\/([^\s/]*saavncdn\.com)/i, 'https://$1'),
                  kbps: parseInt(String(d?.quality || '').replace(/\D+/g, ''), 10) || 0,
                }))
                .filter((c) => /^https?:\/\//i.test(c.url))
                .sort((a, b) => b.kbps - a.kbps)[0]?.url || '';
              const imgs = s.image || [];
              const bestImg = imgs[imgs.length - 1];
              return {
                id: `studio-${s.id || `${rawId}-${idx}`}`,
                title: decodeHtml(s.name || `Pista ${idx + 1}`),
                artist: decodeHtml(s.primaryArtists || album.artist),
                album: decodeHtml(data.data?.name || album.title),
                duration: Number(s.duration) || 0,
                coverUrl: bestImg?.link || bestImg?.url || album.coverUrl,
                audioUrl,
                isFullTrack: true,
                maxQualityLabel: 'MP3 / M4A 320 kbps',
                sourceApp: 'Estudio 320k' as const,
                trackNumber: idx + 1,
              };
            })
            .filter((t) => Boolean(t.audioUrl) && (t.duration === 0 || t.duration > 35));
        }
      }
    } catch {
      // return empty
    }
    return [];
  }

  // iTunes / Apple Music Album lookup
  const rawId = album.id.replace('itunes-alb:', '');
  try {
    const resp = await fetchWithTimeout(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(rawId)}&entity=song`,
      {},
      8500
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{
        wrapperType?: string;
        trackId?: number;
        trackName?: string;
        artistName?: string;
        collectionName?: string;
        trackTimeMillis?: number;
        previewUrl?: string;
        artworkUrl100?: string;
        trackNumber?: number;
      }>;
    };
    return (data.results || [])
      .filter((r) => r.wrapperType === 'track' && (!r.trackTimeMillis || r.trackTimeMillis > 35000))
      .map((r, idx) => ({
        id: `itunes-${r.trackId || `${rawId}-${idx}`}`,
        title: r.trackName || `Pista ${idx + 1}`,
        artist: r.artistName || album.artist,
        album: r.collectionName || album.title,
        duration: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : 0,
        coverUrl: upgradeItunesArt(r.artworkUrl100) || album.coverUrl,
        // Never expose Apple's 30-second previewUrl — Sonora resolves the FULL original song automatically!
        audioUrl: '',
        isFullTrack: false,
        maxQualityLabel: 'Canción completa (auto)',
        sourceApp: 'Apple Music' as const,
        trackNumber: Number(r.trackNumber) || idx + 1,
      }));
  } catch {
    return [];
  }
}
