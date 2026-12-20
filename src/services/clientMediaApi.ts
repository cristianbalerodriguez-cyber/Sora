import { MultiSourceResult } from '../types/media';
import {
  fetchWithTimeout,
  isLocalWebviewWithoutBackend,
  nativeResolveYoutube,
  nativeSearchYoutube,
} from './nativeAndroid';

/**
 * Returns true when a URL points to a 30-second preview clip (Apple Music / iTunes / Deezer)
 * rather than a complete song or video.
 */
export function isPreviewUrl(url?: string | null): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('audio-ssl.itunes.apple.com') ||
    lower.includes('video-ssl.itunes.apple.com') ||
    lower.includes('itunes.apple.com/itunes-assets') ||
    (lower.includes('mzstatic.com') && lower.includes('preview')) ||
    lower.includes('cdns-preview') ||
    lower.includes('dzcdn.net/stream') ||
    lower.includes('p.scdn.co/mp3-preview')
  );
}

const NON_ORIGINAL_NOISE_RE =
  /\b(karaoke|instrumental|ringtone|tono de llamada|sped\s*up|slowed|reverb|8d\s*audio|8d|tribute\s*to|in\s*the\s*style\s*of|lullaby|parody|parodia|sound\s*effect|snippet|preview|teaser|short\s*edit|ultra\s*gaming|zzang|type\s*beat|originally\s*performed\s*by|backing\s*track|cover\s*mix|remix\s*dj)\b/i;

export const INDIAN_LANGUAGES = new Set([
  'hindi',
  'punjabi',
  'tamil',
  'telugu',
  'malayalam',
  'kannada',
  'bengali',
  'marathi',
  'gujarati',
  'bhojpuri',
  'rajasthani',
  'haryanvi',
  'odia',
  'assamese',
  'urdu',
  'sanskrit',
  'konkani',
  'maithili',
  'sindhi',
  'nepali',
  'instrumental',
]);

const INDIAN_SCRIPT_RE = /[\u0900-\u0DFF]/;
const INDIAN_KEYWORD_RE =
  /\b(hindi|punjabi|bollywood|tamil|telugu|malayalam|kannada|bengali|marathi|gujarati|bhojpuri|haryanvi|bhangra|bhajan|aarti|chalisa|mantra|kirtan|dhun|neem\s*karoli|sita\s*ram|ram\s*ram|hanuman|krishna|shiv\s*tandav|qawwali|ghazal|naat|indian|arijit|shreya\s*ghoshal|neha\s*kakkar|yo\s*yo\s*honey|diljit|sidhu\s*moose|badshah|ap\s*dhillon|lata\s*mangeshkar|kishore\s*kumar|pritam|rahman)\b/i;

const MATCH_STOP_WORDS = new Set([
  'the',
  'and',
  'feat',
  'ft',
  'with',
  'de',
  'la',
  'el',
  'del',
  'los',
  'las',
  'en',
  'con',
  'por',
  'para',
  'un',
  'una',
  'official',
  'oficial',
  'video',
  'audio',
  'music',
  'lyric',
  'lyrics',
  'letra',
  'hd',
  '4k',
  'visualizer',
  'topic',
  'vevo',
  'youtube',
  'remix',
  'version',
  'live',
  'vivo',
]);

export function normalizeSearchText(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0DFF]+/g, ' ')
    .trim();
}

export function queryAllowsIndian(query?: string): boolean {
  const q = query || '';
  return INDIAN_SCRIPT_RE.test(q) || INDIAN_KEYWORD_RE.test(q);
}

export function isIndianNoise(text: string, language?: string, query?: string): boolean {
  if (queryAllowsIndian(query)) return false;
  const lang = (language || '').trim().toLowerCase();
  if (lang && INDIAN_LANGUAGES.has(lang)) return true;
  if (INDIAN_SCRIPT_RE.test(text || '')) return true;
  if (INDIAN_KEYWORD_RE.test(text || '')) return true;
  return false;
}

export function containsWholePhrase(haystack: string, phrase: string): boolean {
  const h = normalizeSearchText(haystack);
  const p = normalizeSearchText(phrase);
  if (!h || !p) return false;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(h);
}

export function tokenizeSearchText(s: string): string[] {
  return normalizeSearchText(s)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !MATCH_STOP_WORDS.has(w));
}

export function isNonOriginalTrack(title: string, query?: string): boolean {
  const t = (title || '').normalize('NFKC').toLowerCase();
  const q = (query || '').normalize('NFKC').toLowerCase();
  const match = NON_ORIGINAL_NOISE_RE.exec(t);
  if (!match) return false;
  // Allow only if the user explicitly searched that keyword
  return !q.includes(match[0].toLowerCase().trim());
}

/**
 * Strictly excludes any 30-second preview, short clip (<= 35s), Indian noise (unless searched), or non-original junk track.
 */
export function isStrictFullOriginal(
  item: {
    duration?: number;
    isFullTrack?: boolean;
    audioStreamUrl?: string;
    videoStreamUrl?: string;
    title?: string;
    artist?: string;
    album?: string;
    language?: string;
  },
  query?: string
): boolean {
  if (item.isFullTrack === false) return false;
  if (isPreviewUrl(item.audioStreamUrl) || isPreviewUrl(item.videoStreamUrl)) return false;
  if (item.duration && item.duration > 0 && item.duration <= 35) return false;
  if (item.title && isNonOriginalTrack(item.title, query)) return false;
  if (isIndianNoise(`${item.title || ''} ${item.artist || ''} ${item.album || ''}`, item.language, query)) {
    return false;
  }
  return true;
}

