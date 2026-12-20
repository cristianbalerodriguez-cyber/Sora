export type TabId = 'home' | 'search' | 'library' | 'downloads';

export type MediaKind = 'audio' | 'video';

export type AudioCodecFormat = 'MP3' | 'M4A' | 'Opus' | 'WAV' | 'FLAC';
export type AudioBitrate = '128 kbps' | '192 kbps' | '320 kbps';
export type VideoResolution = '360p' | '480p' | '720p' | '1080p';

export interface MediaItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  duration: number; // seconds
  genre: string;
  coverUrl: string;
  accentColor: string;
  audioUrl: string;
  videoUrl?: string;
  youtubeId?: string;
  sourceApp?: string;
  versionLabel?: string;
  hasVideo: boolean;
  isHls?: boolean;
  format: string;
  bitrate?: string;
  resolution?: string;
  sizeBytes?: number;
  isDownloaded: boolean;
  isLocalImport?: boolean;
  isFavorite?: boolean;
  isFullTrack?: boolean;
  sourceUrl?: string;
  addedAt: number;
  lastPlayedAt?: number;
}

export interface VaultEntry {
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

export interface Playlist {
  id: string;
  name: string;
  description: string;
  coverUrl: string;
  trackIds: string[];
  createdAt: number;
}

export type DownloadStatus = 'queued' | 'downloading' | 'paused' | 'completed' | 'error' | 'canceled';

export interface DownloadChoice {
  mode: 'audio' | 'video';
  audioFormat: AudioCodecFormat;
  audioBitrate: AudioBitrate;
  videoResolution: VideoResolution;
  saveToDevice: boolean;
  saveToVault: boolean;
}

export interface DownloadTask {
  id: string;
  mediaId: string;
  title: string;
  artist: string;
  coverUrl: string;
  sourceUrl: string;
  filename: string;
  mode: 'audio' | 'video';
  formatLabel: string;
  qualityLabel: string;
  status: DownloadStatus;
  progress: number; // 0-100
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  errorMessage?: string;
  saveToDevice: boolean;
  vaultFilename?: string;
  downloadBlobUrl?: string;
  youtubeId?: string;
  isFullTrack?: boolean;
  expectedDuration?: number;
  userAgent?: string;
  createdAt: number;
}

export type EqPresetName =
  | 'Normal'
  | 'Clásica'
  | 'Dance'
  | 'Flat'
  | 'Folk'
  | 'Heavy Metal'
  | 'Hip Hop'
  | 'Jazz'
  | 'Pop'
  | 'Rock'
  | 'Personalizado';

export interface EqualizerSettings {
  enabled: boolean;
  preset: EqPresetName;
  bands: number[]; // 10 bands in dB (-12 to +12)
  bassBoost: number; // 0 to 100
  virtualizer: number; // 0 to 100
  replayGain: boolean;
  crossfadeSeconds: number; // 0 to 12
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface SearchHistoryEntry {
  id: string;
  query: string;
  timestamp: number;
}

export type HomeBgType = 'preset' | 'color' | 'image';

export type AvatarType = 'skin' | 'image';

export interface AppSettings {
  accentColor: string;
  audioFocusDucking: boolean;
  keepScreenAwakeVideo: boolean;
  autoImportDownloads: boolean;
  homeBgType: HomeBgType;
  homeBgPreset: string;
  homeBgColor: string;
  homeBgDim: number; // 0 to 85
  homeBgBlur: number; // 0 to 20
  avatarType: AvatarType;
  avatarSkinId: string;
  avatarLetter: string;
  profileName: string;
  playButtonSkinId: string;
  visualizerBarSkinId: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timestamp: number;
  read: boolean;
}
