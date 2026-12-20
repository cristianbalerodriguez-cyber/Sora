import express from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import dns from 'dns/promises';
import net from 'net';
import yts from 'yt-search';
import { Innertube, UniversalCache } from 'youtubei.js';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const geminiAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VAULT_DIR = path.resolve(__dirname, 'sonora_vault');
const VAULT_MANIFEST = path.join(VAULT_DIR, 'vault_manifest.json');

interface VaultEntry {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  duration: number;
  hasVideo: boolean;
  format: string;
  quality: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sourceApp: string;
  isFullTrack: boolean;
  addedAt: number;
}

function ensureVault(): void {
  if (!fs.existsSync(VAULT_DIR)) {
    fs.mkdirSync(VAULT_DIR, { recursive: true });
  }
  if (!fs.existsSync(VAULT_MANIFEST)) {
    fs.writeFileSync(
      VAULT_MANIFEST,
      JSON.stringify({ version: 1, app: 'Sonora', items: [] }, null, 2),
      'utf-8'
    );
  }
}

function readVaultItems(): VaultEntry[] {
  ensureVault();
  try {
    const raw = fs.readFileSync(VAULT_MANIFEST, 'utf-8');
    const parsed = JSON.parse(raw) as { items?: VaultEntry[] };
    const items = Array.isArray(parsed.items) ? parsed.items : [];
    // Filter out entries whose file no longer exists on disk
    return items.filter((item) => fs.existsSync(path.join(VAULT_DIR, path.basename(item.filename))));
  } catch {
    return [];
  }
}

function writeVaultItems(items: VaultEntry[]): void {
  ensureVault();
  fs.writeFileSync(
    VAULT_MANIFEST,
    JSON.stringify({ version: 1, app: 'Sonora', updatedAt: Date.now(), items }, null, 2),
    'utf-8'
  );
}

function probeDurationSeconds(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    const fp = spawn('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    let out = '';
    fp.stdout.on('data', (c) => {
      out += c.toString();
    });
    fp.on('close', () => {
      const val = parseFloat(out.trim());
      resolve(Number.isFinite(val) && val > 0 ? Math.round(val) : 0);
    });
    fp.on('error', () => resolve(0));
  });
}

function probeHasVideoStream(inputUrl: string): Promise<boolean> {
  return new Promise((resolve) => {
    const fp = spawn('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=codec_type',
      '-of',
      'csv=p=0',
      inputUrl,
    ]);
    let out = '';
    const timer = setTimeout(() => {
      if (!fp.killed) fp.kill('SIGKILL');
      resolve(false);
    }, 4500);
    fp.stdout.on('data', (c) => {
      out += c.toString();
    });
    fp.on('close', () => {
      clearTimeout(timer);
      resolve(out.trim().toLowerCase().includes('video'));
    });
    fp.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

interface SynthPreset {
  bpm: number;
  durationSec: number;
  rootHz: number;
  scaleIntervals: number[];
  progression: number[];
  warmth: number;
  style: 'lofi' | 'synth' | 'acoustic' | 'ambient' | 'house' | 'jazz';
}

const TRACK_PRESETS: Record<string, SynthPreset> = {
  'midnight-vinyl': {
    bpm: 84,
    durationSec: 46,
    rootHz: 220,
    scaleIntervals: [0, 3, 5, 7, 10, 12, 15, 19],
    progression: [0, 3, 5, 2],
    warmth: 0.72,
    style: 'lofi',
  },
  'coastal-echo': {
    bpm: 72,
    durationSec: 50,
    rootHz: 196,
    scaleIntervals: [0, 2, 4, 7, 9, 12, 14, 16],
    progression: [0, 4, 2, 5],
    warmth: 0.8,
    style: 'ambient',
  },
  'urban-tempo': {
    bpm: 92,
    durationSec: 44,
    rootHz: 174.61,
    scaleIntervals: [0, 3, 5, 7, 10, 12, 14, 17],
    progression: [0, 5, 3, 7],
    warmth: 0.65,
    style: 'lofi',
  },
  'solar-synth': {
    bpm: 118,
    durationSec: 48,
    rootHz: 164.81,
    scaleIntervals: [0, 2, 3, 7, 9, 12, 14, 19],
    progression: [0, 3, 7, 5],
    warmth: 0.6,
    style: 'synth',
  },
  'live-session': {
    bpm: 96,
    durationSec: 52,
    rootHz: 246.94,
    scaleIntervals: [0, 2, 4, 7, 9, 12, 16, 19],
    progression: [0, 4, 5, 2],
    warmth: 0.78,
    style: 'acoustic',
  },
  'cinema-stage': {
    bpm: 108,
    durationSec: 54,
    rootHz: 146.83,
    scaleIntervals: [0, 3, 5, 7, 10, 12, 15, 17],
    progression: [0, 5, 2, 7],
    warmth: 0.7,
    style: 'house',
  },
  'nordic-pulse': {
    bpm: 122,
    durationSec: 45,
    rootHz: 185.0,
    scaleIntervals: [0, 3, 7, 10, 12, 15, 19, 22],
    progression: [0, 3, 2, 7],
    warmth: 0.55,
    style: 'house',
  },
  'velvet-horizon': {
    bpm: 78,
    durationSec: 48,
    rootHz: 207.65,
    scaleIntervals: [0, 4, 7, 11, 14, 16, 19, 23],
    progression: [0, 2, 5, 4],
    warmth: 0.85,
    style: 'jazz',
  },
};

const wavCache = new Map<string, Buffer>();

function midiOffsetToHz(rootHz: number, semitones: number): number {
  return rootHz * Math.pow(2, semitones / 12);
}

function generateMusicalWav(trackId: string): Buffer {
  const cached = wavCache.get(trackId);
  if (cached) return cached;

  const preset = TRACK_PRESETS[trackId] ?? TRACK_PRESETS['midnight-vinyl'];
  const sampleRate = 22050;
  const numChannels = 2;
  const bitsPerSample = 16;
  const totalSamples = Math.floor(sampleRate * preset.durationSec);
  const dataSize = totalSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const beatDuration = 60 / preset.bpm;
  const barDuration = beatDuration * 4;
  const stepDuration = beatDuration / 2;

  let lpLeft = 0;
  let lpRight = 0;
  const alpha = 1 - preset.warmth * 0.55;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIndex = Math.floor(t / barDuration);
    const barProgress = (t % barDuration) / barDuration;
    const beatProgress = (t % beatDuration) / beatDuration;
    const stepIndex = Math.floor(t / stepDuration);
    const stepProgress = (t % stepDuration) / stepDuration;

    const chordIdx = preset.progression[barIndex % preset.progression.length];
    const rootInterval = preset.scaleIntervals[chordIdx % preset.scaleIntervals.length];
    const thirdInterval = preset.scaleIntervals[(chordIdx + 2) % preset.scaleIntervals.length];
    const fifthInterval = preset.scaleIntervals[(chordIdx + 4) % preset.scaleIntervals.length];

    const fBass = midiOffsetToHz(preset.rootHz * 0.5, rootInterval);
    const fChord1 = midiOffsetToHz(preset.rootHz, rootInterval);
    const fChord2 = midiOffsetToHz(preset.rootHz, thirdInterval);
    const fChord3 = midiOffsetToHz(preset.rootHz, fifthInterval);

    const melNoteIdx = (stepIndex * 3 + barIndex) % preset.scaleIntervals.length;
    const fMel = midiOffsetToHz(preset.rootHz * 2, preset.scaleIntervals[melNoteIdx]);

    const chordEnv = Math.sin(Math.min(1, barProgress * 4) * Math.PI * 0.5) * Math.exp(-barProgress * 0.7);
    const chordL =
      (Math.sin(2 * Math.PI * fChord1 * t) * 0.45 +
        Math.sin(2 * Math.PI * fChord2 * t * 1.002) * 0.3 +
        Math.sin(2 * Math.PI * fChord3 * t * 0.998) * 0.25) *
      chordEnv *
      0.24;
    const chordR =
      (Math.sin(2 * Math.PI * fChord1 * t * 0.999) * 0.45 +
        Math.sin(2 * Math.PI * fChord2 * t * 0.997) * 0.3 +
        Math.sin(2 * Math.PI * fChord3 * t * 1.003) * 0.25) *
      chordEnv *
      0.24;

    const bassEnv = Math.exp(-beatProgress * (preset.style === 'house' ? 3.2 : 2.1));
    const bass = Math.sin(2 * Math.PI * fBass * t) * bassEnv * 0.26;

    const melActive = preset.style === 'ambient' ? stepIndex % 2 === 0 : stepIndex % 3 !== 2;
    const melEnv = melActive ? Math.exp(-stepProgress * (preset.style === 'acoustic' ? 5.5 : 4.0)) : 0;
    const melWave =
      Math.sin(2 * Math.PI * fMel * t) * 0.7 +
      Math.sin(2 * Math.PI * fMel * 2 * t) * 0.18 * Math.exp(-stepProgress * 8);
    const melPan = 0.5 + 0.3 * Math.sin(stepIndex * 1.3);
    const melL = melWave * melEnv * (1 - melPan * 0.4) * 0.2;
    const melR = melWave * melEnv * (0.6 + melPan * 0.4) * 0.2;

    let drum = 0;
    if (preset.style !== 'ambient') {
      const kickEnv = Math.exp(-beatProgress * 18);
      const kickFreq = 48 + 90 * Math.exp(-beatProgress * 32);
      const isKickBeat = preset.style === 'house' || Math.floor(t / beatDuration) % 2 === 0;
      if (isKickBeat) {
        drum += Math.sin(2 * Math.PI * kickFreq * (t % beatDuration)) * kickEnv * 0.28;
      }
      if (stepIndex % 2 === 1 && stepProgress < 0.15) {
        const noise = Math.sin(i * 12.9898) * 43758.5453;
        const frac = noise - Math.floor(noise);
        drum += (frac * 2 - 1) * Math.exp(-stepProgress * 45) * 0.05;
      }
    }

    const fadeIn = Math.min(1, t / 1.2);
    const fadeOut = Math.min(1, (preset.durationSec - t) / 2.0);
    const masterEnv = fadeIn * fadeOut;

    const rawL = (chordL + bass + melL + drum) * masterEnv;
    const rawR = (chordR + bass + melR + drum) * masterEnv;

    lpLeft = lpLeft + alpha * (rawL - lpLeft);
    lpRight = lpRight + alpha * (rawR - lpRight);

    const clampedL = Math.max(-0.95, Math.min(0.95, lpLeft));
    const clampedR = Math.max(-0.95, Math.min(0.95, lpRight));

    const offset = 44 + i * 4;
    buffer.writeInt16LE(Math.round(clampedL * 32767), offset);
    buffer.writeInt16LE(Math.round(clampedR * 32767), offset + 2);
  }

  if (wavCache.size >= 10) {
    const firstKey = wavCache.keys().next().value;
    if (firstKey) wavCache.delete(firstKey);
  }
  wavCache.set(trackId, buffer);
  return buffer;
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower === '::' ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80')
    );
  }
  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten enlaces HTTP o HTTPS.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Host local no permitido.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error('Dirección IP privada no permitida.');
    }
  } else {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateIp(rec.address)) {
        throw new Error('El dominio resuelve a una red privada.');
      }
    }
  }
  return parsed;
}

