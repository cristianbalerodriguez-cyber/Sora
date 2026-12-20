import React, { useEffect, useState } from 'react';
import { Download, Music, Video, X, HardDrive, Loader2, CheckCircle2 } from 'lucide-react';
import {
  AudioBitrate,
  AudioCodecFormat,
  DownloadChoice,
  MultiSourceResult,
  VideoResolution,
} from '../types/media';
import { isPreviewUrl, resolveFullMediaForTrack } from '../services/clientMediaApi';

export interface DownloadSheetTarget {
  mediaId?: string;
  url: string;
  youtubeId?: string;
  sourceApp?: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl: string;
  hasVideo: boolean;
  sizeBytes?: number;
  isFullTrack?: boolean;
  expectedDuration?: number;
  userAgent?: string;
}

interface FormatQualitySheetProps {
  item: DownloadSheetTarget | null;
  onClose: () => void;
  onConfirm: (choice: DownloadChoice, resolvedTarget: DownloadSheetTarget) => void;
}

const AUDIO_FORMATS: AudioCodecFormat[] = ['MP3', 'M4A', 'Opus'];
const AUDIO_BITRATES: AudioBitrate[] = ['128 kbps', '192 kbps', '320 kbps'];
const VIDEO_RESOLUTIONS: VideoResolution[] = ['360p', '480p', '720p', '1080p'];