/**
 * Computes how accurately a search result matches a user's search query.
 */
export function scoreSearchRelevance(item: MultiSourceResult, query: string): number {
  const qNorm = normalizeSearchText(query);
  const tNorm = normalizeSearchText(item.title);
  const aNorm = normalizeSearchText(item.artist);
  const combined = `${tNorm} ${aNorm}`.trim();
  if (!qNorm || !combined) return -100;

  const qTokens = tokenizeSearchText(query);
  const titleWords = new Set(tNorm.split(/\s+/).filter(Boolean));
  const artistWords = new Set(aNorm.split(/\s+/).filter(Boolean));

  let matched = 0;
  let exactWordHits = 0;
  for (const tok of qTokens) {
    if (titleWords.has(tok) || artistWords.has(tok)) {
      matched += 1;
      exactWordHits += 1;
    } else if (tok.length >= 4 && combined.includes(tok)) {
      matched += 0.6;
    }
  }

  const coverage = qTokens.length > 0 ? matched / qTokens.length : 0;
  const fullPhraseInArtist = containsWholePhrase(item.artist, query);
  const fullPhraseInTitle = containsWholePhrase(item.title, query);
  const fullPhraseCombined = containsWholePhrase(combined, query);

  // Reject results that don't match the query well enough
  if (qTokens.length >= 2 && exactWordHits === 0) return -150;
  if (qTokens.length >= 2 && coverage < 0.6 && !fullPhraseCombined) return -120;
  if (qTokens.length === 1 && exactWordHits === 0 && !fullPhraseCombined) return -120;

  let score = coverage * 120;
  if (fullPhraseInArtist) score += 85;
  if (fullPhraseInTitle) score += 70;
  else if (fullPhraseCombined) score += 50;
  if (aNorm === qNorm || tNorm === qNorm) score += 60;

  // Prefer verified full tracks without blindly forcing JioSaavn above an exact YouTube match
  if (item.sourceApp === 'YouTube') score += 32;
  if (item.sourceApp === 'Estudio 320k') score += fullPhraseInArtist || (fullPhraseInTitle && coverage >= 0.99) ? 38 : 10;
  if (item.sourceApp === 'Audius') score += 12;
  if (item.sourceApp === 'Internet Archive') score += 8;

  // Mild penalty for DJ/sped/cover titles if not requested
  if (/\b(cover|sped up|slowed|karaoke|instrumental|type beat|remix dj|parody|1 hour|1 hora)\b/i.test(tNorm) &&
      !/\b(cover|sped up|slowed|karaoke|instrumental|type beat|remix|parody)\b/i.test(qNorm)) {
    score -= 90;
  }
  return score;
}

/**
 * Checks whether a JioSaavn result genuinely belongs to the query (blocks "Karol" -> "Neem Karoli Baba",
 * "Bad Bunny" -> Punjabi "Bad Bunny" by Arbaz, etc.).
 */
function isReliableStudioMatch(
  item: { title: string; artist: string; album?: string; language?: string },
  query: string
): boolean {
  if (isIndianNoise(`${item.title} ${item.artist} ${item.album || ''}`, item.language, query)) {
    return false;
  }
  if (isNonOriginalTrack(item.title, query)) return false;
  const qNorm = normalizeSearchText(query);
  if (!qNorm) return false;
  const qTokens = tokenizeSearchText(query);
  const fullArtistMatch = containsWholePhrase(item.artist, query);
  const fullTitleMatch = containsWholePhrase(item.title, query);
  if (fullArtistMatch) return true;

  const combined = `${normalizeSearchText(item.title)} ${normalizeSearchText(item.artist)}`;
  const combinedWords = new Set(combined.split(/\s+/).filter(Boolean));
  if (qTokens.length >= 2) {
    // Require ALL meaningful query tokens to appear as whole words (prevents partial homonym noise!)
    const hits = qTokens.filter((tok) => combinedWords.has(tok)).length;
    if (hits < qTokens.length) return false;
    // Also reject when the song is literally titled the artist name by a random unknown artist
    if (normalizeSearchText(item.title) === qNorm && !fullArtistMatch) return false;
    return true;
  }
  return fullTitleMatch && !/\b(cover|remix dj|type beat)\b/i.test(item.title);
}

let backendAvailableCache: boolean | null = null;
let lastBackendCheckMs = 0;

export async function isBackendAvailable(): Promise<boolean> {
  if (isLocalWebviewWithoutBackend()) return false;
  const now = Date.now();
  if (backendAvailableCache !== null && now - lastBackendCheckMs < 15000) {
    return backendAvailableCache;
  }
  try {
    const resp = await fetchWithTimeout('/api/health', {}, 2200);
    backendAvailableCache = resp.ok;
  } catch {
    backendAvailableCache = false;
  }
  lastBackendCheckMs = now;
  return backendAvailableCache;
}