function guessFilename(urlObj: URL, contentType: string): string {
  const base = path.basename(urlObj.pathname) || 'sonora_media';
  if (base.includes('.')) return decodeURIComponent(base);
  if (contentType.includes('mpeg') || contentType.includes('mp3')) return `${base}.mp3`;
  if (contentType.includes('mp4') || contentType.includes('m4v')) return `${base}.mp4`;
  if (contentType.includes('m4a')) return `${base}.m4a`;
  if (contentType.includes('webm')) return `${base}.webm`;
  if (contentType.includes('ogg')) return `${base}.ogg`;
  if (contentType.includes('flac')) return `${base}.flac`;
  if (contentType.includes('wav')) return `${base}.wav`;
  if (contentType.includes('mpegurl')) return `${base}.m3u8`;
  return `${base}.bin`;
}

function classifyYoutubeVersion(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes('official video') || lower.includes('video oficial') || lower.includes('official music video')) {
    return 'Video Oficial';
  }
  if (lower.includes('official audio') || lower.includes('audio oficial')) {
    return 'Audio Oficial';
  }
  if (lower.includes('live') || lower.includes('en vivo') || lower.includes('concert') || lower.includes('concierto')) {
    return 'En Vivo';
  }
  if (lower.includes('acoustic') || lower.includes('acústico') || lower.includes('acustico') || lower.includes('unplugged')) {
    return 'Acústico';
  }
  if (lower.includes('remix') || lower.includes('sped up') || lower.includes('slowed')) {
    return 'Remix / Edit';
  }
  if (lower.includes('lyric') || lower.includes('letra')) {
    return 'Video con Letra';
  }
  if (lower.includes('cover')) {
    return 'Cover';
  }
  return 'Versión Original';
}

export interface MultiSourceResult {
  id: string;
  sourceApp: 'YouTube' | 'Estudio 320k' | 'Audius' | 'Apple Music' | 'Deezer' | 'Internet Archive';
  versionLabel: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  hasVideo: boolean;
  isFullTrack: boolean;
  youtubeId?: string;
  externalPageUrl?: string;
  audioStreamUrl?: string;
  videoStreamUrl?: string;
  downloadableDirect: boolean;
  maxQualityLabel: string;
  views?: number;
}

let innertubePromise: Promise<Innertube> | null = null;
function getInnertube(): Promise<Innertube> {
  if (!innertubePromise) {
    innertubePromise = Innertube.create({
      cache: new UniversalCache(false),
      generate_session_locally: true,
    });
  }
  return innertubePromise;
}

async function searchYoutube(q: string): Promise<MultiSourceResult[]> {
  try {
    const res = await Promise.race([
      yts(q),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 6500)),
    ]);
    return res.videos.slice(0, 12).map((v) => ({
      id: `yt-${v.videoId}`,
      sourceApp: 'YouTube' as const,
      versionLabel: classifyYoutubeVersion(v.title),
      title: v.title,
      artist: v.author?.name || 'YouTube',
      album: v.ago ? `YouTube · ${v.ago}` : 'YouTube',
      duration: v.seconds || 0,
      coverUrl: v.thumbnail || v.image || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
      hasVideo: true,
      isFullTrack: true,
      youtubeId: v.videoId,
      externalPageUrl: v.url,
      downloadableDirect: false, // Resolved on demand or matched with direct audio/video CDN
      maxQualityLabel: '1080p HD / MP3 320k',
      views: v.views,
    }));
  } catch {
    return [];
  }
}

const SERVER_INDIAN_LANGUAGES = new Set([
  'hindi', 'punjabi', 'tamil', 'telugu', 'malayalam', 'kannada', 'bengali',
  'marathi', 'gujarati', 'bhojpuri', 'rajasthani', 'haryanvi', 'odia',
  'assamese', 'urdu', 'sanskrit', 'konkani', 'maithili', 'sindhi', 'nepali',
  'instrumental',
]);
const SERVER_INDIAN_SCRIPT_RE = /[\u0900-\u0DFF]/;
const SERVER_INDIAN_KEYWORD_RE =
  /\b(hindi|punjabi|bollywood|tamil|telugu|malayalam|kannada|bengali|marathi|gujarati|bhojpuri|haryanvi|bhangra|bhajan|aarti|chalisa|mantra|kirtan|dhun|neem\s*karoli|sita\s*ram|ram\s*ram|hanuman|krishna|shiv\s*tandav|qawwali|ghazal|naat|indian|arijit|shreya\s*ghoshal|neha\s*kakkar|yo\s*yo\s*honey|diljit|sidhu\s*moose|badshah|ap\s*dhillon|lata\s*mangeshkar|kishore\s*kumar|pritam|rahman)\b/i;
const SERVER_NOISE_RE =
  /\b(karaoke|instrumental|ringtone|tono de llamada|sped\s*up|slowed|reverb|8d\s*audio|8d|tribute\s*to|in\s*the\s*style\s*of|lullaby|parody|parodia|sound\s*effect|snippet|preview|teaser|short\s*edit|ultra\s*gaming|zzang|type\s*beat|originally\s*performed\s*by|backing\s*track|cover\s*mix|remix\s*dj)\b/i;
const SERVER_STOP_WORDS = new Set([
  'the', 'and', 'feat', 'ft', 'with', 'de', 'la', 'el', 'del', 'los', 'las',
  'en', 'con', 'por', 'para', 'un', 'una', 'official', 'oficial', 'video',
  'audio', 'music', 'lyric', 'lyrics', 'letra', 'hd', '4k', 'visualizer',
  'topic', 'vevo', 'youtube', 'remix', 'version', 'live', 'vivo',
]);

function normServerText(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0DFF]+/g, ' ')
    .trim();
}