export const FormatQualitySheet: React.FC<FormatQualitySheetProps> = ({ item, onClose, onConfirm }) => {
  const [mode, setMode] = useState<'audio' | 'video'>('audio');
  const [audioFormat, setAudioFormat] = useState<AudioCodecFormat>('MP3');
  const [audioBitrate, setAudioBitrate] = useState<AudioBitrate>('320 kbps');
  const [videoResolution, setVideoResolution] = useState<VideoResolution>('1080p');
  const [saveToDevice, setSaveToDevice] = useState<boolean>(true);
  const [saveToVault, setSaveToVault] = useState<boolean>(true);

  const [resolvingYt, setResolvingYt] = useState(false);
  const [ytDirectAudio, setYtDirectAudio] = useState<string | null>(null);
  const [ytDirectVideo, setYtDirectVideo] = useState<string | null>(null);
  const [ytDirectUa, setYtDirectUa] = useState<string | undefined>(undefined);
  const [resolvedFull, setResolvedFull] = useState(false);
  const [resolvedLabel, setResolvedLabel] = useState<string | null>(null);
  const [ytNote, setYtNote] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<MultiSourceResult[]>([]);
  const [selectedAltId, setSelectedAltId] = useState<string | null>(null);

  const needsFullUpgrade = Boolean(
    item &&
      (!item.url ||
        /youtube\.com\/|youtu\.be\//i.test(item.url) ||
        isPreviewUrl(item.url) ||
        item.isFullTrack === false ||
        Boolean(item.youtubeId))
  );

  useEffect(() => {
    if (!item) return;
    setResolvingYt(false);
    setYtDirectAudio(null);
    setYtDirectVideo(null);
    setYtDirectUa(undefined);
    setResolvedFull(false);
    setResolvedLabel(null);
    setYtNote(null);
    setAlternatives([]);
    setSelectedAltId(null);

    if (needsFullUpgrade) {
      let cancelled = false;
      setResolvingYt(true);
      resolveFullMediaForTrack({
        youtubeId: item.youtubeId,
        title: item.title,
        artist: item.artist,
        sourceUrl: item.url,
        mode,
        expectedDuration: item.expectedDuration,
        allowAnyFallback: false,
      })
        .then((data) => {
          if (cancelled) return;
          if (data.url) {
            if (mode === 'video') setYtDirectVideo(data.url);
            else setYtDirectAudio(data.url);
            setYtDirectUa(data.userAgent);
            setResolvedFull(true);
            setResolvedLabel(data.resolvedSource || 'Fuente completa');
            if (data.alternatives.length > 0) {
              setAlternatives(data.alternatives);
            }
          } else {
            const alts: MultiSourceResult[] = Array.isArray(data.alternatives)
              ? data.alternatives.filter((a) => a.isFullTrack && (!a.duration || a.duration > 35))
              : [];
            setAlternatives(alts);
            if (alts.length > 0) {
              setSelectedAltId(alts[0].id);
            } else {
              setYtNote(
                item.youtubeId
                  ? 'Esta canción solo está en YouTube y la vista previa web está bloqueada por YouTube. Para descargarla exacta, ábrela desde el APK Sonora v1.1.5 en tu teléfono.'
                  : 'Solo mostramos canciones originales completas. No se encontró versión completa para este título todavía; prueba buscar otro resultado o pegar un enlace directo.'
              );
            }
          }
        })
        .catch(() => {
          if (!cancelled) {
            setYtNote('No se pudo obtener la versión completa en este momento.');
          }
        })
        .finally(() => {
          if (!cancelled) setResolvingYt(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [item, mode, needsFullUpgrade]);

  if (!item) return null;

  const selectedAlt = alternatives.find((a) => a.id === selectedAltId) || null;
  const ytFallbackUrl = item.youtubeId ? `https://www.youtube.com/watch?v=${item.youtubeId}` : '';
  const effectiveUrl =
    mode === 'video'
      ? ytDirectVideo || ytDirectAudio || selectedAlt?.videoStreamUrl || selectedAlt?.audioStreamUrl || item.url || ytFallbackUrl
      : ytDirectAudio || selectedAlt?.audioStreamUrl || selectedAlt?.videoStreamUrl || item.url || ytFallbackUrl;

  const canStart = Boolean(effectiveUrl) && !resolvingYt;

  const estimatedMb =
    mode === 'audio'
      ? audioBitrate === '320 kbps'
        ? '7.4 MB'
        : audioBitrate === '192 kbps'
          ? '4.5 MB'
          : '3.1 MB'
      : videoResolution === '1080p'
        ? '38.2 MB'
        : videoResolution === '720p'
          ? '21.6 MB'
          : videoResolution === '480p'
            ? '12.4 MB'
            : '7.8 MB';

  const handleConfirm = () => {
    if (!effectiveUrl) return;
    const altEffectiveUrl = selectedAlt
      ? mode === 'video'
        ? selectedAlt.videoStreamUrl || selectedAlt.audioStreamUrl || selectedAlt.externalPageUrl || effectiveUrl
        : selectedAlt.audioStreamUrl || selectedAlt.videoStreamUrl || selectedAlt.externalPageUrl || effectiveUrl
      : effectiveUrl;

    const resolvedTarget: DownloadSheetTarget = selectedAlt
      ? {
          mediaId: selectedAlt.id,
          url: altEffectiveUrl,
          youtubeId: selectedAlt.youtubeId,
          sourceApp: selectedAlt.sourceApp,
          title: selectedAlt.title,
          artist: selectedAlt.artist,
          album: selectedAlt.album,
          coverUrl: selectedAlt.coverUrl || item.coverUrl,
          hasVideo: selectedAlt.hasVideo || mode === 'video',
          sizeBytes: item.sizeBytes,
          isFullTrack: selectedAlt.isFullTrack,
          expectedDuration: selectedAlt.duration || item.expectedDuration,
        }
      : {
          ...item,
          url: effectiveUrl,
          isFullTrack: resolvedFull || (Boolean(effectiveUrl) && !isPreviewUrl(effectiveUrl)),
          userAgent: ytDirectUa || item.userAgent,
        };

    onConfirm(
      {
        mode,
        audioFormat,
        audioBitrate,
        videoResolution,
        saveToDevice,
        saveToVault,
      },
      resolvedTarget
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-xl max-h-[92vh] overflow-y-auto bg-[#181818] border-t md:border border-white/10 rounded-t-3xl md:rounded-2xl p-6 pb-8 md:pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-white/20 rounded-full mx-auto mb-5 md:hidden" />

        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={item.coverUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-lg object-cover bg-[#242424] shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white truncate">{item.title}</h3>
              <p className="text-sm text-zinc-400 truncate">
                {item.artist}
                {item.sourceApp ? ` · ${item.sourceApp}` : ''}
              </p>
              <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                Conversión real FFmpeg · Tamaño est. {estimatedMb}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* YouTube stream resolution / multi-app matching */}
        {resolvingYt && (
          <div className="mb-4 p-3.5 rounded-xl bg-[#121212] border border-white/10 flex items-center gap-3 text-xs text-zinc-300">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--sonora-accent)] shrink-0" />
            <span>Preparando descarga completa de video/audio y buscando la mejor calidad...</span>
          </div>
        )}

        {!resolvingYt && (resolvedFull || ytDirectAudio || ytDirectVideo) && (
          <div className="mb-4 p-3.5 rounded-xl bg-[var(--sonora-accent)]/10 border border-[var(--sonora-accent)]/35 flex items-center gap-2.5 text-xs text-[var(--sonora-accent)] font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {mode === 'video'
                ? `Video completo MP4 listo (${resolvedLabel || 'HD'}) para descargar en tu dispositivo.`
                : `Canción completa lista (${resolvedLabel || 'Calidad máxima'}) para descargar sin conexión.`}
            </span>
          </div>
        )}

        {alternatives.length > 0 && (
          <div className="mb-4 p-3.5 rounded-xl bg-[#121212] border border-white/10 space-y-2.5">
            <p className="text-xs font-semibold text-zinc-200">
              Elige la versión completa para descargar sin conexión:
            </p>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {alternatives.map((alt) => {
                const selected = alt.id === selectedAltId;
                return (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => setSelectedAltId(alt.id)}
                    className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)]/10'
                        : 'border-white/5 bg-[#181818] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={alt.coverUrl || item.coverUrl}
                        alt={alt.title}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-md object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">{alt.title}</p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {alt.sourceApp} · {alt.isFullTrack ? 'Canción completa' : 'Avance 30s'} · {alt.artist}
                        </p>
                      </div>
                    </div>
                    {selected && <CheckCircle2 className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {ytNote && alternatives.length === 0 && (
          <div className="mb-4 p-3.5 rounded-xl bg-[#121212] border border-white/10">
            <p className="text-xs text-amber-400">{ytNote}</p>
          </div>
        )}

        {/* Mode selector: Audio vs Video + Audio */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-[#121212] rounded-xl mb-5">
          <button
            type="button"
            onClick={() => setMode('audio')}
            className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              mode === 'audio' ? 'bg-[#282828] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>Audio (MP3 / M4A)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('video')}
            className={`min-h-[44px] flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              mode === 'video' ? 'bg-[#282828] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Video MP4 HD</span>
          </button>
        </div>

        {mode === 'audio' ? (
          <div className="space-y-4">
            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2">Formato de audio</p>
              <div className="grid grid-cols-3 gap-2">
                {AUDIO_FORMATS.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setAudioFormat(fmt)}
                    className={`min-h-[44px] rounded-xl text-sm font-semibold border transition-colors ${
                      audioFormat === fmt
                        ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)]/15 text-white'
                        : 'border-white/10 bg-[#202020] text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-400 mb-2">Calidad / Tasa de bits (hasta la mejor calidad)</p>
              <div className="grid grid-cols-3 gap-2">
                {AUDIO_BITRATES.map((br) => (
                  <button
                    key={br}
                    type="button"
                    onClick={() => setAudioBitrate(br)}
                    className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-colors tabular-nums ${
                      audioBitrate === br
                        ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)]/15 text-white'
                        : 'border-white/10 bg-[#202020] text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {br === '320 kbps' ? '320 kbps (Máx)' : br}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-medium text-zinc-400">Resolución de Video MP4 (hasta 1080p HD)</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VIDEO_RESOLUTIONS.map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setVideoResolution(res)}
                  className={`min-h-[44px] rounded-xl text-sm font-semibold border transition-colors tabular-nums ${
                    videoResolution === res
                      ? 'border-[var(--sonora-accent)] bg-[var(--sonora-accent)]/15 text-white'
                      : 'border-white/10 bg-[#202020] text-zinc-300 hover:border-white/25'
                  }`}
                >
                  {res === '1080p' ? '1080p HD' : res}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Save to Vault + Save to device toggles */}
        <div className="mt-5 space-y-2.5">
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#121212] border border-white/5 cursor-pointer">
            <div className="flex items-center gap-3 min-w-0">
              <HardDrive className="w-5 h-5 text-[var(--sonora-accent)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-white">Agregar al Archivo Especial de Sonora (Bóveda)</p>
                <p className="text-xs text-zinc-400">Guarda la canción completa dentro de la app para disfrutarla siempre</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={saveToVault}
              onChange={(e) => setSaveToVault(e.target.checked)}
              className="w-5 h-5 accent-[var(--sonora-accent)] rounded cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#121212] border border-white/5 cursor-pointer">
            <div className="flex items-center gap-3 min-w-0">
              <Download className="w-5 h-5 text-zinc-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-white">Descargar también archivo en el dispositivo</p>
                <p className="text-xs text-zinc-400">Descarga directa como .mp3 o .mp4 a tu carpeta de descargas</p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={saveToDevice}
              onChange={(e) => setSaveToDevice(e.target.checked)}
              className="w-5 h-5 accent-[var(--sonora-accent)] rounded cursor-pointer shrink-0"
            />
          </label>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl bg-[#242424] hover:bg-[#2E2E2E] text-sm font-semibold text-white transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canStart}
            onClick={handleConfirm}
            className="flex-[1.6] min-h-[48px] rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 disabled:opacity-45 text-sm font-bold text-black flex items-center justify-center gap-2 transition-all"
          >
            <Download className="w-4 h-4" />
            <span>{resolvingYt ? 'Buscando flujos...' : 'Iniciar descarga'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