function decodeHtmlEntities(str: string): string {
  return (str || '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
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

/**
 * Queries two verified live CORS-open JioSaavn mirrors for FULL 320 kbps songs.
 * Mirror 1: jiosaavn-api-privatecvc2.vercel.app (.link schema)
 * Mirror 2: saavn.sumit.co (.url schema)
 */
function pickBestSaavnAudio(dls?: Array<{ link?: string; url?: string; quality?: string }>): string {
  if (!Array.isArray(dls) || dls.length === 0) return '';
  const normalize = (u: string) =>
    u.trim().replace(/^http:\/\/([^\s/]*saavncdn\.com)/i, 'https://$1');
  const candidates = dls
    .map((d) => ({
      url: normalize(d?.url || d?.link || ''),
      kbps: parseInt(String(d?.quality || '').replace(/\D+/g, ''), 10) || 0,
    }))
    .filter((c) => /^https?:\/\//i.test(c.url));
  if (candidates.length === 0) return '';
  candidates.sort((a, b) => b.kbps - a.kbps);
  return candidates[0].url;
}

async function searchStudioFullClient(q: string): Promise<MultiSourceResult[]> {
  const results: MultiSourceResult[] = [];
  const seen = new Set<string>();

  const parseAndPush = (
    id: string,
    title: string,
    artist: string,
    album: string,
    duration: number,
    coverUrl: string,
    audioUrl: string,
    pageUrl?: string,
    language?: string
  ) => {
    if (!audioUrl) return;
    const cleanTitle = decodeHtmlEntities(title);
    const cleanArtist = decodeHtmlEntities(artist);
    const cleanAlbum = decodeHtmlEntities(album || 'Estudio 320 kbps');
    if (!isReliableStudioMatch({ title: cleanTitle, artist: cleanArtist, album: cleanAlbum, language }, q)) {
      return;
    }
    const key = `${cleanTitle.toLowerCase()}-${cleanArtist.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      id: `studio-${id}`,
      sourceApp: 'Estudio 320k',
      versionLabel: album ? `Álbum · ${cleanAlbum}` : 'Versión Original Completa',
      title: cleanTitle,
      artist: cleanArtist,
      album: cleanAlbum,
      duration: Number(duration) || 0,
      coverUrl,
      hasVideo: false,
      isFullTrack: true,
      audioStreamUrl: audioUrl,
      externalPageUrl: pageUrl,
      downloadableDirect: true,
      maxQualityLabel: 'MP3 / M4A 320 kbps',
    });
  };

  await Promise.all([
    // Mirror 1
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=15`,
          { credentials: 'omit' },
          7500
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id: string;
              name?: string;
              duration?: string | number;
              primaryArtists?: string;
              language?: string;
              album?: { name?: string };
              image?: Array<{ link?: string; url?: string }>;
              downloadUrl?: Array<{ link?: string; url?: string }>;
              url?: string;
            }>;
          };
        };
        for (const s of data.data?.results || []) {
          const bestAudio = pickBestSaavnAudio(s.downloadUrl);
          const imgs = s.image || [];
          const bestImg = imgs[imgs.length - 1];
          const bestCover = bestImg?.link || bestImg?.url || '';
          parseAndPush(
            s.id,
            s.name || q,
            s.primaryArtists || 'Artista',
            s.album?.name || '',
            Number(s.duration) || 0,
            bestCover,
            bestAudio,
            s.url,
            s.language
          );
        }
      } catch {
        // ignore mirror failure
      }
    })(),
    // Mirror 2
    (async () => {
      try {
        const resp = await fetchWithTimeout(
          `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=15`,
          { credentials: 'omit' },
          7500
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id: string;
              name?: string;
              duration?: string | number;
              language?: string;
              artists?: { primary?: Array<{ name?: string }> };
              album?: { name?: string };
              image?: Array<{ url?: string; link?: string }>;
              downloadUrl?: Array<{ url?: string; link?: string }>;
              url?: string;
            }>;
          };
        };
        for (const s of data.data?.results || []) {
          const bestAudio = pickBestSaavnAudio(s.downloadUrl);
          const imgs = s.image || [];
          const bestImg = imgs[imgs.length - 1];
          const bestCover = bestImg?.url || bestImg?.link || '';
          const artistNames = (s.artists?.primary || []).map((a) => a.name).filter(Boolean).join(', ');
          parseAndPush(
            s.id,
            s.name || q,
            artistNames || 'Artista',
            s.album?.name || '',
            Number(s.duration) || 0,
            bestCover,
            bestAudio,
            s.url,
            s.language
          );
        }
      } catch {
        // ignore mirror failure
      }
    })(),
  ]);

  return results;
}

