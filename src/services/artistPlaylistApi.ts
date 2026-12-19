import { fetchWithTimeout } from './nativeAndroid';
import { MultiSourceResult } from '../types/media';
import { AlbumSummary, searchAlbumsMultiSource } from './albumApi';
import { isStrictFullOriginal } from './clientMediaApi';

export interface ArtistSummary {
  id: string;
  name: string;
  coverUrl: string;
  genre: string;
  saavnId?: string;
  itunesId?: number;
  followers?: number;
  isVerified?: boolean;
}

export interface PlaylistSummary {
  id: string;
  name: string;
  coverUrl: string;
  songCount: number;
  subtitle: string;
  source: 'saavn';
}

export interface ArtistProfileData {
  artist: ArtistSummary;
  topSongs: MultiSourceResult[];
  albums: AlbumSummary[];
  playlists: PlaylistSummary[];
}

export interface FeaturedArtistSeed {
  name: string;
  genre: string;
}

export const FEATURED_ARTISTS: FeaturedArtistSeed[] = [
  { name: 'Bad Bunny', genre: 'Urbano Latino' },
  { name: 'Karol G', genre: 'Reggaetón / Pop' },
  { name: 'Peso Pluma', genre: 'Corridos Tumbados' },
  { name: 'Feid', genre: 'Urbano Latino' },
  { name: 'Shakira', genre: 'Pop Latino' },
  { name: 'Bizarrap', genre: 'Electrónica / Urbano' },
  { name: 'The Weeknd', genre: 'Pop / R&B' },
  { name: 'Dua Lipa', genre: 'Pop' },
  { name: 'Taylor Swift', genre: 'Pop' },
  { name: 'Rauw Alejandro', genre: 'Urbano Latino' },
];

export const FEATURED_PLAYLIST_QUERIES: Array<{ label: string; query: string; subtitle: string }> = [
  { label: 'Éxitos Latinos', query: 'Bad Bunny', subtitle: 'Lo más sonado en español' },
  { label: 'Reggaetón Flow', query: 'Reggaeton', subtitle: 'Hits originales completos' },
  { label: 'Pop Global', query: 'Dua Lipa', subtitle: 'Éxitos internacionales' },
  { label: 'Rock Clásico', query: 'Queen', subtitle: 'Himnos completos 320k' },
  { label: 'Salsa & Bachata', query: 'Salsa', subtitle: 'Ritmo original' },
  { label: 'Urbano & Trap', query: 'Feid', subtitle: 'Favoritos del momento' },
];

