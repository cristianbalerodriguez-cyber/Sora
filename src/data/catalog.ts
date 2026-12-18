import { EqPresetName, EqualizerSettings, MediaItem, Playlist } from '../types/media';

export const COVER_MIDNIGHT = '/src/assets/images/cover_midnight_vinyl_1797570869426.jpg';
export const COVER_COASTAL = '/src/assets/images/cover_coastal_echo_1797570868585.jpg';
export const COVER_URBAN = '/src/assets/images/cover_urban_tempo_1797570868676.jpg';
export const COVER_SOLAR = '/src/assets/images/cover_solar_synth_1797570867631.jpg';
export const COVER_LIVE = '/src/assets/images/cover_live_session_1797570868844.jpg';
export const COVER_CINEMA = '/src/assets/images/video_cinema_stage_1797570870163.jpg';

// Custom geometric SVG cover data-URLs for secondary catalog slots (zero broken images)
function svgCover(bg1: string, bg2: string, ring: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#g)"/>
    <circle cx="256" cy="256" r="142" fill="none" stroke="${ring}" stroke-width="2" opacity="0.45"/>
    <circle cx="256" cy="256" r="88" fill="none" stroke="${ring}" stroke-width="18" opacity="0.22"/>
    <circle cx="256" cy="256" r="26" fill="${ring}" opacity="0.85"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const COVER_NORDIC = svgCover('#12263A', '#0D131D', '#5CE1E6');
export const COVER_VELVET = svgCover('#2B1628', '#141118', '#E07A5F');

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_FREQ_LABELS = ['32Hz', '64Hz', '125Hz', '250Hz', '500Hz', '1kHz', '2kHz', '4kHz', '8kHz', '16kHz'];

export const EQ_PRESETS: Record<EqPresetName, number[]> = {
  Normal: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Clásica: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
  Dance: [5, 4, 2, 0, 0, -2, 2, 4, 4, 2],
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Folk: [2, 1, 0, 1, 2, 1, 0, 1, 2, 1],
  'Heavy Metal': [4, 3, 1, 0, -2, -1, 1, 3, 4, 3],
  'Hip Hop': [6, 5, 3, 1, -1, -1, 1, 2, 3, 3],
  Jazz: [3, 2, 1, 2, -1, -1, 0, 2, 3, 3],
  Pop: [-1, 1, 3, 4, 3, 0, -1, 1, 2, 3],
  Rock: [4, 3, 1, -1, -2, 0, 2, 3, 4, 4],
  Personalizado: [2, 1, 0, -1, 0, 2, 3, 2, 1, 2],
};

export const DEFAULT_EQUALIZER_SETTINGS: EqualizerSettings = {
  enabled: true,
  preset: 'Normal',
  bands: [...EQ_PRESETS.Normal],
  bassBoost: 20,
  virtualizer: 15,
  replayGain: true,
  crossfadeSeconds: 4,
};

export const ACCENT_COLORS = [
  { name: 'Verde Sonora', hex: '#1DB954' },
  { name: 'Ámbar Studio', hex: '#F59E0B' },
  { name: 'Cian Ártico', hex: '#06B6D4' },
  { name: 'Coral Vivo', hex: '#F43F5E' },
  { name: 'Índigo Nocturno', hex: '#6366F1' },
];

export const INITIAL_CATALOG: MediaItem[] = [
  {
    id: 'midnight-vinyl',
    title: 'Estudio de Medianoche',
    artist: 'Mateo Valdés',
    album: 'Cintas Analógicas Vol. I',
    year: 2025,
    duration: 46,
    genre: 'Lo-Fi & Synth',
    coverUrl: COVER_MIDNIGHT,
    accentColor: '#D97706',
    audioUrl: '/api/media/audio/midnight-vinyl',
    hasVideo: true,
    format: 'WAV Lossless',
    bitrate: '705 kbps',
    resolution: '1080p',
    sizeBytes: 4057244,
    isDownloaded: true,
    isFavorite: true,
    addedAt: Date.now() - 86400000 * 6,
    lastPlayedAt: Date.now() - 3600000,
  },
  {
    id: 'coastal-echo',
    title: 'Bruma del Atlántico',
    artist: 'Clara Nogueira',
    album: 'Acantilados',
    year: 2025,
    duration: 50,
    genre: 'Ambient Indie',
    coverUrl: COVER_COASTAL,
    accentColor: '#64748B',
    audioUrl: '/api/media/audio/coastal-echo',
    hasVideo: true,
    format: 'FLAC / Audio',
    bitrate: '320 kbps',
    resolution: '720p',
    sizeBytes: 4410044,
    isDownloaded: true,
    isFavorite: false,
    addedAt: Date.now() - 86400000 * 5,
    lastPlayedAt: Date.now() - 7200000,
  },
  {
    id: 'urban-tempo',
    title: 'Lluvia en Shibuya',
    artist: 'Kaito & Solis',
    album: 'Noches de Neón Tenue',
    year: 2026,
    duration: 44,
    genre: 'Hip Hop Instrumental',
    coverUrl: COVER_URBAN,
    accentColor: '#10B981',
    audioUrl: '/api/media/audio/urban-tempo',
    hasVideo: true,
    format: 'MP3 320',
    bitrate: '320 kbps',
    resolution: '1080p',
    sizeBytes: 3880844,
    isDownloaded: false,
    isFavorite: true,
    addedAt: Date.now() - 86400000 * 4,
    lastPlayedAt: Date.now() - 10800000,
  },
  {
    id: 'solar-synth',
    title: 'Eclipse de Obsidiana',
    artist: 'Taller Bauhaus',
    album: 'Geometría Sonora',
    year: 2025,
    duration: 48,
    genre: 'Electrónica',
    coverUrl: COVER_SOLAR,
    accentColor: '#EA580C',
    audioUrl: '/api/media/audio/solar-synth',
    hasVideo: false,
    format: 'M4A AAC',
    bitrate: '256 kbps',
    sizeBytes: 4233644,
    isDownloaded: true,
    isFavorite: false,
    addedAt: Date.now() - 86400000 * 3,
    lastPlayedAt: Date.now() - 18000000,
  },
  {
    id: 'live-session',
    title: 'Sesión Acústica en Vivo (Video)',
    artist: 'Bruno Salgado',
    album: 'Sala Central Directo',
    year: 2026,
    duration: 52,
    genre: 'Acústico',
    coverUrl: COVER_LIVE,
    accentColor: '#CA8A04',
    audioUrl: '/api/media/audio/live-session',
    hasVideo: true,
    format: 'MP4 HD',
    bitrate: '320 kbps',
    resolution: '1080p',
    sizeBytes: 4586444,
    isDownloaded: true,
    isFavorite: true,
    addedAt: Date.now() - 86400000 * 2,
    lastPlayedAt: Date.now() - 25000000,
  },
  {
    id: 'cinema-stage',
    title: 'Escenario en Sombras (Videoclip)',
    artist: 'Valeria Cruz',
    album: 'Directo Anamórfico',
    year: 2026,
    duration: 54,
    genre: 'Rock Alternativo',
    coverUrl: COVER_CINEMA,
    accentColor: '#B45309',
    audioUrl: '/api/media/audio/cinema-stage',
    hasVideo: true,
    format: 'MP4 1080p',
    bitrate: '320 kbps',
    resolution: '1080p',
    sizeBytes: 4762844,
    isDownloaded: true,
    isFavorite: false,
    addedAt: Date.now() - 86400000,
    lastPlayedAt: Date.now() - 32000000,
  },
  {
    id: 'nordic-pulse',
    title: 'Pulso Nórdico',
    artist: 'Soren & Vega',
    album: 'Frecuencias Polares',
    year: 2025,
    duration: 45,
    genre: 'Deep House',
    coverUrl: COVER_NORDIC,
    accentColor: '#06B6D4',
    audioUrl: '/api/media/audio/nordic-pulse',
    hasVideo: true,
    format: 'Opus',
    bitrate: '192 kbps',
    resolution: '720p',
    sizeBytes: 3969044,
    isDownloaded: false,
    isFavorite: false,
    addedAt: Date.now() - 86400000 * 7,
  },
  {
    id: 'velvet-horizon',
    title: 'Horizonte Terciopelo',
    artist: 'Cuarteto Brisa',
    album: 'Sesiones Tardías',
    year: 2024,
    duration: 48,
    genre: 'Jazz Contemporáneo',
    coverUrl: COVER_VELVET,
    accentColor: '#E07A5F',
    audioUrl: '/api/media/audio/velvet-horizon',
    hasVideo: false,
    format: 'WAV',
    bitrate: '705 kbps',
    sizeBytes: 4233644,
    isDownloaded: false,
    isFavorite: false,
    addedAt: Date.now() - 86400000 * 8,
  },
];

export const INITIAL_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-focus',
    name: 'Sesión Nocturna Studio',
    description: 'Sintetizadores cálidos, lo-fi y pistas instrumentales para concentrarse.',
    coverUrl: COVER_MIDNIGHT,
    trackIds: ['midnight-vinyl', 'urban-tempo', 'solar-synth', 'velvet-horizon'],
    createdAt: Date.now() - 86400000 * 10,
  },
  {
    id: 'pl-videos',
    name: 'Videoclips y Directos HD',
    description: 'Sesiones grabadas en vivo con soporte instantáneo Audio / Video.',
    coverUrl: COVER_CINEMA,
    trackIds: ['cinema-stage', 'live-session', 'midnight-vinyl', 'urban-tempo'],
    createdAt: Date.now() - 86400000 * 8,
  },
  {
    id: 'pl-offline',
    name: 'Descargas sin Conexión',
    description: 'Tu bóveda local de pistas lossless y videos guardados.',
    coverUrl: COVER_COASTAL,
    trackIds: ['coastal-echo', 'solar-synth', 'live-session', 'cinema-stage'],
    createdAt: Date.now() - 86400000 * 5,
  },
  {
    id: 'pl-pulse',
    name: 'Ritmo Urbano & House',
    description: 'Bajos profundos ideales para probar el Bass Boost del ecualizador.',
    coverUrl: COVER_URBAN,
    trackIds: ['urban-tempo', 'nordic-pulse', 'solar-synth'],
    createdAt: Date.now() - 86400000 * 3,
  },
];

