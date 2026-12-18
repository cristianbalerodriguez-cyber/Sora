import { MultiSourceResult } from '../types/media';
import { isLocalWebviewWithoutBackend } from './nativeAndroid';

let backendAvailableCache: boolean | null = null;
let lastBackendCheckMs = 0;

export async function isBackendAvailable(): Promise<boolean> {
  if (isLocalWebviewWithoutBackend()) return false;
  const now = Date.now();
  if (backendAvailableCache !== null && now - lastBackendCheckMs < 15000) {
    return backendAvailableCache;
  }
  try {
    const resp = await fetch('/api/health', { signal: AbortSignal.timeout(2000) });
    backendAvailableCache = resp.ok;
  } catch {
    backendAvailableCache = false;
  }
  lastBackendCheckMs = now;
  return backendAvailableCache;
}

function classifyYoutubeVersion(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes('official video') || lower.includes('video oficial') || lower.includes('official music video')) {
    return 'Video Oficial';
  }
  if (lower.includes('official audio') || lower.includes('audio oficial')) return 'Audio Oficial';
  if (lower.includes('live') || lower.includes('en vivo') || lower.includes('concierto')) return 'En Vivo';
  if (lower.includes('acoustic') || lower.includes('acústico') || lower.includes('unplugged')) return 'Acústico';
  if (lower.includes('remix') || lower.includes('sped up') || lower.includes('slowed')) return 'Remix / Edit';
  if (lower.includes('lyric') || lower.includes('letra')) return 'Video con Letra';
  if (lower.includes('cover')) return 'Cover';
  return 'Versión Original';
}

async function searchStudioFullClient(q: string): Promise<MultiSourceResult[]> {
  try {
    const resp = await fetch(
      `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=12`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      data?: {
        results?: Array<{
          id: string;
          name?: string;
          duration?: string | number;
          primaryArtists?: string;
          album?: { name?: string };
          image?: Array<{ link?: string }>;
          downloadUrl?: Array<{ link?: string }>;
          url?: string;
        }>;
      };
    };
    return (data.data?.results || [])
      .filter((s) => Array.isArray(s.downloadUrl) && s.downloadUrl.length > 0)
      .map((s) => {
        const bestAudio = s.downloadUrl![s.downloadUrl!.length - 1]?.link || '';
        const bestCover = s.image?.[s.image.length - 1]?.link || '';
        return {
          id: `studio-${s.id}`,
          sourceApp: 'Estudio 320k' as const,
          versionLabel: s.album?.name ? `Álbum · ${s.album.name}` : 'Versión Original Completa',
          title: (s.name || q).replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
          artist: (s.primaryArtists || 'Artista').replace(/&amp;/g, '&'),
          album: (s.album?.name || 'Estudio 320 kbps').replace(/&amp;/g, '&'),
          duration: Number(s.duration) || 0,
          coverUrl: bestCover,
          hasVideo: false,
          isFullTrack: true,
          audioStreamUrl: bestAudio,
          externalPageUrl: s.url,
          downloadableDirect: true,
          maxQualityLabel: 'MP3 / M4A 320 kbps',
        };
      });
  } catch {
    return [];
  }
}

async function searchYoutubeViaPipedClient(q: string): Promise<MultiSourceResult[]> {
  const instances = [
    'https://api.piped.private.coffee',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
  ];
  for (const base of instances) {
    try {
      const resp = await fetch(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`, {
        signal: AbortSignal.timeout(6000),
      });
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        items?: Array<{
          url?: string;
          type?: string;
          title?: string;
          thumbnail?: string;
          uploaderName?: string;
          uploadedDate?: string;
          duration?: number;
          views?: number;
        }>;
      };
      const items = (data.items || []).filter((it) => it.url && it.url.includes('v='));
      if (items.length === 0) continue;
      return items.slice(0, 12).map((v) => {
        const match = /[?&]v=([^&]+)/.exec(v.url || '');
        const videoId = match?.[1] || '';
        return {
          id: `yt-${videoId}`,
          sourceApp: 'YouTube' as const,
          versionLabel: classifyYoutubeVersion(v.title || ''),
          title: v.title || q,
          artist: v.uploaderName || 'YouTube',
          album: v.uploadedDate ? `YouTube · ${v.uploadedDate}` : 'YouTube',
          duration: v.duration && v.duration > 0 ? v.duration : 0,
          coverUrl: v.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          hasVideo: true,
          isFullTrack: true,
          youtubeId: videoId,
          externalPageUrl: `https://www.youtube.com/watch?v=${videoId}`,
          downloadableDirect: false,
          maxQualityLabel: '1080p HD / MP3 320k',
          views: v.views,
        };
      });
    } catch {
      continue;
    }
  }
  return [];
}