function decodeHtml(str: string): string {
  return (str || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function normName(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const NOISE_PLAYLIST_RE = /\b(karaoke|instrumental|tribute|ringtone|lullaby|ultra\s*gaming|zzang)\b/i;

function pickBestImg(imgs?: Array<{ url?: string; link?: string }>): string {
  if (!Array.isArray(imgs) || imgs.length === 0) return '';
  const last = imgs[imgs.length - 1];
  return last?.link || last?.url || '';
}

function pickBestAudio(dls?: Array<{ url?: string; link?: string; quality?: string }>): string {
  if (!Array.isArray(dls) || dls.length === 0) return '';
  const candidates = dls
    .map((d) => ({
      url: (d?.link || d?.url || '').trim().replace(/^http:\/\/([^\s/]*saavncdn\.com)/i, 'https://$1'),
      kbps: parseInt(String(d?.quality || '').replace(/\D+/g, ''), 10) || 0,
    }))
    .filter((c) => /^https?:\/\//i.test(c.url));
  if (candidates.length === 0) return '';
  candidates.sort((a, b) => b.kbps - a.kbps);
  return candidates[0].url;
}

/**
 * Searches real artists across JioSaavn mirrors + Apple Music (merging HD portraits with official discographies).
 */
export async function searchArtistsMultiSource(query: string): Promise<ArtistSummary[]> {
  const q = query.trim();
  if (!q) return [];

  const byKey = new Map<string, ArtistSummary>();

  const upsert = (entry: ArtistSummary) => {
    const key = normName(entry.name);
    if (!key) return;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, entry);
      return;
    }
    byKey.set(key, {
      ...prev,
      coverUrl: prev.coverUrl || entry.coverUrl,
      genre: prev.genre && prev.genre !== 'Artista' ? prev.genre : entry.genre,
      saavnId: prev.saavnId || entry.saavnId,
      itunesId: prev.itunesId || entry.itunesId,
      followers: Math.max(prev.followers || 0, entry.followers || 0) || undefined,
      isVerified: prev.isVerified || entry.isVerified,
    });
  };

  await Promise.all([
    // Mirror 1: saavn.sumit.co
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://saavn.sumit.co/api/search/artists?query=${encodeURIComponent(q)}&limit=10`,
          { credentials: 'omit' },
          7000
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id?: string;
              name?: string;
              role?: string;
              image?: Array<{ url?: string; link?: string }>;
            }>;
          };
        };
        for (const a of data.data?.results || []) {
          if (!a.id || !a.name) continue;
          upsert({
            id: `saavn-art:${a.id}`,
            name: decodeHtml(a.name),
            coverUrl: pickBestImg(a.image),
            genre: 'Artista',
            saavnId: a.id,
            isVerified: true,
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
          `https://jiosaavn-api-privatecvc2.vercel.app/search/artists?query=${encodeURIComponent(q)}&limit=10`,
          { credentials: 'omit' },
          7000
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id?: string;
              name?: string;
              role?: string;
              image?: Array<{ link?: string; url?: string }>;
            }>;
          };
        };
        for (const a of data.data?.results || []) {
          if (!a.id || !a.name) continue;
          upsert({
            id: `saavn-art:${a.id}`,
            name: decodeHtml(a.name),
            coverUrl: pickBestImg(a.image),
            genre: 'Artista',
            saavnId: a.id,
            isVerified: true,
          });
        }
      } catch {
        // ignore mirror failure
      }
    })(),

    // Apple Music / iTunes artists (provides official primary genre & complete album catalog ID)
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicArtist&limit=6`,
          { credentials: 'omit' },
          7000
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          results?: Array<{
            artistId?: number;
            artistName?: string;
            primaryGenreName?: string;
          }>;
        };
        for (const a of data.results || []) {
          if (!a.artistId || !a.artistName) continue;
          upsert({
            id: `itunes-art:${a.artistId}`,
            name: a.artistName,
            coverUrl: '',
            genre: a.primaryGenreName || 'Artista',
            itunesId: a.artistId,
          });
        }
      } catch {
        // ignore
      }
    })(),
  ]);

  const list = Array.from(byKey.values());
  const qNorm = normName(q);
  list.sort((a, b) => {
    const aExact = normName(a.name) === qNorm ? 1 : 0;
    const bExact = normName(b.name) === qNorm ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    const aImg = a.coverUrl ? 1 : 0;
    const bImg = b.coverUrl ? 1 : 0;
    if (aImg !== bImg) return bImg - aImg;
    const aBoth = a.saavnId && a.itunesId ? 1 : 0;
    const bBoth = b.saavnId && b.itunesId ? 1 : 0;
    return bBoth - aBoth;
  });

  // Backfill cover art from albums if an artist came solely from iTunes
  const missingCovers = list.filter((a) => !a.coverUrl && a.itunesId).slice(0, 3);
  await Promise.all(
    missingCovers.map(async (art) => {
      try {
        const resp = await fetchWithTimeout(
          `https://itunes.apple.com/lookup?id=${art.itunesId}&entity=album&limit=1`,
          { credentials: 'omit' },
          4500
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          results?: Array<{ wrapperType?: string; artworkUrl100?: string }>;
        };
        const alb = (data.results || []).find((r) => r.wrapperType === 'collection' && r.artworkUrl100);
        if (alb?.artworkUrl100) {
          art.coverUrl = alb.artworkUrl100.replace('100x100bb', '600x600bb');
        }
      } catch {
        // ignore
      }
    })
  );

  return list.slice(0, 12);
}

