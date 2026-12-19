import React, { useState } from 'react';
import {
  FolderPlus,
  Heart,
  Play,
  Plus,
  Trash2,
  Video,
  Edit3,
  Download,
  Upload,
} from 'lucide-react';
import { MediaItem, Playlist } from '../types/media';
import { formatTime } from './MiniPlayer';

interface LibraryViewProps {
  tracks: MediaItem[];
  playlists: Playlist[];
  currentTrackId?: string;
  onPlayTrack: (track: MediaItem, mode?: 'audio' | 'video') => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onToggleFavorite: (id: string) => void;
  onOpenEditMetadata: (track: MediaItem) => void;
  onOpenDownload: (track: MediaItem) => void;
  onImportLocalFiles: (files: FileList) => void;
  onCreatePlaylist: (name: string, description: string) => void;
  onDeleteTrack: (id: string) => void;
}

type LibraryFilter = 'all' | 'favorites' | 'videos' | 'local' | 'playlists';

export const LibraryView: React.FC<LibraryViewProps> = ({
  tracks,
  playlists,
  currentTrackId,
  onPlayTrack,
  onPlayPlaylist,
  onToggleFavorite,
  onOpenEditMetadata,
  onOpenDownload,
  onImportLocalFiles,
  onCreatePlaylist,
  onDeleteTrack,
}) => {
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');

  const filteredTracks = tracks.filter((t) => {
    if (t.isFullTrack === false) return false;
    if (!t.isLocalImport && t.duration > 0 && t.duration <= 35) return false;
    if (filter === 'favorites') return t.isFavorite;
    if (filter === 'videos') return t.hasVideo;
    if (filter === 'local') return t.isLocalImport || t.isDownloaded;
    return true;
  });

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    onCreatePlaylist(newPlName.trim(), newPlDesc.trim() || 'Playlist personalizada');
    setNewPlName('');
    setNewPlDesc('');
    setShowNewPlaylist(false);
  };

  return (
    <div className="space-y-6 pb-8">
      <header className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Tu Biblioteca</h1>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            {tracks.length} pistas y videos · {playlists.length} playlists
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="min-h-[44px] px-4 rounded-xl bg-[var(--sonora-accent)] hover:brightness-110 text-xs font-bold text-black inline-flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap">
            <Upload className="w-4 h-4" />
            <span>Importar archivos locales</span>
            <input
              type="file"
              multiple
              accept="audio/*,video/*,.mp3,.m4a,.flac,.wav,.ogg,.opus,.mp4,.mkv,.webm"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportLocalFiles(e.target.files);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setShowNewPlaylist((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl bg-[#242424] hover:bg-[#303030] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Nueva playlist</span>
          </button>
        </div>
      </header>

      {showNewPlaylist && (
        <form
          onSubmit={handleCreatePlaylist}
          className="p-4 rounded-2xl bg-[#181818] border border-white/10 space-y-3"
        >
          <p className="text-sm font-bold text-white">Crear playlist personalizada</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newPlName}
              onChange={(e) => setNewPlName(e.target.value)}
              placeholder="Nombre de la playlist"
              className="h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--sonora-accent)]"
              required
            />
            <input
              type="text"
              value={newPlDesc}
              onChange={(e) => setNewPlDesc(e.target.value)}
              placeholder="Descripción breve (opcional)"
              className="h-11 px-3.5 rounded-xl bg-[#121212] border border-white/10 text-sm text-white focus:outline-none focus:border-[var(--sonora-accent)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewPlaylist(false)}
              className="min-h-[38px] px-4 rounded-lg bg-[#242424] text-xs font-semibold text-zinc-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[38px] px-4 rounded-lg bg-[var(--sonora-accent)] text-xs font-bold text-black inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Crear</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'all', label: 'Canciones y Videos' },
            { id: 'playlists', label: 'Playlists' },
            { id: 'favorites', label: 'Favoritos' },
            { id: 'videos', label: 'Solo Videos' },
            { id: 'local', label: 'Offline / Local' },
          ] as Array<{ id: LibraryFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filter === tab.id ? 'bg-white text-black' : 'bg-[#202020] text-zinc-300 hover:bg-[#2B2B2B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filter === 'playlists' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => onPlayPlaylist(pl)}
              className="group flex items-center gap-4 p-3.5 rounded-2xl bg-[#181818] hover:bg-[#222222] text-left transition-colors"
            >
              <img
                src={pl.coverUrl}
                alt={pl.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white truncate">{pl.name}</p>
                <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">{pl.description}</p>
                <p className="text-xs text-zinc-500 mt-1 tabular-nums">{pl.trackIds.length} pistas</p>
              </div>
              <span className="w-10 h-10 rounded-full bg-[var(--sonora-accent)] text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-white/5 rounded-2xl bg-[#181818] overflow-hidden">
          {filteredTracks.length === 0 ? (
            <div className="p-8 text-center text-sm text-zinc-400">
              No hay elementos en esta vista. Importa archivos locales o descarga una pista.
            </div>
          ) : (
            filteredTracks.map((track) => {
              const active = track.id === currentTrackId;
              return (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/5 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, 'audio')}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                  >
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover bg-[#242424] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className={`text-sm font-bold truncate ${active ? 'text-[var(--sonora-accent)]' : 'text-white'}`}>
                        {track.title}
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5 tabular-nums">
                        {track.artist} · {track.format}
                        {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
                        {track.isLocalImport ? ' · Local' : track.isDownloaded ? ' · Offline' : ''}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(track.id)}
                      aria-label="Favorito"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          track.isFavorite ? 'fill-[var(--sonora-accent)] text-[var(--sonora-accent)]' : ''
                        }`}
                      />
                    </button>
                    {track.hasVideo && (
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track, 'video')}
                        aria-label="Reproducir video"
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
                      >
                        <Video className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenEditMetadata(track)}
                      aria-label="Editar etiquetas ID3"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDownload(track)}
                      aria-label="Descargar"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-white"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTrack(track.id)}
                      aria-label={`Eliminar ${track.title}`}
                      title="Eliminar canción"
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-400 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
