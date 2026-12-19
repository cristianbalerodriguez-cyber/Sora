import { fetchWithTimeout } from './nativeAndroid';
import { isBackendAvailable } from './clientMediaApi';

export interface AiSongSuggestion {
  title: string;
  artist: string;
  reason: string;
  searchQuery: string;
}

export interface AiDiscoverResponse {
  summary: string;
  suggestions: AiSongSuggestion[];
}

export interface AiAudioIdentifyResponse {
  identified: boolean;
  title: string;
  artist: string;
  album?: string;
  confidence: string;
  lyricsHeard: string;
  searchQuery: string;
  alternatives: Array<{
    title: string;
    artist: string;
    searchQuery: string;
  }>;
}

export interface AiMixResponse {
  mixTitle: string;
  description: string;
  tracks: AiSongSuggestion[];
}

async function postAiJson<T>(endpoint: string, payload: unknown, timeoutMs = 28000): Promise<T> {
  const hasServer = await isBackendAvailable();
  if (!hasServer) {
    throw new Error(
      'El modo IA y el reconocimiento de audio necesitan conexión al servidor Sonora. La búsqueda normal multi-app y tus descargas siguen funcionando directo.'
    );
  }
  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    timeoutMs
  );
  let data: unknown = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }
  if (!resp.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Error del servidor IA (HTTP ${resp.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function aiDiscoverSongs(
  prompt: string,
  likedSongs: Array<{ title: string; artist: string }> = []
): Promise<AiDiscoverResponse> {
  return postAiJson<AiDiscoverResponse>('/api/ai/discover-songs', { prompt, likedSongs });
}

export async function aiIdentifyAudio(
  audioBase64: string,
  mimeType: string,
  hint?: string
): Promise<AiAudioIdentifyResponse> {
  return postAiJson<AiAudioIdentifyResponse>(
    '/api/ai/identify-audio',
    { audioBase64, mimeType, hint },
    35000
  );
}

export async function aiGenerateMix(
  likedTracks: Array<{ title: string; artist: string; genre?: string }>,
  mood: string,
  prompt?: string
): Promise<AiMixResponse> {
  return postAiJson<AiMixResponse>('/api/ai/generate-mix', { likedTracks, mood, prompt }, 30000);
}