/**
 * Searches real curated editorial playlists (20–50 full 320 kbps tracks each).
 */
export async function searchPlaylistsMultiSource(query: string): Promise<PlaylistSummary[]> {
  const q = query.trim();
  if (!q) return [];

  const byId = new Map<string, PlaylistSummary>();

  const push = (pl: PlaylistSummary) => {
    if (!pl.id || !pl.name || NOISE_PLAYLIST_RE.test(pl.name)) return;
    if (!byId.has(pl.id)) byId.set(pl.id, pl);
  };

  await Promise.all([
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://jiosaavn-api-privatecvc2.vercel.app/search/playlists?query=${encodeURIComponent(q)}&limit=12`,
          { credentials: 'omit' },
          7000
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id?: string;
              name?: string;
              songCount?: string | number;
              firstname?: string;
              image?: Array<{ link?: string; url?: string }>;
            }>;
          };
        };
        for (const p of data.data?.results || []) {
          if (!p.id || !p.name) continue;
          push({
            id: p.id,
            name: decodeHtml(p.name),
            coverUrl: pickBestImg(p.image),
            songCount: Number(p.songCount) || 0,
            subtitle: p.firstname ? `Lista · ${decodeHtml(p.firstname)}` : 'Lista oficial · 320 kbps',
            source: 'saavn',
          });
        }
      } catch {
        // ignore
      }
    })(),
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://saavn.sumit.co/api/search/playlists?query=${encodeURIComponent(q)}&limit=12`,
          { credentials: 'omit' },
          7000
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id?: string;
              name?: string;
              songCount?: string | number;
              image?: Array<{ url?: string; link?: string }>;
            }>;
          };
        };
        for (const p of data.data?.results || []) {
          if (!p.id || !p.name) continue;
          push({
            id: p.id,
            name: decodeHtml(p.name),
            coverUrl: pickBestImg(p.image),
            songCount: Number(p.songCount) || 0,
            subtitle: 'Lista editorial · 320 kbps',
            source: 'saavn',
          });
        }
      } catch {
        // ignore
      }
    })(),
  ]);

  return Array.from(byId.values()).slice(0, 14);
}

/**
 * Fetches ALL full-length original songs inside a curated playlist (strictly > 35s, zero 30s previews).
 */