export const FLUTTER_ARCHITECTURE_DOCS = {
  folderTree: `lib/
├── core/
│   ├── audio/
│   │   ├── sonora_audio_handler.dart       # audio_service + just_audio (Foreground Service)
│   │   └── equalizer_engine.dart           # AndroidEqualizer / LoudnessEnhancer / Crossfade
│   ├── database/
│   │   ├── app_database.dart               # Drift (SQLite) / Isar schemas
│   │   └── tables/
│   │       ├── songs_table.dart
│   │       ├── playlists_table.dart
│   │       ├── download_tasks_table.dart
│   │       └── equalizer_settings_table.dart
│   ├── network/
│   │   └── dio_download_client.dart        # Chunked range resume & HLS/M3U8 parser
│   └── theme/
│       └── sonora_theme.dart               # #121212 / #181818 / #1DB954 dynamic tokens
├── features/
│   ├── home/
│   │   ├── data/repositories/media_repository_impl.dart
│   │   ├── domain/entities/media_item.dart
│   │   └── presentation/
│   │       ├── pages/home_page.dart
│   │       └── widgets/mini_player_bar.dart
│   ├── player/
│   │   └── presentation/
│   │       ├── pages/full_player_page.dart # Audio / Video seamless switcher
│   │       └── pages/equalizer_page.dart
│   ├── search/
│   │   └── presentation/pages/search_page.dart
│   ├── library/
│   │   └── presentation/pages/library_page.dart
│   └── downloads/
│       └── presentation/
│           ├── pages/downloads_page.dart
│           └── widgets/format_quality_sheet.dart
└── main.dart`,

  databaseSchema: `// Drift (SQLite) — lib/core/database/tables/songs_table.dart
import 'package:drift/drift.dart';

class Songs extends Table {
  TextColumn get id => text()();
  TextColumn get title => text()();
  TextColumn get artist => text()();
  TextColumn get album => text()();
  IntColumn get year => integer().nullable()();
  IntColumn get durationMs => integer()();
  TextColumn get localAudioPath => text().nullable()();
  TextColumn get localVideoPath => text().nullable()();
  TextColumn get remoteUrl => text().nullable()();
  TextColumn get coverArtPath => text().nullable()();
  BoolColumn get hasVideo => boolean().withDefault(const Constant(false))();
  BoolColumn get isFavorite => boolean().withDefault(const Constant(false))();
  BoolColumn get isDownloaded => boolean().withDefault(const Constant(false))();
  DateTimeColumn get lastPlayedAt => dateTime().nullable()();
  @override
  Set<Column> get primaryKey => {id};
}

class Playlists extends Table {
  TextColumn get id => text()();
  TextColumn get name => text()();
  TextColumn get description => text().withDefault(const Constant(''))();
  TextColumn get coverPath => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();
  @override
  Set<Column> get primaryKey => {id};
}

class PlaylistTracks extends Table {
  TextColumn get playlistId => text().references(Playlists, #id)();
  TextColumn get songId => text().references(Songs, #id)();
  IntColumn get position => integer()();
  @override
  Set<Column> get primaryKey => {playlistId, songId};
}

class DownloadTasks extends Table {
  TextColumn get id => text()();
  TextColumn get url => text()();
  TextColumn get targetPath => text()();
  TextColumn get mediaType => text()(); // 'audio' | 'video'
  TextColumn get format => text()();    // 'MP3' | 'M4A' | 'Opus' | 'MP4'
  TextColumn get quality => text()();   // '320kbps' | '1080p'
  IntColumn get downloadedBytes => integer().withDefault(const Constant(0))();
  IntColumn get totalBytes => integer().withDefault(const Constant(0))();
  TextColumn get status => text()();    // queued, running, paused, completed, failed
  @override
  Set<Column> get primaryKey => {id};
}

class EqualizerProfiles extends Table {
  TextColumn get id => text()();
  TextColumn get presetName => text()();
  TextColumn get bandGainsJson => text()(); // JSON array de 10 bandas en dB
  IntColumn get bassBoostStrength => integer().withDefault(const Constant(0))();
  IntColumn get virtualizerStrength => integer().withDefault(const Constant(0))();
  BoolColumn get replayGainEnabled => boolean().withDefault(const Constant(true))();
  IntColumn get crossfadeSeconds => integer().withDefault(const Constant(4))();
  @override
  Set<Column> get primaryKey => {id};
}`,

  manifestPermissions: `<!-- android/app/src/main/AndroidManifest.xml -->
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Red y Streaming -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />

    <!-- Reproducción en Segundo Plano y Pantalla Apagada -->
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <!-- Almacenamiento Local Android 13+ y Legado -->
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE"
        android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"
        android:maxSdkVersion="29" />

    <application android:label="Sonora" android:usesCleartextTraffic="true">
        <service
            android:name="com.ryanheise.audioservice.AudioService"
            android:foregroundServiceType="mediaPlayback"
            android:exported="true">
            <intent-filter>
                <action android:name="android.media.browse.MediaBrowserService" />
            </intent-filter>
        </service>
        <receiver
            android:name="com.ryanheise.audioservice.MediaButtonReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MEDIA_BUTTON" />
            </intent-filter>
        </receiver>
    </application>
</manifest>

<!-- ios/Runner/Info.plist (Claves Requeridas) -->
<key>UIBackgroundModes</key>
<array>
    <string>audio</string>
    <string>fetch</string>
</array>
<key>NSMicrophoneUsageDescription</key>
<string>No requerido; solo salida de audio y ecualizador.</string>
<key>NSAppleMusicUsageDescription</key>
<string>Acceso para importar tus pistas locales a Sonora.</string>`,

  audioHandlerCode: `// lib/core/audio/sonora_audio_handler.dart
import 'package:audio_service/audio_service.dart';
import 'package:just_audio/just_audio.dart';
import 'package:audio_session/audio_session.dart';

class SonoraAudioHandler extends BaseAudioHandler with QueueHandler, SeekHandler {
  final AudioPlayer _player;
  final AndroidEqualizer _equalizer;
  final AndroidLoudnessEnhancer _loudnessEnhancer;

  SonoraAudioHandler()
      : _equalizer = AndroidEqualizer(),
        _loudnessEnhancer = AndroidLoudnessEnhancer(),
        _player = AudioPlayer(
          audioPipeline: AudioPipeline(
            androidAudioEffects: [
              // Ecualizador nativo hardware/DSP de 5 a 10 bandas + ReplayGain
            ],
          ),
        ) {
    _initSession();
    _player.playbackEventStream.map(_transformEvent).pipe(playbackState);
  }

  Future<void> _initSession() async {
    final session = await AudioSession.instance;
    await session.configure(const AudioSessionConfiguration.music());
    // Manejo inteligente de Audio Focus (llamadas, notificaciones, Bluetooth)
    session.interruptionEventStream.listen((event) {
      if (event.begin) {
        if (event.type == AudioInterruptionType.duck) {
          _player.setVolume(0.25);
        } else {
          pause();
        }
      } else {
        _player.setVolume(1.0);
        if (event.type == AudioInterruptionType.pause) play();
      }
    });
    session.becomingNoisyEventStream.listen((_) => pause());
  }

  @override
  Future<void> play() => _player.play();

  @override
  Future<void> pause() => _player.pause();

  @override
  Future<void> seek(Duration position) => _player.seek(position);

  @override
  Future<void> skipToNext() => _player.seekToNext();

  @override
  Future<void> skipToPrevious() => _player.seekToPrevious();

  PlaybackState _transformEvent(PlaybackEvent event) {
    return PlaybackState(
      controls: [
        MediaControl.skipToPrevious,
        if (_player.playing) MediaControl.pause else MediaControl.play,
        MediaControl.skipToNext,
      ],
      systemActions: const {
        MediaAction.seek,
        MediaAction.seekForward,
        MediaAction.seekBackward,
      },
      androidCompactActionIndices: const [0, 1, 2],
      processingState: const {
        ProcessingState.idle: AudioProcessingState.idle,
        ProcessingState.loading: AudioProcessingState.loading,
        ProcessingState.buffering: AudioProcessingState.buffering,
        ProcessingState.ready: AudioProcessingState.ready,
        ProcessingState.completed: AudioProcessingState.completed,
      }[_player.processingState]!,
      playing: _player.playing,
      updatePosition: _player.position,
      bufferedPosition: _player.bufferedPosition,
      speed: _player.speed,
    );
  }
}`,
};