async function searchAudiusClient(q: string): Promise<MultiSourceResult[]> {
  try {
    const resp = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=Sonora`,
      { signal: AbortSignal.timeout(6500) }
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      data?: Array<{
        id: string;
        title?: string;
        duration?: number;
        genre?: string;
        user?: { name?: string };
        artwork?: { '480x480'?: string; '150x150'?: string };
      }>;
    };
    return (data.data || []).slice(0, 8).map((item) => ({
      id: `audius-${item.id}`,
      sourceApp: 'Audius' as const,
      versionLabel: item.genre ? `Completa · ${item.genre}` : 'Pista Completa',
      title: item.title || 'Audius Track',
      artist: item.user?.name || 'Audius Artist',
      album: 'Audius Streaming',
      duration: item.duration || 0,
      coverUrl: item.artwork?.['480x480'] || item.artwork?.['150x150'] || '',
      hasVideo: false,
      isFullTrack: true,
      audioStreamUrl: `https://discoveryprovider.audius.co/v1/tracks/${item.id}/stream?app_name=Sonora`,
      externalPageUrl: `https://audius.co/tracks/${item.id}`,
      downloadableDirect: true,
      maxQualityLabel: 'MP3 320 kbps',
    }));
  } catch {
    return [];
  }
}

async function searchItunesClient(q: string): Promise<MultiSourceResult[]> {
  try {
    const [songsResp, mvResp] = await Promise.all([
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=6`, {
        signal: AbortSignal.timeout(6500),
      }),
      fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicVideo&limit=5`, {
        signal: AbortSignal.timeout(6500),
      }),
    ]);

    const results: MultiSourceResult[] = [];
    if (mvResp.ok) {
      const mvData = (await mvResp.json()) as {
        results?: Array<{
          trackId: number;
          trackName?: string;
          artistName?: string;
          collectionName?: string;
          trackTimeMillis?: number;
          artworkUrl100?: string;
          previewUrl?: string;
          trackViewUrl?: string;
        }>;
      };
      for (const mv of mvData.results || []) {
        if (!mv.previewUrl) continue;
        results.push({
          id: `itunes-mv-${mv.trackId}`,
          sourceApp: 'Apple Music',
          versionLabel: 'Videoclip HD',
          title: mv.trackName || q,
          artist: mv.artistName || 'Apple Music',
          album: mv.collectionName || 'Video Musical',
          duration: mv.trackTimeMillis ? Math.round(mv.trackTimeMillis / 1000) : 30,
          coverUrl: (mv.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          hasVideo: true,
          isFullTrack: false,
          audioStreamUrl: mv.previewUrl,
          videoStreamUrl: mv.previewUrl,
          externalPageUrl: mv.trackViewUrl,
          downloadableDirect: true,
          maxQualityLabel: 'MP4 HD / MP3 320k',
        });
      }
    }

    if (songsResp.ok) {
      const songData = (await songsResp.json()) as {
        results?: Array<{
          trackId: number;
          trackName?: string;
          artistName?: string;
          collectionName?: string;
          trackTimeMillis?: number;
          artworkUrl100?: string;
          previewUrl?: string;
          trackViewUrl?: string;
        }>;
      };
      for (const s of songData.results || []) {
        if (!s.previewUrl) continue;
        results.push({
          id: `itunes-song-${s.trackId}`,
          sourceApp: 'Apple Music',
          versionLabel: 'Audio Estudio (M4A)',
          title: s.trackName || q,
          artist: s.artistName || 'Apple Music',
          album: s.collectionName || 'Estudio',
          duration: s.trackTimeMillis ? Math.round(s.trackTimeMillis / 1000) : 30,
          coverUrl: (s.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
          hasVideo: false,
          isFullTrack: false,
          audioStreamUrl: s.previewUrl,
          externalPageUrl: s.trackViewUrl,
          downloadableDirect: true,
          maxQualityLabel: 'MP3 320k / M4A',
        });
      }
    }
    return results;
  } catch {
    return [];
  }
}

async function searchArchiveClient(q: string): Promise<MultiSourceResult[]> {
  try {
    const apiUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      `(${q}) AND mediatype:(audio OR movies)`
    )}&fl[]=identifier,title,creator,mediatype&rows=5&page=1&output=json`;
    const resp = await fetch(apiUrl, { signal: AbortSignal.timeout(6000) });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      response?: {
        docs?: Array<{ identifier: string; title?: string; creator?: string | string[] }>;
      };
    };
    const docs = data.response?.docs || [];
    const settled = await Promise.all(
      docs.map(async (doc): Promise<MultiSourceResult | null> => {
        try {
          const metaResp = await fetch(`https://archive.org/metadata/${doc.identifier}`, {
            signal: AbortSignal.timeout(4000),
          });
          if (!metaResp.ok) return null;
          const meta = (await metaResp.json()) as {
            files?: Array<{ name: string; length?: string }>;
          };
          const files = meta.files || [];
          const videoFile = files.find((f) => /\.(mp4|webm)$/i.test(f.name));
          const audioFile = files.find((f) => /\.(mp3|ogg|flac|m4a|wav)$/i.test(f.name));
          const chosen = videoFile || audioFile;
          if (!chosen) return null;
          const fileUrl = `https://archive.org/download/${doc.identifier}/${encodeURIComponent(chosen.name)}`;
          return {
            id: `archive-${doc.identifier}`,
            sourceApp: 'Internet Archive',
            versionLabel: videoFile ? 'Video Libre' : 'Audio Libre Completo',
            title: doc.title || doc.identifier,
            artist: Array.isArray(doc.creator) ? doc.creator[0] : doc.creator || 'Internet Archive',
            album: 'Dominio Público / CC',
            duration: chosen.length ? Math.round(Number(chosen.length)) || 0 : 0,
            coverUrl: `https://archive.org/services/img/${doc.identifier}`,
            hasVideo: Boolean(videoFile),
            isFullTrack: true,
            audioStreamUrl: audioFile
              ? `https://archive.org/download/${doc.identifier}/${encodeURIComponent(audioFile.name)}`
              : fileUrl,
            videoStreamUrl: videoFile ? fileUrl : undefined,
            externalPageUrl: `https://archive.org/details/${doc.identifier}`,
            downloadableDirect: true,
            maxQualityLabel: videoFile ? 'MP4 HD / MP3 320k' : 'MP3 / FLAC Original',
          };
        } catch {
          return null;
        }
      })
    );
    return settled.filter((x): x is MultiSourceResult => Boolean(x));
  } catch {
    return [];
  }
}

