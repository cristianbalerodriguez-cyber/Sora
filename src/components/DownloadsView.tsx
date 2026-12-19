import React from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Pause,
  Play,
  RotateCw,
  Trash2,
  X,
  Video,
  Music,
  Package,
  Upload,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { DownloadTask, MediaItem, VaultEntry } from '../types/media';
import { PermissionState, isLocalWebviewWithoutBackend } from '../services/nativeAndroid';
import { COVER_MIDNIGHT } from '../data/catalog';
import { formatTime } from './MiniPlayer';

interface DownloadsViewProps {
  tasks: DownloadTask[];
  offlineTracks: MediaItem[];
  vaultItems: VaultEntry[];
  vaultBytes: number;
  storageBytes: number;
  mediaPermission: PermissionState;
  onRequestMediaPermissions: () => void;
  onPauseTask: (id: string) => void;
  onResumeTask: (id: string) => void;
  onRetryTask: (id: string) => void;
  onCancelTask: (id: string) => void;
  onClearCompleted: () => void;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayVaultEntry: (entry: VaultEntry, mode?: 'audio' | 'video') => void;
  onDeleteVaultEntry: (id: string) => void;
  onDeleteOfflineTrack: (id: string) => void;
  onImportSonorapack: (file: File) => void;
  onOpenDownloadSheet: (track: MediaItem) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  tasks,
  offlineTracks,
  vaultItems,
  vaultBytes,
  storageBytes,
  mediaPermission,
  onRequestMediaPermissions,
  onPauseTask,
  onResumeTask,
  onRetryTask,
  onCancelTask,
  onClearCompleted,
  onPlayTrack,
  onPlayVaultEntry,
  onDeleteVaultEntry,
  onDeleteOfflineTrack,
  onImportSonorapack,
  onOpenDownloadSheet,
}) => {
  const activeTasks = tasks.filter((t) => t.status !== 'canceled');
  const hasCompleted = activeTasks.some((t) => t.status === 'completed');
  const standaloneApk = isLocalWebviewWithoutBackend();

  return (
    <div className="space-y-8 pb-8">
      <header className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Descargas y Archivo Especial Sonora
          </h1>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            Bóveda dedicada de canciones completas ({formatBytes(vaultBytes)}) · Caché local ({formatBytes(storageBytes)})
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasCompleted && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="min-h-[40px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-zinc-200 transition-colors"
            >
              Limpiar completadas
            </button>
          )}
        </div>
      </header>

      {/* Media & MP3 Storage Permission Request Banner */}
      {mediaPermission !== 'granted' ? (
        <section className="rounded-2xl bg-[var(--sonora-accent)]/10 border border-[var(--sonora-accent)]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--sonora-accent)]/20 flex items-center justify-center text-[var(--sonora-accent)] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">
                Permitir descargas de MP3, audio y video en tu teléfono
              </h2>
              <p className="text-xs text-zinc-300 mt-0.5 leading-relaxed">
                {mediaPermission === 'denied'
                  ? 'El permiso fue rechazado anteriormente. Tócalo para volver a solicitarlo o habilítalo en Ajustes → Apps → Sonora → Permisos.'
                  : 'Concede permiso de almacenamiento multimedia para guardar canciones completas y videos en tu carpeta Documents/Sonora y escucharlos sin internet.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRequestMediaPermissions}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Conceder permiso</span>
          </button>
        </section>
      ) : (
        <section className="rounded-2xl bg-[#181818] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-zinc-200 min-w-0">
            <WifiOff className="w-4 h-4 text-[var(--sonora-accent)] shrink-0" />
            <span className="truncate">
              Permiso activo · {offlineTracks.length} {offlineTracks.length === 1 ? 'pista lista' : 'pistas listas'} para escuchar sin conexión
              {standaloneApk ? ' (guardadas en Sonora y Documents/Sonora)' : ''}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--sonora-accent)] shrink-0">Activo</span>
        </section>
      )}

      {/* Special App Archive (.sonorapack & sonora_vault/vault_manifest.json) */}
      <section className="rounded-2xl bg-[#181818] border border-white/10 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#242424] flex items-center justify-center text-[var(--sonora-accent)] shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Archivo Especial de Sonora (Canciones Completas)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">
                Cada canción o video completo descargado se guarda automáticamente en el archivo maestro de la app{' '}
                <span className="font-mono text-zinc-300">sonora_vault/vault_manifest.json</span>. También puedes exportar o cargar toda tu colección en un único archivo portátil <span className="font-mono text-zinc-300">.sonorapack</span>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/api/vault/export"
              download="sonora_coleccion.sonorapack"
              className="min-h-[42px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-2 transition-all whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Exportar .sonorapack</span>
            </a>

            <label className="min-h-[42px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap">
              <Upload className="w-4 h-4" />
              <span>Cargar .sonorapack</span>
              <input
                type="file"
                accept=".sonorapack,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    onImportSonorapack(file);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Saved Complete Tracks in Vault */}
        {vaultItems.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#121212] border border-white/5 text-xs text-zinc-400">
            Tu Archivo Especial aún no tiene descargas guardadas. Busca cualquier canción o video y pulsa <strong>Descargar</strong> para añadirla aquí automáticamente.
          </div>
        ) : (
          <div className="divide-y divide-white/5 rounded-xl bg-[#121212] border border-white/5 overflow-hidden">
            {vaultItems.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onPlayVaultEntry(entry, entry.hasVideo ? 'video' : 'audio')}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                >
                  <img
                    src={entry.coverUrl || COVER_MIDNIGHT}
                    alt={entry.title}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-lg object-cover bg-[#242424] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{entry.title}</p>
                    <p className="text-xs text-zinc-400 truncate tabular-nums">
                      {entry.artist} · {entry.format} {entry.quality} ·{' '}
                      {entry.duration > 0 ? `${formatTime(entry.duration)} · ` : ''}
                      {formatBytes(entry.sizeBytes)}
                      {entry.isFullTrack ? ' · Completa' : ''}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayVaultEntry(entry, 'audio')}
                    aria-label="Reproducir audio"
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                  {entry.hasVideo && (
                    <button
                      type="button"
                      onClick={() => onPlayVaultEntry(entry, 'video')}
                      aria-label="Reproducir video"
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  )}
                  <a
                    href={`/api/vault/file/${encodeURIComponent(entry.filename)}?download=1`}
                    download={entry.filename}
                    aria-label="Guardar archivo"
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDeleteVaultEntry(entry.id)}
                    aria-label="Eliminar de la bóveda"
                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Storage Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#181818] border border-white/5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <HardDrive className="w-4 h-4 text-[var(--sonora-accent)]" />
            <span>Archivo Especial (Bóveda)</span>
          </div>
          <p className="text-xl font-bold text-white mt-1.5 tabular-nums">
            {vaultItems.length} archivos · {formatBytes(vaultBytes)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-[#181818] border border-white/5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Music className="w-4 h-4 text-[var(--sonora-accent)]" />
            <span>Total en biblioteca offline</span>
          </div>
          <p className="text-xl font-bold text-white mt-1.5 tabular-nums">{offlineTracks.length} pistas</p>
        </div>
        <div className="p-4 rounded-2xl bg-[#181818] border border-white/5">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Download className="w-4 h-4 text-[var(--sonora-accent)]" />
            <span>Descargas en progreso</span>
          </div>
          <p className="text-xl font-bold text-white mt-1.5 tabular-nums">
            {activeTasks.filter((t) => t.status === 'downloading' || t.status === 'queued').length} activas
          </p>
        </div>
      </section>

      {/* Active & Recent Download Queue */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Cola de descargas</h2>
        {activeTasks.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#181818] border border-white/5 text-center space-y-1">
            <p className="text-sm font-medium text-zinc-300">No hay descargas activas en este momento</p>
            <p className="text-xs text-zinc-400">
              Pulsa Descargar en cualquier canción o video para convertirlo con FFmpeg y guardarlo en el Archivo Especial.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeTasks.map((task) => {
              const isRunning = task.status === 'downloading' || task.status === 'queued';
              const isPaused = task.status === 'paused';
              const isDone = task.status === 'completed';
              const isError = task.status === 'error';

              return (
                <div
                  key={task.id}
                  className="p-4 rounded-2xl bg-[#181818] border border-white/10 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={task.coverUrl}
                        alt={task.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover shrink-0 bg-[#242424]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{task.title}</p>
                        <p className="text-xs text-zinc-400 truncate tabular-nums">
                          {task.mode === 'video' ? 'Video' : 'Audio'} · {task.formatLabel} · {task.qualityLabel}
                          {task.totalBytes > 0 ? ` · ${formatBytes(task.totalBytes)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isRunning && (
                        <button
                          type="button"
                          onClick={() => onPauseTask(task.id)}
                          aria-label="Pausar descarga"
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#303030] text-white"
                        >
                          <Pause className="w-4 h-4" />
                        </button>
                      )}
                      {isPaused && (
                        <button
                          type="button"
                          onClick={() => onResumeTask(task.id)}
                          aria-label="Reanudar descarga"
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[var(--sonora-accent)] text-black"
                        >
                          <Play className="w-4 h-4 fill-current" />
                        </button>
                      )}
                      {isError && (
                        <button
                          type="button"
                          onClick={() => onRetryTask(task.id)}
                          aria-label="Reintentar descarga"
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#242424] hover:bg-[#303030] text-amber-400"
                        >
                          <RotateCw className="w-4 h-4" />
                        </button>
                      )}
                      {isDone ? (
                        <div className="flex items-center gap-1.5">
                          {(task.vaultFilename || task.downloadBlobUrl) && (
                            <a
                              href={
                                task.vaultFilename
                                  ? `/api/vault/file/${encodeURIComponent(task.vaultFilename)}?download=1`
                                  : task.downloadBlobUrl
                              }
                              download={task.filename}
                              className="min-h-[36px] px-3 rounded-lg bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Guardar {task.formatLabel}</span>
                            </a>
                          )}
                          <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[var(--sonora-accent)] px-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Lista</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => onCancelTask(task.id)}
                            aria-label="Eliminar de descargas"
                            title="Eliminar de la lista"
                            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCancelTask(task.id)}
                          aria-label="Cancelar o eliminar descarga"
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/5"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-200"
                        style={{
                          width: `${task.progress}%`,
                          backgroundColor: isError ? '#F43F5E' : 'var(--sonora-accent)',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                      <span>
                        {isError
                          ? task.errorMessage || 'Error de conexión'
                          : isPaused
                            ? 'En pausa'
                            : isDone
                              ? standaloneApk
                                ? 'Guardada sin conexión en Sonora y Documents/Sonora'
                                : 'Lista offline · Toca Guardar si no inició automáticamente'
                              : task.downloadedBytes === 0
                                ? standaloneApk
                                  ? `Descargando ${task.mode === 'video' ? 'Video MP4' : task.formatLabel} directamente...`
                                  : `Convirtiendo ${task.mode === 'video' ? 'Video MP4' : task.formatLabel} con FFmpeg...`
                                : `${formatBytes(task.downloadedBytes)} / ${formatBytes(task.totalBytes)}`}
                      </span>
                      <span>
                        {isRunning && task.speedBytesPerSec > 0
                          ? `${formatBytes(task.speedBytesPerSec)}/s · `
                          : ''}
                        {isRunning && task.downloadedBytes === 0 ? 'Procesando' : `${Math.round(task.progress)}%`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Offline Vault */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Todas las pistas offline</h2>
        <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] overflow-hidden">
          {offlineTracks.map((track) => (
            <div
              key={track.id}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
            >
              <button
                type="button"
                onClick={() => onPlayTrack(track, track.hasVideo ? 'video' : 'audio')}
                className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
              >
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover bg-[#242424] shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{track.title}</p>
                  <p className="text-xs text-zinc-400 truncate tabular-nums">
                    {track.artist} · {track.format}
                    {track.sizeBytes ? ` · ${formatBytes(track.sizeBytes)}` : ''}
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                {track.hasVideo && (
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, 'video')}
                    aria-label="Ver video"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenDownloadSheet(track)}
                  aria-label="Exportar copia"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-300 hover:text-white hover:bg-white/10"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteOfflineTrack(track.id)}
                  aria-label={`Eliminar ${track.title} de descargas`}
                  title="Eliminar descarga"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