function serverContainsWholePhrase(haystack: string, phrase: string): boolean {
  const h = normServerText(haystack);
  const p = normServerText(phrase);
  if (!h || !p) return false;
  const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`).test(h);
}

function tokenizeServerText(s: string): string[] {
  return normServerText(s)
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !SERVER_STOP_WORDS.has(w));
}

function isServerIndianNoise(text: string, language?: string, query?: string): boolean {
  const q = query || '';
  if (SERVER_INDIAN_SCRIPT_RE.test(q) || SERVER_INDIAN_KEYWORD_RE.test(q)) return false;
  const lang = (language || '').trim().toLowerCase();
  if (lang && SERVER_INDIAN_LANGUAGES.has(lang)) return true;
  if (SERVER_INDIAN_SCRIPT_RE.test(text || '')) return true;
  if (SERVER_INDIAN_KEYWORD_RE.test(text || '')) return true;
  return false;
}

function isServerNoiseTitle(title: string, query?: string): boolean {
  const t = (title || '').normalize('NFKC');
  const q = (query || '').normalize('NFKC').toLowerCase();
  const m = SERVER_NOISE_RE.exec(t);
  if (!m) return false;
  return !q.includes(m[0].toLowerCase().trim());
}

function isReliableServerStudioMatch(
  item: { title: string; artist: string; album?: string; language?: string },
  query: string
): boolean {
  if (isServerIndianNoise(`${item.title} ${item.artist} ${item.album || ''}`, item.language, query)) return false;
  if (isServerNoiseTitle(item.title, query)) return false;
  const qNorm = normServerText(query);
  if (!qNorm) return false;
  const qTokens = tokenizeServerText(query);
  const fullArtistMatch = serverContainsWholePhrase(item.artist, query);
  const fullTitleMatch = serverContainsWholePhrase(item.title, query);
  if (fullArtistMatch) return true;

  const combined = `${normServerText(item.title)} ${normServerText(item.artist)}`;
  const combinedWords = new Set(combined.split(/\s+/).filter(Boolean));
  if (qTokens.length >= 2) {
    const hits = qTokens.filter((tok) => combinedWords.has(tok)).length;
    if (hits < qTokens.length) return false;
    if (normServerText(item.title) === qNorm && !fullArtistMatch) return false;
    return true;
  }
  return fullTitleMatch && !/\b(cover|remix dj|type beat)\b/i.test(item.title);
}

function extractServerCoreTitle(rawTitle: string): string {
  return (rawTitle || '')
    .replace(/\((official|video|audio|lyrics?|letra|hd|4k|en vivo|live|remastered|visualizer|mv|feat\.?[^)]*|ft\.?[^)]*)[^)]*\)/gi, '')
    .replace(/\[(official|video|audio|lyrics?|letra|hd|4k|visualizer|mv|feat\.?[^\]]*|ft\.?[^\]]*)[^\]]*\]/gi, '')
    .replace(/\|.*$/, '')
    .trim();
}

function isAccurateServerSongMatch(
  cand: MultiSourceResult,
  targetTitle: string,
  targetArtist: string,
  expectedDuration?: number
): boolean {
  const cleanedTarget = extractServerCoreTitle(targetTitle);
  const targetQuery = `${cleanedTarget} ${targetArtist}`.trim();
  if (isServerIndianNoise(`${cand.title} ${cand.artist} ${cand.album || ''}`, undefined, targetQuery)) return false;
  if (isServerNoiseTitle(cand.title, targetTitle)) return false;

  let effectiveTitle = cleanedTarget;
  let effectiveArtist = (targetArtist || '')
    .replace(/\s*(vevo|official|music|topic)\s*$/i, '')
    .split(/\s*(?:&|,|\/|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b)\s*/i)[0]
    .trim();

  const dashSplit = cleanedTarget.split(/\s+[-–—]\s+/);
  if (dashSplit.length >= 2) {
    const left = dashSplit[0].trim();
    const right = dashSplit.slice(1).join(' ').trim();
    const leftNorm = normServerText(left);
    const artistNorm = normServerText(effectiveArtist);
    if (artistNorm && (leftNorm.includes(artistNorm) || artistNorm.includes(leftNorm))) {
      effectiveTitle = right;
    } else if (artistNorm && normServerText(right).includes(artistNorm)) {
      effectiveTitle = left;
    } else {
      effectiveTitle = right;
      if (!effectiveArtist) effectiveArtist = left;
    }
  }

  const titleTokens = tokenizeServerText(effectiveTitle);
  const artistTokens = tokenizeServerText(effectiveArtist);
  const candTitleNorm = normServerText(cand.title);
  const candArtistNorm = normServerText(cand.artist);
  const candAll = `${candTitleNorm} ${candArtistNorm}`;
  const candTitleWords = new Set(candTitleNorm.split(/\s+/).filter(Boolean));
  const candAllWords = new Set(candAll.split(/\s+/).filter(Boolean));

  if (titleTokens.length === 0) return false;
  const titleHits = titleTokens.filter((w) => candTitleWords.has(w) || (w.length >= 5 && candTitleNorm.includes(w))).length;
  const titleCoverage = titleHits / titleTokens.length;
  if (titleTokens.length === 1 && titleHits === 0) return false;
  if (titleTokens.length === 2 && titleHits < 2) return false;
  if (titleTokens.length >= 3 && titleCoverage < 0.7) return false;

  const genericArtist = /^(youtube|music|official|topic|vevo|7clouds|lyrics?)$/i.test(effectiveArtist);
  if (artistTokens.length > 0 && !genericArtist) {
    const artistHits = artistTokens.filter((w) => candAllWords.has(w) || (w.length >= 4 && candAll.includes(w))).length;
    const exactFullTitle = candTitleNorm === normServerText(effectiveTitle);
    if (artistHits === 0 && !exactFullTitle) return false;
  }

  if (expectedDuration && expectedDuration > 60 && cand.duration > 35) {
    if (Math.abs(cand.duration - expectedDuration) > 65) return false;
  }

  return true;
}

function scoreServerSearchRelevance(item: MultiSourceResult, query: string): number {
  const qNorm = normServerText(query);
  const tNorm = normServerText(item.title);
  const aNorm = normServerText(item.artist);
  const combined = `${tNorm} ${aNorm}`.trim();
  if (!qNorm || !combined) return -100;

  const qTokens = tokenizeServerText(query);
  const titleWords = new Set(tNorm.split(/\s+/).filter(Boolean));
  const artistWords = new Set(aNorm.split(/\s+/).filter(Boolean));

  let matched = 0;
  let exactHits = 0;
  for (const tok of qTokens) {
    if (titleWords.has(tok) || artistWords.has(tok)) {
      matched += 1;
      exactHits += 1;
    } else if (tok.length >= 4 && combined.includes(tok)) {
      matched += 0.6;
    }
  }

  const coverage = qTokens.length > 0 ? matched / qTokens.length : 0;
  const fullPhraseInArtist = serverContainsWholePhrase(item.artist, query);
  const fullPhraseInTitle = serverContainsWholePhrase(item.title, query);
  const fullPhraseCombined = serverContainsWholePhrase(combined, query);

  if (qTokens.length >= 2 && exactHits === 0) return -150;
  if (qTokens.length >= 2 && coverage < 0.6 && !fullPhraseCombined) return -120;
  if (qTokens.length === 1 && exactHits === 0 && !fullPhraseCombined) return -120;

  let score = coverage * 120;
  if (fullPhraseInArtist) score += 85;
  if (fullPhraseInTitle) score += 70;
  else if (fullPhraseCombined) score += 50;
  if (aNorm === qNorm || tNorm === qNorm) score += 60;

  if (item.sourceApp === 'YouTube') score += 32;
  if (item.sourceApp === 'Estudio 320k') score += fullPhraseInArtist || (fullPhraseInTitle && coverage >= 0.99) ? 38 : 10;
  if (item.sourceApp === 'Audius') score += 12;
  if (item.sourceApp === 'Internet Archive') score += 8;

  if (/\b(cover|sped up|slowed|karaoke|instrumental|type beat|remix dj|parody|1 hour|1 hora)\b/i.test(tNorm) &&
      !/\b(cover|sped up|slowed|karaoke|instrumental|type beat|remix|parody)\b/i.test(qNorm)) {
    score -= 90;
  }
  return score;
}

async function searchStudioFull(q: string): Promise<MultiSourceResult[]> {
  const results: MultiSourceResult[] = [];
  const seen = new Set<string>();
  const pushItem = (item: MultiSourceResult, language?: string) => {
    if (!isReliableServerStudioMatch({ title: item.title, artist: item.artist, album: item.album, language }, q)) {
      return;
    }
    const key = `${item.title.toLowerCase()}-${item.artist.toLowerCase()}`;
    if (!item.audioStreamUrl || seen.has(key)) return;
    seen.add(key);
    results.push(item);
  };
  await Promise.all([
    (async () => {
      try {
        const resp = await fetch(
          `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=10`,
          { signal: AbortSignal.timeout(5500) }
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          data?: {
            results?: Array<{
              id: string;
              name?: string;
              duration?: string | number;
              language?: string;
              primaryArtists?: string;
              album?: { name?: string };
              image?: Array<{ quality?: string; link?: string }>;
              downloadUrl?: Array<{ quality?: string; link?: string }>;
              url?: string;
            }>;
          };
        };
        for (const s of data.data?.results || []) {
          if (!Array.isArray(s.downloadUrl) || s.downloadUrl.length === 0) continue;
          const bestAudio = (s.downloadUrl[s.downloadUrl.length - 1]?.link || '').replace(/^http:\/\/([^\s/]*saavncdn\.com)/i, 'https://$1');
          const bestCover = s.image?.[s.image.length - 1]?.link || '';
          pushItem({
            id: `studio-${s.id}`,
            sourceApp: 'Estudio 320k',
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
          }, s.language);
        }
      } catch {
        // ignore mirror failure
      }
    })(),
    (async () => {
      try {
        const resp = await fetch(
          `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(q)}&limit=10`,
          { signal: AbortSignal.timeout(5500) }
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
          const dls = s.downloadUrl || [];
          const bestDl = dls[dls.length - 1];
          const bestAudio = (bestDl?.url || bestDl?.link || '').replace(/^http:\/\/([^\s/]*saavncdn\.com)/i, 'https://$1');
          const bestImg = s.image?.[s.image.length - 1];
          const bestCover = bestImg?.url || bestImg?.link || '';
          const artistNames = (s.artists?.primary || []).map((a) => a.name).filter(Boolean).join(', ');
          pushItem({
            id: `studio-${s.id}`,
            sourceApp: 'Estudio 320k',
            versionLabel: s.album?.name ? `Álbum · ${s.album.name}` : 'Versión Original Completa',
            title: (s.name || q).replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
            artist: (artistNames || 'Artista').replace(/&amp;/g, '&'),
            album: (s.album?.name || 'Estudio 320 kbps').replace(/&amp;/g, '&'),
            duration: Number(s.duration) || 0,
            coverUrl: bestCover,
            hasVideo: false,
            isFullTrack: true,
            audioStreamUrl: bestAudio,
            externalPageUrl: s.url,
            downloadableDirect: true,
            maxQualityLabel: 'MP3 / M4A 320 kbps',
          }, s.language);
        }
      } catch {
        // ignore mirror failure
      }
    })(),
  ]);
  return results;
}

async function searchAudius(q: string): Promise<MultiSourceResult[]> {
  try {
    const resp = await fetch(
      `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=Sonora`,
      { signal: AbortSignal.timeout(5500) }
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

async function searchItunes(q: string): Promise<MultiSourceResult[]> {
  try {
    const [songsResp, mvResp] = await Promise.all([
      fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=6`,
        { signal: AbortSignal.timeout(5500) }
      ),
      fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=musicVideo&limit=5`,
        { signal: AbortSignal.timeout(5500) }
      ),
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

async function searchDeezer(q: string): Promise<MultiSourceResult[]> {
  try {
    const resp = await fetch(
      `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=6`,
      { signal: AbortSignal.timeout(5500) }
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      data?: Array<{
        id: number;
        title?: string;
        duration?: number;
        preview?: string;
        link?: string;
        artist?: { name?: string };
        album?: { title?: string; cover_big?: string; cover_medium?: string };
      }>;
    };
    return (data.data || [])
      .filter((d) => Boolean(d.preview))
      .map((d) => ({
        id: `deezer-${d.id}`,
        sourceApp: 'Deezer' as const,
        versionLabel: 'Estudio MP3',
        title: d.title || q,
        artist: d.artist?.name || 'Deezer',
        album: d.album?.title || 'Deezer',
        duration: d.duration || 30,
        coverUrl: d.album?.cover_big || d.album?.cover_medium || '',
        hasVideo: false,
        isFullTrack: false,
        audioStreamUrl: d.preview,
        externalPageUrl: d.link,
        downloadableDirect: true,
        maxQualityLabel: 'MP3 320 kbps',
      }));
  } catch {
    return [];
  }
}

async function searchArchive(q: string): Promise<MultiSourceResult[]> {
  try {
    const apiUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
      `(${q}) AND mediatype:(audio OR movies)`
    )}&fl[]=identifier,title,creator,mediatype&rows=5&page=1&output=json`;

    const resp = await fetch(apiUrl, { signal: AbortSignal.timeout(5000) });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      response?: {
        docs?: Array<{ identifier: string; title?: string; creator?: string | string[]; mediatype?: string }>;
      };
    };
    const docs = data.response?.docs || [];
    const settled = await Promise.all(
      docs.map(async (doc): Promise<MultiSourceResult | null> => {
        try {
          const metaResp = await fetch(`https://archive.org/metadata/${doc.identifier}`, {
            signal: AbortSignal.timeout(3500),
          });
          if (!metaResp.ok) return null;
          const meta = (await metaResp.json()) as {
            files?: Array<{ name: string; format?: string; length?: string }>;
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

async function startServer() {
  ensureVault();
  const app = express();
  app.use(express.json({ limit: '150mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiAvailable: Boolean(geminiAi) });
  });

  // --- AI Music Discovery (Gemini Interactions API) ---
  app.post('/api/ai/discover-songs', async (req, res) => {
    try {
      if (!geminiAi) {
        res.status(503).json({
          error: 'El servicio de IA no está configurado en este servidor. Revisa GEMINI_API_KEY en Settings > Secrets.',
        });
        return;
      }
      const prompt = String(req.body?.prompt || '').trim();
      if (!prompt) {
        res.status(400).json({ error: 'Escribe lo que buscas o describe la canción.' });
        return;
      }
      const likedSongs = Array.isArray(req.body?.likedSongs) ? req.body.likedSongs.slice(0, 15) : [];
      const likedContext =
        likedSongs.length > 0
          ? `\nCanciones que le gustan al usuario: ${likedSongs
              .map((s: { title?: string; artist?: string }) => `${s.title || ''} - ${s.artist || ''}`)
              .join(', ')}`
          : '';

      const interaction = await geminiAi.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Eres un experto musical en español para la app Sonora. Ayudas al usuario a encontrar canciones reales a partir de descripciones, estados de ánimo, fragmentos de letra, géneros o canciones similares. Recomienda únicamente canciones reales y populares o verificables. Responde siempre en español y en formato JSON estricto.',
        input: `Solicitud del usuario: "${prompt}"${likedContext}\nDevuelve entre 6 y 8 canciones reales que coincidan.`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string', description: 'Breve respuesta amable en español.' },
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    artist: { type: 'string' },
                    reason: { type: 'string' },
                    searchQuery: { type: 'string' },
                  },
                  required: ['title', 'artist', 'reason', 'searchQuery'],
                },
              },
            },
            required: ['summary', 'suggestions'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error consultando el asistente IA.';
      res.status(502).json({ error: msg });
    }
  });

  // --- AI Audio Recognition / Identify Song from Mic Clip ---
  app.post('/api/ai/identify-audio', async (req, res) => {
    try {
      if (!geminiAi) {
        res.status(503).json({
          error: 'El reconocimiento de audio con IA no está configurado en este servidor. Revisa GEMINI_API_KEY en Settings > Secrets.',
        });
        return;
      }
      const audioBase64 = String(req.body?.audioBase64 || '').trim();
      const rawMime = String(req.body?.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const allowedMime = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';
      const hint = String(req.body?.hint || '').trim();

      if (!audioBase64 || audioBase64.length < 200) {
        res.status(400).json({ error: 'El audio grabado es muy corto o está vacío. Intenta grabar 5 a 8 segundos cerca de la música.' });
        return;
      }

      const interaction = await geminiAi.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Eres un sistema experto de reconocimiento musical en español. Escucha atentamente el audio proporcionado (puede ser una canción sonando, alguien cantando, tarareando o diciendo un fragmento de letra). Identifica la canción real más probable, el artista, la letra que escuchaste y da hasta 3 alternativas probables. Si no es posible identificarla con certeza, pon identified: false y sugiere alternativas cercanas según lo escuchado. Responde en JSON estricto.',
        input: [
          {
            type: 'audio',
            mime_type: allowedMime,
            data: audioBase64,
          },
          {
            type: 'text',
            text: hint
              ? `Identifica la canción en este audio. Pista adicional del usuario: "${hint}".`
              : 'Identifica la canción, artista y letra presente en este audio.',
          },
        ],
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              identified: { type: 'boolean' },
              title: { type: 'string' },
              artist: { type: 'string' },
              album: { type: 'string' },
              confidence: { type: 'string' },
              lyricsHeard: { type: 'string' },
              searchQuery: { type: 'string' },
              alternatives: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    artist: { type: 'string' },
                    searchQuery: { type: 'string' },
                  },
                  required: ['title', 'artist', 'searchQuery'],
                },
              },
            },
            required: ['identified', 'title', 'artist', 'confidence', 'lyricsHeard', 'searchQuery', 'alternatives'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo analizar el audio con IA.';
      res.status(502).json({ error: msg });
    }
  });

  // --- AI Personalized Mix Generator ---
  app.post('/api/ai/generate-mix', async (req, res) => {
    try {
      if (!geminiAi) {
        res.status(503).json({
          error: 'El creador de mixes IA no está configurado en este servidor. Revisa GEMINI_API_KEY en Settings > Secrets.',
        });
        return;
      }
      const likedTracks = Array.isArray(req.body?.likedTracks) ? req.body.likedTracks.slice(0, 25) : [];
      const mood = String(req.body?.mood || 'equilibrado').trim();
      const customPrompt = String(req.body?.prompt || '').trim();

      const trackListText =
        likedTracks.length > 0
          ? likedTracks
              .map(
                (t: { title?: string; artist?: string; genre?: string }) =>
                  `- ${t.title || 'Sin título'} (${t.artist || 'Artista'}${t.genre ? `, ${t.genre}` : ''})`
              )
              .join('\n')
          : 'Sin canciones favoritas previas: arma un mix variado popular actual en español e inglés.';

      const interaction = await geminiAi.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Eres un DJ y curador musical experto de Sonora. Creas mixes personalizados con canciones reales que fluyen bien juntas, combinando el gusto del usuario con nuevos descubrimientos coherentes. Responde en español y en JSON estricto.',
        input: `Crea un mix musical de 8 canciones reales.\nAmbiente deseado: ${mood}.\n${customPrompt ? `Indicaciones extra: ${customPrompt}.\n` : ''}Canciones que le gustan al usuario:\n${trackListText}`,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              mixTitle: { type: 'string' },
              description: { type: 'string' },
              tracks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    artist: { type: 'string' },
                    reason: { type: 'string' },
                    searchQuery: { type: 'string' },
                  },
                  required: ['title', 'artist', 'reason', 'searchQuery'],
                },
              },
            },
            required: ['mixTitle', 'description', 'tracks'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo generar el mix con IA.';
      res.status(502).json({ error: msg });
    }
  });

  // Stream synthesized studio audio for built-in tracks
  app.get('/api/media/audio/:id', (req, res) => {
    const trackId = req.params.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const wav = generateMusicalWav(trackId);
    const total = wav.length;
    const range = req.headers.range;

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${trackId}.wav"`);
    }

    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start >= total || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
          return;
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        res.end(wav.subarray(start, end + 1));
        return;
      }
    }

    res.setHeader('Content-Length', String(total));
    res.end(wav);
  });

  const NON_ORIGINAL_NOISE_RE =
    /\b(karaoke|instrumental|ringtone|tono de llamada|sped\s*up|slowed|reverb|8d\s*audio|tribute\s*to|in\s*the\s*style\s*of|lullaby|parody|parodia|sound\s*effect|snippet|preview|teaser|short\s*edit|ultra\s*gaming|zzang)\b/i;

  function isOriginalFullResult(item: MultiSourceResult, query: string): boolean {
    if (!item.isFullTrack) return false;
    if (item.duration > 0 && item.duration <= 35) return false;
    if (isServerNoiseTitle(item.title, query)) return false;
    if (isServerIndianNoise(`${item.title} ${item.artist} ${item.album || ''}`, undefined, query)) return false;
    return true;
  }

  // Unified Multi-App Music & Video Search (Strictly full-length, accurate & zero Indian noise unless searched!)
  app.get('/api/search-music', async (req, res) => {
    const q = String(req.query.q || '').trim();
    const source = String(req.query.source || 'all').toLowerCase();
    if (!q) {
      res.json({ results: [] });
      return;
    }

    const tasks: Array<Promise<MultiSourceResult[]>> = [];
    if (source === 'all' || source === 'studio') tasks.push(searchStudioFull(q));
    if (source === 'all' || source === 'youtube') tasks.push(searchYoutube(q));
    if (source === 'all' || source === 'audius') tasks.push(searchAudius(q));
    if (source === 'all' || source === 'archive') tasks.push(searchArchive(q));

    const batches = await Promise.all(tasks);
    const scored = batches
      .flat()
      .filter((item) => isOriginalFullResult(item, q))
      .map((item) => ({ item, score: scoreServerSearchRelevance(item, q) }))
      .filter(({ score }) => score > -100);

    scored.sort((a, b) => b.score - a.score);
    res.json({ results: scored.map((entry) => entry.item) });
  });

  async function tryExtractYoutubeDirect(videoId: string): Promise<{ audioUrl: string | null; videoUrl: string | null } | null> {
    // 1. Try YouTube Innertube clients
    try {
      const yt = await getInnertube();
      for (const client of ['IOS', 'ANDROID', 'MWEB', 'WEB'] as const) {
        try {
          const info = await yt.getBasicInfo(videoId, { client });
          if (info.playability_status?.status === 'OK' && info.streaming_data) {
            const bestAudio = info.streaming_data.adaptive_formats
              .filter((f) => f.has_audio && !f.has_video && f.url)
              .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
            const bestMuxed = info.streaming_data.formats
              .filter((f) => f.has_video && f.has_audio && f.url)
              .sort((a, b) => (b.height || 0) - (a.height || 0))[0];
            const hlsUrl = (info.streaming_data as { hls_manifest_url?: string }).hls_manifest_url || null;
            const audioUrl = bestAudio?.url || bestMuxed?.url || hlsUrl || null;
            const videoUrl = bestMuxed?.url || hlsUrl || null;
            if (audioUrl || videoUrl) {
              return { audioUrl, videoUrl };
            }
          }
        } catch {
          continue;
        }
      }
    } catch {
      // ignore and fall through to Piped mirrors
    }

    // 2. Fallback: public Piped stream API mirrors (returns direct CORS-open MP4/M4A/HLS URLs)
    const pipedBases = [
      'https://api.piped.private.coffee',
      'https://pipedapi.kavin.rocks',
      'https://pipedapi.reallyaweso.me',
    ];
    for (const base of pipedBases) {
      try {
        const resp = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(5500),
        });
        if (!resp.ok) continue;
        const data = (await resp.json()) as {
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
          return { audioUrl, videoUrl };
        }
      } catch {
        continue;
      }
    }

    return null;
  }

  // Resolve YouTube track to direct stream or full-length studio 320k / Audius / Archive equivalent seamlessly
  app.post('/api/resolve-youtube', async (req, res) => {
    const { videoId, title, artist } = req.body as {
      videoId?: string;
      title?: string;
      artist?: string;
    };
    if (!videoId) {
      res.status(400).json({ error: 'videoId requerido' });
      return;
    }

    const direct = await tryExtractYoutubeDirect(videoId);
    if (direct && (direct.audioUrl || direct.videoUrl)) {
      res.json({
        directYoutube: true,
        audioUrl: direct.audioUrl,
        videoUrl: direct.videoUrl,
        alternatives: [],
      });
      return;
    }

    const cleanQuery =
      (title || '')
        .replace(/\|.*$/, '')
        .replace(/\((official|video|audio|lyrics?|letra|hd|4k|en vivo|live|remastered|visualizer|feat\.?[^)]*)[^)]*\)/gi, '')
        .replace(/\[(official|video|audio|lyrics?|letra|hd|4k|visualizer)[^\]]*\]/gi, '')
        .replace(/[-–—|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || `${artist || ''} ${title || ''}`.trim();

    const [studio, audius, archive] = await Promise.all([
      searchStudioFull(cleanQuery),
      searchAudius(cleanQuery),
      searchArchive(cleanQuery),
    ]);

    let fullTracks = [...studio, ...audius, ...archive].filter(
      (item) => isOriginalFullResult(item, cleanQuery) && isAccurateServerSongMatch(item, title || cleanQuery, artist || '')
    );
    if (fullTracks.length === 0) {
      const shortQuery = cleanQuery.split(/\s+/).slice(0, 3).join(' ');
      if (shortQuery && shortQuery !== cleanQuery) {
        const [s2, a2] = await Promise.all([searchStudioFull(shortQuery), searchAudius(shortQuery)]);
        fullTracks = [...s2, ...a2].filter(
          (item) => isOriginalFullResult(item, shortQuery) && isAccurateServerSongMatch(item, title || cleanQuery, artist || '')
        );
      }
    }
    const alternatives = fullTracks.slice(0, 12);
    res.json({
      directYoutube: false,
      alternatives,
    });
  });

  // Resolve ANY track (Apple Music / Deezer / Album / YouTube) to its best FULL-LENGTH audio or video stream
  app.post('/api/resolve-full-track', async (req, res) => {
    const { title, artist, mode = 'audio', youtubeId, expectedDuration, excludeUrls = [] } = req.body as {
      title?: string;
      artist?: string;
      mode?: 'audio' | 'video';
      youtubeId?: string;
      expectedDuration?: number;
      excludeUrls?: string[];
    };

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
    if (Array.isArray(excludeUrls)) {
      for (const raw of excludeUrls) {
        if (!raw) continue;
        const trimmed = String(raw).trim();
        excludedSet.add(trimmed);
        const unwrapped = unwrapProxy(trimmed);
        if (unwrapped) excludedSet.add(unwrapped);
      }
    }
    const isExcluded = (u?: string | null) => {
      if (!u) return true;
      const trimmed = u.trim();
      return excludedSet.has(trimmed) || excludedSet.has(unwrapProxy(trimmed));
    };

    if (youtubeId) {
      const direct = await tryExtractYoutubeDirect(youtubeId);
      const picked = mode === 'video' ? direct?.videoUrl || direct?.audioUrl : direct?.audioUrl || direct?.videoUrl;
      if (picked && !isExcluded(picked)) {
        res.json({ url: picked, isFullTrack: true, resolvedSource: 'YouTube Directo', alternatives: [] });
        return;
      }
    }

    const cleanTitle = (title || '')
      .replace(/\|.*$/, '')
      .replace(/\((official|video|audio|lyrics?|letra|hd|4k|en vivo|live|remastered|visualizer|feat\.?[^)]*|ft\.?[^)]*)[^)]*\)/gi, '')
      .replace(/\[(official|video|audio|lyrics?|letra|hd|4k|visualizer|feat\.?[^\]]*|ft\.?[^\]]*)[^\]]*\]/gi, '')
      .replace(/[-–—|&]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const rawArtist = (artist || '')
      .replace(/\s*(vevo|official|music|topic)\s*$/i, '')
      .trim();
    const primaryArtist = rawArtist
      .split(/\s*(?:&|,|\/|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b)\s*/i)[0]
      .replace(/\s+/g, ' ')
      .trim();

    const qPrimary = `${cleanTitle} ${primaryArtist}`.trim();
    const qFull = `${rawArtist.replace(/[&,]+/g, ' ')} ${cleanTitle}`.replace(/\s+/g, ' ').trim();
    const q = qPrimary || qFull;

    if (!q) {
      res.json({ url: '', isFullTrack: false, alternatives: [] });
      return;
    }

    const normText = (s: string) =>
      (s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const stopWords = new Set(['the', 'and', 'feat', 'ft', 'de', 'la', 'el', 'del', 'los', 'las', 'en', 'con', 'official', 'video', 'audio', 'music']);
    const tokenize = (s: string) =>
      normText(s)
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 2 && !stopWords.has(w));
    const titleWords = tokenize(cleanTitle);
    const artistWords = tokenize(rawArtist);
    const matchScore = (cand: MultiSourceResult): number => {
      const hay = normText(`${cand.title} ${cand.artist}`);
      let titleHits = 0;
      let artistHits = 0;
      for (const w of titleWords) {
        if (hay.includes(w)) titleHits += 1;
      }
      for (const w of artistWords) {
        if (hay.includes(w)) artistHits += 1;
      }
      if (titleWords.length > 0 && titleHits === 0) return -200;
      if (artistWords.length > 0 && artistHits === 0 && titleHits < titleWords.length) return -120;
      let score = titleHits * 25 + artistHits * 18;
      if (cand.isFullTrack) score += 100;
      if (cand.sourceApp === 'Estudio 320k') score += 45;
      if (cand.sourceApp === 'YouTube') score += 20;
      if (cand.duration > 0 && cand.duration <= 35) score -= 120;
      if (expectedDuration && expectedDuration > 60 && cand.duration > 0) {
        const diff = Math.abs(cand.duration - expectedDuration);
        if (diff <= 8) score += 40;
        else if (diff <= 25) score += 20;
        else if (diff > 180) score -= 35;
      }
      if (/cover|karaoke|instrumental|reaction|parody|1\s*hora|1\s*hour|loop/i.test(normText(cand.title))) {
        if (!/cover|karaoke|instrumental|reaction|parody/i.test(normText(cleanTitle))) {
          score -= 80;
        }
      }
      return score;
    };

    const [studioPrimary, audius, archive, ytList] = await Promise.all([
      searchStudioFull(qPrimary || q),
      searchAudius(q),
      searchArchive(q),
      searchYoutube(q),
    ]);

    let studio = [...studioPrimary];
    const hasMatchingStudio = (list: MultiSourceResult[]) =>
      list.some((item) => item.isFullTrack && Boolean(item.audioStreamUrl) && matchScore(item) >= 120);

    if (!hasMatchingStudio(studio) && cleanTitle && cleanTitle !== qPrimary) {
      const studioTitleOnly = await searchStudioFull(cleanTitle);
      const seenIds = new Set(studio.map((s) => s.id));
      for (const s of studioTitleOnly) {
        if (!seenIds.has(s.id)) {
          seenIds.add(s.id);
          studio.push(s);
        }
      }
    }

    const candidates = [...studio, ...audius, ...archive, ...ytList]
      .filter((c) => isAccurateServerSongMatch(c, title || cleanTitle, artist || rawArtist, expectedDuration))
      .sort((a, b) => matchScore(b) - matchScore(a));

    if (mode === 'video') {
      const directVid = candidates.find(
        (a) => a.hasVideo && a.videoStreamUrl && !isExcluded(a.videoStreamUrl)
      );
      if (directVid?.videoStreamUrl) {
        res.json({ url: directVid.videoStreamUrl, isFullTrack: true, resolvedSource: directVid.sourceApp, alternatives: candidates.slice(0, 12) });
        return;
      }
      for (const yt of candidates.filter((c) => c.youtubeId).slice(0, 5)) {
        if (!yt.youtubeId) continue;
        const direct = await tryExtractYoutubeDirect(yt.youtubeId);
        if (direct?.videoUrl && !isExcluded(direct.videoUrl)) {
          res.json({ url: direct.videoUrl, isFullTrack: true, resolvedSource: 'YouTube Video Completo', duration: yt.duration, alternatives: candidates.slice(0, 12) });
          return;
        }
      }
    }

    const bestAudio = candidates.find(
      (a) =>
        a.isFullTrack &&
        Boolean(a.audioStreamUrl) &&
        !isExcluded(a.audioStreamUrl) &&
        (a.duration === 0 || a.duration > 35)
    );
    if (bestAudio?.audioStreamUrl) {
      res.json({
        url: bestAudio.audioStreamUrl,
        isFullTrack: true,
        resolvedSource: bestAudio.sourceApp,
        duration: bestAudio.duration,
        alternatives: candidates.slice(0, 12),
      });
      return;
    }

    for (const yt of candidates.filter((c) => c.youtubeId).slice(0, 5)) {
      if (!yt.youtubeId) continue;
      const direct = await tryExtractYoutubeDirect(yt.youtubeId);
      const picked = mode === 'video' ? direct?.videoUrl || direct?.audioUrl : direct?.audioUrl || direct?.videoUrl;
      if (picked && !isExcluded(picked)) {
        res.json({ url: picked, isFullTrack: true, resolvedSource: 'YouTube Completo', duration: yt.duration, alternatives: candidates.slice(0, 12) });
        return;
      }
    }

    // NEVER fall back to an unrelated song!
    res.json({ url: '', isFullTrack: false, alternatives: candidates.slice(0, 12) });
  });

  // Sonora Vault Endpoints: persistent special archive folder (sonora_vault/) & portable .sonorapack
  app.get('/api/vault', (_req, res) => {
    const items = readVaultItems();
    const totalBytes = items.reduce((acc, it) => acc + (it.sizeBytes || 0), 0);
    res.json({
      items,
      totalBytes,
      vaultPath: 'sonora_vault/vault_manifest.json',
    });
  });

  app.get('/api/vault/file/:filename', (req, res) => {
    const safeFile = path.basename(req.params.filename);
    const fullPath = path.join(VAULT_DIR, safeFile);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Archivo no encontrado en la bóveda Sonora.' });
      return;
    }

    const stat = fs.statSync(fullPath);
    const total = stat.size;
    const ext = path.extname(safeFile).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.m4a': 'audio/mp4',
      '.opus': 'audio/ogg',
      '.ogg': 'audio/ogg',
      '.wav': 'audio/wav',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
    };
    const contentType = mimeMap[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${safeFile}"`);
    }

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start >= total || start > end) {
          res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
          return;
        }
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(fullPath, { start, end }).pipe(res);
        return;
      }
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(fullPath).pipe(res);
  });

  app.delete('/api/vault/:id', (req, res) => {
    const id = req.params.id;
    const items = readVaultItems();
    const target = items.find((i) => i.id === id);
    if (target) {
      const filePath = path.join(VAULT_DIR, path.basename(target.filename));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    const next = items.filter((i) => i.id !== id);
    writeVaultItems(next);
    res.json({ ok: true, items: next });
  });

  app.get('/api/vault/export', (_req, res) => {
    const items = readVaultItems();
    const packed = items.map((item) => {
      const filePath = path.join(VAULT_DIR, path.basename(item.filename));
      const dataBase64 = fs.existsSync(filePath) ? fs.readFileSync(filePath).toString('base64') : '';
      return { ...item, dataBase64 };
    });
    const payload = JSON.stringify({
      format: 'sonorapack-v1',
      app: 'Sonora',
      exportedAt: Date.now(),
      items: packed,
    });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="sonora_coleccion.sonorapack"');
    res.send(payload);
  });

  app.post('/api/vault/import', (req, res) => {
    try {
      const body = req.body as {
        format?: string;
        items?: Array<VaultEntry & { dataBase64?: string }>;
      };
      if (body?.format !== 'sonorapack-v1' || !Array.isArray(body.items)) {
        res.status(400).json({ error: 'Archivo .sonorapack inválido.' });
        return;
      }
      const existing = readVaultItems();
      const byId = new Map(existing.map((i) => [i.id, i]));

      for (const entry of body.items) {
        if (!entry.filename || !entry.dataBase64) continue;
        const safeFile = path.basename(entry.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
        const buf = Buffer.from(entry.dataBase64, 'base64');
        fs.writeFileSync(path.join(VAULT_DIR, safeFile), buf);
        const { dataBase64: _drop, ...meta } = entry;
        byId.set(meta.id, {
          ...meta,
          filename: safeFile,
          sizeBytes: buf.length,
        });
      }

      const next = Array.from(byId.values()).sort((a, b) => b.addedAt - a.addedAt);
      writeVaultItems(next);
      res.json({ ok: true, items: next });
    } catch {
      res.status(400).json({ error: 'No se pudo importar el archivo .sonorapack.' });
    }
  });

  // Real FFmpeg transcoding -> saves complete file into sonora_vault/ + streams back with exact Content-Length
  app.get('/api/transcode-download', async (req, res) => {
    try {
      const rawUrl = String(req.query.url || '');
      const mediaId = String(req.query.mediaId || `track-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '');
      const mode = String(req.query.mode || 'audio') === 'video' ? 'video' : 'audio';
      const format = String(req.query.format || (mode === 'video' ? 'MP4' : 'MP3')).toUpperCase();
      const bitrateRaw = String(req.query.bitrate || '320').replace(/[^0-9]/g, '') || '320';
      const resolutionRaw = String(req.query.resolution || '1080p').replace(/[^0-9]/g, '') || '1080';
      const title = String(req.query.title || 'Sonora Track').slice(0, 120);
      const artist = String(req.query.artist || 'Sonora').slice(0, 120);
      const album = String(req.query.album || 'Sonora').slice(0, 120);
      const sourceApp = String(req.query.sourceApp || 'Sonora');
      const coverPathQuery = String(req.query.cover || '');
      const saveToVault = String(req.query.saveToVault ?? '1') !== '0';

      let inputUrl = rawUrl;
      if (rawUrl.startsWith('/api/media/audio/') || rawUrl.startsWith('/api/vault/file/')) {
        inputUrl = `http://127.0.0.1:${PORT}${rawUrl}`;
      } else {
        const parsed = await validateExternalUrl(rawUrl);
        inputUrl = parsed.toString();
      }

      const safeTitle = title.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'sonora_media';
      const ext = mode === 'video' ? 'mp4' : format === 'OPUS' ? 'opus' : format === 'M4A' ? 'm4a' : 'mp3';
      const outName = path.basename(String(req.query.filename || `${safeTitle}.${ext}`)).replace(/[^a-zA-Z0-9._-]/g, '_');
      const vaultFileName = `${mediaId}_${mode}_${outName}`;
      const vaultFilePath = path.join(VAULT_DIR, vaultFileName);

      const mimeMap: Record<string, string> = {
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        opus: 'audio/ogg',
        mp4: 'video/mp4',
      };

      let localCoverFile: string | null = null;
      let tmpCoverFile: string | null = null;
      if (coverPathQuery.startsWith('/src/assets/images/')) {
        const candidate = path.resolve(__dirname, coverPathQuery.replace(/^\//, ''));
        if (candidate.startsWith(path.resolve(__dirname, 'src/assets/images')) && fs.existsSync(candidate)) {
          localCoverFile = candidate;
        }
      } else if (coverPathQuery.startsWith('http://') || coverPathQuery.startsWith('https://')) {
        try {
          const validCover = await validateExternalUrl(coverPathQuery);
          const coverResp = await fetch(validCover.toString(), { signal: AbortSignal.timeout(4000) });
          if (coverResp.ok) {
            const cBuf = Buffer.from(await coverResp.arrayBuffer());
            if (cBuf.length > 200 && cBuf.length < 10_000_000) {
              const cExt = (coverResp.headers.get('content-type') || '').includes('png') ? 'png' : 'jpg';
              tmpCoverFile = path.join(os.tmpdir(), `sonora_cover_${Date.now()}_${Math.random().toString(36).slice(2)}.${cExt}`);
              fs.writeFileSync(tmpCoverFile, cBuf);
              localCoverFile = tmpCoverFile;
            }
          }
        } catch {
          tmpCoverFile = null;
        }
      }

      const cleanupTmpCover = () => {
        if (tmpCoverFile && fs.existsSync(tmpCoverFile)) {
          try { fs.unlinkSync(tmpCoverFile); } catch { /* ignore */ }
        }
      };

      const coverInput = localCoverFile;

      ensureVault();
      const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];

      if (mode === 'video') {
        const hasAudioOnlyHint =
          inputUrl.includes('/api/media/audio/') ||
          inputUrl.includes('saavncdn.com') ||
          inputUrl.includes('audius.co') ||
          inputUrl.includes('dzcdn.net') ||
          /\.(mp3|m4a|wav|flac|ogg|opus)(\?|$)/i.test(inputUrl);

        const isAudioOnlySource = hasAudioOnlyHint ? true : !(await probeHasVideoStream(inputUrl));
        const uaArgs = inputUrl.startsWith('http://127.0.0.1')
          ? []
          : [
              '-reconnect', '1',
              '-reconnect_streamed', '1',
              '-reconnect_delay_max', '5',
              '-user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            ];

        if (isAudioOnlySource) {
          if (coverInput) {
            args.push('-framerate', '2', '-loop', '1', '-i', coverInput);
          } else {
            args.push('-f', 'lavfi', '-i', 'color=c=#121212:s=1280x720:r=2');
          }
          args.push(...uaArgs, '-i', inputUrl);
          const targetH = Math.min(1080, Math.max(360, Math.floor((Number(resolutionRaw) || 1080) / 2) * 2));
          args.push(
            '-map', '0:v:0',
            '-map', '1:a:0',
            '-vf', `scale=-2:${targetH},format=yuv420p`,
            '-r', '2',
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-tune', 'stillimage',
            '-crf', '24',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-shortest',
            '-movflags', '+faststart',
            '-f', 'mp4',
            vaultFilePath
          );
        } else {
          const maxH = Math.min(1080, Math.max(360, Math.floor((Number(resolutionRaw) || 1080) / 2) * 2));
          args.push(
            ...uaArgs,
            '-i', inputUrl,
            '-vf', `scale=-2:'min(${maxH},trunc(ih/2)*2)',format=yuv420p`,
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-crf', '22',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-movflags', '+faststart',
            '-f', 'mp4',
            vaultFilePath
          );
        }
      } else {
        const uaArgs = inputUrl.startsWith('http://127.0.0.1')
          ? []
          : [
              '-reconnect', '1',
              '-reconnect_streamed', '1',
              '-reconnect_delay_max', '5',
              '-user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            ];
        args.push(...uaArgs, '-i', inputUrl);
        const kbps = ['128', '192', '256', '320'].includes(bitrateRaw) ? `${bitrateRaw}k` : '320k';

        if (format === 'OPUS') {
          args.push('-vn', '-metadata', `title=${title}`, '-metadata', `artist=${artist}`, '-metadata', `album=${album}`);
          args.push('-c:a', 'libopus', '-b:a', kbps === '320k' ? '256k' : kbps, '-f', 'ogg', vaultFilePath);
        } else if (format === 'M4A') {
          args.push('-vn', '-metadata', `title=${title}`, '-metadata', `artist=${artist}`, '-metadata', `album=${album}`);
          args.push('-c:a', 'aac', '-b:a', kbps, '-movflags', '+faststart', '-f', 'mp4', vaultFilePath);
        } else if (coverInput) {
          args.push('-i', coverInput, '-map', '0:a:0', '-map', '1:v:0');
          args.push('-metadata', `title=${title}`, '-metadata', `artist=${artist}`, '-metadata', `album=${album}`);
          args.push('-c:a', 'libmp3lame', '-b:a', kbps, '-c:v', 'mjpeg', '-id3v2_version', '3', '-metadata:s:v', 'title=Album cover', '-metadata:s:v', 'comment=Cover (front)', '-f', 'mp3', vaultFilePath);
        } else {
          args.push('-vn', '-metadata', `title=${title}`, '-metadata', `artist=${artist}`, '-metadata', `album=${album}`);
          args.push('-c:a', 'libmp3lame', '-b:a', kbps, '-id3v2_version', '3', '-f', 'mp3', vaultFilePath);
        }
      }

      const runFfmpeg = (ffArgs: string[]): Promise<{ code: number | null; stderr: string }> =>
        new Promise((resolve) => {
          const proc = spawn('ffmpeg', ffArgs);
          activeFf = proc;
          let stderr = '';
          proc.stderr.on('data', (chunk) => {
            stderr += chunk.toString();
          });
          proc.on('error', (err) => {
            resolve({ code: -1, stderr: err.message });
          });
          proc.on('close', (code) => {
            resolve({ code, stderr });
          });
        });

      const downloadDirectFallback = async (): Promise<{ ok: boolean; mimeType?: string; error?: string }> => {
        const chromeUa =
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        try {
          let upstream = await fetch(inputUrl, {
            headers: { 'User-Agent': chromeUa, Accept: '*/*' },
            signal: AbortSignal.timeout(45000),
          });
          if (!upstream.ok && (upstream.status === 403 || upstream.status === 400 || upstream.status === 406)) {
            upstream = await fetch(inputUrl, {
              headers: { Accept: '*/*' },
              signal: AbortSignal.timeout(45000),
            });
          }
          if (!upstream.ok) {
            return { ok: false, error: `Upstream HTTP ${upstream.status}` };
          }
          const arrayBuf = await upstream.arrayBuffer();
          const buf = Buffer.from(arrayBuf);
          if (buf.length < 1024) {
            return { ok: false, error: 'Archivo remoto vacío' };
          }
          fs.writeFileSync(vaultFilePath, buf);
          return { ok: true, mimeType: upstream.headers.get('content-type') || undefined };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Error descargando fuente directa' };
        }
      };

      let activeFf: ReturnType<typeof spawn> | null = null;
      let aborted = false;
      req.on('close', () => {
        if (!res.writableEnded) {
          aborted = true;
          if (activeFf && !activeFf.killed) activeFf.kill('SIGKILL');
        }
      });

      const sendFinalFile = async (overrideMime?: string) => {
        const stat = fs.statSync(vaultFilePath);
        const durationSec = await probeDurationSeconds(vaultFilePath).catch(() => 0);
        const finalMime = overrideMime || mimeMap[ext] || 'application/octet-stream';

        if (saveToVault) {
          const items = readVaultItems().filter((it) => it.filename !== vaultFileName);
          const entry: VaultEntry = {
            id: `${mediaId}-${mode}`,
            title,
            artist,
            album,
            coverUrl: coverPathQuery || '',
            duration: durationSec,
            hasVideo: mode === 'video',
            format: mode === 'video' ? 'MP4' : format,
            quality: mode === 'video' ? `${resolutionRaw}p` : `${bitrateRaw} kbps`,
            filename: vaultFileName,
            mimeType: finalMime,
            sizeBytes: stat.size,
            sourceApp,
            isFullTrack: durationSec >= 40 || inputUrl.includes('audius.co') || inputUrl.includes('archive.org'),
            addedAt: Date.now(),
          };
          writeVaultItems([entry, ...items]);
        }

        res.setHeader('Content-Type', finalMime);
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Content-Disposition', `attachment; filename="${outName}"`);
        res.setHeader('X-Sonora-Vault-File', vaultFileName);
        const stream = fs.createReadStream(vaultFilePath);
        stream.on('close', () => {
          if (!saveToVault && fs.existsSync(vaultFilePath)) {
            fs.unlinkSync(vaultFilePath);
          }
        });
        stream.pipe(res);
      };

      // Stage 1: Full FFmpeg transcode with requested format & embedded cover art
      let result = await runFfmpeg(args);
      if (aborted) {
        cleanupTmpCover();
        if (fs.existsSync(vaultFilePath)) fs.unlinkSync(vaultFilePath);
        return;
      }

      // Stage 2: Retry FFmpeg stripped (no cover art, no -reconnect flags) if stage 1 failed
      if (result.code !== 0 || !fs.existsSync(vaultFilePath) || fs.statSync(vaultFilePath).size < 1024) {
        const simpleArgs: string[] = ['-y', '-hide_banner', '-loglevel', 'error', '-i', inputUrl];
        if (mode === 'video') {
          simpleArgs.push('-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', vaultFilePath);
        } else {
          const kbps = ['128', '192', '256', '320'].includes(bitrateRaw) ? `${bitrateRaw}k` : '192k';
          simpleArgs.push('-vn', '-c:a', 'libmp3lame', '-b:a', kbps, '-id3v2_version', '3', '-f', 'mp3', vaultFilePath);
        }
        result = await runFfmpeg(simpleArgs);
        if (aborted) {
          cleanupTmpCover();
          if (fs.existsSync(vaultFilePath)) fs.unlinkSync(vaultFilePath);
          return;
        }
      }

      cleanupTmpCover();

      // Stage 3: Bypass FFmpeg completely and download the raw stream straight into vaultFilePath
      if (result.code !== 0 || !fs.existsSync(vaultFilePath) || fs.statSync(vaultFilePath).size < 1024) {
        if (fs.existsSync(vaultFilePath)) {
          try { fs.unlinkSync(vaultFilePath); } catch { /* ignore */ }
        }
        const directRes = await downloadDirectFallback();
        if (aborted) {
          if (fs.existsSync(vaultFilePath)) fs.unlinkSync(vaultFilePath);
          return;
        }
        if (!directRes.ok || !fs.existsSync(vaultFilePath)) {
          if (!res.headersSent) {
            res.status(502).json({ error: directRes.error || `Error al convertir archivo (${result.stderr.slice(0, 120)})` });
          }
          return;
        }
        await sendFinalFile(directRes.mimeType);
        return;
      }

      await sendFinalFile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error en descarga/conversión.';
      if (!res.headersSent) {
        res.status(400).json({ error: msg });
      }
    }
  });

  // Android TWA / Capacitor APK Project Kit Exporter
  app.get('/api/android-apk-kit', (req, res) => {
    const rawOrigin = String(req.query.origin || '').trim();
    const fallbackOrigin = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
    let origin = fallbackOrigin;
    try {
      if (rawOrigin) origin = new URL(rawOrigin).origin;
    } catch {
      origin = fallbackOrigin;
    }
    const host = new URL(origin).hostname;

    const kit = {
      appName: 'Sonora',
      packageId: 'app.sonora.multimedia',
      origin,
      twaManifest: {
        packageId: 'app.sonora.multimedia',
        host,
        name: 'Sonora',
        launcherName: 'Sonora',
        display: 'standalone',
        themeColor: '#121212',
        navigationColor: '#121212',
        backgroundColor: '#121212',
        enableNotifications: true,
        startUrl: '/',
        iconUrl: `${origin}/pwa-512x512.png`,
        maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
        monochromeIconUrl: `${origin}/pwa-192x192.png`,
        splashScreenFadeOutDuration: 300,
        appVersionName: '1.1.5',
        appVersionCode: 115,
        webManifestUrl: `${origin}/manifest.webmanifest`,
      },
      capacitorConfig: {
        appId: 'app.sonora.multimedia',
        appName: 'Sonora',
        webDir: 'dist',
        server: {
          url: origin,
          cleartext: origin.startsWith('http://'),
        },
        android: {
          backgroundColor: '#121212',
          allowMixedContent: true,
        },
      },
      buildScript: `#!/usr/bin/env bash
# Opción A: Compilar APK TWA firmado desde el manifest PWA de Sonora
npx @bubblewrap/cli init --manifest="${origin}/manifest.webmanifest"
npx @bubblewrap/cli build
# Resultado: app-release-signed.apk listo para instalar en Android
`,
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="sonora-android-apk-kit.json"');
    res.send(JSON.stringify(kit, null, 2));
  });

  app.get('/api/apk-workflow', (_req, res) => {
    const wfPath = path.resolve(__dirname, '.github', 'workflows', 'build-android-apk.yml');
    if (!fs.existsSync(wfPath)) {
      res.status(404).json({ error: 'Archivo de flujo no encontrado.' });
      return;
    }
    res.setHeader('Content-Type', 'text/yaml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="build-android-apk.yml"');
    res.sendFile(wfPath);
  });

  // Probe external HTTP/HTTPS or HLS (.m3u8) URL
  app.post('/api/probe', async (req, res) => {
    try {
      const { url } = req.body as { url?: string };
      if (!url || typeof url !== 'string') {
        res.status(400).json({ error: 'URL requerida.' });
        return;
      }
      const parsed = await validateExternalUrl(url.trim());

      // Detect YouTube links pasted directly so users can play/download them seamlessly
      const host = parsed.hostname.toLowerCase();
      if (host.includes('youtube.com') || host === 'youtu.be') {
        const ytId =
          host === 'youtu.be'
            ? parsed.pathname.replace(/^\//, '').split('/')[0]
            : parsed.searchParams.get('v') ||
              parsed.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ||
              '';
        if (ytId) {
          let ytTitle = 'Video de YouTube';
          let ytArtist = 'YouTube';
          let ytCover = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
          try {
            const info = await yts(ytId);
            const first = info?.videos?.[0];
            if (first?.title) ytTitle = first.title;
            if (first?.author?.name) ytArtist = first.author.name;
            if (first?.thumbnail) ytCover = first.thumbnail;
          } catch {
            // fallback to defaults
          }
          res.json({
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
          });
          return;
        }
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);

      let response: Response;
      try {
        response = await fetch(parsed.toString(), {
          method: 'HEAD',
          signal: controller.signal,
          headers: { 'User-Agent': 'SonoraMediaClient/1.0' },
        });
        if (!response.ok || response.status === 405) {
          response = await fetch(parsed.toString(), {
            method: 'GET',
            signal: controller.signal,
            headers: {
              'User-Agent': 'SonoraMediaClient/1.0',
              Range: 'bytes=0-4095',
            },
          });
        }
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok && response.status !== 206) {
        res.status(422).json({ error: `El servidor remoto respondió con estado ${response.status}.` });
        return;
      }

      const contentType = (response.headers.get('content-type') || 'application/octet-stream').toLowerCase();
      const contentLengthHeader =
        response.headers.get('content-length') || response.headers.get('content-range')?.split('/')[1];
      const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
      const filename = guessFilename(parsed, contentType);
      const lowerUrl = parsed.pathname.toLowerCase();
      const isHls = lowerUrl.endsWith('.m3u8') || contentType.includes('mpegurl');
      const isVideo =
        isHls ||
        contentType.startsWith('video/') ||
        /\.(mp4|webm|mkv|mov|m4v)(\?|$)/i.test(lowerUrl);

      const hlsVariants: Array<{ bandwidth?: number; resolution?: string; uri: string }> = [];
      if (isHls) {
        const textResp = await fetch(parsed.toString(), { headers: { 'User-Agent': 'SonoraMediaClient/1.0' } });
        const playlist = await textResp.text();
        const lines = playlist.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].startsWith('#EXT-X-STREAM-INF:')) {
            const info = lines[i];
            const uriLine = lines[i + 1]?.trim();
            if (uriLine && !uriLine.startsWith('#')) {
              const bwMatch = /BANDWIDTH=(\d+)/.exec(info);
              const resMatch = /RESOLUTION=(\d+x\d+)/.exec(info);
              hlsVariants.push({
                bandwidth: bwMatch ? Number(bwMatch[1]) : undefined,
                resolution: resMatch ? resMatch[1] : undefined,
                uri: new URL(uriLine, parsed).toString(),
              });
            }
          }
        }
      }

      res.json({
        url: parsed.toString(),
        contentType,
        contentLength: Number.isFinite(contentLength) ? contentLength : null,
        filename,
        isHls,
        isVideo,
        hlsVariants,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo analizar el enlace.';
      res.status(400).json({ error: msg });
    }
  });

  // Proxy external media (supports Range + HLS playlist URL rewriting)
  app.get('/api/proxy', async (req, res) => {
    const upstreamCtrl = new AbortController();
    const onClientClose = () => {
      if (!res.writableEnded) {
        try {
          upstreamCtrl.abort();
        } catch {
          // ignore
        }
      }
    };
    req.on('close', onClientClose);
    res.on('close', onClientClose);

    try {
      const rawUrl = String(req.query.url || '');
      if (!rawUrl) {
        res.status(400).json({ error: 'URL requerida.' });
        return;
      }
      const parsed = await validateExternalUrl(rawUrl);
      const forwardHeaders: Record<string, string> = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': '*/*',
      };
      if (req.headers.range) {
        forwardHeaders['Range'] = String(req.headers.range);
      }

      let upstream = await fetch(parsed.toString(), {
        headers: forwardHeaders,
        signal: upstreamCtrl.signal,
      });
      if (!upstream.ok && (upstream.status === 403 || upstream.status === 400 || upstream.status === 406)) {
        const retryHeaders: Record<string, string> = { 'Accept': '*/*' };
        if (req.headers.range) retryHeaders['Range'] = String(req.headers.range);
        upstream = await fetch(parsed.toString(), {
          headers: retryHeaders,
          signal: upstreamCtrl.signal,
        });
      }
      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({ error: `Error remoto ${upstream.status}` });
        return;
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
      res.setHeader('Cache-Control', 'no-store');

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const isPlaylist =
        parsed.pathname.toLowerCase().endsWith('.m3u8') ||
        contentType.toLowerCase().includes('mpegurl');

      if (isPlaylist) {
        const text = await upstream.text();
        const rewritten = text
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/g, (_m, uri) => {
                const abs = new URL(uri, parsed).toString();
                return `URI="/api/proxy?url=${encodeURIComponent(abs)}"`;
              });
            }
            const abs = new URL(trimmed, parsed).toString();
            return `/api/proxy?url=${encodeURIComponent(abs)}`;
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        res.send(rewritten);
        return;
      }

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const acceptRanges = upstream.headers.get('accept-ranges');
      res.setHeader('Accept-Ranges', acceptRanges || 'bytes');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (req.query.download === '1') {
        const fname = String(req.query.filename || guessFilename(parsed, contentType)).replace(/["\r\n]/g, '');
        res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      const reader = upstream.body.getReader();
      upstreamCtrl.signal.addEventListener('abort', () => {
        reader.cancel().catch(() => {});
      }, { once: true });

      while (true) {
        if (res.destroyed || res.writableEnded || upstreamCtrl.signal.aborted) {
          reader.cancel().catch(() => {});
          break;
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value && !res.destroyed && !res.writableEnded) {
          const canContinue = res.write(Buffer.from(value));
          if (!canContinue && !res.destroyed && !res.writableEnded) {
            await new Promise<void>((resolve) => {
              const finish = () => {
                res.off('drain', finish);
                res.off('close', finish);
                resolve();
              };
              res.once('drain', finish);
              res.once('close', finish);
            });
          }
        }
      }
      if (!res.destroyed && !res.writableEnded) {
        res.end();
      }
    } catch (err) {
      if (upstreamCtrl.signal.aborted || res.destroyed || res.writableEnded) {
        return;
      }
      const msg = err instanceof Error ? err.message : 'Error al transmitir medio.';
      if (!res.headersSent) {
        res.status(400).json({ error: msg });
      } else {
        res.end();
      }
    } finally {
      req.off('close', onClientClose);
      res.off('close', onClientClose);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sonora server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