async function searchYoutubeViaPipedClient(q: string): Promise<MultiSourceResult[]> {
  // 1. Inside Android APK: query YouTube directly from the phone's own IP (100% full songs & videos, zero CORS!)
  const nativeItems = await nativeSearchYoutube(q, 12);
  if (nativeItems.length > 0) {
    return nativeItems.map((v) => ({
      id: `yt-${v.videoId}`,
      sourceApp: 'YouTube' as const,
      versionLabel: classifyYoutubeVersion(v.title || ''),
      title: v.title || q,
      artist: v.artist || 'YouTube',
      album: 'YouTube · Completo',
      duration: v.duration && v.duration > 0 ? v.duration : 0,
      coverUrl: v.coverUrl || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      hasVideo: true,
      isFullTrack: true,
      youtubeId: v.videoId,
      externalPageUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
      downloadableDirect: true,
      maxQualityLabel: 'MP4 HD / M4A Original',
    }));
  }

  // 2. Fallback to public Piped mirrors
  const instances = [
    'https://api.piped.private.coffee',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://pipedapi.reallyaweso.me',
  ];
  for (const base of instances) {
    try {
      const resp = await fetchWithTimeout(
        `${base}/search?q=${encodeURIComponent(q)}&filter=videos`,
        {},
        6500
      );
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
          coverUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          hasVideo: true,
          isFullTrack: true,
          youtubeId: videoId,
          externalPageUrl: `https://www.youtube.com/watch?v=${videoId}`,
          downloadableDirect: true,
          maxQualityLabel: 'MP4 HD / M4A Original',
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
    const resp = await fetchWithTimeout(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=Sonora`,
      {},
      6500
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
      fetchWithTimeout(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=6`, {}, 6500),
      fetchWithTimeout(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicVideo&limit=5`, {}, 6500),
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
          versionLabel: 'Videoclip (Avance 30s)',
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
          maxQualityLabel: 'MP4 HD (30s)',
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
          versionLabel: 'Avance oficial 30s (M4A)',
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
          maxQualityLabel: 'M4A (30s)',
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
    )}&fl[]=identifier,title,creator,mediatype&rows=6&page=1&output=json`;
    const resp = await fetchWithTimeout(apiUrl, {}, 6500);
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
          const metaResp = await fetchWithTimeout(`https://archive.org/metadata/${doc.identifier}`, {}, 4500);
          if (!metaResp.ok) return null;
          const meta = (await metaResp.json()) as {
            files?: Array<{ name: string; length?: string; private?: string | boolean }>;
          };
          const files = (meta.files || []).filter(
            (f) => f && f.private !== 'true' && f.private !== true
          );
          const videoFile = files.find((f) => /\.(mp4|webm)$/i.test(f.name));
          const audioFile = files.find((f) => /\.(mp3|ogg|flac|m4a|wav)$/i.test(f.name));
          const chosen = videoFile || audioFile;
          if (!chosen) return null;
          const fileUrl = `https://archive.org/download/${doc.identifier}/${encodeURIComponent(chosen.name)}`;
          return {
            id: `archive-${doc.identifier}`,
            sourceApp: 'Internet Archive',
            versionLabel: videoFile ? 'Video Completo Libre' : 'Audio Completo Libre',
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
            maxQualityLabel: videoFile ? 'MP4 Completo' : 'MP3 / FLAC Completo',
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

  if (await isBackendAvailable()) {
    try {
      const resp = await fetchWithTimeout(
        `/api/search-music?q=${encodeURIComponent(clean)}&source=${encodeURIComponent(source)}`,
        {},
        12000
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
  if (s === 'all' || s === 'archive') tasks.push(searchArchiveClient(clean));
  // Never include 30-second Apple Music / Deezer preview clips in search results!

  const batches = await Promise.all(tasks);
  const scored = batches
    .flat()
    .filter((item) => isStrictFullOriginal(item, clean))
    .map((item) => ({ item, score: scoreSearchRelevance(item, clean) }))
    .filter(({ score }) => score > -100);

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.item);
}

export interface FullMediaResolution {
  directYoutube: boolean;
  audioUrl?: string | null;
  videoUrl?: string | null;
  userAgent?: string;
  isFullTrack: boolean;
  duration?: number;
  resolvedSource?: string;
  alternatives: MultiSourceResult[];
}

function getPrimaryArtist(artist: string): string {
  return (artist || '')
    .replace(/\s*(vevo|official|music|topic)\s*$/i, '')
    .split(/\s*(?:&|,|\/|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b)\s*/i)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTrackQuery(title: string, artist: string): string {
  const cleanedTitle = (title || '')
    .replace(/\|.*$/, '')
    .replace(/\((official|video|audio|lyrics?|letra|hd|4k|en vivo|live|remastered|visualizer|feat\.?[^)]*|ft\.?[^)]*)[^)]*\)/gi, '')
    .replace(/\[(official|video|audio|lyrics?|letra|hd|4k|visualizer|feat\.?[^\]]*|ft\.?[^\]]*)[^\]]*\]/gi, '')
    .replace(/[-–—|&]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const primaryArtist = getPrimaryArtist(artist);
  if (primaryArtist && !cleanedTitle.toLowerCase().includes(primaryArtist.toLowerCase())) {
    return `${cleanedTitle} ${primaryArtist}`.trim();
  }
  return cleanedTitle || primaryArtist;
}

function extractCoreTitleFromYoutube(rawTitle: string): string {
  return (rawTitle || '')
    .replace(/\((official|video|audio|lyrics?|letra|hd|4k|en vivo|live|remastered|visualizer|mv|feat\.?[^)]*|ft\.?[^)]*)[^)]*\)/gi, '')
    .replace(/\[(official|video|audio|lyrics?|letra|hd|4k|visualizer|mv|feat\.?[^\]]*|ft\.?[^\]]*)[^\]]*\]/gi, '')
    .replace(/\|.*$/, '')
    .trim();
}