export async function searchMusicMultiSource(
  query: string,
  source: string = 'all'
): Promise<MultiSourceResult[]> {
  const clean = query.trim();
  if (!clean) return [];

  // Prefer Express backend when available (web / dev server)
  if (await isBackendAvailable()) {
    try {
      const resp = await fetch(
        `/api/search-music?q=${encodeURIComponent(clean)}&source=${encodeURIComponent(source)}`,
        { signal: AbortSignal.timeout(12000) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as { results?: MultiSourceResult[] };
        if (Array.isArray(data.results)) return data.results;
      }
    } catch {
      // Fall through to direct client-side search (APK / offline fallback)
    }
  }

  const s = source.toLowerCase();
  const tasks: Array<Promise<MultiSourceResult[]>> = [];
  if (s === 'all' || s === 'studio') tasks.push(searchStudioFullClient(clean));
  if (s === 'all' || s === 'youtube') tasks.push(searchYoutubeViaPipedClient(clean));
  if (s === 'all' || s === 'audius') tasks.push(searchAudiusClient(clean));
  if (s === 'all' || s === 'itunes' || s === 'apple' || s === 'deezer') tasks.push(searchItunesClient(clean));
  if (s === 'all' || s === 'archive') tasks.push(searchArchiveClient(clean));

  const batches = await Promise.all(tasks);
  const combined = batches.flat();
  combined.sort((a, b) => {
    if (a.isFullTrack !== b.isFullTrack) return a.isFullTrack ? -1 : 1;
    if (a.sourceApp === 'Estudio 320k' && b.sourceApp !== 'Estudio 320k') return -1;
    if (b.sourceApp === 'Estudio 320k' && a.sourceApp !== 'Estudio 320k') return 1;
    return 0;
  });
  return combined;
}

export async function resolveYoutubeSmart(
  videoId: string,
  title: string,
  artist: string
): Promise<{ directYoutube: boolean; audioUrl?: string | null; videoUrl?: string | null; alternatives: MultiSourceResult[] }> {
  if (await isBackendAvailable()) {
    try {
      const resp = await fetch('/api/resolve-youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId, title, artist }),
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        const data = await resp.json();
        return {
          directYoutube: Boolean(data.directYoutube),
          audioUrl: data.audioUrl || null,
          videoUrl: data.videoUrl || null,
          alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
        };
      }
    } catch {
      // Fall through to client-side resolution (APK)
    }
  }

  // Client-side direct resolution inside Android APK (works without Express server!)
  const cleanQuery =
    (title || '')
      .replace(/\((official|video|audio|lyrics?|hd|4k|en vivo|live|remastered|feat\.?[^)]*)[^)]*\)/gi, '')
      .replace(/\[(official|video|audio|lyrics?|hd|4k)[^\]]*\]/gi, '')
      .replace(/[-|]+/g, ' ')
      .trim() || `${artist || ''} ${title || ''}`.trim();

  let [studio, audius, archive, itunes] = await Promise.all([
    searchStudioFullClient(cleanQuery),
    searchAudiusClient(cleanQuery),
    searchArchiveClient(cleanQuery),
    searchItunesClient(cleanQuery),
  ]);

  let fullTracks = [...studio, ...audius, ...archive];
  if (fullTracks.length === 0) {
    const shortQuery = cleanQuery.split(/\s+/).slice(0, 3).join(' ');
    if (shortQuery && shortQuery !== cleanQuery) {
      const [s2, a2] = await Promise.all([searchStudioFullClient(shortQuery), searchAudiusClient(shortQuery)]);
      fullTracks = [...s2, ...a2];
    }
  }

  const alternatives = (fullTracks.length > 0 ? fullTracks : itunes).slice(0, 10);
  return {
    directYoutube: false,
    audioUrl: null,
    videoUrl: null,
    alternatives,
  };
}