export async function fetchPlaylistTracks(playlistId: string): Promise<MultiSourceResult[]> {
  if (!playlistId) return [];

  // Mirror 1: jiosaavn-api-privatecvc2.vercel.app (returns all 40+ full songs!)
  try {
    const resp = await fetchWithTimeout(
      `https://jiosaavn-api-privatecvc2.vercel.app/playlists?id=${encodeURIComponent(playlistId)}`,
      { credentials: 'omit' },
      9000
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        data?: {
          name?: string;
          songs?: Array<{
            id?: string;
            name?: string;
            duration?: string | number;
            primaryArtists?: string;
            album?: { name?: string };
            image?: Array<{ link?: string; url?: string }>;
            downloadUrl?: Array<{ link?: string; url?: string }>;
            url?: string;
          }>;
        };
      };
      const songs = data.data?.songs || [];
      if (songs.length > 0) {
        return songs
          .map((s): MultiSourceResult | null => {
            const audioUrl = pickBestAudio(s.downloadUrl);
            if (!audioUrl) return null;
            return {
              id: `studio-${s.id}`,
              sourceApp: 'Estudio 320k',
              versionLabel: 'Canción Original Completa',
              title: decodeHtml(s.name || ''),
              artist: decodeHtml(s.primaryArtists || 'Artista'),
              album: decodeHtml(s.album?.name || data.data?.name || 'Lista'),
              duration: Number(s.duration) || 0,
              coverUrl: pickBestImg(s.image),
              hasVideo: false,
              isFullTrack: true,
              audioStreamUrl: audioUrl,
              externalPageUrl: s.url,
              downloadableDirect: true,
              maxQualityLabel: 'M4A / MP3 320 kbps',
            };
          })
          .filter((x): x is MultiSourceResult => x !== null && isStrictFullOriginal(x));
      }
    }
  } catch {
    // fallback to mirror 2
  }

  // Mirror 2: saavn.sumit.co
  try {
    const resp = await fetchWithTimeout(
      `https://saavn.sumit.co/api/playlists?id=${encodeURIComponent(playlistId)}&limit=50`,
      { credentials: 'omit' },
      9000
    );
    if (resp.ok) {
      const data = (await resp.json()) as {
        data?: {
          name?: string;
          songs?: Array<{
            id?: string;
            name?: string;
            duration?: string | number;
            artists?: { primary?: Array<{ name?: string }> };
            album?: { name?: string };
            image?: Array<{ url?: string; link?: string }>;
            downloadUrl?: Array<{ url?: string; link?: string }>;
            url?: string;
          }>;
        };
      };
      const songs = data.data?.songs || [];
      return songs
        .map((s): MultiSourceResult | null => {
          const audioUrl = pickBestAudio(s.downloadUrl);
          if (!audioUrl) return null;
          const artistName = (s.artists?.primary || []).map((a) => a.name).filter(Boolean).join(', ');
          return {
            id: `studio-${s.id}`,
            sourceApp: 'Estudio 320k',
            versionLabel: 'Canción Original Completa',
            title: decodeHtml(s.name || ''),
            artist: decodeHtml(artistName || 'Artista'),
            album: decodeHtml(s.album?.name || data.data?.name || 'Lista'),
            duration: Number(s.duration) || 0,
            coverUrl: pickBestImg(s.image),
            hasVideo: false,
            isFullTrack: true,
            audioStreamUrl: audioUrl,
            externalPageUrl: s.url,
            downloadableDirect: true,
            maxQualityLabel: 'M4A / MP3 320 kbps',
          };
        })
        .filter((x): x is MultiSourceResult => x !== null && isStrictFullOriginal(x));
    }
  } catch {
    // return empty
  }
  return [];
}

/**
 * Fetches an artist's official Apple Music discography (albums only, clean & deduplicated).
 */