export function isAccurateSongMatch(
  item: MultiSourceResult,
  targetTitle: string,
  targetArtist: string,
  expectedDuration?: number
): boolean {
  const cleanedTarget = extractCoreTitleFromYoutube(targetTitle);
  const targetQuery = `${cleanedTarget} ${targetArtist}`.trim();
  if (isIndianNoise(`${item.title} ${item.artist} ${item.album || ''}`, undefined, targetQuery)) {
    return false;
  }

  // If YouTube title is "Artist - Song", split so we match the song title words against candidate title
  let effectiveTitle = cleanedTarget;
  let effectiveArtist = getPrimaryArtist(targetArtist);
  const dashSplit = cleanedTarget.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const left = dashSplit[0].trim();
    const right = dashSplit.slice(1).join(' ').trim();
    const leftNorm = normalizeSearchText(left);
    const artistNorm = normalizeSearchText(effectiveArtist);
    if (artistNorm && (leftNorm.includes(artistNorm) || artistNorm.includes(leftNorm))) {
      effectiveTitle = right;
    } else if (artistNorm && normalizeSearchText(right).includes(artistNorm)) {
      effectiveTitle = left;
    } else {
      effectiveTitle = right;
      if (!effectiveArtist) effectiveArtist = left;
    }
  }

  const titleTokens = tokenizeSearchText(effectiveTitle);
  const artistTokens = tokenizeSearchText(effectiveArtist);
  const candTitleNorm = normalizeSearchText(item.title);
  const candArtistNorm = normalizeSearchText(item.artist);
  const candAll = `${candTitleNorm} ${candArtistNorm}`;
  const candTitleWords = new Set(candTitleNorm.split(/\s+/).filter(Boolean));
  const candAllWords = new Set(candAll.split(/\s+/).filter(Boolean));

  // Require matching title tokens inside the candidate TITLE (not just artist!)
  if (titleTokens.length === 0) return false;
  const titleHits = titleTokens.filter((w) => candTitleWords.has(w) || (w.length >= 5 && candTitleNorm.includes(w))).length;
  const titleCoverage = titleHits / titleTokens.length;
  if (titleTokens.length === 1 && titleHits === 0) return false;
  if (titleTokens.length === 2 && titleHits < 2) return false;
  if (titleTokens.length >= 3 && titleCoverage < 0.7) return false;

  // Require artist match when artist is meaningful (not generic "YouTube" / "7clouds")
  const genericArtist = /^(youtube|music|official|topic|vevo|7clouds|lyrics?)$/i.test(effectiveArtist);
  if (artistTokens.length > 0 && !genericArtist) {
    const artistHits = artistTokens.filter((w) => candAllWords.has(w) || (w.length >= 4 && candAll.includes(w))).length;
    const exactFullTitle = candTitleNorm === normalizeSearchText(effectiveTitle);
    if (artistHits === 0 && !exactFullTitle) return false;
  }

  // Reject wildly different lengths (e.g., 3-minute song vs 10-minute mix)
  if (expectedDuration && expectedDuration > 60 && item.duration > 35) {
    if (Math.abs(item.duration - expectedDuration) > 65) return false;
  }

  // Reject covers/karaoke/type beats unless explicitly in target title
  if (isNonOriginalTrack(item.title, targetTitle)) return false;

  return true;
}

function countWordMatches(item: MultiSourceResult, targetTitle: string, targetArtist: string): number {
  const hay = normalizeSearchText(`${item.title} ${item.artist}`);
  const hayWords = new Set(hay.split(/\s+/).filter(Boolean));
  const titleWords = tokenizeSearchText(extractCoreTitleFromYoutube(targetTitle));
  const artistWords = tokenizeSearchText(targetArtist);
  let matches = 0;
  for (const w of titleWords) {
    if (hayWords.has(w)) matches += 2;
  }
  for (const w of artistWords) {
    if (hayWords.has(w)) matches += 1;
  }
  return matches;
}

function scoreCandidate(
  item: MultiSourceResult,
  targetTitle: string,
  targetArtist: string,
  expectedDuration?: number
): number {
  if (!isAccurateSongMatch(item, targetTitle, targetArtist, expectedDuration)) return -250;

  const matchWeight = countWordMatches(item, targetTitle, targetArtist);
  let score = matchWeight * 16;
  if (item.isFullTrack) score += 100;
  if (item.sourceApp === 'Estudio 320k') score += 35;
  if (item.sourceApp === 'YouTube') score += 30;
  if (item.sourceApp === 'Audius') score += 15;
  if (item.sourceApp === 'Internet Archive') score += 10;

  const tLower = item.title.toLowerCase();
  if (item.duration > 0 && item.duration <= 45) score -= 90;
  if (expectedDuration && expectedDuration > 60 && item.duration > 0) {
    const diff = Math.abs(item.duration - expectedDuration);
    if (diff <= 10) score += 45;
    else if (diff <= 30) score += 22;
    else if (diff > 60) score -= 40;
  }
  if (/cover|karaoke|tutorial|reaction|parody|1 hour|loop/i.test(tLower)) {
    if (!/cover|karaoke|tutorial|reaction|parody|1 hour|loop/i.test(targetTitle)) {
      score -= 80;
    }
  }
  return score;
}