export interface ClientProbeResult {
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

export async function probeUrlSmart(rawUrl: string): Promise<ClientProbeResult> {
  const clean = rawUrl.trim();
  if (await isBackendAvailable()) {
    const resp = await fetch('/api/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: clean }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error || 'No se pudo analizar el enlace.');
    return data as ClientProbeResult;
  }

  // Client-side direct probe inside Android APK
  const parsed = new URL(clean);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten enlaces HTTP o HTTPS.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host.includes('youtube.com') || host === 'youtu.be') {
    const ytId =
      host === 'youtu.be'
        ? parsed.pathname.replace(/^\//, '').split('/')[0]
        : parsed.searchParams.get('v') ||
          parsed.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ||
          '';
    if (!ytId) throw new Error('No se encontró un ID de video de YouTube válido.');

    let ytTitle = 'Video de YouTube';
    let ytArtist = 'YouTube';
    const ytCover = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    try {
      const oembed = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (oembed.ok) {
        const meta = (await oembed.json()) as { title?: string; author_name?: string };
        if (meta.title) ytTitle = meta.title;
        if (meta.author_name) ytArtist = meta.author_name;
      }
    } catch {
      // keep defaults
    }

    return {
      url: parsed.toString(),
      contentType: 'video/youtube',
      contentLength: null,
      filename: `${ytTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}.mp4`,
      isHls: false,
      isVideo: true,
      isYoutube: true,
      youtubeId: ytId,
      title: ytTitle,
      artist: ytArtist,
      coverUrl: ytCover,
      hlsVariants: [],
    };
  }

  const lowerPath = parsed.pathname.toLowerCase();
  const isHls = lowerPath.endsWith('.m3u8');
  const isVideo = isHls || /\.(mp4|webm|mkv|mov|m4v)$/i.test(lowerPath);
  const name = parsed.pathname.split('/').pop() || 'archivo_sonora';

  return {
    url: parsed.toString(),
    contentType: isHls ? 'application/vnd.apple.mpegurl' : isVideo ? 'video/mp4' : 'audio/mpeg',
    contentLength: null,
    filename: decodeURIComponent(name),
    isHls,
    isVideo,
    hlsVariants: [],
  };
}

/**
 * Unwraps /api/proxy?url=... when running inside the standalone APK without a local server.
 */
export function resolvePlayableUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/api/proxy?url=') && isLocalWebviewWithoutBackend()) {
    return decodeURIComponent(rawUrl.replace('/api/proxy?url=', ''));
  }
  return rawUrl;
}