async function fetchItunesArtistAlbums(itunesId: number, artistName: string): Promise<AlbumSummary[]> {
  try {
    const resp = await fetchWithTimeout(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(String(itunesId))}&entity=album&limit=25`,
      { credentials: 'omit' },
      7000
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{
        wrapperType?: string;
        collectionId?: number;
        collectionName?: string;
        artistName?: string;
        releaseDate?: string;
        artworkUrl100?: string;
        trackCount?: number;
      }>;
    };
    return (data.results || [])
      .filter((r) => r.wrapperType === 'collection' && r.collectionId && r.collectionName && (r.trackCount || 0) >= 2)
      .map((a) => ({
        id: `itunes-alb:${a.collectionId}`,
        source: 'itunes' as const,
        sourceLabel: 'Álbum Original',
        title: a.collectionName || '',
        artist: a.artistName || artistName,
        year: a.releaseDate ? a.releaseDate.slice(0, 4) : '',
        coverUrl: (a.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
        trackCount: Number(a.trackCount) || 0,
      }));
  } catch {
    return [];
  }
}

/**
 * Builds a complete Spotify-style Artist profile:
 * - Canciones más famosas (strictly full original 320 kbps tracks, ZERO 30s clips!)
 * - Álbumes originales (merged official discography)
 * - Listas / Playlists oficiales del artista
 */
export async function fetchArtistProfile(artist: ArtistSummary): Promise<ArtistProfileData> {
  const [playlists, searchedAlbums, itunesAlbums, songSearchResp] = await Promise.all([
    searchPlaylistsMultiSource(artist.name),
    searchAlbumsMultiSource(artist.name),
    artist.itunesId ? fetchItunesArtistAlbums(artist.itunesId, artist.name) : Promise.resolve([]),
    fetchWithTimeout(
      `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(artist.name)}&limit=20`,
      { credentials: 'omit' },
      7500
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const artistNorm = normName(artist.name);
  const topMap = new Map<string, MultiSourceResult>();
  const addSong = (s: MultiSourceResult) => {
    if (!isStrictFullOriginal(s, artist.name)) return;
    const key = normName(s.title);
    if (!key || topMap.has(key)) return;
    topMap.set(key, s);
  };

  // 1. Best source for authentic famous hits: artist's editorial "Let's Play - {Artist}" playlist!
  const officialPlaylist =
    playlists.find((p) => normName(p.name).includes(artistNorm) && p.songCount >= 5) ||
    playlists[0];
  if (officialPlaylist) {
    const plSongs = await fetchPlaylistTracks(officialPlaylist.id);
    for (const s of plSongs) {
      if (normName(s.artist).includes(artistNorm) || plSongs.length <= 25) {
        addSong(s);
      }
    }
  }

  // 2. Supplement with direct full-length JioSaavn song search (strictly filtered to artist match)
  const rawSongs =
    (songSearchResp as {
      data?: {
        results?: Array<{
          id?: string;
          name?: string;
          duration?: string | number;
          primaryArtists?: string;
          album?: { name?: string };
          image?: Array<{ link?: string; url?: string }>;
          downloadUrl?: Array<{ link?: string; url?: string }>;
          url?: string;
        }>;
      };
    } | null)?.data?.results || [];

  for (const s of rawSongs) {
    const audioUrl = pickBestAudio(s.downloadUrl);
    if (!audioUrl) continue;
    const primary = decodeHtml(s.primaryArtists || '');
    if (!normName(primary).includes(artistNorm)) continue;
    addSong({
      id: `studio-${s.id}`,
      sourceApp: 'Estudio 320k',
      versionLabel: 'Canción Original Completa',
      title: decodeHtml(s.name || ''),
      artist: primary || artist.name,
      album: decodeHtml(s.album?.name || artist.name),
      duration: Number(s.duration) || 0,
      coverUrl: pickBestImg(s.image) || artist.coverUrl,
      hasVideo: false,
      isFullTrack: true,
      audioStreamUrl: audioUrl,
      externalPageUrl: s.url,
      downloadableDirect: true,
      maxQualityLabel: 'M4A / MP3 320 kbps',
    });
  }

  // 3. Merge official albums (preferring complete Apple Music discography + matching JioSaavn albums)
  const albumMap = new Map<string, AlbumSummary>();
  for (const a of [...itunesAlbums, ...searchedAlbums]) {
    if (!a.title) continue;
    // Prefer albums actually belonging to this artist
    if (itunesAlbums.length > 0 && a.source !== 'itunes' && !normName(a.artist).includes(artistNorm)) {
      continue;
    }
    const key = normName(a.title);
    if (!albumMap.has(key)) {
      albumMap.set(key, a);
    }
  }

  const albums = Array.from(albumMap.values()).sort((a, b) => {
    const ya = Number(a.year) || 0;
    const yb = Number(b.year) || 0;
    return yb - ya;
  });

  // Backfill portrait cover if needed
  const hydratedArtist: ArtistSummary = {
    ...artist,
    coverUrl: artist.coverUrl || officialPlaylist?.coverUrl || albums[0]?.coverUrl || '',
  };

  return {
    artist: hydratedArtist,
    topSongs: Array.from(topMap.values()).slice(0, 25),
    albums: albums.slice(0, 18),
    playlists,
  };
}