export async function resolveYoutubeSmart(
  videoId: string,
  title: string,
  artist: string
): Promise<FullMediaResolution> {
  // 1. Inside Android APK: try native Java YouTube extractor FIRST from the phone's own IP!
  //    Returns real full-length direct MP4 video + M4A audio URLs with matching User-Agent.
  if (videoId) {
    const nativeRes = await nativeResolveYoutube(videoId);
    if (nativeRes && (nativeRes.audioUrl || nativeRes.videoUrl)) {
      return {
        directYoutube: true,
        audioUrl: nativeRes.audioUrl || null,
        videoUrl: nativeRes.videoUrl || null,
        userAgent: nativeRes.userAgent,
        isFullTrack: true,
        duration: nativeRes.duration || undefined,
        resolvedSource: 'YouTube Directo',
        alternatives: [],
      };
    }
  }

  // 2. Web / Dev backend
  if (await isBackendAvailable()) {
    try {
      const resp = await fetchWithTimeout(
        '/api/resolve-youtube',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId, title, artist }),
        },
        14000
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data.directYoutube && (data.audioUrl || data.videoUrl)) {
          return {
            directYoutube: true,
            audioUrl: data.audioUrl || null,
            videoUrl: data.videoUrl || null,
            userAgent: data.userAgent,
            isFullTrack: true,
            resolvedSource: 'YouTube Directo',
            alternatives: [],
          };
        }
        const alts: MultiSourceResult[] = Array.isArray(data.alternatives) ? data.alternatives : [];
        if (alts.length > 0) {
          return {
            directYoutube: false,
            audioUrl: null,
            videoUrl: null,
            isFullTrack: alts.some((a) => a.isFullTrack),
            alternatives: alts,
          };
        }
      }
    } catch {
      // Fall through to Piped streams & full-track search
    }
  }

  // 2.5. Direct public Piped /streams/<videoId> extractor (works in browser & APK with CORS *)
  if (videoId) {
    const pipedMirrors = [
      'https://api.piped.private.coffee',
      'https://pipedapi.kavin.rocks',
      'https://pipedapi.reallyaweso.me',
    ];
    for (const base of pipedMirrors) {
      try {
        const resp = await fetchWithTimeout(
          `${base}/streams/${encodeURIComponent(videoId)}`,
          { credentials: 'omit' },
          5500
        );
        if (!resp.ok) continue;
        const data = (await resp.json()) as {
          duration?: number;
          hls?: string;
          audioStreams?: Array<{ url?: string; mimeType?: string; bitrate?: number }>;
          videoStreams?: Array<{ url?: string; mimeType?: string; quality?: string; videoOnly?: boolean }>;
        };
        const audioStreams = (data.audioStreams || []).filter((s) => s && s.url && /^https?:\/\//i.test(s.url));
        audioStreams.sort((a, b) => {
          const aMp4 = (a.mimeType || '').includes('mp4') ? 50000 : 0;
          const bMp4 = (b.mimeType || '').includes('mp4') ? 50000 : 0;
          return (b.bitrate || 0) + bMp4 - ((a.bitrate || 0) + aMp4);
        });
        const muxedVideos = (data.videoStreams || []).filter(
          (v) => v && v.url && /^https?:\/\//i.test(v.url) && !v.videoOnly && (v.mimeType || '').includes('mp4')
        );
        muxedVideos.sort((a, b) => {
          const ah = parseInt(String(a.quality || '').replace(/\D+/g, ''), 10) || 0;
          const bh = parseInt(String(b.quality || '').replace(/\D+/g, ''), 10) || 0;
          return bh - ah;
        });
        const hlsUrl = data.hls && /^https?:\/\//i.test(data.hls) ? data.hls : null;
        const videoUrl = muxedVideos[0]?.url || hlsUrl || null;
        const audioUrl = audioStreams[0]?.url || videoUrl || null;
        if (audioUrl || videoUrl) {
          return {
            directYoutube: true,
            audioUrl,
            videoUrl,
            isFullTrack: true,
            duration: data.duration && data.duration > 0 ? data.duration : undefined,
            resolvedSource: 'YouTube Directo',
            alternatives: [],
          };
        }
      } catch {
        continue;
      }
    }
  }

  // 3. Fallback: search FULL-LENGTH Studio 320k (two mirrors), YouTube, Audius & Internet Archive
  // Strictly NEVER fall back to 30-second previews!
  const fullQuery = cleanTrackQuery(title, artist);
  const titleOnlyQuery = cleanTrackQuery(title, '');

  const [studio, ytSearch, audius, archive] = await Promise.all([
    searchStudioFullClient(fullQuery),
    searchYoutubeViaPipedClient(fullQuery),
    searchAudiusClient(fullQuery),
    searchArchiveClient(fullQuery),
  ]);

  let fullTracks = [...studio, ...ytSearch, ...audius, ...archive].filter((item) =>
    isStrictFullOriginal(item, fullQuery)
  );
  const hasStudioMatch = fullTracks.some(
    (item) => item.sourceApp === 'Estudio 320k' && Boolean(item.audioStreamUrl) && countWordMatches(item, title, artist) >= 2
  );
  if ((!hasStudioMatch || fullTracks.length === 0) && titleOnlyQuery && titleOnlyQuery !== fullQuery) {
    const [s2, y2, a2, ar2] = await Promise.all([
      searchStudioFullClient(titleOnlyQuery),
      fullTracks.length === 0 ? searchYoutubeViaPipedClient(titleOnlyQuery) : Promise.resolve([]),
      fullTracks.length === 0 ? searchAudiusClient(titleOnlyQuery) : Promise.resolve([]),
      fullTracks.length === 0 ? searchArchiveClient(titleOnlyQuery) : Promise.resolve([]),
    ]);
    const merged = [...fullTracks, ...s2, ...y2, ...a2, ...ar2].filter((item) =>
      isStrictFullOriginal(item, titleOnlyQuery)
    );
    const seenIds = new Set<string>();
    fullTracks = merged.filter((m) => {
      if (seenIds.has(m.id)) return false;
      seenIds.add(m.id);
      return true;
    });
  }

  // Filter strictly to ACCURATE matches of the requested song (never return a different song!)
  fullTracks = fullTracks.filter((item) => isAccurateSongMatch(item, title, artist));
  fullTracks.sort((a, b) => scoreCandidate(b, title, artist) - scoreCandidate(a, title, artist));

  const alternatives = fullTracks.slice(0, 12);
  return {
    directYoutube: false,
    audioUrl: null,
    videoUrl: null,
    isFullTrack: alternatives.length > 0,
    alternatives,
  };
}

/**
 * Guarantees we try our absolute hardest to find a FULL-LENGTH audio or video stream
 * for ANY track (YouTube, Apple Music 30s preview, Deezer 30s preview, album tracks, etc.).
 */
export async function resolveFullMediaForTrack(opts: {
  youtubeId?: string;
  title: string;
  artist: string;
  sourceUrl?: string;
  mode: 'audio' | 'video';
  expectedDuration?: number;
  excludeUrls?: string[];
  allowAnyFallback?: boolean;
}): Promise<{
  url: string;
  userAgent?: string;
  isFullTrack: boolean;
  resolvedSource?: string;
  duration?: number;
  alternatives: MultiSourceResult[];
}> {
  const { youtubeId, title, artist, sourceUrl, mode, expectedDuration, excludeUrls = [], allowAnyFallback = false } = opts;

  const unwrapProxy = (u?: string | null) => {
    if (!u) return '';
    if (u.startsWith('/api/proxy?url=')) {
      try {
        return decodeURIComponent(u.replace('/api/proxy?url=', ''));
      } catch {
        return u;
      }
    }
    return u;
  };
  const excludedSet = new Set<string>();
  for (const raw of excludeUrls) {
    if (!raw) continue;
    excludedSet.add(raw.trim());
    const unwrapped = unwrapProxy(raw.trim());
    if (unwrapped) excludedSet.add(unwrapped);
  }
  const isExcluded = (u?: string | null) => {
    if (!u) return true;
    const trimmed = u.trim();
    return excludedSet.has(trimmed) || excludedSet.has(unwrapProxy(trimmed));
  };

  // 1. Direct YouTube videoId extraction
  if (youtubeId) {
    const ytRes = await resolveYoutubeSmart(youtubeId, title, artist);
    const ytDirect = mode === 'video' ? ytRes.videoUrl || ytRes.audioUrl : ytRes.audioUrl || ytRes.videoUrl;
    if (ytRes.directYoutube && ytDirect && !isExcluded(ytDirect)) {
      return {
        url: ytDirect,
        userAgent: ytRes.userAgent,
        isFullTrack: true,
        resolvedSource: 'YouTube Directo',
        duration: ytRes.duration,
        alternatives: [],
      };
    }
    // Check if alternatives contain an ACCURATE direct full-length match not previously excluded
    const directFull = ytRes.alternatives.find((a) => {
      const candidateUrl = mode === 'video' ? a.videoStreamUrl || a.audioStreamUrl : a.audioStreamUrl;
      return (
        a.isFullTrack &&
        Boolean(candidateUrl) &&
        !isExcluded(candidateUrl) &&
        isAccurateSongMatch(a, title, artist, expectedDuration) &&
        (mode !== 'video' || a.hasVideo || Boolean(a.audioStreamUrl))
      );
    });
    if (directFull) {
      return {
        url: (mode === 'video' ? directFull.videoStreamUrl || directFull.audioStreamUrl : directFull.audioStreamUrl) || '',
        isFullTrack: true,
        resolvedSource: directFull.sourceApp,
        duration: directFull.duration,
        alternatives: ytRes.alternatives,
      };
    }
    // Try resolving the top ACCURATE alternative YouTube videoId if different
    const altYt = ytRes.alternatives.find(
      (a) => a.youtubeId && a.youtubeId !== youtubeId && isAccurateSongMatch(a, title, artist, expectedDuration)
    );
    if (altYt?.youtubeId) {
      const altDirect = await nativeResolveYoutube(altYt.youtubeId);
      const picked = mode === 'video' ? altDirect?.videoUrl || altDirect?.audioUrl : altDirect?.audioUrl || altDirect?.videoUrl;
      if (picked && !isExcluded(picked)) {
        return {
          url: picked,
          userAgent: altDirect?.userAgent,
          isFullTrack: true,
          resolvedSource: 'YouTube Alternativo',
          duration: altDirect?.duration,
          alternatives: ytRes.alternatives,
        };
      }
    }
  }

  // 2. Backend unified full-track resolver (for Web preview)
  if (await isBackendAvailable()) {
    try {
      const resp = await fetchWithTimeout(
        '/api/resolve-full-track',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, artist, mode, expectedDuration, youtubeId, excludeUrls }),
        },
        14000
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data?.url && (data?.isFullTrack || allowAnyFallback) && !isExcluded(data.url)) {
          return {
            url: data.url,
            userAgent: data.userAgent,
            isFullTrack: Boolean(data.isFullTrack),
            resolvedSource: data.resolvedSource,
            duration: data.duration,
            alternatives: Array.isArray(data.alternatives) ? data.alternatives : [],
          };
        }
        // If the backend's primary url already failed, check its alternatives immediately
        if (Array.isArray(data?.alternatives)) {
          const altPick = (data.alternatives as MultiSourceResult[]).find((a) => {
            const candidateUrl = mode === 'video' ? a.videoStreamUrl || a.audioStreamUrl : a.audioStreamUrl;
            return a.isFullTrack && Boolean(candidateUrl) && !isPreviewUrl(candidateUrl) && !isExcluded(candidateUrl);
          });
          if (altPick) {
            const pickedUrl = (mode === 'video' ? altPick.videoStreamUrl || altPick.audioStreamUrl : altPick.audioStreamUrl) || '';
            return {
              url: pickedUrl,
              isFullTrack: true,
              resolvedSource: altPick.sourceApp,
              duration: altPick.duration,
              alternatives: data.alternatives,
            };
          }
        }
      }
    } catch {
      // fall through to client-side multi-source upgrade
    }
  }

  // 3. Multi-source full-track search (Native YouTube Search + Studio 320k 2 mirrors + Audius + Archive)
  const fullQuery = cleanTrackQuery(title, artist);
  const shortQuery = cleanTrackQuery(title, '');
  const [ytList, studioList, audiusList, archiveList] = await Promise.all([
    searchYoutubeViaPipedClient(fullQuery),
    searchStudioFullClient(fullQuery),
    searchAudiusClient(fullQuery),
    searchArchiveClient(fullQuery),
  ]);

  let pool = [...studioList, ...ytList, ...audiusList, ...archiveList];
  const hasGoodStudioAudio = pool.some(
    (c) =>
      c.sourceApp === 'Estudio 320k' &&
      c.isFullTrack &&
      Boolean(c.audioStreamUrl) &&
      !isExcluded(c.audioStreamUrl) &&
      countWordMatches(c, title, artist) >= 2
  );
  if ((!hasGoodStudioAudio || pool.length === 0) && shortQuery && shortQuery !== fullQuery) {
    const [s2, y2, a2, ar2] = await Promise.all([
      searchStudioFullClient(shortQuery),
      pool.length === 0 ? searchYoutubeViaPipedClient(shortQuery) : Promise.resolve([]),
      pool.length === 0 ? searchAudiusClient(shortQuery) : Promise.resolve([]),
      pool.length === 0 ? searchArchiveClient(shortQuery) : Promise.resolve([]),
    ]);
    const seenIds = new Set(pool.map((p) => p.id));
    for (const item of [...s2, ...y2, ...a2, ...ar2]) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        pool.push(item);
      }
    }
  }

  // Strictly keep only ACCURATE matches of the requested song so a wrong song can NEVER be downloaded!
  pool = pool.filter((item) => isAccurateSongMatch(item, title, artist, expectedDuration));
  pool.sort((a, b) => scoreCandidate(b, title, artist, expectedDuration) - scoreCandidate(a, title, artist, expectedDuration));

  // If video requested, try matching YouTube video candidates first so user gets FULL video (not just audio!)
  if (mode === 'video') {
    for (const candidate of pool.filter((c) => c.hasVideo && c.isFullTrack).slice(0, 4)) {
      if (candidate.videoStreamUrl && !isPreviewUrl(candidate.videoStreamUrl) && !isExcluded(candidate.videoStreamUrl)) {
        return {
          url: candidate.videoStreamUrl,
          isFullTrack: true,
          resolvedSource: candidate.sourceApp,
          duration: candidate.duration,
          alternatives: pool.slice(0, 10),
        };
      }
      if (candidate.youtubeId) {
        const res = await nativeResolveYoutube(candidate.youtubeId);
        if (res?.videoUrl && !isExcluded(res.videoUrl)) {
          return {
            url: res.videoUrl,
            userAgent: res.userAgent,
            isFullTrack: true,
            resolvedSource: 'YouTube Video Completo',
            duration: res.duration || candidate.duration,
            alternatives: pool.slice(0, 10),
          };
        }
      }
    }
  }

  // Prefer verified reliable direct audio (Estudio 320k / saavncdn first, then others) excluding failed URLs
  const directAudioCandidates = pool.filter(
    (c) =>
      c.isFullTrack &&
      c.audioStreamUrl &&
      !isPreviewUrl(c.audioStreamUrl) &&
      !isExcluded(c.audioStreamUrl)
  );
  if (directAudioCandidates.length > 0) {
    const preferred =
      directAudioCandidates.find((c) => /saavncdn\.com/i.test(c.audioStreamUrl || '')) ||
      directAudioCandidates[0];
    return {
      url: preferred.audioStreamUrl!,
      isFullTrack: true,
      resolvedSource: preferred.sourceApp,
      duration: preferred.duration,
      alternatives: pool.slice(0, 10),
    };
  }

  // Next, try resolving top 5 ACCURATE YouTube matches natively on the phone!
  for (const ytCand of pool.filter((c) => c.youtubeId).slice(0, 5)) {
    const res = await nativeResolveYoutube(ytCand.youtubeId!);
    const picked = mode === 'video' ? res?.videoUrl || res?.audioUrl : res?.audioUrl || res?.videoUrl;
    if (picked && !isExcluded(picked)) {
      return {
        url: picked,
        userAgent: res?.userAgent,
        isFullTrack: true,
        resolvedSource: 'YouTube Completo',
        duration: res?.duration || ytCand.duration,
        alternatives: pool.slice(0, 10),
      };
    }
  }

  // Last resort: only the original URL if provided and not excluded (NEVER swap for an unrelated song!)
  const safeOriginal =
    sourceUrl &&
    !isExcluded(sourceUrl) &&
    (allowAnyFallback || (!isPreviewUrl(sourceUrl) && (!expectedDuration || expectedDuration > 35)))
      ? sourceUrl
      : '';
  return {
    url: safeOriginal,
    isFullTrack: Boolean(safeOriginal && !isPreviewUrl(safeOriginal)),
    resolvedSource: undefined,
    alternatives: pool.slice(0, 10),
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
    const resp = await fetchWithTimeout(
      '/api/probe',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean }),
      },
      10000
    );
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error || 'No se pudo analizar el enlace.');
    return data as ClientProbeResult;
  }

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
      const oembed = await fetchWithTimeout(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`,
        {},
        5000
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
